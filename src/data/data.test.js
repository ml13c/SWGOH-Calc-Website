import { describe, expect, it } from 'vitest';
import farming from './farming.json';
import meta from './meta.json';
import relics from './relics.json';
import rewards from './rewards.json';
import { farmingSchema, farmingUnitSchema, metaSchema, relicsSchema, rewardsSchema, unitsSchema } from './schemas.js';
import units from './units.json';

describe('data files', () => {
  it.each([
    ['farming.json', farmingSchema, farming],
    ['units.json', unitsSchema, units],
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
    expect(farming.units['ahsoka-tano']).toMatchObject({ locations: ['Journey Guide: I Am No Jedi'], nodes: 0 });
    expect(farming.units['ahsoka-tano-snips'].locations).toContain('Light Side Battles: 1-B (Hard)');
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
    nodes: 0,
    shardsPerDrop: 0,
    shipmentShardsPerDay: 5,
  };

  it('rejects mojibake names', () => {
    expect(farmingUnitSchema.safeParse(unit).success).toBe(true);
    expect(farmingUnitSchema.safeParse({ ...unit, name: 'Chirrut ├Ämwe' }).success).toBe(false);
    expect(farmingUnitSchema.safeParse({ ...unit, name: 'Chirrut Ã\u008emwe' }).success).toBe(false);
  });

  it('rejects a node unit with no shards per drop', () => {
    expect(farmingUnitSchema.safeParse({ ...unit, nodes: 1, shardsPerDrop: 0 }).success).toBe(false);
  });

  it('rejects a Territory Battle table with a missing star count', () => {
    const { 10: _removed, ...withoutTen } = rewards.territoryBattle.crystalsByStars;
    const broken = { ...rewards, territoryBattle: { ...rewards.territoryBattle, crystalsByStars: withoutTen } };
    expect(rewardsSchema.safeParse(broken).success).toBe(false);
  });
});
