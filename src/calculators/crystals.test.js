import { describe, expect, it } from 'vitest';
import rewards from '../data/rewards.json';
import { calculateCrystals, fleetArenaDailyCrystals, territoryBattleCrystals } from './crystals.js';

describe('fleetArenaDailyCrystals', () => {
  it('uses the rank brackets', () => {
    expect(fleetArenaDailyCrystals(rewards, 1)).toBe(400);
    expect(fleetArenaDailyCrystals(rewards, 5)).toBe(300);
    expect(fleetArenaDailyCrystals(rewards, 6)).toBe(200);
    expect(fleetArenaDailyCrystals(rewards, 10)).toBe(200);
    expect(fleetArenaDailyCrystals(rewards, 50)).toBe(50);
    expect(fleetArenaDailyCrystals(rewards, 51)).toBe(0);
  });

  it('pays 0 for a blank or invalid rank', () => {
    expect(fleetArenaDailyCrystals(rewards, null)).toBe(0);
    expect(fleetArenaDailyCrystals(rewards, 0)).toBe(0);
  });
});

describe('territoryBattleCrystals', () => {
  it('pays 225 + 25 per star for every star count from 1 to 55', () => {
    for (let stars = 1; stars <= 55; stars++) {
      expect(territoryBattleCrystals(rewards, stars)).toBe(225 + 25 * stars);
    }
  });

  it('pays 475 for 10 stars', () => {
    expect(territoryBattleCrystals(rewards, 10)).toBe(475);
  });

  // Legacy bug: tbCrystals was a global only set inside a switch, so after one calculation
  // (e.g. 10 stars = 475) clearing the star box kept showing the old 475.
  it('does not carry a previous star count over to a blank selection', () => {
    expect(territoryBattleCrystals(rewards, 10)).toBe(475);
    expect(territoryBattleCrystals(rewards, null)).toBe(0);
    expect(territoryBattleCrystals(rewards, 0)).toBe(0);
    expect(territoryBattleCrystals(rewards, 56)).toBe(0);
  });
});

describe('calculateCrystals', () => {
  it('matches the legacy monthly formula', () => {
    const result = calculateCrystals({
      rewards,
      fleetRank: 3,
      tbStars: 10,
      gacRank: 2,
      league: 'Kyber',
      division: 1,
    });
    // Kyber I (legacy table): daily 260, roundWin 350, roundLoss 900, championship 125.
    // GAC rank 2-4 = 500 crystals, 2 wins, 1 loss.
    const expected = 350 * 30 + 475 * 2 + 500 * 3 + 95 * 30 + 260 * 30 + 125 + 900 * 1 * 3 + 2 * 350 * 3;
    expect(result.monthly).toBe(expected);
    expect(result).toMatchObject({
      fleetArenaDaily: 350,
      territoryBattle: 475,
      gacWeeklyMatch: 500,
      gacDaily: 260,
      gacChampionship: 125,
    });
  });

  it('still adds up when Fleet Arena and TB are left blank', () => {
    const result = calculateCrystals({
      rewards,
      fleetRank: null,
      tbStars: null,
      gacRank: 8,
      league: 'Carbonite',
      division: 5,
    });
    expect(result.monthly).toBe(95 * 30 + 55 * 30 + 100 * 3 + 70 * 3 * 3 + 125);
  });

  it('returns null for an unknown league, division or GAC rank', () => {
    const base = { rewards, fleetRank: 1, tbStars: 1, gacRank: 1, league: 'Kyber', division: 1 };
    expect(calculateCrystals({ ...base, league: 'Beskar' })).toBeNull();
    expect(calculateCrystals({ ...base, division: 6 })).toBeNull();
    expect(calculateCrystals({ ...base, gacRank: 9 })).toBeNull();
  });
});
