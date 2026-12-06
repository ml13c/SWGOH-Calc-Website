import {
  CANTINA_ENERGY_PER_BATTLE,
  CANTINA_ENERGY_PER_DAY,
  CANTINA_ENERGY_PER_REFRESH,
  SIGNAL_DATA_PER_BATTLE,
} from '../constants.js';
import { isWholeNumber } from './input.js';

/**
 * @typedef {object} RelicData
 * @property {Record<string, string>} materialNames            material key -> display name
 * @property {Record<string, Record<string, number>>} levels    relic level -> cumulative cost
 */

/**
 * @typedef {object} RelicResult
 * @property {'ok'} status
 * @property {{ key: string, name: string, amount: number }[]} materials  only materials still needed
 * @property {number} cantinaBattlesPerDay
 * @property {Record<'Fragmented' | 'Incomplete' | 'Flawed', number>} signalDays
 * @property {number} totalSignalDays
 */

/**
 * Cantina battles a day for signal data.
 *
 * @param {number | null} refreshes  blank = 0
 * @returns {number | null}
 */
export function cantinaBattlesPerDay(refreshes) {
  const count = refreshes ?? 0;
  if (!isWholeNumber(count)) return null;
  return (CANTINA_ENERGY_PER_DAY + count * CANTINA_ENERGY_PER_REFRESH) / CANTINA_ENERGY_PER_BATTLE;
}

/**
 * Materials and Cantina days to go from one relic level to another.
 *
 * @param {object} input
 * @param {RelicData} input.relics
 * @param {number | null} input.current
 * @param {number | null} input.desired
 * @param {number | null} input.cantinaRefreshes
 * @returns {RelicResult | { status: 'invalid', message: string } | null}
 *   null means "no result yet"
 */
export function calculateRelics({ relics, current, desired, cantinaRefreshes }) {
  if (!isWholeNumber(current) || !isWholeNumber(desired)) return null;
  const from = relics.levels[String(current)];
  const to = relics.levels[String(desired)];
  if (!from || !to) return null;
  if (desired <= current) {
    return { status: 'invalid', message: 'Pick a desired relic higher than the current one.' };
  }

  const battles = cantinaBattlesPerDay(cantinaRefreshes);
  if (battles === null) return null;

  const materials = Object.entries(relics.materialNames)
    .map(([key, name]) => ({ key, name, amount: to[key] - from[key] }))
    .filter((material) => material.amount > 0);

  const signalDays = /** @type {RelicResult['signalDays']} */ ({});
  for (const [key, perBattle] of Object.entries(SIGNAL_DATA_PER_BATTLE)) {
    signalDays[key] = Math.max(0, to[key] - from[key]) / (perBattle * battles);
  }
  const totalSignalDays = Object.values(signalDays).reduce((sum, days) => sum + days, 0);

  return { status: 'ok', materials, cantinaBattlesPerDay: battles, signalDays, totalSignalDays };
}
