# PocketSurvival: accounts and cloud saves (planned, M7)

Nothing online is built yet. PocketSurvival plays fully offline, and the save lives in `localStorage`
(`pocketsurvival.save.v1`).

## The plan

- Use **the series' shared Firebase project** (`blockfootball-a13c9`): Auth (Email/Password, Google) and the Realtime
  Database. This is the same project and config as PocketSoccer, PocketBasketball and PocketFootball. Copy the config
  block from `pocket-soccer/js/account.js` when M7 starts, and load the SDK lazily (compat 13.3.0, with SRI) as they
  do. Signing in once works across all the Pocket games.
- **Save node:** `survival/<uid>` with the same record shape as the sister games: `{at, dev, z, data, name}`. Only
  the owner can read or write it, and only while signed in with password or google.com.
- **Sync:** upload about 4 s after a local save and when the app goes to the background. If both sides changed, the
  player chooses which one to keep.
- **The Frostback hunt (M8):** `survival_hunt/<week>/<uid>` holds each player's damage, totalled into one shared pool.
  Each player can write only their own entry, and the total must only go up.

## Rules: read before publishing

**Any game that publishes database rules must publish the union of every game's rules.** Start from the newest
`docs/firebase-rules.json` in the sister repos (PocketFootball's at the time of writing), add the `survival` nodes,
and publish that whole file. Publishing PocketSurvival's nodes alone would wipe out the other games' rules.
