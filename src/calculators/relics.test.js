import { describe, expect, it } from 'vitest';
import relics from '../data/relics.json';
import { calculateRelics, cantinaBattlesPerDay } from './relics.js';

describe('cantinaBattlesPerDay', () => {
  it('is (165 + 120 per refresh) / 16, blank meaning no refreshes', () => {
    expect(cantinaBattlesPerDay(null)).toBeCloseTo(165 / 16);
    expect(cantinaBattlesPerDay(2)).toBeCloseTo(405 / 16);
  });
});

describe('calculateRelics', () => {
  it('subtracts cumulative costs and lists only what is still needed', () => {
    const result = calculateRelics({ relics, current: 3, desired: 5, cantinaRefreshes: 0 });
    expect(result.status).toBe('ok');
    const byKey = Object.fromEntries(result.materials.map((m) => [m.key, m.amount]));
    expect(byKey).toEqual({
      CarboniteCircuitBoard: 60,
      BronziumWiring: 80,
      ChromiumTransistor: 70,
      AurodiumHeatsink: 20,
      ElectriumConductor: 20,
      Fragmented: 40,
      Incomplete: 50,
      Flawed: 15,
    });
  });

  it('matches the legacy day counts', () => {
    const result = calculateRelics({ relics, current: 0, desired: 9, cantinaRefreshes: 1 });
    const battles = (165 + 120) / 16;
    expect(result.signalDays.Fragmented).toBeCloseTo(165 / (1.3 * battles));
    expect(result.signalDays.Incomplete).toBeCloseTo(170 / (0.9 * battles));
    expect(result.signalDays.Flawed).toBeCloseTo(175 / (0.6 * battles));
    expect(result.totalSignalDays).toBeCloseTo(
      result.signalDays.Fragmented + result.signalDays.Incomplete + result.signalDays.Flawed,
    );
  });

  // Legacy bug: a blank Cantina refresh box was parseInt('') = NaN, so every day count was NaN.
  it('treats a blank Cantina refresh box as 0 refreshes instead of NaN', () => {
    const result = calculateRelics({ relics, current: 5, desired: 7, cantinaRefreshes: null });
    expect(result.status).toBe('ok');
    for (const days of [...Object.values(result.signalDays), result.totalSignalDays]) {
      expect(Number.isFinite(days)).toBe(true);
    }
  });

  // Legacy bug: picking only one relic threw a TypeError; picking desired <= current gave negative amounts.
  it('returns no result until both relics are picked, and rejects going down', () => {
    expect(calculateRelics({ relics, current: 3, desired: null, cantinaRefreshes: 0 })).toBeNull();
    expect(calculateRelics({ relics, current: null, desired: 3, cantinaRefreshes: 0 })).toBeNull();
    expect(calculateRelics({ relics, current: 5, desired: 5, cantinaRefreshes: 0 }).status).toBe('invalid');
    expect(calculateRelics({ relics, current: 7, desired: 2, cantinaRefreshes: 0 }).status).toBe('invalid');
  });
});
