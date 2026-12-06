// Pure functions that turn raw game data (as returned by swgoh-comlink) into the
// site's data files. No network, no file system: easy to test with fixtures.
import { unitSlug } from '../slug.js';

/**
 * @typedef {object} GameData   the collections we request from Comlink
 * @property {object[]} units
 * @property {object[]} material
 * @property {object[]} recipe
 * @property {object[]} table
 */

/** Comlink combatType -> ours. */
const COMBAT_TYPES = { 1: 'character', 2: 'ship' };
/** Comlink forceAlignment -> ours. */
const ALIGNMENTS = { 1: 'neutral', 2: 'light', 3: 'dark' };

/** In-game id for credits in recipes. */
export const CREDITS_ID = 'GRIND';

/**
 * Build a key -> text map from a Comlink localization response.
 * Accepts:
 *   - a map of file name -> file text, with lines like "UNIT_VADER_NAME|Darth Vader"
 *     (Comlink /localization with unzip: true, English bundle, per the Comlink docs)
 *   - an already-parsed key -> text map (the swgoh-utils/gamedata dump)
 * The first real Comlink run (December 2026) gave every unit and material the same
 * English name as the dump, so the Comlink response is read correctly. The update
 * script's log now names the shape it received (see describeLocalizationShape).
 *
 * @param {Record<string, unknown>} response
 * @returns {Map<string, string>}
 */
export function parseLocalization(response) {
  const fileName = Object.keys(response).find((name) => /ENG_US/i.test(name));
  if (fileName && typeof response[fileName] === 'string') {
    const texts = new Map();
    for (const line of response[fileName].split(/\r?\n/)) {
      if (!line || line.startsWith('#')) continue;
      const separator = line.indexOf('|');
      if (separator > 0) texts.set(line.slice(0, separator), line.slice(separator + 1));
    }
    return texts;
  }
  const map = fileName && typeof response[fileName] === 'object' ? response[fileName] : response;
  return new Map(Object.entries(map).filter(([, value]) => typeof value === 'string'));
}

/**
 * Units a player can own: one row per unit at 7 stars, obtainable, not PvE-only.
 * (Same filter the swgoh-utils/gamedata dump uses.)
 *
 * @param {GameData} gameData
 * @param {Map<string, string>} texts
 * @returns {{ units: object[], problems: string[] }}
 */
export function buildUnits(gameData, texts) {
  const problems = [];
  const units = [];
  for (const row of gameData.units) {
    if (row.rarity !== 7 || row.obtainable !== true || String(row.obtainableTime) !== '0') continue;
    const name = texts.get(row.nameKey)?.trim();
    const combatType = COMBAT_TYPES[row.combatType];
    if (!row.baseId || !name || !combatType) {
      problems.push(`unit ${row.baseId || row.id || '?'} is missing ${!row.baseId ? 'baseId' : !name ? 'name' : 'combatType'}`);
      continue;
    }
    units.push({
      key: unitSlug(name),
      baseId: row.baseId,
      name,
      combatType,
      alignment: ALIGNMENTS[row.forceAlignment] ?? 'neutral',
    });
  }
  units.sort((a, b) => a.name.localeCompare(b.name, 'en') || a.baseId.localeCompare(b.baseId));
  return { units, problems };
}

/**
 * Relic upgrade costs from the game's relic promotion recipes, as cumulative totals
 * from relic 0 (what the calculator subtracts).
 *
 * units[].relicDefinition.upgradeTableId -> table rows TIER_01..TIER_NN
 *   -> recipe ids -> ingredients (material id + quantity, credits = GRIND)
 *
 * @param {GameData} gameData
 * @param {Map<string, string>} texts
 * @returns {{ materialNames: Record<string, string>, signalData: string[], levels: Record<string, Record<string, number>> }}
 */
export function buildRelicCosts(gameData, texts) {
  const tableId = mostCommon(gameData.units.map((unit) => unit.relicDefinition?.upgradeTableId).filter(Boolean));
  if (!tableId) throw new Error('No unit has relicDefinition.upgradeTableId');
  const table = gameData.table.find((entry) => entry.id === tableId);
  if (!table) throw new Error(`Relic upgrade table ${tableId} not found`);

  const recipes = new Map(gameData.recipe.map((recipe) => [recipe.id, recipe]));
  const materials = new Map(gameData.material.map((material) => [material.id, material]));

  const tiers = table.row
    .map((row) => ({ level: Number(/(\d+)$/.exec(row.key)?.[1]), recipeId: row.value }))
    .filter((tier) => Number.isInteger(tier.level))
    .sort((a, b) => a.level - b.level);
  tiers.forEach((tier, index) => {
    if (tier.level !== index + 1) throw new Error(`Relic tiers are not 1..${tiers.length}: found ${tier.level}`);
  });

  const perLevel = tiers.map(({ level, recipeId }) => {
    const recipe = recipes.get(recipeId);
    if (!recipe) throw new Error(`Recipe ${recipeId} for relic ${level} not found`);
    const cost = {};
    for (const ingredient of recipe.ingredients) {
      if (ingredient.minQuantity !== ingredient.maxQuantity) {
        throw new Error(`Recipe ${recipeId}: ${ingredient.id} has a quantity range, expected a fixed cost`);
      }
      cost[ingredient.id] = (cost[ingredient.id] ?? 0) + ingredient.minQuantity;
    }
    return cost;
  });

  const ids = [...new Set(perLevel.flatMap((cost) => Object.keys(cost)))];
  const materialNames = {};
  for (const id of ids) {
    if (id === CREDITS_ID) {
      materialNames[id] = 'Credits';
      continue;
    }
    const name = texts.get(materials.get(id)?.nameKey)?.trim();
    if (!name) throw new Error(`No English name for relic material ${id}`);
    materialNames[id] = name;
  }
  const signalData = ids.filter((id) => /signal data$/i.test(materialNames[id]));

  // Order: regular materials, then signal data, then credits; ids in natural order within each.
  const group = (id) => (id === CREDITS_ID ? 2 : signalData.includes(id) ? 1 : 0);
  const ordered = ids.sort((a, b) => group(a) - group(b) || a.localeCompare(b, 'en', { numeric: true }));

  const levels = { 0: Object.fromEntries(ordered.map((id) => [id, 0])) };
  perLevel.forEach((cost, index) => {
    const previous = levels[index];
    levels[index + 1] = Object.fromEntries(ordered.map((id) => [id, previous[id] + (cost[id] ?? 0)]));
  });

  return {
    materialNames: Object.fromEntries(ordered.map((id) => [id, materialNames[id]])),
    signalData: ordered.filter((id) => signalData.includes(id)),
    levels: Object.fromEntries(Object.entries(levels).map(([level, costs]) => [String(level), costs])),
  };
}

function mostCommon(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}
