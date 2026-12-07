/* PocketSurvival: the heat toy on the concept board.
   A tiny slice of the core loop: one furnace, a burn setting, coal that runs out, tents in and out of the heat ring,
   people who get cold, and forecast storms. Not the game's sim (that is js/sim.js from M1); a feel test only. */
(function () {
  'use strict';
  const PSV = window.PSV;
  const cv = document.getElementById('toy');
  if (!cv) return;
  const ctx = cv.getContext('2d');
  const $ = id => document.getElementById(id);
  const hud = { coal: $('hCoal'), wood: $('hWood'), temp: $('hTemp'), warm: $('hWarm') };
  const banner = $('banner'), gatherBtn = $('gather'), gatherT = $('gatherT');

  const COLS = 9, ROWS = 9;
  const RADIUS = [0, 1.7, 2.6, 3.5];      // heat ring, in tiles, by burn
  const BURN = [0, 0.22, 0.45, 0.95];     // coal per second, by burn
  const CALM = 42, STORM = 14, FORECAST = 12, DAY = 30, GATHER_CD = 6;

  const S = {
    coal: 40, wood: 30, burn: 2, r: RADIUS[2], strain: 0,
    t: 0, cycle: 0, storm: false, day: 1,
    tents: [], marks: [], flakes: [], smoke: [], names: PSV.NAMES.slice(),
    gatherCd: 0, msg: '', msgT: 0,
  };
  const furnace = { c: 4, r: 4 };
  let W = 0, H = 0, T = 0, OX = 0, OY = 0, dpr = 1;

  /* ---------- setup ---------- */
  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const center = (c, r) => ({ x: OX + (c + 0.5) * T, y: OY + (r + 0.5) * T });

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = cv.clientWidth, h = cv.clientHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    W = w; H = h; T = Math.min(W / COLS, H / ROWS); OX = (W - T * COLS) / 2; OY = (H - T * ROWS) / 2;
    for (const tent of S.tents) { const p = center(tent.c, tent.r); tent.p.x = p.x; tent.p.y = p.y; tent.p.tx = p.x; tent.p.ty = p.y; }
    if (!S.flakes.length) for (let i = 0; i < 260; i++) S.flakes.push({ x: rnd(0, 1), y: rnd(0, 1), z: rnd(0.4, 1) });
  }

  function addTent(c, r) {
    const name = S.names.length ? S.names.splice(Math.floor(Math.random() * S.names.length), 1)[0] : 'Stranger';
    const p = center(c, r);
    S.tents.push({ c, r, p: { name, trait: pick(PSV.TRAITS), x: p.x, y: p.y, tx: p.x, ty: p.y, cold: 0, wait: rnd(0, 2) } });
  }

  function say(text, secs) { S.msg = text; S.msgT = secs || 2.6; }

  /* ---------- input ---------- */
  cv.addEventListener('pointerdown', e => {
    const b = cv.getBoundingClientRect();
    const x = e.clientX - b.left, y = e.clientY - b.top;
    const c = Math.floor((x - OX) / T), r = Math.floor((y - OY) / T);
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return;
    if (c === furnace.c && r === furnace.r) {
      const secs = S.coal / Math.max(0.01, BURN[S.burn]);
      return say(S.coal > 0 ? `Furnace · ${['', 'Low', 'Steady', 'Overdrive'][S.burn]} · coal lasts ${Math.round(secs)}s` : 'The furnace is out. Send an expedition!');
    }
    const tent = S.tents.find(t => t.c === c && t.r === r);
    if (tent) {
      const st = status(tent.p);
      return say(`${tent.p.name} · ${tent.p.trait} · ${st.label}`);
    }
    if (S.tents.length >= 12) return say('The camp is full for now.');
    if (S.wood < 5) return say('Not enough wood (5). Send an expedition.');
    S.wood -= 5; addTent(c, r);
    const d = Math.hypot(c - furnace.c, r - furnace.r);
    say(d <= S.r ? `${S.tents[S.tents.length - 1].p.name} moves in. Warm, for now.` : `${S.tents[S.tents.length - 1].p.name} moves in… outside the heat.`);
    vibrate(12);
  });

  document.querySelectorAll('[data-burn]').forEach(b => b.addEventListener('click', () => setBurn(+b.dataset.burn)));
  function setBurn(n) {
    S.burn = n;
    document.querySelectorAll('[data-burn]').forEach(x => x.classList.toggle('on', +x.dataset.burn === n));
    vibrate(8);
  }
  gatherBtn.addEventListener('click', () => {
    if (S.gatherCd > 0 || S.storm) return;
    S.coal += 14; S.wood += 8; S.gatherCd = GATHER_CD;
    say('The haulers are back: +14 coal, +8 wood'); vibrate(15);
  });
  function vibrate(ms) { try { navigator.vibrate && navigator.vibrate(ms); } catch (e) { /* iPhones refuse it */ } }

  /* ---------- simulation ---------- */
  function outsideTemp() { return S.storm ? -42 : -20 - 6 * nightness(); }
  function nightness() { const f = (S.t % DAY) / DAY; return Math.max(0, Math.cos((f - 0.75) * Math.PI * 2)) ** 2; }
  function status(p) {
    if (p.cold < 0.12) return { label: 'Warm', col: '#ffb347' };
    if (p.cold < 0.45) return { label: 'Cold', col: '#cfe6ff' };
    if (p.cold < 0.8) return { label: 'Freezing', col: '#7fb8ff' };
    return { label: 'Frostbitten', col: '#5b8cff' };
  }

  function step(dt) {
    S.t += dt; S.cycle += dt;
    S.day = 1 + Math.floor(S.t / DAY);
    if (!S.storm && S.cycle >= CALM) { S.storm = true; S.cycle = 0; say('🌨️ The storm hits. The ring shrinks.', 3); vibrate([20, 40, 20]); }
    else if (S.storm && S.cycle >= STORM) { S.storm = false; S.cycle = 0; say('The storm passes. Count your people.', 3); }

    // Coal and the burn
    const use = BURN[S.burn] * dt;
    if (S.coal > 0) S.coal = Math.max(0, S.coal - use);
    if (S.burn === 3 && S.coal > 0) {
      S.strain += dt;
      if (S.strain > 18) { setBurn(2); S.strain = 0; say('⚠️ The furnace groans. Back to Steady before it cracks.', 3); }
    } else S.strain = Math.max(0, S.strain - dt * 0.6);
    let target = S.coal > 0 ? RADIUS[S.burn] : 0.6;
    if (S.storm) target = Math.max(0.6, target - 0.9);
    S.r += (target - S.r) * Math.min(1, dt * 1.6);

    S.gatherCd = Math.max(0, S.gatherCd - dt);
    S.msgT = Math.max(0, S.msgT - dt);

    // People
    const temp = outsideTemp();
    const fc = center(furnace.c, furnace.r);
    for (let i = S.tents.length - 1; i >= 0; i--) {
      const tent = S.tents[i], p = tent.p, home = center(tent.c, tent.r);
      const warm = Math.hypot(tent.c - furnace.c, tent.r - furnace.r) <= S.r + 0.25;
      tent.warm = warm;
      if (warm) p.cold = Math.max(0, p.cold - dt * 0.12);
      else p.cold = Math.min(1, p.cold + dt * (-temp / 20) * 0.022);
      if (p.cold >= 1) {
        S.marks.push({ x: home.x, y: home.y, t: 8 });
        S.tents.splice(i, 1);
        say(`💔 ${p.name} was lost to the cold.`, 3.5); vibrate([30, 60, 30]);
        continue;
      }
      // Wander: warm people walk toward the fire and back; cold ones huddle at home.
      p.wait -= dt;
      if (p.wait <= 0) {
        p.wait = rnd(1.5, 4);
        if (warm && !S.storm && Math.random() < 0.55) {
          const a = rnd(0, Math.PI * 2), d = T * rnd(0.7, Math.max(0.9, S.r * 0.8));
          p.tx = fc.x + Math.cos(a) * d; p.ty = fc.y + Math.sin(a) * d;
        } else { p.tx = home.x + rnd(-0.18, 0.18) * T; p.ty = home.y + T * 0.32; }
      }
      const spd = T * (warm ? 0.9 : 0.4) * dt;
      const dx = p.tx - p.x, dy = p.ty - p.y, dd = Math.hypot(dx, dy);
      if (dd > 1) { p.x += dx / dd * Math.min(spd, dd); p.y += dy / dd * Math.min(spd, dd); }
    }
    for (const m of S.marks) m.t -= dt;
    S.marks = S.marks.filter(m => m.t > 0);

    // Smoke from the chimney
    if (S.coal > 0 && Math.random() < dt * (1 + S.burn * 1.2)) S.smoke.push({ x: fc.x + T * 0.05, y: fc.y - T * 0.55, r: T * 0.07, a: 0.28 });
    for (const s of S.smoke) { s.y -= T * 0.5 * dt; s.x += T * (S.storm ? 0.9 : 0.2) * dt; s.r += T * 0.18 * dt; s.a -= dt * 0.16; }
    S.smoke = S.smoke.filter(s => s.a > 0);

    // Snow
    const wind = S.storm ? 0.32 : 0.04;
    for (const f of S.flakes) {
      f.y += dt * (0.05 + 0.09 * f.z) * (S.storm ? 2.6 : 1);
      f.x += dt * (wind * f.z + Math.sin((S.t + f.z * 9) * 1.3) * 0.01);
      if (f.y > 1.02) { f.y = -0.02; f.x = Math.random(); }
      if (f.x > 1.02) f.x = -0.02;
    }
  }

  /* ---------- rendering ---------- */
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const night = nightness();
    // Snow ground
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `hsl(214,32%,${70 - night * 18}%)`); g.addColorStop(1, `hsl(216,30%,${62 - night * 18}%)`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Drift texture: soft tiles
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const v = ((c * 73 + r * 151) % 17) / 17;
      ctx.fillStyle = `rgba(255,255,255,${0.03 + v * 0.05})`;
      ctx.beginPath(); ctx.ellipse(OX + (c + 0.5) * T, OY + (r + 0.6) * T, T * 0.42, T * 0.16, 0, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1;
    for (let i = 0; i <= COLS; i++) { ctx.beginPath(); ctx.moveTo(OX + i * T, OY); ctx.lineTo(OX + i * T, OY + ROWS * T); ctx.stroke(); }
    for (let i = 0; i <= ROWS; i++) { ctx.beginPath(); ctx.moveTo(OX, OY + i * T); ctx.lineTo(OX + COLS * T, OY + i * T); ctx.stroke(); }

    const fc = center(furnace.c, furnace.r), R = S.r * T;
    const flick = 1 + Math.sin(S.t * 9) * 0.015 + Math.sin(S.t * 23) * 0.01;

    // Frost outside the ring
    const fr = ctx.createRadialGradient(fc.x, fc.y, R * 0.9, fc.x, fc.y, Math.max(W, H));
    fr.addColorStop(0, 'rgba(40,80,150,0)'); fr.addColorStop(0.12, `rgba(40,80,150,${0.18 + night * 0.12})`); fr.addColorStop(1, `rgba(10,20,50,${0.45 + night * 0.2})`);
    ctx.fillStyle = fr; ctx.fillRect(0, 0, W, H);

    // Heat glow
    if (R > 1) {
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const hg = ctx.createRadialGradient(fc.x, fc.y, 0, fc.x, fc.y, R * 1.08 * flick);
      hg.addColorStop(0, 'rgba(255,150,60,.55)'); hg.addColorStop(0.55, 'rgba(255,110,40,.22)'); hg.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(fc.x, fc.y, R * 1.1, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      ctx.save(); ctx.setLineDash([6, 7]); ctx.lineDashOffset = -S.t * 8;
      ctx.strokeStyle = S.storm ? 'rgba(160,210,255,.8)' : 'rgba(255,200,130,.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(fc.x, fc.y, R, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
    }

    // Lost markers
    for (const m of S.marks) {
      ctx.globalAlpha = Math.min(1, m.t / 3);
      ctx.strokeStyle = '#dfe9f7'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(m.x, m.y - T * 0.25); ctx.lineTo(m.x, m.y + T * 0.2); ctx.moveTo(m.x - T * 0.12, m.y - T * 0.1); ctx.lineTo(m.x + T * 0.12, m.y - T * 0.1); ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Tents (back to front)
    const order = S.tents.slice().sort((a, b) => a.r - b.r);
    for (const tent of order) drawTent(tent);
    drawFurnace(fc);
    // People
    for (const tent of order) drawPerson(tent.p);

    // Smoke
    for (const s of S.smoke) { ctx.fillStyle = `rgba(90,100,120,${s.a})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }

    // Snowfall
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    S.flakes.forEach((f, i) => {
      if (!S.storm && i >= 90) return;
      const x = f.x * W, y = f.y * H, s = f.z * (S.storm ? 2.2 : 1.8);
      if (S.storm) { ctx.globalAlpha = 0.7; ctx.fillRect(x, y, s * 3, s * 0.8); }
      else { ctx.globalAlpha = 0.5 + f.z * 0.5; ctx.beginPath(); ctx.arc(x, y, s, 0, Math.PI * 2); ctx.fill(); }
    });
    ctx.globalAlpha = 1;
    if (S.storm) { ctx.fillStyle = 'rgba(225,238,255,.16)'; ctx.fillRect(0, 0, W, H); }
    if (night > 0.05) { ctx.fillStyle = `rgba(5,10,30,${night * 0.25})`; ctx.fillRect(0, 0, W, H); }
  }

  function drawTent(tent) {
    const { x, y } = center(tent.c, tent.r), s = T * 0.4, warm = tent.warm;
    ctx.fillStyle = 'rgba(0,0,0,.18)'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.62, s * 1.05, s * 0.28, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = warm ? '#b8642f' : '#5f7390';
    ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y + s * 0.6); ctx.lineTo(x - s, y + s * 0.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = warm ? '#d98a45' : '#7d91ad';
    ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s, y + s * 0.6); ctx.lineTo(x + s * 0.15, y + s * 0.6); ctx.closePath(); ctx.fill();
    // door
    ctx.fillStyle = warm ? `rgba(255,200,110,${0.75 + Math.sin(S.t * 7 + tent.c) * 0.15})` : '#2a3448';
    ctx.beginPath(); ctx.moveTo(x, y - s * 0.15); ctx.lineTo(x + s * 0.3, y + s * 0.6); ctx.lineTo(x - s * 0.3, y + s * 0.6); ctx.closePath(); ctx.fill();
    if (!warm) { // frost cap
      ctx.fillStyle = 'rgba(240,248,255,.9)';
      ctx.beginPath(); ctx.moveTo(x, y - s); ctx.lineTo(x + s * 0.35, y - s * 0.45); ctx.lineTo(x - s * 0.35, y - s * 0.45); ctx.closePath(); ctx.fill();
    }
  }

  function drawPerson(p) {
    const st = status(p), s = T * 0.13;
    const shiver = p.cold > 0.12 ? Math.sin(S.t * 40) * p.cold * 1.2 : 0;
    const x = p.x + shiver, y = p.y;
    ctx.fillStyle = 'rgba(0,0,0,.2)'; ctx.beginPath(); ctx.ellipse(x, y + s * 1.3, s * 0.9, s * 0.35, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2b3550'; ctx.beginPath(); ctx.roundRect(x - s * 0.7, y - s * 0.2, s * 1.4, s * 1.5, s * 0.5); ctx.fill();
    ctx.fillStyle = st.col; ctx.beginPath(); ctx.arc(x, y - s * 0.6, s * 0.62, 0, Math.PI * 2); ctx.fill();
    if (p.cold >= 0.45) { // cold breath
      ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.beginPath(); ctx.arc(x + s * 1.1, y - s * (0.9 + (S.t * 2 % 1)), s * 0.3, 0, Math.PI * 2); ctx.fill();
    }
  }

  function drawFurnace(fc) {
    const s = T * 0.5, x = fc.x, y = fc.y;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + s * 0.8, s * 1.15, s * 0.32, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2a3346';
    ctx.beginPath(); ctx.moveTo(x - s * 0.8, y + s * 0.8); ctx.lineTo(x - s * 0.62, y - s * 0.35); ctx.lineTo(x + s * 0.62, y - s * 0.35); ctx.lineTo(x + s * 0.8, y + s * 0.8); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3a4560'; ctx.fillRect(x - s * 0.22, y - s * 1.05, s * 0.44, s * 0.75); ctx.fillRect(x - s * 0.3, y - s * 1.12, s * 0.6, s * 0.16);
    ctx.fillRect(x - s * 0.9, y + s * 0.72, s * 1.8, s * 0.18);
    if (S.coal > 0) {
      const h = s * (0.45 + 0.12 * S.burn) * (1 + Math.sin(S.t * 13) * 0.08);
      const fg = ctx.createLinearGradient(0, y + s * 0.6, 0, y + s * 0.6 - h);
      fg.addColorStop(0, '#ff5a1f'); fg.addColorStop(0.6, '#ffb347'); fg.addColorStop(1, '#fff3c4');
      ctx.fillStyle = fg;
      ctx.beginPath(); ctx.moveTo(x - s * 0.3, y + s * 0.6);
      ctx.quadraticCurveTo(x - s * 0.34, y + s * 0.1, x + Math.sin(S.t * 6) * s * 0.06, y + s * 0.6 - h);
      ctx.quadraticCurveTo(x + s * 0.34, y + s * 0.1, x + s * 0.3, y + s * 0.6); ctx.closePath(); ctx.fill();
    } else {
      ctx.fillStyle = '#4b2a20'; ctx.fillRect(x - s * 0.3, y + s * 0.45, s * 0.6, s * 0.15);
    }
  }

  /* ---------- HUD ---------- */
  let hudT = 0;
  function updHud(dt) {
    hudT -= dt; if (hudT > 0) return; hudT = 0.15;
    hud.coal.textContent = Math.floor(S.coal);
    hud.coal.parentElement.classList.toggle('low', S.coal < 10);
    hud.wood.textContent = Math.floor(S.wood);
    hud.temp.textContent = Math.round(outsideTemp()) + '°';
    const warm = S.tents.filter(t => t.warm).length;
    hud.warm.textContent = `${warm}/${S.tents.length}`;
    let text, cls = '';
    if (S.msgT > 0) text = S.msg;
    else if (S.storm) { text = `🌨️ Storm · ${Math.ceil(STORM - S.cycle)}s`; cls = 'storm'; }
    else if (CALM - S.cycle <= FORECAST) { text = `⚠️ Storm in ${Math.ceil(CALM - S.cycle)}s · stock coal`; cls = 'storm'; }
    else if (S.coal <= 0) text = '🔥 The furnace is out!';
    else text = `Day ${S.day} · ${nightness() > 0.4 ? 'night' : 'calm'}`;
    banner.textContent = text; banner.className = 'banner ' + cls;
    gatherBtn.disabled = S.gatherCd > 0 || S.storm;
    gatherT.textContent = S.storm ? 'too dangerous' : S.gatherCd > 0 ? `back in ${Math.ceil(S.gatherCd)}s` : '+14 coal +8 wood';
  }

  /* ---------- loop ---------- */
  let last = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!document.hidden) { step(dt); draw(); updHud(dt); }
    requestAnimationFrame(frame);
  }

  resize();
  addTent(3, 3); addTent(5, 4); addTent(4, 6); addTent(7, 2);
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
  requestAnimationFrame(frame);
  PSV.toy = S; // for the console and tools
})();
