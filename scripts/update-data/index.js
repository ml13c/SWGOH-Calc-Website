// Monthly data update: regenerates src/data/units.json, nodes.json, relics.json and
// meta.json from the game's own data.
//
//   npm run update-data                          # swgoh-comlink at $COMLINK_URL (default http://localhost:3000)
//   npm run update-data -- --from-gamedata DIR   # a local copy of github.com/swgoh-utils/gamedata (no Docker needed)
//
// With AE2_URL set (swgoh-ae2, the asset extractor, e.g. http://localhost:3200) it also
// downloads portraits for new units into public/portraits (see portraits.js).
//
// Nothing is written if any safety check fails (exit code 1). farming.json (stores,
// events, shipments) and rewards.json are never touched: they are maintained by hand.
// A portrait that fails to download never fails the run; it's retried next month.

import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { metaSchema, nodesSchema, relicsSchema, unitsSchema } from '../../src/data/schemas.js';
import { checkNodes, checkRelics, checkUnits, farmingCoverage, namesMovedToAnotherUnit, nodeChanges } from './checks.js';
import { portraitAssets, updatePortraits } from './portraits.js';
import { comlinkSource, gamedataDirSource } from './sources.js';
import { buildNodes, buildRelicCosts, buildUnits } from './transform.js';

const dataDir = fileURLToPath(new URL('../../src/data/', import.meta.url));
const portraitsDir = fileURLToPath(new URL('../../public/portraits/', import.meta.url));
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
function summaryMarkdown({ sourceLabel, version, notes, errors, written, units, nodes, relics, coverage, moved, changes, portraits }) {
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
    `- ${Object.keys(nodes).length} units drop from energy nodes`,
    `- Relic levels 0–${Object.keys(relics.levels).length - 1}`,
    '',
  );
  const list = (title, items) => {
    lines.push(`### ${title} (${items.length})`, '');
    lines.push(...(items.length ? items.map((item) => `- ${item}`) : ['- none']), '');
  };
  list(
    'Node drops that changed since last month',
    changes.map((change) => `${change.name}: ${change.before} → ${change.after}`),
  );
  list(
    'Units with no farming.json entry (store info not checked; the site shows node drops only)',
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
  lines.push('### Portraits', '');
  if (!portraits) lines.push('- Skipped: AE2_URL is not set (no asset extractor).', '');
  else {
    if (portraits.skipped) lines.push(`- ⚠ Not downloaded: ${portraits.skipped}`);
    lines.push(
      `- ${portraits.total} of ${units.length} units have a portrait`,
      `- New or changed: ${portraits.downloaded.length ? portraits.downloaded.join(', ') : 'none'}`,
      `- Removed (unit gone): ${portraits.removed.length ? portraits.removed.join(', ') : 'none'}`,
      `- Failed, retried next month (the site shows a placeholder): ${portraits.failed.length ? portraits.failed.map((f) => `${f.key} (${f.reason})`).join(', ') : 'none'}`,
      '',
    );
  }
  return lines.join('\n');
}

async function main() {
  const fromIndex = process.argv.indexOf('--from-gamedata');
  const gamedataDir = fromIndex === -1 ? null : process.argv[fromIndex + 1];
  if (fromIndex !== -1 && !gamedataDir) throw new Error('--from-gamedata needs a folder');

  const comlinkUrl = process.env.COMLINK_URL || 'http://localhost:3000';
  const sourceLabel = gamedataDir ? 'swgoh-utils/gamedata' : 'comlink';
  console.log(gamedataDir ? `Reading game data from ${gamedataDir}` : `Fetching game data from Comlink at ${comlinkUrl}`);
  const { version, assetVersion, gameData, texts, notes } = gamedataDir ? gamedataDirSource(gamedataDir) : await comlinkSource(comlinkUrl);

  const previousUnits = readJson('units.json');
  const previousRelics = readJson('relics.json');
  const previousNodes = readJson('nodes.json');
  const farming = readJson('farming.json');

  const errors = [];
  const { units, problems } = buildUnits(gameData, texts);
  errors.push(...problems, ...checkUnits(units, previousUnits?.units ?? null));

  const { nodes, problems: nodeProblems } = buildNodes(gameData, units);
  errors.push(...nodeProblems, ...checkNodes(nodes, previousNodes?.units ?? null));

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
  const nodesFile = {
    source: `${source} (campaign missions: Light Side, Dark Side, Cantina and Fleet Battles; repeatable shard rewards)`,
    units: nodes,
  };
  const relicsFile = relics && {
    source: `${source} (relic_promotion_table recipes). Cumulative totals from relic 0.`,
    checked: today,
    ...relics,
  };
  const meta = { dataUpdated: today, source: sourceLabel };
  errors.push(...schemaErrors('units.json', unitsSchema, unitsFile));
  errors.push(...schemaErrors('nodes.json', nodesSchema, nodesFile));
  if (relicsFile) errors.push(...schemaErrors('relics.json', relicsSchema, relicsFile));
  errors.push(...schemaErrors('meta.json', metaSchema, meta));

  const written = [];
  if (!errors.length) {
    if (!sameJson(unitsFile, previousUnits)) {
      writeJson('units.json', unitsFile);
      written.push('units.json');
    }
    if (!sameJson(nodesFile, previousNodes)) {
      writeJson('nodes.json', nodesFile);
      written.push('nodes.json');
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

  // Portraits only once the data passed every check (they're keyed by units.json keys).
  let portraits = null;
  if (!errors.length && process.env.AE2_URL) {
    const { assets, missing } = portraitAssets(gameData, units);
    if (missing.length) notes.push(`No portrait asset name (thumbnailName) for: ${missing.join(', ')}`);
    console.log(`Updating portraits via the asset extractor at ${process.env.AE2_URL}`);
    portraits = await updatePortraits({ assets, dir: portraitsDir, ae2Url: process.env.AE2_URL, assetVersion });
    // A GitHub Actions warning, so a broken extractor shows up without failing the data update.
    if (portraits.skipped || (portraits.failed.length && !portraits.downloaded.length)) {
      console.log(`::warning::Portraits not updated: ${portraits.skipped ?? portraits.failed[0].reason}`);
    }
  }

  const summary = summaryMarkdown({
    sourceLabel,
    version,
    notes,
    errors,
    written,
    units,
    nodes,
    relics: relicsFile,
    coverage: farming ? farmingCoverage(units, farming) : { missingFarming: [], farmingWithoutUnit: [], outdated: [] },
    moved: namesMovedToAnotherUnit(units, previousUnits?.units ?? null),
    changes: nodeChanges(nodes, previousNodes?.units ?? null, units),
    portraits,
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
