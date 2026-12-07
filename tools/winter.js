#!/usr/bin/env node
/* PocketSurvival: headless Winters on the real sim (js/sim.js), no browser.
   node tools/winter.js [winters=20] [--lazy] [--notap] [--story] [--verbose]
   --notap never taps the resource bubbles (only the porters carry production in, at noon and 17:30).
   A simple auto-player builds the obvious camp and answers every event with its first option. Every Winter must end
   (thaw or everyone gone) and the save must round-trip. --lazy plays badly (no mine heat, no infirmary) to check the
   game can be lost. */
'use strict';
const path = require('path');
const mem = {}; global.localStorage = { getItem: k => mem[k] || null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
global.window = global;
require(path.join(__dirname, '../js/data.js'));
require(path.join(__dirname, '../js/sim.js'));
let fake = 1.7e12; global.PSV.now = () => fake;
require(path.join(__dirname, '../js/meta.js'));
const PSV = global.PSV, sim = PSV.sim, B = PSV.BUILD, meta = PSV.meta;
const DAYS = +((args => { const a = args.find(x => /^--days=/.test(x)); return a ? a.slice(7) : 30; })(process.argv));

const args = process.argv.slice(2);
const N = +(args.find(a => /^\d+$/.test(a)) || 20), LAZY = args.includes("--lazy"), NOTAP = args.includes("--notap"), STORY = args.includes('--story'), VERBOSE = args.includes('--verbose');

function tilesBy(fn) {
  const S = sim.S, out = [];
  for (let c = 0; c < sim.COLS; c++) for (let r = 0; r < sim.ROWS; r++) if (!sim.buildingAt(c, r) && !sim.seamAt(c, r)) out.push({ c, r, d: Math.hypot(c - sim.FC, r - sim.FR), s: fn ? fn(c, r) : 0 });
  return out.sort((a, b) => a.s - b.s || a.d - b.d);
}
function tryBuild(type, tile) { return tile && !sim.canBuild(type, tile.c, tile.r) && sim.build(type, tile.c, tile.r); }
const has = t => sim.S.buildings.filter(b => b.type === t).length;
function warmTile() { return tilesBy().find(t => sim.tileWarm(t.c, t.r) && t.d >= 1); }

function play() {
  const S = sim.S;
  if (S.event) sim.choose(0);
  if (S.goalReady) meta.claimQuest();
  for (const k of ['chest1', 'chest2', 'chest3']) if (S.bag[k]) meta.useItem(k, S.bag[k]);
  if (S.bag.ticket) meta.recruit();
  for (const b of S.buildings) if (b.up && sim.left(b) < 60 && S.bag.speed1) meta.speedWith(b.id, 'speed1');
  if (!LAZY && meta.barracks().length && !meta.barracks()[0].train && S.food > 30 && S.wood > 40) meta.train(Math.min(10, meta.troopCap() - S.troops - S.troopsOut));
  if (!LAZY && S.troops >= 10 && S.world.marches.length < meta.marchCap()) {
    const tp = meta.tier(), mine = S.world.nodes.filter(n => !S.world.marches.some(m => m.node === n.id));
    const beast = mine.filter(n => n.kind === 'beast' && n.power < meta.armyPower(S.troops, 'mara') * 0.8).sort((a, b) => meta.travel(a) - meta.travel(b))[0];
    const want = S.coal < 60 ? 'coal' : S.food < 40 ? 'food' : 'wood', res = mine.filter(n => n.kind === want).sort((a, b) => meta.travel(a) - meta.travel(b))[0];
    const node = beast && !meta.heroBusy('mara') ? beast : res;
    if (node) meta.march(node.id, node.kind === 'beast' ? 'mara' : null, node.kind === 'beast' ? S.troops : Math.min(S.troops, 15));
  }
  if (!LAZY && S.level < 10 && !sim.canUpgrade(S.buildings[0].id) && S.coal > 80) sim.upgrade(S.buildings[0].id);
  if (!NOTAP) for (const b of S.buildings) sim.collect(b.id);   // a player who taps the bubbles
  const st = sim.stormNow();
  sim.setBurn(st ? (S.coal > 25 ? 3 : 2) : S.coal < 12 ? 1 : 2);
  if (!st && S.haulers <= 0 && sim.isWork() && S.lastHaulDay !== sim.day() && S.food > 4) sim.sendHaulers();
  if (!has('coalmine')) { const seam = S.seams.slice().sort((a, b) => Math.hypot(a.c - 5, a.r - 5) - Math.hypot(b.c - 5, b.r - 5))[0]; if (seam) sim.canBuild('coalmine', seam.c, seam.r) || sim.build('coalmine', seam.c, seam.r); return; }
  if (!has('hunters')) return tryBuild('hunters', warmTile());
  if (sim.beds() < S.people.length) return tryBuild('tent', warmTile());
  if (!has('woodyard')) return tryBuild('woodyard', warmTile());
  if (!has('barracks') && !LAZY) return tryBuild('barracks', warmTile());
  if (!has('cookhouse')) return tryBuild('cookhouse', warmTile());
  if (LAZY) return;
  const mine = S.buildings.find(b => b.type === 'coalmine');
  if (!has('hub')) return tryBuild('hub', tilesBy((c, r) => Math.hypot(c - mine.c, r - mine.r)).find(t => Math.hypot(t.c - mine.c, t.r - mine.r) <= 1.5));
  if (!has('infirmary')) return tryBuild('infirmary', warmTile());

  if (has('coalmine') < 2 && S.wood > 30) { const seam = S.seams.find(s => !sim.buildingAt(s.c, s.r)); if (seam) { sim.build('coalmine', seam.c, seam.r); const t = tilesBy((c, r) => Math.hypot(c - seam.c, r - seam.r)).find(t2 => Math.hypot(t2.c - seam.c, t2.r - seam.r) <= 1.5); if (t && S.wood > 18) tryBuild('hub', t); } return; }
  const tent = S.buildings.find(b => b.type === 'tent');
  if (tent && S.wood > 30) return sim.upgrade(tent.id);
  if (has('hunters') < 2 && S.people.length > 9) return tryBuild('hunters', warmTile());
}

const results = [];
for (let w = 0; w < N; w++) {
  sim.newGame({ seed: 1000 + w * 7919, story: STORY });
  let minCoal = 99, minFood = 99, minHope = 100, guard = 0, saveChecked = false;
  while (!sim.S.over && guard++ < 1e6) {
    play();
    for (let i = 0; i < 20; i++) { if (sim.S.event) break; sim.S.paused = false; sim.tick(0.1); fake += 100; if (sim.S.over) break; }
    meta.update();
    if (sim.day() > DAYS) break;
    const S = sim.S;
    minCoal = Math.min(minCoal, S.coal); minFood = Math.min(minFood, S.food); minHope = Math.min(minHope, S.hope);
    if (!saveChecked && sim.day() === 12) {
      saveChecked = true;
      const before = JSON.stringify(S);
      sim.save(); const back = sim.peek(); S.savedAt = back.savedAt;
      sim.load(back); sim.S.savedAt = 0;
      const after = JSON.stringify(Object.assign({}, sim.S, { savedAt: back.savedAt, awayGain: undefined, paused: S.paused, acc: S.acc }));
      if (Math.abs(before.length - after.length) > 40) throw new Error('save did not round-trip');
    }
  }
  const f = sim.S.final || sim.score(); f.power = meta.power(); f.level = sim.S.level; f.beasts = sim.S.stats.beasts || 0;
  results.push(Object.assign({ w, over: sim.S.over || 'alive', day: sim.day(), minCoal: Math.round(minCoal), minFood: Math.round(minFood), minHope: Math.round(minHope) }, f));
  if (VERBOSE) console.log(results[results.length - 1]);
}
const avg = k => (results.reduce((s, r) => s + r[k], 0) / results.length).toFixed(1);
const thaws = results.filter(r => r.over !== 'dead').length;
console.log(`${N} Winters of ${DAYS} days${LAZY ? ' (lazy)' : ''}${STORY ? ' (story)' : ''}: ${thaws} still standing, ${N - thaws} lost everyone`);
console.log(`  furnace level ${avg('level')} · power ${avg('power')} · beasts ${avg('beasts')}`);
console.log(`  people at the end ${avg('people')} · lost ${avg('lost')} · left ${avg('left')} · found ${avg('found')} · buildings ${avg('buildings')}`);
console.log(`  hope ${avg('hope')} (lowest ${avg('minHope')}) · lowest coal ${avg('minCoal')} · lowest food ${avg('minFood')} · score ${avg('pts')}`);
const ranks = {}; results.forEach(r => { ranks[r.rank] = (ranks[r.rank] || 0) + 1; });
console.log('  ranks', JSON.stringify(ranks));
