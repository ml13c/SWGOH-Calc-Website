import {
  BATTLES_PER_REFRESH,
  MAX_STARS,
  NODE_DROP_RATE,
  SHARDS_TO_7_STARS,
  STAR_SHARD_TOTALS,
} from '../constants.js';
import { isWholeNumber } from './input.js';

/**
 * @typedef {object} NodeDrop
 * @property {string} location      e.g. "Dark Side Battles: 4-A (Hard)"
 * @property {number} shardsPerWin  shards a successful drop gives
 */

/**
 * A unit as the calculator sees it: units.json + nodes.json (generated from game data)
 * + its farming.json entry (hand-maintained store info), merged by farmingUnit().
 *
 * @typedef {object} FarmingUnit
 * @property {string} key
 * @property {string} name
 * @property {'character' | 'ship'} combatType
 * @property {'light' | 'dark' | 'neutral'} alignment
 * @property {'attacker' | 'support' | 'tank' | 'healer' | 'capital'} role
 * @property {boolean} leader
 * @property {string[]} factions            faction tags players see in the game (Empire, Sith, ...)
 * @property {NodeDrop[]} nodes             energy nodes that drop the unit (from game data)
 * @property {string[]} locations           node labels first, then stores, events, ...
 * @property {number | null} shipmentShardsPerDay  shards a day from store shipments; null = not checked yet
 * @property {string | null} storeInfoChecked  when the store info was checked (YYYY-MM-DD); null = never
 * @property {string[]} formerNodes         nodes it used to drop from, if it's on none now
 */

/**
 * Merge the three data sources for one unit.
 *
 * @param {{ key: string, name: string, combatType: 'character' | 'ship', alignment: string, role: string, leader: boolean, factions?: string[] }} unit  from units.json
 * @param {NodeDrop[] | undefined} nodeDrops    nodes.json `units[key]`
 * @param {{ locations: string[], shipmentShardsPerDay: number | null, checked?: string, formerNodes?: string[] } | undefined} entry
 *   farming.json `units[key]`, if anyone has checked this unit's store info
 * @param {string} farmingChecked  farming.json `checked`, the date for entries without their own
 * @returns {FarmingUnit}
 */
export function farmingUnit(unit, nodeDrops, entry, farmingChecked) {
  const nodes = nodeDrops ?? [];
  return {
    key: unit.key,
    name: unit.name,
    combatType: unit.combatType,
    alignment: unit.alignment,
    role: unit.role,
    leader: unit.leader,
    factions: unit.factions ?? [],
    nodes,
    locations: [...nodes.map((drop) => drop.location), ...(entry?.locations ?? [])],
    shipmentShardsPerDay: entry ? entry.shipmentShardsPerDay : null,
    storeInfoChecked: entry ? (entry.checked ?? farmingChecked) : null,
    formerNodes: nodes.length ? [] : (entry?.formerNodes ?? []),
  };
}

/**
 * @typedef {object} FarmingResult
 * @property {'done' | 'unfarmable' | 'unknown' | 'ok'} status
 *   done: already at 7 stars.
 *   unfarmable: no node and no shipment source, so no day count.
 *   unknown: no node, and store shipments haven't been checked, so no day count yet.
 *   ok: `days` is set. If `shipmentsUnknown`, it counts nodes only.
 * @property {number} shardsNeeded
 * @property {number} battlesPerDay
 * @property {number} nodeShardsPerDay
 * @property {number} shipmentShardsPerDay  0 when not checked yet (see shipmentsUnknown)
 * @property {boolean} shipmentsUnknown
 * @property {number} shardsPerDay
 * @property {number | null} days  null unless status is 'ok' or 'done'
 * @property {string[]} notes
 */

export const SHIPMENTS_UNKNOWN_NOTE =
  "Store shipments for this unit haven't been checked yet, so this counts energy nodes only. If a store sells its shards, it will be faster.";

