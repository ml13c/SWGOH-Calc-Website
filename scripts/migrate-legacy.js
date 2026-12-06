// One-off migration: reads the data tables out of the 2023 site (legacy/index.js)
// and writes them as JSON into src/data/. Kept so the conversion can be reviewed
// and re-run; after the first run, farming.json is maintained by hand.
//
//   npm run migrate-legacy
//
// Output:
//   src/data/farming.json  characters + ships: locations, nodes, shards per drop, shipments
//   src/data/relics.json   cumulative relic material costs per relic level
//   src/data/rewards.json  Fleet Arena, Territory Battle and GAC crystal tables
//   src/data/meta.json     date the unit data was last updated

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));
const legacyJs = readFileSync(`${root}legacy/index.js`, 'utf8');
const LEGACY_DATE = '2023-11-27'; // "Unit Data last updated on: 11/27/2023" in legacy/index.html

/** Pull the array literal out of `const <name> = new Map([ ... ]);` and evaluate it. */
function readLegacyMap(name) {
  const start = legacyJs.indexOf(`${name} = new Map([`);
  if (start === -1) throw new Error(`Could not find ${name} in legacy/index.js`);
  const open = legacyJs.indexOf('[', start);
  const close = legacyJs.indexOf(']);', open);
  return vm.runInNewContext(`(${legacyJs.slice(open, close + 1)})`);
}

// The old data was saved through a Windows console using code page 437, so UTF-8
// bytes show up as box-drawing characters ("Chirrut ├Ämwe", "Padm├⌐ Amidala").
// Map each CP437 character back to its byte, then decode the bytes as UTF-8.
const CP437_HIGH =
  'ÇüéâäàåçêëèïîìÄÅÉæÆôöòûùÿÖÜ¢£¥₧ƒáíóúñÑªº¿⌐¬½¼¡«»░▒▓│┤╡╢╖╕╣║╗╝╜╛┐' +
  '└┴┬├─┼╞╟╚╔╩╦╠═╬╧╨╤╥╙╘╒╓╫╪┘┌█▄▌▐▀αßΓπΣσµτΦΘΩδ∞φε∩≡±≥≤⌠⌡÷≈°∙·√ⁿ²■ ';

export function fixMojibake(text) {
  if (!/[─-╿]/.test(text)) return text; // no box-drawing chars: nothing to fix
  const bytes = [];
  for (const ch of text) {
    const code = ch.codePointAt(0);
    if (code < 0x80) bytes.push(code);
    else {
      const index = CP437_HIGH.indexOf(ch);
      if (index === -1) return text; // not CP437 mojibake after all; leave it alone
      bytes.push(0x80 + index);
    }
  }
  const decoded = new TextDecoder('utf-8', { fatal: false }).decode(Uint8Array.from(bytes));
  return decoded.includes('�') ? text : decoded;
}

/** "Darth Vader" -> "darth-vader". Accents are dropped so keys stay ASCII. */
function slugify(name) {
  return name
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function splitLocations(text) {
  return text
    // A few entries are missing the comma between two sources, e.g.
    // "Bronzium Data Card Light Side Battles: 5-A (Hard)" and "... 7-B (Hard) Galactic Bounties II".
    .replace(/(\S) ((?:Light Side|Dark Side|Fleet|Cantina) Battles:)/g, '$1,$2')
    .replace(/\(Hard\) (\S)/g, '(Hard),$1')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean);
}

const units = {};
function addUnit(combatType, name, location, nodes, shardsPerDrop, shipmentShardsPerDay) {
  const cleanName = fixMojibake(name);
  const id = slugify(cleanName);
  if (units[id]) throw new Error(`Duplicate unit id ${id} (${cleanName})`);
  units[id] = {
    name: cleanName,
    combatType,
    locations: splitLocations(fixMojibake(location)),
    nodes,
    shardsPerDrop,
    shipmentShardsPerDay,
  };
}

for (const [key, v] of readLegacyMap('swgohMap')) {
  // The map key and Charactername differ for Padme ("Padme Amidala" vs the garbled
  // "Padm├⌐ Amidala"); the display name is the one shown to users, so use that.
  addUnit('character', v.Charactername || key, v.Location, v.Nodeamount, v.NodeShardamount, v.charactershipmentshardamount);
}
for (const [key, v] of readLegacyMap('shipsswgohMap')) {
  addUnit('ship', v.Shipname || key, v.SLocation, v.SNodeamount, v.SNodeShardamount, v.sshipmentshardamount);
}

const sortedUnits = Object.fromEntries(
  Object.entries(units).sort(([, a], [, b]) => a.name.localeCompare(b.name, 'en')),
);

