// Unit portraits: one small WebP per unit in public/portraits/<key>.webp, committed to the
// repo, so visitors' browsers load them from this site and never call swgoh.gg or the game.
//
// Where the art comes from: swgoh-ae2 (github.com/swgoh-utils/swgoh-ae2), the Comlink
// project's asset extractor. It downloads the game's own asset bundle from the game's CDN
// and returns one texture as an image:
//   GET {AE2_URL}/Asset/single?assetName=charui_vader&version={assetVersion}&forceReDownload=false
// The asset name is the unit's thumbnailName without "tex."; assetVersion comes from Comlink
// /metadata. cwebp (libwebp, `apt-get install webp`) then shrinks it to a 64px wide WebP.
//
// Only new units, units whose art changed (another thumbnailName), and portraits that failed
// last time are downloaded. A failed portrait never stops the data update: the site shows a
// plain placeholder and the next run tries again.

import { execFile } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';

export const PORTRAIT_WIDTH = 64;
/** Anything bigger than this for a 64px image means the conversion went wrong. */
const MAX_PORTRAIT_BYTES = 40_000;
const ASSET_NAME = /^[A-Za-z0-9_.-]+$/;

/**
 * key -> asset name to download (the unit's thumbnailName without "tex.").
 *
 * @param {{ units: object[] }} gameData
 * @param {{ key: string, baseId: string }[]} units  units.json units
 * @returns {{ assets: Record<string, string>, missing: string[] }}  missing: units with no usable thumbnailName
 */
export function portraitAssets(gameData, units) {
  const thumbnails = new Map();
  for (const row of gameData.units) if (row.rarity === 7 && row.thumbnailName) thumbnails.set(row.baseId, row.thumbnailName);
  const assets = {};
  const missing = [];
  for (const unit of units) {
    const name = thumbnails.get(unit.baseId)?.replace(/^tex\./, '');
    if (name && ASSET_NAME.test(name)) assets[unit.key] = name;
    else missing.push(unit.key);
  }
  return { assets, missing };
}

/**
 * Which portraits to download and which to delete. Pure.
 *
 * @param {Record<string, string>} assets  key -> asset name (portraitAssets)
 * @param {Record<string, string>} saved   key -> asset name of the file we have (manifest.json)
 * @param {Set<string>} files              keys that have a <key>.webp file
 * @returns {{ download: { key: string, asset: string }[], remove: string[] }}
 */
export function planPortraits(assets, saved, files) {
  const download = Object.entries(assets)
    .filter(([key, asset]) => !files.has(key) || saved[key] !== asset)
    .map(([key, asset]) => ({ key, asset }));
  const remove = [...new Set([...files, ...Object.keys(saved)])].filter((key) => !(key in assets)).sort();
  return { download, remove };
}

const PNG = [0x89, 0x50, 0x4e, 0x47];
const JPEG = [0xff, 0xd8, 0xff];
/** @param {Uint8Array} bytes */
export function imageType(bytes) {
  const startsWith = (signature) => signature.every((byte, index) => bytes[index] === byte);
  if (startsWith(PNG)) return 'png';
  if (startsWith(JPEG)) return 'jpg';
  return null;
}

const execFileAsync = promisify(execFile);

/** Resize to PORTRAIT_WIDTH wide (height keeps the aspect ratio) and encode as WebP. */
export async function cwebp(input, output) {
  await execFileAsync('cwebp', ['-quiet', '-q', '80', '-alpha_q', '90', '-resize', String(PORTRAIT_WIDTH), '0', input, '-o', output]);
}

/** @returns {Promise<string | null>} why cwebp can't be used, or null if it works */
async function cwebpProblem() {
  try {
    await execFileAsync('cwebp', ['-version']);
    return null;
  } catch (error) {
    return error.code === 'ENOENT' ? 'cwebp is not installed (apt-get install webp)' : `cwebp failed: ${error.message}`;
  }
}

