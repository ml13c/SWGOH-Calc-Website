// Game constants. Every number here comes with where it came from and when.
// Reward amounts and costs that change between seasons live in src/data/*.json instead.

/**
 * Cumulative shards needed to reach each star level (index = stars).
 * Source: legacy site star dropdown (2023), matches the in-game star promotion costs
 * (10, 15, 25, 30, 65, 85, 100). Checked 2023-11-27.
 */
export const STAR_SHARD_TOTALS = [0, 10, 25, 50, 80, 145, 230, 330];

export const MAX_STARS = 7;

/** Shards from 0 stars to 7 stars. Source: in-game, checked 2023-11-27. */
export const SHARDS_TO_7_STARS = STAR_SHARD_TOTALS[MAX_STARS];

/** Attempts per farming node per day, and per crystal refresh. Source: in-game, checked 2023-11-27. */
export const BATTLES_PER_REFRESH = 5;

/**
 * Chance that a farming node drops shards, used for hard nodes and Cantina nodes alike.
 * Source: legacy site (2023), commonly quoted community estimate.
 * TODO(verify): no official number; Cantina nodes may differ from hard nodes.
 */
export const NODE_DROP_RATE = 0.33;

/**
 * Cantina energy. Source: legacy site relic calculator (2023): 165 energy a day without
 * refreshes, 120 per refresh, 16 energy per signal-data battle.
 * TODO(verify): energy per battle varies by Cantina node.
 */
export const CANTINA_ENERGY_PER_DAY = 165;
export const CANTINA_ENERGY_PER_REFRESH = 120;
export const CANTINA_ENERGY_PER_BATTLE = 16;

/**
 * Average signal data dropped per Cantina battle, keyed by the game's material id
 * (names come from relics.json).
 * Source: legacy site relic calculator (2023).
 * TODO(verify): these were estimates; no official drop rates. The Cantina was reworked in
 * the May 2026 update, so they may be out of date.
 * TODO(verify): Corrupted Signal Data (RM_004, needed for Relic 10) has no drop rate yet,
 * so the calculator lists it without a day count.
 */
export const SIGNAL_DATA_PER_BATTLE = {
  RM_001: 1.3, // Fragmented Signal Data
  RM_002: 0.9, // Incomplete Signal Data
  RM_003: 0.6, // Flawed Signal Data
};

/**
 * How often each crystal source pays out in a month, as the legacy site counted it (2023).
 * TODO(verify): GAC season length and Territory Battle cadence change between seasons.
 */
export const DAYS_PER_MONTH = 30;
export const TERRITORY_BATTLES_PER_MONTH = 2;
export const GAC_ROUNDS_PER_MONTH = 3;
export const GAC_CHAMPIONSHIPS_PER_MONTH = 1;
