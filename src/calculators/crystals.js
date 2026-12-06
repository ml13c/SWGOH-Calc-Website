import {
  DAYS_PER_MONTH,
  GAC_CHAMPIONSHIPS_PER_MONTH,
  GAC_ROUNDS_PER_MONTH,
  TERRITORY_BATTLES_PER_MONTH,
} from '../constants.js';
import { isWholeNumber } from './input.js';

/**
 * @typedef {object} RankBracket
 * @property {number} fromRank
 * @property {number} toRank
 * @property {number} crystals
 */

/**
 * @typedef {object} GacLeagueRow
 * @property {number} division
 * @property {number} daily
 * @property {number} roundWin
 * @property {number} roundLoss
 * @property {number} championship
 */

/**
 * @typedef {object} Rewards
 * @property {number} dailyCrystals
 * @property {RankBracket[]} fleetArena
 * @property {{ maxStars: number, crystalsByStars: Record<string, number> }} territoryBattle
 * @property {(RankBracket & { wins: number, losses: number })[]} gacWeekly
 * @property {Record<string, GacLeagueRow[]>} gacLeagues
 */

/**
 * @template {RankBracket} T
 * @param {T[]} table
 * @param {number | null} rank
 * @returns {T | null}
 */
export function findRankBracket(table, rank) {
  if (!isWholeNumber(rank)) return null;
  return table.find((row) => rank >= row.fromRank && rank <= row.toRank) ?? null;
}

/**
 * Daily Fleet Arena payout. Blank or unranked (outside the table) pays 0.
 *
 * @param {Rewards} rewards
 * @param {number | null} rank
 * @returns {number}
 */
export function fleetArenaDailyCrystals(rewards, rank) {
  return findRankBracket(rewards.fleetArena, rank)?.crystals ?? 0;
}

/**
 * Crystals for one Territory Battle. Looked up fresh every time from the star count,
 * so a previous selection can never carry over. Blank, 0 or unknown star counts pay 0.
 *
 * @param {Rewards} rewards
 * @param {number | null} stars
 * @returns {number}
 */
export function territoryBattleCrystals(rewards, stars) {
  if (!isWholeNumber(stars)) return 0;
  return rewards.territoryBattle.crystalsByStars[String(stars)] ?? 0;
}

/**
 * @typedef {object} CrystalResult
 * @property {number} fleetArenaDaily
 * @property {number} territoryBattle      per Territory Battle
 * @property {number} gacWeeklyMatch       per GAC round
 * @property {number} gacRoundBattles      win/loss crystals per GAC round
 * @property {number} gacDaily
 * @property {number} gacChampionship
 * @property {number} dailyActivities
 * @property {number} monthly
 */

/**
 * Monthly crystal income.
 *
 * @param {object} input
 * @param {Rewards} input.rewards
 * @param {number | null} input.fleetRank
 * @param {number | null} input.tbStars
 * @param {number | null} input.gacRank       final placement in a GAC round, 1-8
 * @param {string} input.league
 * @param {number | null} input.division      1-5
 * @returns {CrystalResult | null} null means "no result yet"
 */
export function calculateCrystals({ rewards, fleetRank, tbStars, gacRank, league, division }) {
  const leagueRow = rewards.gacLeagues[league]?.find((row) => row.division === division);
  const weekly = findRankBracket(rewards.gacWeekly, gacRank);
  if (!leagueRow || !weekly) return null;

  const fleetArenaDaily = fleetArenaDailyCrystals(rewards, fleetRank);
  const territoryBattle = territoryBattleCrystals(rewards, tbStars);
  const gacRoundBattles = weekly.wins * leagueRow.roundWin + weekly.losses * leagueRow.roundLoss;

  const monthly =
    fleetArenaDaily * DAYS_PER_MONTH +
    rewards.dailyCrystals * DAYS_PER_MONTH +
    leagueRow.daily * DAYS_PER_MONTH +
    territoryBattle * TERRITORY_BATTLES_PER_MONTH +
    (weekly.crystals + gacRoundBattles) * GAC_ROUNDS_PER_MONTH +
    leagueRow.championship * GAC_CHAMPIONSHIPS_PER_MONTH;

  return {
    fleetArenaDaily,
    territoryBattle,
    gacWeeklyMatch: weekly.crystals,
    gacRoundBattles,
    gacDaily: leagueRow.daily,
    gacChampionship: leagueRow.championship,
    dailyActivities: rewards.dailyCrystals,
    monthly,
  };
}
