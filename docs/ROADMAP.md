# PocketSurvival roadmap

Working plan and status. The design is in [PLAN.md](PLAN.md), the research in [RESEARCH.md](RESEARCH.md).
Update this file after every item.

## Ground rules

- **Branch:** commit on `main` and push `main` (as in the sister games). Every push redeploys the live GitHub Pages
  site, so run "How to test" before pushing.
- **Rollback points** (newest first; the commit is the last good `main` before that change):
  - `852e3be`, before the 3D angled view, the shared sim, Story difficulty and the answered questions (2026-12-07).

## How to test

1. Serve the folder: `python3 tools/serve.py` and open `http://localhost:48251/` at phone size (390×844).
2. Concept board: the heat toy runs in 3D. Tapping snow places a tent on the tile you tapped, the burn buttons change
   the ring, storms come and go, night falls, and there are no console errors. `?2d` must give the 2D fallback.
   Headless screenshots: Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader`.
3. From M1: `node tools/winter.js 20` runs twenty headless Winters on the real sim. Every Winter must end, and the
   save must round-trip.

## Status

### M0 Planning (2026-12-07) ✅
- [x] Repo scaffold: PWA manifest, network-first service worker, icons, `.nojekyll`, 404 page, dev server
- [x] Research: how Whiteout Survival works, what players love and hate, the fake-ad gap, other games, the sister games' conventions
- [x] PLAN.md with pillars, loop, camp, expeditions, threats, leaders, online, technology, milestones and open questions
- [x] Concept board on GitHub Pages with a playable heat toy (furnace, burn, coal, tents, cold, storms)

### M0.2 The 3D angled view (2026-12-07) ✅
- [x] `js/sim.js`: the camp rules with no DOM; `js/ui.js`: HUD, buttons and the one frame loop
- [x] `js/camp3d.js`: three.js r159, orthographic isometric camera, low-poly furnace, tents, people, pines and rocks,
      sun and moon shadows, furnace light, heat ring on the snow, smoke, snowfall, day and night, storm fog
- [x] `js/camp2d.js`: the earlier top-down view, now the fallback (no WebGL, or `?2d`)
- [x] Story difficulty (no one is lost), saved in `pocketsurvival.settings.v1`
- [x] PLAN §11: every open question answered

### M1 The camp in 3D
- [ ] `js/sim.js`: a seeded fixed-step sim (heat field, burn, coal, workers, survivor states, day clock)
- [ ] Build menu: drag a building onto the grid, tap to inspect, a heat overlay toggle
- [ ] Six buildings: furnace, tent, woodyard, coal pile, hunter's lodge, cookhouse
- [ ] Local save `pocketsurvival.save.v1`, export and import
- [ ] `tools/winter.js` headless runner

### M2 First expedition: Plough
### M3 The first Winter
### M4 The look (models, shaders, sound)
### M5 Fishing, Pipes, Sledge, Scout
### M6 Raiders
### M7 Accounts and cloud save
### M8 The Frostback hunt
