/* PocketSurvival: the Chief, the one you walk. Tap the snow and the Chief walks there (around buildings), the camera
   following; tap a building and the Chief heads over to it. Supplies turn up around the town: walk over them to
   pick them up. 3D view only; position and supplies are in the save (S.chief, S.drops). */
(function () {
  'use strict';
  const PSV = window.PSV, sim = PSV.sim, G = PSV.gfx, T = G.T, M = G.M, view = PSV.view, scene = view.scene;
  const HALF = sim.COLS / 2, wx = x => x - HALF, wz = y => y - HALF, LO = 0.25, HI = sim.COLS - 0.25, SPEED = 2.7;
  const mesh = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x || 0, y || 0, z || 0); o.castShadow = true; return o; };

  /* ---------- the model: red coat, fur hat, cape, a torch ---------- */
  const g = new T.Group(), body = new T.Group(); g.add(body);
  const coat = M('#c0392b'), fur = M('#f3ead8'), dark = M('#2a2f3d'), skin = M('#f0c8a2', { flatShading: false }), gold = M('#ffd27a', { metalness: 0.6, roughness: 0.35 });
  const legGeo = new T.BoxGeometry(0.05, 0.15, 0.06); legGeo.translate(0, -0.075, 0);
  const armGeo = new T.CapsuleGeometry(0.026, 0.1, 2, 5); armGeo.translate(0, -0.065, 0);
  const legs = [-1, 1].map(s => mesh(legGeo, dark, s * 0.036, 0.16, 0));
  const arms = [-1, 1].map(s => { const a = mesh(armGeo, coat, s * 0.1, 0.31, 0); a.rotation.z = s * 0.15; return a; });
  const cape = mesh(new T.BoxGeometry(0.15, 0.19, 0.015).translate(0, -0.095, 0), M('#2f5fa8'), 0, 0.35, -0.09); cape.rotation.x = 0.15;
  const torch = new T.Group(); torch.add(mesh(new T.CylinderGeometry(0.012, 0.012, 0.2, 5), M('#6b4a2e'), 0, 0, 0));
  const flame = new T.Mesh(new T.ConeGeometry(0.035, 0.1, 6), new T.MeshBasicMaterial({ color: '#ffb347' })); flame.position.y = 0.14; torch.add(flame);
  const glow = G.halo(1.3, '#ff9a4a', 0.8); glow.position.y = 0.16; torch.add(glow);
  torch.position.set(0.02, -0.14, 0.05); arms[1].add(torch);
  body.add(...legs, ...arms, cape,
    mesh(new T.CapsuleGeometry(0.085, 0.12, 3, 8), coat, 0, 0.25, 0),
    mesh(new T.BoxGeometry(0.19, 0.03, 0.15), gold, 0, 0.2, 0),
    mesh(new T.TorusGeometry(0.07, 0.03, 6, 12).rotateX(Math.PI / 2), fur, 0, 0.35, 0),
    mesh(new T.SphereGeometry(0.066, 12, 9), skin, 0, 0.425, 0.008),
    mesh(new T.SphereGeometry(0.075, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), M('#5a3d27'), 0, 0.44, 0),
    mesh(new T.TorusGeometry(0.07, 0.022, 6, 12).rotateX(Math.PI / 2), fur, 0, 0.445, 0),
    mesh(new T.OctahedronGeometry(0.022), gold, 0, 0.47, 0.07));
  body.scale.setScalar(2.1);
  const ring = new T.Mesh(new T.RingGeometry(0.3, 0.38, 28), new T.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.85, depthWrite: false }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; g.add(ring);
  scene.add(g);
  const dest = new T.Mesh(new T.RingGeometry(0.2, 0.27, 24), new T.MeshBasicMaterial({ color: '#5dff8a', transparent: true, opacity: 0.9, depthWrite: false }));
  dest.rotation.x = -Math.PI / 2; dest.position.y = 0.035; dest.visible = false; scene.add(dest);

  /* ---------- supplies on the ground ---------- */
  const KIND = {
    wood: () => { const o = new T.Group(), m = M('#8a5a36'); for (let i = 0; i < 3; i++) { const l = mesh(new T.CylinderGeometry(0.05, 0.05, 0.3, 7).rotateZ(Math.PI / 2), m, 0, 0.05 + (i === 2 ? 0.085 : 0), i === 2 ? 0 : (i - 0.5) * 0.11); o.add(l); } return o; },
    coal: () => { const o = new T.Group(), m = M('#23262e', { roughness: 0.5 }); for (let i = 0; i < 5; i++) o.add(mesh(new T.DodecahedronGeometry(0.07, 0), m, Math.cos(i * 1.3) * 0.09, 0.06 + (i === 4 ? 0.08 : 0), Math.sin(i * 1.3) * 0.09)); return o; },
    food: () => { const o = new T.Group(); o.add(mesh(new T.SphereGeometry(0.12, 9, 7).scale(1, 0.85, 1), M('#d8b98a'), 0, 0.1, 0), mesh(new T.CylinderGeometry(0.03, 0.05, 0.06, 6), M('#b89868'), 0, 0.21, 0)); return o; },
    chest1: () => { const o = new T.Group(); o.add(mesh(new T.BoxGeometry(0.26, 0.17, 0.18), M('#8a5a36'), 0, 0.085, 0), mesh(new T.BoxGeometry(0.27, 0.04, 0.19), gold, 0, 0.15, 0), mesh(new T.BoxGeometry(0.05, 0.07, 0.02), gold, 0, 0.11, 0.095)); return o; },
    gems: () => { const o = new T.Group(); o.add(mesh(new T.OctahedronGeometry(0.11), new T.MeshStandardMaterial({ color: '#b07cff', emissive: '#6a3ad0', roughness: 0.2 }), 0, 0.2, 0)); return o; },
    speed1: () => { const o = new T.Group(); o.add(mesh(new T.CylinderGeometry(0.1, 0.1, 0.04, 14).rotateX(Math.PI / 2), M('#e9edf2'), 0, 0.17, 0), mesh(new T.TorusGeometry(0.1, 0.02, 6, 16), gold, 0, 0.17, 0)); return o; },
  };
  const GLOW = { wood: '#ffd27a', coal: '#9fd3ff', food: '#ffd27a', chest1: '#ffe08f', gems: '#c9a0ff', speed1: '#9fffc0' };
  const dviews = new Map();
  function spawn() {
    const S = sim.S;
    for (let tries = 0; tries < 30; tries++) {
      const x = 0.8 + Math.random() * (sim.COLS - 1.6), y = 0.8 + Math.random() * (sim.ROWS - 1.6);
      if (sim.buildingAt(Math.floor(x), Math.floor(y)) || Math.hypot(x - S.chief.x, y - S.chief.y) < 2 || S.drops.some(d => Math.hypot(d.x - x, d.y - y) < 1.2)) continue;
      const r = Math.random(), kind = r < 0.06 ? 'chest1' : r < 0.12 ? 'gems' : r < 0.18 ? 'speed1' : ['wood', 'coal', 'food'][Math.floor(Math.random() * 3)];
      const n = kind === 'chest1' || kind === 'speed1' ? 1 : kind === 'gems' ? 3 + Math.floor(Math.random() * 3) : 6 + Math.floor(Math.random() * 8) + sim.S.level;
      S.drops.push({ id: S.dropN = (S.dropN || 0) + 1, kind, n, x, y }); return;
    }
  }
  function pickUp(d) {
    const S = sim.S; S.drops.splice(S.drops.indexOf(d), 1);
    PSV.meta.grant({ [d.kind]: d.n }, null, true);
    PSV.ui.vibrate(10);
    PSV.ui.toast(`+${d.n} ${PSV.ITEMS[d.kind].name.toLowerCase()}`, 1.6);
  }

  /* ---------- finding a way around buildings ---------- */
  const free = (c, r) => c >= 0 && r >= 0 && c < sim.COLS && r < sim.ROWS && !sim.buildingAt(c, r);
  function route(fx, fy, tx, ty) {
    const sc = Math.floor(fx), sr = Math.floor(fy); let gc = Math.floor(tx), gr = Math.floor(ty), exact = true;
    if (!free(gc, gr)) {                                  // a building: stop at the nearest free tile beside it
      let best = null, bd = 1e9;
      for (let dc = -1; dc <= 1; dc++) for (let dr = -1; dr <= 1; dr++) if (free(gc + dc, gr + dr)) { const d = Math.hypot(gc + dc - sc, gr + dr - sr) - (dr === 1 && !dc ? 0.8 : 0); if (d < bd) { bd = d; best = [gc + dc, gr + dr]; } }
      if (!best) return null; [gc, gr] = best; exact = false;
    }
    const W = sim.COLS, key = (c, r) => r * W + c, prev = new Map([[key(sc, sr), -1]]), q = [[sc, sr]];
    while (q.length) {
      const [c, r] = q.shift(); if (c === gc && r === gr) break;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nc = c + dc, nr = r + dr;
        if (prev.has(key(nc, nr)) || !free(nc, nr) || (dc && dr && (!free(c + dc, r) || !free(c, r + dr)))) continue;
        prev.set(key(nc, nr), key(c, r)); q.push([nc, nr]);
      }
    }
    if (!prev.has(key(gc, gr))) return null;
    const pts = [];
    for (let k = key(gc, gr); k !== -1 && k !== key(sc, sr); k = prev.get(k)) pts.unshift({ x: (k % W) + 0.5, y: Math.floor(k / W) + 0.5 });
    if (exact) { if (pts.length) pts.pop(); pts.push({ x: tx, y: ty }); }
    return pts;
  }

  let path = [], follow = false, phase = 0, moving = false, spawnT = 4, face = 0.8;
  document.getElementById('view').addEventListener('pointerdown', () => { follow = false; });
  function walkTo(x, y, quiet) {
    const S = sim.S; if (!S || !S.chief) return false;
    x = Math.max(LO, Math.min(HI, x)); y = Math.max(LO, Math.min(HI, y));
    const d = S.drops.find(o => Math.hypot(o.x - x, o.y - y) < 0.6); if (d) { x = d.x; y = d.y; }
    const p = route(S.chief.x, S.chief.y, x, y); if (!p || !p.length) return false;
    path = p; follow = !quiet;
    const end = p[p.length - 1]; dest.position.set(wx(end.x), 0.035, wz(end.y)); dest.visible = true;
    return true;
  }
  function ensure() {
    const S = sim.S;
    if (!S.chief) S.chief = { x: sim.FC + 0.5, y: sim.FR + 2.6 };
    if (!S.drops) { S.drops = []; for (let i = 0; i < 4; i++) spawn(); }
  }
  sim.on('new', () => { path = []; dest.visible = false; }); sim.on('load', () => { path = []; dest.visible = false; });

  function frame(dt, t, onTitle) {
    const S = sim.S; if (!S) return; ensure();
    const c = S.chief;
    moving = false;
    if (path.length && !onTitle) {
      let step = SPEED * dt;
      while (path.length && step > 0) {
        const n = path[0], dx = n.x - c.x, dy = n.y - c.y, dd = Math.hypot(dx, dy);
        if (dd <= step) { c.x = n.x; c.y = n.y; step -= dd; path.shift(); }
        else { c.x += dx / dd * step; c.y += dy / dd * step; face = Math.atan2(dx, dy); step = 0; }
        moving = true;
      }
      if (!path.length) dest.visible = false;
      if (follow && view.mode === 'camp') view.focus(c.x - 0.5, c.y - 0.5, 1.5);
    }
    if (moving) phase += dt * 12;
    const sw = moving ? Math.sin(phase) * 0.7 : 0;
    legs[0].rotation.x = sw; legs[1].rotation.x = -sw; arms[0].rotation.x = -sw * 0.8; arms[1].rotation.x = -1.1 + (moving ? sw * 0.15 : Math.sin(t * 2) * 0.04);
    cape.rotation.x = 0.15 + (moving ? 0.18 + Math.sin(phase * 0.5) * 0.08 : Math.sin(t * 1.5) * 0.04);
    g.position.set(wx(c.x), moving ? Math.abs(Math.sin(phase)) * 0.04 : 0, wz(c.y));
    let da = face - body.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); body.rotation.y += da * Math.min(1, dt * 12);
    flame.scale.setScalar(0.85 + Math.sin(t * 17) * 0.15); glow.material.opacity = 0.35 + sim.nightness() * 0.5 + Math.sin(t * 13) * 0.05;
    ring.material.opacity = 0.55 + Math.sin(t * 3) * 0.25; ring.scale.setScalar(1 + Math.sin(t * 3) * 0.05);
    if (dest.visible) { dest.scale.setScalar(1 + Math.sin(t * 8) * 0.15); dest.rotation.z = t; }
    // supplies
    if (!onTitle && (spawnT -= dt) <= 0) { spawnT = 14 + Math.random() * 10; if (S.drops.length < 5) spawn(); }
    const seen = new Set();
    for (const d of S.drops.slice()) {
      if (!onTitle && Math.hypot(d.x - c.x, d.y - c.y) < 0.55) { pickUp(d); continue; }
      seen.add(d.id);
      let v = dviews.get(d.id);
      if (!v) { v = new T.Group(); const m = KIND[d.kind](); v.add(m); const h = G.halo(1.1, GLOW[d.kind], 0.9); h.position.y = 0.15; v.add(h); v.userData = { m, h, born: 0 }; v.position.set(wx(d.x), 0, wz(d.y)); scene.add(v); dviews.set(d.id, v); }
      const u = v.userData; u.born = Math.min(1, u.born + dt * 3);
      u.m.position.y = 0.06 + Math.sin(t * 2.5 + d.id) * 0.04; u.m.rotation.y = t * 0.9 + d.id; u.m.scale.setScalar(u.born * 1.25);
      u.h.material.opacity = 0.45 + Math.sin(t * 4 + d.id) * 0.2;
    }
    for (const [id, v] of dviews) if (!seen.has(id)) { scene.remove(v); dviews.delete(id); }
  }

  PSV.chief = { walkTo, frame, get moving() { return moving; } };
})();
