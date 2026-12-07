/* PocketSurvival: the town-builder screens. The chief's power, the resource bar, the side icons (gift, daily, event),
   the builder queue, the bottom row (Heroes, Bag, Build, Quests, World), and their panels; the reward popup that
   bursts and flies into your bag; hero recruiting; speed-ups; training; the world map's cards and marches.
   The camp HUD and the building ring are in js/ui.js. */
(function () {
  'use strict';
  const PSV = window.PSV, sim = PSV.sim, meta = PSV.meta, B = PSV.BUILD, I = PSV.ITEMS, audio = PSV.audio;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pad = n => String(n).padStart(2, '0');
  const fmtT = s => { s = Math.max(0, Math.ceil(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return h ? `${h}:${pad(m)}:${pad(x)}` : `${m}:${pad(x)}`; };
  const fmtN = n => { n = Math.floor(n); return n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : n.toLocaleString('en-US'); };
  const tap = () => { audio.cue('tap'); PSV.ui.vibrate(6); };
  const S = () => sim.S;
  const por = (h, o) => PSV.portraitURI ? `<img class="por" src="${PSV.portraitURI(h, o || {})}" alt="">` : `<span class="por ph">${esc(h.name[0])}</span>`;
  const itemTile = (k, n, cls) => `<div class="it t${(I[k] || {}).tier || 0} ${cls || ''}"><span>${(I[k] || { icon: '?' }).icon}</span><b>${n > 1 || !I[k] || !I[k].chest ? fmtN(n) : ''}</b></div>`;
  const rewardRow = r => `<div class="rrow">${Object.keys(r).map(k => itemTile(k, r[k])).join('')}</div>`;
  // Spans with data-end count down by themselves (no re-render under your finger).
  const timer = end => `<span class="tm" data-end="${end}">${fmtT((end - PSV.now()) / 1000)}</span>`;

  /* ---------- panels ---------- */
  let cur = null;                                         // { kind, arg, tab }
  function open(kind, arg, tab) { cur = { kind, arg, tab: tab || null }; $('panel').classList.remove('hidden'); render(); PSV.ui.closeRing && PSV.ui.closeRing(); }
  function close() { cur = null; $('panel').classList.add('hidden'); }
  $('pClose').addEventListener('click', () => { tap(); if (cur && cur.back) { const b = cur.back; open(b.kind, b.arg, b.tab); } else close(); });
  function render() {
    if (!cur) return;
    const f = PANELS[cur.kind]; if (!f) return close();
    const out = f(cur.arg);
    $('pTitle').innerHTML = out.title;
    $('pTabs').innerHTML = (out.tabs || []).map(([id, label, dot]) => `<button data-tab="${id}" class="${cur.tab === id ? 'on' : ''}">${label}${dot ? '<i class="dot"></i>' : ''}</button>`).join('');
    $('pTabs').classList.toggle('hidden', !out.tabs);
    $('pBody').innerHTML = out.body;
    $('panel').className = 'panel ' + (out.cls || '');
  }
  $('pTabs').addEventListener('click', e => { const b = e.target.closest('[data-tab]'); if (b) { tap(); cur.tab = b.dataset.tab; render(); } });
  $('pBody').addEventListener('click', e => {
    const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
    tap(); const a = el.dataset.a, v = el.dataset.v;
    const fn = ACTS[a]; if (fn) fn(v, el);
    if (cur) render();
  });

  const PANELS = {
    heroes() {
      const st = S(), owned = PSV.HEROES.filter(h => st.heroes[h.id]), rest = PSV.HEROES.filter(h => !st.heroes[h.id]);
      const card = h => { const o = st.heroes[h.id]; return `<button class="hcard ${h.rarity} ${o ? '' : 'locked'}" data-a="hero" data-v="${h.id}">${por(h)}<div class="hn"><b>${esc(h.name.split(' ')[0])}</b><small>${o ? 'Lv ' + o.lv : PSV.RARITY[h.rarity].name}</small></div>${o ? `<div class="stars">${'★'.repeat(o.stars)}</div>` : '<div class="lock">🔒</div>'}</button>`; };
      return { title: '⭐ Heroes', body: `<div class="recruit"><div><b>Recruit</b><small>Rare 70% · Epic 24% · Legendary 6%. Duplicates become shards for stars.</small></div><button class="btn go" data-a="recruit" ${st.bag.ticket > 0 ? '' : 'disabled'}>🎟️ ${st.bag.ticket || 0} · Recruit</button></div>
        <div class="hgrid">${owned.map(card).join('')}${rest.map(card).join('')}</div>` };
    },
    hero(id) {
      const st = S(), h = meta.HERO(id), o = st.heroes[id], R = PSV.RARITY[h.rarity];
      if (!o) return { title: esc(h.name), body: `<div class="hbig ${h.rarity}">${por(h)}</div><p class="sub center">${R.name} ${esc(h.role)} · ${esc(h.desc)}</p><p class="sub center">Not recruited yet. Recruit tickets come from quests, chests, gifts and events.</p>` };
      const need = R.shards * o.stars, cap = 10 * o.stars;
      return { title: `${esc(h.name)}`, cls: 'tall', body: `<div class="hbig ${h.rarity}">${por(h)}<div class="stars big">${'★'.repeat(o.stars)}<i>${'★'.repeat(5 - o.stars)}</i></div></div>
        <p class="sub center"><b class="rar" style="color:${R.col}">${R.name}</b> · ${esc(h.role)} · Power <b>${fmtN(meta.heroPower(id))}</b></p>
        <div class="skill"><span>✨</span><div><b>Town skill</b><small>${esc(h.desc)}${o.stars > 1 ? ` (+${(o.stars - 1) * 20}% from stars)` : ''}</small></div></div>
        <div class="stats"><div class="stat"><small>Attack</small><b>${Math.round(h.atk * (1 + 0.08 * (o.lv - 1)))}</b></div><div class="stat"><small>Defense</small><b>${Math.round(h.def * (1 + 0.08 * (o.lv - 1)))}</b></div><div class="stat"><small>Health</small><b>${Math.round(h.hp * (1 + 0.08 * (o.lv - 1)))}</b></div></div>
        <div class="prog"><span>Level ${o.lv}/${cap}</span><div class="bar"><i style="width:${o.lv >= cap ? 100 : Math.min(100, o.xp / (o.lv * 100) * 100)}%"></i></div></div>
        <div class="row2"><button class="btn go" data-a="xp" data-v="${id}" ${st.bag.manual > 0 && o.lv < cap ? '' : 'disabled'}>📘 Level up (${st.bag.manual || 0})</button>
        <button class="btn" data-a="star" data-v="${id}" ${o.shards >= need && o.stars < 5 ? '' : 'disabled'}>★ Stars ${o.shards}/${need}</button></div>
        ${o.lv >= cap && o.stars < 5 ? '<p class="sub center">Max level for these stars: add a star to go higher.</p>' : ''}` };
    },
    bag(arg) {
      const st = S(), tab = cur.tab || 'all', groups = { all: () => true, speed: k => !!I[k].sec, chest: k => !!I[k].chest || k === 'ticket', res: k => !!I[k].res || k === 'manual' };
      const keys = Object.keys(st.bag).filter(k => st.bag[k] > 0 && I[k] && groups[tab](k));
      const pick = arg && st.bag[arg] > 0 ? arg : null;
      const it = pick && I[pick];
      const use = it ? (it.chest ? `<button class="btn go" data-a="use" data-v="${pick}">Open</button>${st.bag[pick] > 1 ? `<button class="btn" data-a="useall" data-v="${pick}">Open all (${st.bag[pick]})</button>` : ''}`
        : it.res ? `<button class="btn go" data-a="use" data-v="${pick}">Use</button>${st.bag[pick] > 1 ? `<button class="btn" data-a="useall" data-v="${pick}">Use all</button>` : ''}`
          : it.sec ? '<small>Use from a building being built (tap it, then ⏩).</small>' : pick === 'manual' ? '<button class="btn" data-a="go" data-v="heroes">Use on a hero</button>' : pick === 'ticket' ? '<button class="btn go" data-a="go" data-v="heroes">Recruit</button>' : '') : '';
      return { title: '🎒 Bag', tabs: [['all', 'All'], ['speed', 'Speed-ups'], ['chest', 'Chests', st.bag.chest1 || st.bag.chest2 || st.bag.chest3], ['res', 'Resources']],
        body: `<div class="bgrid">${keys.map(k => `<button class="bslot ${pick === k ? 'on' : ''}" data-a="pick" data-v="${k}">${itemTile(k, st.bag[k])}</button>`).join('') || '<p class="sub">Empty. Quests, chests, beasts and gifts fill it.</p>'}</div>
          ${it ? `<div class="bdetail">${itemTile(pick, st.bag[pick])}<div><b>${esc(it.name)}</b><small>${esc(it.desc || (it.chest ? 'Tap Open to see what is inside.' : it.res ? `+${it.n} ${it.res}` : it.sec ? `Takes ${fmtT(it.sec)} off a timer` : ''))}</small></div><div class="bact">${use}</div></div>` : ''}` };
    },
    quests() {
      const st = S(), tab = cur.tab || 'main', q = PSV.GOALS[st.goal];
      const dailyDot = PSV.DAILY.some(d => !st.daily.claimed[d.id] && (st.daily.prog[d.id] || 0) >= d.n);
      if (tab === 'main') return { title: '📜 Quests', tabs: [['main', 'Main', st.goalReady], ['daily', 'Daily', dailyDot]],
        body: q ? `<div class="qbig ${st.goalReady ? 'ready' : ''}"><small>Main quest ${st.goal + 1}/${PSV.GOALS.length}</small><b>${esc(q.text)}</b>${rewardRow(q.reward)}
          ${st.goalReady ? '<button class="btn gold" data-a="claimq">Claim</button>' : `<button class="btn go" data-a="goq">Go</button>`}</div>` : '<p class="sub">Every quest done.</p>' };
      const all = PSV.DAILY.every(d => st.daily.claimed[d.id]);
      return { title: '📜 Quests', tabs: [['main', 'Main', st.goalReady], ['daily', 'Daily', dailyDot]],
        body: `<p class="sub">New every day. Resets at midnight.</p><div class="dlist">${PSV.DAILY.map(d => { const p = Math.min(d.n, st.daily.prog[d.id] || 0), done = p >= d.n, got = st.daily.claimed[d.id];
          return `<div class="dq ${got ? 'got' : ''}"><div class="dt"><b>${esc(d.text)}</b><div class="bar"><i style="width:${p / d.n * 100}%"></i></div><small>${p}/${d.n}</small></div>${rewardRow(d.reward)}
          <button class="btn ${done && !got ? 'gold' : ''}" data-a="claimd" data-v="${d.id}" ${done && !got ? '' : 'disabled'}>${got ? '✓' : 'Claim'}</button></div>`; }).join('')}</div>
          <div class="dchest ${all && !st.daily.chest ? 'ready' : ''}"><span>🧰</span><div><b>All five done</b><small>A silver chest and 15 gems</small></div><button class="btn ${all && !st.daily.chest ? 'gold' : ''}" data-a="dchest" ${all && !st.daily.chest ? '' : 'disabled'}>${st.daily.chest ? '✓' : 'Claim'}</button></div>` };
    },
    login() {
      const st = S(), day = st.login.streak % 7;
      return { title: '🎁 Daily gift', body: `<p class="sub">Come back each day for the next gift. Day 7 is the big one.</p><div class="lgrid">${PSV.LOGIN.map((r, i) => {
        const got = i < day || (i === day && !st.login.ready && st.login.streak > 0 && false), now = i === day && st.login.ready;
        return `<div class="lday ${i === 6 ? 'big' : ''} ${i < day ? 'got' : ''} ${now ? 'now' : ''}"><small>Day ${i + 1}</small>${rewardRow(r)}${i < day ? '<i class="ok">✓</i>' : ''}</div>`; }).join('')}</div>
        <button class="btn ${st.login.ready ? 'gold' : ''} wide" data-a="claiml" ${st.login.ready ? '' : 'disabled'}>${st.login.ready ? 'Claim today’s gift' : 'Come back tomorrow'}</button>` };
    },
    event() {
      const st = S(), e = PSV.EVENTS2.find(x => x.id === st.ev.id), top = PSV.EV_MS[PSV.EV_MS.length - 1];
      return { title: `${e.icon} ${esc(e.name)}`, cls: 'event', body: `<div class="evhead"><span class="evicon">${e.icon}</span><div><b>${esc(e.name)}</b><small>Ends in ${timer(st.ev.end)}</small></div></div>
        <p class="sub">${esc(e.text)}</p><div class="evbar"><div class="bar"><i style="width:${Math.min(100, st.ev.pts / top * 100)}%"></i></div><b>${fmtN(st.ev.pts)} pts</b></div>
        <div class="dlist">${PSV.EV_MS.map((ms, i) => `<div class="dq ${st.ev.got[i] ? 'got' : ''}"><div class="dt"><b>${ms} points</b></div>${rewardRow(PSV.EV_REW[i])}<button class="btn ${st.ev.pts >= ms && !st.ev.got[i] ? 'gold' : ''}" data-a="claime" data-v="${i}" ${st.ev.pts >= ms && !st.ev.got[i] ? '' : 'disabled'}>${st.ev.got[i] ? '✓' : 'Claim'}</button></div>`).join('')}</div>
        <button class="btn go wide" data-a="go" data-v="world">Go to the world map</button>` };
    },
    chief() {
      const st = S(), bl = st.buildings.filter(b => b.type !== 'furnace' && b.lv > 0);
      return { title: '🔥 Chief', body: `<div class="chiefbig"><span class="em">🔥</span><div><small>Power</small><b>${fmtN(meta.power())}</b><small>Furnace level ${st.level} · Day ${sim.day()}</small></div></div>
        <div class="stats"><div class="stat"><small>People</small><b>${st.survivors}</b></div><div class="stat"><small>Guards</small><b>${st.troops + st.troopsOut}</b></div><div class="stat"><small>Heroes</small><b>${Object.keys(st.heroes).length}/${PSV.HEROES.length}</b></div>
        <div class="stat"><small>Buildings</small><b>${bl.length}</b></div><div class="stat"><small>Beasts beaten</small><b>${st.stats.beasts || 0}</b></div><div class="stat"><small>Beds</small><b>${sim.beds()}</b></div></div>
        <h4>Battle reports</h4><div class="reports">${st.reports.map(r => `<div class="rep ${r.win ? 'win' : 'loss'}"><b>${r.win ? 'Victory' : 'Defeat'}</b> vs ${esc(r.name)} Lv ${r.lv}<small>Your power ${fmtN(r.P)} vs ${fmtN(r.Q)} · ${r.lost} of ${r.sent} guards lost</small>${r.win ? rewardRow(r.loot) : ''}</div>`).join('') || '<p class="sub">No battles yet.</p>'}</div>` };
    },
    train() {
      const st = S(), b = meta.barracks()[0];
      if (!b) return { title: '🛡️ Barracks', body: '<p class="sub">Build a barracks to train guards.</p>' };
      const room = meta.troopCap() - st.troops - st.troopsOut, max = Math.max(0, Math.min(room, Math.floor(st.food), Math.floor(st.wood)));
      const n = Math.min(max, cur.n == null ? Math.min(10, max) : cur.n);
      return { title: `🛡️ Barracks · Lv ${b.lv}`, body: `<div class="stats"><div class="stat"><small>At home</small><b>${st.troops}</b></div><div class="stat"><small>Out</small><b>${st.troopsOut}</b></div><div class="stat"><small>Room</small><b>${meta.troopCap()}</b></div></div>
        <p class="sub">Guards tier ${meta.tier()} (every 3 barracks levels makes them stronger). Each costs 1 food and 1 wood.</p>
        ${b.train ? `<div class="busy">🛡️ Training ${b.train.n} guards · ${timer(b.train.end)}<button class="btn" data-a="speed" data-v="train">⏩ Speed up</button></div>`
          : `<div class="slider"><button data-a="n" data-v="${Math.max(1, n - 5)}">−5</button><input type="range" min="1" max="${Math.max(1, max)}" value="${Math.max(1, n)}" id="trainN"><button data-a="n" data-v="${Math.min(max, n + 5)}">+5</button><b id="trainNv">${n}</b></div>
          <button class="btn go wide" data-a="train" ${n >= 1 ? '' : 'disabled'}>Train ${n} · ${Math.max(5, Math.round(n * 2.5 / (1 + 0.15 * (b.lv - 1))))} s</button>`}` };
    },
    speed(target) {
      const st = S(), b = target === 'train' ? meta.barracks().find(x => x.train) : sim.building(+target);
      const end = target === 'train' ? b && b.train && b.train.end : b && b.up && b.up.end;
      if (!end) { setTimeout(close, 0); return { title: 'Done', body: '' }; }
      const left = (end - PSV.now()) / 1000, items = ['speed1', 'speed5', 'speed60'].filter(k => st.bag[k] > 0), gems = meta.gemCost(left);
      const what = target === 'train' ? `Training ${b.train.n} guards` : b.up.to === 1 ? `Building: ${B[b.up.type || b.type].name}` : `${B[b.type].name} → level ${b.up.to}`;
      return { title: '⏩ Speed up', body: `<div class="busy">${esc(what)} · ${timer(end)}</div>
        ${left <= PSV.FREE_SECS && target !== 'train' ? '<button class="btn gold wide" data-a="free" data-v="' + target + '">Free: finish now</button>' : ''}
        <div class="dlist">${items.map(k => `<div class="dq">${itemTile(k, st.bag[k])}<div class="dt"><b>${esc(I[k].name)}</b><small>−${fmtT(I[k].sec)}</small></div><button class="btn go" data-a="usesp" data-v="${k}|${target}">Use</button></div>`).join('') || '<p class="sub">No speed-ups in your bag.</p>'}</div>
        <button class="btn wide" data-a="gems" data-v="${target}" ${st.gems >= gems ? '' : 'disabled'}>Finish now · 💎 ${gems}</button>` };
    },
    node(id) {
      const st = S(), n = meta.nodeById(+id); if (!n) { setTimeout(close, 0); return { title: '', body: '' }; }
      const K = meta.KINDS[n.kind], t = meta.travel(n), m = st.world.marches.find(x => x.node === n.id);
      if (n.kind === 'beast') return { title: `${K.icon} ${esc(n.name)} · Lv ${n.lv}`, cls: 'short', body: `<p class="sub">A beast on the snow. Beat it for food, wood, manuals and chests. Power <b>${fmtN(n.power)}</b> · ${t} s away.</p>
        ${m ? `<div class="busy">Your guards are on the way · ${timer(m.end)}</div>` : `<button class="btn go wide" data-a="marchset" data-v="${n.id}">⚔️ Attack</button>`}` };
      return { title: `${K.icon} ${K.name} · Lv ${n.lv}`, cls: 'short', body: `<p class="sub">${fmtN(n.amt)} ${K.res} here. Each guard carries 14. ${t} s away.</p>
        ${m ? `<div class="busy">${m.phase === 'gather' ? 'Gathering' : 'On the way'} · ${timer(m.end)}</div>` : `<button class="btn go wide" data-a="marchset" data-v="${n.id}">🛷 Gather</button>`}` };
    },
    march(id) {
      const st = S(), n = meta.nodeById(+id); if (!n) { setTimeout(close, 0); return { title: '', body: '' }; }
      const free = PSV.HEROES.filter(h => st.heroes[h.id] && !meta.heroBusy(h.id));
      if (cur.hero === undefined) cur.hero = free.length ? free.sort((a, b) => meta.heroPower(b.id) - meta.heroPower(a.id))[0].id : null;
      const max = st.troops, want = n.kind === 'beast' ? max : Math.min(max, Math.ceil(n.amt / 14));
      const tr = Math.max(0, Math.min(max, cur.n == null ? want : cur.n)), P = meta.armyPower(tr, cur.hero);
      const odds = n.kind === 'beast' ? 1 / (1 + Math.exp(-(P - n.power) / (0.22 * n.power))) : 1;
      return { title: n.kind === 'beast' ? `⚔️ Attack · ${esc(n.name)} Lv ${n.lv}` : `🛷 Gather · ${meta.KINDS[n.kind].name}`, body: `<h4>Hero</h4><div class="hpick"><button class="hp ${cur.hero ? '' : 'on'}" data-a="hpick" data-v="">—<small>None</small></button>${free.map(h => `<button class="hp ${cur.hero === h.id ? 'on' : ''} ${h.rarity}" data-a="hpick" data-v="${h.id}">${por(h, { frame: false })}<small>${esc(h.name.split(' ')[0])}</small></button>`).join('')}</div>
        <h4>Guards <small>${max} at home</small></h4><div class="slider"><button data-a="tn" data-v="${Math.max(0, tr - 5)}">−5</button><input type="range" min="0" max="${max}" value="${tr}" id="marchN"><button data-a="tn" data-v="${Math.min(max, tr + 5)}">+5</button><b id="marchNv">${tr}</b></div>
        <div class="stats"><div class="stat"><small>Your power</small><b>${fmtN(P)}</b></div>${n.kind === 'beast' ? `<div class="stat"><small>Beast</small><b>${fmtN(n.power)}</b></div><div class="stat"><small>Odds</small><b class="${odds > 0.7 ? 'warm' : odds < 0.4 ? 'cold' : ''}">${odds > 0.85 ? 'Easy' : odds > 0.6 ? 'Good' : odds > 0.35 ? 'Risky' : 'Bad'}</b></div>` : `<div class="stat"><small>Carry</small><b>${fmtN(Math.min(n.amt, tr * 14))}</b></div><div class="stat"><small>Travel</small><b>${meta.travel(n)} s</b></div>`}</div>
        <button class="btn go wide" data-a="march" data-v="${n.id}" ${tr > 0 ? '' : 'disabled'}>March</button>` };
    },
  };
  const ACTS = {
    hero: id => { cur.back = { kind: 'heroes' }; open('hero', id); cur.back = { kind: 'heroes' }; },
    recruit: () => { meta.recruit(); },
    xp: id => { if (meta.heroXp(id, 1)) { audio.cue('goal'); } },
    star: id => { if (meta.starUp(id)) { audio.cue('goal'); PSV.ui.toast('★ A new star!'); } },
    pick: k => { cur.arg = k; },
    use: k => { meta.useItem(k, 1); if (!(S().bag[k] > 0)) cur.arg = null; },
    useall: k => { meta.useItem(k, S().bag[k]); cur.arg = null; },
    go: v => { close(); GO(v); },
    claimq: () => { meta.claimQuest(); },
    goq: () => { close(); questGo(); },
    claimd: id => meta.claimDaily(id),
    dchest: () => meta.claimDailyChest(),
    claiml: () => meta.claimLogin(),
    claime: i => meta.claimEvent(+i),
    n: v => { cur.n = +v; },
    train: () => { const v = +$('trainN').value; if (meta.train(v)) { audio.cue('build'); cur.n = null; } },
    speed: v => { const back = { kind: cur.kind, arg: cur.arg }; open('speed', v); cur.back = back; },
    usesp: v => { const [k, t] = v.split('|'); meta.speedWith(t === 'train' ? 'train' : +t, k); audio.cue('collect'); },
    gems: t => { meta.speedGems(t === 'train' ? 'train' : +t, secsLeft(t)); audio.cue('build'); },
    free: t => { sim.speedUp(+t, PSV.FREE_SECS + 1); audio.cue('build'); },
    marchset: id => { open('march', id); cur.back = { kind: 'node', arg: id }; },
    hpick: v => { cur.hero = v || null; },
    tn: v => { cur.n = +v; },
    march: id => { const tr = +$('marchN').value; if (meta.march(+id, cur.hero, tr)) { audio.cue('haul'); PSV.ui.vibrate(15); close(); PSV.world3d && PSV.world3d.select(null); } },
  };
  function secsLeft(t) { const b = t === 'train' ? meta.barracks().find(x => x.train) : sim.building(+t); const end = t === 'train' ? b && b.train && b.train.end : b && b.up && b.up.end; return end ? Math.max(0, (end - PSV.now()) / 1000) : 0; }
  // Sliders update their number live, and the panel on release.
  $('pBody').addEventListener('input', e => {
    if (e.target.id === 'trainN') { $('trainNv').textContent = e.target.value; cur.n = +e.target.value; const btn = $('pBody').querySelector('[data-a="train"]'); if (btn) btn.textContent = `Train ${e.target.value}`; }
    if (e.target.id === 'marchN') { $('marchNv').textContent = e.target.value; cur.n = +e.target.value; }
  });
  $('pBody').addEventListener('change', e => { if (e.target.id === 'marchN' || e.target.id === 'trainN') render(); });

  /* ---------- where Go takes you ---------- */
  function GO(v) {
    if (v === 'heroes') return open('heroes');
    if (v === 'world') return setWorld(true);
    const [k, type] = v.split(':');
    setWorld(false);
    if (k === 'build') return PSV.ui.startPlacing(type);
    if (k === 'collect') { const b = S().buildings.filter(x => x.type === type).sort((a, c) => c.store - a.store)[0]; if (!b) return PSV.ui.startPlacing(type); PSV.ui.openRing(b); return setTimeout(() => PSV.ui.point(document.querySelector('#ringBtns [data-act="collect"]') || document.querySelector('#ringBtns [data-act="upgrade"]'), 4), 80); }
    if (k === 'up') {
      const b = S().buildings.find(x => x.type === type);
      if (!b) return PSV.ui.startPlacing(type);
      PSV.ui.openRing(b);
      setTimeout(() => PSV.ui.point(document.querySelector(`#ringBtns [data-act="${type === 'barracks' ? 'train' : 'upgrade'}"]`), 4), 80);
    }
  }
  function questGo() { const q = PSV.GOALS[S().goal]; if (q) GO(q.go); }

  /* ---------- world mode ---------- */
  function setWorld(on) {
    if (!PSV.view.setMode || PSV.view.kind !== '3d') return on && PSV.ui.toast('The world map needs 3D (WebGL).');
    if ((PSV.view.mode === 'world') === on) return;
    PSV.ui.closeRing && PSV.ui.closeRing();
    PSV.view.setMode(on ? 'world' : 'camp');
    document.documentElement.classList.toggle('world', on);
    $('nbWorld').innerHTML = on ? '<span>🏕️</span>Town' : '<span>🗺️</span>World';
    if (on) PSV.ui.toast('The world map. Tap forests, coal, herds or beasts.', 3);
  }
  function worldTap(hit) {
    if (hit.town) { tap(); return setWorld(false); }
    if (hit.node) { tap(); open('node', hit.node.id); return; }
    close();
  }
  $('nbWorld').addEventListener('click', () => { tap(); setWorld(PSV.view.mode !== 'world'); });

  /* ---------- the reward popup ---------- */
  const rq = [];
  sim.on('reward', r => {
    if (r.quiet || !r.title) return fly(r.items, null);
    rq.push(r); if (rq.length === 1) showReward();
  });
  function showReward() {
    const r = rq[0]; if (!r) return;
    audio.cue('goal'); PSV.ui.vibrate([10, 30, 10]);
    $('rwTitle').textContent = r.title;
    $('rwItems').innerHTML = Object.keys(r.items).filter(k => r.items[k]).map((k, i) => `<div class="rwi" style="animation-delay:${0.15 + i * 0.09}s">${itemTile(k, r.items[k])}<small>${esc((I[k] || {}).name || k)}</small></div>`).join('');
    $('rewards').classList.remove('hidden');
  }
  $('rwOk').addEventListener('click', () => {
    const r = rq.shift(); $('rewards').classList.add('hidden');
    const from = $('rwItems').getBoundingClientRect();
    fly(r.items, { x: from.left + from.width / 2, y: from.top + from.height / 2 });
    if (rq.length) setTimeout(showReward, 350);
    if (cur) render();
  });
  function fly(items, from) {
    from = from || { x: innerWidth / 2, y: innerHeight * 0.45 };
    let i = 0;
    for (const k in items) {
      if (!items[k]) continue;
      const chip = ({ wood: 'cWood', coal: 'cCoal', food: 'cFood', gems: 'cGems' })[k] || 'nbBag', to = $(chip).getBoundingClientRect();
      for (let j = 0; j < Math.min(4, Math.max(1, Math.ceil(items[k] / 40))); j++, i++) {
        const f = document.createElement('div'); f.className = 'fly'; f.textContent = (I[k] || {}).icon || '✨';
        f.style.transform = `translate(${from.x - 10 + (Math.random() - 0.5) * 60}px,${from.y - 10 + (Math.random() - 0.5) * 40}px)`; document.body.appendChild(f);
        setTimeout(() => { f.style.transform = `translate(${to.left + to.width / 2 - 10}px,${to.top + 4}px) scale(.7)`; f.style.opacity = '.5'; }, 30 + i * 45);
        setTimeout(() => { f.remove(); const c = $(chip); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop'); }, 680 + i * 45);
      }
    }
    if (i) setTimeout(() => audio.cue('collect'), 600);
  }

  /* ---------- recruiting: the card flips in ---------- */
  sim.on('recruit', ({ hero, fresh }) => {
    const R = PSV.RARITY[hero.rarity];
    $('revealCard').className = 'rvcard ' + hero.rarity;
    $('revealCard').innerHTML = `<div class="rvglow"></div>${por(hero)}<div class="rvname"><small style="color:${R.col}">${R.name} · ${esc(hero.role)}</small><b>${esc(hero.name)}</b><em>${fresh ? 'NEW HERO!' : `+${R.shards / 2} shards`}</em></div>`;
    $('reveal').classList.remove('hidden');
    audio.cue(hero.rarity === 'rare' ? 'goal' : 'storm'); setTimeout(() => audio.cue('goal'), 400);
    PSV.ui.vibrate([15, 40, 15, 40, 30]);
  });
  $('reveal').addEventListener('click', () => { $('reveal').classList.add('hidden'); if (cur) render(); });

  /* ---------- battles and homecomings ---------- */
  sim.on('battle', r => { PSV.ui.toast(r.win ? `⚔️ Victory over the ${r.name.toLowerCase()} (Lv ${r.lv})! ${r.lost} guards lost.` : `💥 The ${r.name.toLowerCase()} drove your guards back. ${r.lost} lost.`, 4); audio.cue(r.win ? 'goal' : 'lost'); });
  sim.on('home', m => { if (m.kind !== 'beast' && m.loot) PSV.ui.toast(`🛷 Your guards are home with ${Object.keys(m.loot).map(k => `${m.loot[k]} ${(I[k] || {}).name || k}`).join(', ').toLowerCase()}.`, 3.5); });
  sim.on('trained', () => audio.cue('build'));
  sim.on('built', b => { audio.cue('build'); PSV.ui.vibrate(15); });
  sim.on('upgraded', b => { audio.cue('goal'); PSV.ui.vibrate([10, 30, 10]); PSV.ui.toast(`⬆️ ${B[b.type].name} reached level ${b.lv}!`, 3); });

  /* ---------- bottom row and side icons ---------- */
  $('nbHeroes').addEventListener('click', () => { tap(); open('heroes'); });
  $('nbBag').addEventListener('click', () => { tap(); open('bag', null, 'all'); });
  $('nbQuests').addEventListener('click', () => { tap(); open('quests', null, S().goalReady ? 'main' : 'daily'); });
  $('sbLogin').addEventListener('click', () => { tap(); open('login'); });
  $('sbDaily').addEventListener('click', () => { tap(); open('quests', null, 'daily'); });
  $('sbEvent').addEventListener('click', () => { tap(); open('event'); });
  $('chief').addEventListener('click', () => { tap(); open('chief'); });
  $('queue').addEventListener('click', e => {
    const el = e.target.closest('[data-q]'); if (!el) return; tap();
    const [k, v] = el.dataset.q.split(':');
    if (k === 'free') { sim.speedUp(+v, PSV.FREE_SECS + 1); return; }
    if (k === 'b') { const b = sim.building(+v); if (b) { setWorld(false); PSV.ui.openRing(b); } return; }
    if (k === 'idle') { setWorld(false); return $('buildBtn').click(); }
    if (k === 'train') return open('train');
    if (k === 'm') { const m = S().world.marches.find(x => x.id === +v); if (m) { setWorld(true); const p = PSV.world3d.pos(m, PSV.now()); PSV.world3d.focusOn(p.x, p.y); } }
  });

  /* ---------- per frame: HUD numbers, the queue, badges over buildings and world nodes ---------- */
  let hudT = 0, qKey = '';
  const badges = new Map(), labels = new Map();
  function frame(dt, onTitle) {
    const st = S(); if (!st) return;
    meta.update();
    for (const el of document.querySelectorAll('[data-end]')) el.textContent = fmtT((+el.dataset.end - PSV.now()) / 1000);
    if ((hudT -= dt) <= 0) {
      hudT = 0.25;
      $('hPow').textContent = fmtN(meta.power()); $('hLv').textContent = st.level; $('rGems').textContent = fmtN(st.gems);
      $('sbLogin').classList.toggle('has', !!st.login.ready);
      $('sbDaily').classList.toggle('has', PSV.DAILY.some(d => !st.daily.claimed[d.id] && (st.daily.prog[d.id] || 0) >= d.n) || (PSV.DAILY.every(d => st.daily.claimed[d.id]) && !st.daily.chest));
      const e = PSV.EVENTS2.find(x => x.id === st.ev.id); $('sbEvIcon').textContent = e.icon; $('sbEvT').textContent = fmtT((st.ev.end - PSV.now()) / 1000).replace(/:\d\d$/, 'm').replace(/^(\d+):(\d\d)m$/, '$1h');
      $('sbEvent').classList.toggle('has', PSV.EV_MS.some((ms, i) => st.ev.pts >= ms && !st.ev.got[i]));
      $('nbBag').classList.toggle('has', !!(st.bag.chest1 || st.bag.chest2 || st.bag.chest3));
      $('nbHeroes').classList.toggle('has', st.bag.ticket > 0);
      $('nbQuests').classList.toggle('has', !!st.goalReady);
      // Queue: builders, training, marches
      const rows = [], now = PSV.now();
      for (const b of st.buildings) if (b.up) { const left = (b.up.end - now) / 1000; rows.push([`b:${b.id}`, `<span>🔨</span><div><b>${esc(B[b.up.type || b.type].name)} ${b.up.to > 1 ? 'Lv ' + b.up.to : ''}</b>${timer(b.up.end)}<i class="qbar" style="--k:${Math.min(1, (now - b.up.start) / (b.up.end - b.up.start))}"></i></div>${left <= PSV.FREE_SECS ? `<em data-q="free:${b.id}">Free</em>` : ''}`, left <= PSV.FREE_SECS ? 'f' : '']); }
      for (let i = sim.busy(); i < sim.builders(); i++) rows.push(['idle', '<span>🔨</span><div><b>Builder idle</b><small>Tap to build</small></div>', '']);
      const bk = meta.barracks().find(x => x.train); if (bk) rows.push(['train', `<span>🛡️</span><div><b>${bk.train.n} guards</b>${timer(bk.train.end)}</div>`, '']);
      for (const m of st.world.marches) rows.push([`m:${m.id}`, `<span>${m.kind === 'beast' ? '⚔️' : '🛷'}</span><div><b>${m.phase === 'out' ? 'Marching' : m.phase === 'gather' ? 'Gathering' : 'Returning'}</b>${timer(m.end)}</div>`, '']);
      const key = rows.map(r => r[0] + r[2]).join('|');
      if (key !== qKey) { qKey = key; $('queue').innerHTML = rows.map(([q, h, c]) => `<button class="qrow ${q === 'idle' ? 'idle' : ''} ${c ? 'free' : ''}" data-q="${q}">${h}</button>`).join(''); }
      else for (const el of $('queue').querySelectorAll('.qbar')) { const b = sim.building(+el.closest('[data-q]').dataset.q.split(':')[1]); if (b && b.up) el.style.setProperty('--k', Math.min(1, (now - b.up.start) / (b.up.end - b.up.start))); }
    }
    // Badges over buildings (camp) or labels over world nodes
    const world = PSV.view.mode === 'world', seenB = new Set(), seenL = new Set();
    if (!onTitle && !world && PSV.view.at) for (const b of st.buildings) {
      seenB.add(b.id);
      let el = badges.get(b.id);
      if (!el) { el = document.createElement('div'); el.className = 'lvb'; $('badges').appendChild(el); badges.set(b.id, el); }
      const k = b.up ? `u${b.up.end}` : `l${b.lv}`;
      if (el._k !== k) { el._k = k; el.className = 'lvb' + (b.up ? ' up' : ''); el.innerHTML = b.up ? `<i class="ub"><i></i></i>${timer(b.up.end)}` : `${b.type === 'furnace' ? st.level : b.lv}`; }
      if (b.up) el.querySelector('.ub i').style.width = Math.min(100, (PSV.now() - b.up.start) / (b.up.end - b.up.start) * 100) + '%';
      const p = PSV.view.at(b.c + 0.5, b.r + 1.9, 0.02);
      el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-50%)`;
    }
    for (const [id, el] of badges) if (!seenB.has(id)) { el.remove(); badges.delete(id); }
    if (world && PSV.world3d) {
      const W = innerWidth, H = innerHeight;
      for (const n of st.world.nodes) {
        const p = PSV.world3d.at(n.x, n.y, n.kind === 'beast' ? 0.75 : 0.95);
        if (p.x < 20 || p.y < 200 || p.x > W - 20 || p.y > H - 140 || Math.hypot(p.x - W / 2, (p.y - H * 0.5) * 0.8) > W * 0.42) continue;
        seenL.add(n.id);
        let el = labels.get(n.id);
        if (!el) { el = document.createElement('div'); el.className = 'nlb ' + n.kind; $('badges').appendChild(el); labels.set(n.id, el); el.innerHTML = `${n.kind === 'beast' ? '' : meta.KINDS[n.kind].icon}<b>Lv ${n.lv}</b>`; }
        el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`;
      }
    }
    for (const [id, el] of labels) if (!seenL.has(id)) { el.remove(); labels.delete(id); }
  }

  PSV.hud = { open, close, render, frame, worldTap, setWorld, questGo, GO, get panel() { return cur; } };
})();
