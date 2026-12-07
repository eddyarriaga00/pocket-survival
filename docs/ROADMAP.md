# PocketSurvival roadmap

Working plan and status. The design is in [PLAN.md](PLAN.md), the research in [RESEARCH.md](RESEARCH.md).
Update this file after every item.

## Ground rules

- **Branch:** commit on `main` and push `main` (as in the sister games). Every push redeploys the live GitHub Pages
  site, so run "How to test" before pushing.
- **Rollback points** (newest first; the commit is the last good `main` before that change):
  - none yet.

## How to test

1. Serve the folder: `python3 tools/serve.py` and open `http://localhost:48251/` at phone size (390×844).
2. Concept board: the heat toy runs, tapping snow places a tent, the burn buttons change the ring, storms come and go,
   and there are no console errors.
3. From M1: `node tools/winter.js 20` runs twenty headless Winters on the real sim. Every Winter must end, and the
   save must round-trip.

## Status

### M0 Planning (2026-12-07) ✅
- [x] Repo scaffold: PWA manifest, network-first service worker, icons, `.nojekyll`, 404 page, dev server
- [x] Research: how Whiteout Survival works, what players love and hate, the fake-ad gap, other games, the sister games' conventions
- [x] PLAN.md with pillars, loop, camp, expeditions, threats, leaders, online, technology, milestones and open questions
- [x] Concept board on GitHub Pages with a playable heat toy (furnace, burn, coal, tents, cold, storms)

### M1 Grey-box camp
- [ ] `js/sim.js`: a seeded fixed-step sim (heat field, burn, coal, workers, survivor states, day clock)
- [ ] Camp view: grid, drag to build, tap to inspect, heat overlay
- [ ] Six buildings: furnace, tent, woodyard, coal pile, hunter's lodge, cookhouse
- [ ] Local save `pocketsurvival.save.v1`, export and import
- [ ] `tools/winter.js` headless runner

### M2 First expedition: Plough
### M3 The first Winter
### M4 The look (three.js isometric)
### M5 Fishing, Pipes, Sledge, Scout
### M6 Raiders
### M7 Accounts and cloud save
### M8 The Frostback hunt
