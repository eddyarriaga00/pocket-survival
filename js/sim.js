/* PocketSurvival: the camp sim. No DOM and no drawing: the 3D view, the 2D fallback and the headless runner
   (tools/winter.js) all run these same rules. Units are tiles; tile (c, r) covers x in [c, c+1), y in [r, r+1).
   Time is game seconds; a day is DAY seconds. The game only runs while it is open: the calendar waits for you.
   All randomness that changes the outcome comes from the seeded rng in the state, so a Winter can be replayed. */
(function () {
  'use strict';
  const G = typeof window !== 'undefined' ? window : globalThis;
  const PSV = G.PSV = G.PSV || {};
  const B = PSV.BUILD;

  const COLS = 11, ROWS = 11, FC = 5, FR = 5;              // grid and furnace tile
  const DAY = 120, DAYS = 30, TICK = 0.1;
  const WORK_FROM = 0.27, WORK_TO = 0.73, DINNER = 0.75, BED = 0.9;
  const BURN = [0, 0.12, 0.22, 0.45];                      // furnace coal per second by burn (level 1)
  const RADIUS = [0, 2.0, 2.9, 3.8];                       // furnace heat ring in tiles by burn (level 1)
  const HUB_R = 1.7, HUB_BURN = 0.05;
  const BONUS = [0, 22, 30, 40], HUB_BONUS = 24, LEVEL_BONUS = 6, COMFY = -5; // heat adds degrees; below COMFY you get colder
  const GAIN = 0.0042, REC = 0.0035;                        // cold gained outside / lost inside the heat, per second
  const HAUL_TIME = 50;
  const WORK_SHARE = 0.46, STORE = 0.4;                     // a full shift fills a building's store in 40% of a day
  const SAVE_KEY = 'pocketsurvival.save.v1';

  let S = null;
  const listeners = {};
  const emit = (ev, a) => (listeners[ev] || []).forEach(f => f(a));

  /* ---------- seeded rng (mulberry32) ---------- */
  function rng() {
    let t = (S.rs = (S.rs + 0x6D2B79F5) | 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  const rr = (a, b) => a + rng() * (b - a);
  const pickR = a => a[Math.floor(rng() * a.length)];

  /* ---------- new game ---------- */
  function newGame(opts) {
    opts = opts || {};
    const seed = (opts.seed >>> 0) || (Date.now() % 2147483647);
    S = {
      v: 1, seed, rs: seed, story: !!opts.story, t: DAY * 0.29, speed: 1, paused: false,
      coal: 60, wood: 30, food: 16, hope: 60, burn: 2, level: 1, strain: 0, r: RADIUS[2],
      nextId: 1, people: [], buildings: [], seams: [], marks: [], storms: [],
      lost: 0, left: 0, born: 0, goal: 0, event: null, usedEvents: [], lastEventDay: 1,
      msg: '', msgT: 0, over: null, ate: 0, lastDinnerDay: 0, lastDawnDay: 1, haulers: 0,
      names: PSV.NAMES.slice(), stats: { built: 0, storms: 0, hauls: 0 },
    };
    // Coal seams: four, out toward the edge of the camp, never inside the starting ring.
    const cand = [];
    for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) { const d = Math.hypot(c - FC, r - FR); if (d >= 3.6 && d <= 5.2) cand.push([c, r]); }
    while (S.seams.length < 4 && cand.length) {
      const [c, r] = cand.splice(Math.floor(rng() * cand.length), 1)[0];
      if (S.seams.every(s => Math.hypot(s.c - c, s.r - r) > 3.5)) S.seams.push({ c, r });
    }
    // Storms: four forecast storms, then the Whiteout over the last two days.
    [5, 11, 17, 23].forEach(d => {
      const day = d + Math.floor(rr(-1, 2));
      const from = (day - 1) * DAY + DAY * rr(0.3, 0.6);
      S.storms.push({ from, to: from + DAY * rr(0.4, 0.6), temp: Math.round(rr(-48, -40)), whiteout: false });
    });
    S.storms.push({ from: (DAYS - 2) * DAY + DAY * 0.1, to: DAYS * DAY, temp: -65, whiteout: true });
    S.buildings.push({ id: S.nextId++, type: 'furnace', c: FC, r: FR, workers: [] });
    addBuilding('tent', 4, 6, true); addBuilding('tent', 6, 4, true);
    for (let i = 0; i < 6; i++) addPerson();
    assignHomes(); autoAssign();
    say('Day 1. Six of you, one furnace. Keep it burning.', 4);
    emit('new', S);
    return S;
  }

  function addPerson(cold) {
    const name = S.names.length ? S.names.splice(Math.floor(rng() * S.names.length), 1)[0] : 'Stranger';
    const traits = Object.keys(PSV.TRAITS);
    const p = { id: S.nextId++, name, trait: rng() < 0.7 ? pickR(traits) : null, x: FC + 0.5 + rr(-1, 1), y: FR + 0.5 + rr(-1, 1),
      tx: FC + 0.5, ty: FR + 0.5, cold: cold || 0, hungry: false, home: null, job: null, away: 0, wait: 0, face: 0, moving: false };
    S.people.push(p);
    return p;
  }
  function addBuilding(type, c, r, free) {
    const b = { id: S.nextId++, type, c, r, workers: [], born: S.t };
    S.buildings.push(b);
    if (!free) S.stats.built++;
    return b;
  }

  /* ---------- queries ---------- */
  const byId = id => S.people.find(p => p.id === id) || S.buildings.find(b => b.id === id);
  const building = id => S.buildings.find(b => b.id === id);
  const buildingAt = (c, r) => S.buildings.find(b => b.c === c && b.r === r);
  const seamAt = (c, r) => S.seams.some(s => s.c === c && s.r === r);
  const day = () => 1 + Math.floor(S.t / DAY);
  const dayFrac = () => (S.t % DAY) / DAY;                       // 0 midnight, .5 noon
  const nightness = () => Math.max(0, Math.cos(dayFrac() * Math.PI * 2)) ** 2;
  const isWork = () => { const f = dayFrac(); return f >= WORK_FROM && f < WORK_TO; };
  const stormNow = () => S.storms.find(s => S.t >= s.from && S.t < s.to) || null;
  const nextStorm = () => S.storms.find(s => s.from > S.t) || null;
  function tempNow() {
    const st = stormNow();
    if (st) return st.temp;
    return Math.round(-16 - day() * 0.6 - 10 * nightness());
  }
  function status(p) {
    if (p.cold < 0.25) return { key: 'well', label: p.hungry ? 'Hungry' : 'Well', col: '#ffb347', work: 1 };
    if (p.cold < 0.5) return { key: 'chilled', label: 'Chilled', col: '#cfe6ff', work: 0.7 };
    if (p.cold < 0.8) return { key: 'sick', label: 'Sick', col: '#7fb8ff', work: 0 };
    return { key: 'frost', label: 'Frostbitten', col: '#5b8cff', work: 0 };
  }
  const lit = () => S.coal > 0;
  function heatSources() {
    const st = stormNow(), cut = st ? (st.whiteout ? 1.4 : 1.0) : 0;
    const out = [{ x: FC + 0.5, y: FR + 0.5, r: S.r, kind: 'furnace', bonus: lit() ? BONUS[S.burn] + LEVEL_BONUS * (S.level - 1) : 6 }];
    if (lit()) for (const b of S.buildings) if (b.type === 'hub') out.push({ x: b.c + 0.5, y: b.r + 0.5, r: Math.max(0.6, HUB_R - cut * 0.5), kind: 'hub', id: b.id, bonus: HUB_BONUS });
    return out;
  }
  // Degrees of heat added at a point (the best source that reaches it). The felt temperature is outside + this.
  function heatAt(x, y) { let best = 0; for (const h of heatSources()) if (Math.hypot(x - h.x, y - h.y) <= h.r + 0.15) best = Math.max(best, h.bonus); return best; }
  const feltAt = (x, y) => tempNow() + heatAt(x, y);
  function inHeat(x, y) { return heatSources().some(h => Math.hypot(x - h.x, y - h.y) <= h.r + 0.15); }
  const tileWarm = (c, r) => inHeat(c + 0.5, r + 0.5);
  function beds() { let n = 0; for (const b of S.buildings) if (b.type === 'tent' || b.type === 'cabin') n += B[b.type].beds; return n; }
  const present = () => S.people.filter(p => p.away <= 0);
  function coalUse() {
    if (!lit()) return 0;
    const hubs = S.buildings.filter(b => b.type === 'hub').length;
    return BURN[S.burn] * (1 + 0.25 * (S.level - 1)) + hubs * HUB_BURN;
  }
  function canAfford(cost) { return !cost || Object.keys(cost).every(k => S[k] >= cost[k]); }
  function pay(cost) { for (const k in cost) S[k] -= cost[k]; }
  // Why a building can't go on (c, r), or '' if it can. moving: the id of a building being moved (no cost).
  function canBuild(type, c, r, moving) {
    const d = B[type];
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return 'Off the map';
    const there = buildingAt(c, r);
    if (there && there.id !== moving) return 'Something is already there';
    if (d.seam && !seamAt(c, r)) return 'A mine must sit on a dark coal seam';
    if (!d.seam && seamAt(c, r)) return 'Keep the seams for mines';
    if (!moving && !canAfford(d.cost)) return 'Not enough ' + Object.keys(d.cost).filter(k => S[k] < d.cost[k]).join(' and ');
    return '';
  }
  // Production waits at the building until someone collects it (tap the bubble), or the porters carry it in at
  // noon and at the end of the work day. A full store stops the work there.
  function storeCap(b) { const d = B[b.type]; return d.makes ? Math.max(3, Math.round(d.rate * d.jobs * DAY * WORK_SHARE * STORE)) : 0; }

  function say(text, secs) { S.msg = text; S.msgT = secs || 3; emit('say', text); }

  /* ---------- actions ---------- */
  function build(type, c, r) {
    const why = canBuild(type, c, r);
    if (why) { say(why); return null; }
    pay(B[type].cost);
    const b = addBuilding(type, c, r);
    if (type === 'tent') assignHomes();
    if (B[type].jobs) autoAssign();
    emit('build', b);
    const warm = tileWarm(c, r);
    say(`${B[type].name} built${warm ? '' : ' — outside the heat'}.`);
    checkGoals();
    return b;
  }
  function upgrade(id) {
    const b = building(id);
    if (!b) return false;
    if (b.type === 'furnace') {
      const cost = PSV.FURNACE_UP[S.level + 1];
      if (!cost) return say('The furnace is as big as it gets.'), false;
      if (!canAfford(cost)) return say('Not enough for the upgrade.'), false;
      pay(cost); S.level++; S.hope = Math.min(100, S.hope + 4);
      say(`Furnace level ${S.level}. The ring grows.`); emit('upgrade', b); checkGoals(); return true;
    }
    if (b.type === 'tent') {
      if (!canAfford(B.cabin.cost)) return say('A cabin needs 14 wood.'), false;
      pay(B.cabin.cost); b.type = 'cabin'; assignHomes();
      say('Cabin raised. Three beds and thick walls.'); emit('upgrade', b); return true;
    }
    return false;
  }
  function move(id, c, r) {
    const b = building(id);
    if (!b || b.type === 'furnace') return false;
    const why = canBuild(b.type, c, r, id);
    if (why) return say(why), false;
    b.c = c; b.r = r;
    for (const p of S.people) if (p._goal === id) p.wait = 0;
    emit('move', b); say(`${B[b.type].name} moved${tileWarm(c, r) ? '' : ' — outside the heat'}.`);
    checkGoals();
    return true;
  }
  function collect(id) {
    const b = building(id); if (!b || !b.store) return 0;
    const n = Math.floor(b.store); if (n < 1) return 0;
    const kind = B[b.type].makes;
    S[kind] += n; b.store -= n;
    emit('collect', { b, n, kind });
    return n;
  }
  function carryIn() {
    let any = 0;
    for (const b of S.buildings) if (b.store > 0) { S[B[b.type].makes] += b.store; any += b.store; b.store = 0; }
    if (any >= 1) emit('carried', any);
  }
  function demolish(id) {
    const b = building(id);
    if (!b || b.type === 'furnace') return;
    for (const p of S.people) { if (p.home === id) p.home = null; if (p.job === id) p.job = null; }
    if (b.store) S[B[b.type].makes] += b.store;
    S.buildings.splice(S.buildings.indexOf(b), 1);
    const back = {}; for (const k in (B[b.type].cost || {})) back[k] = Math.floor(B[b.type].cost[k] / 2);
    for (const k in back) S[k] += back[k];
    assignHomes(); autoAssign();
    say(`${B[b.type].name} taken down. Half the materials back.`);
    emit('demolish', b);
  }
  function setWorkers(id, n) {
    const b = building(id); if (!b || !B[b.type].jobs) return;
    n = Math.max(0, Math.min(B[b.type].jobs, n));
    while (b.workers.length > n) { const pid = b.workers.pop(); const p = byId(pid); if (p) p.job = null; }
    while (b.workers.length < n) {
      const free = S.people.filter(p => !p.job && p.away <= 0).sort((a, c) => a.cold - c.cold)[0]
        || S.people.filter(p => p.job && p.job !== id && p.away <= 0).sort((a, c) => jobPriority(c.job) - jobPriority(a.job))[0];
      if (!free) break;
      if (free.job) { const ob = building(free.job); if (ob) ob.workers = ob.workers.filter(w => w !== free.id); }
      free.job = id; b.workers.push(free.id);
    }
    b.manual = true;
  }
  function jobPriority(bid) { const b = building(bid); return b ? ['woodyard', 'hunters', 'cookhouse', 'infirmary', 'coalmine'].indexOf(b.type) : -1; }
  function autoAssign() {
    // Clean stale links, then fill empty places: coal first, food next, then wood, then the rest.
    for (const b of S.buildings) b.workers = b.workers.filter(id => { const p = byId(id); return p && p.job === b.id; });
    for (const p of S.people) if (p.job && !building(p.job)) p.job = null;
    const order = ['coalmine', 'hunters', 'cookhouse', 'woodyard', 'infirmary'];
    for (const type of order) for (const b of S.buildings.filter(x => x.type === type && !x.manual)) {
      while (b.workers.length < B[type].jobs) {
        const free = S.people.filter(p => !p.job).sort((a, c) => a.cold - c.cold)[0];
        if (!free) return;
        free.job = b.id; b.workers.push(free.id);
      }
    }
  }
  function assignHomes() {
    for (const p of S.people) if (p.home && !building(p.home)) p.home = null;
    const homes = S.buildings.filter(b => b.type === 'tent' || b.type === 'cabin');
    for (const h of homes) {
      let n = S.people.filter(p => p.home === h.id).length;
      for (const p of S.people) { if (n >= B[h.type].beds) break; if (!p.home) { p.home = h.id; n++; } }
    }
  }
  function setBurn(n) { S.burn = n; emit('burn', n); }
  function setSpeed(n) { S.speed = n; emit('speed', n); }
  function sendHaulers() {
    if (stormNow()) return say('Not in a storm. Nobody would come back.'), false;
    if (S.haulers > 0) return say('The haulers are still out.'), false;
    if (S.lastHaulDay === day()) return say('The sledge has been out today. Again tomorrow.'), false;
    if (!isWork()) return say('Only by daylight. Nobody finds the way back in the dark.'), false;
    if (S.food < 2) return say('No food left to send with them (2).'), false;
    const crew = present().filter(p => status(p).work > 0).sort((a, b) => (a.job ? 1 : 0) - (b.job ? 1 : 0) || a.cold - b.cold).slice(0, 2);
    if (crew.length < 2) return say('Nobody fit enough to go.'), false;
    for (const p of crew) { p.away = HAUL_TIME; }
    S.haulers = HAUL_TIME; S.stats.hauls++; S.lastHaulDay = day(); S.food -= 2;
    say(`${crew[0].name} and ${crew[1].name} head out with the sledge.`);
    emit('haul', crew);
    return true;
  }
  function choose(i) {
    const ev = S.event; if (!ev) return;
    const def = PSV.EVENTS.find(e => e.id === ev.id), opt = def.options[i]; if (!opt) return;
    const fx = opt.fx, notes = [];
    for (const k of ['coal', 'wood', 'food']) if (fx[k]) { S[k] = Math.max(0, S[k] + fx[k]); notes.push(`${fx[k] > 0 ? '+' : ''}${fx[k]} ${k}`); }
    if (fx.hope) { S.hope = clampHope(S.hope + fx.hope); notes.push(`${fx.hope > 0 ? '+' : ''}${fx.hope} hope`); }
    if (fx.people) { for (let n = 0; n < fx.people; n++) addPerson(fx.newCold || 0); S.born += fx.people; assignHomes(); autoAssign(); notes.push(`+${fx.people} ${fx.people > 1 ? 'people' : 'person'}`); }
    if (fx.hurt) { present().sort(() => rng() - 0.5).slice(0, fx.hurt).forEach(p => { p.cold = Math.min(0.95, p.cold + fx.hurtCold); }); notes.push(`${fx.hurt} came back cold`); }
    if (fx.heal) { const p = S.people.slice().sort((a, b) => b.cold - a.cold)[0]; if (p) { p.cold = 0.1; notes.push(`${p.name} recovers`); } }
    if (fx.sicken) { const p = pickR(present()); if (p) { p.cold = Math.max(p.cold, 0.6); notes.push(`${p.name} is sick`); } }
    S.event = null; S.paused = false;
    say(notes.length ? notes.join(' · ') : 'So be it.', 3.5);
    emit('chosen', { ev: def, opt });
    checkGoals();
  }
  const clampHope = h => Math.max(0, Math.min(100, h));

  /* ---------- goals ---------- */
  function goalDone(id) {
    const has = t => S.buildings.some(b => b.type === t);
    switch (id) {
      case 'mine': return has('coalmine');
      case 'hunt': return has('hunters');
      case 'beds': return beds() >= S.people.length;
      case 'cook': return has('cookhouse');
      case 'hub': return S.buildings.some(b => b.type === 'hub' && S.buildings.some(m => m.type === 'coalmine' && Math.hypot(m.c - b.c, m.r - b.r) <= HUB_R));
      case 'infirmary': return has('infirmary');
      case 'furnace2': return S.level >= 2;
      default: return false;
    }
  }
  function checkGoals() {
    while (S.goal < PSV.GOALS.length - 1 && goalDone(PSV.GOALS[S.goal].id)) {
      S.goal++; S.hope = clampHope(S.hope + 3);
      emit('goal', PSV.GOALS[S.goal]);
    }
  }

  /* ---------- the tick ---------- */
  function step(realDt) {
    if (!S || S.paused || S.over) return;
    S.acc = (S.acc || 0) + Math.min(0.1, realDt) * S.speed;
    while (S.acc >= TICK) { S.acc -= TICK; tick(TICK); if (S.paused || S.over) break; }
    S.msgT = Math.max(0, S.msgT - realDt);
  }

  function tick(dt) {
    const prevFrac = dayFrac(), prevStorm = stormNow();
    S.t += dt;
    const f = dayFrac(), d = day(), st = stormNow();

    // Storm changes
    if (st && !prevStorm) { say(st.whiteout ? '🌨️ The Whiteout. Hold on until the thaw.' : `🌨️ The storm hits: ${st.temp}°. The rings shrink.`, 4); emit('storm', st); }
    if (!st && prevStorm) {
      S.stats.storms++;
      say('The storm passes.', 3); emit('storm', null);
      S.hope = clampHope(S.hope + 4);
    }

    // Furnace: coal, strain, ring
    const use = coalUse() * dt;
    S.coal = Math.max(0, S.coal - use);
    if (S.burn === 3 && lit()) {
      S.strain += dt;
      if (S.strain > 45) { setBurn(2); S.strain = 0; say('⚠️ The furnace groans. Back to Steady before it cracks.', 3.5); }
    } else S.strain = Math.max(0, S.strain - dt * 0.5);
    let target = lit() ? RADIUS[S.burn] + 0.6 * (S.level - 1) : 0.5;
    if (st && lit()) target = Math.max(0.9, target - (st.whiteout ? 1.4 : 1.0));
    S.r += (target - S.r) * Math.min(1, dt * 1.5);
    if (!lit() && use === 0 && S._outWarned !== d) { S._outWarned = d; say('🔥 The furnace is out! Send haulers for coal.', 4); emit('out'); }

    // Haulers
    if (S.haulers > 0) {
      S.haulers -= dt;
      for (const p of S.people) if (p.away > 0) {
        p.away -= dt;
        p.cold = Math.min(0.95, p.cold + GAIN * dt * 0.35 * (st ? 3 : 1));
        if (p.away <= 0) { p.x = 0.5; p.y = FR + 0.5; }
      }
      if (S.haulers <= 0) haulersBack();
    }

    // People
    const temp = tempNow(), work = isWork(), hopeMul = S.hope < 25 ? 0.8 : 1;
    const infirmaries = S.buildings.filter(b => b.type === 'infirmary');
    const patients = new Map(); infirmaries.forEach(b => patients.set(b.id, 0));
    for (let i = S.people.length - 1; i >= 0; i--) {
      const p = S.people[i];
      if (p.away > 0) continue;
      const s = status(p);
      // Where should they be?
      let goal = null, why = 'idle';
      const job = p.job && building(p.job);
      if (s.work > 0 && job && work && !(st && !tileWarm(job.c, job.r))) { goal = job; why = 'work'; }
      else if (s.work === 0) {
        const inf = infirmaries.find(b => patients.get(b.id) < B.infirmary.beds);
        if (inf) { patients.set(inf.id, patients.get(inf.id) + 1); goal = inf; why = 'heal'; }
        else { goal = p.home && building(p.home); why = 'home'; }
      } else if (f >= WORK_TO && f < BED) { goal = null; why = 'fire'; }
      else { goal = p.home && building(p.home); why = goal ? 'home' : 'fire'; }
      p.doing = why;
      p.wait -= dt;
      if (p.wait <= 0 || p._goal !== (goal ? goal.id : why)) {
        p._goal = goal ? goal.id : why; p.wait = rr(2, 5);
        if (goal) { p.tx = goal.c + 0.5 + rr(-0.3, 0.3); p.ty = goal.r + 0.85 + rr(-0.1, 0.1); }
        else { const a = rr(0, Math.PI * 2), rd = rr(0.75, 1.3); p.tx = FC + 0.5 + Math.cos(a) * rd; p.ty = FR + 0.5 + Math.sin(a) * rd; }
      }
      const dx = p.tx - p.x, dy = p.ty - p.y, dd = Math.hypot(dx, dy), spd = 1.3 * dt;
      if (dd > 0.02) { p.x += dx / dd * Math.min(spd, dd); p.y += dy / dd * Math.min(spd, dd); p.face = Math.atan2(dx, dy); p.moving = true; } else p.moving = false;
      const atGoal = dd < 0.5;

      // Cold: the felt temperature is the outside plus the heat that reaches you; walls cut what is left.
      const atInf = why === 'heal' && atGoal;
      let felt = temp + heatAt(p.x, p.y);
      if (atInf) felt = Math.max(felt, COMFY + 1);              // the infirmary has its own stove
      if (felt >= COMFY) {
        const medic = atInf && goal.workers.length && byId(goal.workers[0]) && byId(goal.workers[0]).doing === 'work';
        p.cold = Math.max(0, p.cold - REC * dt * (p.hungry ? 0.5 : 1) * (atInf ? (medic ? 6 : 3) : 1));
      } else {
        let insul = 1;
        if (why === 'home' && atGoal && goal) insul = B[goal.type].insul;
        p.cold += GAIN * dt * ((COMFY - felt) / 20) * insul * (p.trait === 'hardy' ? 0.7 : 1) * (p.hungry ? 1.4 : 1);
      }
      if (S.story) p.cold = Math.min(0.97, p.cold);
      if (p.cold >= 1) { loseP(p, `💔 ${p.name} was lost to the cold.`); continue; }

      // Work
      if (why === 'work' && atGoal && B[job.type].makes) {
        let rate = B[job.type].rate * s.work * hopeMul * (p.trait === 'quick' ? 1.25 : 1);
        if (job.type === 'hunters') {
          if (p.trait === 'tracker') rate *= 1.3;
          const cook = S.buildings.find(b => b.type === 'cookhouse' && b.workers.some(id => { const q = byId(id); return q && q.doing === 'work'; }));
          if (cook) { const q = byId(cook.workers[0]); rate *= q && q.trait === 'cook' ? 2 : 1.5; }
        }
        job.store = Math.min(storeCap(job), (job.store || 0) + rate * dt);
      }
    }

    // Porters carry what wasn't collected: at noon and when work ends
    if ((prevFrac < 0.5 && f >= 0.5) || (prevFrac < WORK_TO && f >= WORK_TO)) carryIn();

    // Dinner
    if (prevFrac < DINNER && f >= DINNER && S.lastDinnerDay !== d) {
      S.lastDinnerDay = d;
      const eaters = present();
      const have = Math.floor(S.food), eat = Math.min(have, eaters.length);
      S.food -= eat; S.ate = eat;
      const order = eaters.slice().sort((a, b) => a.cold - b.cold); // the coldest eat first
      order.reverse().forEach((p, i) => { p.hungry = i >= eat; });
      const hungry = eaters.length - eat;
      if (hungry > 0) { S.hope = clampHope(S.hope - 5 - hungry); say(`🍲 Not enough food: ${hungry} went to bed hungry.`, 4); }
      else S.hope = clampHope(S.hope + 1);
      const tellers = S.people.filter(p => p.trait === 'story' && p.away <= 0).length;
      S.hope = clampHope(S.hope + Math.min(2, tellers));
      emit('dinner', { eat, hungry });
    }

    // Dawn
    if (d !== S.lastDawnDay) {
      S.lastDawnDay = d;
      if (d > DAYS) return thaw();
      if (S.hope <= 0 && S.people.length) {
        const p = S.people.slice().sort((a, b) => b.cold - a.cold)[0];
        S.left++; dropP(p); say(`${p.name} walked out into the snow. Hope is gone.`, 4); emit('left', p);
        S.hope = 10;
      }
      const ns = nextStorm();
      if (ns && ns.from - S.t < DAY * 2.2) say(`Day ${d}. ${ns.whiteout ? 'The Whiteout' : 'A storm'} is coming: ${ns.temp}°.`, 4);
      else say(`Day ${d}.`, 2);
      maybeEvent(d);
    }
    if (!S.people.length) return gameOver();
    S.marks = S.marks.filter(m => S.t - m.t < 12);
  }

  function loseP(p, text) { S.lost++; S.marks.push({ x: p.x, y: p.y, t: S.t }); dropP(p); S.hope = clampHope(S.hope - 12); say(text, 4); emit('lost', p); }
  function dropP(p) {
    for (const b of S.buildings) b.workers = b.workers.filter(id => id !== p.id);
    S.people.splice(S.people.indexOf(p), 1);
    assignHomes(); autoAssign();
  }
  function haulersBack() {
    S.haulers = 0;
    let coal = Math.round(rr(14, 22)), wood = Math.round(rr(8, 14)), food = rng() < 0.3 ? Math.round(rr(4, 8)) : 0;
    S.coal += coal; S.wood += wood; S.food += food;
    let text = `🛷 Haulers back: +${coal} coal, +${wood} wood${food ? `, +${food} food` : ''}`;
    if (rng() < 0.1) { const p = addPerson(0.45); S.born++; assignHomes(); autoAssign(); text += `, and ${p.name}, found in the snow`; }
    say(text, 4); emit('hauled');
  }
  function maybeEvent(d) {
    if (d < 2 || d - S.lastEventDay < 2 || S.lastEventDay > d || stormNow() || rng() > 0.55) return;
    const pool = PSV.EVENTS.filter(e => !S.usedEvents.slice(-4).includes(e.id));
    const ev = pickR(pool);
    S.lastEventDay = d; S.usedEvents.push(ev.id);
    S.event = { id: ev.id }; S.paused = true;
    emit('event', ev);
  }
  function score() {
    const buildings = S.buildings.length - 1;
    const pts = S.people.length * 100 + Math.round(S.hope) * 2 + buildings * 10 + (S.level - 1) * 40 - S.lost * 60 - S.left * 40;
    const rank = S.lost + S.left === 0 && S.people.length >= 6 ? 'Hearthkeeper' : pts >= 1200 ? 'Warden of the Flame' : pts >= 700 ? 'Steady Hand' : pts >= 300 ? 'Survivor' : 'Ember';
    return { pts: Math.max(0, pts), rank, people: S.people.length, lost: S.lost, left: S.left, found: S.born, buildings, hope: Math.round(S.hope), storms: S.stats.storms };
  }
  function thaw() { S.over = 'thaw'; S.paused = true; S.final = score(); emit('over', S.over); }
  function gameOver() { S.over = 'dead'; S.paused = true; S.final = score(); emit('over', S.over); }

  /* ---------- save ---------- */
  function save(store) {
    store = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    if (!S || !store) return;
    try { S.savedAt = Date.now(); store.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* full or private */ }
  }
  function peek(store) {
    store = store || (typeof localStorage !== 'undefined' ? localStorage : null);
    try { const s = JSON.parse(store.getItem(SAVE_KEY)); return s && s.v === 1 ? s : null; } catch (e) { return null; }
  }
  function load(data) {
    S = typeof data === 'string' ? JSON.parse(data) : data;
    S.paused = !!S.event || !!S.over; S.acc = 0;
    // The camp kept working while you were away (a little), but the calendar waited.
    const away = S.savedAt ? (Date.now() - S.savedAt) / 1000 : 0;
    if (away > 120 && !S.over) {
      const k = Math.min(away, 8 * 3600) / (8 * 3600);           // up to 8 hours counts
      const gain = { wood: 0, coal: 0, food: 0 };
      for (const b of S.buildings) if (B[b.type].makes) gain[B[b.type].makes] += b.workers.length * B[b.type].rate * DAY * 0.3 * k * 2;
      for (const key in gain) { gain[key] = Math.round(gain[key]); S[key] += gain[key]; }
      S.awayGain = gain;
    } else S.awayGain = null;
    emit('load', S);
    return S;
  }
  function clearSave(store) { store = store || (typeof localStorage !== 'undefined' ? localStorage : null); try { store.removeItem(SAVE_KEY); } catch (e) { /* */ } }

  PSV.sim = {
    COLS, ROWS, DAY, DAYS, FC, FR, HUB_R, SAVE_KEY,
    get S() { return S; },
    newGame, load, save, peek, clearSave, step, tick,
    build, canBuild, upgrade, demolish, move, collect, storeCap, WORK_SHARE, setWorkers, setBurn, setSpeed, sendHaulers, choose, say,
    buildingAt, seamAt, building, byId, status, tempNow, stormNow, nextStorm, day, dayFrac, nightness, isWork,
    heatSources, inHeat, heatAt, feltAt, tileWarm, beds, coalUse, canAfford, score, present,
    on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); },
  };
})();
