# PocketSurvival

<img src="icons/icon.svg" alt="" width="96" align="right">

**Keep the furnace burning. A frozen-world town builder for your phone: build and upgrade your town, recruit
heroes, march guards across the world map, and hold out through an endless winter. Nothing for sale.**

**Play it now:** https://eddyarriaga00.github.io/pocket-survival/ (add it to your home screen for full screen)
· [About the game](https://eddyarriaga00.github.io/pocket-survival/board.html)

> **v0.6.0: the town builder.** Build and upgrade timers with a builder queue and speed-ups, power, six heroes with
> drawn portraits, a world map with beasts and resource nodes, a quest chain with Claim rewards, daily quests, a 7-day
> gift, rotating events, chests and a bag. The winter no longer ends at day 30: storms every ten days and a Great
> Blizzard every tenth day, colder each time. See [docs/PLAN.md](docs/PLAN.md) and [docs/ROADMAP.md](docs/ROADMAP.md).

A Pocket game, alongside [PocketSoccer](https://github.com/eddyarriaga00/pocket-soccer),
[PocketBasketball](https://github.com/eddyarriaga00/pocket-basketball),
[PocketFootball](https://github.com/eddyarriaga00/pocket-football) and [PocketFall](https://github.com/eddyarriaga00/pocketfall).

## The idea

A survival town builder in the style the genre made popular, played the way its fans like it: a furnace in the snow,
buildings that level up on timers, heroes to collect, a world map to send guards across, rewards that burst out of
chests. Two things stay from earlier versions: the cold is real (heat is a ring on the map, named people can be lost),
and nothing is ever sold. Gems, speed-ups and recruit tickets all come from playing.

## How to play

- **Heat adds degrees.** The furnace adds +22° to +40° inside its ring (more per level). Below −5° people get colder:
  sick, frostbitten, then lost for good (Story difficulty: never lost).
- **Build and upgrade.** Everything takes time on the builder queue (one builder, two from furnace level 4). Nothing
  can be above the furnace's level. Speed-ups from the bag cut the wait; the last minute is free.
- **Collect** the bubbles over your buildings. **Claim** the quest card when it turns gold.
- **Heroes** come from recruit tickets. Field manuals level them up, duplicates add stars, and each has a town skill
  (faster building, more coal, warmer furnace...).
- **The world map:** train guards at the barracks, send them to forests, coal fields and elk herds to gather, or
  against beasts for manuals, chests and gems. Power decides fights.
- **Every day:** the 7-day gift, five daily quests and a silver chest, and a two-day event (Frost Hunt, Coal Rush).
- **Storms** come about every ten days; a **Great Blizzard** every tenth day, colder each time. Stock coal, burn Over.

| Touch | Does |
|---|---|
| Tap a building | Round action buttons around it: Details, Upgrade (Lv N→N+1), Speed up, Train, Collect, Move, Remove |
| Tap a bubble | Collect what a building made (🪵 🪨 🍖). Porters carry the rest in at noon and 17:30; a full store stops work |
| Tap a Build sign | Builds on that plot. Each plot is for one kind of building; outer plots open with the furnace level |
| Quest card → Go / Claim | Takes you straight to the next step; Claim opens the reward |
| Bottom row | Heroes, Bag, Build, Quests, World (Town on the map) |
| Left column | The builder queue, training and marches, with timers; tap Free when under a minute |
| Right column | Daily gift, daily quests, the current event (red dots: something to claim) |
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
node tools/winter.js 20       # twenty headless towns, 30 days each, on the real sim (add --lazy, --notap, --story, --days=N)
```

## How it is built

Plain JavaScript and three.js r159 (from jsDelivr, as the sister games load it), with no build step. The town and the world map are seen
from a fixed isometric angle: low-poly models, firelight, shadows, day and night, and storms. With no WebGL, or `?2d` in
the address, the game shows a short message (it needs WebGL). It is a PWA with a network-first
service worker, so it plays offline once it has loaded. It is hosted on GitHub Pages from `main`.

The world, names and art are all its own and fictional. Nothing is sold here.
