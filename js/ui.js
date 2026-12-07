/* PocketSurvival: everything on screen that is not the camp itself. HUD, the build and info sheets, event cards,
   the menu and the title; saves; the one frame loop. The renderer (camp3d.js or camp2d.js) sets PSV.view
   and calls PSV.ui.tileTap(c, r). */
(function () {
  'use strict';
  const PSV = window.PSV, sim = PSV.sim, B = PSV.BUILD, audio = PSV.audio;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SET_KEY = 'pocketsurvival.settings.v1';
  const settings = (() => { try { return JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e) { return {}; } })();
  const saveSettings = () => { try { const s = JSON.parse(localStorage.getItem(SET_KEY)) || {}; Object.assign(s, settings); localStorage.setItem(SET_KEY, JSON.stringify(s)); } catch (e) { /* */ } };

  let onTitle = true, placing = null, ghost = null, ring = null, sheet = null, modalOpen = false;
  const ICON = { coal: '🪨', wood: '🪵', food: '🍖' };
  const blocked = () => onTitle || modalOpen || !!placing || (sheet && sheet.kind === 'build');

  function vibrate(p) { if (settings.haptics === false) return; try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* iPhones refuse it */ } }

  /* ---------- toast ---------- */
  let toastT = 0;
  function toast(text, secs) { const el = $('toast'); el.textContent = text; el.classList.add('show'); toastT = secs || 3; }
  sim.on('say', text => { if (!onTitle) toast(text, 3.2); });

  /* ---------- formatting ---------- */
  const hhmm = f => { const m = Math.floor(f * 24 * 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const deg = n => (n > 0 ? '+' : n < 0 ? '−' : '') + Math.abs(Math.round(n)) + '°';
  const signed = n => (n >= 0 ? '+' : '−') + Math.abs(Math.round(n));
  const costHtml = cost => Object.keys(cost || {}).map(k => `<span class="${sim.S[k] < cost[k] ? 'short' : ''}">${k === 'wood' ? '🪵' : '🪨'} ${cost[k]}</span>`).join('') || '<span>free</span>';
  const WORK_SHARE = sim.WORK_SHARE;

  function perDay() {
    const S = sim.S, out = { coal: -sim.coalUse() * sim.DAY, wood: 0, food: -S.people.length };
    const cook = S.buildings.some(b => b.type === 'cookhouse' && b.workers.length);
    for (const b of S.buildings) {
      const d = B[b.type]; if (!d.makes) continue;
      let r = d.rate * b.workers.length * sim.DAY * WORK_SHARE;
      if (b.type === 'hunters' && cook) r *= 1.5;
      out[d.makes] += r;
    }
    return out;
  }

  /* ---------- HUD ---------- */
  function hud() {
    const S = sim.S; if (!S) return;
    $('hDay').textContent = `Day ${sim.day()}`;
    $('hTime').textContent = hhmm(sim.dayFrac()) + (sim.isWork() ? ' · work' : sim.nightness() > 0.35 ? ' · night' : '');
    const temp = sim.tempNow(), ring = sim.feltAt(sim.FC + 0.5, sim.FR + 0.5);
    $('hTemp').textContent = deg(temp);
    $('hFelt').textContent = `in the ring ${deg(ring)}`;
    $('tempBox').className = 'temp ' + (ring < -15 ? 'bitter' : ring < -5 ? 'cold' : '');
    $('hHopeN').textContent = Math.round(S.hope);
    $('hHope').style.width = S.hope + '%';
    $('hHope').parentElement.parentElement.classList.toggle('low', S.hope < 25);
    const pd = perDay();
    $('rCoal').textContent = Math.floor(S.coal); $('rWood').textContent = Math.floor(S.wood); $('rFood').textContent = Math.floor(S.food);
    for (const k of ['coal', 'wood', 'food']) {
      const el = $('d' + k[0].toUpperCase() + k.slice(1)); el.textContent = signed(pd[k]) + '/day'; el.className = pd[k] < -0.5 ? 'neg' : pd[k] > 0.5 ? 'pos' : '';
    }
    $('cCoal').classList.toggle('low', S.coal < 12); $('cFood').classList.toggle('low', S.food < S.people.length);
    const sick = S.people.filter(p => sim.status(p).work === 0).length, away = S.people.filter(p => p.away > 0).length;
    $('rPeople').textContent = S.people.length;
    $('dPeople').textContent = sick ? `${sick} sick` : away ? `${away} out` : `${sim.beds()} beds`;
    $('dPeople').className = sick ? 'neg' : sim.beds() < S.people.length ? 'neg' : '';

    // Forecast
    const st = sim.stormNow(), ns = sim.nextStorm(), fc = $('forecast');
    if (st) { fc.className = 'pill now'; fc.textContent = `${st.whiteout ? '🌨️ The Whiteout' : '🌨️ Storm'} ${deg(st.temp)} · ends in ${Math.ceil((st.to - S.t) / sim.DAY * 24)}h`; }
    else if (ns && ns.from - S.t < sim.DAY * 2.5) {
      const h = Math.ceil((ns.from - S.t) / sim.DAY * 24);
      fc.className = 'pill'; fc.textContent = `⚠️ ${ns.whiteout ? 'The Whiteout' : 'Storm'} in ${h}h · ${deg(ns.temp)} · stock coal`;
    } else fc.className = 'pill hidden';

    // Quest card
    const g = PSV.GOALS[S.goal], q = $('quest');
    q.classList.toggle('hidden', !g || onTitle || !!placing || !!sheet || !!(PSV.hud && PSV.hud.panel));
    if (g && $('qText').textContent !== g.text) { $('qText').textContent = g.text; q.classList.remove('new'); void q.offsetWidth; q.classList.add('new'); }
    q.classList.toggle('ready', !!S.goalReady);
    $('qGo').textContent = S.goalReady ? 'Claim' : 'Go';
    q.querySelector('small').textContent = S.goalReady ? 'Quest complete!' : `Quest ${S.goal + 1}`;

    // Burn and buttons
    document.querySelectorAll('[data-burn]').forEach(x => x.classList.toggle('on', +x.dataset.burn === S.burn));
    $('speedT').textContent = S.speed + '×';
  }

  /* ---------- sheets ---------- */
  function openSheet(kind, data) {
    sheet = { kind, data };
    closeRing(true);
    $('sheet').classList.remove('hidden');
    renderSheet();
    if (kind === 'building') PSV.view.select({ c: data.c, r: data.r }); else PSV.view.select(null);
  }
  function closeSheet() { sheet = null; $('sheet').classList.add('hidden'); PSV.view && !ring && PSV.view.select(null); }
  function renderSheet() {
    if (!sheet) return;
    const S = sim.S, body = $('sheetBody');
    if (sheet.kind === 'build') {
      body.innerHTML = `<h2>Build <button class="x" data-act="close">✕</button></h2><p class="sub">Pick one: it appears in the camp. Drag it where you want it, then tap ✓. Green is warm, blue is cold; mines go on dark coal seams.</p>
        <div class="blist">${PSV.BUILD_ORDER.map(t => { const d = B[t], ok = sim.canAfford(d.cost); return `<button class="bcard" data-build="${t}" ${ok ? '' : 'disabled'}>
        <span class="t"><span>${d.icon}</span>${esc(d.name)}</span><p>${esc(d.desc)}</p><span class="cost">${costHtml(d.cost)}</span></button>`; }).join('')}</div>`;
      return;
    }
    if (sheet.kind === 'people') {
      const rows = S.people.slice().sort((a, b) => b.cold - a.cold).map(personRow).join('');
      body.innerHTML = `<h2>🧣 Your people <button class="x" data-act="close">✕</button></h2>
        <p class="sub">${S.people.length} in camp · ${sim.beds()} beds · lost ${S.lost}${S.left ? ` · ${S.left} walked out` : ''}. Orange is well; pale blue is chilled; blue is sick; deep blue is frostbitten.</p>
        <div class="people">${rows}</div>`;
      return;
    }
    const b = sim.building(sheet.data.id);
    if (!b) return closeSheet();
    const d = B[b.type], felt = sim.feltAt(b.c + 0.5, b.r + 0.5), heat = sim.heatAt(b.c + 0.5, b.r + 0.5);
    let html = `<h2><span>${d.icon}</span>${esc(d.name)} · Lv ${b.type === 'furnace' ? S.level : b.lv} <button class="x" data-act="close">✕</button></h2><p class="sub">${esc(d.desc)}</p>`;
    html += `<div class="stats"><div class="stat"><small>Here it feels</small><b class="${felt < -5 ? 'cold' : 'warm'}">${deg(felt)}</b></div>
      <div class="stat"><small>Heat reaching it</small><b>${heat ? '+' + heat + '°' : 'none'}</b></div>`;
    if (b.type === 'furnace') html += `<div class="stat"><small>Coal a day</small><b>${Math.round(sim.coalUse() * sim.DAY)}</b></div></div>
      <p class="sub">Low, Steady and Over set the burn. Over warms more and widens the ring, but strains the furnace and eats coal. Heat adds degrees to the cold outside: below −5° people slowly get colder, even in the ring.</p>`;
    else if (d.beds) {
      const who = S.people.filter(p => (b.type === 'infirmary' ? p.doing === 'heal' && Math.hypot(p.tx - b.c - 0.5, p.ty - b.r - 0.85) < 0.6 : p.home === b.id));
      html += `<div class="stat"><small>${b.type === 'infirmary' ? 'Patients' : 'Beds'}</small><b>${who.length}/${d.beds}</b></div></div>`;
      if (d.insul) html += `<p class="sub">Walls keep out ${Math.round((1 - d.insul) * 100)}% of the cold at night.</p>`;
      html += `<div class="people">${who.map(personRow).join('') || '<p class="sub">Empty.</p>'}</div>`;
    } else if (d.jobs) {
      if (d.makes) html += `<div class="stat"><small>Waiting to collect</small><b>${Math.floor(b.store || 0)}/${sim.storeCap(b)}</b></div>`;
      const made = d.makes ? `${(d.rate * b.workers.length * sim.DAY * WORK_SHARE).toFixed(0)} ${d.makes}/day` : b.type === 'cookhouse' ? (b.workers.length ? 'Hunts go 50% further' : 'Needs a cook') : '';
      html += `<div class="stat"><small>Making</small><b>${made || '—'}</b></div></div>`;
    } else html += `<div class="stat"><small>Coal a day</small><b>${b.type === 'hub' ? 6 : 0}</b></div></div>`;
    if (d.jobs) {
      html += `<div class="workers"><span>Workers ${b.workers.length}/${d.jobs}</span><button data-act="less">−</button><button data-act="more">+</button></div>`;
      html += `<div class="people">${b.workers.map(id => sim.byId(id)).filter(Boolean).map(personRow).join('')}</div>`;
    }
    const acts = [];
    if (!b.up && (b.type === 'tent' || (b.type === 'furnace' ? S.level : b.lv) < PSV.MAX_LV)) { const c = sim.upCostOf(b), why = sim.canUpgrade(b.id);
      acts.push(`<button class="btn go" data-act="upgrade" ${why ? 'disabled' : ''}>${b.type === 'tent' ? 'Make it a cabin' : 'Upgrade'} · ${Object.keys(c).map(k => `${c[k]} ${k}`).join(', ')}</button>`); }
    if (b.type !== 'furnace') acts.push(`<button class="btn warn" data-act="demolish">Take down</button>`);
    if (acts.length) html += `<div class="row2">${acts.join('')}</div>`;
    body.innerHTML = html;
  }
  function personRow(p) {
    const s = sim.status(p), job = p.job && sim.building(p.job), trait = p.trait && PSV.TRAITS[p.trait];
    const where = p.away > 0 ? 'out with the sledge' : { work: 'working', heal: 'in the infirmary', home: 'at home', fire: 'by the fire', idle: 'idle' }[p.doing] || 'idle';
    return `<div class="person"><span class="dot" style="background:${s.col}"></span><div><b>${esc(p.name)}</b><small>${trait ? esc(trait.name) + ' · ' : ''}${job ? esc(B[job.type].name) : 'no job'} · ${where}</small></div>
      <span class="st" style="color:${s.col}">${s.label}${p.hungry && s.key !== 'well' ? ' · hungry' : ''}</span></div>`;
  }
  $('sheet').addEventListener('click', e => {
    const el = e.target.closest('[data-act],[data-build]'); if (!el) return;
    audio.cue('tap');
    if (el.dataset.build) return startPlacing(el.dataset.build);
    const act = el.dataset.act, b = sheet && sheet.data && sim.building(sheet.data.id);
    if (act === 'close') return closeSheet();
    if (!b) return;
    if (act === 'more') sim.setWorkers(b.id, b.workers.length + 1);
    if (act === 'less') sim.setWorkers(b.id, b.workers.length - 1);
    if (act === 'upgrade') { if (sim.upgrade(b.id)) { audio.cue('build'); vibrate(15); } }
    if (act === 'demolish') { if (el.dataset.sure) { sim.demolish(b.id); return closeSheet(); } el.dataset.sure = 1; el.textContent = 'Tap again to take it down'; return; }
    renderSheet();
  });

  /* ---------- placing: a ghost building you drag, then ✓ ---------- */
  function shortOf(cost) { return Object.keys(cost || {}).filter(k => sim.S[k] < cost[k]).map(k => `${Math.ceil(cost[k] - sim.S[k])} more ${k}`).join(' and '); }
  function needMore(cost, what) {
    toast(`Need ${shortOf(cost)} for ${what}. Collect the bubbles, gather on the world map, or open chests in your bag.`, 4);
  }
  // Where a new building starts: a free tile, warm if possible, close to the furnace (a hub: close to a cold mine).
  function bestSpot(type) {
    const S = sim.S, mines = S.buildings.filter(b => b.type === 'coalmine' && !sim.tileWarm(b.c, b.r));
    let best = null, bs = 1e9;
    for (let c = 0; c < sim.COLS; c++) for (let r = 0; r < sim.ROWS; r++) {
      if (sim.canBuild(type, c, r)) continue;
      const d = Math.hypot(c - sim.FC, r - sim.FR), cold = sim.feltAt(c + 0.5, r + 0.5) < -5;
      // Not right against the furnace, and not hidden behind it (the camera looks from the +c, +r side).
      let sc = d + (cold ? 12 : 0) + (d < 1.5 ? 3 : 0) + (c + r < sim.FC + sim.FR && d < 2.5 ? 0.6 : 0);
      if (type === 'hub' && mines.length) sc = Math.min(...mines.map(m => Math.hypot(m.c - c, m.r - r))) + (d < 2 ? 4 : 0);
      if (sc < bs) { bs = sc; best = { c, r }; }
    }
    return best;
  }
  function startPlacing(type, moveId) {
    if (!moveId && !sim.canAfford(B[type].cost)) return needMore(B[type].cost, `a ${B[type].name.toLowerCase()}`);
    const spot = moveId ? sim.building(moveId) : bestSpot(type);
    if (!spot) return toast(B[type].seam ? 'Every coal seam is taken.' : 'No room left in the camp.');
    closeSheet(); closeRing();
    placing = type; ghost = { type, c: spot.c, r: spot.r, id: moveId || null };
    PSV.view.setPlacing(type); checkGhost();
    PSV.view.focus(ghost.c, ghost.r, 1.6);
    $('placeBar').classList.remove('hidden'); $('bar').classList.add('hidden'); $('ghostBtns').classList.remove('hidden');
    $('placeOk').textContent = moveId ? '✓ Move' : '✓ Build';
    hud();
  }
  function checkGhost() {
    const d = B[ghost.type], why = sim.canBuild(ghost.type, ghost.c, ghost.r, ghost.id), felt = sim.feltAt(ghost.c + 0.5, ghost.r + 0.5);
    ghost.ok = !why; ghost.cold = !d.seam && felt < -5;
    PSV.view.setGhost(ghost);
    $('placeT').textContent = why ? `✋ ${why}` : `${d.icon} ${d.name} · here it feels ${deg(felt)}${ghost.cold ? ', cold' : ''}. Drag to move it.`;
    $('gYes').classList.toggle('off', !ghost.ok); $('placeOk').classList.toggle('off', !ghost.ok);
  }
  function ghostTo(c, r) {
    if (!ghost) return;
    c = Math.max(0, Math.min(sim.COLS - 1, c)); r = Math.max(0, Math.min(sim.ROWS - 1, r));
    if (c === ghost.c && r === ghost.r) return;
    ghost.c = c; ghost.r = r; checkGhost(); vibrate(4); audio.cue('tick');
  }
  function confirmPlace() {
    if (!ghost) return;
    if (!ghost.ok) { audio.cue('no'); vibrate([10, 40, 10]); return toast(sim.canBuild(ghost.type, ghost.c, ghost.r, ghost.id)); }
    const done = ghost.id ? sim.move(ghost.id, ghost.c, ghost.r) : sim.build(ghost.type, ghost.c, ghost.r);
    if (done) { audio.cue('build'); vibrate(15); stopPlacing(); }
  }
  function stopPlacing() {
    placing = null; ghost = null; PSV.view.setGhost(null); PSV.view.setPlacing(null);
    $('placeBar').classList.add('hidden'); $('bar').classList.remove('hidden'); $('ghostBtns').classList.add('hidden');
    hud();
  }
  $('placeCancel').addEventListener('click', () => { audio.cue('tap'); stopPlacing(); });
  $('gNo').addEventListener('click', () => { audio.cue('tap'); stopPlacing(); });
  $('placeOk').addEventListener('click', confirmPlace);
  $('gYes').addEventListener('click', confirmPlace);

  /* ---------- the action ring: tap a building, round buttons around it ---------- */
  function openRing(b) {
    ring = { id: b.id, sure: false, key: '' };
    PSV.view.select({ c: b.c, r: b.r }); PSV.view.focus(b.c, b.r);
    $('ring').classList.remove('hidden'); renderRing(true);
    audio.cue('tap'); vibrate(6);
  }
  function closeRing(keepSel) { ring = null; $('ring').classList.add('hidden'); $('ringBtns').innerHTML = ''; if (!keepSel && PSV.view) PSV.view.select(null); }
  function ringActs(b) {
    const S = sim.S, d = B[b.type], acts = [{ act: 'info', icon: '📋', label: 'Details' }];
    if (b.up) {
      const left = sim.left(b);
      acts.push(left <= 60 ? { act: 'free', icon: '⚡', label: 'Free: finish', hot: true } : { act: 'speed', icon: '⏩', label: 'Speed up', hot: true });
      return acts;
    }
    const lv = b.type === 'furnace' ? S.level : b.lv;
    if (b.type === 'tent' || lv < PSV.MAX_LV) {
      const c = sim.upCostOf(b), why = sim.canUpgrade(b.id);
      acts.push({ act: 'upgrade', icon: '⬆️', label: b.type === 'tent' ? 'Cabin' : `Lv ${lv}→${lv + 1}`, cost: c, hot: !why, off: !!why });
    }
    if (b.type === 'furnace') acts.push({ act: 'burn', icon: ['', '🕯️', '🔥', '💥'][S.burn], label: 'Burn: ' + ['', 'Low', 'Steady', 'Over'][S.burn] });
    if (b.type === 'barracks') acts.push({ act: 'train', icon: '🛡️', label: b.train ? 'Training…' : 'Train', hot: !b.train });
    if (d.jobs) acts.push({ act: 'info', icon: '👷', label: `Workers ${b.workers.length}/${d.jobs}` });
    if (d.makes && b.store >= 1) acts.push({ act: 'collect', icon: ICON[d.makes], label: `Collect +${Math.floor(b.store)}`, hot: true });
    if (b.type !== 'furnace') {
      acts.push({ act: 'move', icon: '✋', label: 'Move' });
      acts.push({ act: 'remove', icon: '🗑️', label: ring.sure ? 'Sure?' : 'Remove', warn: ring.sure });
    }
    return acts;
  }
  function renderRing(force) {
    const b = ring && sim.building(ring.id); if (!b) return closeRing();
    const d = B[b.type], acts = ringActs(b);
    const name = `${d.icon} ${esc(B[(b.up && b.up.type) || b.type].name)}<small>${b.lv === 0 ? 'Building…' : 'Lv ' + (b.type === 'furnace' ? sim.S.level : b.lv)}</small>`;
    const n = acts.length, span = Math.min(150, 40 * (n - 1)), R = 80;
    const html = acts.map((a, i) => {
      const ang = (90 + (n > 1 ? -span / 2 + span * i / (n - 1) : 0)) * Math.PI / 180;
      const cost = a.cost ? `<em class="${sim.canAfford(a.cost) ? '' : 'short'}">${Object.keys(a.cost).map(k => `${a.cost[k]} ${ICON[k]}`).join(' ')}</em>` : '';
      return `<button class="rb ${a.hot ? 'hot' : ''} ${a.off ? 'off' : ''} ${a.warn ? 'warn' : ''}" data-act="${a.act}" style="left:${(Math.cos(ang) * R).toFixed(1)}px;top:${(Math.sin(ang) * R * 0.92).toFixed(1)}px;animation-delay:${i * 30}ms">${a.icon}<small>${esc(a.label)}${cost}</small></button>`;
    }).join('');
    if (force || html.replace(/animation-delay:\d+ms/g, '') !== ring.key) {
      ring.key = html.replace(/animation-delay:\d+ms/g, '');
      $('ringBtns').innerHTML = force ? html : html.replace(/animation-delay:\d+ms/g, 'animation:none');
    }
    $('ringName').innerHTML = name;
  }
  $('ringBtns').addEventListener('click', e => {
    const el = e.target.closest('[data-act]'); if (!el || !ring) return;
    const b = sim.building(ring.id); if (!b) return closeRing();
    const act = el.dataset.act;
    audio.cue('tap'); vibrate(6);
    if (act === 'info') return openSheet('building', { id: b.id, c: b.c, r: b.r });
    if (act === 'upgrade') {
      const cost = sim.upCostOf(b), why = sim.canUpgrade(b.id);
      if (why && !sim.canAfford(cost)) return needMore(cost, b.type === 'tent' ? 'a cabin' : 'the upgrade');
      if (why) { audio.cue('no'); return toast(why + '.'); }
      if (sim.upgrade(b.id)) { audio.cue('build'); vibrate(15); }
    }
    if (act === 'speed') { closeRing(true); return PSV.hud.open('speed', String(b.id)); }
    if (act === 'free') { sim.speedUp(b.id, 61); }
    if (act === 'train') { closeRing(true); return PSV.hud.open('train'); }
    if (act === 'burn') sim.setBurn(sim.S.burn >= 3 ? 1 : sim.S.burn + 1);
    if (act === 'collect') collectFrom(b.id);
    if (act === 'move') return startPlacing(b.type, b.id);
    if (act === 'remove') { if (ring.sure) { sim.demolish(b.id); return closeRing(); } ring.sure = true; }
    renderRing();
  });

  /* ---------- resource bubbles: production waits at the building until you tap it ---------- */
  const bubs = new Map();
  function collectFrom(id) {
    const b = sim.building(id); if (!b) return;
    const kind = B[b.type].makes, from = PSV.view.at(b.c + 0.5, b.r + 0.5, 1.1);
    const n = sim.collect(id); if (!n) return;
    audio.cue('collect'); vibrate(6);
    const chip = $('c' + kind[0].toUpperCase() + kind.slice(1)), to = chip.getBoundingClientRect();
    const plus = document.createElement('div'); plus.className = 'plus'; plus.textContent = `+${n}`;
    plus.style.transform = `translate(${from.x - 12}px,${from.y - 40}px)`; document.body.appendChild(plus);
    for (let i = 0; i < Math.min(5, n); i++) {
      const f = document.createElement('div'); f.className = 'fly'; f.textContent = ICON[kind];
      f.style.transform = `translate(${from.x - 10 + (i - 2) * 8}px,${from.y - 20}px)`; document.body.appendChild(f);
      setTimeout(() => { f.style.transform = `translate(${to.left + 8}px,${to.top + 6}px) scale(.7)`; f.style.opacity = '.4'; }, 20 + i * 55);
      setTimeout(() => { f.remove(); chip.classList.remove('pop'); void chip.offsetWidth; chip.classList.add('pop'); }, 640 + i * 55);
    }
    setTimeout(() => plus.remove(), 950);
    hud();
  }
  $('bubbles').addEventListener('click', e => { const el = e.target.closest('.bub'); if (el) collectFrom(+el.dataset.id); });
  function drawFloat() {
    const S = sim.S, view = PSV.view, seen = new Set(), world = view.mode === 'world', show = !onTitle && !modalOpen && !placing && !world;
    if (show) for (const b of S.buildings) {
      if (!(b.store >= 1) || (ring && ring.id === b.id)) continue;
      seen.add(b.id);
      let el = bubs.get(b.id);
      if (!el) { el = document.createElement('button'); el.className = 'bub'; el.dataset.id = b.id; $('bubbles').appendChild(el); bubs.set(b.id, el); }
      const n = Math.floor(b.store), full = b.store >= sim.storeCap(b) - 0.01, key = n + (full ? 'f' : '');
      if (el._k !== key) { el._k = key; el.innerHTML = `<span class="bi"><i>${ICON[B[b.type].makes]}</i>${n}</span>`; el.classList.toggle('full', full); el.setAttribute('aria-label', `Collect ${n} ${B[b.type].makes}`); }
      const p = view.at(b.c + 0.5, b.r + 0.5, 1.15);
      el.style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px) translate(-50%,-100%)`;
    }
    for (const [id, el] of bubs) if (!seen.has(id)) { el.remove(); bubs.delete(id); }
    if (ring) {
      const b = sim.building(ring.id);
      if (!b || modalOpen || onTitle || world) closeRing();
      else {
        const p = view.at(b.c + 0.5, b.r + 0.5, 0.2), top = view.at(b.c + 0.5, b.r + 0.5, 1.1);
        $('ring').style.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
        $('ringName').style.top = (top.y - p.y - 6).toFixed(1) + 'px';
      }
    }
    if (ghost) { const p = view.at(ghost.c + 0.5, ghost.r + 0.5, 0); $('ghostBtns').style.transform = `translate(${(p.x - 85).toFixed(1)}px,${(p.y + 26).toFixed(1)}px)`; }
  }

  /* ---------- the quest card and the guiding hand ---------- */
    let hand = null;
  function point(el, secs) { hand = el ? { el, t: secs || 3 } : null; }
  function drawHand(dt) {
    const h = $('hand');
    if (!hand || (hand.t -= dt) <= 0 || !hand.el.isConnected || modalOpen) { hand = null; return h.classList.add('hidden'); }
    const r = hand.el.getBoundingClientRect();
    if (!r.width) return h.classList.add('hidden');
    h.classList.remove('hidden');
    h.style.transform = `translate(${(r.left + r.width / 2 - 12).toFixed(1)}px,${(r.top + r.height * 0.55).toFixed(1)}px)`;
  }
  $('qGo').addEventListener('click', () => {
    const S = sim.S, g = PSV.GOALS[S.goal]; if (!g) return;
    audio.cue('tap');
    if (S.goalReady) return PSV.meta.claimQuest();
    PSV.hud.GO(g.go);
    if (placing) point($('gYes'), 4);
  });

  function tileTap(c, r, px, py) {
    if (onTitle || modalOpen || !sim.S) return;
    if (placing) return ghostTo(c, r);
    if (PSV.hud.panel) PSV.hud.close();
    const b = sim.buildingAt(c, r);
    if (b) { if (sheet) closeSheet(); if (ring && ring.id === b.id) return closeRing(); PSV.chief && PSV.chief.walkTo(b.c + 0.5, b.r + 0.5, true); return openRing(b); }
    if (ring || sheet) { closeRing(); return closeSheet(); }
    if (PSV.chief && px != null && PSV.chief.walkTo(px, py)) { audio.cue('tick'); if (sim.seamAt(c, r)) toast('A coal seam. Build a coal mine here.', 2); return; }
    if (sim.seamAt(c, r)) return toast('A coal seam. Build a coal mine here.');
    if (c >= 0 && r >= 0 && c < sim.COLS && r < sim.ROWS) {
      const felt = sim.feltAt(c + 0.5, r + 0.5);
      toast(`Snow. Here it feels ${deg(felt)}${felt < -5 ? ' — too cold to live in a tent' : ''}.`, 2.2);
    }
  }

  /* ---------- buttons ---------- */
  document.querySelectorAll('[data-burn]').forEach(b => b.addEventListener('click', () => { sim.setBurn(+b.dataset.burn); audio.cue('tap'); vibrate(8); hud(); }));
  $('buildBtn').addEventListener('click', () => { audio.cue('tap'); closeRing(); sheet && sheet.kind === 'build' ? closeSheet() : openSheet('build'); });
  $('speedBtn').addEventListener('click', () => { const S = sim.S; sim.setSpeed(S.speed >= 3 ? 1 : S.speed + 1); audio.cue('tap'); hud(); });
  $('cPeople').addEventListener('click', () => { audio.cue('tap'); openSheet('people'); });
  $('cCoal').addEventListener('click', () => toast('Coal feeds the furnace and hubs. Mines on seams dig it; coal fields on the world map have more.'));
  $('cWood').addEventListener('click', () => toast('Wood builds everything. A woodyard cuts it; send guards to forests on the world map.'));
  $('cFood').addEventListener('click', () => toast('Everyone eats once a day at dinner (18:00). Hunters bring food; a cook stretches it.'));
  $('menuBtn').addEventListener('click', () => { audio.cue('tap'); menu(); });

  /* ---------- modal ---------- */
  function modal(html, onClick) {
    modalOpen = true;
    const m = $('modal'), card = $('modalCard');
    card.innerHTML = html; m.classList.remove('hidden');
    card.onclick = e => { const el = e.target.closest('[data-i],[data-act]'); if (el) onClick(el); };
  }
  function closeModal() { modalOpen = false; $('modal').classList.add('hidden'); $('modalCard').onclick = null; }
  function fxText(fx) {
    const parts = [];
    const add = (n, word) => parts.push(`<span class="${n < 0 ? 'neg' : 'pos'}">${n > 0 ? '+' : '−'}${Math.abs(n)} ${word}</span>`);
    if (fx.people) add(fx.people, fx.people > 1 ? 'people' : 'person');
    for (const k of ['coal', 'wood', 'food']) if (fx[k]) add(fx[k], k);
    if (fx.hope) add(fx.hope, 'hope');
    if (fx.hurt) parts.push(`<span class="neg">${fx.hurt} may come back cold</span>`);
    if (fx.heal) parts.push('<span class="pos">the sickest recovers</span>');
    if (fx.sicken) parts.push('<span class="neg">someone falls sick</span>');
    if (fx.newCold) parts.push('<span class="neg">they arrive half frozen</span>');
    return parts.join(' · ') || 'nothing changes';
  }
  function showEvent(ev) {
    audio.cue('event'); vibrate([10, 30, 10]);
    closeSheet(); closeRing(); if (placing) stopPlacing();
    modal(`<span class="k">Day ${sim.day()}</span><h3>${esc(ev.title)}</h3><p>${esc(ev.text)}</p>
      <div class="opts">${ev.options.map((o, i) => `<button class="opt" data-i="${i}"><b>${esc(o.label)}</b><small>${fxText(o.fx)}</small></button>`).join('')}</div>`,
    el => { audio.cue('tap'); closeModal(); sim.choose(+el.dataset.i); sim.save(); });
  }
  sim.on('event', showEvent);
  sim.on('over', kind => {
    if (kind !== 'dead') return;
    const f = sim.S.final; sim.save();
    const best = Math.max(settings.best || 0, f.pts); settings.best = best; saveSettings();
    modal(`<span class="k">Day ${sim.day()} · the fire went out</span>
      <h3>Your town fell.</h3>
      <p>The snow covers it by morning. Another Winter, another chance.</p>
      <div class="score"><div><small>Survivors</small><b>${f.people}</b></div><div><small>Lost to the cold</small><b>${f.lost}</b></div>
      <div><small>Found and taken in</small><b>${f.found}</b></div><div><small>Walked out</small><b>${f.left}</b></div>
      <div><small>Buildings</small><b>${f.buildings}</b></div><div><small>Score</small><b>${f.pts}</b></div></div>
      <p>Best score: ${best}${sim.S.story ? ' · Story difficulty' : ''}</p>
      <div class="opts"><button class="btn go" data-act="again">Start a new Winter</button><button class="btn" data-act="look">Look at the camp</button></div>`,
    el => { closeModal(); if (el.dataset.act === 'again') { sim.clearSave(); newWinter(); } });
  });
  sim.on('lost', () => { audio.cue('lost'); vibrate([30, 60, 30]); });
  sim.on('storm', st => { if (st) { audio.cue('storm'); vibrate([20, 40, 20]); } });
  sim.on('goal', () => { audio.cue('goal'); setTimeout(() => { toast('Quest complete! Claim your reward.', 2.5); if (!placing && !onTitle) point($('qGo'), 3); }, 900); });

  function menu() {
    const S = sim.S;
    modal(`<span class="k">Day ${sim.day()}${S.story ? ' · Story' : ' · Survival'}</span><h3>Paused</h3>
      <div class="opts">
        <button class="btn go" data-act="resume">Resume</button>
        <button class="btn" data-act="help">How to survive</button>
        <button class="btn" data-act="sound">${audio.on ? '🔊 Sound on' : '🔇 Sound off'}</button>
        <button class="btn" data-act="haptics">${settings.haptics === false ? 'Vibration off' : 'Vibration on'} (Android)</button>
        <button class="btn warn" data-act="restart">Abandon this town</button>
        <button class="btn" data-act="title">Title screen</button>
      </div><p class="ver" style="margin-top:12px">PocketSurvival v${PSV.VERSION} · saved on this phone</p>`,
    el => {
      const a = el.dataset.act;
      if (a === 'resume') return closeModal();
      if (a === 'help') return help();
      if (a === 'sound') { audio.setOn(!audio.on); return menu(); }
      if (a === 'haptics') { settings.haptics = settings.haptics === false; saveSettings(); return menu(); }
      if (a === 'restart') { if (el.dataset.sure) { closeModal(); sim.clearSave(); return newWinter(); } el.dataset.sure = 1; el.textContent = 'Tap again: this camp will be gone'; return; }
      if (a === 'title') { sim.save(); closeModal(); return showTitle(); }
    });
  }
  function help() {
    modal(`<span class="k">How to survive</span><h3>The endless winter</h3>
      <p><b>You are the Chief:</b> tap the snow to walk there, and walk over the glowing supplies to pick them up.</p>
      <p><b>Touch:</b> drag to look around, pinch to zoom. Tap a building for its buttons: upgrade, speed up, collect, move. Tap the bubbles over buildings to collect. The quest card says what to do next; <b>Claim</b> it for rewards.</p>
      <p><b>Builders:</b> building and upgrading take time (one builder, two from furnace level 4). Speed-ups from your bag cut the wait; the last minute is free. Nothing can go above the furnace's level.</p>
      <p><b>Heroes</b> come from recruit tickets; field manuals level them up and duplicates add stars. Each has a town skill and joins marches.</p>
      <p><b>The world map:</b> train guards at the barracks, then send them to forests, coal fields and elk herds to gather, or against beasts for manuals and chests.</p>
      <p><b>The cold:</b> heat adds degrees to the cold outside; below −5° people get sick, then are lost (not in Story). Storms come about every ten days and a Great Blizzard every tenth; stock coal and burn Over. Come back daily for gifts, daily quests and events.</p>
      <div class="opts"><button class="btn go" data-act="ok">Got it</button></div>`, () => { closeModal(); if (!onTitle) menu(); });
  }

  /* ---------- title ---------- */
  function showTitle() {
    onTitle = true; document.documentElement.classList.add('ontitle');
    $('title').classList.remove('hidden');
    closeSheet(); closeRing(); if (placing) stopPlacing();
    const saved = sim.peek();
    const btns = [];
    if (saved && !saved.over) btns.push(`<button class="btn go" data-t="continue">Continue<small>Day ${1 + Math.floor(saved.t / sim.DAY)} · ${saved.people.length} people · ${saved.story ? 'Story' : 'Survival'}</small></button>`);
    btns.push(`<button class="btn ${btns.length ? '' : 'go'}" data-t="new">New town<small>An endless winter</small></button>`);
    btns.push(`<button class="btn" data-t="help">How to survive</button>`);
    $('titleBtns').innerHTML = btns.join('');
    document.querySelectorAll('[data-story]').forEach(b => b.classList.toggle('on', (b.dataset.story === '1') === !!settings.story));
    $('soundBtn').textContent = audio.on ? '🔊 Sound on' : '🔇 Sound off';
    $('ver').textContent = `v${PSV.VERSION}${settings.best ? ` · best score ${settings.best}` : ''}`;
  }
  $('titleBtns').addEventListener('click', e => {
    const el = e.target.closest('[data-t]'); if (!el) return;
    audio.start(); audio.cue('tap');
    if (el.dataset.t === 'continue') { const s = sim.peek(); if (s) { PSV.view.reset(); sim.load(s); } play(); const g = sim.S.awayGain; if (g && (g.wood || g.coal || g.food)) toast(`While you were away the camp kept working: +${g.coal} coal, +${g.wood} wood, +${g.food} food.`, 5); }
    if (el.dataset.t === 'new') { const saved = sim.peek(); if (saved && !saved.over && !el.dataset.sure) { el.dataset.sure = 1; el.innerHTML = 'Start over?<small>Tap again: the saved town will be replaced</small>'; return; } newWinter(); }
    if (el.dataset.t === 'help') help();
  });
  document.querySelectorAll('[data-story]').forEach(b => b.addEventListener('click', () => { settings.story = b.dataset.story === '1'; saveSettings(); audio.cue('tap'); showTitle(); }));
  $('soundBtn').addEventListener('click', () => { audio.start(); audio.setOn(!audio.on); showTitle(); });
  function newWinter() {
    PSV.view && PSV.view.reset(); sim.newGame({ story: !!settings.story }); sim.save(); play(); toast(sim.S.msg, 4);
    setTimeout(() => { if (!onTitle && PSV.chief) toast('You are the Chief. Tap the snow to walk, and grab the supplies lying around.', 5); }, 4500);
    setTimeout(() => { if (!onTitle && sim.S.goal === 0 && !placing) point($('qGo'), 5); }, 2500);
  }
  function play() {
    onTitle = false; document.documentElement.classList.remove('ontitle'); $('title').classList.add('hidden'); hud();
    const S = sim.S;
    if (S.event) { const ev = PSV.EVENTS.find(e => e.id === S.event.id); if (ev) showEvent(ev); else { S.event = null; S.paused = false; } }
  }

  /* ---------- loop ---------- */
  let last = 0, hudT = 0, sheetT = 0, sheetT2 = 0, saveT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!document.hidden && PSV.view && sim.S) {
      if (!blocked()) sim.step(dt);
      PSV.view.draw(dt);
      drawFloat(); drawHand(dt);
      PSV.hud && PSV.hud.frame(dt, onTitle);
      PSV.chief && PSV.chief.frame(dt, now / 1000, onTitle || modalOpen);
      if (ring && (sheetT2 -= dt) <= 0) { sheetT2 = 0.4; renderRing(); }
      audio.update(dt);
      if ((hudT -= dt) <= 0) { hudT = 0.15; hud(); }
      if (sheet && sheet.kind !== 'build' && (sheetT -= dt) <= 0) { sheetT = 0.5; renderSheet(); }
      if (!onTitle && (saveT -= dt) <= 0) { saveT = 15; sim.save(); }
      if (toastT > 0 && (toastT -= dt) <= 0) $('toast').classList.remove('show');
    }
    requestAnimationFrame(frame);
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden && !onTitle) sim.save(); });
  window.addEventListener('pagehide', () => { if (!onTitle) sim.save(); });

  PSV.ui = {
    tileTap, ghostTo, toast, vibrate, openRing, closeRing, point, startPlacing, hud,
    start() {
      const saved = sim.peek();
      if (saved) sim.load(saved); else sim.newGame({ story: !!settings.story });
      showTitle();
      requestAnimationFrame(frame);
      if (/[?&]play\b/.test(location.search)) { $('titleBtns').querySelector('[data-t]').click(); }
    },
  };
})();
