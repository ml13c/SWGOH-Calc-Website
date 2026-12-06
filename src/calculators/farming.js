import {
  BATTLES_PER_REFRESH,
  MAX_STARS,
  NODE_DROP_RATE,
  SHARDS_TO_7_STARS,
  STAR_SHARD_TOTALS,
} from '../constants.js';
import { isWholeNumber } from './input.js';

/**
 * @typedef {object} FarmingUnit
 * @property {string} name
 * @property {'character' | 'ship'} combatType
 * @property {string[]} locations
 * @property {number} nodes                 energy nodes the unit drops from
 * @property {number} shardsPerDrop         shards per successful node drop
 * @property {number | null} shipmentShardsPerDay  shards a day from store shipments; null = not checked yet
 * @property {string} [checked]             when this entry was last checked (YYYY-MM-DD)
 */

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

  const nodeShardsPerDay = unit.nodes * battles * NODE_DROP_RATE * unit.shardsPerDrop;
  const shipmentsUnknown = unit.shipmentShardsPerDay === null || unit.shipmentShardsPerDay === undefined;
  const shipmentShardsPerDay = shipmentsUnknown ? 0 : unit.shipmentShardsPerDay;
  const shardsPerDay = nodeShardsPerDay + shipmentShardsPerDay;

  const notes = [];
  if (unit.nodes === 0) notes.push('This unit is not accessible through energy nodes.');
  else if (unit.shardsPerDrop === 1) notes.push('Unit not accelerated (only drops 1 shard).');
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
