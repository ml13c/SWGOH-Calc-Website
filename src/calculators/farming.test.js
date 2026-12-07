import { describe, expect, it } from 'vitest';
import farming from '../data/farming.json';
import nodes from '../data/nodes.json';
import units from '../data/units.json';
import {
  SHIPMENTS_UNKNOWN_NOTE,
  battlesPerDay,
  calculateFarming,
  farmingUnit,
  outdatedLocationWarnings,
  shardsRemaining,
} from './farming.js';
import { parseWholeNumber } from './input.js';

const nodeUnit = {
  key: 'node-unit',
  name: 'Node Unit',
  combatType: 'character',
  nodes: [{ location: 'Dark Side Battles: 1-A (Hard)', shardsPerWin: 2 }],
  locations: ['Dark Side Battles: 1-A (Hard)'],
  shipmentShardsPerDay: 0,
  storeInfoChecked: '2023-11-27',
  formerNodes: [],
};
const shipmentUnit = { ...nodeUnit, name: 'Store Unit', nodes: [], locations: [], shipmentShardsPerDay: 5 };
const unfarmableUnit = { ...nodeUnit, name: 'Event Unit', nodes: [], locations: [], shipmentShardsPerDay: 0 };

/** Every unit on the site, merged the way FarmingCalculator does. */
const allUnits = units.units.map((unit) =>
  farmingUnit(unit, nodes.units[unit.key], farming.units[unit.key], farming.checked),
);

function expectFiniteNumbers(result) {
  for (const [key, value] of Object.entries(result)) {
    if (typeof value === 'number') expect(Number.isFinite(value), `${key} = ${value}`).toBe(true);
  }
}

describe('shardsRemaining', () => {
  it('counts down from 330 using cumulative star totals plus current shards', () => {
    expect(shardsRemaining(0, 0)).toBe(330);
    expect(shardsRemaining(4, 0)).toBe(250);
    expect(shardsRemaining(4, 20)).toBe(230);
    expect(shardsRemaining(7, 0)).toBe(0);
  });

  it('treats blank shards as 0 and never goes below 0', () => {
    expect(shardsRemaining(6, null)).toBe(100);
    expect(shardsRemaining(6, 500)).toBe(0);
  });

  it('returns null without a valid star level', () => {
    expect(shardsRemaining(null, 0)).toBeNull();
    expect(shardsRemaining(8, 0)).toBeNull();
  });
});

describe('battlesPerDay', () => {
  it('is 5 free attempts plus 5 per refresh, blank meaning no refreshes', () => {
    expect(battlesPerDay(null)).toBe(5);
    expect(battlesPerDay(0)).toBe(5);
    expect(battlesPerDay(3)).toBe(20);
  });
});

describe('calculateFarming', () => {
  it('matches the legacy formula for a node unit', () => {
    // legacy: 250 / (1 node * 20 battles * 0.33 * 2 shards + 0 shipments)
    const result = calculateFarming({ unit: nodeUnit, stars: 4, shards: 0, refreshes: 3 });
    expect(result.status).toBe('ok');
    expect(result.shardsNeeded).toBe(250);
    expect(result.days).toBeCloseTo(250 / 13.2, 10);
  });

  it('uses shipments for store-only units', () => {
    const result = calculateFarming({ unit: shipmentUnit, stars: 0, shards: 0, refreshes: 0 });
    expect(result.days).toBe(66);
    expect(result.notes).toContain('This unit is not accessible through energy nodes.');
  });

  // Legacy bug: shards and refreshes were read from globals that stayed undefined until
  // their inputs fired an "input" event, so the first Submit gave "NaN days".
  it('gives a number, not NaN, when shards and refreshes were never typed', () => {
    const result = calculateFarming({
      unit: nodeUnit,
      stars: 3,
      shards: parseWholeNumber(''),
      refreshes: parseWholeNumber(''),
    });
    expect(result.status).toBe('ok');
    expectFiniteNumbers(result);
  });

  // Legacy bug: 0 nodes and 0 shipments divided by zero and showed "Infinity days".
  it('says a unit with no node and no shipment cannot be farmed instead of Infinity', () => {
    const result = calculateFarming({ unit: unfarmableUnit, stars: 0, shards: 0, refreshes: 0 });
    expect(result.status).toBe('unfarmable');
    expect(result.days).toBeNull();
    expectFiniteNumbers(result);
  });

  it('counts nodes only, and says so, when store shipments are not checked yet', () => {
    const unit = { ...nodeUnit, shipmentShardsPerDay: null };
    const result = calculateFarming({ unit, stars: 4, shards: 0, refreshes: 3 });
    expect(result).toMatchObject({ status: 'ok', shipmentsUnknown: true, shipmentShardsPerDay: 0 });
    expect(result.days).toBeCloseTo(250 / 13.2, 10);
    expect(result.notes).toContain(SHIPMENTS_UNKNOWN_NOTE);
    expectFiniteNumbers(result);
  });

  it('says "unknown", not "cannot be farmed", when there is no node and shipments are not checked', () => {
    const eventUnit = { ...unfarmableUnit, shipmentShardsPerDay: null };
    const result = calculateFarming({ unit: eventUnit, stars: 0, shards: 0, refreshes: 0 });
    expect(result).toMatchObject({ status: 'unknown', days: null });
    expectFiniteNumbers(result);
    expect(calculateFarming({ unit: eventUnit, stars: 7, shards: 0, refreshes: 0 }).status).toBe('done');
  });

  it('reports done at 7 stars, even for units that cannot be farmed', () => {
    expect(calculateFarming({ unit: unfarmableUnit, stars: 7, shards: 0, refreshes: 0 })).toMatchObject({
      status: 'done',
      days: 0,
    });
  });

  it('returns null (no result yet) for missing or invalid input', () => {
    expect(calculateFarming({ unit: null, stars: 3, shards: 0, refreshes: 0 })).toBeNull();
    expect(calculateFarming({ unit: nodeUnit, stars: null, shards: 0, refreshes: 0 })).toBeNull();
    expect(calculateFarming({ unit: nodeUnit, stars: 3, shards: -1, refreshes: 0 })).toBeNull();
    expect(calculateFarming({ unit: nodeUnit, stars: 3, shards: 0, refreshes: 1.5 })).toBeNull();
  });

  it('adds up shards from every node, each with its own amount', () => {
    const twoNodes = {
      ...nodeUnit,
      nodes: [
        { location: 'Dark Side Battles: 1-A (Hard)', shardsPerWin: 2 },
        { location: 'Cantina Battles: 1-B', shardsPerWin: 1 },
      ],
    };
    const result = calculateFarming({ unit: twoNodes, stars: 0, shards: 0, refreshes: 0 });
    expect(result.nodeShardsPerDay).toBeCloseTo(5 * 0.33 * 3, 10);
    expect(result.notes).not.toContain('Unit not accelerated (only drops 1 shard).');
  });

  it('never returns NaN or Infinity for any unit on the site', () => {
    expect(allUnits).toHaveLength(units.units.length);
    for (const unit of allUnits) {
      for (const stars of [0, 3, 6, 7]) {
        const result = calculateFarming({ unit, stars, shards: null, refreshes: null });
        expect(result).not.toBeNull();
        expectFiniteNumbers(result);
      }
    }
  });
});

