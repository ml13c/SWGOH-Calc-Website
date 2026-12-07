// Farming queue: several units at once, the order to farm them and the total days.
// Pure functions, no React.
import { MAX_STARS } from '../constants.js';
import { calculateFarming } from './farming.js';
import { parseWholeNumber } from './input.js';

/** @typedef {import('./farming.js').FarmingUnit} FarmingUnit */

/**
 * Which energy a node uses. Light and Dark Side hard nodes share the normal energy bar;
 * Cantina and Fleet Battles each have their own.
 */
const ENERGY = {
  'Light Side Battles': 'normal',
  'Dark Side Battles': 'normal',
  'Cantina Battles': 'cantina',
  'Fleet Battles': 'fleet',
};
export const ENERGY_LABELS = { normal: 'Energy', cantina: 'Cantina energy', fleet: 'Fleet energy' };

/** @param {FarmingUnit} unit @returns {string[]} energy types its nodes use, e.g. ['normal', 'cantina'] */
export function energyTypes(unit) {
  return [...new Set(unit.nodes.map((drop) => ENERGY[drop.location.split(':')[0]]).filter(Boolean))];
}

// ---- Queue in the URL: ?u=darth-vader.3.10&u=executor.5 (key.stars.shards) ----

/**
 * @typedef {object} QueueEntry
 * @property {string} key
 * @property {string} stars   '0'..'7'
 * @property {string} shards  whole number as text, '' = 0
 */

/**
 * @param {string[]} values  every `u` parameter
 * @param {(key: string) => boolean} isUnit
 * @returns {QueueEntry[]} entries for known units with a valid star level, each unit once (the last one wins)
 */
export function parseQueue(values, isUnit) {
  const entries = new Map();
  for (const value of values) {
    const [key, stars = '0', shards = ''] = value.split('.');
    const starCount = parseWholeNumber(stars);
    if (!isUnit(key) || starCount === null || starCount > MAX_STARS) continue;
    // Shards that aren't a whole number count as none, so a typo never drops the unit.
    const shardCount = parseWholeNumber(shards);
    entries.delete(key);
    entries.set(key, { key, stars: String(starCount), shards: shardCount ? String(shardCount) : '' });
  }
  return [...entries.values()];
}

/** @param {QueueEntry} entry */
export function queueParam({ key, stars, shards }) {
  return shards ? `${key}.${stars}.${shards}` : `${key}.${stars}`;
}

/**
 * Add a unit to a queue address (e.g. the saved '/queue?u=a.3&refresh=2'), or update its
 * stars and shards if it's already there (it keeps its place).
 *
 * @param {string} path  '' for an empty queue
 * @param {QueueEntry} entry
 * @returns {{ path: string, updated: boolean, count: number }}
 */
export function addToQueuePath(path, entry) {
  const params = new URLSearchParams(path.split('?')[1] ?? '');
  const values = params.getAll('u');
  const index = values.findIndex((value) => value.split('.')[0] === entry.key);
  if (index === -1) values.push(queueParam(entry));
  else values[index] = queueParam(entry);
  params.delete('u');
  for (const value of values) params.append('u', value);
  return { path: `/queue?${params}`, updated: index !== -1, count: values.length };
}

// ---- Planning ----

/**
 * @typedef {object} PlannedUnit
 * @property {QueueEntry} entry
 * @property {FarmingUnit} unit
 * @property {import('./farming.js').FarmingResult} result
 * @property {string[]} energy     energy types it uses
 * @property {number} start        day you start farming its nodes
 * @property {number} finish       day it reaches 7 stars
 */

/**
 * @typedef {object} QueuePlan
 * @property {PlannedUnit[]} planned   in farming order
 * @property {{ entry: QueueEntry, unit: FarmingUnit, result: import('./farming.js').FarmingResult }[]} noDayCount
 *   units that can't be counted (no node and no known shipments)
 * @property {number} totalDays        day the last planned unit reaches 7 stars
 */

/**
 * Plan a queue: you farm one unit at a time per energy type, with the refreshes you entered,
 * while store shipments come in for every unit from day 0. Units on different energy types
 * (e.g. a Fleet ship and a Cantina character) are farmed side by side.
 *
 * order 'quickest' farms the fastest units first: on one energy type that finishes each unit
 * as early as possible on average. order 'added' keeps the order units were added in.
 *
 * @param {QueueEntry[]} entries
 * @param {(key: string) => FarmingUnit | undefined} findUnit
 * @param {number | null} refreshes
 * @param {'quickest' | 'added'} [order]
 * @returns {QueuePlan}
 */
export function planQueue(entries, findUnit, refreshes, order = 'quickest') {
  const counted = [];
  const noDayCount = [];
  for (const entry of entries) {
    const unit = findUnit(entry.key);
    if (!unit) continue;
    const result = calculateFarming({
      unit,
      stars: parseWholeNumber(entry.stars),
      shards: parseWholeNumber(entry.shards || '0'),
      refreshes,
    });
    if (!result) continue;
    if (result.status === 'ok' || result.status === 'done') counted.push({ entry, unit, result });
    else noDayCount.push({ entry, unit, result });
  }
  if (order === 'quickest') counted.sort((a, b) => a.result.days - b.result.days);

  const freeFrom = {}; // energy type -> day it's free
  const planned = counted.map(({ entry, unit, result }) => {
    const energy = result.nodeShardsPerDay > 0 ? energyTypes(unit) : [];
    const start = Math.max(0, ...energy.map((type) => freeFrom[type] ?? 0));
    // Shipments arrive while the unit waits for its turn on the nodes.
    const shippedBeforeStart = result.shipmentShardsPerDay * start;
    const finish =
      result.status === 'done'
        ? 0
        : shippedBeforeStart >= result.shardsNeeded
          ? result.shardsNeeded / result.shipmentShardsPerDay
          : start + (result.shardsNeeded - shippedBeforeStart) / result.shardsPerDay;
    const usedNodes = energy.length > 0 && finish > start;
    if (usedNodes) for (const type of energy) freeFrom[type] = finish;
    return { entry, unit, result, energy: usedNodes ? energy : [], start: usedNodes ? start : 0, finish };
  });
  planned.sort((a, b) => a.start - b.start || a.finish - b.finish);
  return { planned, noDayCount, totalDays: Math.max(0, ...planned.map((item) => item.finish)) };
}
