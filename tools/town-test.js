#!/usr/bin/env node
/* PocketSurvival: headless towns on the real code (js/town.js + js/meta.js), on a fake clock.
   node tools/town-test.js [towns=4] [--hours=N] [--idle]
   An auto-player taps the quest chain: builds, upgrades, collects every few minutes, trains, marches.
   --idle: only collects once an hour (an absent player). Checks: no NaN, the save round-trips, progress. */
'use strict';
const path = require('path');
const mem = {}; global.localStorage = { getItem: k => mem[k] || null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
global.window = global;
let fake = 1.7e12; global.PSV = { now: () => fake };
for (const f of ['data', 'town', 'meta']) require(path.join(__dirname, `../js/${f}.js`));
const PSV = global.PSV, sim = PSV.sim, meta = PSV.meta, B = PSV.BUILD;
const args = process.argv.slice(2), N = +(args.find(a => /^\d+$/.test(a)) || 4);
const HOURS = +((args.find(a => a.startsWith('--hours=')) || '--hours=6').slice(8)), IDLE = args.includes('--idle');
const rows = [];
for (let w = 0; w < N; w++) {
  fake = 1.7e12 + w * 1e9; sim.newGame(); const S = sim.S;
  let lastCollect = 0, minCoal = 1e9, minFood = 1e9, outMins = 0, timeline = [];
  for (let s = 0; s < HOURS * 3600; s += 5) {
    fake += 5000; sim.update(); meta.update();
    minCoal = Math.min(minCoal, S.coal); minFood = Math.min(minFood, S.food); if (!S.lit) outMins += 5 / 60;
    if (s - lastCollect >= (IDLE ? 3600 : 120)) { lastCollect = s; for (const b of S.buildings) sim.collect(b.id); }
    if (IDLE && s % 3600) continue;
    if (S.goalReady) meta.claimQuest();
    for (const k of ['chest1', 'chest2', 'chest3']) if (S.bag[k]) meta.useItem(k, S.bag[k]);
    while (S.bag.ticket) meta.recruit();
    for (const b of S.buildings) if (b.up && sim.left(b) <= PSV.FREE_SECS) sim.speedUp(b.id, PSV.FREE_SECS + 1);
    // Build: empty open plots, cheapest first; then upgrade the lowest building, the furnace when it's the cap.
    if (sim.busy() < sim.builders()) {
      const open = PSV.PLOTS.filter(p => !sim.builtOn(p.id) && !sim.canBuildOn(p.id));
      if (open.length) sim.build(open[0].id);
      else {
        const f = sim.furnace(), cand = S.buildings.filter(b => b.type !== 'furnace' && !sim.canUpgrade(b.id)).sort((a, b) => a.lv - b.lv);
        if (!sim.canUpgrade(f.id) && (!cand.length || cand[0].lv >= S.level - 1)) sim.upgrade(f.id); else if (cand.length) sim.upgrade(cand[0].id);
      }
    }
    if (meta.barracks().length && !meta.barracks()[0].train && S.food > 60) meta.train(Math.min(20, meta.troopCap() - S.troops - S.troopsOut, Math.floor(S.food / 3), Math.floor(S.wood / 3)));
    if (S.troops >= 10 && S.world.marches.length < meta.marchCap()) {
      const free = S.world.nodes.filter(n => !S.world.marches.some(m => m.node === n.id));
      const P = meta.armyPower(S.troops, 'mara'), beast = free.filter(n => n.kind === 'beast' && n.power < P * 0.8).sort((a, b) => meta.travel(a) - meta.travel(b))[0];
      const res = free.filter(n => n.kind !== 'beast').sort((a, b) => meta.travel(a) - meta.travel(b))[0];
      const n = beast || res; if (n) meta.march(n.id, beast && !meta.heroBusy('mara') ? 'mara' : null, beast ? S.troops : Math.min(S.troops, 15));
    }
    if (s % 3600 === 0) timeline.push(`h${s / 3600}:F${S.level}/q${S.goal}/p${S.survivors}`);
  }
  const bad = ['wood', 'coal', 'food', 'gems', 'survivors'].filter(k => !Number.isFinite(S[k]));
  sim.save(); sim.load(sim.peek());
  rows.push({ furnace: S.level, quest: S.goal, survivors: S.survivors, power: meta.power(), minCoal: Math.round(minCoal), minFood: Math.round(minFood), outMins: Math.round(outMins), heroes: Object.keys(S.heroes).length, bad });
  if (w === 0) console.log(timeline.join(' '));
}
console.table(rows);
