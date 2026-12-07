import { describe, expect, it } from 'vitest';
import { nodesSchema, relicsSchema, unitsSchema } from '../../src/data/schemas.js';
import { buildNodes, buildRelicCosts, buildUnits, factionNames, nodeLabel, parseLocalization } from './transform.js';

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
  categoryId: ['alignment_dark', 'role_attacker', 'role_leader', 'profession_sith', 'affiliation_empire', 'raid_x_allowed', 'selftag_vader'],
  ...extra,
});
const ingredient = (id, quantity) => ({ id, type: id === 'GRIND' ? 3 : 7, minQuantity: quantity, maxQuantity: quantity });

const gameData = {
  units: [
    unit('VADER', 6),
    unit('VADER', 7),
    unit('CHIRRUTIMWE', 7, { forceAlignment: 2, categoryId: ['alignment_light', 'role_tank', 'affiliation_rogue_one'] }),
    unit('EXECUTOR', 7, { combatType: 2, relicDefinition: null, categoryId: ['role_capital'] }),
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
  // Unit tags. Only "visible" ones are shown to players; roles and sides are stored separately.
  category: [
    { id: 'affiliation_empire', descKey: 'CATEGORY_EMPIRE', visible: true },
    { id: 'profession_sith', descKey: 'CATEGORY_SITH', visible: true },
    { id: 'affiliation_rogue_one', descKey: 'CATEGORY_ROGUEONE', visible: true },
    { id: 'role_attacker', descKey: 'CATEGORY_ATTACKER', visible: true },
    { id: 'alignment_dark', descKey: 'CATEGORY_DARK', visible: false },
    { id: 'raid_x_allowed', descKey: 'CATEGORY_RAID', visible: true },
    { id: 'selftag_vader', descKey: 'UNIT_VADER_NAME', visible: false },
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
  ['CATEGORY_EMPIRE', 'Empire'],
  ['CATEGORY_SITH', 'Sith'],
  ['CATEGORY_ROGUEONE', 'Rogue One'],
  ['CATEGORY_ATTACKER', 'Attacker'],
  ['CATEGORY_DARK', 'Dark Side'],
  ['CATEGORY_RAID', '[c][ffff33]Some Raid[-][/c]'],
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
      { key: 'chirrut-imwe', baseId: 'CHIRRUTIMWE', name: 'Chirrut Îmwe', combatType: 'character', alignment: 'light', role: 'tank', leader: false, factions: ['Rogue One'] },
      { key: 'darth-vader', baseId: 'VADER', name: 'Darth Vader', combatType: 'character', alignment: 'dark', role: 'attacker', leader: true, factions: ['Empire', 'Sith'] },
      { key: 'executor', baseId: 'EXECUTOR', name: 'Executor', combatType: 'ship', alignment: 'dark', role: 'capital', leader: false, factions: [] },
    ]);
    expect(unitsSchema.safeParse({ source: 'test', units }).success).toBe(true);
  });

  it('reports units with a missing name instead of writing them', () => {
    const { units, problems } = buildUnits({ ...gameData, units: [unit('NONAME', 7)] }, texts);
    expect(units).toEqual([]);
    expect(problems).toEqual(['unit NONAME is missing name']);
  });

  it('reports a unit without exactly one main role (attacker, support, tank, healer, capital)', () => {
    const units = [unit('LEADERONLY', 7, { categoryId: ['role_leader'] }), unit('TWO', 7, { categoryId: ['role_tank', 'role_healer'] })];
    const named = new Map([...texts, ['UNIT_LEADERONLY_NAME', 'Leader Only'], ['UNIT_TWO_NAME', 'Two Roles']]);
    expect(buildUnits({ ...gameData, units }, named).problems).toEqual([
      'unit LEADERONLY has no main role',
      'unit TWO has several main roles (role_tank, role_healer)',
    ]);
  });
});