describe('outdatedLocationWarnings', () => {
  const outdated = { 'Squad Arena Store': { reason: 'Squad Arena was retired.', since: '2026-05-04' } };

  it('warns about flagged locations, and says when the day count relies on that store', () => {
    const storeOnly = { ...shipmentUnit, locations: ['Squad Arena Store'] };
    expect(outdatedLocationWarnings(storeOnly, outdated)).toEqual([
      { location: 'Squad Arena Store', reason: 'Squad Arena was retired.', affectsDays: true },
    ]);
    const noShipments = { ...unfarmableUnit, locations: ['Squad Arena Store'] };
    expect(outdatedLocationWarnings(noShipments, outdated)[0].affectsDays).toBe(false);
  });

  it('returns nothing for units without flagged locations or with no flags at all', () => {
    expect(outdatedLocationWarnings(nodeUnit, outdated)).toEqual([]);
    expect(outdatedLocationWarnings(nodeUnit, undefined)).toEqual([]);
    expect(outdatedLocationWarnings(null, outdated)).toEqual([]);
  });

  it('flags the 17 Squad Arena Store units in farming.json', () => {
    const flagged = allUnits.filter((unit) => outdatedLocationWarnings(unit, farming.outdatedLocations).length > 0);
    expect(flagged.length).toBe(17);
  });
});

describe('farmingUnit', () => {
  const unit = { key: 'kix', name: 'Kix', combatType: 'character' };
  const drops = [{ location: 'Light Side Battles: 1-D (Hard)', shardsPerWin: 2 }];

  it('puts node drops from game data first, then hand-checked stores and events', () => {
    const entry = { locations: ['Marquee event'], shipmentShardsPerDay: null, checked: '2026-12-06' };
    expect(farmingUnit(unit, drops, entry, '2023-11-27')).toEqual({
      ...unit,
      nodes: drops,
      locations: ['Light Side Battles: 1-D (Hard)', 'Marquee event'],
      shipmentShardsPerDay: null,
      storeInfoChecked: '2026-12-06',
      formerNodes: [],
      factions: [],
    });
  });

  // A unit the monthly update just added: no farming.json entry yet.
  it('treats a unit with no farming.json entry as store info not checked', () => {
    const merged = farmingUnit(unit, drops, undefined, '2023-11-27');
    expect(merged).toMatchObject({ shipmentShardsPerDay: null, storeInfoChecked: null, locations: [drops[0].location] });
    expect(calculateFarming({ unit: merged, stars: 0, shards: 0, refreshes: 0 }).status).toBe('ok');
    expect(calculateFarming({ unit: farmingUnit(unit, undefined, undefined, '2023-11-27'), stars: 0, shards: 0, refreshes: 0 }).status).toBe('unknown');
  });

  it('only reports former nodes while the unit is on no node', () => {
    const entry = { locations: [], shipmentShardsPerDay: 0, formerNodes: ['Dark Side Battles: 9-A (Hard)'] };
    expect(farmingUnit(unit, undefined, entry, '2023-11-27').formerNodes).toEqual(['Dark Side Battles: 9-A (Hard)']);
    expect(farmingUnit(unit, drops, entry, '2023-11-27').formerNodes).toEqual([]);
  });
});

describe('parseWholeNumber', () => {
  it('accepts whole numbers and rejects everything else', () => {
    expect(parseWholeNumber('12')).toBe(12);
    expect(parseWholeNumber(' 3 ')).toBe(3);
    expect(parseWholeNumber(4)).toBe(4);
    expect(parseWholeNumber('')).toBeNull();
    expect(parseWholeNumber('-2')).toBeNull();
    expect(parseWholeNumber('1.5')).toBeNull();
    expect(parseWholeNumber('abc')).toBeNull();
    expect(parseWholeNumber(undefined)).toBeNull();
  });
});
