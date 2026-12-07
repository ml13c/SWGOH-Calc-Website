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

/**
 * Abort if fewer units than this fraction of last month's are on a node. Looser than
 * the unit count check: the game does move units off nodes now and then, but a broken
 * read of the campaign data would drop most of them at once.
 */
export const MAX_NODE_UNIT_DROP = 0.1;

/**
 * @param {Record<string, unknown[]>} nodes  newly built: unit key -> node drops
 * @param {Record<string, unknown[]> | null} previousNodes  nodes.json `units` in the repo
 * @returns {string[]} errors
 */
export function checkNodes(nodes, previousNodes) {
  const count = Object.keys(nodes).length;
  if (count === 0) return ['no unit drops from any energy node'];
  const previousCount = previousNodes ? Object.keys(previousNodes).length : 0;
  const minimum = Math.ceil(previousCount * (1 - MAX_NODE_UNIT_DROP));
  if (count < minimum) {
    return [`units on energy nodes dropped from ${previousCount} to ${count} (more than ${MAX_NODE_UNIT_DROP * 100}%)`];
  }
  return [];
}

/**
 * Report (not errors): how node drops changed since the last run, for the summary.
 *
 * @param {Record<string, { location: string, shardsPerWin: number }[]>} nodes
 * @param {Record<string, { location: string, shardsPerWin: number }[]> | null} previousNodes
 * @param {{ key: string, name: string }[]} units
 * @returns {{ key: string, name: string, before: string, after: string }[]}
 */
export function nodeChanges(nodes, previousNodes, units) {
  if (!previousNodes) return [];
  const describe = (drops) =>
    drops?.length ? drops.map((drop) => `${drop.location} ×${drop.shardsPerWin}`).join('; ') : 'no node';
  const names = new Map(units.map((unit) => [unit.key, unit.name]));
  return [...new Set([...Object.keys(previousNodes), ...Object.keys(nodes)])]
    .sort()
    .map((key) => ({ key, name: names.get(key) ?? key, before: describe(previousNodes[key]), after: describe(nodes[key]) }))
    .filter((change) => change.before !== change.after);
}