/**
 * Shards still needed for 7 stars.
 *
 * @param {number | null} stars   current star level, 0-7
 * @param {number | null} shards  shards collected toward the next star (blank = 0)
 * @returns {number | null} null when the star level is missing or invalid
 */
export function shardsRemaining(stars, shards) {
  if (!isWholeNumber(stars) || stars > MAX_STARS) return null;
  const extra = shards ?? 0;
  if (!isWholeNumber(extra)) return null;
  return Math.max(0, SHARDS_TO_7_STARS - STAR_SHARD_TOTALS[stars] - extra);
}

/**
 * Node attempts per day: one free set plus one set per refresh.
 *
 * @param {number | null} refreshes  blank = 0
 * @returns {number | null}
 */
export function battlesPerDay(refreshes) {
  const count = refreshes ?? 0;
  if (!isWholeNumber(count)) return null;
  return BATTLES_PER_REFRESH * (1 + count);
}

/**
 * @typedef {object} OutdatedLocationWarning
 * @property {string} location
 * @property {string} reason
 * @property {boolean} affectsDays  the day count includes shipment shards that may have come from here
 */

/**
 * Warnings for a unit's locations that farming.json flags as out of date
 * (e.g. Squad Arena Store after Squad Arena was retired).
 *
 * @param {FarmingUnit | null | undefined} unit
 * @param {Record<string, { reason: string }> | undefined} outdatedLocations
 * @returns {OutdatedLocationWarning[]}
 */
export function outdatedLocationWarnings(unit, outdatedLocations) {
  if (!unit || !outdatedLocations) return [];
  return unit.locations
    .filter((location) => outdatedLocations[location])
    .map((location) => ({
      location,
      reason: outdatedLocations[location].reason,
      affectsDays: unit.shipmentShardsPerDay > 0 && /store$/i.test(location),
    }));
}

/**
 * Days to farm a unit to 7 stars.
 *
 * @param {object} input
 * @param {FarmingUnit | null | undefined} input.unit
 * @param {number | null} input.stars
 * @param {number | null} input.shards
 * @param {number | null} input.refreshes
 * @returns {FarmingResult | null} null means "no result yet" (missing or invalid input)
 */
export function calculateFarming({ unit, stars, shards, refreshes }) {
  if (!unit) return null;
  const shardsNeeded = shardsRemaining(stars, shards);
  const battles = battlesPerDay(refreshes);
  if (shardsNeeded === null || battles === null) return null;

  const shardsPerRoundOfWins = unit.nodes.reduce((sum, drop) => sum + drop.shardsPerWin, 0);
  const nodeShardsPerDay = battles * NODE_DROP_RATE * shardsPerRoundOfWins;
  const shipmentsUnknown = unit.shipmentShardsPerDay === null || unit.shipmentShardsPerDay === undefined;
  const shipmentShardsPerDay = shipmentsUnknown ? 0 : unit.shipmentShardsPerDay;
  const shardsPerDay = nodeShardsPerDay + shipmentShardsPerDay;

  const notes = [];
  if (unit.nodes.length === 0) notes.push('This unit is not accessible through energy nodes.');
  else if (unit.nodes.every((drop) => drop.shardsPerWin === 1)) notes.push('Unit not accelerated (only drops 1 shard).');
  if (shipmentsUnknown && nodeShardsPerDay > 0) notes.push(SHIPMENTS_UNKNOWN_NOTE);

  const result = {
    shardsNeeded,
    battlesPerDay: battles,
    nodeShardsPerDay,
    shipmentShardsPerDay,
    shipmentsUnknown,
    shardsPerDay,
    notes,
  };

  if (shardsNeeded === 0) return { ...result, status: 'done', days: 0 };
  if (!(shardsPerDay > 0)) return { ...result, status: shipmentsUnknown ? 'unknown' : 'unfarmable', days: null };
  return { ...result, status: 'ok', days: shardsNeeded / shardsPerDay };
}
