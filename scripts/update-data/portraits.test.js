import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { portraitsManifestSchema } from '../../src/data/schemas.js';
import { imageType, planPortraits, portraitAssets, updatePortraits } from './portraits.js';

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);

describe('portraitAssets', () => {
  it("uses each unit's 7-star thumbnailName without the tex. prefix", () => {
    const gameData = {
      units: [
        { baseId: 'VADER', rarity: 1, thumbnailName: 'tex.old_vader' },
        { baseId: 'VADER', rarity: 7, thumbnailName: 'tex.charui_vader' },
        { baseId: 'EXECUTOR', rarity: 7, thumbnailName: 'tex.charui_executor' },
        { baseId: 'ODD', rarity: 7, thumbnailName: 'tex.../../etc' },
      ],
    };
    const units = [
      { key: 'darth-vader', baseId: 'VADER' },
      { key: 'executor', baseId: 'EXECUTOR' },
      { key: 'odd', baseId: 'ODD' },
      { key: 'no-art', baseId: 'NOART' },
    ];
    expect(portraitAssets(gameData, units)).toEqual({
      assets: { 'darth-vader': 'charui_vader', executor: 'charui_executor' },
      missing: ['odd', 'no-art'],
    });
  });
});

describe('planPortraits', () => {
  it('downloads new, changed and missing files, and removes portraits of units that are gone', () => {
    const assets = { a: 'charui_a', b: 'charui_b2', c: 'charui_c', d: 'charui_d' };
    const saved = { a: 'charui_a', b: 'charui_b', c: 'charui_c', gone: 'charui_gone' };
    const files = new Set(['a', 'b', 'gone', 'stray']);
    expect(planPortraits(assets, saved, files)).toEqual({
      download: [
        { key: 'b', asset: 'charui_b2' }, // art changed
        { key: 'c', asset: 'charui_c' }, // in the manifest but the file is missing
        { key: 'd', asset: 'charui_d' }, // new unit
      ],
      remove: ['gone', 'stray'],
    });
  });
});

describe('imageType', () => {
  it('recognises PNG and JPEG, nothing else', () => {
    expect(imageType(PNG_BYTES)).toBe('png');
    expect(imageType(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe('jpg');
    expect(imageType(new TextEncoder().encode('<html>error</html>'))).toBe(null);
  });
});

describe('updatePortraits', () => {
  let dir;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'portraits-test-'));
  });
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const response = (status, bytes) => ({ ok: status === 200, status, arrayBuffer: async () => bytes.buffer });
  const fakeConvert = async (input, output) => writeFileSync(output, `webp from ${input.split(/[\\/]/).pop()}`);
  const run = (assets, fetchImpl, extra = {}) =>
    updatePortraits({
      assets,
      dir,
      ae2Url: 'http://ae2/',
      assetVersion: 100060,
      fetchImpl,
      convert: fakeConvert,
      checkConverter: async () => null,
      ...extra,
    });

  it('downloads, converts and records each portrait; a failure is reported and retried next time', async () => {
    const urls = [];
    const fetchImpl = async (url) => {
      urls.push(url);
      if (url.includes('charui_broken')) return response(500, new Uint8Array());
      if (url.includes('charui_html')) return response(200, new TextEncoder().encode('<html>'));
      return response(200, PNG_BYTES);
    };
    const result = await run({ vader: 'charui_vader', broken: 'charui_broken', html: 'charui_html' }, fetchImpl);

    expect(urls).toContain('http://ae2/Asset/single?assetName=charui_vader&version=100060&forceReDownload=false');
    expect(result.downloaded).toEqual(['vader']);
    expect(result.failed).toEqual([
      { key: 'broken', reason: 'HTTP 500' },
      { key: 'html', reason: 'not a PNG or JPEG (6 bytes)' },
    ]);
    expect(result.total).toBe(1);
    expect(readFileSync(join(dir, 'vader.webp'), 'utf8')).toBe('webp from vader.png');
    expect(existsSync(join(dir, 'broken.webp'))).toBe(false);

    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    expect(portraitsManifestSchema.safeParse(manifest).success).toBe(true);
    expect(manifest).toMatchObject({ assetVersion: '100060', units: { vader: 'charui_vader' } });

    // Next run: only the failed ones are fetched again.
    urls.length = 0;
    const again = await run({ vader: 'charui_vader', broken: 'charui_broken', html: 'charui_html' }, fetchImpl);
    expect(urls.map((url) => new URL(url).searchParams.get('assetName')).sort()).toEqual(['charui_broken', 'charui_html']);
    expect(again.downloaded).toEqual([]);
  });

  it('removes portraits of units that left the game', async () => {
    await run({ vader: 'charui_vader', gone: 'charui_gone' }, async () => response(200, PNG_BYTES));
    const result = await run({ vader: 'charui_vader' }, async () => response(200, PNG_BYTES));
    expect(result.removed).toEqual(['gone']);
    expect(existsSync(join(dir, 'gone.webp'))).toBe(false);
    expect(Object.keys(JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8')).units)).toEqual(['vader']);
  });

  it("skips downloading (without failing) when cwebp or the asset version isn't there", async () => {
    let called = false;
    const fetchImpl = async () => {
      called = true;
      return response(200, PNG_BYTES);
    };
    const noCwebp = await run({ vader: 'charui_vader' }, fetchImpl, { checkConverter: async () => 'cwebp is not installed' });
    expect(noCwebp.skipped).toBe('cwebp is not installed');
    const noVersion = await run({ vader: 'charui_vader' }, fetchImpl, { assetVersion: null });
    expect(noVersion.skipped).toBe('no assetVersion from Comlink /metadata');
    expect(called).toBe(false);
  });

  it('throws away a conversion that produced nothing', async () => {
    const result = await run({ vader: 'charui_vader' }, async () => response(200, PNG_BYTES), {
      convert: async (input, output) => writeFileSync(output, ''),
    });
    expect(result.failed).toEqual([{ key: 'vader', reason: 'conversion gave a 0 byte file' }]);
    expect(existsSync(join(dir, 'vader.webp'))).toBe(false);
  });
});
