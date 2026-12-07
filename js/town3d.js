/* PocketSurvival: the town in 3D. three.js r159 (window.THREE), an orthographic camera at an isometric angle, and a
   bright cartoon look: toon shading with soft three-step light, chunky buildings with saturated roofs and snow caps,
   cobbled roads where people walk, a stone wall, a forest. Models are built in code, merged into one vertex-coloured
   mesh each (animated parts stay separate). Drag to pan (it glides), pinch or wheel to zoom, tap to act.
   Tile (c, r) of js/town.js maps to world x = c + 0.5 - 8.5, z = r + 0.5 - 8.5. ?hq keeps full resolution. */
(function () {
  'use strict';
  const T = window.THREE, PSV = window.PSV, sim = PSV.sim, BD = PSV.BUILD;
  const cv = document.getElementById('view');
  const HALF = sim.COLS / 2;
  const wx = x => x - HALF, wz = y => y - HALF;
  const lerp = (a, b, k) => a + (b - a) * k;
  const S = () => sim.S;
  const HQ = /[?&]hq\b/.test(location.search);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  /* ---------- renderer, scene, camera ---------- */
  const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.12;
  renderer.outputColorSpace = T.SRGBColorSpace;
  const scene = new T.Scene();
  const skyDay = new T.Color('#bfe0ff'), skyNight = new T.Color('#1a2a4f');
  scene.background = skyDay.clone();
  scene.fog = new T.Fog(scene.background, 30, 55);
  const cam = new T.OrthographicCamera(-6, 6, 6, -6, 0.1, 120);
  const YAW = Math.PI / 4, PITCH = 0.66;
  const OFF = new T.Vector3(Math.sin(YAW) * Math.cos(PITCH) * 30, Math.sin(PITCH) * 30, Math.cos(YAW) * Math.cos(PITCH) * 30);
  const target = new T.Vector3(0, 0, 0.6);
  let zoom = 1.25;
  const glide = { to: null, zoom: null }, vel = { x: 0, y: 0 };
  function placeCam() { cam.position.copy(target).add(OFF); cam.lookAt(target); cam.zoom = zoom; cam.updateProjectionMatrix(); }
  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight; renderer.setSize(w, h, false);
    const half = 7.6, aspect = w / h;
    if (aspect < 1) { cam.left = -half; cam.right = half; cam.top = half / aspect; cam.bottom = -half / aspect; }
    else { cam.top = half * 0.8; cam.bottom = -half * 0.8; cam.left = -half * 0.8 * aspect; cam.right = half * 0.8 * aspect; }
    placeCam();
  }

  /* ---------- light ---------- */
  const hemi = new T.HemisphereLight('#e8f2ff', '#8fa6d0', 1.5); scene.add(hemi);
  const sun = new T.DirectionalLight('#fff0d6', 2.3); sun.position.set(-7, 14, 5); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -13, right: 13, top: 13, bottom: -13, near: 1, far: 40 });
  sun.shadow.bias = -0.0012; sun.shadow.normalBias = 0.03; scene.add(sun, sun.target);
  const fire = new T.PointLight('#ff8a3a', 8, 9, 1.3); fire.position.set(0, 2.2, 0); scene.add(fire);

  /* ---------- textures ---------- */
  function tex(w, h, paint) { const c = document.createElement('canvas'); c.width = w; c.height = h; paint(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
  const radial = (stops) => tex(128, 128, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); stops.forEach(([o, c]) => r.addColorStop(o, c)); g.fillStyle = r; g.fillRect(0, 0, n, n); });
  const glowTex = radial([[0, 'rgba(255,190,100,1)'], [0.45, 'rgba(255,140,60,.5)'], [1, 'rgba(255,100,40,0)']]);
  const puffTex = radial([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,.5)'], [1, 'rgba(255,255,255,0)']]);
  const snowTex = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#f2f7ff'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { const x = rnd() * w, y = rnd() * h, r = 30 + rnd() * 80; for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, `rgba(${rnd() < 0.5 ? '205,222,250' : '255,255,255'},.5)`); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, 2 * r, 2 * r); } }
    for (let i = 0; i < 4000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '170,195,235' : '255,255,255'},${0.2 + rnd() * 0.4})`; g.fillRect(rnd() * w, rnd() * h, 1.5, 1.5); }
  });
  snowTex.wrapS = snowTex.wrapT = T.RepeatWrapping; snowTex.repeat.set(8, 8);
  // Toon ramp: three soft steps.
  const ramp = (() => { const d = new Uint8Array([90, 90, 90, 255, 175, 175, 175, 255, 255, 255, 255, 255]); const t = new T.DataTexture(d, 3, 1, T.RGBAFormat); t.minFilter = t.magFilter = T.NearestFilter; t.needsUpdate = true; return t; })();

  /* ---------- materials and geometry helpers ---------- */
  const M = (color, o) => new T.MeshToonMaterial(Object.assign({ color, gradientMap: ramp }, o));
  const vcMat = new T.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
  const winMat = new T.MeshBasicMaterial({ color: '#ffd889' });             // windows: shared, glow at night
  const flameMats = ['#fff0a0', '#ffb347', '#ff6a2b'].map(c => new T.MeshBasicMaterial({ color: c }));
  const mat = { snow: M('#f6f9ff'), iron: M('#3a4259'), gold: M('#ffc94a'), wood: M('#a0673a') };
  const C = { snow: '#f6f9ff', stone: '#a9b4c8', stone2: '#7d8aa3', wood: '#a0673a', wood2: '#6e4426', plank: '#c98f55', cream: '#f4e3c3', red: '#e0533f', blue: '#3f7bd6', green: '#3fa06f',
    orange: '#ee8b3a', purple: '#8f62d1', teal: '#2fa3a8', iron: '#3c4560', gold: '#ffc94a', coal: '#2b2e38', dirt: '#b89a74', leaf: '#2f7d5c', leaf2: '#3c9a6c', rope: '#d9c08a', hide: '#b07a4a', white: '#ffffff' };
  const gBox = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x || 0, (y || 0) + h / 2, z || 0);
  const gCyl = (rt, rb, h, seg, x, y, z) => new T.CylinderGeometry(rt, rb, h, seg).translate(x || 0, (y || 0) + h / 2, z || 0);
  const gCone = (r, h, seg, x, y, z) => new T.ConeGeometry(r, h, seg).translate(x || 0, (y || 0) + h / 2, z || 0);
  const gSph = (r, x, y, z, sx, sy, sz) => new T.SphereGeometry(r, 10, 8).scale(sx || 1, sy || 1, sz || 1).translate(x || 0, y || 0, z || 0);
  function gRoof(w, d, h, x, y, z, over) {                                  // a gable along x, eaves at y
    const s = new T.Shape(); s.moveTo(-d / 2 - (over || 0.08), 0); s.lineTo(d / 2 + (over || 0.08), 0); s.lineTo(0, h); s.closePath();
    return new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2).translate(x || 0, y || 0, z || 0);
  }
  const tmpCol = new T.Color();
  function merge(parts) {
    const list = parts.filter(Boolean).map(([g, c]) => [g.index ? g.toNonIndexed() : g, c]);
    const n = list.reduce((s, [g]) => s + g.attributes.position.count, 0);
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
    for (const [g, c] of list) {
      pos.set(g.attributes.position.array, o * 3); tmpCol.set(c);
      for (let i = 0; i < g.attributes.position.count; i++) col.set([tmpCol.r, tmpCol.g, tmpCol.b], (o + i) * 3);
      o += g.attributes.position.count;
    }
    const out = new T.BufferGeometry(); out.setAttribute('position', new T.BufferAttribute(pos, 3)); out.setAttribute('color', new T.BufferAttribute(col, 3));
    out.computeVertexNormals(); return out;
  }
  const meshOf = (parts, m) => { const o = new T.Mesh(merge(parts), m || vcMat); o.castShadow = o.receiveShadow = true; return o; };
  const dummy = new T.Object3D();
  function instances(geo, list, shadow, parent) {
    const im = new T.InstancedMesh(geo, vcMat, list.length);
    list.forEach((p, i) => { dummy.position.set(p.x, p.y || 0, p.z); dummy.rotation.set(0, p.ry || 0, 0); dummy.scale.set(p.s, p.sy || p.s, p.s); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.castShadow = shadow !== false; im.receiveShadow = true; (parent || scene).add(im); return im;
  }
  function halo(size, color, k) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending }));
    s.scale.setScalar(size); s.userData = { k: k || 0.7 }; s.renderOrder = 7; return s;
  }
  // Snow on a gable roof: a thinner white roof sitting on it.
  const snowCap = (w, d, h, x, y, z) => [gRoof(w + 0.06, d + 0.02, h * 0.55, x, y + h * 0.5, z, 0.1), C.snow];
  const windowsGeo = list => merge(list.map(([w, h, x, y, z, side]) => [side ? new T.BoxGeometry(0.03, h, w).translate(x, y, z) : new T.BoxGeometry(w, h, 0.03).translate(x, y, z), '#ffffff']));

  /* ---------- building models ---------- */
  // Each returns { g, spin?, flames?, flag?, steam?, smoke? }. Size about 2.4 × 2.4 tiles. Tier 1, 2 (level 4+), 3 (level 7+).
  const MAKERS = {
    furnace(tier, lv) {
      const g = new T.Group(), p = [];
      p.push([gCyl(1.45, 1.55, 0.22, 8), C.stone2], [gCyl(1.25, 1.35, 0.2, 8, 0, 0.22), C.stone]);
      p.push([gCyl(0.85, 1.0, 1.3, 12, 0, 0.42), C.iron]);
      for (let i = 0; i < Math.max(1, lv); i++) p.push([gCyl(0.92 - i * 0.012, 0.95 - i * 0.012, 0.07, 12, 0, 0.5 + i * 0.12), C.gold]);
      p.push([gCyl(1.05, 0.88, 0.22, 12, 0, 1.72), C.iron], [gCyl(1.12, 1.08, 0.08, 12, 0, 1.92), C.gold]);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; p.push([gBox(0.12, 1.35, 0.12, Math.cos(a) * 0.95, 0.42, Math.sin(a) * 0.95).rotateY(0), C.iron]); }
      p.push([gCyl(0.16, 0.2, 1.4, 8, -0.6, 1.2, -0.55), C.iron], [gCyl(0.24, 0.18, 0.16, 8, -0.6, 2.6, -0.55), C.gold]);
      if (tier >= 2) p.push([gCyl(0.14, 0.18, 1.2, 8, 0.6, 1.2, -0.6), C.iron], [gCyl(0.22, 0.16, 0.14, 8, 0.6, 2.4, -0.6), C.gold]);
      if (tier >= 3) for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; p.push([gCyl(0.08, 0.08, 1.0, 6, Math.cos(a) * 1.35, 0.42, Math.sin(a) * 1.35), C.gold], [gSph(0.13, Math.cos(a) * 1.35, 1.5, Math.sin(a) * 1.35), C.gold]); }
      // coal heap and shovel
      for (let i = 0; i < 9; i++) p.push([new T.DodecahedronGeometry(0.16, 0).translate(1.2 + Math.cos(i * 2.3) * 0.22, 0.12 + (i < 3 ? 0.14 : 0), 0.9 + Math.sin(i * 2.3) * 0.22), C.coal]);
      g.add(meshOf(p));
      const glow = new T.Mesh(merge([[new T.BoxGeometry(0.55, 0.45, 0.06).translate(0, 0.85, 0.99), '#fff'], [new T.BoxGeometry(0.06, 0.45, 0.55).translate(0.99, 0.85, 0), '#fff'], [gCyl(0.9, 0.9, 0.04, 12, 0, 1.95), '#fff']]), new T.MeshBasicMaterial({ color: '#ffb347' }));
      g.add(glow);
      const flames = [[0.62, 1.3, 0, 0, 0], [0.42, 1.1, 1, 0.1, 0.1], [0.26, 0.85, 0, 0.05, 0.12], [0.22, 0.7, 2, 0.4, -0.2], [0.2, 0.6, 1, -0.35, 0.3]].map(([r, h, m, x, z]) => { const f = new T.Mesh(new T.ConeGeometry(r, h, 7).translate(0, h / 2, 0), flameMats[m]); f.position.set(x, 1.98, z); g.add(f); return f; });
      const h1 = halo(5, '#ff9a4a', 0.9); h1.position.set(0, 2.4, 0); g.add(h1);
      return { g, flames, glow, halos: [h1], smoke: [new T.Vector3(-0.6, 2.8, -0.55)], fire: true };
    },
    shelter(tier) {
      const g = new T.Group(), roof = [C.red, C.teal, C.orange][tier - 1];
      const p = [[gBox(2.0, 0.18, 1.7), C.stone], [gBox(1.8, 0.95, 1.5, 0, 0.18), C.cream], [gRoof(2.05, 1.5, 0.75, 0, 1.13, 0), roof], snowCap(2.05, 1.5, 0.75, 0, 1.13, 0),
        [gBox(0.26, 0.7, 0.26, 0.55, 1.3, -0.35), C.stone2], [gBox(0.34, 0.1, 0.34, 0.55, 2.0, -0.35), C.snow],
        [gBox(0.4, 0.62, 0.06, -0.35, 0.18, 0.76), C.wood2], [gBox(0.5, 0.08, 0.3, -0.35, 0.8, 0.82), C.wood],
        [gBox(1.84, 0.12, 0.08, 0, 0.18, 0.77), C.wood], [gBox(0.08, 0.95, 0.08, -0.9, 0.18, 0.76), C.wood], [gBox(0.08, 0.95, 0.08, 0.9, 0.18, 0.76), C.wood]];
      const win = [[0.38, 0.32, 0.35, 0.62, 0.77], [0.32, 0.3, 0.91, 0.62, 0, 1]];
      if (tier >= 2) { p.push([gBox(1.3, 0.7, 1.1, -0.15, 1.35, 0), C.cream], [gRoof(1.5, 1.1, 0.6, -0.15, 2.05, 0), roof], snowCap(1.5, 1.1, 0.6, -0.15, 2.05, 0)); win.push([0.3, 0.26, -0.15, 1.7, 0.565]); }
      if (tier >= 3) { p.push([gBox(0.9, 0.75, 1.2, 1.25, 0.18, 0.1), C.cream], [gRoof(1.0, 1.2, 0.5, 1.25, 0.93, 0.1).rotateY(0), roof], [gBox(0.06, 1.4, 0.06, -1.05, 0.18, 0.95), C.wood2]); win.push([0.3, 0.28, 1.25, 0.55, 0.71]); }
      // a little fence and a snowman
      p.push([gSph(0.16, -0.85, 0.16, 1.05), C.snow], [gSph(0.11, -0.85, 0.4, 1.05), C.snow], [gCone(0.03, 0.1, 5, -0.85, 0.37, 1.15).rotateX(0), C.orange]);
      g.add(meshOf(p)); const w = new T.Mesh(windowsGeo(win), winMat); g.add(w);
      return { g, smoke: [new T.Vector3(0.55, 2.15, -0.35)] };
    },
    sawmill(tier) {
      const g = new T.Group(), p = [[gBox(2.2, 0.14, 1.8), C.plank]];
      for (const [x, z] of [[-0.95, -0.75], [0.95, -0.75], [-0.95, 0.35], [0.95, 0.35]]) p.push([gBox(0.12, 1.2, 0.12, x, 0.14, z), C.wood2]);
      p.push([gRoof(2.3, 1.45, 0.55, 0, 1.34, -0.2), C.blue], snowCap(2.3, 1.45, 0.55, 0, 1.34, -0.2));
      p.push([gBox(1.4, 0.5, 0.5, -0.1, 0.14, -0.3), C.wood], [gBox(1.6, 0.06, 0.6, -0.1, 0.64, -0.3), C.plank]);
      for (let i = 0; i < 6; i++) { const l = i < 3 ? 0 : i < 5 ? 1 : 2; p.push([new T.CylinderGeometry(0.13, 0.13, 1.0, 8).rotateZ(Math.PI / 2).translate(-0.4 + (i % 3) * 0.28 + l * 0.14, 0.27 + l * 0.24, 0.72), C.wood], [new T.CylinderGeometry(0.1, 0.1, 1.02, 8).rotateZ(Math.PI / 2).translate(-0.4 + (i % 3) * 0.28 + l * 0.14, 0.27 + l * 0.24, 0.72), C.plank]); }
      if (tier >= 2) for (let i = 0; i < 3; i++) p.push([new T.CylinderGeometry(0.12, 0.12, 0.9, 8).rotateX(Math.PI / 2).translate(0.85, 0.26 + i * 0.22, 0.6 - (i % 2) * 0.1), C.wood]);
      if (tier >= 3) p.push([gBox(0.6, 0.55, 0.6, 0.75, 0.14, -0.55), C.wood2], [gRoof(0.7, 0.6, 0.3, 0.75, 0.69, -0.55), C.blue]);
      g.add(meshOf(p));
      const blade = new T.Mesh(merge([[new T.CylinderGeometry(0.38, 0.38, 0.04, 16).rotateX(Math.PI / 2), C.white], [new T.CylinderGeometry(0.08, 0.08, 0.08, 8).rotateX(Math.PI / 2), C.iron]]), vcMat);
      blade.position.set(0.25, 0.75, -0.3); blade.castShadow = true; g.add(blade);
      return { g, spin: blade, spinAxis: 'z' };
    },
    coalmine(tier) {
      const g = new T.Group(), p = [];
      p.push([gSph(1.05, -0.25, 0.05, -0.35, 1.1, 0.75, 1.0), C.stone2], [gSph(0.6, 0.55, 0.0, -0.75, 1, 0.8, 1), C.stone], [gSph(0.32, -0.25, 0.75, -0.3, 1.4, 0.6, 1.3), C.snow]);
      p.push([gBox(0.62, 0.62, 0.1, -0.2, 0, 0.62), '#1a1c24'], [gBox(0.12, 0.72, 0.12, -0.55, 0, 0.66), C.wood], [gBox(0.12, 0.72, 0.12, 0.15, 0, 0.66), C.wood], [gBox(0.86, 0.12, 0.14, -0.2, 0.68, 0.66), C.wood]);
      for (const x of [-0.3, -0.1]) p.push([gBox(0.05, 0.04, 1.0, x, 0, 1.1), C.iron]);
      // headframe
      p.push([gBox(0.1, 1.6, 0.1, 0.55, 0, 0.2).rotateZ(0), C.wood2], [gBox(0.1, 1.6, 0.1, 1.05, 0, 0.2), C.wood2], [gBox(0.6, 0.1, 0.1, 0.8, 1.5, 0.2), C.wood2], [gBox(0.6, 0.08, 0.08, 0.8, 0.8, 0.2), C.wood2]);
      // cart and coal piles
      p.push([gBox(0.42, 0.24, 0.32, -0.2, 0.06, 1.25), C.iron]);
      for (let i = 0; i < 6; i++) p.push([new T.DodecahedronGeometry(0.1, 0).translate(-0.3 + (i % 3) * 0.1, 0.34, 1.18 + Math.floor(i / 3) * 0.12), C.coal]);
      p.push([gCone(0.45, 0.42, 7, 0.75, 0, 0.95), C.coal]);
      if (tier >= 2) p.push([gCone(0.35, 0.34, 7, -1.0, 0, 0.75), C.coal], [gBox(0.12, 0.6, 0.12, -1.0, 0, 1.1), C.wood2], [gBox(0.18, 0.18, 0.18, -1.0, 0.6, 1.1), C.gold]);
      if (tier >= 3) p.push([gBox(0.7, 0.6, 0.6, 0.85, 0, -0.75), C.plank], [gRoof(0.8, 0.6, 0.3, 0.85, 0.6, -0.75), C.purple]);
      g.add(meshOf(p));
      const wheel = new T.Mesh(merge([[new T.TorusGeometry(0.28, 0.05, 6, 16), C.iron], [new T.BoxGeometry(0.04, 0.56, 0.04), C.iron], [new T.BoxGeometry(0.56, 0.04, 0.04), C.iron]]), vcMat);
      wheel.position.set(0.8, 1.62, 0.2); wheel.castShadow = true; g.add(wheel);
      const lamp = halo(0.9, '#ffc070', 0.8); lamp.position.set(-0.2, 0.85, 0.75); g.add(lamp);
      return { g, spin: wheel, spinAxis: 'z', halos: [lamp] };
    },
    hunters(tier) {
      const g = new T.Group(), p = [[gBox(1.9, 0.14, 1.6), C.stone]];
      for (let i = 0; i < 5; i++) p.push([new T.CylinderGeometry(0.1, 0.1, 1.65, 7).rotateZ(Math.PI / 2).translate(-0.1, 0.24 + i * 0.18, 0.62), C.wood], [new T.CylinderGeometry(0.1, 0.1, 1.3, 7).rotateX(Math.PI / 2).translate(0.72, 0.24 + i * 0.18, -0.05), C.wood]);
      p.push([gBox(1.55, 0.92, 1.25, -0.1, 0.14, -0.05), C.wood2], [gRoof(1.9, 1.45, 0.7, -0.1, 1.06, -0.05), C.green], snowCap(1.9, 1.45, 0.7, -0.1, 1.06, -0.05));
      p.push([gBox(0.36, 0.6, 0.06, -0.45, 0.14, 0.73), '#4a2c18']);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) p.push([gBox(0.04, 0.2, 0.04, -0.1 + s * (0.08 + i * 0.07), 1.0 + i * 0.05, 0.75).rotateZ(0), '#efe3c8']);
      // drying rack with hides
      p.push([gBox(0.06, 0.85, 0.06, 0.95, 0, 0.75), C.wood2], [gBox(0.06, 0.85, 0.06, 0.95, 0, 1.25), C.wood2], [gBox(0.06, 0.06, 0.56, 0.95, 0.8, 1.0), C.wood2], [gBox(0.03, 0.5, 0.22, 0.95, 0.3, 0.9), C.hide], [gBox(0.03, 0.45, 0.2, 0.95, 0.33, 1.13), '#8a5a36']);
      if (tier >= 2) p.push([gBox(0.9, 0.6, 0.7, -1.2, 0.14, 0.4), C.wood], [gRoof(1.0, 0.7, 0.35, -1.2, 0.74, 0.4), C.green]);
      if (tier >= 3) p.push([gBox(0.1, 1.5, 0.1, 0.8, 0.14, -0.8), C.wood2], [gBox(0.6, 0.5, 0.6, 0.8, 1.64, -0.8), C.wood], [gRoof(0.7, 0.6, 0.3, 0.8, 2.14, -0.8), C.green]);
      g.add(meshOf(p)); g.add(new T.Mesh(windowsGeo([[0.32, 0.28, 0.25, 0.6, 0.58], [0.3, 0.26, 0.56, 0.6, -0.2, 1]]), winMat));
      return { g };
    },
    cookhouse(tier) {
      const g = new T.Group(), p = [[gBox(2.0, 0.16, 1.7), C.stone], [gBox(1.7, 1.0, 1.3, -0.1, 0.16, -0.15), C.stone], [gRoof(1.95, 1.5, 0.7, -0.1, 1.16, -0.15), C.orange], snowCap(1.95, 1.5, 0.7, -0.1, 1.16, -0.15),
        [gBox(0.36, 1.1, 0.36, -0.6, 1.0, -0.5), C.stone2], [gBox(0.5, 0.66, 0.06, 0.2, 0.16, 0.52), C.wood2], [gBox(0.9, 0.08, 0.5, 0.2, 0.85, 0.7), C.orange]];
      p.push([gSph(0.32, -0.55, 0.34, 0.7, 1, 0.75, 1), C.iron], [gCyl(0.28, 0.28, 0.03, 12, -0.55, 0.52, 0.7), '#e8b04a']);
      for (let i = 0; i < 3; i++) { const a = i * 2.1; p.push([gBox(0.04, 0.8, 0.04, -0.55 + Math.cos(a) * 0.35, 0, 0.7 + Math.sin(a) * 0.35), C.wood2]); }
      if (tier >= 2) p.push([gBox(0.7, 0.4, 0.4, 0.75, 0.16, 0.65), C.wood], [gBox(0.6, 0.08, 0.3, 0.75, 0.56, 0.65), '#d8b98a']);
      if (tier >= 3) p.push([gBox(0.8, 0.7, 0.8, 0.85, 0.16, -0.55), C.stone], [gRoof(0.9, 0.8, 0.4, 0.85, 0.86, -0.55), C.orange]);
      g.add(meshOf(p)); g.add(new T.Mesh(windowsGeo([[0.34, 0.3, -0.45, 0.65, 0.515], [0.3, 0.3, 0.76, 0.65, -0.2, 1]]), winMat));
      const pf = new T.Mesh(new T.ConeGeometry(0.14, 0.28, 6).translate(0, 0.14, 0), flameMats[1]); pf.position.set(-0.55, 0.0, 0.7); g.add(pf);
      return { g, flames: [pf], steam: [new T.Vector3(-0.55, 0.65, 0.7)], smoke: [new T.Vector3(-0.6, 2.2, -0.5)] };
    },
    barracks(tier) {
      const g = new T.Group(), p = [[gBox(2.3, 0.16, 1.6), C.stone], [gBox(2.0, 0.95, 1.1, 0, 0.16, -0.2), C.stone2], [gBox(2.02, 0.3, 1.12, 0, 0.16, -0.2), C.stone],
        [gRoof(2.25, 1.35, 0.65, 0, 1.11, -0.2), C.blue], snowCap(2.25, 1.35, 0.65, 0, 1.11, -0.2), [gBox(0.5, 0.7, 0.06, 0, 0.16, 0.36), C.wood2]];
      for (const x of [-0.9, 0.9]) p.push([gCyl(0.05, 0.05, 2.0, 6, x, 0.16, 0.6), C.iron], [gSph(0.07, x, 2.2, 0.6), C.gold]);
      p.push([gBox(0.6, 0.06, 0.06, 0.55, 0.62, 0.95), C.wood2], [gBox(0.06, 0.62, 0.06, 0.28, 0.0, 0.95), C.wood2], [gBox(0.06, 0.62, 0.06, 0.82, 0.0, 0.95), C.wood2]);
      for (let i = 0; i < 4; i++) p.push([gCyl(0.015, 0.015, 0.9, 4, 0.35 + i * 0.13, 0, 0.92), C.wood], [gCone(0.04, 0.12, 4, 0.35 + i * 0.13, 0.9, 0.92), C.iron]);
      p.push([gCyl(0.03, 0.03, 0.6, 5, -0.6, 0, 1.0), C.wood2], [gCyl(0.15, 0.13, 0.36, 8, -0.6, 0.45, 1.0), '#e0c070'], [gSph(0.11, -0.6, 0.95, 1.0), '#e0c070']);
      if (tier >= 2) p.push([gBox(0.5, 1.4, 0.5, -1.15, 0.16, -0.55), C.stone], [gCone(0.42, 0.5, 4, -1.15, 1.56, -0.55).rotateY(0), C.blue]);
      if (tier >= 3) p.push([gBox(0.5, 1.4, 0.5, 1.15, 0.16, -0.55), C.stone], [gCone(0.42, 0.5, 4, 1.15, 1.56, -0.55), C.blue]);
      g.add(meshOf(p)); g.add(new T.Mesh(windowsGeo([[0.28, 0.3, -0.55, 0.75, 0.355], [0.28, 0.3, 0.55, 0.75, 0.355]]), winMat));
      const flags = [-0.9, 0.9].map(x => { const f = new T.Mesh(new T.PlaneGeometry(0.5, 0.34).translate(0.25, -0.17, 0), M('#3f7bd6', { side: T.DoubleSide })); f.position.set(x + 0.05, 2.1, 0.6); g.add(f); return f; });
      return { g, flags };
    },
    storehouse(tier) {
      const g = new T.Group(), p = [[gBox(2.2, 0.16, 1.8), C.stone], [gBox(1.8, 1.15, 1.3, 0, 0.16, -0.15), C.plank], [gRoof(2.05, 1.5, 0.75, 0, 1.31, -0.15), C.purple], snowCap(2.05, 1.5, 0.75, 0, 1.31, -0.15),
        [gBox(0.8, 0.85, 0.06, 0, 0.16, 0.51), C.wood2], [gBox(0.06, 0.85, 0.08, 0, 0.16, 0.53), C.gold]];
      for (const [x, z, s] of [[-0.85, 0.75, 0.32], [-0.5, 0.82, 0.28], [-0.7, 0.75, 0.26]]) p.push([gBox(s, s, s, x, z === 0.75 && x === -0.7 ? 0.32 : 0, z), C.wood]);
      for (const [x, z] of [[0.7, 0.75], [0.95, 0.55]]) p.push([gCyl(0.16, 0.16, 0.42, 9, x, 0, z), '#8a5a36'], [gCyl(0.165, 0.165, 0.05, 9, x, 0.08, z), C.iron], [gCyl(0.165, 0.165, 0.05, 9, x, 0.3, z), C.iron]);
      if (tier >= 2) p.push([gBox(0.7, 0.8, 1.0, 1.25, 0.16, -0.2), C.plank], [gRoof(0.8, 1.0, 0.35, 1.25, 0.96, -0.2), C.purple]);
      if (tier >= 3) p.push([gBox(0.7, 0.8, 1.0, -1.25, 0.16, -0.2), C.plank], [gRoof(0.8, 1.0, 0.35, -1.25, 0.96, -0.2), C.purple]);
      g.add(meshOf(p));
      return { g };
    },
  };
  // An empty plot: a cleared dirt square with stone corners and a sign; locked plots are under snow with a rope.
  const plotGeo = {
    open: merge([[gBox(2.5, 0.04, 2.5), C.dirt], [gBox(2.3, 0.045, 2.3), '#c8ab84'], ...[[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].map(([x, z]) => [gBox(0.2, 0.22, 0.2, x, 0, z), C.stone]),
      [gBox(0.08, 0.7, 0.08, 0.9, 0, 1.05), C.wood2], [gBox(0.6, 0.36, 0.06, 0.9, 0.55, 1.05), C.plank]]),
    locked: merge([[gSph(1.15, 0, 0, 0, 1.05, 0.22, 1.05), C.snow], ...[[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]].map(([x, z]) => [gBox(0.1, 0.4, 0.1, x, 0, z), C.wood2]),
      [gBox(2.4, 0.03, 0.03, 0, 0.32, 1.2), C.rope], [gBox(0.03, 0.03, 2.4, 1.2, 0.32, 0), C.rope], [gBox(2.4, 0.03, 0.03, 0, 0.32, -1.2), C.rope], [gBox(0.03, 0.03, 2.4, -1.2, 0.32, 0), C.rope]]),
  };
  const scafGeo = merge((() => {
    const p = []; for (const [x, z] of [[-1.05, -0.9], [1.05, -0.9], [-1.05, 0.9], [1.05, 0.9]]) p.push([gBox(0.07, 1.6, 0.07, x, 0, z), C.wood]);
    for (const y of [0.5, 1.05]) p.push([gBox(2.2, 0.05, 0.05, 0, y, 0.9), C.plank], [gBox(2.2, 0.05, 0.05, 0, y, -0.9), C.plank], [gBox(0.05, 0.05, 1.85, 1.05, y, 0), C.plank], [gBox(0.05, 0.05, 1.85, -1.05, y, 0), C.plank]);
    p.push([gBox(2.2, 0.04, 0.35, 0, 1.05, 0.75), C.plank]); return p;
  })());

  /* ---------- the ground, roads, wall, forest ---------- */
  const R = 12;                                                            // ground canvas covers [-R, R]
  const groundGeo = new T.PlaneGeometry(60, 60, 90, 90).rotateX(-Math.PI / 2);
  { const p = groundGeo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x, z), out = Math.max(0, Math.min(1, (d - 10.5) / 4)); p.setY(i, out * (0.5 + 0.6 * Math.sin(x * 0.6 + z * 0.4) + 0.3 * Math.sin(z * 1.1 - x * 0.5)) - 0.01); } groundGeo.computeVertexNormals(); }
  const ground = new T.Mesh(groundGeo, new T.MeshToonMaterial({ color: '#ffffff', map: snowTex, gradientMap: ramp })); ground.receiveShadow = true; scene.add(ground);
  // Roads: cobbles painted where people walk (the routes from each plot to the plaza), redrawn when the town changes.
  const roadCv = document.createElement('canvas'); roadCv.width = roadCv.height = 1024;
  const roadTex = new T.CanvasTexture(roadCv); roadTex.colorSpace = T.SRGBColorSpace; roadTex.anisotropy = 4;
  const roads = new T.Mesh(new T.PlaneGeometry(2 * R, 2 * R).rotateX(-Math.PI / 2), new T.MeshToonMaterial({ map: roadTex, transparent: true, gradientMap: ramp, depthWrite: false }));
  roads.position.y = 0.006; roads.receiveShadow = true; roads.renderOrder = 1; scene.add(roads);
  let roadKey = '';
  function drawRoads() {
    const key = S().buildings.map(b => b.plot + ':' + (b.lv > 0 || !!b.up)).join(','); if (key === roadKey) return; roadKey = key;
    const g = roadCv.getContext('2d'), k = 1024 / (2 * R), px = x => (x + R) * k;
    g.clearRect(0, 0, 1024, 1024);
    const stroke = (pts, w, col) => { g.strokeStyle = col; g.lineWidth = w * k; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach((q, i) => i ? g.lineTo(px(q.x), px(q.z)) : g.moveTo(px(q.x), px(q.z))); g.stroke(); };
    const paths = [];
    for (const p of PSV.PLOTS) {
      const f = front(p), r = route(f.x, f.y, sim.FC + 0.5, sim.FR + 2.0, true);
      if (r) paths.push([{ x: wx(p.c + 0.5), z: wz(p.r + 0.5) }, { x: wx(f.x), z: wz(f.y) }, ...r.map(q => ({ x: wx(q.x), z: wz(q.y) }))]);
    }
    // the road out through the gate
    const gate = [{ x: 0, z: 2 }, { x: 0, z: 6 }, { x: 0, z: 12 }];
    for (const [w, col] of [[0.95, 'rgba(120,108,96,.55)'], [0.78, '#b9b0a4']]) { for (const pts of paths) stroke(pts, w, col); stroke(gate, w + 0.2, col); }
    g.fillStyle = '#b9b0a4'; g.beginPath(); g.arc(px(0), px(0), 2.35 * k, 0, Math.PI * 2); g.fill();
    // cobbles
    const img = g.getImageData(0, 0, 1024, 1024);
    for (let i = 0; i < 9000; i++) { const x = Math.floor(rnd() * 1024), y = Math.floor(rnd() * 1024); if (img.data[(y * 1024 + x) * 4 + 3] > 200) { g.fillStyle = rnd() < 0.5 ? 'rgba(150,140,128,.9)' : 'rgba(215,208,198,.9)'; g.beginPath(); g.ellipse(x, y, 3 + rnd() * 3, 2 + rnd() * 2, rnd() * 3, 0, 7); g.fill(); } }
    g.strokeStyle = 'rgba(255,200,90,.9)'; g.lineWidth = 0.08 * k; g.beginPath(); g.arc(px(0), px(0), 2.2 * k, 0, Math.PI * 2); g.stroke();
    roadTex.needsUpdate = true;
  }
  // Wall: stone segments in a ring, towers, a gate to the south.
  const GEOS = {};
  {
    const seg = merge([[gBox(1.0, 0.7, 0.4), C.stone], [gBox(1.02, 0.12, 0.44, 0, 0.7), C.snow], [gBox(0.28, 0.22, 0.42, -0.3, 0.78), C.stone], [gBox(0.28, 0.22, 0.42, 0.3, 0.78), C.stone]]);
    const tower = merge([[gCyl(0.5, 0.58, 1.5, 8), C.stone2], [gCyl(0.62, 0.58, 0.2, 8, 0, 1.5), C.stone], [gCone(0.66, 0.7, 8, 0, 1.7), C.red], [gCone(0.4, 0.3, 8, 0, 1.95), C.snow]]);
    const RW = 9.6, segs = [], towers = [];
    for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2; if (Math.abs(a - Math.PI / 2) < 0.08) continue; segs.push({ x: Math.cos(a) * RW, z: Math.sin(a) * RW, ry: -a + Math.PI / 2, s: 1 }); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2 + Math.PI / 8; towers.push({ x: Math.cos(a) * RW, z: Math.sin(a) * RW, s: 1 }); }
    towers.push({ x: -0.95, z: RW, s: 0.9 }, { x: 0.95, z: RW, s: 0.9 });
    instances(seg, segs); instances(tower, towers);
    const torches = [-0.95, 0.95].map(x => { const h = halo(1.6, '#ffae5a', 0.9); h.position.set(x, 1.9, RW + 0.3); scene.add(h); return h; });
    GEOS.torches = torches;
    GEOS.post = merge([[gBox(0.08, 0.5, 0.08), C.wood2], [gBox(0.1, 0.06, 0.1, 0, 0.5), C.snow]]);
  }
  // Forest outside the wall, rocks.
  function pineGeo(tiers, a, b) {
    const p = [[gCyl(0.07, 0.1, 0.4, 6), '#7a4f2e']];
    for (let i = 0; i < tiers; i++) { const r = 0.62 - i * 0.16, y = 0.3 + i * 0.36; p.push([gCone(r, 0.62, 8, 0, y), i % 2 ? a : b], [gCone(r * 0.55, 0.22, 8, 0, y + 0.42), C.snow]); }
    return merge(p);
  }
  GEOS.pines = [pineGeo(3, C.leaf, C.leaf2), pineGeo(4, '#2a6f58', '#35866a'), pineGeo(3, '#3a8a62', '#2f7454')];
  GEOS.rock = merge([[new T.DodecahedronGeometry(0.35, 0).scale(1, 0.6, 1), C.stone2], [new T.DodecahedronGeometry(0.22, 0).scale(1, 0.4, 1).translate(0, 0.16, 0), C.snow]]);
  {
    const lists = GEOS.pines.map(() => []);
    for (let i = 0; i < 520; i++) { const a = rnd() * Math.PI * 2, d = 10.6 + Math.pow(rnd(), 0.7) * 16; const x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.abs(x) < 1.6 && z > 9) continue; lists[i % 3].push({ x, z, s: 0.9 + rnd() * 0.8, ry: rnd() * 6 }); }
    lists.forEach((l, i) => instances(GEOS.pines[i], l));
    const rocks = []; for (let i = 0; i < 40; i++) { const a = rnd() * 6.28, d = 10.4 + rnd() * 6; rocks.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, s: 0.8 + rnd(), ry: rnd() * 6 }); }
    instances(GEOS.rock, rocks);
    // lamp posts along the plaza
    const lp = merge([[gCyl(0.04, 0.05, 1.2, 6), C.iron], [gBox(0.18, 0.22, 0.18, 0, 1.2), C.iron], [gCone(0.15, 0.12, 4, 0, 1.42), C.iron]]);
    const posts = []; for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; posts.push({ x: Math.cos(a) * 2.5, z: Math.sin(a) * 2.5, s: 1 }); }
    instances(lp, posts);
    GEOS.lamps = posts.map(q => { const h = halo(1.4, '#ffcf7a', 0.8); h.position.set(q.x, 1.32, q.z); scene.add(h); return h; });
  }

  /* ---------- walking: routes on the tile grid around buildings ---------- */
  const free = (c, r) => c >= 0 && r >= 0 && c < sim.COLS && r < sim.ROWS && !sim.blockedAt(c, r);
  // The tile in front of a plot (toward the furnace): where people stand to use it.
  const inFoot = (c, r) => (Math.abs(c - sim.FC) <= 1 && Math.abs(r - sim.FR) <= 1) || PSV.PLOTS.some(p => Math.abs(c - p.c) <= 1 && Math.abs(r - p.r) <= 1);
  const fronts = new Map();
  function front(p) {
    if (fronts.has(p.id)) return fronts.get(p.id);
    let best = null, bd = 1e9;
    for (let dc = -2; dc <= 2; dc++) for (let dr = -2; dr <= 2; dr++) {
      if (Math.max(Math.abs(dc), Math.abs(dr)) !== 2) continue;
      const c = p.c + dc, r = p.r + dr; if (c < 0 || r < 0 || c >= sim.COLS || r >= sim.ROWS || inFoot(c, r)) continue;
      const d = Math.hypot(c - sim.FC, r - sim.FR) + (Math.abs(dc) === 2 && Math.abs(dr) === 2 ? 0.5 : 0); if (d < bd) { bd = d; best = { x: c + 0.5, y: r + 0.5 }; }
    }
    fronts.set(p.id, best); return best;
  }
  function route(fx, fy, tx, ty, ignore) {
    const W = sim.COLS, key = (c, r) => r * W + c, ok = ignore ? (c, r) => c >= 0 && r >= 0 && c < W && r < sim.ROWS && !(Math.abs(c - sim.FC) <= 1 && Math.abs(r - sim.FR) <= 1) && !PSV.PLOTS.some(p => Math.abs(c - p.c) <= 1 && Math.abs(r - p.r) <= 1) : free;
    const sc = Math.floor(fx), sr = Math.floor(fy), gc = Math.floor(tx), gr = Math.floor(ty);
    if (!ok(gc, gr)) return null;
    const prev = new Map([[key(sc, sr), -1]]), q = [[sc, sr]];
    while (q.length) {
      const [c, r] = q.shift(); if (c === gc && r === gr) break;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nc = c + dc, nr = r + dr; if (prev.has(key(nc, nr)) || !ok(nc, nr) || (dc && dr && (!ok(c + dc, r) || !ok(c, r + dr)))) continue;
        prev.set(key(nc, nr), key(c, r)); q.push([nc, nr]);
      }
    }
    if (!prev.has(key(gc, gr))) return null;
    const pts = []; for (let k = key(gc, gr); k !== -1; k = prev.get(k)) pts.unshift({ x: (k % W) + 0.5, y: Math.floor(k / W) + 0.5 });
    return pts;
  }

  /* ---------- buildings and plots in the scene ---------- */
  const views = new Map();                                                 // plot id (furnace: -1) → view
  const sel = new T.Mesh(new T.RingGeometry(1.55, 1.72, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: '#ffe08a', transparent: true, opacity: 0.9, depthWrite: false }));
  sel.position.y = 0.05; sel.visible = false; sel.renderOrder = 4; scene.add(sel);
  let selected = null;
  const tierOf = lv => (lv >= 7 ? 3 : lv >= 4 ? 2 : 1);
  function viewFor(key, x, z) { let v = views.get(key); if (!v) { v = { root: new T.Group(), key: '' }; v.root.position.set(x, 0, z); scene.add(v.root); views.set(key, v); } return v; }
  function syncTown(dt, t, night, lit) {
    const st = S(), seen = new Set();
    const all = [{ id: -1, c: sim.FC, r: sim.FR, type: 'furnace', unlock: 1 }, ...PSV.PLOTS];
    for (const p of all) {
      seen.add(p.id);
      const b = p.id === -1 ? st.buildings[0] : sim.builtOn(p.id), x = wx(p.c + 0.5), z = wz(p.r + 0.5), v = viewFor(p.id, x, z);
      const lv = b ? (b.type === 'furnace' ? st.level : b.lv) : 0, show = b ? b.type + ':' + tierOf(Math.max(1, b.up && b.lv === 0 ? 1 : lv)) + (b.type === 'furnace' ? ':' + lv : '') : st.level >= p.unlock ? 'open' : 'locked';
      if (v.key !== show) {
        const wasBuilding = v.key && v.key !== 'open' && v.key !== 'locked';
        v.root.clear(); v.key = show; v.m = null; v.scaf = null;
        if (b) { v.m = MAKERS[b.type](tierOf(Math.max(1, lv)), lv); v.root.add(v.m.g); v.born = wasBuilding ? 0.5 : 0; burst(x, z, wasBuilding ? 10 : 6); }
        else { const o = new T.Mesh(show === 'open' ? plotGeo.open : plotGeo.locked, vcMat); o.receiveShadow = true; o.castShadow = show === 'open'; v.root.add(o); }
      }
      if (!v.m) continue;
      const u = v.m;
      // birth bounce, construction scaffold
      if (v.born < 1) { v.born = Math.min(1, v.born + dt * 2.2); const k = v.born; u.g.scale.setScalar(Math.max(0.01, k) * (1 + Math.sin(k * Math.PI) * 0.15)); }
      if (b.up && !v.scaf) { v.scaf = new T.Mesh(scafGeo, vcMat); v.scaf.castShadow = true; v.root.add(v.scaf); }
      if (!b.up && v.scaf) { v.root.remove(v.scaf); v.scaf = null; u.g.scale.set(1, 1, 1); burst(x, z, 12, '#ffe08a'); }
      if (v.scaf && v.born >= 1) { const k = Math.min(1, (PSV.now() - b.up.start) / Math.max(1, b.up.end - b.up.start)); if (b.lv === 0) u.g.scale.set(1, 0.25 + 0.75 * k, 1); v.scaf.position.y = Math.sin(t * 10) * 0.006; }
      const working = b.lv > 0 && lit;
      if (u.spin) u.spin.rotation[u.spinAxis] -= dt * (working ? (b.type === 'sawmill' ? 9 : 2.5) : 0);
      if (u.flames) u.flames.forEach((f, i) => { f.visible = b.lv > 0 && lit; const s = 1 + Math.sin(t * (9 + i * 3) + i) * 0.12; f.scale.set(s, s * (1 + Math.sin(t * 13 + i * 2) * 0.12), s); });
      if (u.glow) u.glow.material.color.setHSL(0.08, 1, lit ? 0.55 + Math.sin(t * 7) * 0.05 : 0.2);
      if (u.flags) u.flags.forEach((f, i) => { f.rotation.y = -0.4 + Math.sin(t * 3 + i) * 0.3; });
      if (u.halos) u.halos.forEach(h => { h.material.opacity = (u.fire ? (lit ? 0.35 + night * 0.6 : 0.1) : night * 0.8) * h.userData.k; h.visible = h.material.opacity > 0.01; });
      if (u.smoke && lit && b.lv > 0 && Math.random() < dt * (u.fire ? 5 : 1.2)) for (const s of u.smoke) puff(x + s.x, s.y, z + s.z, u.fire ? '#8d96a8' : '#c8d0dd', u.fire ? 0.7 : 0.4, 3, 0.7);
      if (u.steam && b.lv > 0 && Math.random() < dt * 2) for (const s of u.steam) puff(x + s.x, s.y, z + s.z, '#ffffff', 0.3, 1.4, 0.5);
    }
    sel.visible = !!selected;
    if (selected) { sel.position.x = wx(selected.c + 0.5); sel.position.z = wz(selected.r + 0.5); const s = 1 + Math.sin(t * 5) * 0.03; sel.scale.set(selected.furnace ? 1.0 * s : s, 1, selected.furnace ? 1.0 * s : s); }
  }

  /* ---------- survivors walking about ---------- */
  const COATS = ['#e0533f', '#3f7bd6', '#3fa06f', '#ee8b3a', '#8f62d1', '#2fa3a8', '#d64f8a', '#c9a227'];
  const people = [];
  function personMesh(i) {
    const g = new T.Group(), coat = COATS[i % COATS.length];
    const body = meshOf([[gCyl(0.13, 0.16, 0.34, 8, 0, 0.12), coat], [gSph(0.14, 0, 0.6, 0), '#f3cba5'], [gSph(0.155, 0, 0.66, -0.01, 1, 0.75, 1), i % 3 ? '#f3ead8' : coat], [new T.TorusGeometry(0.12, 0.045, 6, 12).rotateX(Math.PI / 2).translate(0, 0.46, 0), '#f3ead8'],
      [gSph(0.03, -0.05, 0.62, 0.13), '#2a2a33'], [gSph(0.03, 0.05, 0.62, 0.13), '#2a2a33']]);
    const legs = [-1, 1].map(s => { const l = meshOf([[gBox(0.08, 0.14, 0.09, 0, -0.14, 0), '#3a3f52']]); l.position.set(s * 0.06, 0.15, 0); g.add(l); return l; });
    g.add(body); g.scale.setScalar(0.85); scene.add(g);
    return { g, legs, phase: rnd() * 6 };
  }
  function syncPeople(dt, t) {
    const want = Math.min(28, S().survivors);
    while (people.length < want) { const m = personMesh(people.length), s = { x: sim.FC + 0.5 + (rnd() - 0.5) * 3, y: sim.FR + 2.5 }; people.push(Object.assign(m, { x: s.x, y: s.y, path: [], wait: rnd() * 3, face: 0 })); }
    while (people.length > want) { const p = people.pop(); scene.remove(p.g); }
    const built = S().buildings.filter(b => b.lv > 0 && b.plot >= 0);
    for (const p of people) {
      if (!p.path.length) {
        if ((p.wait -= dt) <= 0) {
          let to; if (built.length && rnd() < 0.75) { const pl = sim.plotOf(built[Math.floor(rnd() * built.length)].plot); to = front(pl); }
          else { const a = rnd() * 6.28; to = { x: sim.FC + 0.5 + Math.cos(a) * 2.2, y: sim.FR + 0.5 + Math.sin(a) * 2.2 }; }
          const r = route(p.x, p.y, to.x, to.y); if (r) { r.shift(); p.path = r; if (r.length) r[r.length - 1] = { x: to.x + (rnd() - 0.5) * 0.5, y: to.y + (rnd() - 0.5) * 0.5 }; }
          p.wait = 2 + rnd() * 5;
        }
      }
      let moving = false;
      if (p.path.length) { const n = p.path[0], dx = n.x - p.x, dy = n.y - p.y, d = Math.hypot(dx, dy), s = 1.1 * dt; if (d <= s) { p.x = n.x; p.y = n.y; p.path.shift(); } else { p.x += dx / d * s; p.y += dy / d * s; p.face = Math.atan2(dx, dy); } moving = true; }
      if (moving) p.phase += dt * 12;
      const sw = moving ? Math.sin(p.phase) * 0.7 : 0; p.legs[0].rotation.x = sw; p.legs[1].rotation.x = -sw;
      p.g.position.set(wx(p.x), moving ? Math.abs(Math.sin(p.phase)) * 0.04 : 0, wz(p.y));
      let da = p.face - p.g.rotation.y; da = Math.atan2(Math.sin(da), Math.cos(da)); p.g.rotation.y += da * Math.min(1, dt * 10);
      p.g.rotation.z = moving ? Math.sin(p.phase) * 0.06 : 0;
    }
  }

  /* ---------- puffs, sparkles, snowfall ---------- */
  const puffs = [];
  for (let i = 0; i < 90; i++) { const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, transparent: true, depthWrite: false, opacity: 0 })); s.userData = { life: 0 }; s.visible = false; scene.add(s); puffs.push(s); }
  function puff(x, y, z, col, size, life, rise) {
    const s = puffs.find(p => p.userData.life <= 0); if (!s) return;
    s.position.set(x, y, z); s.material.color.set(col); s.visible = true;
    Object.assign(s.userData, { life, max: life, size, rise, vx: (Math.random() - 0.5) * 0.3 + 0.15, vz: (Math.random() - 0.5) * 0.3 });
  }
  function burst(x, z, n, col) { for (let i = 0; i < n; i++) { const a = i / n * 6.28; puff(x + Math.cos(a) * 1.1, 0.3, z + Math.sin(a) * 1.1, col || '#ffffff', 0.7, 1.0, 0.4); } }
  function drawPuffs(dt) {
    for (const s of puffs) {
      const u = s.userData; if (u.life <= 0) continue;
      u.life -= dt; if (u.life <= 0) { s.visible = false; continue; }
      const k = 1 - u.life / u.max; s.position.y += u.rise * dt; s.position.x += u.vx * dt; s.position.z += u.vz * dt;
      s.scale.setScalar(u.size * (0.5 + k * 1.3)); s.material.opacity = Math.sin(k * Math.PI) * 0.7;
    }
  }
  const flakes = (() => {
    const n = 500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { pos[i * 3] = (rnd() - 0.5) * 26; pos[i * 3 + 1] = rnd() * 12; pos[i * 3 + 2] = (rnd() - 0.5) * 26; }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3));
    const p = new T.Points(g, new T.PointsMaterial({ color: '#ffffff', size: 0.09, transparent: true, opacity: 0.85, depthWrite: false })); scene.add(p); return p;
  })();
  function drawSnow(dt, t) {
    const pos = flakes.geometry.attributes.position.array;
    for (let i = 0; i < pos.length; i += 3) {
      pos[i + 1] -= dt * (0.6 + (i % 7) * 0.08); pos[i] += Math.sin(t + i) * dt * 0.15 + dt * 0.2;
      if (pos[i + 1] < 0) { pos[i + 1] = 12; pos[i] = target.x + (Math.random() - 0.5) * 26; pos[i + 2] = target.z + (Math.random() - 0.5) * 26; }
    }
    flakes.geometry.attributes.position.needsUpdate = true;
  }

  /* ---------- input: pan with momentum, pinch about the fingers, tap ---------- */
  const ray = new T.Raycaster(), ndc = new T.Vector2(), floor = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3(), hit2 = new T.Vector3();
  const ptrs = new Map(); let moved = 0, pinch0 = 0, zoom0 = zoom, lastMove = 0;
  const camRight = new T.Vector3(), camFwd = new T.Vector3();
  let mode = 'camp', campSaved = null;
  const zmin = () => (mode === 'world' ? 0.55 : 0.7), zmax = () => (mode === 'world' ? 2.2 : 2.6), bound = () => (mode === 'world' ? 19 : 9);
  function floorAt(x, y, out) { const b = cv.getBoundingClientRect(); ndc.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1); ray.setFromCamera(ndc, cam); return ray.ray.intersectPlane(floor, out); }
  function clampTarget() { const B = bound(); target.x = Math.max(-B, Math.min(B, target.x)); target.z = Math.max(-B, Math.min(B, target.z)); }
  function pan(dx, dy) {
    const wpp = (cam.right - cam.left) / zoom / cv.clientWidth;
    camRight.setFromMatrixColumn(cam.matrixWorld, 0); camRight.y = 0; camRight.normalize();
    camFwd.setFromMatrixColumn(cam.matrixWorld, 1); camFwd.y = 0; camFwd.normalize();
    target.addScaledVector(camRight, -dx * wpp).addScaledVector(camFwd, dy * wpp / Math.sin(PITCH)); clampTarget(); placeCam();
  }
  function zoomAbout(z, x, y) { z = Math.max(zmin(), Math.min(zmax(), z)); const a = floorAt(x, y, hit) ? hit.clone() : null; zoom = z; placeCam(); if (a && floorAt(x, y, hit2)) { target.x += a.x - hit2.x; target.z += a.z - hit2.z; clampTarget(); placeCam(); } }
  // Tapping: the building whose model is under the finger wins (tall roofs stick up over the tiles behind them).
  const pickRay = new T.Raycaster();
  function pickPlot(x, y) {
    const b = cv.getBoundingClientRect(); ndc.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1); pickRay.setFromCamera(ndc, cam);
    let best = null, bd = 1e9;
    for (const [id, v] of views) { const h = pickRay.intersectObject(v.root, true)[0]; if (h && h.distance < bd) { bd = h.distance; best = id; } }
    return best;
  }
  cv.addEventListener('pointerdown', e => {
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* */ }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY }); glide.to = glide.zoom = null; vel.x = vel.y = 0;
    if (ptrs.size === 1) moved = 0;
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = zoom; moved = 99; }
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) { moved += Math.abs(dx) + Math.abs(dy); if (moved > 8) { pan(dx, dy); const n = performance.now(), dtm = Math.max(8, n - (lastMove || n - 16)) / 1000; lastMove = n; vel.x = vel.x * 0.4 + dx / dtm * 0.6; vel.y = vel.y * 0.4 + dy / dtm * 0.6; } }
    else if (ptrs.size === 2) { const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y); zoomAbout(zoom0 * d / Math.max(1, pinch0), (a.x + b.x) / 2, (a.y + b.y) / 2); }
  });
  const up = e => {
    if (!ptrs.has(e.pointerId)) return; ptrs.delete(e.pointerId); if (ptrs.size) return;
    if (performance.now() - lastMove > 90) vel.x = vel.y = 0; lastMove = 0;
    if (moved <= 8 && e.type === 'pointerup') {
      vel.x = vel.y = 0;
      if (mode === 'world') { if (floorAt(e.clientX, e.clientY, hit) && PSV.world3d) PSV.world3d.tap(hit.x, hit.z); return; }
      const pid = pickPlot(e.clientX, e.clientY);
      floorAt(e.clientX, e.clientY, hit);
      PSV.ui.tap(pid, hit.x + HALF, hit.z + HALF);
    }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); glide.to = glide.zoom = null; zoomAbout(zoom * (e.deltaY < 0 ? 1.1 : 0.9), e.clientX, e.clientY); }, { passive: false });
  function focus(c, r, z) { glide.to = new T.Vector3(wx(c + 0.5), 0, wz(r + 0.5) + 0.6); glide.zoom = z ? Math.max(zoom, z) : null; vel.x = vel.y = 0; }
  function moveCam(dt) {
    if (glide.to) {
      const k = Math.min(1, dt * 5); target.x = lerp(target.x, glide.to.x, k); target.z = lerp(target.z, glide.to.z, k); if (glide.zoom) zoom = lerp(zoom, glide.zoom, k);
      clampTarget(); placeCam(); if (Math.hypot(target.x - glide.to.x, target.z - glide.to.z) < 0.01 && (!glide.zoom || Math.abs(zoom - glide.zoom) < 0.01)) glide.to = glide.zoom = null;
    } else if (!ptrs.size && (Math.abs(vel.x) > 4 || Math.abs(vel.y) > 4)) { pan(vel.x * dt, vel.y * dt); const f = Math.pow(0.04, dt); vel.x *= f; vel.y *= f; }
  }

  /* ---------- per frame ---------- */
  let clock = 0, perfT = 0, perfN = 0, perfSum = 0;
  function draw(dt) {
    const st = S(); if (!st) return;
    clock += dt; const t = clock;
    if (mode === 'world' && PSV.world3d) { moveCam(dt); PSV.world3d.draw(dt); renderer.render(PSV.world3d.scene, cam); return; }
    const night = sim.nightness(), lit = st.lit;
    moveCam(dt); drawRoads();
    syncTown(dt, t, night, lit); syncPeople(dt, t); drawPuffs(dt); drawSnow(dt, t);
    scene.background.copy(skyDay).lerp(skyNight, night * 0.85); scene.fog.color.copy(scene.background);
    hemi.intensity = 1.5 - night * 0.85; sun.intensity = 2.3 - night * 1.7; sun.color.setHSL(0.1, 0.6, 0.85 - night * 0.25);
    sun.position.set(target.x - 7, 14, target.z + 5); sun.target.position.set(target.x, 0, target.z);
    fire.intensity = lit ? (6 + st.level * 0.6) * (1 + night) * (1 + Math.sin(t * 9) * 0.05) : 1;
    winMat.color.setHSL(0.11, 1, 0.55 + night * 0.25);
    for (const h of GEOS.lamps.concat(GEOS.torches)) { h.material.opacity = night * h.userData.k * (1 + Math.sin(t * 8 + h.position.x) * 0.05); h.visible = night > 0.05; }
    renderer.render(scene, cam);
    perfSum += dt; perfN++;
    if ((perfT += dt) > 2.5) { const avg = perfSum / perfN; perfT = perfSum = perfN = 0; if (!HQ && avg > 0.036 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); resize(); } }
  }

  resize(); window.addEventListener('resize', resize); if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
  // Small copies of the town's buildings for the world map (js/world3d.js).
  const small = (type, s) => () => { const g = new T.Group(), m = MAKERS[type](1, 1).g; m.scale.setScalar(s); g.add(m); return g; };
  const MAKE = { furnace: small('furnace', 0.6), cabin: small('shelter', 0.5), tent: small('shelter', 0.42), hunters: small('hunters', 0.5), woodyard: small('sawmill', 0.5) };
  PSV.gfx = { T, M, merge, gBox, gCyl, gCone, halo, snowTex, glowTex, puffTex, vcMat, MAKE, geos: GEOS,
    instances: (parent, geo, list, shadow) => instances(geo, list, shadow, parent), target: () => target };
  const project = v => { const b = cv.getBoundingClientRect(); return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height }; };
  PSV.view = {
    kind: '3d', draw, renderer, scene, cam, focus, route, front,
    select(tile) { selected = tile; },
    project(c, r) { return this.at(c + 0.5, r + 0.5, 0); },
    at(x, y, h) { return project(new T.Vector3(wx(x), h || 0, wz(y)).project(cam)); },
    atWorld(x, h, z) { return project(new T.Vector3(x, h, z).project(cam)); },
    focusWorld(x, z) { glide.to = new T.Vector3(x, 0, z + 0.35); glide.zoom = null; vel.x = vel.y = 0; },
    get zoom() { return zoom; },
    get mode() { return mode; },
    setMode(m) {
      if (m === mode) return;
      if (m === 'world') { campSaved = { x: target.x, z: target.z, zoom }; mode = m; target.set(0, 0, 0.35); zoom = 1.7; }
      else { mode = m; if (campSaved) { target.x = campSaved.x; target.z = campSaved.z; zoom = campSaved.zoom; } }
      glide.to = glide.zoom = null; vel.x = vel.y = 0; placeCam();
    },
    reset() { views.forEach(v => scene.remove(v.root)); views.clear(); roadKey = ''; people.forEach(p => scene.remove(p.g)); people.length = 0; target.set(0, 0, 0.6); zoom = 1.25; placeCam(); },
  };
})();
