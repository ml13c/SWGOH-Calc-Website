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
npm run update-data  # refresh units, energy nodes, relic costs and meta from the game's data (see below)
```

## Using the site

- **Search and filters**: on Characters and Ships, type part of a name (accents and punctuation are
  ignored, so `chirrut` finds Chirrut Îmwe) and narrow the list by side, role, faction (the game's own
  tags: Empire, Sith, Bounty Hunter, ...) and where the unit farms (Light Side, Dark Side, Fleet or
  Cantina nodes, a store, Conquest, Journey Guide, events, or "not on any node"). Matches show as
  cards with portraits.
- **Progress bar**: how far a unit is toward 7 stars (330 shards), with a mark where each star starts.
- **Farming queue** (`#/queue`): add several units (from the queue page, or "Add to farming queue"
  on a calculator) to see the order to farm them and the total days. It assumes you farm one unit at
  a time on each energy type (Energy for Light and Dark Side battles, Cantina energy, Fleet energy)
  while store shipments come in for every unit; units on different energy types are farmed side by
  side. "Quickest first" farms the fastest units first; you can keep your own order instead.
- **Remembered inputs**: each page's inputs are saved in the browser (`localStorage`) and come back
  next visit. Opening a link with inputs of its own always shows that link instead.
- **Share links**: every calculator keeps its inputs in the address, so the address is the link.
  "Share this calculation" opens the phone's share sheet, or copies the link on a computer.

  | Page | Link |
  | --- | --- |
  | Characters | `#/characters/<unit>?stars=&shards=&refresh=` (e.g. `#/characters/darth-vader?stars=4&refresh=3`) |
  | Ships | `#/ships/<unit>?stars=&shards=&refresh=` |
  | Relics | `#/relics?from=&to=&refresh=` |
  | Crystals | `#/crystals?fleet=&tb=&gac=&league=&division=` |
  | Farming queue | `#/queue?u=<unit>.<stars>.<shards>&u=...&refresh=&order=added` (e.g. `#/queue?u=darth-vader.3.10&u=executor.5`) |

  `<unit>` is the unit's key in `units.json`. Values that are missing or not valid fall back to the
  page's defaults.
