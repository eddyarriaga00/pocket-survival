/* PocketSurvival: the town. State, production, build timers, survivors, the furnace, saves. No DOM, so
   tools/town-test.js runs it headless. Exposed as PSV.sim (js/meta.js and js/hud.js use the same API).
   Everything runs on the wall clock (PSV.now): buildings keep working while the game is closed, up to their store. */
(function () {
  'use strict';
  const G = typeof window !== 'undefined' ? window : globalThis;
  const PSV = G.PSV, B = PSV.BUILD;
  PSV.now = PSV.now || (() => Date.now());
  const now = () => PSV.now();
  const COLS = 17, ROWS = 17, FC = 8, FR = 8, SAVE_KEY = 'pocketsurvival.town.v1';
  const DAY_MS = 8 * 60 * 1000;                                       // a day and night every 8 minutes, for the look
  let S = null;

  /* ---------- events ---------- */
  const handlers = {};
  function on(ev, f) { (handlers[ev] = handlers[ev] || []).push(f); }
  function emit(ev, a) { (handlers[ev] || []).forEach(f => f(a)); }
  const say = text => emit('say', text);
  const bonus = k => (PSV.meta ? PSV.meta.bonus(k) : 0);

  /* ---------- new town ---------- */
  function newGame() {
    const t = now();
    S = { v: 1, seed: (Math.random() * 1e9) | 0, born: t, last: t, level: 1, wood: 80, coal: 50, food: 40, gems: 0,
      buildings: [], nextId: 1, survivors: 5, arriveT: 0, fed: 1, lit: true, goal: 0, goalReady: false, stats: {} };
    addBuilding('furnace', { c: FC, r: FR, id: -1 }, 1);
    for (const p of PSV.PLOTS.filter(p => p.type === 'shelter').slice(0, 2)) addBuilding('shelter', p, 1);
    emit('new', S);
    return S;
  }
  function addBuilding(type, plot, lv) {
    const b = { id: S.nextId++, type, plot: plot.id, c: plot.c, r: plot.r, lv: lv || 0, up: null, store: 0, last: now() };
    S.buildings.push(b); return b;
  }

  /* ---------- lookups ---------- */
  const building = id => S.buildings.find(b => b.id === id);
  const plotOf = id => PSV.PLOTS.find(p => p.id === id);
  const builtOn = plotId => S.buildings.find(b => b.plot === plotId);
  // What stands on a tile: a building or a plot (3×3 footprint each). For taps and walking.
  function plotAt(c, r) {
    if (Math.abs(c - FC) <= 1 && Math.abs(r - FR) <= 1) return { furnace: true };
    return PSV.PLOTS.find(p => Math.abs(c - p.c) <= 1 && Math.abs(r - p.r) <= 1) || null;
  }
  function buildingAt(c, r) { const p = plotAt(c, r); if (!p) return null; return p.furnace ? S.buildings[0] : builtOn(p.id) || null; }
  const blockedAt = (c, r) => { const p = plotAt(c, r); return !!p && (p.furnace || !!builtOn(p.id)); };
  const furnace = () => S.buildings[0];

  /* ---------- the economy ---------- */
  const canAfford = cost => Object.keys(cost || {}).every(k => (S[k] || 0) >= cost[k]);
  const pay = cost => { for (const k in cost) S[k] -= cost[k]; };
  function rateOf(b) {
    const d = B[b.type]; if (!d.makes || b.lv < 1) return 0;
    let r = d.rate * PSV.rateMul(b.lv) * (1 + bonus(d.makes));
    if (b.type === 'hunters') r *= 1 + 0.1 * S.buildings.filter(x => x.type === 'cookhouse').reduce((s, x) => s + x.lv, 0);
    if (!S.lit) r *= 0.5;                                              // the furnace is out: everyone works slowly
    if (!S.fed) r *= 0.7;
    return r;
  }
  const storeBoost = () => 1 + 0.3 * S.buildings.filter(x => x.type === 'storehouse').reduce((s, x) => s + x.lv, 0);
  const storeCap = b => Math.round(B[b.type].rate * PSV.rateMul(Math.max(1, b.lv)) * 30 * storeBoost());   // half an hour of work
  const burn = () => 1 + 0.6 * S.level;                                // coal a minute
  const eat = () => S.survivors * 0.4;                                 // food a minute
  const beds = () => S.buildings.filter(b => b.type === 'shelter' && b.lv > 0).reduce((s, b) => s + PSV.bedsAt(b.lv), 0);
  function perMin() {
    const o = { wood: 0, coal: -burn(), food: -eat() };
    for (const b of S.buildings) { const m = B[b.type].makes; if (m) o[m] += rateOf(b); }
    return o;
  }
  function collect(id) {
    const b = building(id); if (!b || !(b.store >= 1)) return 0;
    const n = Math.floor(b.store); b.store -= n; S[B[b.type].makes] += n;
    S.stats.collected = (S.stats.collected || 0) + n;
    emit('collect', { b, n }); checkGoals();
    return n;
  }

  /* ---------- building and upgrading ---------- */
  const builders = () => (S.level >= 4 ? 2 : 1);
  const busy = () => S.buildings.filter(b => b.up).length;
  function startTimer(secs, to, extra) { secs = Math.max(2, Math.round(secs * (1 - Math.min(0.5, bonus('build'))))); const t = now(); return Object.assign({ to, start: t, end: t + secs * 1000 }, extra || {}); }
  const left = b => (b.up ? Math.max(0, (b.up.end - now()) / 1000) : 0);
  function canBuildOn(plotId) {
    const p = plotOf(plotId); if (!p) return 'No plot';
    if (builtOn(p.id)) return 'Already built';
    if (S.level < p.unlock) return `Opens at furnace level ${p.unlock}`;
    if (busy() >= builders()) return 'Your builders are busy';
    const cost = B[p.type].cost; if (!canAfford(cost)) return 'Not enough ' + Object.keys(cost).filter(k => S[k] < cost[k]).join(' and ');
    return '';
  }
  function build(plotId) {
    const why = canBuildOn(plotId); if (why) { say(why + '.'); return null; }
    const p = plotOf(plotId); pay(B[p.type].cost);
    const b = addBuilding(p.type, p, 0);
    b.up = startTimer(B[p.type].time, 1);
    emit('build', b); return b;
  }
  const lvOf = b => (b.type === 'furnace' ? S.level : b.lv);
  const upCostOf = b => PSV.upCost(b.type, lvOf(b));
  function canUpgrade(id) {
    const b = building(id); if (!b) return 'Gone';
    if (b.up) return 'Already being built';
    if (lvOf(b) >= PSV.MAX_LV) return 'Max level';
    if (b.type !== 'furnace' && b.lv >= S.level) return `Upgrade the furnace first (level ${S.level})`;
    if (busy() >= builders()) return 'Your builders are busy';
    const cost = upCostOf(b); if (!canAfford(cost)) return 'Not enough ' + Object.keys(cost).filter(k => S[k] < cost[k]).join(' and ');
    return '';
  }
  function upgrade(id) {
    const b = building(id), why = canUpgrade(id); if (why) { say(why + '.'); return false; }
    pay(upCostOf(b)); const to = lvOf(b) + 1;
    b.up = startTimer(PSV.upTime(b.type, to), to);
    emit('upgrade', b); return true;
  }
  function finish(b) {
    const u = b.up; b.up = null;
    if (b.type === 'furnace') S.level = u.to;
    b.lv = u.to; b.last = now();
    emit(u.to === 1 ? 'built' : 'upgraded', b);
    if (b.type === 'furnace') say(`🔥 The furnace reached level ${S.level}! New plots and higher levels are open.`);
    checkGoals();
  }
  function checkTimers() { for (const b of S.buildings) if (b.up && now() >= b.up.end) finish(b); }
  function speedUp(id, secs) { const b = building(id); if (!b || !b.up) return false; b.up.end -= secs * 1000; checkTimers(); return true; }

  /* ---------- the clock: production, coal, food, survivors ---------- */
  function update() {
    if (!S) return;
    const t = now(), mins = Math.max(0, Math.min(60 * 24, (t - S.last) / 60000)); S.last = t;
    checkTimers();
    if (mins <= 0) return;
    S.coal -= burn() * mins; if (S.coal <= 0) { S.coal = 0; if (S.lit) { S.lit = false; say('🔥 The furnace is out of coal! Everyone works at half speed.'); emit('out'); } } else if (!S.lit && S.coal > 5) { S.lit = true; say('🔥 The furnace roars back to life.'); }
    S.food -= eat() * mins; if (S.food <= 0) { S.food = 0; if (S.fed) { S.fed = false; say('🍖 Out of food! Survivors work slower and no one new will come.'); } } else if (!S.fed && S.food > 5) S.fed = true;
    for (const b of S.buildings) {
      const m = B[b.type].makes; if (!m || b.lv < 1) continue;
      b.store = Math.min(storeCap(b), (b.store || 0) + rateOf(b) * mins);
    }
    // New survivors find the town while there are free beds and food.
    if (S.fed && S.survivors < beds()) {
      S.arriveT += mins * 60;
      while (S.arriveT >= 25 && S.survivors < beds()) { S.arriveT -= 25; S.survivors++; emit('arrive', S.survivors); }
    } else S.arriveT = 0;
    checkGoals();
  }
  const checkGoals = () => { if (PSV.meta && S) PSV.meta.checkQuest(); };
  const nightness = () => { const f = ((now() - (S ? S.born : 0)) % DAY_MS) / DAY_MS; return Math.max(0, Math.min(1, (Math.cos((f - 0.15) * Math.PI * 2) * -1 - 0.15) * 1.4)); };
  const day = () => 1 + Math.floor((now() - S.born) / DAY_MS);
  const hhmm = () => { const f = ((now() - S.born) % DAY_MS) / DAY_MS, m = Math.floor((f * 24 + 7) % 24 * 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };

  /* ---------- saves ---------- */
  const store = () => (typeof localStorage !== 'undefined' ? localStorage : null);
  function save() { const s = store(); if (!S || !s) return; try { s.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* full */ } }
  function peek() { const s = store(); try { return s && JSON.parse(s.getItem(SAVE_KEY)); } catch (e) { return null; } }
  function load(data) {
    S = data; const before = { wood: S.wood, coal: S.coal, food: S.food };
    emit('load', S);
    const t0 = S.last; update();
    S.awayMins = (now() - t0) / 60000;
    S.away = { wood: 0, coal: 0, food: 0 };
    for (const b of S.buildings) if (B[b.type].makes) S.away[B[b.type].makes] += Math.floor(b.store);
    void before;
    return S;
  }
  function clearSave() { const s = store(); if (s) s.removeItem(SAVE_KEY); }

  PSV.sim = {
    COLS, ROWS, FC, FR, SAVE_KEY,
    get S() { return S; },
    on, emit, say, newGame, load, save, peek, clearSave, update,
    building, buildingAt, blockedAt, plotAt, plotOf, builtOn, furnace, lvOf,
    canAfford, rateOf, storeCap, burn, eat, beds, perMin, collect,
    builders, busy, left, canBuildOn, build, canUpgrade, upCostOf, upgrade, speedUp, checkTimers,
    nightness, day, hhmm,
  };
})();
