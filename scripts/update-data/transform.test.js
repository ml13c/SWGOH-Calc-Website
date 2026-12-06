import { describe, expect, it } from 'vitest';
import { relicsSchema, unitsSchema } from '../../src/data/schemas.js';
import { buildRelicCosts, buildUnits, parseLocalization } from './transform.js';

// Trimmed-down game data in the shape swgoh-comlink returns (checked against the
// swgoh-utils/gamedata dump for game version 0.41.1, November 2026).
const unit = (baseId, rarity, extra = {}) => ({
  id: `${baseId}:STAR_${rarity}`,
  baseId,
  nameKey: `UNIT_${baseId}_NAME`,
  rarity,
  obtainable: true,
  obtainableTime: '0',
  combatType: 1,
  forceAlignment: 3,
  relicDefinition: { relicTierDefinitionId: [], upgradeTableId: 'relic_promotion_table' },
  ...extra,
});
const ingredient = (id, quantity) => ({ id, type: id === 'GRIND' ? 3 : 7, minQuantity: quantity, maxQuantity: quantity });

const gameData = {
  units: [
    unit('VADER', 6),
    unit('VADER', 7),
    unit('CHIRRUTIMWE', 7, { forceAlignment: 2 }),
    unit('EXECUTOR', 7, { combatType: 2, relicDefinition: null }),
    unit('NPC_ONLY', 7, { obtainable: false }),
    unit('FUTURE_UNIT', 7, { obtainableTime: '1767225600000' }),
  ],
  material: [
    { id: 'SCV_001', nameKey: 'SCV_001_NAME' },
    { id: 'SCV_002', nameKey: 'SCV_002_NAME' },
    { id: 'RM_001', nameKey: 'RM_001_NAME' },
  ],
  recipe: [
    { id: 'relic_promotion_recipe_01', ingredients: [ingredient('GRIND', 10000), ingredient('SCV_001', 40)] },
    {
      id: 'relic_promotion_recipe_02',
      ingredients: [ingredient('GRIND', 25000), ingredient('SCV_001', 30), ingredient('SCV_002', 40), ingredient('RM_001', 15)],
    },
  ],
  table: [
    {
      id: 'relic_promotion_table',
      row: [
        { key: 'TIER_02', value: 'relic_promotion_recipe_02' },
        { key: 'TIER_01', value: 'relic_promotion_recipe_01' },
      ],
    },
  ],
};

const texts = new Map([
  ['UNIT_VADER_NAME', 'Darth Vader'],
  ['UNIT_CHIRRUTIMWE_NAME', 'Chirrut Îmwe'],
  ['UNIT_EXECUTOR_NAME', 'Executor'],
  ['UNIT_NPC_ONLY_NAME', 'NPC'],
  ['UNIT_FUTURE_UNIT_NAME', 'Not Out Yet'],
  ['SCV_001_NAME', 'Carbonite Circuit Board'],
  ['SCV_002_NAME', 'Bronzium Wiring'],
  ['RM_001_NAME', 'Fragmented Signal Data'],
]);

describe('parseLocalization', () => {
  it('reads "KEY|value" lines from the Comlink English bundle', () => {
    const texts = parseLocalization({ 'Loc_ENG_US.txt': '# header\nUNIT_VADER_NAME|Darth Vader\r\nSCV_001_NAME|Carbonite Circuit Board\nA|b|c\n' });
    expect(texts.get('UNIT_VADER_NAME')).toBe('Darth Vader');
    expect(texts.get('SCV_001_NAME')).toBe('Carbonite Circuit Board');
    expect(texts.get('A')).toBe('b|c');
    expect(texts.has('# header')).toBe(false);
  });

  it('accepts an already-parsed key -> text map', () => {
    expect(parseLocalization({ 'Loc_ENG_US.txt': { UNIT_VADER_NAME: 'Darth Vader' } }).get('UNIT_VADER_NAME')).toBe('Darth Vader');
    expect(parseLocalization({ UNIT_VADER_NAME: 'Darth Vader' }).get('UNIT_VADER_NAME')).toBe('Darth Vader');
  });
});

describe('buildUnits', () => {
  it('keeps one row per obtainable unit, keyed by the name players see', () => {
    const { units, problems } = buildUnits(gameData, texts);
    expect(problems).toEqual([]);
    expect(units).toEqual([
      { key: 'chirrut-imwe', baseId: 'CHIRRUTIMWE', name: 'Chirrut Îmwe', combatType: 'character', alignment: 'light' },
      { key: 'darth-vader', baseId: 'VADER', name: 'Darth Vader', combatType: 'character', alignment: 'dark' },
      { key: 'executor', baseId: 'EXECUTOR', name: 'Executor', combatType: 'ship', alignment: 'dark' },
    ]);
    expect(unitsSchema.safeParse({ source: 'test', units }).success).toBe(true);
  });

  it('reports units with a missing name instead of writing them', () => {
    const { units, problems } = buildUnits({ ...gameData, units: [unit('NONAME', 7)] }, texts);
    expect(units).toEqual([]);
    expect(problems).toEqual(['unit NONAME is missing name']);
  });
});

describe('buildRelicCosts', () => {
  it('turns relic promotion recipes into cumulative costs with in-game names', () => {
    const relics = buildRelicCosts(gameData, texts);
    expect(relics.materialNames).toEqual({
      SCV_001: 'Carbonite Circuit Board',
      SCV_002: 'Bronzium Wiring',
      RM_001: 'Fragmented Signal Data',
      GRIND: 'Credits',
    });
    expect(relics.signalData).toEqual(['RM_001']);
    expect(relics.levels).toEqual({
      0: { SCV_001: 0, SCV_002: 0, RM_001: 0, GRIND: 0 },
      1: { SCV_001: 40, SCV_002: 0, RM_001: 0, GRIND: 10000 },
      2: { SCV_001: 70, SCV_002: 40, RM_001: 15, GRIND: 35000 },
    });
    expect(relicsSchema.safeParse({ source: 'test', checked: '2026-12-06', ...relics }).success).toBe(true);
  });

  it('fails loudly when a recipe or a material name is missing', () => {
    expect(() => buildRelicCosts({ ...gameData, recipe: gameData.recipe.slice(0, 1) }, texts)).toThrow(/relic_promotion_recipe_02/);
    const noNames = new Map([...texts].filter(([key]) => key !== 'SCV_002_NAME'));
    expect(() => buildRelicCosts(gameData, noNames)).toThrow(/SCV_002/);
  });

  it('fails when relic tiers have a gap', () => {
    const gappy = { ...gameData, table: [{ id: 'relic_promotion_table', row: [{ key: 'TIER_02', value: 'relic_promotion_recipe_02' }] }] };
    expect(() => buildRelicCosts(gappy, texts)).toThrow(/not 1\.\.1/);
  });
});
