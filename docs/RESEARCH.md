# PocketSurvival: research notes

What the plan in [PLAN.md](PLAN.md) is based on. Each finding ends with what PocketSurvival does about it.

Caveats: Reddit threads mostly could not be read. Complaint evidence comes from App Store reviews, review
aggregators, long-form reviews, analyst deep-dives and fan guides. Revenue and retention figures are third-party
estimates (Sensor Tower, AppMagic), not company numbers. Some fan-guide timings disagree with each other.

---

## 1. Whiteout Survival: how it works (2026-12-07)

- **The Furnace is the master gate.** Most buildings can't go above the Furnace's level. After level 30 come the Fire
  Crystal tiers (FC1 to FC10), each with 5 sub-stages. One guide puts level 30 to FC10 at about 695 days of build time
  before bonuses.
  → *PocketSurvival's furnace drives heat, not a level cap. A Winter is about 2 hours of play, not 2 years.*
- **Survivors** slow down in the cold, get sick and lose morale. The Clinic heals them, and storms are announced in
  advance. Naavik calls this mostly "a smoke screen": dead survivors come back quickly, and turning the furnace down
  saves very little.
  → *Here the cold has real effects (PLAN pillar 1). People are named, and losing one is permanent.*
- **Base:** fixed layout. Resources are meat, wood, coal, iron, plus steel, which is idle-farmed early on.
  → *Free placement, where where you build matters because of heat.*
- **Heroes:** gacha paid with gems. A new generation arrives about every 80 days. Each hero has exploration skills and
  expedition skills.
  → *Leaders join through the story, with no gacha (PLAN §6).*
- **Map:** solo beasts cost 10 stamina each. Polar Terrors need an alliance rally.
  → *No energy at all.*
- **Troops:** a triangle (Infantry > Lancer > Marksman > Infantry). Guides recommend march ratios such as 50/20/30.
  → *Keep the triangle, but in small fights where placement decides the result (Bad North).*
- **Stat layers:** chief gear, charms, pets, research, experts, VIP with paid "VIP time".
  → *Five resources, no gear or pet stacks.*
- **Alliance and states:** help taps, rallies, "State of Power" SvS about every 10 days, transfers, server merges
  that move cities to random spots.
  → *Async-only social. No servers.*
- **Events:** Bear Hunt about every 48 h (a 30-minute window), Foundry every 2 weeks, monthly Canyon Clash,
  Snowbusters (3 days: spend fuel to plough 25 areas in a snow vehicle), and a monthly ice-fishing tournament inspired
  by Ridiculous Fishing, which Naavik calls "the most original mini-game in WS".
  → *Ploughing and fishing become permanent expeditions (PLAN §4).*

Sources:
- https://hostedgg.com/blog/whiteout-survival-beginner-progression-guide
- https://heaven-guardian.com/whiteout-survival-fire-crystal-furnace-guide/
- https://naavik.co/deep-dives/four-x-evolution-2/
- https://www.pocketgamer.com/whiteout-survival/guide
- https://www.bluestacks.com/blog/game-guides/white-out-survival/wos-hero-guide-en.html
- https://buffbuff.com/blog/whiteout-survival-defeat-nearby-beasts
- https://www.topuplive.com/news/whiteout-survival-troops-guide.html
- https://www.bluestacks.com/blog/game-guides/white-out-survival/wos-svs-guide-en.html
- https://www.bluestacks.com/blog/game-guides/white-out-survival/wos-recurring-events-guide-en.html
- https://www.lootbar.com/blog/en/whiteout-survival-snowbuster-strategy-guide-how-to-win-the-event-easily.html
- https://whiteoutsurvival.app/events/fishing-tournament

## 2. What it does well

- **The first session:** for about 90 minutes it plays like an idle survival builder. The 4X world opens only after
  that, which hides the genre's hardest part.
- **Retention beats its rivals:** iOS US D1/D7/D30 of 42% / 17% / 8%, against Last War's 34% / 11% / 4%. Lifetime
  revenue is about $3.4B (estimate).
- **Flavour:** the Furnace is the visual heart of the city, survivors send you mail, storms come with warnings. "The
  feedback is excellent." Graphics are about 76% positive on Gamebrain.
- **Event variety:** events are generally praised. There are no rewarded ads.

→ *Keep the first hour's feel (fire, cold, named people, warnings) and make it last the whole Winter.*

Sources:
- https://www.blog.udonis.co/statistics/whiteout-survival
- https://sensortower.com/blog/whiteout-survival-usd1-billion-milestone
- https://orcz.com/whiteout-survival-review-strategy-survival-and-the-tyranny-of-the-timer/
- https://gamebrain.co/game/whiteout-survival

