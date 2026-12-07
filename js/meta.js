/* PocketSurvival: the progression around the camp. Items and chests, heroes, guards and the world map, the quest
   chain, daily quests, the login gift, timed events and power. State lives in the same save as the camp (S.bag,
   S.heroes, S.world, ...). Timers use the wall clock (PSV.now), so marches and training finish while the game is
   closed, like building. No DOM: tools/winter.js runs this too. Nothing here is for sale. */
(function () {
  'use strict';
  const G = typeof window !== 'undefined' ? window : globalThis;
  const PSV = G.PSV, sim = PSV.sim, B = PSV.BUILD;
  PSV.now = PSV.now || (() => Date.now());
  const now = () => PSV.now();
  let S = null;
  const emit = (ev, a) => sim.emit(ev, a);

  /* ---------- items ---------- */
  const ITEMS = PSV.ITEMS = {
    gems: { name: 'Gems', icon: '💎', tier: 3 },
    wood: { name: 'Wood', icon: '🪵', tier: 0 }, coal: { name: 'Coal', icon: '🪨', tier: 0 }, food: { name: 'Food', icon: '🍖', tier: 0 },
    speed1: { name: '1-minute speed-up', icon: '⏱️', sec: 60, tier: 0 },
    speed5: { name: '5-minute speed-up', icon: '⏱️', sec: 300, tier: 1 },
    speed60: { name: '1-hour speed-up', icon: '⌛', sec: 3600, tier: 2 },
    wood100: { name: 'Crate of wood', icon: '🪵', res: 'wood', n: 100, tier: 1 },
    coal100: { name: 'Crate of coal', icon: '🪨', res: 'coal', n: 100, tier: 1 },
    food100: { name: 'Crate of food', icon: '🍖', res: 'food', n: 100, tier: 1 },
    manual: { name: 'Field manual', icon: '📘', xp: 100, tier: 1, desc: 'Hero experience' },
    ticket: { name: 'Recruit ticket', icon: '🎟️', tier: 2, desc: 'Recruit a hero' },
    chest1: { name: 'Wooden chest', icon: '📦', chest: 1, tier: 1 },
    chest2: { name: 'Silver chest', icon: '🧰', chest: 2, tier: 2 },
    chest3: { name: 'Golden chest', icon: '👑', chest: 3, tier: 3 },
  };
  const RES = ['wood', 'coal', 'food', 'gems'];

  /* ---------- heroes (original; portraits are drawn by js/portraits.js) ---------- */
  PSV.HEROES = [
    { id: 'mara', name: 'Mara Holt', rarity: 'rare', role: 'Builder', skill: { build: 0.1 }, desc: 'Builds and upgrades 10% faster', atk: 8, def: 10, hp: 120,
      look: { skin: '#f1c7a0', hair: '#7a4a2a', hairStyle: 'braid', hat: '#c0392b', coat: '#34466a', trim: '#f3ead8', eyes: '#3b6ea5', extra: 'goggles' } },
    { id: 'ivo', name: 'Ivo Stern', rarity: 'rare', role: 'Miner', skill: { coal: 0.15 }, desc: 'Coal mines dig 15% more', atk: 10, def: 8, hp: 110,
      look: { skin: '#e0b08a', hair: '#2b2b33', hairStyle: 'short', hat: '#4a4a58', coat: '#5a3d2e', trim: '#d9c9a8', eyes: '#5a3a22', extra: 'beard' } },
    { id: 'tess', name: 'Tess Lund', rarity: 'rare', role: 'Hunter', skill: { food: 0.15 }, desc: 'Hunters bring 15% more food', atk: 12, def: 6, hp: 100,
      look: { skin: '#f5d2b4', hair: '#d9a441', hairStyle: 'long', hat: '#2f5a4f', coat: '#2f5a4f', trim: '#efe6d2', eyes: '#3f7f5e', extra: 'bow' } },
    { id: 'oona', name: 'Oona Brisk', rarity: 'epic', role: 'Medic', skill: { heal: 0.3 }, desc: 'The infirmary heals 30% faster', atk: 9, def: 14, hp: 160,
      look: { skin: '#c98e6a', hair: '#1e1a22', hairStyle: 'bun', hat: '#e9edf2', coat: '#8fa3c2', trim: '#ffffff', eyes: '#3a2a1a', extra: 'medic' } },
    { id: 'bram', name: 'Bram Ashford', rarity: 'epic', role: 'Captain', skill: { troops: 0.15 }, desc: 'Guards hit 15% harder', atk: 18, def: 14, hp: 180,
      look: { skin: '#e8b996', hair: '#b8462f', hairStyle: 'mohawk', hat: null, coat: '#6b3b3b', trim: '#c9b28a', eyes: '#2a4a6a', extra: 'scar' } },
    { id: 'sigrid', name: 'Sigrid Vale', rarity: 'legend', role: 'Flamekeeper', skill: { heat: 4, wood: 0.1 }, desc: 'The furnace burns 4° hotter; wood +10%', atk: 22, def: 18, hp: 220,
      look: { skin: '#f0c8a2', hair: '#eef3f9', hairStyle: 'flowing', hat: null, coat: '#2a3346', trim: '#ffb347', eyes: '#ff9a4a', extra: 'flame' } },
  ];
  const HERO = id => PSV.HEROES.find(h => h.id === id);
  const RARITY = { rare: { name: 'Rare', col: '#4f9be8', shards: 10 }, epic: { name: 'Epic', col: '#a66bff', shards: 20 }, legend: { name: 'Legendary', col: '#ffb347', shards: 40 } };
  PSV.RARITY = RARITY;
  const heroMul = h => (1 + 0.08 * (h.lv - 1)) * (1 + 0.25 * (h.stars - 1));
  function heroPower(id) { const d = HERO(id), h = S.heroes[id]; return h ? Math.round((d.atk * 3 + d.def * 2 + d.hp / 5) * heroMul(h)) : 0; }
  // Town skills of the heroes you have, a little stronger with stars.
  function bonus(k) {
    if (!S || !S.heroes) return 0;
    let v = 0; for (const id in S.heroes) { const d = HERO(id); if (d && d.skill[k]) v += d.skill[k] * (1 + 0.2 * (S.heroes[id].stars - 1)); }
    return v;
  }
  function recruit() {
    if (!(S.bag.ticket > 0)) return null;
    S.bag.ticket--;
    const roll = rand(), rarity = roll < 0.06 ? 'legend' : roll < 0.3 ? 'epic' : 'rare';
    const pool = PSV.HEROES.filter(h => h.rarity === rarity), d = pool[Math.floor(rand() * pool.length)];
    let fresh = false;
    if (!S.heroes[d.id]) { S.heroes[d.id] = { lv: 1, xp: 0, stars: 1, shards: 0 }; fresh = true; }
    else S.heroes[d.id].shards += RARITY[d.rarity].shards / 2;
    count('recruit'); checkQuest();
    emit('recruit', { hero: d, fresh });
    return { hero: d, fresh };
  }
  function heroXp(id, manuals) {
    const h = S.heroes[id]; if (!h || !(S.bag.manual >= manuals)) return false;
    S.bag.manual -= manuals; h.xp += manuals * ITEMS.manual.xp;
    while (h.xp >= h.lv * 100 && h.lv < 10 * h.stars) { h.xp -= h.lv * 100; h.lv++; }
    emit('hero', id); return true;
  }
  function starUp(id) {
    const h = S.heroes[id], need = RARITY[HERO(id).rarity].shards * h.stars;
    if (!h || h.stars >= 5 || h.shards < need) return false;
    h.shards -= need; h.stars++; emit('hero', id); return true;
  }

  /* ---------- guards (troops) ---------- */
  const barracks = () => S.buildings.filter(b => b.type === 'barracks' && b.lv > 0);
  const tier = () => 1 + Math.floor((Math.max(0, ...barracks().map(b => b.lv)) - 1) / 3);
  const troopCap = () => 30 + barracks().reduce((s, b) => s + 40 * b.lv, 0);
  const TRAIN_COST = { food: 1, wood: 1 };
  function canTrain(n) {
    const b = barracks()[0];
    if (!b) return 'Build a barracks first';
    if (b.train) return 'The barracks is already training';
    if (S.troops + S.troopsOut + n > troopCap()) return `Room for ${troopCap()} guards (build or upgrade a barracks)`;
    if (S.food < n * TRAIN_COST.food || S.wood < n * TRAIN_COST.wood) return `Needs ${n} food and ${n} wood`;
    return '';
  }
  function train(n) {
    const why = canTrain(n); if (why) return sim.say(why + '.'), false;
    const b = barracks()[0];
    S.food -= n * TRAIN_COST.food; S.wood -= n * TRAIN_COST.wood;
    const secs = Math.max(5, Math.round(n * 2.5 / (1 + 0.15 * (b.lv - 1))));
    b.train = { n, start: now(), end: now() + secs * 1000 };
    sim.say(`Training ${n} guards.`); return true;
  }
  function speedTrain(secs) { const b = barracks().find(x => x.train); if (b) { b.train.end -= secs * 1000; update(); } }

  /* ---------- the world map ---------- */
  const WORLD = 40, TOWN = { x: 20, y: 20 };
  const KINDS = { wood: { name: 'Forest', icon: '🌲', res: 'wood' }, coal: { name: 'Coal field', icon: '⛰️', res: 'coal' }, food: { name: 'Elk herd', icon: '🦌', res: 'food' }, beast: { name: 'Beast', icon: '🐺' } };
  const BEASTS = ['Snow wolf', 'Ice bear', 'Frost boar', 'Tundra lynx'];
  let rs = 1;
  function rand() { rs = (rs + 0x6D2B79F5) | 0; let t = rs; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  function spawnNode(kind, near) {
    for (let tries = 0; tries < 60; tries++) {
      const a = rand() * Math.PI * 2, d = 2.6 + Math.pow(rand(), 0.85) * 16.5;
      const x = Math.round((TOWN.x + Math.cos(a) * d) * 2) / 2, y = Math.round((TOWN.y + Math.sin(a) * d) * 2) / 2;
      if (x < 1 || y < 1 || x > WORLD - 1 || y > WORLD - 1) continue;
      if (S.world.nodes.some(n => Math.hypot(n.x - x, n.y - y) < 1.4)) continue;
      const k = kind || (rand() < 0.36 ? 'beast' : ['wood', 'coal', 'food'][Math.floor(rand() * 3)]);
      const lv = Math.max(1, Math.min(10, 1 + Math.floor(d / 3.2) + (rand() < 0.3 ? 1 : 0) - (rand() < 0.2 ? 1 : 0)));
      const n = { id: S.world.next++, kind: k, x, y, lv };
      if (k === 'beast') { n.name = BEASTS[Math.floor(rand() * BEASTS.length)]; n.power = Math.round(55 * Math.pow(lv, 1.7)); }
      else n.amt = 120 + lv * 90;
      S.world.nodes.push(n); return n;
    }
    return null;
  }
  const nodeById = id => S.world.nodes.find(n => n.id === id);
  const travel = n => Math.round(4 + Math.hypot(n.x - TOWN.x, n.y - TOWN.y) * 1.3);    // seconds each way
  const marchCap = () => (S.level >= 5 ? 3 : 2);
  const heroBusy = id => S.world.marches.some(m => m.hero === id);
  function armyPower(troops, hero) { return Math.round(troops * 4 * tier() * (1 + bonus('troops')) + (hero ? heroPower(hero) : 0)); }
  function canMarch(node, hero, troops) {
    if (!node) return 'It is gone';
    if (S.world.marches.length >= marchCap()) return `Only ${marchCap()} marches at once`;
    if (S.world.marches.some(m => m.node === node.id)) return 'Someone is already headed there';
    if (troops < 1) return 'Send at least one guard';
    if (troops > S.troops) return `You have ${S.troops} guards at home`;
    if (hero && heroBusy(hero)) return 'That hero is already out';
    return '';
  }
  function march(nodeId, hero, troops) {
    const n = nodeById(nodeId), why = canMarch(n, hero, troops); if (why) return sim.say(why + '.'), false;
    S.troops -= troops; S.troopsOut += troops;
    const t = travel(n), m = { id: S.world.next++, node: n.id, kind: n.kind, hero: hero || null, troops, phase: 'out', start: now(), arrive: now() + t * 1000, end: now() + t * 1000, x: n.x, y: n.y, loot: {} };
    S.world.marches.push(m);
    sim.say(n.kind === 'beast' ? `Your guards march on the ${n.name.toLowerCase()} (Lv ${n.lv}).` : `Your guards set out for the ${KINDS[n.kind].name.toLowerCase()}.`);
    emit('march', m); return m;
  }
  function recall(id) { const m = S.world.marches.find(x => x.id === id); if (!m || m.phase === 'back') return; const done = Math.min(1, (now() - m.start) / Math.max(1, m.arrive - m.start)); m.phase = 'back'; m.start = now(); m.end = now() + Math.max(2000, (m.arrive - m.start) * done); }
  function battle(m, n) {
    const P = armyPower(m.troops, m.hero), Q = n.power;
    const chance = 1 / (1 + Math.exp(-(P - Q) / (0.22 * Q)));
    const win = rand() < chance;
    const lossK = win ? Math.max(0.02, Math.min(0.35, 0.3 * Q / P)) : Math.max(0.25, Math.min(0.7, 0.5 * Q / P));
    const lost = Math.min(m.troops, Math.round(m.troops * lossK));
    m.troops -= lost; S.troopsOut -= lost; S.troopsLost = (S.troopsLost || 0) + lost;
    const loot = {};
    if (win) {
      loot.food = 25 * n.lv; loot.wood = 15 * n.lv; if (n.lv >= 3) loot.coal = 12 * n.lv;
      if (rand() < 0.5) loot.manual = 1 + Math.floor(n.lv / 4);
      const c = rand(); if (c < 0.12 + n.lv * 0.02) loot.chest2 = 1; else if (c < 0.5) loot.chest1 = 1;
      if (rand() < 0.08 + n.lv * 0.01) loot.ticket = 1;
      if (n.lv >= 4 && rand() < 0.3) loot.gems = 5 * n.lv;
      if (m.hero) heroGain(m.hero, 20 * n.lv);
      S.world.nodes.splice(S.world.nodes.indexOf(n), 1); S.world.respawn.push({ kind: 'beast', at: now() + 90000 });
      count('beast'); if (n.lv >= 3) S.stats.beast3 = true; S.stats.beasts = (S.stats.beasts || 0) + 1;
      points(10 * n.lv, 'beast');
    }
    const report = { id: m.id, win, name: n.name, lv: n.lv, P, Q, lost, sent: m.troops + lost, loot, hero: m.hero, t: now() };
    S.reports.unshift(report); S.reports.length = Math.min(S.reports.length, 12);
    m.loot = loot; m.win = win;
    emit('battle', report);
  }
  function heroGain(id, xp) { const h = S.heroes[id]; if (!h) return; h.xp += xp; while (h.xp >= h.lv * 100 && h.lv < 10 * h.stars) { h.xp -= h.lv * 100; h.lv++; } }
  function update() {
    if (!S) return;
    const t = now();
    // Training
    for (const b of S.buildings) if (b.train && t >= b.train.end) { S.troops += b.train.n; count('train', b.train.n); S.stats.trained = (S.stats.trained || 0) + b.train.n; sim.say(`${b.train.n} guards are ready.`); emit('trained', b.train.n); b.train = null; checkQuest(); }
    // Marches
    for (const m of S.world.marches.slice()) {
      if (t < m.end) continue;
      const n = nodeById(m.node);
      if (m.phase === 'out') {
        if (!n) { m.phase = 'back'; m.start = m.end; m.end = m.start + travelOf(m) * 1000; continue; }
        if (m.kind === 'beast') { battle(m, n); m.phase = 'back'; m.start = m.end; m.end = m.start + travelOf(m) * 1000; }
        else { m.phase = 'gather'; m.start = m.end; const want = Math.min(n.amt, m.troops * 14); m.want = want; m.end = m.start + Math.round((12 + want / (3 + n.lv)) * 1000); }
      } else if (m.phase === 'gather') {
        const got = n ? Math.min(n.amt, m.want) : 0;
        if (n) { n.amt -= got; if (n.amt <= 0) { S.world.nodes.splice(S.world.nodes.indexOf(n), 1); S.world.respawn.push({ kind: n.kind, at: t + 60000 }); } }
        m.loot = { [KINDS[m.kind].res]: got }; if (rand() < 0.25) m.loot.chest1 = 1;
        if (m.hero) heroGain(m.hero, Math.round(got / 6));
        count('gather'); S.stats.gathered = (S.stats.gathered || 0) + got; points(Math.round(got / 10), 'gather');
        m.phase = 'back'; m.start = m.end; m.end = m.start + travelOf(m) * 1000;
      } else {
        S.world.marches.splice(S.world.marches.indexOf(m), 1);
        S.troops += m.troops; S.troopsOut -= m.troops;
        const loot = m.loot || {};
        if (Object.keys(loot).length) grant(loot, m.kind === 'beast' ? (m.win ? 'Victory spoils' : null) : 'Gathered', true);
        emit('home', m); checkQuest();
      }
    }
    for (const r of S.world.respawn.slice()) if (t >= r.at) { S.world.respawn.splice(S.world.respawn.indexOf(r), 1); spawnNode(r.kind); }
    daily(); eventTick();
  }
  const travelOf = m => travel({ x: m.x, y: m.y });

  /* ---------- rewards ---------- */
  // Adds resources and items. title: show the reward popup (else only the resources fly in). quiet: no popup at all.
  function grant(items, title, quiet) {
    for (const k in items) {
      const n = items[k]; if (!n) continue;
      if (RES.includes(k)) S[k] = (S[k] || 0) + n; else S.bag[k] = (S.bag[k] || 0) + n;
    }
    emit('reward', { items, title, quiet: !!quiet && !title });
  }
  const CHESTS = {
    1: () => ({ [pick(['wood', 'food', 'coal'])]: 40 + Math.floor(rand() * 40), speed1: 1 + Math.floor(rand() * 3), ...(rand() < 0.4 ? { manual: 1 } : {}), ...(rand() < 0.1 ? { ticket: 1 } : {}) }),
    2: () => ({ wood: 80, coal: 60, food: 60, speed5: 2, manual: 2, gems: 10, ...(rand() < 0.35 ? { ticket: 1 } : {}) }),
    3: () => ({ wood100: 2, coal100: 2, speed60: 1, manual: 5, ticket: 1, gems: 40 }),
  };
  const pick = a => a[Math.floor(rand() * a.length)];
  function useItem(k, n) {
    n = n || 1; const it = ITEMS[k]; if (!it || !(S.bag[k] >= n)) return null;
    if (it.chest) { S.bag[k] -= n; const loot = {}; for (let i = 0; i < n; i++) { const l = CHESTS[it.chest](); for (const x in l) loot[x] = (loot[x] || 0) + l[x]; } grant(loot, `${it.name}${n > 1 ? ' ×' + n : ''}`); return loot; }
    if (it.res) { S.bag[k] -= n; grant({ [it.res]: it.n * n }, null, true); return true; }
    return null;
  }
  function speedWith(target, k, n) {
    const it = ITEMS[k]; n = n || 1; if (!it || !it.sec || !(S.bag[k] >= n)) return false;
    S.bag[k] -= n;
    if (target === 'train') speedTrain(it.sec * n); else sim.speedUp(target, it.sec * n);
    count('speed'); return true;
  }
  function gemCost(secs) { return Math.max(1, Math.ceil(secs / 60)); }

  /* ---------- quests: the main chain ---------- */
  PSV.GOALS = [
    { id: 'sawmill', text: 'Build a sawmill', go: 'build:sawmill', reward: { wood: 40, speed1: 2 } },
    { id: 'collect', text: 'Collect 20 wood from your sawmill', go: 'collect:sawmill', reward: { food: 30, speed1: 1 } },
    { id: 'coalmine', text: 'Build a coal mine', go: 'build:coalmine', reward: { wood: 40, coal: 30 } },
    { id: 'hunters', text: 'Build a hunting lodge', go: 'build:hunters', reward: { food: 40, chest1: 1 } },
    { id: 'shelter3', text: 'Build a third shelter', go: 'build:shelter', reward: { wood: 60, speed5: 1 } },
    { id: 'saw2', text: 'Upgrade the sawmill to level 2', go: 'up:sawmill', reward: { coal: 50, speed1: 2 } },
    { id: 'furnace2', text: 'Upgrade the Great Furnace to level 2', go: 'up:furnace', reward: { chest1: 1, ticket: 1 } },
    { id: 'barracks', text: 'Build a barracks', go: 'build:barracks', reward: { food: 60, manual: 2 } },
    { id: 'recruit', text: 'Recruit a hero', go: 'heroes', reward: { manual: 3, gems: 10 } },
    { id: 'train', text: 'Train 20 guards', go: 'up:barracks', reward: { food: 60, wood: 60 } },
    { id: 'gather', text: 'Gather on the world map', go: 'world', reward: { chest1: 1 } },
    { id: 'beast', text: 'Defeat a beast on the world map', go: 'world', reward: { chest1: 1, speed5: 1 } },
    { id: 'storehouse', text: 'Build a storehouse', go: 'build:storehouse', reward: { speed5: 2, gems: 10 } },
    { id: 'furnace3', text: 'Upgrade the Great Furnace to level 3', go: 'up:furnace', reward: { chest2: 1, ticket: 1 } },
    { id: 'pop', text: 'Grow the town to 20 survivors', go: 'build:shelter', reward: { chest2: 1 } },
    { id: 'furnace4', text: 'Upgrade the Great Furnace to level 4', go: 'up:furnace', reward: { chest2: 1, gems: 20 } },
    { id: 'cookhouse', text: 'Build a cookhouse', go: 'build:cookhouse', reward: { food: 200, ticket: 1 } },
    { id: 'beast3', text: 'Defeat a level 3 beast', go: 'world', reward: { chest2: 1 } },
    { id: 'furnace5', text: 'Upgrade the Great Furnace to level 5', go: 'up:furnace', reward: { chest3: 1, gems: 50 } },
    { id: 'power', text: 'Reach 10,000 power', go: 'up:furnace', reward: { chest3: 1 } },
    { id: 'furnace7', text: 'Upgrade the Great Furnace to level 7', go: 'up:furnace', reward: { chest3: 2 } },
    { id: 'furnace10', text: 'Max out the Great Furnace (level 10)', go: 'up:furnace', reward: { chest3: 3, gems: 200 } },
  ];
  function questDone(id) {
    const has = t => S.buildings.some(b => b.type === t && b.lv > 0);
    switch (id) {
      case 'collect': return (S.stats.collected || 0) >= 20;
      case 'shelter3': return S.buildings.filter(b => b.type === 'shelter' && b.lv > 0).length >= 3;
      case 'saw2': return S.buildings.some(b => b.type === 'sawmill' && b.lv >= 2);
      case 'recruit': return Object.keys(S.heroes).length >= 2;
      case 'gather': return (S.stats.gathered || 0) > 0;
      case 'beast': return (S.stats.beasts || 0) > 0;
      case 'train': return (S.stats.trained || 0) >= 20;
      case 'pop': return S.survivors >= 20;
      case 'beast3': return !!S.stats.beast3;
      case 'power': return power() >= 10000;
      default: { const m = /^furnace(\d+)$/.exec(id); if (m) return S.level >= +m[1]; return has(id); }
    }
  }
  function checkQuest() {
    const q = PSV.GOALS[S.goal]; if (!q) return;
    const done = questDone(q.id);
    if (done && !S.goalReady) { S.goalReady = true; emit('goal', q); }
    else if (!done && S.goalReady) S.goalReady = false;
  }
  function claimQuest() {
    const q = PSV.GOALS[S.goal]; if (!q || !S.goalReady) return false;
    S.goal++; S.goalReady = false;
    grant(q.reward, 'Quest complete');
    checkQuest(); return true;
  }

  /* ---------- daily quests, the login gift, timed events ---------- */
  const dayKey = () => { const d = new Date(now()); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); };
  PSV.DAILY = [
    { id: 'collect', text: 'Tap 10 resource bubbles', n: 10, reward: { speed1: 2 } },
    { id: 'upgrade', text: 'Start 2 builds or upgrades', n: 2, reward: { wood: 50 } },
    { id: 'train', text: 'Train 10 guards', n: 10, reward: { food: 40 } },
    { id: 'gather', text: 'Gather on the world map', n: 1, reward: { coal: 40 } },
    { id: 'beast', text: 'Defeat 2 beasts', n: 2, reward: { manual: 2 } },
  ];
  PSV.LOGIN = [{ wood: 60, speed1: 3 }, { food: 60, manual: 2 }, { chest1: 2 }, { ticket: 1 }, { speed5: 3, coal: 60 }, { chest2: 1, gems: 20 }, { chest3: 1, ticket: 1 }];
  function daily() {
    const k = dayKey();
    if (S.daily.day !== k) S.daily = { day: k, prog: {}, claimed: {}, chest: false };
    if (S.login.day !== k) { S.login.day = k; S.login.ready = true; }
  }
  function count(id, n) { if (!S || !S.daily) return; daily(); S.daily.prog[id] = (S.daily.prog[id] || 0) + (n || 1); }
  function claimDaily(id) {
    const q = PSV.DAILY.find(x => x.id === id);
    if (!q || S.daily.claimed[id] || (S.daily.prog[id] || 0) < q.n) return false;
    S.daily.claimed[id] = true; grant(q.reward, 'Daily quest'); return true;
  }
  function claimDailyChest() { if (S.daily.chest || PSV.DAILY.some(q => !S.daily.claimed[q.id])) return false; S.daily.chest = true; grant({ chest2: 1, gems: 15 }, 'All daily quests done'); return true; }
  function claimLogin() {
    if (!S.login.ready) return false;
    const r = PSV.LOGIN[S.login.streak % 7]; S.login.streak++; S.login.ready = false;
    grant(r, `Day ${((S.login.streak - 1) % 7) + 1} gift`); return true;
  }
  PSV.EVENTS2 = [
    { id: 'hunt', name: 'Frost Hunt', icon: '🐺', text: 'Defeat beasts on the world map for points. Stronger beasts, more points.', from: 'beast' },
    { id: 'haul', name: 'Coal Rush', icon: '⛏️', text: 'Gather on the world map for points: 1 point for every 10 you bring home.', from: 'gather' },
  ];
  const EV_MS = [60, 180, 400], EV_REW = [{ chest1: 2, speed5: 1 }, { chest2: 1, ticket: 1 }, { chest3: 1, gems: 30 }];
  PSV.EV_MS = EV_MS; PSV.EV_REW = EV_REW;
  function eventTick() {
    if (!S.ev || now() >= S.ev.end) {
      const i = S.ev ? (PSV.EVENTS2.findIndex(e => e.id === S.ev.id) + 1) % PSV.EVENTS2.length : 0;
      S.ev = { id: PSV.EVENTS2[i].id, start: now(), end: now() + 2 * 86400000, pts: 0, got: [] };
    }
  }
  function points(n, from) { if (!S.ev) return; const e = PSV.EVENTS2.find(x => x.id === S.ev.id); if (e && e.from === from) S.ev.pts += n; }
  function claimEvent(i) { if (!S.ev || S.ev.got[i] || S.ev.pts < EV_MS[i]) return false; S.ev.got[i] = true; grant(EV_REW[i], 'Event reward'); return true; }

  /* ---------- power ---------- */
  function power() {
    if (!S) return 0;
    let p = S.level * 300 + S.survivors * 10;
    for (const b of S.buildings) if (b.type !== 'furnace' && b.lv > 0) p += Math.round(40 * Math.pow(b.lv, 1.5));
    p += (S.troops + S.troopsOut) * 4 * tier();
    for (const id in S.heroes) p += heroPower(id) * 3;
    return p;
  }

  /* ---------- state ---------- */
  function ensure(st) {
    S = st;
    rs = (S.seed ^ 0x9e3779b9) | 0;
    if (S.rs2) rs = S.rs2;
    S.bag = S.bag || { speed1: 3, speed5: 1, ticket: 0, manual: 2, chest1: 1 };
    S.gems = S.gems || 0;
    S.heroes = S.heroes || { mara: { lv: 1, xp: 0, stars: 1, shards: 0 } };
    if (S.troops == null) { S.troops = 20; S.troopsOut = 0; }
    S.reports = S.reports || [];
    S.daily = S.daily || { day: '', prog: {}, claimed: {}, chest: false };
    S.login = S.login || { day: '', streak: 0, ready: false };
    if (!S.world) { S.world = { next: 1, nodes: [], marches: [], respawn: [] }; for (let i = 0; i < 95; i++) spawnNode(); for (const k of ['wood', 'coal', 'food', 'beast']) for (let i = 0; i < 2; i++) spawnNodeNear(k); }
    if (S.goal >= PSV.GOALS.length) S.goal = PSV.GOALS.length - 1;
    update(); checkQuest();
  }
  // A few easy nodes close to town so the first march is short.
  function spawnNodeNear(kind) {
    for (let tries = 0; tries < 40; tries++) {
      const a = rand() * Math.PI * 2, d = 2.4 + rand() * 2.2, x = Math.round((TOWN.x + Math.cos(a) * d) * 2) / 2, y = Math.round((TOWN.y + Math.sin(a) * d) * 2) / 2;
      if (S.world.nodes.some(n => Math.hypot(n.x - x, n.y - y) < 1.4)) continue;
      const n = { id: S.world.next++, kind, x, y, lv: 1 };
      if (kind === 'beast') { n.name = BEASTS[Math.floor(rand() * BEASTS.length)]; n.power = 55; } else n.amt = 210;
      S.world.nodes.push(n); return;
    }
  }
  sim.on('new', ensure); sim.on('load', ensure);
  sim.on('collect', () => count('collect'));
  sim.on('build', () => count('upgrade'));
  sim.on('upgrade', () => count('upgrade'));
  const _save = sim.save;
  sim.save = function (store) { if (S) S.rs2 = rs; return _save(store); };

  PSV.meta = {
    ITEMS, KINDS, WORLD, TOWN, bonus, power, heroPower, armyPower, tier, troopCap, canTrain, train, recruit, heroXp, starUp, HERO,
    march, canMarch, recall, travel, marchCap, heroBusy, nodeById, update, grant, useItem, speedWith, gemCost,
    checkQuest, claimQuest, questDone, claimDaily, claimDailyChest, claimLogin, claimEvent, count, barracks,
    speedGems(target, secs) { const c = gemCost(secs); if (S.gems < c) return false; S.gems -= c; if (target === 'train') speedTrain(secs + 1); else sim.speedUp(target, secs + 1); return true; },
  };
})();
