/* PocketSurvival: the town's screen. The top HUD numbers, tapping plots and buildings (the round action buttons),
   resource bubbles, plot signs, the build list and building details, the quest card and the guiding hand, the menu,
   the title, saves and the one frame loop. Panels (heroes, bag, quests, world...) are in js/hud.js. */
(function () {
  'use strict';
  const PSV = window.PSV, sim = PSV.sim, B = PSV.BUILD, audio = PSV.audio;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SET_KEY = 'pocketsurvival.settings.v1';
  const settings = (() => { try { return JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e) { return {}; } })();
  const saveSettings = () => { try { localStorage.setItem(SET_KEY, JSON.stringify(settings)); } catch (e) { /* */ } };
  const ICON = { coal: '🪨', wood: '🪵', food: '🍖', gems: '💎' };
  const costStr = c => Object.keys(c).map(k => `${fmt(c[k])}${ICON[k]}`).join(' ');
  const fmt = n => { n = Math.floor(n); return n >= 1e5 ? (n / 1e3).toFixed(0) + 'K' : n >= 1e4 ? (n / 1e3).toFixed(1) + 'K' : String(n); };
  let onTitle = true, ring = null, sheet = null, modalOpen = false;

  function vibrate(p) { if (settings.haptics === false) return; try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* */ } }
  let toastT = 0;
  function toast(text, secs) { const el = $('toast'); el.textContent = text; el.classList.add('show'); toastT = secs || 3; }
  sim.on('say', text => { if (!onTitle) toast(text, 3.2); });

  /* ---------- HUD ---------- */
  function hud() {
    const S = sim.S; if (!S) return;
    $('hDay').textContent = `Day ${sim.day()}`;
    $('hTime').textContent = sim.hhmm() + (sim.nightness() > 0.4 ? ' · night' : '');
    $('hTemp').textContent = S.lit ? `🔥 Lv ${S.level}` : '❄️ Out!';
    $('hFelt').textContent = S.lit ? `burns ${(sim.burn()).toFixed(1)} coal/min` : 'needs coal';
    $('tempBox').className = 'temp ' + (S.lit ? '' : 'bitter');
    const pm = sim.perMin();
    for (const k of ['coal', 'wood', 'food']) {
      const K = k[0].toUpperCase() + k.slice(1);
      $('r' + K).textContent = fmt(S[k]);
      const el = $('d' + K); el.textContent = (pm[k] >= 0 ? '+' : '−') + Math.abs(pm[k]).toFixed(pm[k] && Math.abs(pm[k]) < 10 ? 1 : 0) + '/min'; el.className = pm[k] < 0 ? 'neg' : pm[k] > 0 ? 'pos' : '';
    }
    $('cCoal').classList.toggle('low', S.coal < 20); $('cFood').classList.toggle('low', S.food < 20);
    $('rPeople').textContent = S.survivors; $('dPeople').textContent = `${sim.beds()} beds`;
    // Quest card
    const g = PSV.GOALS[S.goal], q = $('quest');
    q.classList.toggle('hidden', !g || onTitle || !!sheet || !!(PSV.hud && PSV.hud.panel));
    if (g && $('qText').textContent !== g.text) { $('qText').textContent = g.text; q.classList.remove('new'); void q.offsetWidth; q.classList.add('new'); }
    q.classList.toggle('ready', !!S.goalReady);
    $('qGo').textContent = S.goalReady ? 'Claim' : 'Go';
    q.querySelector('small').textContent = S.goalReady ? 'Quest complete!' : `Quest ${S.goal + 1}`;
  }

  /* ---------- tapping the town ---------- */
  function tap(pid, px, py) {
    if (onTitle || modalOpen || !sim.S) return;
    if (PSV.hud.panel) PSV.hud.close();
    if (sheet) closeSheet();
    if (pid == null) {
      if (ring) return closeRing();
      if (PSV.chief && PSV.chief.walkTo(px, py)) audio.cue('tick');
      return;
    }
    if (ring && ring.pid === pid) return closeRing();
    openPlot(pid);
  }
  // Open the ring on a plot: its building, or the plot itself (build here / locked).
  function openPlot(pid) {
    const S = sim.S, p = pid === -1 ? null : sim.plotOf(pid), b = pid === -1 ? S.buildings[0] : sim.builtOn(pid);
    if (!b && S.level < p.unlock) { audio.cue('no'); toast(`🔒 This plot is for a ${B[p.type].name.toLowerCase()}. It opens at furnace level ${p.unlock}.`, 3); PSV.view.focus(p.c, p.r); return; }
    ring = { pid, sure: false, key: '' };
    const c = b ? b.c : p.c, r = b ? b.r : p.r;
    PSV.view.select({ c, r, furnace: pid === -1 }); PSV.view.focus(c, r);
    if (PSV.chief) PSV.chief.walkTo(c + 0.5, r + 0.5, true);
    $('ring').classList.remove('hidden'); renderRing(true); audio.cue('tap'); vibrate(6);
  }
  const openRing = b => openPlot(b.type === 'furnace' ? -1 : b.plot);
  function closeRing() { ring = null; $('ring').classList.add('hidden'); $('ringBtns').innerHTML = ''; PSV.view && PSV.view.select(null); }
  const ringB = () => ring && (ring.pid === -1 ? sim.S.buildings[0] : sim.builtOn(ring.pid));
  function ringActs() {
    const S = sim.S, b = ringB();
    if (!b) { const p = sim.plotOf(ring.pid), d = B[p.type], why = sim.canBuildOn(p.id); return [{ act: 'about', icon: '📋', label: 'About' }, { act: 'build', icon: d.icon, label: `Build ${d.name}`, cost: d.cost, hot: !why, off: !!why }]; }
    const acts = [{ act: 'info', icon: '📋', label: 'Details' }];
    if (b.up) { acts.push(sim.left(b) <= PSV.FREE_SECS ? { act: 'free', icon: '⚡', label: 'Free: finish', hot: true } : { act: 'speed', icon: '⏩', label: 'Speed up', hot: true }); return acts; }
    const lv = sim.lvOf(b);
    if (lv < PSV.MAX_LV) { const why = sim.canUpgrade(b.id); acts.push({ act: 'upgrade', icon: '⬆️', label: `Lv ${lv}→${lv + 1}`, cost: sim.upCostOf(b), hot: !why, off: !!why }); }
    if (B[b.type].makes && b.store >= 1) acts.push({ act: 'collect', icon: ICON[B[b.type].makes], label: `Collect +${Math.floor(b.store)}`, hot: true });
    if (b.type === 'barracks') acts.push({ act: 'train', icon: '🛡️', label: b.train ? 'Training…' : 'Train', hot: !b.train });
    return acts;
  }
  function renderRing(force) {
    if (!ring) return;
    const b = ringB(), p = ring.pid === -1 ? null : sim.plotOf(ring.pid), acts = ringActs();
    const d = B[b ? b.type : p.type];
    const name = `${d.icon} ${esc(d.name)}<small>${b ? (b.lv === 0 ? 'Building…' : 'Lv ' + sim.lvOf(b)) : 'Empty plot'}</small>`;
    const n = acts.length, span = Math.min(150, 46 * (n - 1)), R = 92;
    const html = acts.map((a, i) => {
      const ang = (90 + (n > 1 ? -span / 2 + span * i / (n - 1) : 0)) * Math.PI / 180;
      const cost = a.cost ? `<em class="${sim.canAfford(a.cost) ? '' : 'short'}">${costStr(a.cost)}</em>` : '';
      return `<button class="rb ${a.hot ? 'hot' : ''} ${a.off ? 'off' : ''}" data-act="${a.act}" style="left:${(Math.cos(ang) * R).toFixed(1)}px;top:${(Math.sin(ang) * R * 0.9).toFixed(1)}px;animation-delay:${i * 30}ms">${a.icon}<small>${esc(a.label)}${cost}</small></button>`;
    }).join('');
    const key = html.replace(/animation-delay:\d+ms/g, '');
    if (force || key !== ring.key) { ring.key = key; $('ringBtns').innerHTML = force ? html : html.replace(/animation-delay:\d+ms/g, 'animation:none'); }
    $('ringName').innerHTML = name;
  }
  $('ringBtns').addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el || !ring) return;
    const act = el.dataset.act, b = ringB(); audio.cue('tap'); vibrate(6);
    if (act === 'about') { const p = sim.plotOf(ring.pid); return toast(`${B[p.type].icon} ${B[p.type].name}: ${B[p.type].desc}`, 4); }
    if (act === 'build') {
      const p = sim.plotOf(ring.pid), why = sim.canBuildOn(p.id);
      if (why) { audio.cue('no'); return why.startsWith('Not enough') ? needMore(B[p.type].cost) : toast(why + '.'); }
      if (sim.build(p.id)) { audio.cue('build'); vibrate(15); }
    }
    if (act === 'info') return openSheet('building', b.id);
    if (act === 'upgrade') {
      const why = sim.canUpgrade(b.id);
      if (why) { audio.cue('no'); return why.startsWith('Not enough') ? needMore(sim.upCostOf(b)) : toast(why + '.'); }
      if (sim.upgrade(b.id)) { audio.cue('build'); vibrate(15); }
    }
    if (act === 'speed') { const id = b.id; closeRing(); return PSV.hud.open('speed', String(id)); }
    if (act === 'free') sim.speedUp(b.id, PSV.FREE_SECS + 1);
    if (act === 'collect') collectFrom(b.id);
    if (act === 'train') { closeRing(); return PSV.hud.open('train'); }
    renderRing();
  });
  function needMore(cost) {
    const short = Object.keys(cost).filter(k => sim.S[k] < cost[k]).map(k => `${Math.ceil(cost[k] - sim.S[k])} more ${k}`).join(' and ');
    toast(`Need ${short}. Collect from your buildings, gather on the world map, or open chests.`, 4);
  }

  /* ---------- bubbles over buildings, signs over empty plots ---------- */
  const bubs = new Map(), signs = new Map();
  function collectFrom(id) {
    const b = sim.building(id); if (!b) return;
    const kind = B[b.type].makes, from = PSV.view.at(b.c + 0.5, b.r + 0.5, 2.2), n = sim.collect(id); if (!n) return;
    audio.cue('collect'); vibrate(8);
    const chip = $('c' + kind[0].toUpperCase() + kind.slice(1)), to = chip.getBoundingClientRect();
    const plus = document.createElement('div'); plus.className = 'plus'; plus.textContent = `+${n}`; plus.style.transform = `translate(${from.x - 14}px,${from.y - 40}px)`; document.body.appendChild(plus);
    for (let i = 0; i < Math.min(7, 2 + Math.floor(n / 10)); i++) {
      const f = document.createElement('div'); f.className = 'fly'; f.textContent = ICON[kind];
      f.style.transform = `translate(${from.x - 10 + (Math.random() - 0.5) * 50}px,${from.y - 20 + (Math.random() - 0.5) * 30}px)`; document.body.appendChild(f);
      setTimeout(() => { f.style.transform = `translate(${to.left + 8}px,${to.top + 6}px) scale(.7)`; f.style.opacity = '.4'; }, 30 + i * 50);
      setTimeout(() => { f.remove(); chip.classList.remove('pop'); void chip.offsetWidth; chip.classList.add('pop'); }, 650 + i * 50);
    }
    setTimeout(() => plus.remove(), 950); hud();
  }
  $('bubbles').addEventListener('click', e => {
    const el = e.target.closest('.bub'); if (!el) return;
    if (el.dataset.id) collectFrom(+el.dataset.id); else { closeRing(); openPlot(+el.dataset.plot); }
  });
  function drawFloat() {
    const S = sim.S, view = PSV.view, world = view.mode === 'world', show = !onTitle && !modalOpen && !world, seen = new Set(), seenS = new Set();
    if (show) for (const b of S.buildings) {
      if (!B[b.type].makes || !(b.store >= 1) || (ring && ringB() === b)) continue;
      seen.add(b.id);
      let el = bubs.get(b.id);
      if (!el) { el = document.createElement('button'); el.className = 'bub'; el.dataset.id = b.id; $('bubbles').appendChild(el); bubs.set(b.id, el); }
      const n = Math.floor(b.store), full = b.store >= sim.storeCap(b) - 0.5, k = n + (full ? 'f' : '');
      if (el._k !== k) { el._k = k; el.innerHTML = `<span class="bi"><i>${ICON[B[b.type].makes]}</i>${fmt(n)}</span>`; el.classList.toggle('full', full); }
      const p = view.at(b.c + 0.5, b.r + 0.5, 2.3); el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`;
    }
    for (const [id, el] of bubs) if (!seen.has(id)) { el.remove(); bubs.delete(id); }
    // Signs over plots you can build on now (and the next one to open, greyed).
    if (show) for (const p of PSV.PLOTS) {
      if (sim.builtOn(p.id) || (ring && ring.pid === p.id) || S.level < p.unlock) continue;
      seenS.add(p.id);
      let el = signs.get(p.id);
      if (!el) { el = document.createElement('button'); el.className = 'bub sign'; el.dataset.plot = p.id; $('bubbles').appendChild(el); signs.set(p.id, el); }
      const ok = sim.canAfford(B[p.type].cost), k = ok ? 'y' : 'n';
      if (el._k !== k) { el._k = k; el.innerHTML = `<span class="bi"><i>${B[p.type].icon}</i>${ok ? 'Build' : '+'}</span>`; el.classList.toggle('can', ok); }
      const q = view.at(p.c + 0.5, p.r + 0.5, 0.9); el.style.transform = `translate(${q.x.toFixed(1)}px,${q.y.toFixed(1)}px) translate(-50%,-100%)`;
    }
    for (const [id, el] of signs) if (!seenS.has(id)) { el.remove(); signs.delete(id); }
    if (ring) {
      const b = ringB(), p = ring.pid === -1 ? { c: sim.FC, r: sim.FR } : sim.plotOf(ring.pid);
      if (modalOpen || onTitle || world || (ring.pid !== -1 && !b && S.level < p.unlock)) closeRing();
      else { const o = view.at(p.c + 0.5, p.r + 0.5, 0.3), top = view.at(p.c + 0.5, p.r + 0.5, b ? 2.6 : 0.8); $('ring').style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px)`; $('ringName').style.top = (top.y - o.y - 6).toFixed(1) + 'px'; }
    }
  }

  /* ---------- sheets: the build list, building details ---------- */
  function openSheet(kind, id) { sheet = { kind, id }; closeRing(); $('sheet').classList.remove('hidden'); renderSheet(); }
  function closeSheet() { sheet = null; $('sheet').classList.add('hidden'); }
  function renderSheet() {
    if (!sheet) return;
    const S = sim.S, body = $('sheetBody');
    if (sheet.kind === 'build') {
      const types = Object.keys(B).filter(t => t !== 'furnace');
      body.innerHTML = `<h2>🔨 Build <button class="x" data-act="close">✕</button></h2><p class="sub">Every building has its plot in town. Tap one to go there.</p>
        <div class="blist">${types.map(t => { const d = B[t], plots = PSV.PLOTS.filter(p => p.type === t), open = plots.filter(p => !sim.builtOn(p.id) && S.level >= p.unlock), next = plots.filter(p => S.level < p.unlock).sort((a, b) => a.unlock - b.unlock)[0], built = plots.length - plots.filter(p => !sim.builtOn(p.id)).length;
          return `<button class="bcard ${open.length ? '' : 'dim'}" data-build="${t}"><span class="t"><span>${d.icon}</span>${esc(d.name)}</span><p>${esc(d.desc)}</p>
          <span class="cost">${open.length ? costStr(d.cost) : next ? `🔒 Furnace ${next.unlock}` : 'All built'}<small>${built}/${plots.length}</small></span></button>`; }).join('')}</div>`;
      return;
    }
    const b = sim.building(sheet.id); if (!b) return closeSheet();
    const d = B[b.type], lv = sim.lvOf(b), next = lv < PSV.MAX_LV ? lv + 1 : null;
    let stats = '';
    if (d.makes) stats = `<div class="stat"><small>Makes</small><b>${sim.rateOf(b).toFixed(1)} ${d.makes}/min</b></div><div class="stat"><small>Holds</small><b>${sim.storeCap(b)}</b></div><div class="stat"><small>Next level</small><b>${next ? (d.rate * PSV.rateMul(next)).toFixed(1) + '/min' : 'max'}</b></div>`;
    else if (b.type === 'shelter') stats = `<div class="stat"><small>Beds</small><b>${PSV.bedsAt(lv)}</b></div><div class="stat"><small>Town beds</small><b>${sim.beds()}</b></div><div class="stat"><small>Next level</small><b>${next ? PSV.bedsAt(next) + ' beds' : 'max'}</b></div>`;
    else if (b.type === 'furnace') stats = `<div class="stat"><small>Coal</small><b>${sim.burn().toFixed(1)}/min</b></div><div class="stat"><small>Builders</small><b>${sim.builders()}</b></div><div class="stat"><small>Caps buildings at</small><b>Lv ${lv}</b></div>`;
    else stats = `<div class="stat"><small>Level</small><b>${lv}</b></div>`;
    body.innerHTML = `<h2><span>${d.icon}</span>${esc(d.name)} · Lv ${lv} <button class="x" data-act="close">✕</button></h2><p class="sub">${esc(d.desc)}</p><div class="stats">${stats}</div>
      ${next && !b.up ? `<div class="row2"><button class="btn go" data-act="upgrade" ${sim.canUpgrade(b.id) ? 'disabled' : ''}>Upgrade to Lv ${next} · ${costStr(sim.upCostOf(b))} · ${fmtT(PSV.upTime(b.type, next))}</button></div><p class="sub">${esc(sim.canUpgrade(b.id))}</p>` : ''}`;
  }
  const fmtT = s => s >= 3600 ? `${Math.floor(s / 3600)}h ${Math.round(s % 3600 / 60)}m` : s >= 60 ? `${Math.floor(s / 60)}m ${s % 60}s` : `${s}s`;
  $('sheet').addEventListener('click', e => {
    const el = e.target.closest('[data-act],[data-build]'); if (!el) return;
    audio.cue('tap');
    if (el.dataset.build) { closeSheet(); return startPlacing(el.dataset.build); }
    if (el.dataset.act === 'close') return closeSheet();
    if (el.dataset.act === 'upgrade') { if (sim.upgrade(sheet.id)) { audio.cue('build'); vibrate(15); } renderSheet(); }
  });
  // "Build a sawmill": go to its next open plot; if none is open, its built one, or say when one opens.
  function startPlacing(type) {
    const S = sim.S, plots = PSV.PLOTS.filter(p => p.type === type), open = plots.find(p => !sim.builtOn(p.id) && S.level >= p.unlock);
    if (open) { openPlot(open.id); setTimeout(() => point(document.querySelector('#ringBtns [data-act="build"]'), 4), 120); return; }
    const built = S.buildings.filter(b => b.type === type).sort((a, b) => a.lv - b.lv)[0];
    if (built) { openRing(built); setTimeout(() => point(document.querySelector('#ringBtns [data-act="upgrade"]'), 4), 120); return; }
    const next = plots.sort((a, b) => a.unlock - b.unlock)[0];
    toast(`The next ${B[type].name.toLowerCase()} plot opens at furnace level ${next.unlock}.`, 3);
    openPlot(-1); setTimeout(() => point(document.querySelector('#ringBtns [data-act="upgrade"]'), 4), 120);
  }

  /* ---------- the quest card and the guiding hand ---------- */
  let hand = null;
  function point(el, secs) { hand = el ? { el, t: secs || 3 } : null; }
  function drawHand(dt) {
    const h = $('hand');
    if (!hand || (hand.t -= dt) <= 0 || !hand.el.isConnected || modalOpen) { hand = null; return h.classList.add('hidden'); }
    const r = hand.el.getBoundingClientRect(); if (!r.width) return h.classList.add('hidden');
    h.classList.remove('hidden'); h.style.transform = `translate(${(r.left + r.width / 2 - 12).toFixed(1)}px,${(r.top + r.height * 0.55).toFixed(1)}px)`;
  }
  $('qGo').addEventListener('click', () => {
    const S = sim.S, g = PSV.GOALS[S.goal]; if (!g) return;
    audio.cue('tap');
    if (S.goalReady) return PSV.meta.claimQuest();
    PSV.hud.GO(g.go);
  });

  /* ---------- buttons ---------- */
  $('buildBtn').addEventListener('click', () => { audio.cue('tap'); PSV.hud.setWorld(false); sheet && sheet.kind === 'build' ? closeSheet() : openSheet('build'); });
  $('cPeople').addEventListener('click', () => toast(`${sim.S.survivors} survivors, ${sim.beds()} beds. New survivors arrive while there are free beds and food. Build and upgrade shelters.`, 4));
  $('cCoal').addEventListener('click', () => toast('Coal keeps the Great Furnace burning. If it runs out, everyone works at half speed.'));
  $('cWood').addEventListener('click', () => toast('Wood builds and upgrades everything. Sawmills cut it.'));
  $('cFood').addEventListener('click', () => toast('Survivors eat all day. Hunting lodges bring food; a cookhouse makes them better.'));
  $('tempBox').addEventListener('click', () => openRing(sim.S.buildings[0]));
  $('menuBtn').addEventListener('click', () => { audio.cue('tap'); menu(); });

  /* ---------- modal: menu, help ---------- */
  function modal(html, onClick) { modalOpen = true; $('modalCard').innerHTML = html; $('modal').classList.remove('hidden'); $('modalCard').onclick = e => { const el = e.target.closest('[data-act]'); if (el) onClick(el); }; }
  function closeModal() { modalOpen = false; $('modal').classList.add('hidden'); $('modalCard').onclick = null; }
  function menu() {
    modal(`<span class="k">Day ${sim.day()} · Furnace level ${sim.S.level}</span><h3>Paused</h3>
      <div class="opts"><button class="btn go" data-act="resume">Resume</button><button class="btn" data-act="help">How to play</button>
        <button class="btn" data-act="sound">${audio.on ? '🔊 Sound on' : '🔇 Sound off'}</button>
        <button class="btn" data-act="haptics">${settings.haptics === false ? 'Vibration off' : 'Vibration on'} (Android)</button>
        <button class="btn warn" data-act="restart">Start a new town</button><button class="btn" data-act="title">Title screen</button></div>
      <p class="ver" style="margin-top:12px">PocketSurvival v${PSV.VERSION} · saved on this phone</p>`,
    el => {
      const a = el.dataset.act;
      if (a === 'resume') return closeModal();
      if (a === 'help') return help();
      if (a === 'sound') { audio.setOn(!audio.on); return menu(); }
      if (a === 'haptics') { settings.haptics = settings.haptics === false; saveSettings(); return menu(); }
      if (a === 'restart') { if (el.dataset.sure) { closeModal(); sim.clearSave(); return newTown(); } el.dataset.sure = 1; el.textContent = 'Tap again: this town will be gone'; return; }
      if (a === 'title') { sim.save(); closeModal(); return showTitle(); }
    });
  }
  function help() {
    modal(`<span class="k">How to play</span><h3>Your town in the snow</h3>
      <p><b>Plots:</b> every building has its place in town. Tap a <b>Build</b> sign to build there; tap a building for its buttons: upgrade, collect, speed up.</p>
      <p><b>Resources</b> pile up over buildings, even while you are away. Tap the bubbles to collect. The <b>Great Furnace</b> burns coal; if it runs out, everything slows down.</p>
      <p><b>The furnace's level</b> caps every building and opens new plots. Upgrades take time; the last three minutes are free.</p>
      <p><b>Heroes, the world map, chests and daily gifts</b> are on the bottom row and the right side. Tap the snow to walk as the Chief and pick up supplies.</p>
      <div class="opts"><button class="btn go" data-act="ok">Got it</button></div>`, () => { closeModal(); if (!onTitle) menu(); });
  }

  /* ---------- title ---------- */
  function showTitle() {
    onTitle = true; document.documentElement.classList.add('ontitle'); $('title').classList.remove('hidden');
    closeSheet(); closeRing(); PSV.hud.close();
    const saved = sim.peek(), btns = [];
    if (saved) btns.push(`<button class="btn go" data-t="continue">Continue<small>Day ${1 + Math.floor((PSV.now() - saved.born) / 480000)} · Furnace level ${saved.level} · ${saved.survivors} survivors</small></button>`);
    btns.push(`<button class="btn ${btns.length ? '' : 'go'}" data-t="new">New town<small>Build it up from a furnace in the snow</small></button>`);
    btns.push(`<button class="btn" data-t="help">How to play</button>`);
    $('titleBtns').innerHTML = btns.join('');
    $('soundBtn').textContent = audio.on ? '🔊 Sound on' : '🔇 Sound off';
    $('ver').textContent = `v${PSV.VERSION}`;
  }
  $('titleBtns').addEventListener('click', e => {
    const el = e.target.closest('[data-t]'); if (!el) return;
    audio.start(); audio.cue('tap');
    if (el.dataset.t === 'continue') {
      const s = sim.peek(); PSV.view.reset(); sim.load(s); play();
      const a = sim.S.away; if (sim.S.awayMins > 1 && a && (a.wood || a.coal || a.food)) setTimeout(() => toast(`While you were away: ${Object.keys(a).filter(k => a[k]).map(k => `${ICON[k]} ${fmt(a[k])}`).join('  ')} waiting to collect.`, 5), 600);
    }
    if (el.dataset.t === 'new') { if (sim.peek() && !el.dataset.sure) { el.dataset.sure = 1; el.innerHTML = 'Start over?<small>Tap again: the saved town will be replaced</small>'; return; } newTown(); }
    if (el.dataset.t === 'help') help();
  });
  $('soundBtn').addEventListener('click', () => { audio.start(); audio.setOn(!audio.on); showTitle(); });
  function newTown() {
    PSV.view.reset(); sim.newGame(); sim.save(); play();
    toast('Welcome, Chief. Keep the Great Furnace burning and build your town.', 4);
    setTimeout(() => { if (!onTitle && sim.S.goal === 0) point($('qGo'), 5); }, 2200);
  }
  function play() { onTitle = false; document.documentElement.classList.remove('ontitle'); $('title').classList.add('hidden'); hud(); }

  /* ---------- loop ---------- */
  let last = 0, hudT = 0, ringT = 0, sheetT = 0, saveT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!document.hidden && PSV.view && sim.S) {
      if (!onTitle) sim.update();
      PSV.view.draw(dt);
      drawFloat(); drawHand(dt);
      PSV.hud.frame(dt, onTitle);
      PSV.chief && PSV.chief.frame(dt, now / 1000, onTitle || modalOpen);
      if (ring && (ringT -= dt) <= 0) { ringT = 0.3; renderRing(); }
      audio.update(dt);
      if ((hudT -= dt) <= 0) { hudT = 0.2; hud(); }
      if (sheet && sheet.kind === 'building' && (sheetT -= dt) <= 0) { sheetT = 0.5; renderSheet(); }
      if (!onTitle && (saveT -= dt) <= 0) { saveT = 10; sim.save(); }
      if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('show');
    }
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && !onTitle) sim.save(); });
  window.addEventListener('pagehide', () => { if (!onTitle) sim.save(); });
  sim.on('collect', () => {});
  sim.on('arrive', () => { if (!onTitle && Math.random() < 0.3) toast('🧣 A new survivor found the town.', 2); });
  sim.on('goal', () => { audio.cue('goal'); setTimeout(() => { toast('Quest complete! Claim your reward.', 2.5); if (!onTitle) point($('qGo'), 3); }, 700); });

  PSV.ui = {
    tap, toast, vibrate, openRing, closeRing, point, startPlacing, hud,
    start() {
      const saved = sim.peek();
      if (saved) sim.load(saved); else sim.newGame();
      showTitle(); requestAnimationFrame(frame);
      if (/[?&]play\b/.test(location.search)) $('titleBtns').querySelector('[data-t]').click();
    },
  };
})();
