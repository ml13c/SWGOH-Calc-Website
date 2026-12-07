import { describe, expect, it } from 'vitest';
import { BATTLES_PER_REFRESH, NODE_DROP_RATE } from '../constants.js';
import { addToQueuePath, energyTypes, parseQueue, planQueue, queueParam } from './queue.js';

const unit = (key, nodes, shipmentShardsPerDay = 0) => ({
  key,
  name: key,
  combatType: 'character',
  nodes: nodes.map((location) => ({ location, shardsPerWin: 1 })),
  locations: nodes,
  shipmentShardsPerDay,
  factions: [],
  formerNodes: [],
});

// One node, 1 shard a win, no refreshes: 5 battles x 33% = 1.65 shards a day.
const perDay = BATTLES_PER_REFRESH * NODE_DROP_RATE;
const UNITS = {
  a: unit('a', ['Dark Side Battles: 1-A (Hard)']),
  b: unit('b', ['Light Side Battles: 2-B (Hard)']),
  c: unit('c', ['Cantina Battles: 3-C']),
  both: unit('both', ['Dark Side Battles: 4-A (Hard)', 'Cantina Battles: 5-B']),
  ship: unit('ship', ['Fleet Battles: 1-B (Hard)']),
  store: unit('store', [], 5),
  mixed: unit('mixed', ['Dark Side Battles: 6-A (Hard)'], 2),
  unknown: unit('unknown', [], null),
  none: unit('none', [], 0),
};
const find = (key) => UNITS[key];
const entry = (key, stars = '0', shards = '') => ({ key, stars, shards });

describe('energyTypes', () => {
  it('Light and Dark Side share normal energy; Cantina and Fleet have their own', () => {
    expect(energyTypes(UNITS.a)).toEqual(['normal']);
    expect(energyTypes(UNITS.both)).toEqual(['normal', 'cantina']);
    expect(energyTypes(UNITS.ship)).toEqual(['fleet']);
    expect(energyTypes(UNITS.store)).toEqual([]);
  });
});

describe('queue in the URL', () => {
  it('reads key.stars.shards, drops unknown units and bad star levels, and keeps each unit once', () => {
    const values = ['a.3.10', 'b.7', 'c', 'nobody.2', 'a.9', 'b.x', 'ship.2.-1', 'store.1.0', 'b.5.4'];
    expect(parseQueue(values, (key) => key in UNITS)).toEqual([
      entry('a', '3', '10'),
      entry('c'),
      entry('ship', '2'),
      entry('store', '1'),
      entry('b', '5', '4'),
    ]);
  });

  it('writes the short form', () => {
    expect(queueParam(entry('a', '3', '10'))).toBe('a.3.10');
    expect(queueParam(entry('a', '3'))).toBe('a.3');
  });

  it('adds a unit to a saved queue, or updates it in place', () => {
    expect(addToQueuePath('', entry('a', '3'))).toEqual({ path: '/queue?u=a.3', updated: false, count: 1 });
    const saved = '/queue?u=a.3&u=b.5&refresh=2';
    expect(addToQueuePath(saved, entry('c', '1', '4'))).toEqual({
      path: '/queue?refresh=2&u=a.3&u=b.5&u=c.1.4',
      updated: false,
      count: 3,
    });
    expect(addToQueuePath(saved, entry('a', '6', '20')).path).toBe('/queue?refresh=2&u=a.6.20&u=b.5');
  });
});

describe('planQueue', () => {
  it('farms one unit at a time per energy type, quickest first', () => {
    // a needs 330 shards, b needs 100 (from 6 stars): both use normal energy.
    const plan = planQueue([entry('a'), entry('b', '6')], find, 0);
    expect(plan.planned.map((p) => p.unit.key)).toEqual(['b', 'a']);
    expect(plan.planned[0]).toMatchObject({ start: 0, energy: ['normal'] });
    expect(plan.planned[0].finish).toBeCloseTo(100 / perDay);
    expect(plan.planned[1].start).toBeCloseTo(100 / perDay);
    expect(plan.totalDays).toBeCloseTo(430 / perDay);
  });

  it('keeps the order units were added in when asked', () => {
    const plan = planQueue([entry('a'), entry('b', '6')], find, 0, 'added');
    expect(plan.planned.map((p) => p.unit.key)).toEqual(['a', 'b']);
    expect(plan.totalDays).toBeCloseTo(430 / perDay);
  });

  it('farms units on different energy types side by side', () => {
    const plan = planQueue([entry('a'), entry('c'), entry('ship')], find, 0);
    expect(plan.planned.every((p) => p.start === 0)).toBe(true);
    expect(plan.totalDays).toBeCloseTo(330 / perDay);
  });

  it('a unit on two energy types waits for both', () => {
    const plan = planQueue([entry('b', '6'), entry('c', '6'), entry('both')], find, 0);
    const both = plan.planned.find((p) => p.unit.key === 'both');
    expect(both.start).toBeCloseTo(100 / perDay);
    expect(both.energy).toEqual(['normal', 'cantina']);
  });

  it('counts store shipments from day 0, even while a unit waits for its turn', () => {
    const plan = planQueue([entry('a', '6'), entry('mixed', '6')], find, 0);
    const [first, second] = plan.planned;
    expect(first.unit.key).toBe('mixed'); // 100 shards at 1.65 + 2 a day: quicker
    const start = 100 / (perDay + 2);
    expect(second.start).toBeCloseTo(start);
    expect(second.finish).toBeCloseTo(start + 100 / perDay);
    // A store-only unit is never blocked by nodes.
    const store = planQueue([entry('a'), entry('store')], find, 0).planned.find((p) => p.unit.key === 'store');
    expect(store).toMatchObject({ start: 0, energy: [] });
    expect(store.finish).toBeCloseTo(330 / 5);
  });

  it('lists units with no day count separately, and counts units at 7 stars as done', () => {
    const plan = planQueue([entry('unknown'), entry('none'), entry('a', '7'), entry('gone')], find, 0);
    expect(plan.noDayCount.map((p) => [p.unit.key, p.result.status])).toEqual([
      ['unknown', 'unknown'],
      ['none', 'unfarmable'],
    ]);
    expect(plan.planned.map((p) => [p.unit.key, p.finish])).toEqual([['a', 0]]);
    expect(plan.totalDays).toBe(0);
  });

  it('never returns NaN or Infinity', () => {
    const plan = planQueue([], find, 0);
    expect(plan.totalDays).toBe(0);
    for (const refreshes of [0, 3, null]) {
      const { planned, totalDays } = planQueue(Object.keys(UNITS).map((key) => entry(key)), find, refreshes);
      expect(Number.isFinite(totalDays)).toBe(true);
      for (const item of planned) expect(Number.isFinite(item.finish) && Number.isFinite(item.start)).toBe(true);
    }
  });
});
