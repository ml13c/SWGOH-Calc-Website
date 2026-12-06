// Safety checks run before any generated file is written (see CLAUDE.md,
// "Monthly auto-update"). Pure functions: they return problems, they don't exit.
// Don't loosen these to make a run pass; find out why the data looks wrong.

/** Abort if the unit count drops by more than this fraction. */
export const MAX_UNIT_COUNT_DROP = 0.05;

/**
 * @param {object[]} units      newly built units
 * @param {object[] | null} previousUnits  units.json currently in the repo (null on the first run)
 * @returns {string[]} errors; empty means safe to publish
 */
export function checkUnits(units, previousUnits) {
  const errors = [];
  units.forEach((unit, index) => {
    for (const field of ['baseId', 'name', 'combatType']) {
      if (!unit[field]) errors.push(`unit #${index} (${unit.baseId ?? '?'}) is missing ${field}`);
    }
  });

  const seen = new Map();
  for (const unit of units) {
    if (seen.has(unit.key)) errors.push(`two units share the key "${unit.key}": ${seen.get(unit.key)} and ${unit.baseId}`);
    seen.set(unit.key, unit.baseId);
  }

  if (units.length === 0) errors.push('no units at all');
  if (previousUnits?.length) {
    const minimum = Math.ceil(previousUnits.length * (1 - MAX_UNIT_COUNT_DROP));
    if (units.length < minimum) {
      errors.push(
        `unit count dropped from ${previousUnits.length} to ${units.length} (more than ${MAX_UNIT_COUNT_DROP * 100}%)`,
      );
    }
  }
  return errors;
}

/**
 * @param {{ levels: Record<string, Record<string, number>> }} relics  newly built
 * @param {{ levels: Record<string, unknown> } | null} previousRelics
 * @returns {string[]} errors
 */
export function checkRelics(relics, previousRelics) {
  const errors = [];
  const maxLevel = Object.keys(relics.levels).length - 1;
  const previousMax = previousRelics ? Object.keys(previousRelics.levels).length - 1 : 0;
  if (maxLevel < 1) errors.push('no relic levels');
  if (maxLevel < previousMax) errors.push(`max relic level dropped from ${previousMax} to ${maxLevel}`);
  return errors;
}

/**
 * Report (not errors): how units.json and the hand-maintained farming.json line up.
 *
 * @param {object[]} units
 * @param {{ units: Record<string, { name: string, locations: string[] }>, outdatedLocations?: Record<string, unknown> }} farming
 */
export function farmingCoverage(units, farming) {
  const unitKeys = new Set(units.map((unit) => unit.key));
  const outdated = Object.keys(farming.outdatedLocations ?? {});
  return {
    missingFarming: units.filter((unit) => !farming.units[unit.key]),
    farmingWithoutUnit: Object.entries(farming.units)
      .filter(([key]) => !unitKeys.has(key))
      .map(([key, unit]) => ({ key, name: unit.name })),
    outdated: Object.entries(farming.units)
      .filter(([, unit]) => unit.locations.some((location) => outdated.includes(location)))
      .map(([key, unit]) => ({ key, name: unit.name })),
  };
}

/**
 * Keys whose name now belongs to a different game unit. This happens when the game
 * renames a unit and gives its old name to a new one: "Ahsoka Tano" became "Ahsoka Tano
 * (Snips)" and the Galactic Legend took "Ahsoka Tano". farming.json is keyed by name, so
 * its entry silently starts describing the wrong unit. Not fatal: listed in the summary.
 *
 * @param {{ key: string, baseId: string, name: string }[]} units
 * @param {{ key: string, baseId: string }[] | null} previousUnits
 * @returns {{ key: string, name: string, previousBaseId: string, baseId: string }[]}
 */
export function namesMovedToAnotherUnit(units, previousUnits) {
  if (!previousUnits) return [];
  const previous = new Map(previousUnits.map((unit) => [unit.key, unit.baseId]));
  return units
    .filter((unit) => previous.has(unit.key) && previous.get(unit.key) !== unit.baseId)
    .map((unit) => ({ key: unit.key, name: unit.name, previousBaseId: previous.get(unit.key), baseId: unit.baseId }));
}
