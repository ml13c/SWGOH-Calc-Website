// Zod schemas for every file in src/data. Used by `npm run validate-data` and the tests.
// Not imported by the site itself, so Zod stays out of the browser bundle.
import { z } from 'zod';
import { unitSlug } from '../../scripts/slug.js';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'expected a YYYY-MM-DD date');
const count = z.number().int().nonnegative();

// Catches text that went through the wrong code page, like "Chirrut ├Ämwe" (box-drawing
// characters) or "Chirrut Ã\u008emwe" (UTF-8 read as Latin-1), plus U+FFFD replacement chars.
const MOJIBAKE = /[─-╿�]|Ã[\u0080-¿]/;
const cleanText = z
  .string()
  .min(1)
  .refine((text) => !MOJIBAKE.test(text), { message: 'looks garbled (mojibake); store text as UTF-8' })
  .refine((text) => text === text.trim(), { message: 'has leading or trailing spaces' });

export const farmingUnitSchema = z
  .object({
    name: cleanText,
    combatType: z.enum(['character', 'ship']),
    locations: z.array(cleanText),
    nodes: count,
    shardsPerDrop: count,
    shipmentShardsPerDay: z.number().nonnegative(),
  })
  .strict()
  .refine((unit) => unit.nodes === 0 || unit.shardsPerDrop > 0, {
    message: 'a unit with farming nodes needs shardsPerDrop > 0',
  });

export const farmingSchema = z
  .object({
    source: z.string().min(1),
    checked: isoDate,
    keyFormat: z.literal('name-slug'),
    units: z.record(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'keys are lowercase-hyphen slugs'), farmingUnitSchema),
  })
  .strict()
  .superRefine((data, ctx) => {
    const seen = new Map();
    for (const [id, unit] of Object.entries(data.units)) {
      if (id !== unitSlug(unit.name)) {
        ctx.addIssue({ code: 'custom', path: ['units', id], message: `key should be "${unitSlug(unit.name)}" (made from the name)` });
      }
      const key = `${unit.combatType}:${unit.name}`;
      if (seen.has(key)) {
        ctx.addIssue({ code: 'custom', path: ['units', id, 'name'], message: `duplicate name, also used by ${seen.get(key)}` });
      }
      seen.set(key, id);
    }
  });

const relicLevelSchema = z.record(z.string(), count);

export const relicsSchema = z
  .object({
    source: z.string().min(1),
    checked: isoDate,
    materialNames: z.record(z.string(), cleanText),
    levels: z.record(z.string().regex(/^\d+$/), relicLevelSchema),
  })
  .strict()
  .superRefine((data, ctx) => {
    const materials = Object.keys(data.materialNames).sort();
    const levels = Object.keys(data.levels).map(Number).sort((a, b) => a - b);
    levels.forEach((level, index) => {
      const costs = data.levels[String(level)];
      const keys = Object.keys(costs).sort();
      if (keys.join() !== materials.join()) {
        ctx.addIssue({ code: 'custom', path: ['levels', String(level)], message: 'materials must match materialNames' });
        return;
      }
      if (index === 0) return;
      const previous = data.levels[String(levels[index - 1])];
      for (const key of materials) {
        if (costs[key] < previous[key]) {
          ctx.addIssue({
            code: 'custom',
            path: ['levels', String(level), key],
            message: 'costs are cumulative and must not go down from the previous level',
          });
        }
      }
    });
  });

const rankBracket = z.object({ fromRank: count, toRank: count, crystals: count }).strict();

export const rewardsSchema = z
  .object({
    source: z.string().min(1),
    checked: isoDate,
    dailyCrystals: count,
    fleetArena: z.array(rankBracket).min(1),
    territoryBattle: z
      .object({
        name: cleanText,
        maxStars: count,
        crystalsByStars: z.record(z.string().regex(/^\d+$/), count),
      })
      .strict(),
    gacWeekly: z.array(rankBracket.extend({ wins: count, losses: count })).min(1),
    gacLeagues: z.record(
      cleanText,
      z
        .array(
          z
            .object({ division: count, daily: count, roundWin: count, roundLoss: count, championship: count })
            .strict(),
        )
        .length(5),
    ),
  })
  .strict()
  .superRefine((data, ctx) => {
    const { maxStars, crystalsByStars } = data.territoryBattle;
    for (let stars = 1; stars <= maxStars; stars++) {
      if (!(String(stars) in crystalsByStars)) {
        ctx.addIssue({ code: 'custom', path: ['territoryBattle', 'crystalsByStars'], message: `missing ${stars} stars` });
      }
    }
    for (const table of ['fleetArena', 'gacWeekly']) {
      data[table].forEach((row, index) => {
        if (row.fromRank > row.toRank) {
          ctx.addIssue({ code: 'custom', path: [table, index], message: 'fromRank is after toRank' });
        }
        const previous = data[table][index - 1];
        if (previous && row.fromRank !== previous.toRank + 1) {
          ctx.addIssue({ code: 'custom', path: [table, index], message: 'rank brackets must follow on without gaps or overlaps' });
        }
      });
    }
  });

export const metaSchema = z
  .object({
    dataUpdated: isoDate,
    source: z.enum(['legacy', 'swgoh.gg', 'comlink']),
  })
  .strict();

/** File name -> schema, for the validate script and tests. */
export const dataFiles = {
  'farming.json': farmingSchema,
  'relics.json': relicsSchema,
  'rewards.json': rewardsSchema,
  'meta.json': metaSchema,
};
