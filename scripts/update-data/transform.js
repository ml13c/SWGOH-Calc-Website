// Pure functions that turn raw game data (as returned by swgoh-comlink) into the
// site's data files. No network, no file system: easy to test with fixtures.
import { unitSlug } from '../slug.js';

/**
 * @typedef {object} GameData   the collections we request from Comlink
 * @property {object[]} units
 * @property {object[]} material
 * @property {object[]} recipe
 * @property {object[]} table
 * @property {object[]} campaign
 * @property {object[]} category  unit tags (factions, roles, ...)
 */

/** Comlink combatType -> ours. */
const COMBAT_TYPES = { 1: 'character', 2: 'ship' };
/** Comlink forceAlignment -> ours. */
const ALIGNMENTS = { 1: 'neutral', 2: 'light', 3: 'dark' };

/** Main role category -> ours. Every unit has exactly one (checked 2026-12-06). */
const ROLES = {
  role_attacker: 'attacker',
  role_support: 'support',
  role_tank: 'tank',
  role_healer: 'healer',
  role_capital: 'capital',
};
const LEADER_CATEGORY = 'role_leader';

/**
 * Faction tags: the categories the game shows players (Empire, Sith, Bounty Hunter, Droid,
 * Galactic Legend, ...). Those are the ones marked `visible`, minus roles and sides (stored
 * separately) and minus raid tags, whose names carry colour markup like "[c][ffff33]...".
 *
 * @param {object[]} categories  the game's `category` collection
 * @param {Map<string, string>} texts
 * @returns {Map<string, string>} category id -> name players see
 */
