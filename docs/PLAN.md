# PocketSurvival: game plan

**A frozen-world city builder for your phone. Portrait, one thumb. One furnace, a ring of heat, and a camp of named
people who need it. Survival that can actually fail, short skill runs out in the snow, and nothing you can buy.
The game the ads promised.**

Sister game to [PocketSoccer](https://github.com/eddyarriaga00/pocket-soccer),
[PocketBasketball](https://github.com/eddyarriaga00/pocket-basketball),
[PocketFootball](https://github.com/eddyarriaga00/pocket-football) and [PocketFall](https://github.com/eddyarriaga00/pocketfall):
the same family of plain-JavaScript, no-install, phone-first browser games, published on GitHub Pages.

Research behind every decision here: [RESEARCH.md](RESEARCH.md). Working status and test steps: [ROADMAP.md](ROADMAP.md).

> Status (2026-12-07): **planning**. Nothing here is final. The live page is a concept board with a small playable
> heat toy, so the owner can feel the core idea on a phone before the real build starts.

---

## 0. The owner's brief

> "PocketSurvival … basically a game like Whiteout Survival except better, use GitHub Pages, this is for mobile,
> this is planning stage."

Whiteout Survival (Century Games, #2 Strategy on the App Store, about 482K ratings) is the reference. "Better" is
read here as: keep what makes its first hour great, and fix the five things its players complain about most.
PocketSurvival is its own game: its own world, names, art and rules. No Whiteout names, art or assets are used.

## 1. Pillars

1. **Survival that can fail.** Heat is a place on the map, not a number in a menu. The furnace throws a ring of
   warmth; coal keeps it alive; a tent outside the ring is a person getting colder. People can get sick, lose
   fingers, or be lost for good. Storms are forecast, then they arrive, and you prepare for them.
2. **The ads are the game.** Whiteout's players were promised the survival scenes in the ads and got a menu 4X
   (RESEARCH §4). Here the short skill runs are the permanent core: plough a road, fish through the ice, route heat
   pipes, run a sledge rescue. Every run is 1 to 3 minutes and feeds the camp.
3. **Your time is respected.** No speed-ups for sale, no energy, no fixed online windows. Timers are short and
   honest. **Nothing bad happens while you are away:** the camp keeps working, but the calendar waits for you.
4. **People, not population.** Every survivor has a name, a face, a trait and a small story. You remember who you
   lost. Leaders are met in the story, not pulled from a gacha.
5. **Winters end.** A run is one Winter of 30 days, building to a final whiteout storm. Survive it and the thaw
   scores your camp, keeps your Legacy unlocks, and the next Winter starts somewhere new. No endless power creep,
   no dead servers.
6. **Portrait, one thumb, offline first.** Plays from the home screen with no signal. Sessions of 2 to 5 minutes
   always hold one real decision.

## 2. The core loop

```
          ┌──────────── Camp (the map around the furnace) ◄────────────────┐
          │   place buildings in the heat · assign people · set the burn   │
          ▼                                                                │
   Day clock runs ──► Night: the cold bites ──► Events: a choice, a sick child, a stranger at the gate
          │                                                                │
          ├──► Expedition (1–3 min skill run) ──► coal, wood, iron, people ─┤
          │                                                                │
          └──► Storm forecast ──► prepare ──► Storm ──► who made it ───────┘
                                                   │
                         Day 30: the Whiteout ──► Thaw: score, Legacy, next Winter
```

- **Camp:** a small grid around one furnace, seen from above (later at an isometric angle). Drag to build, tap to
  inspect. The heat field is drawn on the snow so you see exactly who is warm.
- **The burn:** Low, Steady, Overdrive. More burn means a wider ring and faster coal. Overdrive too long cracks the
  furnace.
- **Day clock:** about 4 real minutes per day while the game is open. Night is colder. Work happens by day.
- **Events:** a card with two or three choices and a visible cost, Frostpunk-style (a stranger wants in; the
  hunters want to go out in a storm; the cook is stealing).
- **Expeditions:** launched from the Gate. See §4.
- **Storms:** forecast two days ahead with a temperature curve. During a storm the ring shrinks; insulation, heat
  pipes, extra coal and the Infirmary decide how it goes.

## 3. The camp

| Building | Does | Notes |
|---|---|---|
| **Furnace** | Heat ring; levels widen it | The centre of everything; level gates nothing else (unlike Whiteout) |
| Tent → Cabin → Lodge | Shelter, 2–6 people | Insulation tier changes how cold "cold" is |
| Woodyard | Wood | Workers needed; slower in the cold |
| Coal pile / Coal mine | Coal | The mine sits on a seam; seams run out |
| Hunter's lodge | Raw meat | Hunters go out of the ring; risky at night |
| Cookhouse | Meals | Raw meat feeds fewer people and makes them sick |
| Infirmary | Treats sick and frostbitten | Beds are the limit |
| Workshop | Research | Three short trees: Heat, Food, Road |
| Heat pipes / steam hubs | Carry heat out of the ring | The placement puzzle of the mid game |
| Gate & sledge shed | Expeditions | Upgrades unlock longer runs |
| Watchtower | Forecast range, raid warning | |

**Resources:** coal, wood, food (raw and meals), iron, and rare **steam cores** that only expeditions bring home.
Five numbers, no more. (Whiteout's stack of gear, charms, pets, experts and VIP is the power creep its players hate.)

**Survivors:** Healthy → Cold → Sick → Frostbitten → Lost. Traits like *Hardy*, *Cook*, *Night owl*, *Stubborn*.
Morale is one bar: it rises with warm meals and good choices, falls with deaths and broken promises.

## 4. Expeditions (the skill runs)

Each is a small game in its own right, one thumb, 1 to 3 minutes, replayable, with gear upgraded from the camp.

| Run | Gesture | Brings home | Inspired by |
|---|---|---|---|
| **Plough** | Drag the plough through drifts before the fuel runs out | Opens roads to new sites; coal | the Snowbusters event ad |
| **Ice fishing** | Hold to drop the line, steer down, then reel up through the catch | Food, rare fish | Ridiculous Fishing |
| **Heat pipes** | Rotate pipe tiles to carry steam to every hut before the frost spreads | Warms a new district | pipe-routing puzzles |
| **Sledge rescue** | Swipe left/right between lanes; pass the right gates | Survivors, supplies | the "gates" ads of the genre |
| **Scout** | Drag a lantern through fog; find what's out there before it gutters | Map, events, steam cores | |

Runs pay more for skill, but a quiet "auto-run" at 60% reward is always there for a busy minute.

## 5. Threats and fights

- **Cold** is the main enemy. Everything else is secondary.
- **Wildlife:** wolves at night near the hunters' paths. The **Frostback**, a huge bear, is the recurring boss
  (later a shared weekly hunt, §7).
- **Raiders** (from about day 12): short tactical defence at the palisade, Bad North-style. Three troop kinds in a
  triangle: **Shields** beat **Spears**, Spears beat **Bows**, Bows beat Shields. Placement and timing win, not power.
  A fight lasts about 30 seconds.

## 6. Leaders and growth

- **Leaders** (6 to 8 per Winter) join through story events: the Engineer, the Hunter, the Medic, the Preacher… Each
  has one camp perk and one expedition perk, and grows by doing their job. No gacha, no duplicates, no shards.
- **Workshop research:** three short trees per Winter, reset at the thaw.
- **Legacy** (kept between Winters): new starting leaders, new maps (Frozen harbour, Mountain pass, Dead city),
  cosmetic furnace and camp styles, harder modifiers. Never raw power.

## 7. Online (later, optional, never required)

Built on the series' shared Firebase project (Auth + Realtime Database), the same way as the sister games. See
[ACCOUNTS.md](ACCOUNTS.md).

- **Cloud save** at `survival/<uid>`, same record shape and sync rules as the sister games.
- **The Frostback hunt:** one shared bear a week. Every player's hits add to one pool over the week. Async: no
  rally window, no one waiting on you.
- **Winter leaderboards:** score at the thaw, per map and modifier.
- **Ghost runs:** race a friend's plough or sledge run.
- **No PvP attacks on your camp.** Ever. (RESEARCH §3: scouting and attack notifications are a top complaint.)

## 8. What we keep from Whiteout, and what we fix

| Whiteout Survival | PocketSurvival |
|---|---|
| Great first 90 minutes: furnace, cold, survivors | Keep it, and make it the whole game |
| Survival turns into a generic 4X | Survival stays the game; Winters end |
| Ads show minigames the game doesn't have | The minigames are the expeditions |
| Speed-ups, VIP, gacha heroes, uncapped power | Nothing for sale; leaders from story; power capped per Winter |
| Bear Hunt every 2 days, SvS, Foundry at fixed times | Async weekly hunt; nothing on a timetable |
| Scout/attack notifications, offline raids | No attacks on your camp; nothing happens while you're away |
| Server merges, dead states | No servers; one global async layer |
| Fixed city layout | Free placement, and placement matters (heat) |

## 9. Technology

- Plain JavaScript, classic scripts, one namespace (`window.PSV`), no build step, GitHub Pages from `main`. Same
  layout as PocketSoccer and PocketBasketball: `index.html`, `css/`, `js/`, `icons/`, `audio/`, `docs/`, `tools/`.
- **Rendering:** grey-box in Canvas 2D first (prototype the loop fast). For the real look, three.js r159 from
  jsDelivr with an orthographic, isometric camera and low-poly models, as the sister games use (open question 2).
- **Simulation:** a fixed-step, seeded, deterministic sim (`js/sim.js`) kept apart from rendering, so it can run
  headless in Node for balance tests (`node tools/winter.js 50` = fifty Winters).
- **PWA:** manifest, network-first service worker, offline play, safe-area insets, portrait with a "Turn your phone
  upright" overlay. Haptics behind a setting.
- **Saves:** `localStorage` key `pocketsurvival.save.v1`, exported/imported as text; cloud later.
- **Audio:** WebAudio synthesis (wind, fire crackle, UI) on buses into a limiter; CC0 cuts in `sfx.m4a` later.

## 10. Milestones

| | Milestone | Done when |
|---|---|---|
| **M0** | Planning ✅ (2026-12-07) | Repo, docs, Pages concept board with the heat toy |
| M1 | Grey-box camp | Grid, furnace + burn, heat field, 6 buildings, survivors with states, day clock, local save |
| M2 | First expedition: Plough | Playable run that opens a road and brings coal |
| M3 | The first Winter | 30 days, events, 3 forecast storms, the Whiteout, the thaw screen |
| M4 | The look | three.js isometric camp, snow and heat shaders, sound |
| M5 | Fishing, Pipes, Sledge, Scout | All five runs |
| M6 | Raiders | Palisade defence with the troop triangle |
| M7 | Accounts & cloud save | `survival/<uid>` on the shared project |
| M8 | The Frostback hunt | Weekly async boss and Winter leaderboards |

## 11. Open questions for the owner

1. **Repo name:** `pocket-survival` (matches the sister games' slugs) with the display name **PocketSurvival**. OK?
2. **2D or 3D:** grey-box in Canvas 2D, then three.js isometric (recommended), or 3D from day one?
3. **Time:** real-time day clock while open (recommended), or day-by-day turns ("End day" button)?
4. **Winter length:** 30 in-game days (about 2 hours of play) feels right for a first run. Longer?
5. **Online:** start offline-only and add the shared hunt at M8 (recommended), or earlier?
6. **Tone and art:** warm and cosy-bleak (orange firelight on blue snow, like the concept board), or darker?
7. **Survivor deaths:** permanent (recommended, with a gentle "Story" difficulty that prevents them)?
