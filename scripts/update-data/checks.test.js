import { describe, expect, it } from 'vitest';
import { checkNodes, checkRelics, checkUnits, farmingCoverage, namesMovedToAnotherUnit, nodeChanges } from './checks.js';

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

describe('checkNodes', () => {
  const nodesFor = (count) =>
    Object.fromEntries(Array.from({ length: count }, (_, i) => [`unit-${i}`, [{ location: 'Cantina Battles: 1-A', shardsPerWin: 2 }]]));

  it('allows the game to move a few units off nodes', () => {
    expect(checkNodes(nodesFor(90), nodesFor(100))).toEqual([]);
    expect(checkNodes(nodesFor(5), null)).toEqual([]);
  });

  it('fails when most node drops disappear at once (a broken read, not a game change)', () => {
    expect(checkNodes(nodesFor(89), nodesFor(100))).toEqual(['units on energy nodes dropped from 100 to 89 (more than 10%)']);
    expect(checkNodes({}, nodesFor(100))).toEqual(['no unit drops from any energy node']);
  });
});

describe('nodeChanges', () => {
  it('lists units whose node drops changed, for the run summary', () => {
    const units = [
      { key: 'carth-onasi', name: 'Carth Onasi' },
      { key: 'darth-nihilus', name: 'Darth Nihilus' },
      { key: 'kix', name: 'Kix' },
    ];
    const before = {
      'carth-onasi': [{ location: 'Cantina Battles: 8-E', shardsPerWin: 2 }],
      'darth-nihilus': [{ location: 'Dark Side Battles: 9-A (Hard)', shardsPerWin: 2 }],
      kix: [{ location: 'Light Side Battles: 1-D (Hard)', shardsPerWin: 2 }],
    };
    const after = {
      'carth-onasi': [{ location: 'Cantina Battles: 4-G', shardsPerWin: 2 }],
      kix: before.kix,
    };
    expect(nodeChanges(after, before, units)).toEqual([
      { key: 'carth-onasi', name: 'Carth Onasi', before: 'Cantina Battles: 8-E ×2', after: 'Cantina Battles: 4-G ×2' },
      { key: 'darth-nihilus', name: 'Darth Nihilus', before: 'Dark Side Battles: 9-A (Hard) ×2', after: 'no node' },
    ]);
    expect(nodeChanges(after, null, units)).toEqual([]);
  });
});
