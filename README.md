# SWGOH Farming Calculator

A fan-made Star Wars: Galaxy of Heroes farming calculator: days to farm a character or ship to 7 stars,
relic materials and Cantina days, and monthly crystal income.

Live site: https://ml13c.github.io/SWGOH-Calc-Website/

Not affiliated with EA, Capital Games, Disney or Lucasfilm.

## Development

Needs Node 20 or newer.

```bash
npm install          # install dependencies
npm run dev          # local dev server
npm run build        # production build into dist/
npm run preview      # serve the built site locally
npm test             # run the tests once
npm run lint         # ESLint
npm run validate-data  # check src/data/*.json against the schemas
```

## Data

- `src/data/farming.json`: where each character and ship farms, nodes, shards per drop and shipments.
  Edited by hand.
- `src/data/relics.json`: cumulative relic material costs.
- `src/data/rewards.json`: Fleet Arena, Territory Battle and GAC crystal rewards.
- `src/data/meta.json`: the "Data updated" date shown on the site.

The data was moved out of the 2023 site with `npm run migrate-legacy` (`scripts/migrate-legacy.js`).
Unit locations were last checked on 11/27/2023, so some will be out of date.

The original 2023 site (HTML/JS/CSS and the C++ prototypes) is kept in `legacy/` for reference.