export function factionNames(categories, texts) {
  const names = new Map();
  for (const category of categories) {
    if (category.visible !== true || /^(role|alignment)_/.test(category.id)) continue;
    const name = texts.get(category.descKey)?.trim();
    if (name && !/[[\]]/.test(name)) names.set(category.id, name);
  }
  return names;
}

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
  const factions = factionNames(gameData.category, texts);
  for (const row of gameData.units) {
    if (row.rarity !== 7 || row.obtainable !== true || String(row.obtainableTime) !== '0') continue;
    const name = texts.get(row.nameKey)?.trim();
    const combatType = COMBAT_TYPES[row.combatType];
    if (!row.baseId || !name || !combatType) {
      problems.push(`unit ${row.baseId || row.id || '?'} is missing ${!row.baseId ? 'baseId' : !name ? 'name' : 'combatType'}`);
      continue;
    }
    const categories = row.categoryId ?? [];
    const roles = categories.filter((category) => ROLES[category]);
    if (roles.length !== 1) {
      problems.push(`unit ${row.baseId} has ${roles.length ? `several main roles (${roles.join(', ')})` : 'no main role'}`);
      continue;
    }
    units.push({
      key: unitSlug(name),
      baseId: row.baseId,
      name,
      combatType,
      alignment: ALIGNMENTS[row.forceAlignment] ?? 'neutral',
      role: ROLES[roles[0]],
      leader: categories.includes(LEADER_CATEGORY),
      factions: [...new Set(categories.filter((id) => factions.has(id)).map((id) => factions.get(id)))].sort((a, b) =>
        a.localeCompare(b, 'en'),
      ),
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

/** Campaigns with energy nodes, and the side name players see in the node label. */
const NODE_CAMPAIGNS = {
  C01L: 'Light Side Battles',
  C01D: 'Dark Side Battles',
  C01H: 'Cantina Battles',
  C01SP: 'Fleet Battles',
};

/**
 * The label players see for a campaign mission, e.g. "Dark Side Battles: 4-A (Hard)".
 * Light/Dark/Cantina: from descKey, e.g. MISSION_TU40_DARKSIDEBATTLE_HARD_4A_DESC.
 * Fleet: descKey like SHORT_C01SP_SHP01_Mi02_DIFF01_HARD_DESC, mission 02 = B.
 * Returns null if the key doesn't have a shape we know, or names another chapter.
 *
 * @param {string} campaignId
 * @param {string} mapId     e.g. "M04"
 * @param {string} descKey
 * @returns {string | null}
 */
export function nodeLabel(campaignId, mapId, descKey) {
  const side = NODE_CAMPAIGNS[campaignId];
  const chapter = Number(/^M0*(\d+)$/.exec(mapId)?.[1]);
  if (!side || !chapter) return null;
  let match;
  let label = null;
  if (campaignId === 'C01SP') {
    match = /C01SP_SHP0*(\d+)_Mi0*(\d+)_DIFF\d+(_HARD)?_DESC/.exec(descKey ?? '');
    if (match) label = `${match[1]}-${String.fromCharCode(64 + Number(match[2]))}${match[3] ? ' (Hard)' : ''}`;
  } else {
    match = /^MISSION_TU\d+_[A-Z]+BATTLE(_HARD)?_(\d+)([A-Z])_DESC/.exec(descKey ?? '');
    if (match) label = `${match[2]}-${match[3]}${match[1] ? ' (Hard)' : ''}`;
  }
  // Cross-check: the chapter in the key must be the chapter the mission is in.
  if (!label || Number(label.split('-')[0]) !== chapter) return null;
  return `${side}: ${label}`;
}

/**
 * Energy nodes that drop each unit's shards, from the campaign data:
 * every repeatable reward (`rewardPreview`, not first-clear rewards) that is a unit shard,
 * in the Light Side, Dark Side, Cantina and Fleet campaigns.
 *
 * @param {GameData & { campaign: object[] }} gameData
 * @param {{ key: string, baseId: string }[]} units  output of buildUnits
 * @returns {{ nodes: Record<string, { location: string, shardsPerWin: number }[]>, problems: string[] }}
 */
export function buildNodes(gameData, units) {
  const keyOf = new Map(units.map((unit) => [unit.baseId, unit.key]));
  const unitOfShard = new Map();
  for (const material of gameData.material) {
    if (material.unitDefReference) unitOfShard.set(material.id, material.unitDefReference.split(':')[0]);
  }

  const problems = [];
  const drops = new Map(); // key -> Map(location -> shardsPerWin)
  for (const campaign of gameData.campaign) {
    if (!NODE_CAMPAIGNS[campaign.id]) continue;
    for (const map of campaign.campaignMap ?? []) {
      for (const group of map.campaignNodeDifficultyGroup ?? []) {
        for (const node of group.campaignNode ?? []) {
          for (const mission of node.campaignNodeMission ?? []) {
            for (const reward of mission.rewardPreview ?? []) {
              const baseId = unitOfShard.get(reward.id);
              if (!baseId) continue; // not a unit shard
              const key = keyOf.get(baseId);
              if (!key) continue; // a unit players can't own (PvE only)
              const where = `${campaign.id}/${map.id}/${mission.id}`;
              const location = nodeLabel(campaign.id, map.id, mission.descKey);
              if (!location) {
                problems.push(`node ${where} drops ${baseId} but its label can't be read from "${mission.descKey}"`);
                continue;
              }
              if (reward.minQuantity !== reward.maxQuantity) {
                problems.push(`${location} drops ${reward.minQuantity}-${reward.maxQuantity} ${baseId} shards, expected a fixed amount`);
                continue;
              }
              if (!(reward.minQuantity > 0)) continue;
              const unitDrops = drops.get(key) ?? drops.set(key, new Map()).get(key);
              const known = unitDrops.get(location);
              if (known !== undefined && known !== reward.minQuantity) {
                problems.push(`${location} lists ${baseId} twice with different amounts (${known}, ${reward.minQuantity})`);
              }
              unitDrops.set(location, reward.minQuantity);
            }
          }
        }
      }
    }
  }

  const byLocation = (a, b) => a.location.localeCompare(b.location, 'en', { numeric: true });
  const nodes = Object.fromEntries(
    [...drops.keys()]
      .sort()
      .map((key) => [key, [...drops.get(key)].map(([location, shardsPerWin]) => ({ location, shardsPerWin })).sort(byLocation)]),
  );
  return { nodes, problems };
}

function mostCommon(values) {
  const counts = new Map();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}
