# PocketSurvival

<img src="icons/icon.svg" alt="" width="96" align="right">

**Keep the furnace burning. A frozen-world city builder for your phone: portrait, one thumb, survival that can
actually fail, short skill runs out in the snow, and nothing for sale.**

**Play it now:** https://eddyarriaga00.github.io/pocket-survival/ (add it to your home screen for full screen)
· [About the game](https://eddyarriaga00.github.io/pocket-survival/board.html)

> **v0.4.0: the first Winter is playable,** with tap-a-building action buttons, resource bubbles, drag-to-place, and (v0.5.0) a full graphics pass. 30 days to the Whiteout. Next up: the Plough expedition.
> See [docs/PLAN.md](docs/PLAN.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

A Pocket game, alongside [PocketSoccer](https://github.com/eddyarriaga00/pocket-soccer),
[PocketBasketball](https://github.com/eddyarriaga00/pocket-basketball),
[PocketFootball](https://github.com/eddyarriaga00/pocket-football) and [PocketFall](https://github.com/eddyarriaga00/pocketfall).

## The idea

Games in this genre open with a great hour: a furnace in the snow, cold survivors, a storm on the way. Then they turn
into timers, speed-ups and alliance chores, and the survival scenes from the ads never show up.
PocketSurvival keeps that first hour going for the whole game:

- **Survival that can fail.** Heat is a ring on the map. Coal runs out. Named people can be lost for good.
- **The ads are the game.** Ploughing, ice fishing, heat pipes, sledge rescues and scouting are 1 to 3 minute skill
  runs, and they are the core of the game rather than a weekend event.
- **Your time, respected.** No speed-ups, no energy, nothing on a timetable. Nothing bad happens while you're away.
- **Winters end.** You have 30 days to survive the Whiteout. Then the thaw scores your camp and you start again
  somewhere new.

## How to play

- **Heat adds degrees.** The furnace adds +22° to +40° inside its ring; outside it's −17° and falling all Winter.
  Below −5° people get colder: sick, frostbitten, then lost for good (Story difficulty: never lost).
- **Build** with wood: tents (then cabins), a woodyard, a **coal mine on a dark seam**, a hunter's lodge, a cookhouse,
  an infirmary, and heat hubs to warm the far corners. Tap a building to set its workers or upgrade it.
- **Coal** runs the furnace: Low, Steady or Over. **Food** is eaten at dinner. **Hope** falls with losses and hunger.
- **Haulers** take the sledge out once a day for coal and wood. **Storms** are forecast two days ahead. The
  **Whiteout** comes on day 29. Survive to day 31 and the thaw scores your camp.

| Touch | Does |
|---|---|
| Tap a building | Round action buttons around it: Details, Upgrade, Workers, Move, Remove (the furnace: its burn) |
| Tap a bubble | Collect what a building made (🪵 🪨 🍖). Porters carry the rest in at noon and 17:30; a full store stops work |
| Build → pick one | It appears in the camp as a ghost: drag it, then ✓ (✕ cancels). Red = can't go there |
| Goal card → Go | Takes you straight to the next step; a hand shows where to tap |
| Drag / pinch | Look around (it glides) / zoom where your fingers are |
| 1× / 2× / 3× | Game speed |

## Docs

| | |
|---|---|
| [PLAN.md](docs/PLAN.md) | Pillars, loop, camp, expeditions, threats, leaders, online, tech, milestones, open questions |
| [RESEARCH.md](docs/RESEARCH.md) | How the genre leader works, what its players love and hate, the fake-ad gap, sources |
| [ROADMAP.md](docs/ROADMAP.md) | Status, test steps and rollback points |
| [ACCOUNTS.md](docs/ACCOUNTS.md) | Cloud saves on the series' shared Firebase project (planned) |

## Run it locally

```
python3 tools/serve.py        # http://localhost:48251/ at phone size (390×844); ?play skips the title, ?2d forces 2D, ?hq keeps full resolution
node tools/winter.js 20       # twenty headless Winters on the real sim (add --lazy, --notap or --story)
```

## How it is built

Plain JavaScript and three.js r159 (from jsDelivr, as the sister games load it), with no build step. The camp is seen
from a fixed isometric angle: low-poly models, firelight, shadows, day and night, and storms. With no WebGL, or `?2d` in
the address, a 2D view of the same camp takes over. It is a PWA with a network-first
service worker, so it plays offline once it has loaded. It is hosted on GitHub Pages from `main`.

The world, names and art are all its own and fictional. Nothing is sold here.
