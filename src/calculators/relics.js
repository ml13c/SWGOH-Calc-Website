import {
  CANTINA_ENERGY_PER_BATTLE,
  CANTINA_ENERGY_PER_DAY,
  CANTINA_ENERGY_PER_REFRESH,
  SIGNAL_DATA_PER_BATTLE,
} from '../constants.js';
import { isWholeNumber } from './input.js';

/**
 * @typedef {object} RelicData  shape of src/data/relics.json
 * @property {Record<string, string>} materialNames             material id -> display name
 * @property {string[]} signalData                               ids of the signal data materials
 * @property {Record<string, Record<string, number>>} levels     relic level -> cumulative cost
 */

/**
 * @typedef {object} SignalDays
 * @property {string} key
 * @property {string} name
 * @property {number} amount        still needed
 * @property {number | null} days   null when there is no known drop rate
 */

/**
 * @typedef {object} RelicResult
 * @property {'ok'} status
 * @property {{ key: string, name: string, amount: number }[]} materials  only materials still needed
 * @property {number} cantinaBattlesPerDay
 * @property {SignalDays[]} signal      signal data still needed, with days to farm each
 * @property {number} totalSignalDays   sum over signal data with a known drop rate
 * @property {string[]} unknownSignal   names of needed signal data with no known drop rate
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
 * @param {Record<string, number>} [input.dropRates]  signal data per battle; defaults to constants.js
 * @returns {RelicResult | { status: 'invalid', message: string } | null}
 *   null means "no result yet"
 */
export function calculateRelics({ relics, current, desired, cantinaRefreshes, dropRates = SIGNAL_DATA_PER_BATTLE }) {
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

  const signal = materials
    .filter((material) => relics.signalData.includes(material.key))
    .map((material) => {
      const perBattle = dropRates[material.key];
      return { ...material, days: perBattle > 0 ? material.amount / (perBattle * battles) : null };
    });
  const totalSignalDays = signal.reduce((sum, item) => sum + (item.days ?? 0), 0);
  const unknownSignal = signal.filter((item) => item.days === null).map((item) => item.name);

  return { status: 'ok', materials, cantinaBattlesPerDay: battles, signal, totalSignalDays, unknownSignal };
}
