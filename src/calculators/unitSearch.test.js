import { describe, expect, it } from 'vitest';
import farming from '../data/farming.json';
import nodes from '../data/nodes.json';
import units from '../data/units.json';
import { farmingUnit } from './farming.js';
import { factionOptions, farmSources, filterUnits, searchText } from './unitSearch.js';

const unit = (name, extra = {}) => ({
  key: searchText(name).replaceAll(' ', '-'),
  name,
  combatType: 'character',
  alignment: 'dark',
  role: 'attacker',
  leader: false,
  nodes: [],
  locations: [],
  shipmentShardsPerDay: 0,
  storeInfoChecked: null,
  formerNodes: [],
  factions: [],
  ...extra,
});

const vader = unit('Darth Vader', {
  leader: true,
  factions: ['Empire', 'Sith'],
  locations: ['Fleet Arena Store', 'Hyperdrive Bundle', 'Military Might', 'Achievements'],
  shipmentShardsPerDay: 5,
});
const chirrut = unit('Chirrut Îmwe', { alignment: 'light', role: 'tank' });
const kix = unit('Kix', {
  alignment: 'light',
  role: 'healer',
  nodes: [{ location: 'Light Side Battles: 1-D (Hard)', shardsPerWin: 2 }],
  locations: ['Light Side Battles: 1-D (Hard)', 'Marquee event'],
  shipmentShardsPerDay: null,
});
const bane = unit('Darth Bane', {
  factions: ['Sith'], locations: ['Conquest', 'Proving Grounds'], shipmentShardsPerDay: null });
const hondo = unit('Pirate King Hondo Ohnaka', { alignment: 'neutral', locations: ['Journey Guide: Tales of the Pirate King'] });
const all = [vader, chirrut, kix, bane, hondo];

describe('searchText', () => {
  it('ignores case, accents and punctuation', () => {
    expect(searchText('Chirrut Îmwe')).toBe('chirrut imwe');
    expect(searchText('CC-2224 "Cody"')).toBe('cc 2224 cody');
    expect(searchText("Darth Vader (Duel's End)")).toBe('darth vader duels end');
  });
});

describe('farmSources', () => {
  it('tags energy nodes from game data and the hand-checked stores and events', () => {
    expect([...farmSources(kix)].sort()).toEqual(['event', 'light-side', 'nodes']);
    expect([...farmSources(vader)].sort()).toEqual(['event', 'no-node', 'store']);
    expect([...farmSources(bane)].sort()).toEqual(['conquest', 'event', 'no-node']);
    expect([...farmSources(hondo)].sort()).toEqual(['journey-guide', 'no-node']);
  });

  it('tags every unit on the site with at least one source', () => {
    for (const row of units.units) {
      const merged = farmingUnit(row, nodes.units[row.key], farming.units[row.key], farming.checked);
      expect(farmSources(merged).size, row.name).toBeGreaterThan(0);
    }
  });
});

describe('filterUnits', () => {
  const names = (filters) => filterUnits(all, filters).map((u) => u.name);

  it('returns everything with no filters', () => {
    expect(names({})).toHaveLength(all.length);
  });

  it('searches by every word of the name, ignoring accents and order', () => {
    expect(names({ query: 'vader' })).toEqual(['Darth Vader']);
    expect(names({ query: 'darth' })).toEqual(['Darth Vader', 'Darth Bane']);
    expect(names({ query: 'imwe chir' })).toEqual(['Chirrut Îmwe']);
    expect(names({ query: 'Îmwe' })).toEqual(['Chirrut Îmwe']);
    expect(names({ query: 'nobody' })).toEqual([]);
  });

  it('filters by side, role (leader is its own option) and where they farm', () => {
    expect(names({ side: 'light' })).toEqual(['Chirrut Îmwe', 'Kix']);
    expect(names({ role: 'tank' })).toEqual(['Chirrut Îmwe']);
    expect(names({ role: 'leader' })).toEqual(['Darth Vader']);
    expect(names({ source: 'store' })).toEqual(['Darth Vader']);
    expect(names({ source: 'nodes' })).toEqual(['Kix']);
    expect(names({ source: 'conquest' })).toEqual(['Darth Bane']);
    expect(names({ side: 'dark', query: 'darth', source: 'conquest' })).toEqual(['Darth Bane']);
  });

  it('filters by faction, from the tags the units have', () => {
    expect(factionOptions(all)).toEqual(['Empire', 'Sith']);
    expect(names({ faction: 'Sith' })).toEqual(['Darth Vader', 'Darth Bane']);
    expect(names({ faction: 'Empire', query: 'bane' })).toEqual([]);
  });

  it('every unit on the site has its faction tags, and the filter lists them all', () => {
    const merged = units.units.map((row) => farmingUnit(row, nodes.units[row.key], farming.units[row.key], farming.checked));
    expect(merged.find((u) => u.key === 'darth-vader').factions).toEqual(['Empire', 'Sith']);
    expect(factionOptions(merged).length).toBeGreaterThan(30);
  });
});
