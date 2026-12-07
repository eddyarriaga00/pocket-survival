/* PocketSurvival: the 3D camp. three.js r159 (window.THREE, loaded in index.html as the sister games do), an
   orthographic camera at an isometric angle, low-poly flat-shaded models built in code, one shadow-casting sun or
   moon, and the furnace's firelight. Drag to pan (it glides on), pinch (or wheel) to zoom about your fingers, tap a
   tile; while placing, drag the ghost building itself to move it.
   Draws js/sim.js; tile (c, r) maps to world x = c + .5 - 5.5, z = r + .5 - 5.5. */
(function () {
  'use strict';
  const T = window.THREE, PSV = window.PSV, sim = PSV.sim, BD = PSV.BUILD;
  const cv = document.getElementById('view');
  const HALF = sim.COLS / 2;
  const wx = x => x - HALF, wz = y => y - HALF;          // tile units (sim) → world
  const lerp = (a, b, k) => a + (b - a) * k;
  const S = () => sim.S;

  /* ---------- renderer, scene, camera ---------- */
  const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  const skyDay = new T.Color('#a9bfdc'), skyNight = new T.Color('#141f36'), skyStorm = new T.Color('#c9d6e6'), skyWhite = new T.Color('#e6edf5');
  scene.background = skyDay.clone();
  scene.fog = new T.Fog(scene.background, 26, 46);

  const cam = new T.OrthographicCamera(-6, 6, 6, -6, 0.1, 100);
  const YAW = Math.PI / 4, PITCH = 0.62;
  const OFF = new T.Vector3(Math.sin(YAW) * Math.cos(PITCH) * 20, Math.sin(PITCH) * 20, Math.cos(YAW) * Math.cos(PITCH) * 20);
  const target = new T.Vector3(0, 0, 0.3);
  let zoom = 1.75;
  const glide = { to: null, zoom: null };                      // where the camera is easing to (tap a building, Go)
  const vel = { x: 0, y: 0 };                                  // pan momentum in screen px/s
  function placeCam() { cam.position.copy(target).add(OFF); cam.lookAt(target); cam.zoom = zoom; cam.updateProjectionMatrix(); }
  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight;
    renderer.setSize(w, h, false);
    const half = 7.6, aspect = w / h;
    if (aspect < 1) { cam.left = -half; cam.right = half; cam.top = half / aspect; cam.bottom = -half / aspect; }
    else { cam.top = half * 0.8; cam.bottom = -half * 0.8; cam.left = -half * 0.8 * aspect; cam.right = half * 0.8 * aspect; }
    placeCam();
  }

  /* ---------- light ---------- */
  const hemi = new T.HemisphereLight('#cfe0ff', '#ffffff', 1.4);
  scene.add(hemi);
  const sun = new T.DirectionalLight('#fff1dc', 1.6);
  sun.position.set(-6, 12, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 });
  sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const fire = new T.PointLight('#ff8a3a', 6, 7, 1.2);
  fire.position.set(0, 0.9, 0);
  scene.add(fire);

  /* ---------- materials ---------- */
  const M = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0, flatShading: true }, o));
  const mat = {
    snow: M('#dde7f2', { roughness: 0.95 }), iron: M('#2a3346', { roughness: 0.6, metalness: 0.35 }), iron2: M('#3a4560', { roughness: 0.55, metalness: 0.35 }),
    glow: new T.MeshBasicMaterial({ color: '#ffb347' }), flame: new T.MeshBasicMaterial({ color: '#ffd27a' }), flame2: new T.MeshBasicMaterial({ color: '#ff6a2b' }),
    coal: M('#22252c', { roughness: 0.5 }), seam: M('#30343d', { roughness: 0.4, metalness: 0.2 }), wood: M('#7a5232'), plank: M('#8d6440'), dark: M('#4b3323'),
    pine: M('#2f5a4f'), pine2: M('#3b6b5c'), trunk: M('#5a3d27'), rock: M('#7f8ea3'), white: M('#e9edf2'), red: M('#c0392b'),
    coat: M('#2b3550', { roughness: 0.9 }), scarf: M('#b8462f'), win: new T.MeshBasicMaterial({ color: '#ffc46e' }), winCold: M('#2a3550'),
    door: new T.MeshBasicMaterial({ color: '#ffc46e', side: T.DoubleSide }), doorCold: M('#263148', { side: T.DoubleSide }),
    cross: M('#6b4a30', { transparent: true }),
  };
  const shadowed = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
  const box = (w, h, d, m, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x || 0, (y || 0) + h / 2, z || 0); return o; };
  const cyl = (rt, rb, h, seg, m, x, y, z) => { const o = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x || 0, (y || 0) + h / 2, z || 0); return o; };

  /* ---------- ground ---------- */
  const groundGeo = new T.PlaneGeometry(34, 34, 68, 68);
  groundGeo.rotateX(-Math.PI / 2);
  {
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = Math.max(Math.abs(x), Math.abs(z));
      const out = Math.max(0, Math.min(1, (d - 6.0) / 2.5));
      const n = Math.sin(x * 0.9 + z * 0.4) * 0.5 + Math.sin(z * 1.3 - x * 0.7) * 0.35 + Math.sin(x * 2.1 + z * 1.7) * 0.15;
      pos.setY(i, out * (0.35 + n * 0.5) - 0.01);
    }
    groundGeo.computeVertexNormals();
  }
  const ground = new T.Mesh(groundGeo, M('#dde7f2', { roughness: 0.95, flatShading: false }));
  ground.receiveShadow = true;
  scene.add(ground);
  {
    const pts = [];
    for (let i = 0; i <= sim.COLS; i++) pts.push(i - HALF, 0.012, -HALF, i - HALF, 0.012, HALF, -HALF, 0.012, i - HALF, HALF, 0.012, i - HALF);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    scene.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: '#7d93b3', transparent: true, opacity: 0.16 })));
  }

  /* ---------- textures ---------- */
  function canvasTex(size, paint) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    paint(c.getContext('2d'), size);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t;
  }
  const glowTex = canvasTex(256, (g, n) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, 'rgba(255,170,80,1)'); r.addColorStop(0.5, 'rgba(255,120,50,.45)'); r.addColorStop(0.85, 'rgba(255,100,40,.12)'); r.addColorStop(1, 'rgba(255,90,30,0)');
    g.fillStyle = r; g.fillRect(0, 0, n, n);
  });
  const ringTex = canvasTex(512, (g, n) => { g.strokeStyle = '#fff'; g.lineWidth = 7; g.setLineDash([22, 26]); g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 6, 0, Math.PI * 2); g.stroke(); });
  const puffTex = canvasTex(64, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });

  /* ---------- heat glows (furnace + hubs) ---------- */
  const glows = [];
  function glow(i) {
    if (!glows[i]) {
      const heat = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
      heat.rotation.x = -Math.PI / 2; heat.position.y = 0.02; heat.renderOrder = 1;
      const ring = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, color: '#ffc27a' }));
      ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.renderOrder = 2;
      scene.add(heat, ring); glows[i] = { heat, ring };
    }
    return glows[i];
  }

  /* ---------- seams ---------- */
  const seamGroup = new T.Group(); scene.add(seamGroup);
  let seamKey = '';
  function buildSeams() {
    const key = S().seams.map(s => s.c + ',' + s.r).join(';');
    if (key === seamKey) return; seamKey = key;
    seamGroup.clear();
    const lump = new T.DodecahedronGeometry(0.13, 0);
    for (const s of S().seams) {
      const g = new T.Group();
      const patch = new T.Mesh(new T.CircleGeometry(0.45, 7), M('#3a3f4b', { roughness: 0.7 })); patch.rotation.x = -Math.PI / 2; patch.position.y = 0.015; g.add(patch);
      for (let i = 0; i < 7; i++) { const a = i * 2.4 + s.c, r = 0.1 + (i % 3) * 0.12; const o = new T.Mesh(lump, mat.seam); o.position.set(Math.cos(a) * r, 0.05 + (i % 2) * 0.03, Math.sin(a) * r); o.rotation.set(i, s.r + i, 0); o.scale.setScalar(0.7 + (i % 3) * 0.3); g.add(o); }
      g.position.set(wx(s.c + 0.5), 0, wz(s.r + 0.5));
      seamGroup.add(shadowed(g));
    }
  }

  /* ---------- building models ---------- */
  const tentGeo = new T.ConeGeometry(0.42, 0.62, 4); tentGeo.rotateY(Math.PI / 4); tentGeo.translate(0, 0.31, 0);
  const capGeo = new T.ConeGeometry(0.16, 0.22, 4); capGeo.rotateY(Math.PI / 4); capGeo.translate(0, 0.53, 0);
  const doorGeo = new T.BufferGeometry(); doorGeo.setAttribute('position', new T.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, 0.3, 0], 3)); doorGeo.computeVertexNormals();
  // A gable roof: a triangular prism along x, ridge up.
  function roof(w, d, h, m) {
    const s = new T.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
    return new T.Mesh(g, m);
  }

  const MAKE = {
    furnace() {
      const g = new T.Group();
      g.add(cyl(0.62, 0.7, 0.16, 8, mat.iron2));
      g.add(cyl(0.42, 0.55, 0.62, 8, mat.iron, 0, 0.16));
      const band = new T.Mesh(new T.CylinderGeometry(0.47, 0.5, 0.12, 8, 1, true), mat.glow); band.position.y = 0.42; g.add(band);
      g.add(cyl(0.47, 0.42, 0.1, 8, mat.iron2, 0, 0.78));
      g.add(cyl(0.11, 0.13, 0.75, 6, mat.iron2, 0.18, 0.83, -0.12));
      g.add(cyl(0.16, 0.16, 0.08, 6, mat.iron, 0.18, 1.56, -0.12));
      const fa = new T.Mesh(new T.ConeGeometry(0.2, 0.5, 6), mat.flame2); fa.position.set(-0.08, 1.1, 0.08);
      const fb = new T.Mesh(new T.ConeGeometry(0.12, 0.36, 6), mat.flame); fb.position.set(-0.06, 1.08, 0.1);
      g.add(fa, fb);
      const lump = new T.DodecahedronGeometry(0.1, 0);
      for (let i = 0; i < 11; i++) { const a = i * 2.39, r = 0.12 + (i % 4) * 0.06; const o = new T.Mesh(lump, mat.coal); o.position.set(0.72 + Math.cos(a) * r * 0.6, 0.07 + (i < 3 ? 0.08 : 0), 0.62 + Math.sin(a) * r * 0.6); o.rotation.set(i, i * 2, 0); g.add(o); }
      const extra = new T.Group(); g.add(extra);
      shadowed(g); fa.castShadow = fb.castShadow = band.castShadow = false;
      g.userData = { flames: [fa, fb], extra };
      return g;
    },
    tent() {
      const g = new T.Group(); const m = M('#c46a34');
      g.add(new T.Mesh(tentGeo, m));
      const cap = new T.Mesh(capGeo, mat.snow); g.add(cap);
      const door = new T.Mesh(doorGeo, mat.door); door.position.set(0, 0, 0.3); door.rotation.x = -0.6; g.add(door);
      shadowed(g);
      g.userData = { tint: m, cap, door, warmCol: '#c46a34', coldCol: '#6f86a8' };
      return g;
    },
    cabin() {
      const g = new T.Group(); const m = M('#8d6440');
      g.add(box(0.72, 0.42, 0.6, m));
      const rf = roof(0.84, 0.74, 0.3, M('#5b3f2a')); rf.position.y = 0.42; g.add(rf);
      const sr = roof(0.86, 0.76, 0.32, mat.snow); sr.position.y = 0.44; sr.scale.set(1, 0.55, 1); sr.position.y = 0.58; g.add(sr);
      g.add(box(0.1, 0.32, 0.1, mat.iron2, 0.2, 0.52, -0.12));
      const win = box(0.16, 0.13, 0.02, mat.win, 0.15, 0.16, 0.305); g.add(win);
      g.add(box(0.14, 0.26, 0.02, mat.dark, -0.15, 0, 0.305));
      shadowed(g);
      g.userData = { tint: m, cap: sr, door: win, warmCol: '#8d6440', coldCol: '#6d7890', keepCap: true, chimney: new T.Vector3(0.2, 0.9, -0.12) };
      return g;
    },
    woodyard() {
      const g = new T.Group();
      for (const [x, z] of [[-0.3, -0.25], [0.3, -0.25], [-0.3, 0.2], [0.3, 0.2]]) g.add(box(0.05, 0.42, 0.05, mat.dark, x, 0, z));
      const rf = box(0.75, 0.05, 0.6, mat.plank, 0, 0.42, -0.03); g.add(rf);
      g.add(box(0.76, 0.03, 0.62, mat.snow, 0, 0.47, -0.03));
      const log = new T.CylinderGeometry(0.06, 0.06, 0.5, 6); log.rotateZ(Math.PI / 2);
      for (let i = 0; i < 6; i++) { const o = new T.Mesh(log, mat.wood); o.position.set(0, 0.07 + (i < 3 ? 0 : 0.11), -0.12 + (i % 3) * 0.12 + (i < 3 ? 0 : 0.06)); g.add(o); }
      g.add(cyl(0.11, 0.12, 0.14, 7, mat.wood, 0.3, 0, 0.36));
      return shadowed(g);
    },
    coalmine() {
      const g = new T.Group();
      const legA = box(0.06, 0.9, 0.06, mat.dark, -0.2, 0, 0); legA.rotation.z = 0.25; const legB = box(0.06, 0.9, 0.06, mat.dark, 0.2, 0, 0); legB.rotation.z = -0.25;
      g.add(legA, legB, box(0.5, 0.06, 0.06, mat.dark, 0, 0.62, 0));
      const wheel = new T.Mesh(new T.TorusGeometry(0.13, 0.025, 5, 10), mat.iron2); wheel.position.set(0, 0.86, 0); g.add(wheel);
      g.add(box(0.36, 0.26, 0.3, mat.iron, 0, 0, -0.12));
      const lump = new T.DodecahedronGeometry(0.11, 0);
      for (let i = 0; i < 6; i++) { const o = new T.Mesh(lump, mat.coal); o.position.set(-0.22 + (i % 3) * 0.12, 0.06 + (i < 3 ? 0 : 0.08), 0.26); g.add(o); }
      g.add(box(0.24, 0.12, 0.16, mat.iron2, 0.3, 0.04, 0.25));
      g.userData = { wheel };
      return shadowed(g);
    },
    hunters() {
      const g = new T.Group();
      g.add(box(0.6, 0.36, 0.5, M('#6e4a30'), -0.05, 0, -0.08));
      const rf = roof(0.72, 0.62, 0.26, M('#4c3424')); rf.position.set(-0.05, 0.36, -0.08); g.add(rf);
      const sr = roof(0.74, 0.64, 0.27, mat.snow); sr.scale.set(1, 0.5, 1); sr.position.set(-0.05, 0.5, -0.08); g.add(sr);
      g.add(box(0.04, 0.4, 0.04, mat.dark, 0.18, 0, 0.3), box(0.04, 0.4, 0.04, mat.dark, 0.42, 0, 0.3), box(0.3, 0.03, 0.03, mat.dark, 0.3, 0.37, 0.3));
      const hide = new T.Mesh(new T.PlaneGeometry(0.22, 0.24), M('#a67b52', { side: T.DoubleSide })); hide.position.set(0.3, 0.24, 0.31); g.add(hide);
      return shadowed(g);
    },
    cookhouse() {
      const g = new T.Group();
      g.add(box(0.66, 0.38, 0.56, M('#9a6a45')));
      const rf = roof(0.78, 0.68, 0.24, M('#5b3f2a')); rf.position.y = 0.38; g.add(rf);
      g.add(box(0.14, 0.42, 0.14, mat.rock, -0.18, 0.4, -0.1));
      g.add(cyl(0.14, 0.11, 0.14, 8, mat.iron, 0.28, 0, 0.36));
      g.add(cyl(0.12, 0.12, 0.02, 8, mat.glow, 0.28, 0.14, 0.36));
      g.add(box(0.16, 0.12, 0.02, mat.win, 0, 0.15, 0.285));
      shadowed(g);
      g.userData = { steam: new T.Vector3(0.28, 0.3, 0.36) };
      return g;
    },
    infirmary() {
      const g = new T.Group();
      g.add(box(0.72, 0.4, 0.6, mat.white));
      const rf = roof(0.84, 0.72, 0.26, M('#9fb0c8')); rf.position.y = 0.4; g.add(rf);
      g.add(box(0.2, 0.06, 0.02, mat.red, 0, 0.22, 0.305), box(0.06, 0.2, 0.02, mat.red, 0, 0.15, 0.305));
      g.add(box(0.12, 0.1, 0.02, mat.win, 0.25, 0.18, 0.305), box(0.12, 0.1, 0.02, mat.win, -0.25, 0.18, 0.305));
      return shadowed(g);
    },
    hub() {
      const g = new T.Group();
      g.add(cyl(0.3, 0.36, 0.1, 8, mat.iron2));
      g.add(cyl(0.16, 0.22, 0.6, 8, mat.iron, 0, 0.1));
      const band = new T.Mesh(new T.CylinderGeometry(0.2, 0.21, 0.08, 8, 1, true), mat.glow); band.position.y = 0.35; g.add(band);
      g.add(cyl(0.09, 0.12, 0.25, 6, mat.iron2, 0, 0.7));
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2, p = box(0.3, 0.05, 0.05, mat.iron2, Math.cos(a) * 0.32, 0.1, Math.sin(a) * 0.32); p.rotation.y = -a; g.add(p); }
      shadowed(g); band.castShadow = false;
      g.userData = { steam: new T.Vector3(0, 0.95, 0) };
      return g;
    },
  };

  const views = new Map();     // building id → { g, type, born, warmK }
  let ghost = null, ghostView = null;                           // { type, c, r, ok, id } while placing or moving
  const plateGeo = new T.PlaneGeometry(0.96, 0.96); plateGeo.rotateX(-Math.PI / 2);
  const plate = new T.Mesh(plateGeo, new T.MeshBasicMaterial({ color: '#5dff8a', transparent: true, opacity: 0.55, depthWrite: false, depthTest: false }));
  plate.renderOrder = 5; plate.visible = false; scene.add(plate);
  function setGhost(gh) {
    if (ghostView && (!gh || !ghost || gh.type !== ghost.type)) { scene.remove(ghostView); ghostView = null; }
    ghost = gh;
    if (!gh) { plate.visible = false; return; }
    if (!ghostView) {
      ghostView = MAKE[gh.type]();
      ghostView.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.82; m.castShadow = false; } });
      scene.add(ghostView);
    }
  }
  const tmpCol = new T.Color();
  function syncBuildings(dt) {
    const seen = new Set();
    for (const b of S().buildings) {
      seen.add(b.id);
      let v = views.get(b.id);
      if (v && v.type !== b.type) { scene.remove(v.g); views.delete(b.id); v = null; }
      if (!v) {
        const g = MAKE[b.type](); g.position.set(wx(b.c + 0.5), 0, wz(b.r + 0.5));
        scene.add(g); v = { g, type: b.type, born: b.type === 'furnace' ? 1 : 0, warmK: 1 }; views.set(b.id, v);
        if (v.born < 1) g.scale.setScalar(0.01);
      }
      v.g.visible = !(ghost && ghost.id === b.id);
      v.g.position.set(wx(b.c + 0.5), 0, wz(b.r + 0.5));
      if (v.born < 1) { v.born = Math.min(1, v.born + dt * 2.5); const k = v.born; v.g.scale.setScalar(Math.max(0.01, k) * (1 + Math.sin(k * Math.PI) * 0.18)); }
      const u = v.g.userData;
      if (u.tint) {
        const warm = sim.feltAt(b.c + 0.5, b.r + 0.5) >= -5;
        v.warmK = lerp(v.warmK, warm ? 1 : 0, Math.min(1, dt * 2));
        u.tint.color.set(u.coldCol).lerp(tmpCol.set(u.warmCol), v.warmK);
        if (!u.keepCap) u.cap.visible = v.warmK < 0.5;
        const want = v.warmK > 0.5 ? (u.keepCap ? mat.win : mat.door) : (u.keepCap ? mat.winCold : mat.doorCold);
        if (u.door.material !== want) u.door.material = want;
      }
      if (u.wheel) u.wheel.rotation.z += dt * (b.workers.length && sim.isWork() ? 3 : 0);
    }
    for (const [id, v] of views) if (!seen.has(id)) { scene.remove(v.g); views.delete(id); }
  }
  const furnaceView = () => views.get(S().buildings[0].id);

  /* ---------- scenery ---------- */
  function pine(x, z, s) {
    const g = new T.Group();
    const trunk = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 0.3, 5), mat.trunk); trunk.position.y = 0.15; g.add(trunk);
    for (let i = 0; i < 3; i++) {
      const cone = new T.Mesh(new T.ConeGeometry(0.42 - i * 0.1, 0.55, 6), i % 2 ? mat.pine2 : mat.pine); cone.position.y = 0.45 + i * 0.3; g.add(cone);
      const cap = new T.Mesh(new T.ConeGeometry(0.22 - i * 0.05, 0.2, 6), mat.snow); cap.position.y = 0.62 + i * 0.3; g.add(cap);
    }
    g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = x * 3 + z;
    scene.add(shadowed(g));
  }
  {
    let i0 = 7; const rnd = () => { i0 = (i0 * 16807) % 2147483647; return (i0 - 1) / 2147483646; };
    for (let i = 0; i < 110; i++) {
      const a = rnd() * Math.PI * 2, d = 6.6 + rnd() * 8;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.max(Math.abs(x), Math.abs(z)) < 6.3) continue;
      pine(x, z, 0.8 + rnd() * 0.8);
    }
    for (let i = 0; i < 24; i++) {
      const a = rnd() * Math.PI * 2, d = 6.4 + rnd() * 5;
      const r = new T.Mesh(new T.DodecahedronGeometry(0.18 + rnd() * 0.3, 0), mat.rock);
      r.position.set(Math.cos(a) * d, 0.1, Math.sin(a) * d); r.rotation.set(rnd() * 3, rnd() * 3, 0); r.castShadow = r.receiveShadow = true;
      scene.add(r);
    }
  }

  /* ---------- people ---------- */
  const bodyGeo = new T.CapsuleGeometry(0.075, 0.12, 3, 8); bodyGeo.translate(0, 0.15, 0);
  const headGeo = new T.SphereGeometry(0.068, 10, 8); headGeo.translate(0, 0.34, 0);
  const scarfGeo = new T.TorusGeometry(0.06, 0.022, 5, 10); scarfGeo.rotateX(Math.PI / 2); scarfGeo.translate(0, 0.27, 0);
  const pviews = new Map();
  function personView(p) {
    let v = pviews.get(p.id);
    if (!v) {
      const g = new T.Group(), headMat = M('#ffb347', { flatShading: false, roughness: 0.6 });
      [new T.Mesh(bodyGeo, mat.coat), new T.Mesh(headGeo, headMat), new T.Mesh(scarfGeo, mat.scarf)].forEach(o => { o.castShadow = true; g.add(o); });
      g.scale.setScalar(1.45); scene.add(g);
      v = { g, headMat }; pviews.set(p.id, v);
    }
    return v;
  }

  // Lost markers: a small wooden cross that fades
  const crossGeo = (() => {
    const a = new T.BoxGeometry(0.05, 0.4, 0.05); a.translate(0, 0.2, 0);
    const b = new T.BoxGeometry(0.24, 0.05, 0.05); b.translate(0, 0.28, 0);
    const pa = a.toNonIndexed().attributes, pb = b.toNonIndexed().attributes, g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([...pa.position.array, ...pb.position.array], 3));
    g.setAttribute('normal', new T.Float32BufferAttribute([...pa.normal.array, ...pb.normal.array], 3));
    return g;
  })();
  const crosses = new Map();

  /* ---------- tile overlays: placement and selection ---------- */
  const tileGeo = new T.PlaneGeometry(0.92, 0.92); tileGeo.rotateX(-Math.PI / 2);
  const okMat = new T.MeshBasicMaterial({ color: '#5dff8a', transparent: true, opacity: 0.4, depthWrite: false });
  const coldMat = new T.MeshBasicMaterial({ color: '#7fc4ff', transparent: true, opacity: 0.4, depthWrite: false });
  const seamMat = new T.MeshBasicMaterial({ color: '#5dff8a', transparent: true, opacity: 0.5, depthWrite: false, depthTest: false });
  const tiles = [];
  for (let c = 0; c < sim.COLS; c++) for (let r = 0; r < sim.ROWS; r++) {
    const m = new T.Mesh(tileGeo, okMat); m.position.set(wx(c + 0.5), 0.035, wz(r + 0.5)); m.visible = false; m.renderOrder = 3; m.userData = { c, r };
    scene.add(m); tiles.push(m);
  }
  const sel = new T.Mesh(new T.RingGeometry(0.52, 0.6, 32), new T.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, depthWrite: false }));
  sel.rotation.x = -Math.PI / 2; sel.position.y = 0.04; sel.visible = false; sel.renderOrder = 4; scene.add(sel);
  let placing = null, selected = null;

  /* ---------- smoke and snow ---------- */
  const puffs = [];
  for (let i = 0; i < 48; i++) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color: '#7d8799', transparent: true, depthWrite: false, opacity: 0 }));
    s.userData = { life: 0 }; s.visible = false; scene.add(s); puffs.push(s);
  }
  function puff(x, y, z, col) { const s = puffs.find(p => !p.visible); if (!s) return; s.visible = true; s.userData.life = 0; s.position.set(x, y, z); s.material.color.set(col || '#7d8799'); }
  let puffClock = 0;
  const FLAKES = 1100;
  const flakePos = new Float32Array(FLAKES * 3), flakeSpd = new Float32Array(FLAKES);
  for (let i = 0; i < FLAKES; i++) { flakePos[i * 3] = (Math.random() - 0.5) * 20; flakePos[i * 3 + 1] = Math.random() * 8; flakePos[i * 3 + 2] = (Math.random() - 0.5) * 20; flakeSpd[i] = 0.5 + Math.random() * 0.7; }
  const flakeGeo = new T.BufferGeometry(); flakeGeo.setAttribute('position', new T.BufferAttribute(flakePos, 3));
  const flakeMat = new T.PointsMaterial({ color: '#ffffff', size: 3, sizeAttenuation: false, map: puffTex, transparent: true, depthWrite: false, opacity: 0.9 });
  const snow = new T.Points(flakeGeo, flakeMat); snow.frustumCulled = false; scene.add(snow);

  /* ---------- input: pan with momentum, pinch about the fingers, tap, drag the ghost ---------- */
  const ray = new T.Raycaster(), ndc = new T.Vector2(), floor = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3(), hit2 = new T.Vector3();
  const ptrs = new Map(); let moved = 0, pinch0 = 0, zoom0 = zoom, dragGhost = false, lastMove = 0; const grab = { c: 0, r: 0 };
  const camRight = new T.Vector3(), camFwd = new T.Vector3();
  const ZMIN = 0.8, ZMAX = 2.8, BOUND = 5.6;
  function floorAt(x, y, out) {
    const b = cv.getBoundingClientRect();
    ndc.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    return ray.ray.intersectPlane(floor, out);
  }
  function clampTarget() { target.x = Math.max(-BOUND, Math.min(BOUND, target.x)); target.z = Math.max(-BOUND, Math.min(BOUND, target.z)); }
  function pan(dx, dy) {
    const wpp = (cam.right - cam.left) / zoom / cv.clientWidth;
    camRight.setFromMatrixColumn(cam.matrixWorld, 0); camRight.y = 0; camRight.normalize();
    camFwd.setFromMatrixColumn(cam.matrixWorld, 1); camFwd.y = 0; camFwd.normalize();
    target.addScaledVector(camRight, -dx * wpp).addScaledVector(camFwd, dy * wpp / Math.sin(PITCH));
    clampTarget(); placeCam();
  }
  // Zoom so the ground point under (x, y) stays under it.
  function zoomAbout(z, x, y) {
    z = Math.max(ZMIN, Math.min(ZMAX, z));
    const a = floorAt(x, y, hit) ? hit.clone() : null;
    zoom = z; placeCam();
    if (a && floorAt(x, y, hit2)) { target.x += a.x - hit2.x; target.z += a.z - hit2.z; clampTarget(); placeCam(); }
  }
  const tileUnder = (x, y) => floorAt(x, y, hit) ? { c: Math.floor(hit.x + HALF), r: Math.floor(hit.z + HALF) } : null;
  cv.addEventListener('pointerdown', e => {
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* synthetic events */ }
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    glide.to = glide.zoom = null; vel.x = vel.y = 0;
    if (ptrs.size === 1) {
      moved = 0; dragGhost = false;
      if (ghost) { const t = tileUnder(e.clientX, e.clientY); if (t && Math.abs(t.c - ghost.c) <= 1 && Math.abs(t.r - ghost.r) <= 1 && Math.hypot(hit.x - wx(ghost.c + 0.5), hit.z - wz(ghost.r + 0.5)) < 0.95) { dragGhost = true; grab.c = ghost.c - t.c; grab.r = ghost.r - t.r; } }
    }
    if (ptrs.size === 2) { const [a, b] = [...ptrs.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = zoom; moved = 99; dragGhost = false; }
  });
  cv.addEventListener('pointermove', e => {
    const p = ptrs.get(e.pointerId); if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (ptrs.size === 1) {
      moved += Math.abs(dx) + Math.abs(dy);
      if (dragGhost) { const t = tileUnder(e.clientX, e.clientY); if (t) PSV.ui.ghostTo(t.c + grab.c, t.r + grab.r); return; }
      if (moved > 8) {
        pan(dx, dy);
        const now = performance.now(), dtm = Math.max(8, now - (lastMove || now - 16)) / 1000; lastMove = now;
        vel.x = vel.x * 0.4 + (dx / dtm) * 0.6; vel.y = vel.y * 0.4 + (dy / dtm) * 0.6;
      }
    } else if (ptrs.size === 2) {
      const [a, b] = [...ptrs.values()], d = Math.hypot(a.x - b.x, a.y - b.y);
      zoomAbout(zoom0 * d / Math.max(1, pinch0), (a.x + b.x) / 2, (a.y + b.y) / 2);
    }
  });
  const up = e => {
    if (!ptrs.has(e.pointerId)) return;
    ptrs.delete(e.pointerId);
    if (ptrs.size) return;
    if (performance.now() - lastMove > 90 || dragGhost) vel.x = vel.y = 0;    // let go after stopping: no fling
    lastMove = 0;
    if (dragGhost) { dragGhost = false; return; }
    if (moved <= 8 && e.type === 'pointerup') { vel.x = vel.y = 0; const t = tileUnder(e.clientX, e.clientY); if (t) PSV.ui.tileTap(t.c, t.r); }
  };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  cv.addEventListener('wheel', e => { e.preventDefault(); glide.to = glide.zoom = null; zoomAbout(zoom * (e.deltaY < 0 ? 1.1 : 0.9), e.clientX, e.clientY); }, { passive: false });

  // Ease the camera to a tile (and optionally a zoom): tapping a building, the quest's Go, a new ghost.
  function focus(c, r, z) { glide.to = new T.Vector3(wx(c + 0.5), 0, wz(r + 0.5) + 0.35); glide.zoom = z ? Math.max(zoom, z) : null; vel.x = vel.y = 0; }
  function moveCam(dt) {
    if (glide.to) {
      const k = Math.min(1, dt * 6);
      target.x = lerp(target.x, glide.to.x, k); target.z = lerp(target.z, glide.to.z, k);
      if (glide.zoom) zoom = lerp(zoom, glide.zoom, k);
      clampTarget(); placeCam();
      if (Math.hypot(target.x - glide.to.x, target.z - glide.to.z) < 0.01 && (!glide.zoom || Math.abs(zoom - glide.zoom) < 0.01)) glide.to = glide.zoom = null;
    } else if (!ptrs.size && (Math.abs(vel.x) > 4 || Math.abs(vel.y) > 4)) {
      pan(vel.x * dt, vel.y * dt);
      const f = Math.pow(0.04, dt); vel.x *= f; vel.y *= f;     // about 0.6 s of glide
    }
  }

  /* ---------- per frame ---------- */
  const tmpC = new T.Color();
  let clock = 0;
  function draw(dt) {
    const st = S(); if (!st) return;
    clock += dt;
    const t = clock, night = sim.nightness(), storm = sim.stormNow(), lit = st.coal > 0;
    moveCam(dt);
    buildSeams();
    syncBuildings(dt);
    if (ghost && ghostView) {
      const gx = wx(ghost.c + 0.5), gz = wz(ghost.r + 0.5);
      ghostView.position.x = lerp(ghostView.position.x, gx, Math.min(1, dt * 18)); ghostView.position.z = lerp(ghostView.position.z, gz, Math.min(1, dt * 18));
      ghostView.position.y = 0.08 + Math.abs(Math.sin(t * 3)) * 0.06;
      plate.visible = true; plate.position.set(gx, 0.05, gz);
      plate.material.color.set(ghost.ok ? (ghost.cold ? '#7fc4ff' : '#5dff8a') : '#ff5a6b'); plate.material.opacity = 0.45 + Math.sin(t * 5) * 0.12;
    }

    // Sky, fog and light
    tmpC.copy(skyDay).lerp(skyNight, night * 0.88);
    if (storm) tmpC.lerp(storm.whiteout ? skyWhite : skyStorm, storm.whiteout ? 0.7 : 0.45);
    scene.background.lerp(tmpC, Math.min(1, dt * 3));
    scene.fog.color.copy(scene.background);
    scene.fog.near = lerp(scene.fog.near, storm ? (storm.whiteout ? 10 : 15) : 26, Math.min(1, dt * 2));
    scene.fog.far = lerp(scene.fog.far, storm ? (storm.whiteout ? 27 : 34) : 46, Math.min(1, dt * 2));
    hemi.intensity = lerp(1.45, 0.42, night) * (storm ? 1.1 : 1);
    hemi.color.set(night > 0.5 ? '#8fa8d8' : '#cfe0ff');
    sun.intensity = lerp(1.7, 0.32, night) * (storm ? 0.45 : 1);
    sun.color.set(night > 0.5 ? '#9fb7ff' : '#fff1dc');
    const flick = 1 + Math.sin(t * 9) * 0.06 + Math.sin(t * 23) * 0.04;
    fire.intensity = lit ? (3 + st.burn * 2.6 + st.level) * flick * (1 + night * 0.8) : 0.4;
    fire.distance = Math.max(2, st.r * 2.3);

    // Heat glows
    const hs = sim.heatSources();
    hs.forEach((h, i) => {
      const g = glow(i), R = Math.max(0.05, h.r);
      g.heat.visible = g.ring.visible = true;
      g.heat.position.set(wx(h.x), 0.02, wz(h.y)); g.ring.position.set(wx(h.x), 0.03 + i * 0.001, wz(h.y));
      g.heat.scale.set(R * 1.12, R * 1.12, 1);
      g.heat.material.opacity = (lit ? (h.kind === 'hub' ? 0.4 : 0.6) + night * 0.25 : 0.12) * flick;
      g.ring.scale.set(R, R, 1); g.ring.rotation.z = t * (i % 2 ? -0.15 : 0.12);
      g.ring.material.color.set(storm ? '#a7d3ff' : '#ffc27a'); g.ring.material.opacity = lit ? 0.85 : 0.35;
    });
    for (let i = hs.length; i < glows.length; i++) glows[i].heat.visible = glows[i].ring.visible = false;

    // Furnace fire and level
    const fv = furnaceView();
    if (fv) {
      const u = fv.g.userData;
      u.flames.forEach((f, i) => { f.visible = lit; f.scale.set(1, (0.65 + st.burn * 0.25) * (1 + Math.sin(t * (13 + i * 5)) * 0.12), 1); f.rotation.y = t * (2 + i); });
      if (u.extra.children.length !== st.level - 1) {
        u.extra.clear();
        for (let l = 1; l < st.level; l++) { const ring = new T.Mesh(new T.TorusGeometry(0.5 + l * 0.04, 0.035, 5, 16), mat.iron2); ring.rotation.x = Math.PI / 2; ring.position.y = 0.2 + l * 0.18; u.extra.add(ring); }
        fv.g.scale.setScalar(1 + 0.1 * (st.level - 1));
      }
    }
    mat.glow.color.set(lit ? '#ffb347' : '#5a2c1c');

    // People
    const seenP = new Set();
    for (const p of st.people) {
      const v = personView(p); seenP.add(p.id);
      v.g.visible = p.away <= 0;
      v.headMat.color.set(sim.status(p).col);
      const shiver = p.cold > 0.25 ? Math.sin(t * 45) * p.cold * 0.025 : 0;
      const bob = p.moving ? Math.abs(Math.sin(t * 10)) * 0.03 : 0;
      v.g.position.set(wx(p.x) + shiver, bob, wz(p.y)); v.g.rotation.y = p.face;
    }
    for (const [id, v] of pviews) if (!seenP.has(id)) { scene.remove(v.g); v.headMat.dispose(); pviews.delete(id); }

    // Lost markers
    for (const m of st.marks) {
      let c = crosses.get(m);
      if (!c) { c = new T.Mesh(crossGeo, mat.cross.clone()); c.position.set(wx(m.x), 0, wz(m.y)); c.castShadow = true; scene.add(c); crosses.set(m, c); }
      c.material.opacity = Math.max(0, Math.min(1, (12 - (st.t - m.t)) / 4));
    }
    for (const [m, c] of crosses) if (!st.marks.includes(m)) { scene.remove(c); c.material.dispose(); crosses.delete(m); }

    // Placement tiles: green where it can go and it is warm enough to live, blue where it can go but it is cold
    for (const m of tiles) {
      if (!placing) { m.visible = false; continue; }
      const { c, r } = m.userData, why = sim.canBuild(placing, c, r, ghost && ghost.id);
      m.visible = !why && !(ghost && ghost.c === c && ghost.r === r);
      if (m.visible) m.material = BD[placing].seam ? seamMat : sim.feltAt(c + 0.5, r + 0.5) >= -5 ? okMat : coldMat;
    }
    okMat.opacity = 0.2 + Math.sin(t * 4) * 0.06; seamMat.opacity = 0.32 + Math.sin(t * 5) * 0.12; coldMat.opacity = 0.16 + Math.sin(t * 4) * 0.05;
    if (selected) { sel.visible = true; sel.position.set(wx(selected.c + 0.5), 0.04, wz(selected.r + 0.5)); sel.scale.setScalar(1 + Math.sin(t * 5) * 0.05); } else sel.visible = false;

    // Smoke: furnace chimney, cookhouse pot, hubs, warm cabins
    puffClock -= dt;
    if (puffClock <= 0) {
      puffClock = 0.35 / (1 + st.burn);
      if (lit) { const k = 1 + 0.1 * (st.level - 1); puff(0.18 * k, 1.65 * k, -0.12 * k); }
      for (const b of st.buildings) {
        const v = views.get(b.id); if (!v || Math.random() > 0.3) continue;
        const s = v.g.userData.steam || (v.g.userData.chimney && v.warmK > 0.5 ? v.g.userData.chimney : null); if (!s) continue;
        if (b.type === 'hub' && !lit) continue;
        puff(v.g.position.x + s.x, s.y, v.g.position.z + s.z, b.type === 'cabin' ? '#8a93a3' : '#e8eef6');
      }
    }
    for (const s of puffs) {
      if (!s.visible) continue;
      const u = s.userData; u.life += dt;
      s.position.y += dt * 0.6; s.position.x += dt * (storm ? 1.2 : 0.18); s.position.z += dt * (storm ? 0.5 : 0.05);
      const k = u.life / 3.2;
      s.scale.setScalar(0.22 + k * 0.9);
      s.material.opacity = Math.max(0, 0.32 * (1 - k));
      if (k >= 1) s.visible = false;
    }

    // Snowfall
    const visible = storm ? FLAKES : 380, wind = storm ? (storm.whiteout ? 4.5 : 3.2) : 0.25, fall = storm ? 2.4 : 0.7;
    flakeGeo.setDrawRange(0, visible);
    for (let i = 0; i < visible; i++) {
      const j = i * 3;
      flakePos[j] += dt * (wind * flakeSpd[i] + Math.sin(t * 1.3 + i) * 0.08);
      flakePos[j + 1] -= dt * fall * flakeSpd[i];
      flakePos[j + 2] += dt * Math.cos(t * 0.9 + i) * 0.06;
      if (flakePos[j + 1] < 0) { flakePos[j + 1] = 8; flakePos[j] = target.x + (Math.random() - 0.5) * 20; flakePos[j + 2] = target.z + (Math.random() - 0.5) * 20; }
      if (flakePos[j] > target.x + 10) flakePos[j] -= 20;
    }
    flakeGeo.attributes.position.needsUpdate = true;
    flakeMat.size = (storm ? 3.2 : 2.4) * renderer.getPixelRatio() * Math.sqrt(zoom);

    renderer.render(scene, cam);
  }

  resize();
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
  PSV.view = {
    kind: '3d', draw, renderer, scene, cam,
    setPlacing(type) { placing = type; },
    setGhost, focus,
    select(tile) { selected = tile; },
    project(c, r) { return this.at(c + 0.5, r + 0.5, 0); },
    // Screen position of a sim point (x, y in tile units) at height h: for the bubbles, the action ring, the ✓.
    at(x, y, h) { const v = new T.Vector3(wx(x), h || 0, wz(y)).project(cam); const b = cv.getBoundingClientRect(); return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height }; },
    get zoom() { return zoom; },
    reset() { setGhost(null); views.forEach(v => scene.remove(v.g)); views.clear(); pviews.forEach(v => scene.remove(v.g)); pviews.clear(); seamKey = ''; },
  };
})();
