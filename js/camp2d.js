/* PocketSurvival: the 2D fallback view of the camp (top-down Canvas 2D), used when WebGL or three.js is missing.
   The 3D view is js/camp3d.js; both draw the same sim (js/sim.js). */
(function () {
  'use strict';
  const PSV = window.PSV, sim = PSV.sim, S = sim.S, COLS = sim.COLS, ROWS = sim.ROWS, furnace = sim.furnace;
  const cv = document.getElementById('toy');
  const ctx = cv.getContext('2d');
  let W = 0, H = 0, T = 0, OX = 0, OY = 0, dpr = 1;
  const flakes = [], smoke = [];
  const rnd = (a, b) => a + Math.random() * (b - a);
  const center = (c, r) => ({ x: OX + (c + 0.5) * T, y: OY + (r + 0.5) * T });
  const nightness = sim.nightness, status = sim.status;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    T = Math.min(W / COLS, H / ROWS); OX = (W - T * COLS) / 2; OY = (H - T * ROWS) / 2;
  }
  for (let i = 0; i < 260; i++) flakes.push({ x: rnd(0, 1), y: rnd(0, 1), z: rnd(0.4, 1) });

  cv.addEventListener('pointerdown', e => {
    const b = cv.getBoundingClientRect();
    sim.tap(Math.floor((e.clientX - b.left - OX) / T), Math.floor((e.clientY - b.top - OY) / T));
  });

  function fx(dt) {
    const fc = center(furnace.c, furnace.r);
    if (S.coal > 0 && Math.random() < dt * (1 + S.burn * 1.2)) smoke.push({ x: fc.x + T * 0.05, y: fc.y - T * 0.55, r: T * 0.07, a: 0.28 });
    for (const s of smoke) { s.y -= T * 0.5 * dt; s.x += T * (S.storm ? 0.9 : 0.2) * dt; s.r += T * 0.18 * dt; s.a -= dt * 0.16; }
    for (let i = smoke.length - 1; i >= 0; i--) if (smoke[i].a <= 0) smoke.splice(i, 1);
    const wind = S.storm ? 0.32 : 0.04;
    for (const f of flakes) {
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
    for (const m0 of S.marks) {
      const m = { x: OX + m0.x * T, y: OY + m0.y * T, t: m0.t };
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
    for (const s of smoke) { ctx.fillStyle = `rgba(90,100,120,${s.a})`; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }

    // Snowfall
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    flakes.forEach((f, i) => {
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
    const x = OX + p.x * T + shiver, y = OY + (p.y - 0.3) * T;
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

  resize();
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
  PSV.view = { kind: '2d', draw(dt) { fx(dt); draw(); } };
})();
