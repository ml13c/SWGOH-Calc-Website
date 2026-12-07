// Checks every data file in src/data against its Zod schema, and the portraits in
// public/portraits against their manifest.
//   npm run validate-data
// Exits with code 1 if any file is missing, isn't valid JSON, or fails its schema.

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dataFiles, portraitsManifestSchema } from '../src/data/schemas.js';

const dataDir = fileURLToPath(new URL('../src/data/', import.meta.url));
const portraitsDir = fileURLToPath(new URL('../public/portraits/', import.meta.url));
let failed = false;

function check(label, path, schema, extraIssues = () => []) {
  let data;
  try {
    data = JSON.parse(readFileSync(path, 'utf8'));
  } catch (error) {
    console.error(`✗ ${label}: ${error.message}`);
    failed = true;
    return null;
  }
  const result = schema.safeParse(data);
  const issues = result.success
    ? extraIssues(data)
    : result.error.issues.map((issue) => `${issue.path.join('.') || '(root)'}: ${issue.message}`);
  if (!issues.length) {
    console.log(`✓ ${label}`);
    return data;
  }
  failed = true;
  console.error(`✗ ${label}`);
  for (const issue of issues) console.error(`    ${issue}`);
  return null;
}

const loaded = {};
for (const [file, schema] of Object.entries(dataFiles)) loaded[file] = check(file, `${dataDir}${file}`, schema);

// Every manifest entry has a file and every file has an entry, for a unit that exists.
check('portraits/manifest.json', `${portraitsDir}manifest.json`, portraitsManifestSchema, (manifest) => {
  const files = readdirSync(portraitsDir).filter((file) => file !== 'manifest.json');
  const listed = new Set(Object.keys(manifest.units).map((key) => `${key}.webp`));
  const unitKeys = new Set((loaded['units.json']?.units ?? []).map((unit) => unit.key));
  return [
    ...files.filter((file) => !listed.has(file)).map((file) => `${file} is not in manifest.json`),
    ...[...listed].filter((file) => !files.includes(file)).map((file) => `${file} is in manifest.json but missing`),
    ...Object.keys(manifest.units)
      .filter((key) => unitKeys.size && !unitKeys.has(key))
      .map((key) => `${key} is not a unit in units.json`),
  ];
});

process.exit(failed ? 1 : 0);
