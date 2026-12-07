/* PocketSurvival: the world map in 3D. A snowfield around your town with forests, coal fields, elk herds and beasts
   (S.world from js/meta.js), and your marches moving out and back. Shares the renderer, camera and input of
   js/camp3d.js (PSV.view.setMode('world')); the helpers come from PSV.gfx. World tile (x, y) → scene (x - 20, y - 20). */
(function () {
  'use strict';
  const PSV = window.PSV, G = PSV.gfx, T = G.T, meta = PSV.meta, sim = PSV.sim;
  const C = meta.TOWN.x, S = () => sim.S;
  const sx = x => x - C, sz = y => y - C;
  const scene = new T.Scene();
  scene.background = new T.Color('#b9cde8');
  scene.fog = new T.Fog(scene.background, 22, 40);
  const hemi = new T.HemisphereLight('#dbe7ff', '#8193b5', 1.35); scene.add(hemi);
  const sun = new T.DirectionalLight('#ffe6c4', 1.8); sun.position.set(-6, 12, 4); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 });
  sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02; scene.add(sun, sun.target);

  // Ground: snow with frozen lakes and a darker ring of ridges at the edge of the known world.
  const ground = new T.Mesh(new T.PlaneGeometry(64, 64, 64, 64).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ color: '#ffffff', map: G.snowTex, roughness: 0.92 }));
  { const p = ground.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.max(Math.abs(x), Math.abs(z)); p.setY(i, Math.max(0, d - 19.5) * 0.9 * (0.6 + 0.4 * Math.sin(x * 0.7 + z * 0.5)) - 0.01); } ground.geometry.computeVertexNormals(); }
  ground.receiveShadow = true; scene.add(ground);
  let seed = 11; const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const lakeMat = new T.MeshStandardMaterial({ color: '#a9d2f0', roughness: 0.15, metalness: 0.1 });
  for (let i = 0; i < 6; i++) { const r = 1 + rnd() * 1.6, l = new T.Mesh(new T.CircleGeometry(r, 18).rotateX(-Math.PI / 2), lakeMat); l.scale.set(1, 1, 0.6 + rnd() * 0.5); l.position.set((rnd() - 0.5) * 34, 0.008, (rnd() - 0.5) * 34); if (Math.hypot(l.position.x, l.position.z) < 4) continue; l.receiveShadow = true; scene.add(l); }
  // Scattered trees and rocks (not on nodes)
  {
    const lists = G.geos.pines.map(() => []);
    for (let i = 0; i < 700; i++) {
      const x = (rnd() - 0.5) * 46, z = (rnd() - 0.5) * 46;
      if (Math.hypot(x, z) < 2.6) continue;
      lists[Math.floor(rnd() * lists.length)].push({ x, z, s: 0.35 + rnd() * 0.45, ry: rnd() * 6 });
    }
    lists.forEach((l, i) => G.instances(scene, G.geos.pines[i], l));
    const rocks = []; for (let i = 0; i < 90; i++) rocks.push({ x: (rnd() - 0.5) * 46, z: (rnd() - 0.5) * 46, y: 0.03, s: 0.3 + rnd() * 0.6, ry: rnd() * 6 });
    G.instances(scene, G.geos.rock, rocks);
  }
  // The town: a small furnace, cabins and tents, a glow and a fence.
  const town = new T.Group(); scene.add(town);
  {
    const f = G.MAKE.furnace(); f.scale.setScalar(0.9); town.add(f);
    [[-1.1, 0.2, 'cabin'], [0.9, -0.9, 'cabin'], [1.1, 0.7, 'tent'], [-0.6, -1.1, 'tent'], [-0.3, 1.2, 'hunters'], [1.3, -0.1, 'woodyard']].forEach(([x, z, t]) => { const b = G.MAKE[t](); b.scale.setScalar(0.6); b.position.set(x, 0, z); town.add(b); });
    const glow = new T.Mesh(new T.PlaneGeometry(6, 6).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ map: G.glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.55 }));
    glow.position.y = 0.02; town.add(glow);
    const posts = []; for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2; posts.push({ x: Math.cos(a) * 2.1, z: Math.sin(a) * 2.1, s: 1, ry: a }); }
    G.instances(town, G.geos.post, posts);
  }
  const fireLight = new T.PointLight('#ff8a3a', 4, 6, 1.2); fireLight.position.set(0, 1, 0); scene.add(fireLight);

  // Node models (merged, vertex-coloured, instanced per kind)
  const { merge, gBox, gCyl, gCone } = G;
  const SNOW = '#eef3f9';
  function animal(body, head, legs, s, extra) {
    const p = [[gBox(0.5, 0.24, 0.22, 0, 0.22), body], [gBox(0.2, 0.18, 0.17, 0.3, 0.34), head], [gBox(0.1, 0.07, 0.1, 0.42, 0.33), legs]];
    for (const [x, z] of [[-0.17, -0.07], [-0.17, 0.07], [0.17, -0.07], [0.17, 0.07]]) p.push([gBox(0.06, 0.22, 0.06, x, 0, z), legs]);
    p.push([gBox(0.05, 0.06, 0.04, 0.33, 0.45, -0.05), head], [gBox(0.05, 0.06, 0.04, 0.33, 0.45, 0.05), head]);
    if (extra) p.push(...extra);
    return merge(p.map(([g, c]) => [g.scale(s, s, s), c]));
  }
  const GEO = {
    wood: merge([[gCyl(0.06, 0.09, 0.3, 5, -0.25, 0, 0), '#5a3d27'], [gCone(0.42, 0.9, 7, -0.25, 0.25, 0), '#2b574b'], [gCone(0.26, 0.3, 7, -0.25, 0.85, 0), SNOW],
      [gCyl(0.05, 0.08, 0.25, 5, 0.3, 0, 0.2), '#5a3d27'], [gCone(0.34, 0.7, 7, 0.3, 0.2, 0.2), '#356b5a'], [gCone(0.2, 0.24, 7, 0.3, 0.68, 0.2), SNOW],
      [gCyl(0.05, 0.08, 0.25, 5, 0.15, 0, -0.35), '#5a3d27'], [gCone(0.3, 0.62, 7, 0.15, 0.2, -0.35), '#2a5249'], [gBox(0.4, 0.1, 0.1, -0.1, 0.05, 0.45).rotateY(0.4), '#7a5232']]),
    coal: merge([[new T.DodecahedronGeometry(0.42, 0).scale(1, 0.6, 1).translate(0, 0.18, 0), '#2a2e37'], [new T.DodecahedronGeometry(0.26, 0).translate(0.36, 0.14, 0.2), '#1d2027'],
      [new T.DodecahedronGeometry(0.22, 0).translate(-0.33, 0.12, 0.25), '#22252c'], [new T.DodecahedronGeometry(0.3, 0).scale(1, 0.35, 1).translate(0, 0.38, 0), SNOW], [gBox(0.06, 0.4, 0.06, 0.45, 0, -0.25), '#6b4a30'], [gBox(0.18, 0.12, 0.02, 0.45, 0.32, -0.24), '#c9a46a']]),
    food: merge([...[[0, 0, '#8a6444'], [0.45, 0.35, '#7a5a3e']].flatMap(([x, z, c]) => [[gBox(0.42, 0.2, 0.18, x, 0.22, z), c], [gBox(0.14, 0.16, 0.12, x + 0.24, 0.36, z), c], [gBox(0.05, 0.22, 0.05, x - 0.15, 0, z - 0.06), '#5a3d27'], [gBox(0.05, 0.22, 0.05, x + 0.15, 0, z + 0.06), '#5a3d27'], [gBox(0.05, 0.22, 0.05, x - 0.15, 0, z + 0.06), '#5a3d27'], [gBox(0.05, 0.22, 0.05, x + 0.15, 0, z - 0.06), '#5a3d27'], [gBox(0.02, 0.18, 0.18, x + 0.24, 0.5, z).rotateX(0.2), '#e8dcc0']])]),
    'Snow wolf': animal('#c9d3e0', '#e6ecf3', '#8d97a8', 1.1, [[gBox(0.22, 0.06, 0.06, -0.33, 0.33).rotateZ(0.5), '#c9d3e0']]),
    'Ice bear': animal('#eef3f9', '#f6f9fc', '#cbd6e4', 1.55),
    'Frost boar': animal('#6b4a3a', '#7a5545', '#3d2a20', 1.2, [[gBox(0.03, 0.08, 0.03, 0.44, 0.3, -0.06), '#f3ead8'], [gBox(0.03, 0.08, 0.03, 0.44, 0.3, 0.06), '#f3ead8']]),
    'Tundra lynx': animal('#c9a46a', '#d8b87e', '#8a6a3e', 1.0, [[gBox(0.03, 0.08, 0.03, 0.33, 0.5, -0.05), '#3d2a20'], [gBox(0.03, 0.08, 0.03, 0.33, 0.5, 0.05), '#3d2a20']]),
  };
  const nodeGroup = new T.Group(); scene.add(nodeGroup);
  let nodeKey = '';
  function syncNodes() {
    const st = S(), key = st.world.nodes.map(n => n.id).join(',');
    if (key === nodeKey) return; nodeKey = key;
    nodeGroup.clear();
    const lists = {};
    for (const n of st.world.nodes) { const k = n.kind === 'beast' ? n.name : n.kind; (lists[k] = lists[k] || []).push({ x: sx(n.x), z: sz(n.y), s: n.kind === 'beast' ? 0.9 + n.lv * 0.05 : 1, ry: (n.id * 1.7) % 6.28 }); }
    for (const k in lists) G.instances(nodeGroup, GEO[k], lists[k]);
  }
  // Beast halos so they read at a glance
  const ringGeo = new T.RingGeometry(0.55, 0.66, 28).rotateX(-Math.PI / 2);
  const selRing = new T.Mesh(ringGeo, new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false })); selRing.visible = false; selRing.position.y = 0.03; scene.add(selRing);
  let selected = null;

  // Marches: a dashed line from town and a little sledge with a banner
  const marchViews = new Map();
  const sledGeo = merge([[gBox(0.36, 0.06, 0.2, 0, 0.06), '#7a5535'], [gBox(0.42, 0.03, 0.03, 0, 0.01, -0.09), '#3d4964'], [gBox(0.42, 0.03, 0.03, 0, 0.01, 0.09), '#3d4964'], [gBox(0.18, 0.14, 0.16, -0.05, 0.12), '#34466a'], [gCyl(0.012, 0.012, 0.5, 4, 0.12, 0.1, 0), '#3d2a20'], [gBox(0.16, 0.1, 0.01, 0.2, 0.48, 0), '#ff8a3a']]);
  const guardGeo = merge([[gCyl(0.05, 0.06, 0.16, 6, 0, 0.02), '#34466a'], [new T.SphereGeometry(0.045, 6, 5).translate(0, 0.22, 0), '#f0c8a2'], [gCone(0.06, 0.06, 6, 0, 0.25), '#b8462f']]);
  const sledMat = G.vcMat;
  function marchView(m) {
    let v = marchViews.get(m.id);
    if (!v) {
      const pts = [new T.Vector3(0, 0.05, 0), new T.Vector3(sx(m.x), 0.05, sz(m.y))];
      const line = new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineDashedMaterial({ color: m.kind === 'beast' ? '#ff6a6a' : '#7dffa8', dashSize: 0.25, gapSize: 0.18, transparent: true, opacity: 0.9 }));
      line.computeLineDistances(); scene.add(line);
      const g = new T.Group(), sled = new T.Mesh(sledGeo, sledMat); sled.castShadow = true; g.add(sled);
      for (let i = 0; i < 3; i++) { const gd = new T.Mesh(guardGeo, sledMat); gd.position.set(-0.3 - i * 0.18, 0, (i % 2 ? 0.1 : -0.1)); gd.castShadow = true; g.add(gd); }
      scene.add(g); v = { line, g }; marchViews.set(m.id, v);
    }
    return v;
  }
  function pos(m, t) {
    const k = Math.max(0, Math.min(1, (t - m.start) / Math.max(1, m.end - m.start)));
    if (m.phase === 'out') return { k, x: m.x * k + C * (1 - k), y: m.y * k + C * (1 - k), dir: 1 };
    if (m.phase === 'gather') return { k, x: m.x - 0.5, y: m.y + 0.4, dir: 0 };
    return { k, x: C * k + m.x * (1 - k), y: C * k + m.y * (1 - k), dir: -1 };
  }

  let clock = 0;
  function draw(dt) {
    const st = S(); if (!st) return;
    clock += dt;
    syncNodes();
    const night = sim.nightness(), t = PSV.now();
    hemi.intensity = 1.35 - night * 0.8; sun.intensity = 1.8 - night * 1.3;
    scene.background.set(night > 0.5 ? '#26324d' : '#b9cde8'); scene.fog.color.copy(scene.background);
    fireLight.intensity = (3 + night * 4) * (1 + Math.sin(clock * 9) * 0.05);
    const tg = G.target(); sun.position.set(tg.x - 6, 12, tg.z + 4); sun.target.position.set(tg.x, 0, tg.z);
    const fl = town.children[0].userData; if (fl.flames) fl.flames.forEach((f, i) => { f.scale.y = 0.9 + Math.sin(clock * (11 + i * 4)) * 0.15; });
    if (fl.halos) fl.halos.forEach(h => { h.visible = true; h.material.opacity = 0.2 + night * 0.6; });
    const seen = new Set();
    for (const m of st.world.marches) {
      seen.add(m.id); const v = marchView(m), p = pos(m, t);
      v.g.position.set(sx(p.x), 0, sz(p.y));
      v.g.rotation.y = p.dir === 0 ? 0 : Math.atan2(-(m.y - C) * p.dir, (m.x - C) * p.dir);
      v.line.material.dashOffset = -clock * 0.6 * (p.dir || 1);
      v.line.visible = m.phase !== 'gather';
    }
    for (const [id, v] of marchViews) if (!seen.has(id)) { scene.remove(v.line, v.g); marchViews.delete(id); }
    if (selected) { const n = meta.nodeById(selected); if (n) { selRing.visible = true; selRing.position.set(sx(n.x), 0.03, sz(n.y)); selRing.scale.setScalar(1 + Math.sin(clock * 5) * 0.06); } else { selected = null; selRing.visible = false; } } else selRing.visible = false;
  }
  function tap(x, z) {
    const wxp = x + C, wyp = z + C, st = S();
    if (Math.hypot(x, z) < 1.6) return PSV.hud.worldTap({ town: true });
    let best = null, bd = 0.9;
    for (const n of st.world.nodes) { const d = Math.hypot(n.x - wxp, n.y - wyp); if (d < bd) { bd = d; best = n; } }
    selected = best ? best.id : null;
    PSV.hud.worldTap(best ? { node: best } : { empty: true });
  }
  PSV.world3d = {
    scene, draw, tap, pos,
    select(id) { selected = id; },
    at(x, y, h) { return PSV.view.atWorld(sx(x), h || 0, sz(y)); },
    focusOn(x, y) { PSV.view.focusWorld(sx(x), sz(y)); },
  };
})();
