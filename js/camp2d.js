/* PocketSurvival: the 2D fallback view (top-down Canvas 2D), used when WebGL or three.js is missing, or with ?2d.
   Same sim, same taps; simpler pictures. The 3D view is js/camp3d.js. */
(function () {
  'use strict';
  const PSV = window.PSV, sim = PSV.sim, BD = PSV.BUILD;
  const cv = document.getElementById('view');
  const ctx = cv.getContext('2d');
  const COLS = sim.COLS, ROWS = sim.ROWS;
  let W = 0, H = 0, T = 0, OX = 0, OY = 0, dpr = 1, placing = null, selected = null, clock = 0, ghost = null;
  const flakes = [];
  for (let i = 0; i < 260; i++) flakes.push({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random() * 0.6 });

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    T = Math.min(W / (COLS + 0.6), (H - 230) / (COLS + 0.6)); OX = (W - T * COLS) / 2; OY = Math.max(130, (H - T * ROWS) / 2);
  }
  cv.addEventListener('pointerup', e => {
    const b = cv.getBoundingClientRect();
    PSV.ui.tileTap(Math.floor((e.clientX - b.left - OX) / T), Math.floor((e.clientY - b.top - OY) / T));
  });

  function draw(dt) {
    const S = sim.S; if (!S) return;
    clock += dt;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const night = sim.nightness(), storm = sim.stormNow();
    ctx.fillStyle = `hsl(214,30%,${64 - night * 30}%)`; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,.08)';
    for (let i = 0; i <= COLS; i++) { ctx.beginPath(); ctx.moveTo(OX + i * T, OY); ctx.lineTo(OX + i * T, OY + ROWS * T); ctx.stroke(); ctx.beginPath(); ctx.moveTo(OX, OY + i * T); ctx.lineTo(OX + COLS * T, OY + i * T); ctx.stroke(); }
    // Heat
    ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (const h of sim.heatSources()) {
      const x = OX + h.x * T, y = OY + h.y * T, R = h.r * T;
      const g = ctx.createRadialGradient(x, y, 0, x, y, R * 1.1);
      g.addColorStop(0, `rgba(255,150,60,${S.coal > 0 ? 0.5 : 0.1})`); g.addColorStop(1, 'rgba(255,90,30,0)');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R * 1.1, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
    ctx.setLineDash([6, 7]); ctx.lineWidth = 2; ctx.strokeStyle = storm ? 'rgba(160,210,255,.8)' : 'rgba(255,200,130,.85)';
    for (const h of sim.heatSources()) { ctx.beginPath(); ctx.arc(OX + h.x * T, OY + h.y * T, h.r * T, 0, Math.PI * 2); ctx.stroke(); }
    ctx.setLineDash([]);
    // Seams
    for (const s of S.seams) { ctx.fillStyle = '#2e333d'; ctx.beginPath(); ctx.arc(OX + (s.c + 0.5) * T, OY + (s.r + 0.5) * T, T * 0.36, 0, Math.PI * 2); ctx.fill(); }
    // Placement
    if (placing) for (let c = 0; c < COLS; c++) for (let r = 0; r < ROWS; r++) {
      const why = sim.canBuild(placing, c, r, ghost && ghost.id);
      if (!why) { ctx.fillStyle = BD[placing].seam || sim.feltAt(c + 0.5, r + 0.5) >= -5 ? 'rgba(93,255,138,.4)' : 'rgba(127,196,255,.35)'; ctx.fillRect(OX + c * T + 2, OY + r * T + 2, T - 4, T - 4); }
    }
    // Buildings
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = `${Math.round(T * 0.55)}px system-ui`;
    for (const b of S.buildings) {
      if (ghost && ghost.id === b.id) continue;
      const x = OX + (b.c + 0.5) * T, y = OY + (b.r + 0.5) * T, warm = sim.feltAt(b.c + 0.5, b.r + 0.5) >= -5;
      ctx.fillStyle = b.type === 'furnace' ? '#2a3346' : warm ? 'rgba(90,60,40,.85)' : 'rgba(70,90,120,.85)';
      ctx.beginPath(); ctx.roundRect(x - T * 0.42, y - T * 0.42, T * 0.84, T * 0.84, T * 0.16); ctx.fill();
      ctx.fillText(BD[b.type].icon, x, y + 1);
    }
    if (ghost) {
      const x = OX + (ghost.c + 0.5) * T, y = OY + (ghost.r + 0.5) * T;
      ctx.fillStyle = ghost.ok ? (ghost.cold ? 'rgba(127,196,255,.55)' : 'rgba(93,255,138,.55)') : 'rgba(255,90,107,.55)';
      ctx.beginPath(); ctx.roundRect(x - T * 0.46, y - T * 0.46, T * 0.92, T * 0.92, T * 0.16); ctx.fill();
      ctx.globalAlpha = 0.85; ctx.fillText(BD[ghost.type].icon, x, y + 1 - Math.abs(Math.sin(clock * 3)) * 3); ctx.globalAlpha = 1;
    }
    if (selected) { ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(OX + selected.c * T + 1, OY + selected.r * T + 1, T - 2, T - 2); }
    // People
    for (const p of S.people) {
      if (p.away > 0) continue;
      ctx.fillStyle = '#1d2538'; ctx.beginPath(); ctx.arc(OX + p.x * T, OY + p.y * T, T * 0.13, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = sim.status(p).col; ctx.beginPath(); ctx.arc(OX + p.x * T, OY + p.y * T - T * 0.08, T * 0.08, 0, Math.PI * 2); ctx.fill();
    }
    // Snow
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    const n = storm ? flakes.length : 100;
    for (let i = 0; i < n; i++) {
      const f = flakes[i];
      f.y += dt * (0.05 + 0.09 * f.z) * (storm ? 2.6 : 1); f.x += dt * (storm ? 0.3 : 0.02) * f.z;
      if (f.y > 1) { f.y = 0; f.x = Math.random(); } if (f.x > 1) f.x = 0;
      ctx.fillRect(f.x * W, f.y * H, 2 * f.z, 2 * f.z);
    }
    if (storm) { ctx.fillStyle = storm.whiteout ? 'rgba(235,242,250,.3)' : 'rgba(225,238,255,.15)'; ctx.fillRect(0, 0, W, H); }
  }

  resize();
  window.addEventListener('resize', resize);
  PSV.view = { kind: '2d', draw, setPlacing(t) { placing = t; }, setGhost(g) { ghost = g; }, focus() {}, select(t) { selected = t; },
    project(c, r) { return this.at(c + 0.5, r + 0.5, 0); },
    at(x, y, h) { const b = cv.getBoundingClientRect(); return { x: b.left + OX + x * T, y: b.top + OY + y * T - (h || 0) * T * 0.45 }; },
    zoom: 1, mode: 'camp', setMode() {}, reset() { ghost = null; } };
})();
