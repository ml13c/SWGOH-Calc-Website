// Every unit in the game (units.json, sorted by name), with its node drops (nodes.json)
// and, if someone has checked it, its store info (farming.json). Shared by the
// calculators and the farming queue.
import { farmingUnit } from './calculators/farming.js';
import farming from './data/farming.json';
import nodes from './data/nodes.json';
import units from './data/units.json';

/** @type {Map<string, import('./calculators/farming.js').FarmingUnit>} */
export const ALL_UNITS = new Map(
  units.units.map((unit) => [
    unit.key,
    farmingUnit(unit, nodes.units[unit.key], farming.units[unit.key], farming.checked),
  ]),
);

export const UNITS_BY_TYPE = {
  character: [...ALL_UNITS.values()].filter((unit) => unit.combatType === 'character'),
  ship: [...ALL_UNITS.values()].filter((unit) => unit.combatType === 'ship'),
};

export const SIDE_LABELS = { light: 'Light Side', dark: 'Dark Side', neutral: 'Neutral' };
export const ROLE_LABELS = { attacker: 'Attacker', support: 'Support', tank: 'Tank', healer: 'Healer', capital: 'Capital ship' };