describe('factionNames', () => {
  it('keeps the tags players see: visible, not a role or side, no raid markup', () => {
    expect([...factionNames(gameData.category, texts)]).toEqual([
      ['affiliation_empire', 'Empire'],
      ['profession_sith', 'Sith'],
      ['affiliation_rogue_one', 'Rogue One'],
    ]);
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

// Campaign data in the game's shape: campaign -> map (chapter) -> difficulty -> node -> mission.
const mission = (id, descKey, rewards, firstClear = []) => ({
  id,
  descKey,
  rewardPreview: rewards.map(([rewardId, quantity]) => ({ id: rewardId, type: 7, minQuantity: quantity, maxQuantity: quantity })),
  firstCompleteRewardPreview: firstClear.map(([rewardId, quantity]) => ({ id: rewardId, type: 7, minQuantity: quantity, maxQuantity: quantity })),
});
const campaign = (id, mapId, missions) => ({
  id,
  campaignMap: [{ id: mapId, campaignNodeDifficultyGroup: [{ campaignNodeDifficulty: 5, campaignNode: [{ id: 'N01', campaignNodeMission: missions }] }] }],
});
const shard = (baseId) => ({ id: `unitshard_${baseId}`, nameKey: `UNIT_${baseId}_NAME`, unitDefReference: `${baseId}:SEVEN_STAR` });
const nodeGameData = {
  ...gameData,
  material: [...gameData.material, shard('VADER'), shard('CHIRRUTIMWE'), shard('EXECUTOR'), shard('NPC_ONLY')],
  campaign: [
    campaign('C01D', 'M04', [
      mission('Mi03', 'MISSION_TU40_DARKSIDEBATTLE_HARD_4A_DESC', [['GRIND', 1000], ['unitshard_VADER', 2], ['unitshard_NPC_ONLY', 1]]),
    ]),
    campaign('C01H', 'M05', [mission('Mi02', 'MISSION_TU40_CANTINABATTLE_5B_DESC', [['unitshard_CHIRRUTIMWE', 2]])]),
    campaign('C01SP', 'M01', [mission('Mi02', 'SHORT_C01SP_SHP01_Mi02_DIFF01_HARD_DESC_V2', [['unitshard_EXECUTOR', 1], ['unitshard_VADER', 1]])]),
    // Not an energy node campaign, and a first-clear-only reward: both ignored.
    campaign('EVENTS', 'MARQUEE', [mission('Mi01', 'X', [['unitshard_CHIRRUTIMWE', 50]])]),
    campaign('C01L', 'M01', [mission('Mi02', 'MISSION_TU40_LIGHTSIDEBATTLE_HARD_1A_DESC', [], [['unitshard_CHIRRUTIMWE', 5]])]),
  ],
};

describe('nodeLabel', () => {
  it('reads the label players see from the mission keys', () => {
    expect(nodeLabel('C01D', 'M04', 'MISSION_TU40_DARKSIDEBATTLE_HARD_4A_DESC')).toBe('Dark Side Battles: 4-A (Hard)');
    expect(nodeLabel('C01L', 'M09', 'MISSION_TU40_LIGHTSIDEBATTLE_HARD_9C_DESC')).toBe('Light Side Battles: 9-C (Hard)');
    expect(nodeLabel('C01H', 'M05', 'MISSION_TU40_CANTINABATTLE_5B_DESC')).toBe('Cantina Battles: 5-B');
    expect(nodeLabel('C01SP', 'M01', 'SHORT_C01SP_SHP01_Mi02_DIFF01_HARD_DESC_V2')).toBe('Fleet Battles: 1-B (Hard)');
  });

  it('refuses keys it does not understand, or that name another chapter', () => {
    expect(nodeLabel('C01D', 'M04', 'SOMETHING_NEW')).toBeNull();
    expect(nodeLabel('C01D', 'M05', 'MISSION_TU40_DARKSIDEBATTLE_HARD_4A_DESC')).toBeNull();
    expect(nodeLabel('EVENTS', 'M04', 'MISSION_TU40_DARKSIDEBATTLE_HARD_4A_DESC')).toBeNull();
  });
});

describe('buildNodes', () => {
  const { units } = buildUnits(nodeGameData, texts);

  it('lists every energy node that drops each unit, with shards per win', () => {
    const { nodes, problems } = buildNodes(nodeGameData, units);
    expect(problems).toEqual([]);
    expect(nodes).toEqual({
      'chirrut-imwe': [{ location: 'Cantina Battles: 5-B', shardsPerWin: 2 }],
      'darth-vader': [
        { location: 'Dark Side Battles: 4-A (Hard)', shardsPerWin: 2 },
        { location: 'Fleet Battles: 1-B (Hard)', shardsPerWin: 1 },
      ],
      executor: [{ location: 'Fleet Battles: 1-B (Hard)', shardsPerWin: 1 }],
    });
    expect(nodesSchema.safeParse({ source: 'test', units: nodes }).success).toBe(true);
  });

  it('reports nodes it cannot label, and shard amounts that are a range', () => {
    const odd = {
      ...nodeGameData,
      campaign: [
        campaign('C01D', 'M04', [
          mission('Mi03', 'SOMETHING_NEW', [['unitshard_VADER', 2]]),
          { ...mission('Mi04', 'MISSION_TU40_DARKSIDEBATTLE_HARD_4B_DESC', []), rewardPreview: [{ id: 'unitshard_VADER', minQuantity: 1, maxQuantity: 3 }] },
        ]),
      ],
    };
    const { nodes, problems } = buildNodes(odd, units);
    expect(nodes).toEqual({});
    expect(problems).toEqual([
      `node C01D/M04/Mi03 drops VADER but its label can't be read from "SOMETHING_NEW"`,
      'Dark Side Battles: 4-B (Hard) drops 1-3 VADER shards, expected a fixed amount',
    ]);
  });
});
