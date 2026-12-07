// Search and filters for the unit picker. Pure functions, no React.

/** @typedef {import('./farming.js').FarmingUnit} FarmingUnit */

export const SIDE_OPTIONS = [
  { value: 'light', label: 'Light Side' },
  { value: 'dark', label: 'Dark Side' },
  { value: 'neutral', label: 'Neutral' },
];

export const ROLE_OPTIONS = [
  { value: 'attacker', label: 'Attacker' },
  { value: 'support', label: 'Support' },
  { value: 'tank', label: 'Tank' },
  { value: 'healer', label: 'Healer', combatType: 'character' },
  { value: 'leader', label: 'Leader', combatType: 'character' },
  { value: 'capital', label: 'Capital ship', combatType: 'ship' },
];

export const SOURCE_OPTIONS = [
  { value: 'nodes', label: 'Any energy node' },
  { value: 'light-side', label: 'Light Side Battles' },
  { value: 'dark-side', label: 'Dark Side Battles' },
  { value: 'fleet', label: 'Fleet Battles' },
  { value: 'cantina', label: 'Cantina Battles' },
  { value: 'store', label: 'Stores' },
  { value: 'conquest', label: 'Conquest' },
  { value: 'journey-guide', label: 'Journey Guide' },
  { value: 'event', label: 'Events' },
  { value: 'no-node', label: 'Not on any energy node' },
];

const NODE_SOURCES = {
  'Light Side Battles': 'light-side',
  'Dark Side Battles': 'dark-side',
  'Fleet Battles': 'fleet',
  'Cantina Battles': 'cantina',
};

/** Locations that are neither a store nor an event: data cards, packs, achievements. */
const NOT_AN_EVENT = /^(bronzium data card|hyperdrive bundle|achievements|n\/a)$/i;

/**
 * Where a unit can be farmed, as filter tags (see SOURCE_OPTIONS).
 * Energy nodes come from game data; the rest is sorted out from farming.json's
 * hand-written location names.
 *
 * @param {FarmingUnit} unit
 * @returns {Set<string>}
 */
export function farmSources(unit) {
  const tags = new Set();
  for (const drop of unit.nodes) {
    tags.add('nodes');
    tags.add(NODE_SOURCES[drop.location.split(':')[0]]);
  }
  if (unit.nodes.length === 0) tags.add('no-node');
  if (unit.shipmentShardsPerDay > 0) tags.add('store');
  for (const location of unit.locations.slice(unit.nodes.length)) {
    if (/\bstore\b/i.test(location)) tags.add('store');
    if (/^conquest\b/i.test(location)) tags.add('conquest');
    else if (/^journey guide\b/i.test(location)) tags.add('journey-guide');
    else if (!/\bstore\b/i.test(location) && !NOT_AN_EVENT.test(location)) tags.add('event');
  }
  tags.delete(undefined);
  return tags;
}

/** Lowercase, without accents or punctuation: "Chirrut Îmwe" -> "chirrut imwe". */
export function searchText(text) {
  return text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/['"’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/**
 * @typedef {object} UnitFilters
 * @property {string} [query]   words that must all appear in the name
 * @property {string} [side]    'light' | 'dark' | 'neutral' | '' (any)
 * @property {string} [role]    a ROLE_OPTIONS value, or '' (any)
 * @property {string} [source]  a SOURCE_OPTIONS value, or '' (any)
 * @property {string} [faction] a faction tag (factionOptions), or '' (any)
 */

/**
 * Faction tags used by these units, sorted: the options for the faction filter.
 *
 * @param {{ factions: string[] }[]} units
 * @returns {string[]}
 */
export function factionOptions(units) {
  return [...new Set(units.flatMap((unit) => unit.factions))].sort((a, b) => a.localeCompare(b, 'en'));
}

/**
 * @param {(FarmingUnit & { alignment: string, role: string, leader: boolean })[]} units
 * @param {UnitFilters} filters
 */
export function filterUnits(units, { query = '', side = '', role = '', source = '', faction = '' }) {
  const words = searchText(query).split(' ').filter(Boolean);
  return units.filter((unit) => {
    if (side && unit.alignment !== side) return false;
    if (role === 'leader' ? !unit.leader : role && unit.role !== role) return false;
    if (source && !farmSources(unit).has(source)) return false;
    if (faction && !unit.factions.includes(faction)) return false;
    if (words.length) {
      const name = searchText(unit.name);
      if (!words.every((word) => name.includes(word))) return false;
    }
    return true;
  });
}