const farming = {
  source: 'Migrated from the 2023 site (legacy/index.js), originally compiled by hand from swgoh.gg unit pages.',
  checked: LEGACY_DATE,
  // TODO(verify): keys are slugs of the display name, not swgoh.gg baseIds. Re-key to
  // baseId (e.g. DARTHVADER) once the update script provides units.json.
  keyFormat: 'name-slug',
  units: sortedUnits,
};

// Relic costs in the old site are cumulative from relic 0 (R3 = everything for R1..R3).
const relicLevels = {};
for (const [, v] of readLegacyMap('relicMap')) {
  const { Relic, ...materials } = v;
  relicLevels[Relic] = materials;
}
const relics = {
  source: 'Migrated from the 2023 site (legacy/index.js). Cumulative totals from relic 0.',
  checked: LEGACY_DATE,
  materialNames: {
    CarboniteCircuitBoard: 'Carbonite Circuit Board',
    BronziumWiring: 'Bronzium Wiring',
    ChromiumTransistor: 'Chromium Transistor',
    AurodiumHeatsink: 'Aurodium Heatsink',
    ElectriumConductor: 'Electrium Conductor',
    ZinbiddleCard: 'Zinbiddle Card',
    Fragmented: 'Fragmented Signal Data',
    Incomplete: 'Incomplete Signal Data',
    Flawed: 'Flawed Signal Data',
    ImpulseDetector: 'Impulse Detector',
    Aeromagnifier: 'Aeromagnifier',
    GyrdaKeypad: 'Gyrda Keypad',
    DroidBrain: 'Droid Brain',
  },
  levels: relicLevels,
};

// Reward tables, copied from the if/else and switch blocks in legacy/index.js.
const leagueRows = {};
for (const match of legacyJs.matchAll(/addLeague\("(\w+)", \[([\s\S]*?)\]\);/g)) {
  const [, league, body] = match;
  leagueRows[league] = [...body.matchAll(/division: (\d), rewards: new GACleagues\((\d+), (\d+), (\d+), (\d+)\)/g)].map(
    ([, division, daily, roundWin, roundLoss, championship]) => ({
      division: Number(division),
      daily: Number(daily),
      roundWin: Number(roundWin),
      roundLoss: Number(roundLoss),
      championship: Number(championship),
    }),
  );
}

const tbStars = {};
for (const [, stars, crystals] of legacyJs.matchAll(/case (\d+):\s*tbCrystals=(\d+);/g)) {
  tbStars[stars] = Number(crystals);
}

const rewards = {
  source: 'Migrated from the 2023 site (legacy/index.js).',
  checked: LEGACY_DATE,
  dailyCrystals: 95,
  fleetArena: [
    { fromRank: 1, toRank: 1, crystals: 400 },
    { fromRank: 2, toRank: 2, crystals: 375 },
    { fromRank: 3, toRank: 3, crystals: 350 },
    { fromRank: 4, toRank: 4, crystals: 325 },
    { fromRank: 5, toRank: 5, crystals: 300 },
    { fromRank: 6, toRank: 10, crystals: 200 },
    { fromRank: 11, toRank: 20, crystals: 100 },
    { fromRank: 21, toRank: 50, crystals: 50 },
  ],
  territoryBattle: {
    name: 'Rise of the Empire',
    maxStars: Math.max(...Object.keys(tbStars).map(Number)),
    crystalsByStars: tbStars,
  },
  gacWeekly: [
    { fromRank: 1, toRank: 1, crystals: 750, wins: 3, losses: 0 },
    { fromRank: 2, toRank: 4, crystals: 500, wins: 2, losses: 1 },
    { fromRank: 5, toRank: 7, crystals: 250, wins: 1, losses: 2 },
    { fromRank: 8, toRank: 8, crystals: 100, wins: 0, losses: 3 },
  ],
  // TODO(verify): roundWin is 350 in every division and roundLoss is larger than
  // roundWin from Bronzium up. legacy/crystalincome.cpp has different numbers
  // (e.g. Carbonite I: win 110, loss 30, championship 290). Kept as the live site had them.
  gacLeagues: leagueRows,
};

const meta = {
  dataUpdated: LEGACY_DATE,
  source: 'legacy',
};

function write(file, data) {
  writeFileSync(`${root}src/data/${file}`, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
  console.log(`wrote src/data/${file}`);
}

// Only write when run directly (tests import fixMojibake).
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  write('farming.json', farming);
  write('relics.json', relics);
  write('rewards.json', rewards);
  write('meta.json', meta);
  console.log(`${Object.keys(sortedUnits).length} units, ${Object.keys(relicLevels).length} relic levels, ${Object.keys(tbStars).length} TB star rows`);
}