## 3. What its players complain about

| Complaint | Evidence | PocketSurvival |
|---|---|---|
| Pay-to-win | Monetization mentions are 85% negative and grinding mentions 96% negative on Gamebrain. "The power divide is uncapped." There was a spending boycott in August 2026. | Nothing for sale |
| Timers and speed-ups | "Timers that exist mostly to make speed-ups feel like oxygen." "I shouldn't have to wait two weeks to upgrade something." | Short honest timers, no speed-ups |
| Survival turns into generic 4X | "The early survival fantasy gradually gives way to a very familiar mobile 4X machine." | Survival stays the game |
| Ads that don't match the game | "It is nothing like the previews you see." | The ad minigames are the game |
| Alliance duty and toxicity | Fixed windows for Bear Hunt, SvS and Foundry; reports of bullying being ignored | Async only, no chat at first |
| Notification spam | "Constant push for paid content and notifications of players scouting and attacking your base." | Opt-in: "storm in 1 h", "expedition back" |
| Dead servers and merges | "The server I'm in many have left." | No servers |
| Power creep | A new hero generation every ~80 days, ever more stat layers | Winters end, Legacy is never raw power |
| Crashes and broken updates | Stability mentions are 95% negative on Gamebrain | Headless test harness before every push |

Sources:
- https://justuseapp.com/en/app/6443575749/whiteout-survival/reviews
- https://topuplist.com/blogs/detail/whiteout-survival-august-2026-spending-boycott-explained
- https://www.change.org/p/stop-unbalanced-updates-restore-phased-rollouts-in-whiteout-survival
- https://www.sikayetvar.com/en/century-games-us/im-being-bullied-in-century-games-whiteout-survival-and-support-still-ignores-my-reports

## 4. The "fake ad" gap: the biggest opening

- Players install expecting the survival and puzzle scenes from the ads, and get timers and menus. The developer
  replied to an App Store review that the ads "only show a tiny portion of the game."
- On 18 Nov 2026 the UK ASA upheld a complaint against Century's Kingshot because its ads "differed materially" from
  the game. It ruled the same way against Dark War Survival, a game in the same genre.
- In Last War, ads built on its minigame make up more than half of ad impressions, and the minigame fills over 60% of
  the first 4 to 5 minutes of play.
- A solo developer built "Real War (Not Fake)" from a fake Last War ad, and players liked it.

→ *PocketSurvival is "the game the ads promised": short skill runs are the permanent core (PLAN pillar 2).*

Sources:
- https://www.asa.org.uk/rulings/century-games-pte-ltd.html
- https://www.asa.org.uk/rulings/omnilojo-pte-ltd.html
- https://naavik.co/digest/how-last-war-is-winning-the-4x-game/
- https://www.notebookcheck.net/Someone-actually-made-one-of-those-fake-ad-games-and-it-s-pretty-good.1188256.0.html

## 5. Other games: what to borrow

| Game | Borrow |
|---|---|
| Frostpunk | Real heat zones, laws and hard choices, a storm finale you prepare for |
| Frostpunk 2 | Survival can grow into a bigger city without losing tension |
| Last War | A skill minigame as onboarding |
| Frozen City | Survivors keep working while you are offline |
| Rise of Kingdoms | Free placement as self-expression |
| Bad North | Tiny readable battles where position wins |
| Northgard | Winter as a recurring strategic beat |
| Ridiculous Fishing | A tight, replayable descend-and-reel loop |

## 6. From the sister games (the owner's own)

- **One shared Firebase project** (Auth + Realtime Database). Each game has one node per user: `saves/` for
  basketball, `soccer/`, `football/`. Any game that publishes rules publishes the union of all games' rules.
  → *PocketSurvival uses `survival/<uid>` (see [ACCOUNTS.md](ACCOUNTS.md)).*
- **Plain JS, no build step, three.js r159 from jsDelivr, IIFE scripts, one namespace.**
  → *`window.PSV`, the same layout.*
- **Network-first service worker, `.nojekyll`, portrait manifest, safe-area CSS vars, a rotate overlay, haptics behind
  a setting.**
  → *Already in place from M0.*
- **`updates.json` news cards, version in `js/data.js`, commit messages like `0.1.0: …`.**
  → *Same.*
- **Headless Node and Playwright harnesses** (basketball's balance/monkey/quality; soccer's harness).
  → *`tools/winter.js` runs Winters headless from M1.*
- **PocketFall** is already a survival game in the series, with hunger and thirst, crafting and days.
  → *PocketSurvival is the strategy side: the camp rather than the person.*
