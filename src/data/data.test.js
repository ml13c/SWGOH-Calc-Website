import { describe, expect, it } from 'vitest';
import farming from './farming.json';
import meta from './meta.json';
import nodes from './nodes.json';
import relics from './relics.json';
import rewards from './rewards.json';
import {
  farmingSchema,
  farmingUnitSchema,
  metaSchema,
  nodesSchema,
  relicsSchema,
  rewardsSchema,
  unitsSchema,
} from './schemas.js';
import units from './units.json';

describe('data files', () => {
  it.each([
    ['farming.json', farmingSchema, farming],
    ['units.json', unitsSchema, units],
    ['nodes.json', nodesSchema, nodes],
    ['relics.json', relicsSchema, relics],
    ['rewards.json', rewardsSchema, rewards],
    ['meta.json', metaSchema, meta],
  ])('%s passes its schema', (_file, schema, data) => {
    const result = schema.safeParse(data);
    expect(result.error?.issues ?? []).toEqual([]);
  });

  it('has both characters and ships', () => {
    const types = Object.values(farming.units).map((unit) => unit.combatType);
    expect(types.filter((t) => t === 'character').length).toBe(351);
    expect(types.filter((t) => t === 'ship').length).toBe(70);
  });

  // The game renamed the original Ahsoka to "Ahsoka Tano (Snips)" and gave "Ahsoka Tano" to
  // the Galactic Legend; the 2023 farming entry (LS 1-B Hard) belongs to Snips.
  it('keeps the Galactic Legend and the original Ahsoka Tano apart', () => {
    expect(farming.units['ahsoka-tano'].locations).toEqual(['Journey Guide: I Am No Jedi']);
    expect(nodes.units['ahsoka-tano']).toBeUndefined();
    expect(nodes.units['ahsoka-tano-snips']).toEqual([{ location: 'Light Side Battles: 1-B (Hard)', shardsPerWin: 2 }]);
  });

  it('only has node drops for units in units.json', () => {
    const keys = new Set(units.units.map((unit) => unit.key));
    expect(Object.keys(nodes.units).filter((key) => !keys.has(key))).toEqual([]);
  });

  it('only marks former nodes on units that are on no node now', () => {
    const marked = Object.entries(farming.units).filter(([, unit]) => unit.formerNodes);
    expect(marked.filter(([key]) => nodes.units[key]).map(([key]) => key)).toEqual([]);
  });

  // December 2026: the 2023 node data compared with the game's own campaign data.
  it('has the node fixes found in December 2026', () => {
    // moved in the Cantina rework
    expect(nodes.units['carth-onasi']).toEqual([{ location: 'Cantina Battles: 4-G', shardsPerWin: 2 }]);
    expect(nodes.units['ebon-hawk']).toEqual([{ location: 'Cantina Battles: 4-G', shardsPerWin: 1 }]);
    // the 2023 data said 1 shard a win
    expect(nodes.units['0-0-0']).toEqual([{ location: 'Dark Side Battles: 2-A (Hard)', shardsPerWin: 2 }]);
    // no longer on any node
    expect(nodes.units['darth-nihilus']).toBeUndefined();
    expect(farming.units['darth-nihilus'].formerNodes).toEqual(['Dark Side Battles: 9-A (Hard)']);
  });

  it('gives every farming entry a unit in units.json and the same combat type', () => {
    const byKey = new Map(units.units.map((unit) => [unit.key, unit]));
    for (const [key, unit] of Object.entries(farming.units)) {
      expect(byKey.get(key)?.combatType, key).toBe(unit.combatType);
    }
  });

  // Legacy bug: the old site showed "Chirrut ├Ämwe" and "Padm├⌐ Amidala".
  it('stores accented names as real UTF-8', () => {
    const names = Object.values(farming.units).map((unit) => unit.name);
    expect(names).toContain('Chirrut Îmwe');
    expect(names).toContain('Padmé Amidala');
  });
});

describe('schemas', () => {
  const unit = {
    name: 'Chirrut Îmwe',
    combatType: 'character',
    locations: ['Fleet Arena Store'],
    shipmentShardsPerDay: 5,
  };

  it('rejects mojibake names', () => {
    expect(farmingUnitSchema.safeParse(unit).success).toBe(true);
    expect(farmingUnitSchema.safeParse({ ...unit, name: 'Chirrut ├Ämwe' }).success).toBe(false);
    expect(farmingUnitSchema.safeParse({ ...unit, name: 'Chirrut Ã\u008emwe' }).success).toBe(false);
  });

  // Node drops are generated into nodes.json; a hand-typed copy would go stale.
  it('rejects energy nodes in farming.json, and node fields it no longer has', () => {
    const withNode = { ...unit, locations: ['Fleet Arena Store', 'Dark Side Battles: 4-A (Hard)'] };
    expect(farmingUnitSchema.safeParse(withNode).success).toBe(false);
    expect(farmingUnitSchema.safeParse({ ...unit, nodes: 1, shardsPerDrop: 2 }).success).toBe(false);
    expect(farmingUnitSchema.safeParse({ ...unit, formerNodes: ['Dark Side Battles: 9-A (Hard)'] }).success).toBe(true);
    expect(farmingUnitSchema.safeParse({ ...unit, formerNodes: ['Fleet Arena Store'] }).success).toBe(false);
  });

  it('rejects a node drop with no shards', () => {
    const drop = { location: 'Dark Side Battles: 4-A (Hard)', shardsPerWin: 0 };
    expect(nodesSchema.safeParse({ source: 'test', units: { kix: [drop] } }).success).toBe(false);
    expect(nodesSchema.safeParse({ source: 'test', units: { kix: [{ ...drop, shardsPerWin: 2 }] } }).success).toBe(true);
  });

  it('rejects a Territory Battle table with a missing star count', () => {
    const { 10: _removed, ...withoutTen } = rewards.territoryBattle.crystalsByStars;
    const broken = { ...rewards, territoryBattle: { ...rewards.territoryBattle, crystalsByStars: withoutTen } };
    expect(rewardsSchema.safeParse(broken).success).toBe(false);
  });
});
