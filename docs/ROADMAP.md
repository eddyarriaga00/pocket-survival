# PocketSurvival roadmap

Working plan and status. The design is in [PLAN.md](PLAN.md), the research in [RESEARCH.md](RESEARCH.md).
Update this file after every item.

## Ground rules

- **Branch:** commit on `main` and push `main` (as in the sister games). Every push redeploys the live GitHub Pages
  site, so run "How to test" before pushing.
- **Rollback points** (newest first; the commit is the last good `main` before that change):
  - `f073ea0`, before the Chief you walk around as (js/chief.js), 2026-12-07.
  - `93b5b0e`, before the town builder (timers, heroes, world map, quests, events, endless winter), 2026-12-07.
  - `ebd2e63`, before the graphics pass (remodelled buildings, people, plaza, paths, fence, glow, frost), 2026-12-07.
  - `88680a6`, before the city-builder controls (action ring, bubbles, drag-to-place), 2026-12-07.
  - `9c18999`, before the first playable Winter: the game moved to index.html, the board to board.html (2026-12-07).
  - `852e3be`, before the 3D angled view, the shared sim, Story difficulty and the answered questions (2026-12-07).

## How to test

1. Serve the folder: `python3 tools/serve.py` and open `http://localhost:48251/` at phone size (390×844).
2. Concept board: the heat toy runs in 3D. Tapping snow places a tent on the tile you tapped, the burn buttons change
   the ring, storms come and go, night falls, and there are no console errors. `?2d` must give the 2D fallback.
   Headless screenshots: Chromium with `--use-angle=swiftshader --enable-unsafe-swiftshader`.
3. `node tools/winter.js 20` runs twenty headless Winters on the real sim with a simple auto-player; `--lazy` plays
   badly, `--story` uses Story difficulty. Every Winter must end, and the save must round-trip. Balance at v0.6.0 (30 days):
   active towns 8/8 standing, none lost; `--lazy` (no world map, furnace never upgraded) falls in 6 of 8; `--days=60`
   runs longer towns.
4. In the browser: `?play` skips the title, `?2d` forces the 2D view. `PSV.sim` is on the console
   (`PSV.sim.S.t = 29 * PSV.sim.DAY` jumps to the Whiteout).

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

### M1 The camp, and the first Winter from M3 (2026-12-07) ✅ v0.3.0
- [x] `js/sim.js`: seeded, fixed-step (0.1 s) sim with no DOM: felt temperature, burn and strain, coal, workers and
      jobs, homes, food at dinner, health states, Hope, events, goals, haulers, storms, the Whiteout, the thaw, score
- [x] Seven buildings + furnace levels: tent → cabin, woodyard, coal mine (on seams), hunter's lodge, cookhouse,
      infirmary, heat hub; build sheet, placement tiles (green warm, blue cold), info sheets with workers ± and upgrades
- [x] Eight event cards with visible costs; eight goals that teach the camp
- [x] Title screen, Continue/New Winter, Survival/Story, menu, how-to, thaw and game-over screens, best score
- [x] Save `pocketsurvival.save.v1` every 15 s and on leaving; the camp keeps working a little while you are away
- [x] Pan, pinch and wheel zoom; game speed 1×/2×/3×; synthesized wind, fire and cues (`js/audio.js`)
- [x] `tools/winter.js` headless runner and balance pass
- [ ] Export/import a save as text (moved to M7)

### M1.5 City-builder controls (2026-12-07) ✅ v0.4.0
- [x] Tap a building → a ring of round action buttons around it (Details, Upgrade, Workers, Collect, Move, Remove; burn)
- [x] Resource bubbles over buildings; tap to collect with a fly-to-the-HUD effect. Stores cap at 40% of a day's work;
      porters carry the rest at noon and 17:30. `--notap` in winter.js: never tapping costs about 3 more lives a Winter
- [x] Ghost placement: the building appears on the best free tile, drag it (snaps to tiles), ✓ / ✕; Move uses the same
- [x] Goal card with Go (opens the right placement or the furnace's Upgrade) and a pointing hand
- [x] Camera: momentum after a swipe, eases to a tapped building, pinch/wheel zoom about the fingers

### Graphics pass (2026-12-07) ✅ v0.5.0
- [x] Canvas textures made in code (snow sparkle, flagstones, logs, planks, a flag); no image files to load
- [x] Remodelled furnace (plaza, ribs, glowing grille, brass rim, five flames, embers) and every building (icicles, lit
      windows, mine cart and wheel, cauldron, flag); halos for everything that glows, brighter at night
- [x] People with walking legs and arms, hoods, varied coats and scarves, faces that go blue with the cold, breath
- [x] Trodden paths and footprints redrawn as the camp changes; a fence with a torch-lit gate and a road west
- [x] Instanced, vertex-coloured scenery (about 300 trees, rocks, drifts, fence): about 160 draw calls in a busy camp
- [x] Storm ground drift, two layers of snowfall, a night vignette, frost over the screen edges in the cold
- [x] Adaptive resolution: drops a step when frames are slow (`?hq` turns it off for screenshots)

### The town builder (2026-12-07) ✅ v0.6.0
The owner loves the genre leader and wanted its loop: loot that bursts out of chests, polish, heroes, a world map
with troops, upgrade timers and power, events and daily rewards. Everything is original (names, heroes, art).
- [x] Levels 1–10 for every building; build and upgrade timers on the wall clock (they finish while the app is
      closed); one builder, two from furnace level 4; nothing above the furnace's level; free under a minute
- [x] Items and a bag: speed-ups, resource crates, field manuals, recruit tickets, three chests, gems
- [x] Six original heroes (rare, epic, legendary) with SVG portraits drawn in code (js/portraits.js): recruit,
      level with manuals, stars from duplicates; each has a town skill
- [x] Barracks and guards; the world map (js/world3d.js) with forests, coal fields, elk herds and four beasts;
      marches with a hero, gathering, battles by power, battle reports
- [x] A 19-step quest chain with Claim, five daily quests and a chest, the 7-day gift, rotating two-day events
- [x] The WOS-style HUD: chief and power, gems, side icons with red dots, the builder queue, a bottom nav, framed
      panels, the reward popup with flying icons, the recruit card flip, level badges and build bars over buildings
- [x] Endless winter: a storm about every ten days, a Great Blizzard every tenth day (−58°, 5° colder each time),
      wind chill in storms. Balance (winter.js, 30 days): active towns 8/8 with no one lost; a neglected town
      (furnace never upgraded) falls 6 times in 8. 60 days: 4/4, furnace level about 8

### The Chief (2026-12-07) ✅ v0.7.0
The owner's note: "it doesn't have me walking around". Research: the genre leader's hero modes are formation battles,
so the walking here is our own take.
- [x] js/chief.js: a Chief you control. Tap the snow to walk (path-finding around buildings), the camera follows
- [x] Supplies spawn around town (saved in S.drops); walking over one picks it up with the fly-to-HUD effect

### M2 First expedition: Plough
### M3 The rest of the Winter: more events, raiders' warnings, leaders joining through the story
### M4 The look (models, shaders, sound)
### M5 Fishing, Pipes, Sledge, Scout
### M6 Raiders
### M7 Accounts and cloud save
### M8 The Frostback hunt
