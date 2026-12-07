// Where raw game data comes from.
//
//   comlinkSource(url)    swgoh-comlink running as a Docker service (the monthly Action)
//   gamedataDirSource(dir) a local copy of https://github.com/swgoh-utils/gamedata
//                          (the same data, already split into files; for local runs without Docker)
//
// Both return { version, assetVersion, gameData: { units, material, recipe, table, campaign, category },
// texts: Map, notes }. assetVersion is the game's art version, which the portrait step needs.

import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { brotliDecompressSync } from 'node:zlib';
import { parseLocalization } from './transform.js';

// Comlink /data "items" bit mask: one bit per collection, summed. From the Comlink wiki
// (Game-Data page). BigInt because the sum is larger than 2^53.
const ITEMS = {
  category: 1n, // unit tags: factions (Empire, Sith, ...)
  tables: 32n, // table + xpTable: relic_promotion_table
  material: 16384n, // material names
  recipe: 67108864n, // relic_promotion_recipe_NN
  units: 137438953472n,
  campaign: 274877906944n, // energy nodes and their shard drops (large: tens of MB)
};
export const ITEMS_MASK = String(Object.values(ITEMS).reduce((sum, bit) => sum + bit, 0n));

const USER_AGENT = 'swgoh-farming-calculator-update-data (https://github.com/ml13c/SWGOH-Calc-Website)';

/**
 * POST JSON with a timeout and a few retries for network errors, 429 and 5xx.
 * Comlink rate limits are about 20 requests a second per IP; we make three requests in total.
 */
async function postJson(url, body, { attempts = 3, timeoutMs = 300_000 } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'user-agent': USER_AGENT },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (response.ok) return await response.json();
      const text = (await response.text()).slice(0, 300);
      lastError = new Error(`${url} -> HTTP ${response.status}: ${text}`);
      if (response.status !== 429 && response.status < 500) break;
    } catch (error) {
      lastError = error;
    }
    if (attempt < attempts) await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
  }
  throw lastError;
}

/** @param {string} baseUrl e.g. http://localhost:3000 */
export async function comlinkSource(baseUrl) {
  const base = baseUrl.replace(/\/$/, '');
  const metadata = await postJson(`${base}/metadata`, {});
  const version = metadata.latestGamedataVersion;
  const localeVersion = metadata.latestLocalizationBundleVersion;
  if (!version || !localeVersion) throw new Error('Comlink /metadata did not return game data and localization versions');

  const data = await postJson(`${base}/data`, {
    payload: { version, includePveUnits: false, items: ITEMS_MASK },
    enums: false,
  });
  const localization = await postJson(`${base}/localization`, {
    payload: { id: `${localeVersion}:ENG_US` },
    unzip: true,
  });

  // Verified by the first real run (December 2026): it parsed both responses and produced
  // exactly the same units and relic costs as the swgoh-utils/gamedata dump. The run log
  // didn't record which accepted shape Comlink sent, so `notes` now says, and we still
  // accept both: collections at the top level, or under `data`.
  const collections = data.units ? data : (data.data ?? {});
  return {
    version,
    assetVersion: metadata.assetVersion ?? null,
    gameData: pick(collections),
    texts: parseLocalization(localization),
    notes: [`Comlink /data: ${describeDataShape(data)}`, `Comlink /localization: ${describeLocalizationShape(localization)}`],
  };
}

/** @param {object} data Comlink /data response */
export function describeDataShape(data) {
  if (Array.isArray(data?.units)) return 'collections at the top level';
  if (Array.isArray(data?.data?.units)) return 'collections under "data"';
  return `unexpected shape (keys: ${Object.keys(data ?? {}).slice(0, 5).join(', ') || 'none'})`;
}

/** @param {object} localization Comlink /localization response */
export function describeLocalizationShape(localization) {
  const fileName = Object.keys(localization ?? {}).find((name) => /ENG_US/i.test(name));
  if (!fileName) return `flat key -> text map (${Object.keys(localization ?? {}).length} keys)`;
  const value = localization[fileName];
  return typeof value === 'string' ? `"${fileName}" as KEY|value text` : `"${fileName}" as a key -> text map`;
}

/** @param {string} dir folder containing files from swgoh-utils/gamedata */
export function gamedataDirSource(dir) {
  const read = (name) => {
    for (const file of [name, `${name}.br`]) {
      const path = join(dir, file);
      if (!existsSync(path)) continue;
      const bytes = readFileSync(path);
      return JSON.parse((file.endsWith('.br') ? brotliDecompressSync(bytes) : bytes).toString('utf8'));
    }
    throw new Error(`${name} (or ${name}.br) not found in ${dir}`);
  };
  const unwrap = (name) => read(name).data;
  const units = read('units.json');
  const metadata = existsSync(join(dir, 'metadata.json')) ? unwrap('metadata.json') : {};
  return {
    version: units.version,
    assetVersion: metadata.assetVersion ?? null,
    gameData: pick({
      units: units.data,
      material: unwrap('material.json'),
      recipe: unwrap('recipe.json'),
      table: unwrap('table.json'),
      campaign: unwrap('campaign.json'),
      category: unwrap('category.json'),
    }),
    texts: parseLocalization({ 'Loc_ENG_US.txt': unwrap('Loc_ENG_US.txt.json') }),
    notes: [],
  };
}

function pick(collections) {
  const gameData = {};
  for (const name of ['units', 'material', 'recipe', 'table', 'campaign', 'category']) {
    if (!Array.isArray(collections[name])) throw new Error(`Game data is missing the "${name}" collection`);
    gameData[name] = collections[name];
  }
  return gameData;
}