/**
 * Download missing or changed portraits, convert them, delete ones for units that are gone,
 * and rewrite manifest.json. Never throws for a single portrait; it lands in `failed`.
 *
 * @param {object} options
 * @param {Record<string, string>} options.assets  key -> asset name
 * @param {string} options.dir                     public/portraits
 * @param {string} options.ae2Url                  e.g. http://localhost:3200
 * @param {number | string} options.assetVersion   from Comlink /metadata
 * @param {typeof fetch} [options.fetchImpl]
 * @param {(input: string, output: string) => Promise<void>} [options.convert]
 * @param {() => Promise<string | null>} [options.checkConverter]
 * @returns {Promise<{ downloaded: string[], failed: { key: string, reason: string }[], removed: string[], total: number, skipped?: string }>}
 */
export async function updatePortraits({
  assets,
  dir,
  ae2Url,
  assetVersion,
  fetchImpl = fetch,
  convert = cwebp,
  checkConverter = cwebpProblem,
}) {
  mkdirSync(dir, { recursive: true });
  const manifestPath = join(dir, 'manifest.json');
  const manifest = existsSync(manifestPath) ? JSON.parse(readFileSync(manifestPath, 'utf8')) : { units: {} };
  const saved = { ...manifest.units };
  const files = new Set(
    readdirSync(dir)
      .filter((file) => file.endsWith('.webp'))
      .map((file) => file.slice(0, -'.webp'.length)),
  );
  const { download, remove } = planPortraits(assets, saved, files);

  for (const key of remove) {
    rmSync(join(dir, `${key}.webp`), { force: true });
    delete saved[key];
  }

  const result = { downloaded: [], failed: [], removed: remove, total: 0 };
  const problem = download.length ? (!assetVersion ? 'no assetVersion from Comlink /metadata' : await checkConverter()) : null;
  if (problem) result.skipped = problem;

  const base = ae2Url.replace(/\/$/, '');
  const work = problem ? [] : [...download];
  const scratch = join(tmpdir(), `portraits-${process.pid}`);
  mkdirSync(scratch, { recursive: true });

  async function fetchOne({ key, asset }) {
    const url = `${base}/Asset/single?assetName=${encodeURIComponent(asset)}&version=${encodeURIComponent(assetVersion)}&forceReDownload=false`;
    const response = await fetchImpl(url, { signal: AbortSignal.timeout(120_000) });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const type = imageType(bytes);
    if (!type) throw new Error(`not a PNG or JPEG (${bytes.length} bytes)`);
    const input = join(scratch, `${key}.${type}`);
    const output = join(dir, `${key}.webp`);
    writeFileSync(input, bytes);
    await convert(input, output);
    const size = existsSync(output) ? statSync(output).size : 0;
    if (!size || size > MAX_PORTRAIT_BYTES) {
      rmSync(output, { force: true });
      throw new Error(`conversion gave a ${size} byte file`);
    }
    saved[key] = asset;
  }

  // A few at a time: each request makes the extractor download and unpack one bundle.
  async function worker() {
    for (let item = work.shift(); item; item = work.shift()) {
      try {
        await fetchOne(item);
        result.downloaded.push(item.key);
      } catch (error) {
        result.failed.push({ key: item.key, reason: error.message });
      }
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  rmSync(scratch, { recursive: true, force: true });

  const units = Object.fromEntries(Object.entries(saved).sort(([a], [b]) => a.localeCompare(b)));
  result.total = Object.keys(units).length;
  result.downloaded.sort();
  result.failed.sort((a, b) => a.key.localeCompare(b.key));
  const next = {
    source: 'Game art via swgoh-ae2 (github.com/swgoh-utils/swgoh-ae2), resized to 64px WebP',
    assetVersion: result.downloaded.length ? String(assetVersion) : (manifest.assetVersion ?? null),
    units,
  };
  if (JSON.stringify(next) !== JSON.stringify(manifest)) writeFileSync(manifestPath, `${JSON.stringify(next, null, 2)}\n`, 'utf8');
  return result;
}
