import { describe, expect, it } from 'vitest';
import { calculateRelics, cantinaBattlesPerDay } from './relics.js';

// A small relics.json-shaped fixture, so these tests don't change when the monthly
// update rewrites the real file.
const relics = {
  materialNames: {
    SCV_001: 'Carbonite Circuit Board',
    SCV_002: 'Bronzium Wiring',
    RM_001: 'Fragmented Signal Data',
    RM_002: 'Incomplete Signal Data',
    RM_004: 'Corrupted Signal Data',
    GRIND: 'Credits',
  },
  signalData: ['RM_001', 'RM_002', 'RM_004'],
  levels: {
    0: { SCV_001: 0, SCV_002: 0, RM_001: 0, RM_002: 0, RM_004: 0, GRIND: 0 },
    1: { SCV_001: 40, SCV_002: 0, RM_001: 0, RM_002: 0, RM_004: 0, GRIND: 10000 },
    2: { SCV_001: 70, SCV_002: 40, RM_001: 15, RM_002: 0, RM_004: 0, GRIND: 35000 },
    3: { SCV_001: 100, SCV_002: 80, RM_001: 35, RM_002: 15, RM_004: 0, GRIND: 85000 },
    4: { SCV_001: 100, SCV_002: 80, RM_001: 35, RM_002: 40, RM_004: 15, GRIND: 185000 },
  },
};
const dropRates = { RM_001: 1.3, RM_002: 0.9 };

describe('cantinaBattlesPerDay', () => {
  it('is (165 + 120 per refresh) / 16, blank meaning no refreshes', () => {
    expect(cantinaBattlesPerDay(null)).toBeCloseTo(165 / 16);
    expect(cantinaBattlesPerDay(2)).toBeCloseTo(405 / 16);
  });
});

describe('calculateRelics', () => {
  it('subtracts cumulative costs and lists only what is still needed, credits included', () => {
    const result = calculateRelics({ relics, current: 1, desired: 3, cantinaRefreshes: 0, dropRates });
    expect(result.status).toBe('ok');
    expect(Object.fromEntries(result.materials.map((m) => [m.key, m.amount]))).toEqual({
      SCV_001: 60,
      SCV_002: 80,
      RM_001: 35,
      RM_002: 15,
      GRIND: 75000,
    });
  });

  it('works out days per signal data type and in total', () => {
    const result = calculateRelics({ relics, current: 0, desired: 3, cantinaRefreshes: 1, dropRates });
    const battles = (165 + 120) / 16;
    const days = Object.fromEntries(result.signal.map((s) => [s.key, s.days]));
    expect(days.RM_001).toBeCloseTo(35 / (1.3 * battles));
    expect(days.RM_002).toBeCloseTo(15 / (0.9 * battles));
    expect(result.totalSignalDays).toBeCloseTo(days.RM_001 + days.RM_002);
    expect(result.unknownSignal).toEqual([]);
  });

  // Relic 10 needs Corrupted Signal Data, which has no known drop rate yet.
  it('lists signal data with no drop rate without a day count, and leaves it out of the total', () => {
    const result = calculateRelics({ relics, current: 3, desired: 4, cantinaRefreshes: 0, dropRates });
    const corrupted = result.signal.find((s) => s.key === 'RM_004');
    expect(corrupted).toMatchObject({ amount: 15, days: null });
    expect(result.unknownSignal).toEqual(['Corrupted Signal Data']);
    expect(Number.isFinite(result.totalSignalDays)).toBe(true);
  });

  // Legacy bug: a blank Cantina refresh box was parseInt('') = NaN, so every day count was NaN.
  it('treats a blank Cantina refresh box as 0 refreshes instead of NaN', () => {
    const result = calculateRelics({ relics, current: 1, desired: 3, cantinaRefreshes: null, dropRates });
    expect(result.status).toBe('ok');
    for (const item of result.signal) expect(Number.isFinite(item.days)).toBe(true);
    expect(Number.isFinite(result.totalSignalDays)).toBe(true);
  });

  // Legacy bug: picking only one relic threw a TypeError; picking desired <= current gave negative amounts.
  it('returns no result until both relics are picked, and rejects going down', () => {
    expect(calculateRelics({ relics, current: 3, desired: null, cantinaRefreshes: 0 })).toBeNull();
    expect(calculateRelics({ relics, current: null, desired: 3, cantinaRefreshes: 0 })).toBeNull();
    expect(calculateRelics({ relics, current: 2, desired: 2, cantinaRefreshes: 0 }).status).toBe('invalid');
    expect(calculateRelics({ relics, current: 4, desired: 2, cantinaRefreshes: 0 }).status).toBe('invalid');
  });

  it('returns null for a relic level that does not exist', () => {
    expect(calculateRelics({ relics, current: 0, desired: 11, cantinaRefreshes: 0 })).toBeNull();
  });
});
