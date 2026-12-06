// Checks every data file in src/data against its Zod schema.
//   npm run validate-data
// Exits with code 1 if any file is missing, isn't valid JSON, or fails its schema.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dataFiles } from '../src/data/schemas.js';

const dataDir = fileURLToPath(new URL('../src/data/', import.meta.url));
let failed = false;

for (const [file, schema] of Object.entries(dataFiles)) {
  let data;
  try {
    data = JSON.parse(readFileSync(`${dataDir}${file}`, 'utf8'));
  } catch (error) {
    console.error(`✗ ${file}: ${error.message}`);
    failed = true;
    continue;
  }

  const result = schema.safeParse(data);
  if (result.success) {
    console.log(`✓ ${file}`);
  } else {
    failed = true;
    console.error(`✗ ${file}`);
    for (const issue of result.error.issues) {
      console.error(`    ${issue.path.join('.') || '(root)'}: ${issue.message}`);
    }
  }
}

process.exit(failed ? 1 : 0);
