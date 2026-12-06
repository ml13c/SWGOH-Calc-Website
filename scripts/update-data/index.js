// Monthly data update: regenerates src/data/units.json, relics.json and meta.json
// from the game's own data.
//
//   npm run update-data                          # swgoh-comlink at $COMLINK_URL (default http://localhost:3000)
//   npm run update-data -- --from-gamedata DIR   # a local copy of github.com/swgoh-utils/gamedata (no Docker needed)
//
// Nothing is written if any safety check fails (exit code 1). farming.json and
// rewards.json are never touched: they are maintained by hand.

import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { metaSchema, relicsSchema, unitsSchema } from '../../src/data/schemas.js';
import { checkRelics, checkUnits, farmingCoverage, namesMovedToAnotherUnit } from './checks.js';
import { comlinkSource, gamedataDirSource } from './sources.js';
import { buildRelicCosts, buildUnits } from './transform.js';

const dataDir = fileURLToPath(new URL('../../src/data/', import.meta.url));
const today = new Date().toISOString().slice(0, 10);

function readJson(file) {
  const path = `${dataDir}${file}`;
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
}

function writeJson(file, data) {
  writeFileSync(`${dataDir}${file}`, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
}

const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function schemaErrors(file, schema, data) {
  const result = schema.safeParse(data);
  return result.success ? [] : result.error.issues.map((issue) => `${file} ${issue.path.join('.')}: ${issue.message}`);
}

/** Markdown for the GitHub Actions job summary (also printed to the console). */
function summaryMarkdown({ sourceLabel, version, notes, errors, written, units, relics, coverage, moved }) {
  const lines = [`## Monthly data update`, '', `Source: ${sourceLabel}, game data version \`${version}\``, ''];
  if (notes.length) lines.push(...notes.map((note) => `- ${note}`), '');
  if (errors.length) {
    lines.push('### ❌ Aborted: nothing was written', '', ...errors.map((error) => `- ${error}`), '');
    return lines.join('\n');
  }
  lines.push(
    written.length ? `Updated: ${written.map((file) => `\`${file}\``).join(', ')}` : 'No changes.',
    '',
    `- ${units.length} units (${units.filter((u) => u.combatType === 'character').length} characters, ${units.filter((u) => u.combatType === 'ship').length} ships)`,
    `- Relic levels 0–${Object.keys(relics.levels).length - 1}`,
    '',
  );
  const list = (title, items) => {
    lines.push(`### ${title} (${items.length})`, '');
    lines.push(...(items.length ? items.map((item) => `- ${item}`) : ['- none']), '');
  };
  list(
    'New units with no farming data in farming.json',
    coverage.missingFarming.map((unit) => `${unit.name}${unit.combatType === 'ship' ? ' (ship)' : ''} — \`${unit.key}\``),
  );
  list(
    'farming.json entries that match no unit (renamed or removed?)',
    coverage.farmingWithoutUnit.map((unit) => `${unit.name} — \`${unit.key}\``),
  );
  list('Units with a location flagged as outdated', coverage.outdated.map((unit) => unit.name));
  list(
    'Names now used by a different unit (move the farming.json entry to the renamed unit)',
    moved.map((unit) => `${unit.name} — \`${unit.key}\` was ${unit.previousBaseId}, now ${unit.baseId}`),
  );
  return lines.join('\n');
}

async function main() {
  const fromIndex = process.argv.indexOf('--from-gamedata');
  const gamedataDir = fromIndex === -1 ? null : process.argv[fromIndex + 1];
  if (fromIndex !== -1 && !gamedataDir) throw new Error('--from-gamedata needs a folder');

  const comlinkUrl = process.env.COMLINK_URL || 'http://localhost:3000';
  const sourceLabel = gamedataDir ? 'swgoh-utils/gamedata' : 'comlink';
  console.log(gamedataDir ? `Reading game data from ${gamedataDir}` : `Fetching game data from Comlink at ${comlinkUrl}`);
  const { version, gameData, texts, notes } = gamedataDir ? gamedataDirSource(gamedataDir) : await comlinkSource(comlinkUrl);

  const previousUnits = readJson('units.json');
  const previousRelics = readJson('relics.json');
  const farming = readJson('farming.json');

  const errors = [];
  const { units, problems } = buildUnits(gameData, texts);
  errors.push(...problems, ...checkUnits(units, previousUnits?.units ?? null));

  let relics = null;
  try {
    relics = buildRelicCosts(gameData, texts);
    errors.push(...checkRelics(relics, previousRelics));
  } catch (error) {
    errors.push(`relic costs: ${error.message}`);
  }

  const source = gamedataDir
    ? 'Game data from github.com/swgoh-utils/gamedata (same data as swgoh-comlink)'
    : 'Game data from swgoh-comlink';
  const unitsFile = { source, units };
  const relicsFile = relics && {
    source: `${source} (relic_promotion_table recipes). Cumulative totals from relic 0.`,
    checked: today,
    ...relics,
  };
  const meta = { dataUpdated: today, source: sourceLabel };
  errors.push(...schemaErrors('units.json', unitsSchema, unitsFile));
  if (relicsFile) errors.push(...schemaErrors('relics.json', relicsSchema, relicsFile));
  errors.push(...schemaErrors('meta.json', metaSchema, meta));

  const written = [];
  if (!errors.length) {
    if (!sameJson(unitsFile, previousUnits)) {
      writeJson('units.json', unitsFile);
      written.push('units.json');
    }
    // `checked` alone changing isn't a change worth a commit.
    if (!previousRelics || !sameJson({ ...relicsFile, checked: null }, { ...previousRelics, checked: null })) {
      writeJson('relics.json', relicsFile);
      written.push('relics.json');
    }
    if (written.length) {
      writeJson('meta.json', meta);
      written.push('meta.json');
    }
  }

  const summary = summaryMarkdown({
    sourceLabel,
    version,
    notes,
    errors,
    written,
    units,
    relics: relicsFile,
    coverage: farming ? farmingCoverage(units, farming) : { missingFarming: [], farmingWithoutUnit: [], outdated: [] },
    moved: namesMovedToAnotherUnit(units, previousUnits?.units ?? null),
  });
  console.log(`\n${summary}`);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
  process.exitCode = errors.length ? 1 : 0;
}

main().catch((error) => {
  console.error(`update-data failed: ${error.stack ?? error}`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## Monthly data update\n\n### ❌ Failed\n\n\`\`\`\n${error.message}\n\`\`\`\n`);
  }
  process.exitCode = 1;
});
