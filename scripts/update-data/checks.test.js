import { describe, expect, it } from 'vitest';
import { checkRelics, checkUnits, farmingCoverage, namesMovedToAnotherUnit } from './checks.js';

const makeUnits = (count) =>
  Array.from({ length: count }, (_, i) => ({ key: `unit-${i}`, baseId: `UNIT${i}`, name: `Unit ${i}`, combatType: 'character' }));

describe('checkUnits', () => {
  it('passes a normal update', () => {
    expect(checkUnits(makeUnits(100), makeUnits(98))).toEqual([]);
    expect(checkUnits(makeUnits(95), makeUnits(100))).toEqual([]); // exactly 5% fewer is allowed
  });

  it('fails when the unit count drops by more than 5%', () => {
    expect(checkUnits(makeUnits(94), makeUnits(100))).toEqual([
      'unit count dropped from 100 to 94 (more than 5%)',
    ]);
  });

  it('fails when a required field is missing', () => {
    const units = makeUnits(3);
    units[1] = { ...units[1], name: '' };
    delete units[2].combatType;
    expect(checkUnits(units, null)).toEqual(['unit #1 (UNIT1) is missing name', 'unit #2 (UNIT2) is missing combatType']);
  });

  it('fails on duplicate keys and on an empty list', () => {
    const units = makeUnits(2);
    units[1].key = units[0].key;
    expect(checkUnits(units, null)).toEqual(['two units share the key "unit-0": UNIT0 and UNIT1']);
    expect(checkUnits([], makeUnits(10))).toContain('no units at all');
  });
});

describe('checkRelics', () => {
  const levels = (max) => Object.fromEntries(Array.from({ length: max + 1 }, (_, i) => [String(i), {}]));

  it('fails if the max relic level goes down', () => {
    expect(checkRelics({ levels: levels(10) }, { levels: levels(9) })).toEqual([]);
    expect(checkRelics({ levels: levels(9) }, { levels: levels(10) })).toEqual(['max relic level dropped from 10 to 9']);
  });
});

describe('namesMovedToAnotherUnit', () => {
  // Real case: the game renamed AHSOKATANO to "Ahsoka Tano (Snips)" and gave "Ahsoka Tano"
  // to the Galactic Legend, GLAHSOKATANO.
  it('lists keys whose name now belongs to a different game unit', () => {
    const before = [{ key: 'ahsoka-tano', baseId: 'AHSOKATANO', name: 'Ahsoka Tano' }];
    const after = [
      { key: 'ahsoka-tano', baseId: 'GLAHSOKATANO', name: 'Ahsoka Tano' },
      { key: 'ahsoka-tano-snips', baseId: 'AHSOKATANO', name: 'Ahsoka Tano (Snips)' },
    ];
    expect(namesMovedToAnotherUnit(after, before)).toEqual([
      { key: 'ahsoka-tano', name: 'Ahsoka Tano', previousBaseId: 'AHSOKATANO', baseId: 'GLAHSOKATANO' },
    ]);
    expect(namesMovedToAnotherUnit(after, after)).toEqual([]);
    expect(namesMovedToAnotherUnit(after, null)).toEqual([]);
  });
});

describe('farmingCoverage', () => {
  it('lists new units without farming data, stale farming entries, and outdated locations', () => {
    const units = [
      { key: 'darth-vader', name: 'Darth Vader' },
      { key: 'vel-sartha', name: 'Vel Sartha' },
    ];
    const farming = {
      outdatedLocations: { 'Squad Arena Store': { reason: 'retired', since: '2026-05-04' } },
      units: {
        'darth-vader': { name: 'Darth Vader', locations: ['Squad Arena Store'] },
        'old-name': { name: 'Old Name', locations: [] },
      },
    };
    expect(farmingCoverage(units, farming)).toEqual({
      missingFarming: [{ key: 'vel-sartha', name: 'Vel Sartha' }],
      farmingWithoutUnit: [{ key: 'old-name', name: 'Old Name' }],
      outdated: [{ key: 'darth-vader', name: 'Darth Vader' }],
    });
  });
});
