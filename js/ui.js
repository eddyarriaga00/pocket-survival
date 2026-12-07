/* PocketSurvival: everything on screen that is not the camp itself. HUD, the build and info sheets, event cards,
   the menu, the title and the thaw; saves; the one frame loop. The renderer (camp3d.js or camp2d.js) sets PSV.view
   and calls PSV.ui.tileTap(c, r). */
(function () {
  'use strict';
  const PSV = window.PSV, sim = PSV.sim, B = PSV.BUILD, audio = PSV.audio;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const SET_KEY = 'pocketsurvival.settings.v1';
  const settings = (() => { try { return JSON.parse(localStorage.getItem(SET_KEY)) || {}; } catch (e) { return {}; } })();
  const saveSettings = () => { try { const s = JSON.parse(localStorage.getItem(SET_KEY)) || {}; Object.assign(s, settings); localStorage.setItem(SET_KEY, JSON.stringify(s)); } catch (e) { /* */ } };

  let onTitle = true, placing = null, sheet = null, modalOpen = false;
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
  const WORK_SHARE = 0.46;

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
    $('hDay').textContent = `Day ${Math.min(sim.DAYS, sim.day())}`;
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

    // Goal
    const g = PSV.GOALS[S.goal], gl = $('goal');
    if (g && !onTitle) { gl.className = 'goal'; gl.innerHTML = `<b>Goal</b>${esc(g.text)}`; } else gl.className = 'goal hidden';

    // Burn and buttons
    document.querySelectorAll('[data-burn]').forEach(x => x.classList.toggle('on', +x.dataset.burn === S.burn));
    const haul = $('haulT');
    if (S.haulers > 0) haul.textContent = `back ${Math.ceil(S.haulers / sim.DAY * 24)}h`;
    else if (S.lastHaulDay === sim.day()) haul.textContent = 'tomorrow';
    else if (!sim.isWork()) haul.textContent = 'at dawn';
    else if (st) haul.textContent = 'storm';
    else haul.textContent = 'Haul';
    $('haulBtn').disabled = S.haulers > 0 || S.lastHaulDay === sim.day() || !sim.isWork() || !!st;
    $('speedT').textContent = S.speed + '×';
  }

  /* ---------- sheets ---------- */
  function openSheet(kind, data) {
    sheet = { kind, data };
    $('sheet').classList.remove('hidden');
    renderSheet();
    if (kind === 'building') PSV.view.select({ c: data.c, r: data.r }); else PSV.view.select(null);
  }
  function closeSheet() { sheet = null; $('sheet').classList.add('hidden'); PSV.view && PSV.view.select(null); }
  function renderSheet() {
    if (!sheet) return;
    const S = sim.S, body = $('sheetBody');
    if (sheet.kind === 'build') {
      body.innerHTML = `<h2>Build <button class="x" data-act="close">✕</button></h2><p class="sub">Pick a building, then tap a green tile. Mines go on dark coal seams. Build inside the heat where you can.</p>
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
    let html = `<h2><span>${d.icon}</span>${esc(d.name)}${b.type === 'furnace' ? ` · level ${S.level}` : ''} <button class="x" data-act="close">✕</button></h2><p class="sub">${esc(d.desc)}</p>`;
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
      const made = d.makes ? `${(d.rate * b.workers.length * sim.DAY * WORK_SHARE).toFixed(0)} ${d.makes}/day` : b.type === 'cookhouse' ? (b.workers.length ? 'Hunts go 50% further' : 'Needs a cook') : '';
      html += `<div class="stat"><small>Making</small><b>${made || '—'}</b></div></div>`;
    } else html += `<div class="stat"><small>Coal a day</small><b>${b.type === 'hub' ? 6 : 0}</b></div></div>`;
    if (d.jobs) {
      html += `<div class="workers"><span>Workers ${b.workers.length}/${d.jobs}</span><button data-act="less">−</button><button data-act="more">+</button></div>`;
      html += `<div class="people">${b.workers.map(id => sim.byId(id)).filter(Boolean).map(personRow).join('')}</div>`;
    }
    const acts = [];
    if (b.type === 'furnace') { const c = PSV.FURNACE_UP[S.level + 1]; if (c) acts.push(`<button class="btn go" data-act="upgrade" ${sim.canAfford(c) ? '' : 'disabled'}>Upgrade · ${Object.keys(c).map(k => `${c[k]} ${k}`).join(', ')}</button>`); }
    if (b.type === 'tent') acts.push(`<button class="btn go" data-act="upgrade" ${sim.canAfford(B.cabin.cost) ? '' : 'disabled'}>Make it a cabin · 14 wood</button>`);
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

  /* ---------- placing ---------- */
  function startPlacing(type) {
    if (!sim.canAfford(B[type].cost)) return toast(`Not enough for a ${B[type].name.toLowerCase()}.`);
    closeSheet();
    placing = type; PSV.view.setPlacing(type);
    $('placeT').textContent = B[type].seam ? `${B[type].icon} ${B[type].name}: tap a lit coal seam` : `${B[type].icon} ${B[type].name}: green is warm, blue is cold`;
    $('placeBar').classList.remove('hidden'); $('bar').classList.add('hidden');
  }
  function stopPlacing() { placing = null; PSV.view.setPlacing(null); $('placeBar').classList.add('hidden'); $('bar').classList.remove('hidden'); }
  $('placeCancel').addEventListener('click', () => { audio.cue('tap'); stopPlacing(); });

  function tileTap(c, r) {
    if (onTitle || modalOpen || !sim.S) return;
    if (placing) {
      const b = sim.build(placing, c, r);
      if (b) { audio.cue('build'); vibrate(15); stopPlacing(); }
      return;
    }
    const b = sim.buildingAt(c, r);
    if (b) { audio.cue('tap'); return openSheet('building', { id: b.id, c, r }); }
    if (sim.seamAt(c, r)) { toast('A coal seam. Build a coal mine here.'); return closeSheet(); }
    if (c >= 0 && r >= 0 && c < sim.COLS && r < sim.ROWS) {
      const felt = sim.feltAt(c + 0.5, r + 0.5);
      toast(`Snow. Here it feels ${deg(felt)}${felt < -5 ? ' — too cold to live in a tent' : ''}.`, 2.2);
    }
    closeSheet();
  }

  /* ---------- buttons ---------- */
  document.querySelectorAll('[data-burn]').forEach(b => b.addEventListener('click', () => { sim.setBurn(+b.dataset.burn); audio.cue('tap'); vibrate(8); hud(); }));
  $('buildBtn').addEventListener('click', () => { audio.cue('tap'); sheet && sheet.kind === 'build' ? closeSheet() : openSheet('build'); });
  $('haulBtn').addEventListener('click', () => { if (sim.sendHaulers()) { audio.cue('haul'); vibrate(15); } hud(); });
  $('speedBtn').addEventListener('click', () => { const S = sim.S; sim.setSpeed(S.speed >= 3 ? 1 : S.speed + 1); audio.cue('tap'); hud(); });
  $('cPeople').addEventListener('click', () => { audio.cue('tap'); openSheet('people'); });
  $('cCoal').addEventListener('click', () => toast('Coal feeds the furnace and hubs. Mines on seams dig it; haulers find some.'));
  $('cWood').addEventListener('click', () => toast('Wood builds everything. A woodyard cuts it; haulers bring some.'));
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
    closeSheet(); if (placing) stopPlacing();
    modal(`<span class="k">Day ${sim.day()}</span><h3>${esc(ev.title)}</h3><p>${esc(ev.text)}</p>
      <div class="opts">${ev.options.map((o, i) => `<button class="opt" data-i="${i}"><b>${esc(o.label)}</b><small>${fxText(o.fx)}</small></button>`).join('')}</div>`,
    el => { audio.cue('tap'); closeModal(); sim.choose(+el.dataset.i); sim.save(); });
  }
  sim.on('event', showEvent);
  sim.on('over', kind => {
    const f = sim.S.final; sim.save();
    const best = Math.max(settings.best || 0, f.pts); settings.best = best; saveSettings();
    modal(`<span class="k">${kind === 'thaw' ? 'Day 31 · the thaw' : `Day ${sim.day()} · the fire went out`}</span>
      <h3>${kind === 'thaw' ? 'You made it through the Winter.' : 'No one is left.'}</h3>
      ${kind === 'thaw' ? `<div class="rank">${esc(f.rank)}</div>` : '<p>The snow covers the camp by morning. Another Winter, another chance.</p>'}
      <div class="score"><div><small>Survivors</small><b>${f.people}</b></div><div><small>Lost to the cold</small><b>${f.lost}</b></div>
      <div><small>Found and taken in</small><b>${f.found}</b></div><div><small>Walked out</small><b>${f.left}</b></div>
      <div><small>Buildings</small><b>${f.buildings}</b></div><div><small>Score</small><b>${f.pts}</b></div></div>
      <p>Best score: ${best}${sim.S.story ? ' · Story difficulty' : ''}</p>
      <div class="opts"><button class="btn go" data-act="again">Start a new Winter</button><button class="btn" data-act="look">Look at the camp</button></div>`,
    el => { closeModal(); if (el.dataset.act === 'again') { sim.clearSave(); newWinter(); } });
  });
  sim.on('lost', () => { audio.cue('lost'); vibrate([30, 60, 30]); });
  sim.on('storm', st => { if (st) { audio.cue('storm'); vibrate([20, 40, 20]); } });
  sim.on('goal', () => { audio.cue('goal'); setTimeout(() => toast('Goal done. Hope +3.', 2.5), 1200); });
  sim.on('hauled', () => audio.cue('haul'));

  function menu() {
    const S = sim.S;
    modal(`<span class="k">Day ${sim.day()} of ${sim.DAYS}${S.story ? ' · Story' : ' · Survival'}</span><h3>Paused</h3>
      <div class="opts">
        <button class="btn go" data-act="resume">Resume</button>
        <button class="btn" data-act="help">How to survive</button>
        <button class="btn" data-act="sound">${audio.on ? '🔊 Sound on' : '🔇 Sound off'}</button>
        <button class="btn" data-act="haptics">${settings.haptics === false ? 'Vibration off' : 'Vibration on'} (Android)</button>
        <button class="btn warn" data-act="restart">Abandon this Winter</button>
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
    modal(`<span class="k">How to survive</span><h3>Thirty days of cold</h3>
      <p><b>Heat adds degrees.</b> The furnace adds +22° to +40° inside its ring (Low, Steady, Over), more per level. Outside it's −20° and falling. Below −5° people slowly get colder; walls help at night.</p>
      <p><b>Coal</b> runs the furnace. Build a mine on a dark seam, then warm the miners with a heat hub. <b>Food</b> is eaten at 18:00; hunters bring it, a cook stretches it. <b>Wood</b> builds.</p>
      <p><b>Cold people</b> get sick, then frostbitten, then are lost for good (not in Story). The infirmary heals them fast. <b>Storms</b> are forecast; stock coal and burn Over. The <b>Whiteout</b> comes on day 29.</p>
      <p><b>Haulers</b> take the sledge out once a day for coal and wood. <b>Hope</b> falls with losses and hunger; at zero, people walk out.</p>
      <div class="opts"><button class="btn go" data-act="ok">Got it</button></div>`, () => { closeModal(); if (!onTitle) menu(); });
  }

  /* ---------- title ---------- */
  function showTitle() {
    onTitle = true;
    $('title').classList.remove('hidden');
    closeSheet(); if (placing) stopPlacing();
    const saved = sim.peek();
    const btns = [];
    if (saved && !saved.over) btns.push(`<button class="btn go" data-t="continue">Continue<small>Day ${1 + Math.floor(saved.t / sim.DAY)} · ${saved.people.length} people · ${saved.story ? 'Story' : 'Survival'}</small></button>`);
    btns.push(`<button class="btn ${btns.length ? '' : 'go'}" data-t="new">New Winter<small>30 days to the Whiteout</small></button>`);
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
    if (el.dataset.t === 'new') { const saved = sim.peek(); if (saved && !saved.over && !el.dataset.sure) { el.dataset.sure = 1; el.innerHTML = 'Start over?<small>Tap again: the saved camp will be replaced</small>'; return; } newWinter(); }
    if (el.dataset.t === 'help') help();
  });
  document.querySelectorAll('[data-story]').forEach(b => b.addEventListener('click', () => { settings.story = b.dataset.story === '1'; saveSettings(); audio.cue('tap'); showTitle(); }));
  $('soundBtn').addEventListener('click', () => { audio.start(); audio.setOn(!audio.on); showTitle(); });
  function newWinter() { PSV.view && PSV.view.reset(); sim.newGame({ story: !!settings.story }); sim.save(); play(); toast(sim.S.msg, 4); }
  function play() {
    onTitle = false; $('title').classList.add('hidden'); hud();
    const S = sim.S;
    if (S.event) { const ev = PSV.EVENTS.find(e => e.id === S.event.id); if (ev) showEvent(ev); else { S.event = null; S.paused = false; } }
  }

  /* ---------- loop ---------- */
  let last = 0, hudT = 0, sheetT = 0, saveT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!document.hidden && PSV.view && sim.S) {
      if (!blocked()) sim.step(dt);
      PSV.view.draw(dt);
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
    tileTap, toast, vibrate,
    start() {
      const saved = sim.peek();
      if (saved) sim.load(saved); else sim.newGame({ story: !!settings.story });
      showTitle();
      requestAnimationFrame(frame);
      if (/[?&]play\b/.test(location.search)) { $('titleBtns').querySelector('[data-t]').click(); }
    },
  };
})();
