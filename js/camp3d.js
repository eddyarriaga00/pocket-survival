/* PocketSurvival: the 3D camp. three.js r159 (window.THREE, loaded in index.html as the sister games do), an
   orthographic camera at an isometric angle, low-poly models built in code (canvas textures, no image files), one
   shadow-casting sun or moon, the furnace's firelight, and additive halos for everything that glows.
   Drag to pan (it glides on), pinch (or wheel) to zoom about your fingers, tap a tile; while placing, drag the ghost
   building itself to move it. Draws js/sim.js; tile (c, r) maps to world x = c + .5 - 5.5, z = r + .5 - 5.5.
   ?hq keeps full resolution even when frames are slow (screenshots). */
(function () {
  'use strict';
  const T = window.THREE, PSV = window.PSV, sim = PSV.sim, BD = PSV.BUILD;
  const cv = document.getElementById('view');
  const HALF = sim.COLS / 2;
  const wx = x => x - HALF, wz = y => y - HALF;          // tile units (sim) → world
  const lerp = (a, b, k) => a + (b - a) * k;
  const S = () => sim.S;
  const HQ = /[?&]hq\b/.test(location.search);
  let seed = 7;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };

  /* ---------- renderer, scene, camera ---------- */
  const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  let pixelRatio = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(pixelRatio);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  const skyDay = new T.Color('#b4c8e4'), skyNight = new T.Color('#0f1930'), skyStorm = new T.Color('#c9d6e6'), skyWhite = new T.Color('#e6edf5');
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

  /* ---------- light: warm low sun, blue sky bounce (so shadows read blue, like snow) ---------- */
  const hemi = new T.HemisphereLight('#d6e4ff', '#7d8fb0', 1.25);
  scene.add(hemi);
  const sun = new T.DirectionalLight('#ffe2bd', 1.9);
  sun.position.set(-6, 12, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 30 });
  sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);
  const fire = new T.PointLight('#ff8a3a', 6, 7, 1.2);
  fire.position.set(0, 1.0, 0);
  scene.add(fire);

  /* ---------- canvas textures ---------- */
  function tex(w, h, paint) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    paint(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  const rrect = (g, x, y, w, h, r) => { g.beginPath(); if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h); g.fill(); };
  const glowTex = tex(256, 256, (g, n) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, 'rgba(255,170,80,1)'); r.addColorStop(0.5, 'rgba(255,120,50,.45)'); r.addColorStop(0.85, 'rgba(255,100,40,.12)'); r.addColorStop(1, 'rgba(255,90,30,0)');
    g.fillStyle = r; g.fillRect(0, 0, n, n);
  });
  const ringTex = tex(512, 512, (g, n) => { g.strokeStyle = '#fff'; g.lineWidth = 6; g.setLineDash([22, 26]); g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 6, 0, Math.PI * 2); g.stroke(); });
  const puffTex = tex(64, 64, (g, n) => { const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.4, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n); });
  // Snow: soft blue-grey drifts and a fine sparkle. Drawn wrapped so it tiles.
  const snowTex = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#edf2f9'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 70; i++) {
      const x = rnd() * w, y = rnd() * h, r = 24 + rnd() * 70, col = rnd() < 0.55 ? '196,212,238' : '255,255,255', a = 0.25 + rnd() * 0.3;
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
        const gr = g.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r); gr.addColorStop(0, `rgba(${col},${a})`); gr.addColorStop(1, `rgba(${col},0)`);
        g.fillStyle = gr; g.fillRect(x + ox - r, y + oy - r, r * 2, r * 2);
      }
    }
    for (let i = 0; i < 6000; i++) { g.fillStyle = `rgba(${rnd() < 0.5 ? '160,182,215' : '255,255,255'},${0.12 + rnd() * 0.35})`; const s = 1 + rnd() * 1.6; g.fillRect(rnd() * w, rnd() * h, s, s); }
  });
  snowTex.wrapS = snowTex.wrapT = T.RepeatWrapping; snowTex.repeat.set(7, 7);
  const stoneTex = tex(256, 256, (g, w, h) => {
    g.fillStyle = '#4b5260'; g.fillRect(0, 0, w, h);
    const n = 7, s = w / n;
    for (let j = 0; j < n + 1; j++) for (let i = -1; i < n + 1; i++) {
      g.fillStyle = `hsl(${214 + rnd() * 12},${6 + rnd() * 6}%,${52 + rnd() * 18}%)`;
      rrect(g, i * s + (j % 2) * s / 2 + 2 + rnd() * 2, j * s + 2 + rnd() * 2, s - 5 - rnd() * 3, s - 5 - rnd() * 3, 6);
    }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(255,255,255,${0.2 + rnd() * 0.5})`; g.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); }
  });
  const logTex = tex(128, 128, (g, w, h) => {
    const n = 6, s = h / n;
    for (let i = 0; i < n; i++) {
      const gr = g.createLinearGradient(0, i * s, 0, (i + 1) * s);
      gr.addColorStop(0, '#4a2f1b'); gr.addColorStop(0.2, '#9b6b42'); gr.addColorStop(0.55, '#835733'); gr.addColorStop(1, '#3a2414');
      g.fillStyle = gr; g.fillRect(0, i * s, w, s);
      g.strokeStyle = 'rgba(45,28,14,.35)'; g.lineWidth = 1;
      for (let k = 0; k < 3; k++) { const y = i * s + 4 + rnd() * (s - 8); g.beginPath(); g.moveTo(rnd() * 30, y); g.lineTo(60 + rnd() * 68, y + rnd() * 2 - 1); g.stroke(); }
    }
  });
  logTex.wrapS = logTex.wrapT = T.RepeatWrapping;
  const plankTex = tex(128, 128, (g, w, h) => {
    const n = 5, s = w / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = `hsl(28,${34 + rnd() * 10}%,${30 + rnd() * 10}%)`; g.fillRect(i * s, 0, s, h);
      g.fillStyle = 'rgba(30,18,8,.55)'; g.fillRect(i * s, 0, 2, h);
      g.fillStyle = 'rgba(255,230,200,.08)'; g.fillRect(i * s + 3, 0, 3, h);
      g.fillStyle = 'rgba(30,18,8,.6)'; g.fillRect(i * s + s / 2 - 2, 10 + rnd() * 20, 3, 3); g.fillRect(i * s + s / 2 - 2, 90 + rnd() * 20, 3, 3);
    }
  });
  const flagTex = tex(64, 42, (g, w, h) => { g.fillStyle = '#f4f6fa'; g.fillRect(0, 0, w, h); g.fillStyle = '#d23a3a'; g.fillRect(w / 2 - 6, 6, 12, h - 12); g.fillRect(w / 2 - 18, h / 2 - 6, 36, 12); });

  /* ---------- materials ---------- */
  const M = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0, flatShading: true }, o));
  const mat = {
    snow: M('#eef3f9', { roughness: 0.95 }), iron: M('#2a3346', { roughness: 0.55, metalness: 0.4 }), iron2: M('#3d4964', { roughness: 0.5, metalness: 0.45 }),
    brass: M('#a8793a', { roughness: 0.4, metalness: 0.6 }),
    glow: new T.MeshBasicMaterial({ color: '#ffb347' }), flame: new T.MeshBasicMaterial({ color: '#ffe08a' }), flame2: new T.MeshBasicMaterial({ color: '#ff6a2b' }), flame3: new T.MeshBasicMaterial({ color: '#ff9a3c' }),
    coal: M('#1d2027', { roughness: 0.45, metalness: 0.15 }), seam: M('#30343d', { roughness: 0.4, metalness: 0.2 }), wood: M('#7a5232'), dark: M('#4b3323'), darker: M('#33231a'),
    stone: M('#8a93a3'), stone2: M('#6f7889'), plaza: M('#ffffff', { map: stoneTex, flatShading: false, roughness: 0.9 }),
    log: M('#ffffff', { map: logTex }), plank: M('#ffffff', { map: plankTex }), white: M('#e9edf2'), red: M('#c0392b'), bone: M('#e8dcc0'), hide: M('#a67b52', { side: T.DoubleSide }),
    win: new T.MeshBasicMaterial({ color: '#ffc46e' }), winCold: M('#2a3550'),
    door: new T.MeshBasicMaterial({ color: '#ffc46e', side: T.DoubleSide }), doorCold: M('#263148', { side: T.DoubleSide }),
    ice: M('#d6ecff', { roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.9 }),
    cross: M('#6b4a30', { transparent: true }), rope: M('#b49a6e'),
  };
  const vcMat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.88, flatShading: true });
  const shadowed = o => { o.traverse(m => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); return o; };
  const box = (w, h, d, m, x, y, z) => { const o = new T.Mesh(new T.BoxGeometry(w, h, d), m); o.position.set(x || 0, (y || 0) + h / 2, z || 0); return o; };
  const cyl = (rt, rb, h, seg, m, x, y, z) => { const o = new T.Mesh(new T.CylinderGeometry(rt, rb, h, seg), m); o.position.set(x || 0, (y || 0) + h / 2, z || 0); return o; };
  const cone = (r, h, seg, m, x, y, z) => { const o = new T.Mesh(new T.ConeGeometry(r, h, seg), m); o.position.set(x || 0, (y || 0) + h / 2, z || 0); return o; };
  // Geometry helpers for merged, vertex-coloured scenery (one draw call per kind of tree, rock, fence...)
  const gBox = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x || 0, (y || 0) + h / 2, z || 0);
  const gCyl = (rt, rb, h, seg, x, y, z) => new T.CylinderGeometry(rt, rb, h, seg).translate(x || 0, (y || 0) + h / 2, z || 0);
  const gCone = (r, h, seg, x, y, z) => new T.ConeGeometry(r, h, seg).translate(x || 0, (y || 0) + h / 2, z || 0);
  const tmpCol = new T.Color();
  function merge(parts) {
    const list = parts.map(([g, c]) => [g.index ? g.toNonIndexed() : g, c]);
    const n = list.reduce((s, [g]) => s + g.attributes.position.count, 0);
    const pos = new Float32Array(n * 3), col = new Float32Array(n * 3); let o = 0;
    for (const [g, c] of list) {
      pos.set(g.attributes.position.array, o * 3); tmpCol.set(c);
      for (let i = 0; i < g.attributes.position.count; i++) { col[(o + i) * 3] = tmpCol.r; col[(o + i) * 3 + 1] = tmpCol.g; col[(o + i) * 3 + 2] = tmpCol.b; }
      o += g.attributes.position.count;
    }
    const out = new T.BufferGeometry();
    out.setAttribute('position', new T.BufferAttribute(pos, 3)); out.setAttribute('color', new T.BufferAttribute(col, 3));
    out.computeVertexNormals();
    return out;
  }
  const dummy = new T.Object3D();
  function instances(geo, list, shadow, parent) {
    const im = new T.InstancedMesh(geo, vcMat, list.length);
    list.forEach((p, i) => { dummy.position.set(p.x, p.y || 0, p.z); dummy.rotation.set(p.rx || 0, p.ry || 0, 0); dummy.scale.set(p.s, p.sy || p.s, p.s); dummy.updateMatrix(); im.setMatrixAt(i, dummy.matrix); });
    im.castShadow = shadow !== false; im.receiveShadow = true;
    (parent || scene).add(im); return im;
  }
  const GEOS = {};
  // Additive glow sprites: windows, fires, lanterns. k is the brightness at night.
  function halo(size, color, k) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color, transparent: true, depthWrite: false, depthTest: false, blending: T.AdditiveBlending }));
    s.scale.setScalar(size); s.userData = { k: k || 0.7, size }; s.renderOrder = 7; return s;
  }

  /* ---------- ground: snow, the plaza, trodden paths, the road out ---------- */
  const groundGeo = new T.PlaneGeometry(44, 44, 88, 88);
  groundGeo.rotateX(-Math.PI / 2);
  {
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = Math.max(Math.abs(x), Math.abs(z));
      let out = Math.max(0, Math.min(1, (d - 6.2) / 2.5));
      if (x < 0) out *= Math.min(1, Math.max(0, (Math.abs(z) - 0.6) / 1.4));   // the road west stays flat
      const n = Math.sin(x * 0.9 + z * 0.4) * 0.5 + Math.sin(z * 1.3 - x * 0.7) * 0.35 + Math.sin(x * 2.1 + z * 1.7) * 0.15;
      pos.setY(i, out * (0.35 + n * 0.5) - 0.01);
    }
    groundGeo.computeVertexNormals();
  }
  const ground = new T.Mesh(groundGeo, new T.MeshStandardMaterial({ color: '#ffffff', map: snowTex, roughness: 0.92 }));
  ground.receiveShadow = true;
  scene.add(ground);
  const grid = (() => {
    const pts = [];
    for (let i = 0; i <= sim.COLS; i++) pts.push(i - HALF, 0.012, -HALF, i - HALF, 0.012, HALF, -HALF, 0.012, i - HALF, HALF, 0.012, i - HALF);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: '#6d86ad', transparent: true, opacity: 0.28 })); l.visible = false;
    scene.add(l); return l;
  })();
  const plaza = new T.Mesh(new T.CircleGeometry(1.22, 8).rotateX(-Math.PI / 2).rotateY(Math.PI / 8), mat.plaza);
  plaza.position.set(wx(sim.FC + 0.5), 0.004, wz(sim.FR + 0.5)); plaza.receiveShadow = true; scene.add(plaza);
  // Paths: redrawn when the buildings change. Canvas px = world (x + 5.5) * 32, (z + 5.5) * 32.
  const pathCv = document.createElement('canvas'); pathCv.width = pathCv.height = 352;
  const pathTex = new T.CanvasTexture(pathCv); pathTex.colorSpace = T.SRGBColorSpace;
  const paths = new T.Mesh(new T.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: pathTex, transparent: true, depthWrite: false, roughness: 1 }));
  paths.position.y = 0.006; paths.receiveShadow = true; paths.renderOrder = 0; scene.add(paths);
  function trodden(g, x, z, tx, tz, bend) {
    const mx = (x + tx) / 2 + (z - tz) * bend, mz = (z + tz) / 2 - (x - tx) * bend;
    g.lineCap = 'round';
    for (const [w, a] of [[22, 0.1], [12, 0.18], [5, 0.16]]) { g.strokeStyle = `rgba(112,132,165,${a})`; g.lineWidth = w; g.beginPath(); g.moveTo(x, z); g.quadraticCurveTo(mx, mz, tx, tz); g.stroke(); }
    g.fillStyle = 'rgba(88,106,140,.34)';
    const len = Math.hypot(tx - x, tz - z), steps = Math.max(4, Math.floor(len / 7));
    for (let i = 1; i < steps; i++) {
      const t = i / steps, u = 1 - t, px = u * u * x + 2 * u * t * mx + t * t * tx, pz = u * u * z + 2 * u * t * mz + t * t * tz, sd = i % 2 ? 2.4 : -2.4;
      g.beginPath(); g.ellipse(px + sd, pz - sd * 0.3, 1.5, 2.3, 0.6, 0, Math.PI * 2); g.fill();
    }
  }
  let pathKey = '';
  function drawPaths() {
    const key = S().buildings.map(b => b.type[0] + b.c + ',' + b.r).join(';'); if (key === pathKey) return; pathKey = key;
    const g = pathCv.getContext('2d'), P = 32, cx = (sim.FC + 0.5) * P, cz = (sim.FR + 0.5) * P;
    g.clearRect(0, 0, 352, 352);
    const yard = g.createRadialGradient(cx, cz, 30, cx, cz, 95); yard.addColorStop(0, 'rgba(112,132,165,.22)'); yard.addColorStop(1, 'rgba(112,132,165,0)');
    g.fillStyle = yard; g.fillRect(0, 0, 352, 352);
    trodden(g, 0, cz, cx - 36, cz, 0.05);
    for (const b of S().buildings) if (b.type !== 'furnace') trodden(g, (b.c + 0.5) * P, (b.r + 0.5) * P + 10, cx, cz, 0.12 * ((b.c + b.r) % 2 ? 1 : -1));
    pathTex.needsUpdate = true;
  }
  {
    const roadTex = tex(512, 64, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(112,132,165,0)'); gr.addColorStop(0.3, 'rgba(112,132,165,.22)'); gr.addColorStop(0.7, 'rgba(112,132,165,.22)'); gr.addColorStop(1, 'rgba(112,132,165,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(90,108,140,.35)'; g.lineWidth = 2; for (const y of [26, 38]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y + 1); g.stroke(); }   // sledge runners
      g.fillStyle = 'rgba(92,110,142,.3)'; for (let x = 4; x < w; x += 9) { g.beginPath(); g.ellipse(x, 32 + (x % 18 ? 4 : -4), 2.2, 1.4, 0, 0, Math.PI * 2); g.fill(); }
    });
    const road = new T.Mesh(new T.PlaneGeometry(12, 1.3).rotateX(-Math.PI / 2), new T.MeshStandardMaterial({ map: roadTex, transparent: true, depthWrite: false, roughness: 1 }));
    road.position.set(-HALF - 6, 0.006, 0); road.receiveShadow = true; scene.add(road);
  }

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
  const doorGeo = new T.BufferGeometry(); doorGeo.setAttribute('position', new T.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, 0.28, 0], 3)); doorGeo.computeVertexNormals();
  // A gable roof: a triangular prism along x, ridge up.
  function roof(w, d, h, m) {
    const s = new T.Shape(); s.moveTo(-d / 2, 0); s.lineTo(d / 2, 0); s.lineTo(0, h); s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: false }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2);
    return new T.Mesh(g, m);
  }
  // Roof with snow on it and icicles along the front eave.
  function snowRoof(g, w, d, h, y, m, x, z, icicles) {
    const rf = roof(w, d, h, m); rf.position.set(x || 0, y, z || 0); g.add(rf);
    const sr = roof(w + 0.03, d + 0.03, h + 0.02, mat.snow); sr.scale.set(1, 0.5, 1); sr.position.set(x || 0, y + h * 0.48, z || 0); g.add(sr);
    for (let i = 0; i < (icicles || 0); i++) {
      const len = 0.05 + ((i * 7) % 5) * 0.018, ic = new T.Mesh(new T.ConeGeometry(0.016, len, 4), mat.ice);
      ic.rotation.x = Math.PI; ic.position.set((x || 0) - w / 2 + 0.06 + i * (w - 0.12) / Math.max(1, icicles - 1), y - len / 2, (z || 0) + d / 2 - 0.01); g.add(ic);
    }
    return rf;
  }
  const at = (o, x, y, z) => { o.position.set(x, y, z); return o; };

  const MAKE = {
    furnace() {
      const g = new T.Group(), A = Math.PI / 4;           // the camera looks from +x +z: faces at angle A face it
      g.add(cyl(0.8, 0.86, 0.09, 8, mat.stone2), cyl(0.68, 0.74, 0.1, 8, mat.stone, 0, 0.09));
      g.add(cyl(0.46, 0.55, 0.62, 8, mat.iron, 0, 0.19));
      for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4 + Math.PI / 8, rib = box(0.06, 0.64, 0.07, mat.iron2, Math.cos(a) * 0.5, 0.18, Math.sin(a) * 0.5); rib.rotation.y = Math.PI / 2 - a; g.add(rib); }
      for (const k of [-1, 0, 1]) { const a = A + k * 0.36, s = box(0.05, 0.24, 0.03, mat.glow, Math.cos(a) * 0.53, 0.42, Math.sin(a) * 0.53); s.rotation.y = Math.PI / 2 - a; g.add(s); }
      const door = box(0.24, 0.16, 0.04, mat.glow, Math.cos(A) * 0.55, 0.2, Math.sin(A) * 0.55); door.rotation.y = Math.PI / 2 - A; g.add(door);
      const rim = new T.Mesh(new T.TorusGeometry(0.48, 0.045, 6, 16), mat.brass); rim.rotation.x = Math.PI / 2; rim.position.y = 0.82; g.add(rim);
      g.add(cyl(0.5, 0.46, 0.08, 8, mat.iron2, 0, 0.8));
      g.add(cyl(0.4, 0.4, 0.02, 8, mat.glow, 0, 0.87));
      g.add(cyl(0.09, 0.11, 0.95, 8, mat.iron2, -0.3, 0.7, -0.3), cyl(0.16, 0.1, 0.1, 8, mat.iron, -0.3, 1.65, -0.3));
      const fa = cone(0.26, 0.55, 7, mat.flame2, 0, 0.86), fb = cone(0.18, 0.46, 7, mat.flame3, 0.03, 0.88, 0.04), fc = cone(0.1, 0.34, 6, mat.flame, 0.02, 0.9, 0.05);
      const fd = cone(0.07, 0.26, 5, mat.flame2, 0.2, 0.86, -0.08), fe = cone(0.06, 0.22, 5, mat.flame3, -0.18, 0.86, 0.12);
      g.add(fa, fb, fc, fd, fe);
      const lump = new T.DodecahedronGeometry(0.09, 0);
      for (let i = 0; i < 14; i++) { const a = i * 2.39, r = 0.06 + (i % 4) * 0.06; const o = new T.Mesh(lump, mat.coal); o.position.set(0.78 + Math.cos(a) * r * 0.7, 0.05 + (i < 4 ? 0.1 : 0), 0.5 + Math.sin(a) * r * 0.7); o.rotation.set(i, i * 2, 0); g.add(o); }
      const sh = box(0.03, 0.4, 0.03, mat.wood, 0.95, 0, 0.35); sh.rotation.z = 0.5; g.add(sh);
      const extra = new T.Group(); g.add(extra);
      shadowed(g); [fa, fb, fc, fd, fe].forEach(f => { f.castShadow = false; f.receiveShadow = false; });
      const h1 = halo(2.6, '#ff9a4a', 0.75); h1.position.set(0, 1.15, 0); h1.userData.fire = true;
      const h2 = halo(1.0, '#ff7a2a', 0.8); h2.position.set(Math.cos(A) * 0.62, 0.3, Math.sin(A) * 0.62); h2.userData.fire = true;
      g.add(h1, h2);
      g.userData = { flames: [fa, fb, fc, fd, fe], extra, halos: [h1, h2], smoke: new T.Vector3(-0.3, 1.8, -0.3) };
      return g;
    },
    tent() {
      const g = new T.Group(), m1 = M('#c86a32'), m2 = M('#a5522a');
      g.add(new T.Mesh(new T.CylinderGeometry(0.26, 0.46, 0.3, 4, 1).rotateY(Math.PI / 4).translate(0, 0.15, 0), m1));
      g.add(new T.Mesh(new T.ConeGeometry(0.26, 0.34, 4).rotateY(Math.PI / 4).translate(0, 0.47, 0), m2));
      for (let i = 0; i < 3; i++) { const p = cyl(0.012, 0.012, 0.22, 4, mat.dark, 0, 0.52); p.rotation.set(0.35 * Math.cos(i * 2.1), 0, 0.35 * Math.sin(i * 2.1)); g.add(p); }
      const door = new T.Mesh(doorGeo, mat.door); door.position.set(0, 0.01, 0.325); door.rotation.x = -0.42; g.add(door);
      const cap = new T.Mesh(new T.ConeGeometry(0.21, 0.26, 4).rotateY(Math.PI / 4).translate(0, 0.52, 0), mat.snow); g.add(cap);
      for (const [x, z, s] of [[-0.36, 0.2, 0.13], [0.3, -0.33, 0.11], [0.38, 0.26, 0.09]]) { const d = new T.Mesh(new T.SphereGeometry(s, 7, 5), mat.snow); d.scale.y = 0.45; d.position.set(x, 0, z); g.add(d); }
      shadowed(g);
      const h = halo(0.9, '#ffb060', 0.7); h.position.set(0, 0.14, 0.42); g.add(h);
      g.userData = { tints: [{ m: m1, warm: '#c86a32', cold: '#7088ad' }, { m: m2, warm: '#a5522a', cold: '#5d7398' }], cap, wins: [[door, mat.door, mat.doorCold]], halos: [h] };
      return g;
    },
    cabin() {
      const g = new T.Group(), m = mat.log.clone();
      g.add(box(0.74, 0.42, 0.6, m));
      for (const [x, z] of [[-0.37, 0.3], [0.37, 0.3], [-0.37, -0.3], [0.37, -0.3]]) g.add(cyl(0.035, 0.035, 0.44, 6, mat.dark, x, 0, z));
      snowRoof(g, 0.88, 0.78, 0.3, 0.42, M('#4e3626'), 0, 0, 7);
      g.add(box(0.13, 0.38, 0.13, mat.stone, 0.22, 0.5, -0.12), box(0.16, 0.04, 0.16, mat.stone2, 0.22, 0.88, -0.12));
      const w1 = box(0.16, 0.13, 0.02, mat.win, 0.15, 0.17, 0.305), w2 = box(0.02, 0.13, 0.16, mat.win, 0.375, 0.17, 0);
      g.add(w1, w2, box(0.15, 0.27, 0.02, mat.darker, -0.16, 0, 0.305));
      g.add(box(0.2, 0.02, 0.04, mat.snow, 0.15, 0.24, 0.32));
      shadowed(g);
      const h1 = halo(0.8, '#ffb060', 0.75), h2 = halo(0.7, '#ffb060', 0.6); h1.position.set(0.15, 0.23, 0.36); h2.position.set(0.42, 0.23, 0); g.add(h1, h2);
      g.userData = { tints: [{ m, warm: '#ffffff', cold: '#a6bcdc' }], wins: [[w1, mat.win, mat.winCold], [w2, mat.win, mat.winCold]], halos: [h1, h2], chimney: new T.Vector3(0.22, 0.95, -0.12) };
      return g;
    },
    woodyard() {
      const g = new T.Group();
      for (const [x, z] of [[-0.32, -0.27], [0.32, -0.27], [-0.32, 0.17], [0.32, 0.17]]) g.add(cyl(0.03, 0.035, 0.44, 6, mat.dark, x, 0, z));
      g.add(box(0.78, 0.05, 0.6, mat.plank, 0, 0.44, -0.05), box(0.8, 0.04, 0.62, mat.snow, 0, 0.49, -0.05));
      const logG = new T.CylinderGeometry(0.055, 0.055, 0.56, 7); logG.rotateZ(Math.PI / 2);
      [[0, 0], [1, 0], [2, 0], [3, 0], [0.5, 1], [1.5, 1], [2.5, 1], [1, 2], [2, 2]].forEach(([i, l]) => { const o = new T.Mesh(logG, mat.log); o.position.set(-0.02, 0.055 + l * 0.095, -0.24 + i * 0.11); g.add(o); });
      g.add(cyl(0.1, 0.11, 0.13, 8, mat.wood, 0.3, 0, 0.36), cyl(0.1, 0.1, 0.005, 8, M('#c9a478'), 0.3, 0.13, 0.36));
      const handle = box(0.02, 0.22, 0.02, mat.wood, 0.3, 0.12, 0.36); handle.rotation.z = -0.5; g.add(handle);
      const head = box(0.08, 0.04, 0.02, mat.iron2, 0.34, 0.15, 0.36); head.rotation.z = -0.5; g.add(head);
      const chips = new T.Mesh(new T.CircleGeometry(0.22, 9).rotateX(-Math.PI / 2), M('#c9a478')); chips.position.set(0.25, 0.006, 0.34); g.add(chips);
      for (let i = 0; i < 4; i++) { const s = box(0.05, 0.16, 0.05, mat.log, -0.3 + i * 0.07, 0, 0.36); s.rotation.y = i; g.add(s); }
      return shadowed(g);
    },
    coalmine() {
      const g = new T.Group();
      const legA = box(0.06, 1.0, 0.06, mat.dark, -0.2, 0, 0); legA.rotation.z = 0.22; const legB = box(0.06, 1.0, 0.06, mat.dark, 0.2, 0, 0); legB.rotation.z = -0.22;
      const legC = box(0.05, 0.9, 0.05, mat.dark, 0, 0, -0.22); legC.rotation.x = -0.25;
      g.add(legA, legB, legC, box(0.5, 0.06, 0.06, mat.dark, 0, 0.7, 0), box(0.34, 0.05, 0.05, mat.dark, 0, 0.4, 0));
      const wheel = new T.Mesh(new T.TorusGeometry(0.14, 0.022, 5, 12), mat.iron2); wheel.position.set(0, 0.95, 0); g.add(wheel);
      for (let i = 0; i < 3; i++) { const sp = new T.Mesh(new T.BoxGeometry(0.012, 0.27, 0.012), mat.iron2); sp.rotation.z = i * Math.PI / 3; wheel.add(sp); }
      g.add(cyl(0.006, 0.006, 0.6, 4, mat.rope, 0.14, 0.35, 0));
      g.add(box(0.38, 0.26, 0.3, mat.plank, 0, 0, -0.14)); snowRoof(g, 0.44, 0.36, 0.14, 0.26, mat.darker, 0, -0.14, 0);
      for (const x of [-0.07, 0.07]) g.add(box(0.015, 0.015, 0.5, mat.iron2, x, 0.005, 0.2));
      const cart = new T.Group(); cart.add(box(0.2, 0.1, 0.15, mat.iron, 0, 0.03, 0));
      const lump = new T.DodecahedronGeometry(0.06, 0);
      for (let i = 0; i < 4; i++) cart.add(at(new T.Mesh(lump, mat.coal), -0.05 + (i % 2) * 0.1, 0.14, -0.03 + (i >> 1) * 0.06));
      cart.position.set(0, 0, 0.32); cart.rotation.y = Math.PI / 2; g.add(cart);
      const heap = cone(0.2, 0.16, 7, mat.coal, -0.3, 0, 0.28); g.add(heap);
      for (let i = 0; i < 5; i++) g.add(at(new T.Mesh(lump, mat.coal), -0.3 + Math.cos(i * 1.3) * 0.17, 0.04, 0.28 + Math.sin(i * 1.3) * 0.17));
      g.add(cyl(0.015, 0.015, 0.42, 4, mat.dark, 0.32, 0, 0.3), box(0.06, 0.07, 0.06, mat.win, 0.32, 0.42, 0.3));
      shadowed(g);
      const h = halo(0.8, '#ffb347', 0.8); h.position.set(0.32, 0.46, 0.3); g.add(h);
      g.userData = { wheel, halos: [h], lantern: true };
      return g;
    },
    hunters() {
      const g = new T.Group();
      g.add(box(0.6, 0.36, 0.5, mat.log, -0.05, 0, -0.08));
      snowRoof(g, 0.74, 0.64, 0.27, 0.36, M('#4c3424'), -0.05, -0.08, 5);
      g.add(box(0.13, 0.22, 0.02, mat.darker, -0.17, 0, 0.175));
      const w = box(0.12, 0.1, 0.02, mat.win, 0.08, 0.16, 0.175); g.add(w);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { const t = box(0.012, 0.09, 0.012, mat.bone, -0.17 + s * (0.04 + i * 0.025), 0.27 + i * 0.02, 0.19); t.rotation.z = -s * (0.5 + i * 0.3); g.add(t); }
      g.add(box(0.04, 0.42, 0.04, mat.dark, 0.18, 0, 0.32), box(0.04, 0.42, 0.04, mat.dark, 0.44, 0, 0.32), box(0.32, 0.03, 0.03, mat.dark, 0.31, 0.39, 0.32));
      for (const [x, c] of [[0.25, '#a67b52'], [0.37, '#8a6444']]) { const hd = new T.Mesh(new T.PlaneGeometry(0.1, 0.22), M(c, { side: T.DoubleSide })); hd.position.set(x, 0.27, 0.33); g.add(hd); }
      shadowed(g);
      const h = halo(0.7, '#ffb060', 0.7); h.position.set(0.08, 0.21, 0.24); g.add(h);
      g.userData = { wins: [[w, mat.win, mat.winCold]], halos: [h] };
      return g;
    },
    cookhouse() {
      const g = new T.Group();
      g.add(box(0.66, 0.38, 0.52, mat.plank, 0, 0, -0.06));
      snowRoof(g, 0.8, 0.66, 0.24, 0.38, M('#5b3f2a'), 0, -0.06, 6);
      g.add(box(0.15, 0.46, 0.15, mat.stone, -0.2, 0.4, -0.15), box(0.18, 0.04, 0.18, mat.stone2, -0.2, 0.86, -0.15));
      const w = box(0.18, 0.12, 0.02, mat.win, 0.02, 0.16, 0.205); g.add(w);
      for (let i = 0; i < 3; i++) { const l = cyl(0.01, 0.01, 0.32, 4, mat.dark, 0.3 + Math.cos(i * 2.1) * 0.1, 0, 0.36 + Math.sin(i * 2.1) * 0.1); l.rotation.set(Math.sin(i * 2.1) * -0.3, 0, Math.cos(i * 2.1) * 0.3); g.add(l); }
      const pot = new T.Mesh(new T.SphereGeometry(0.1, 9, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), mat.iron); pot.position.set(0.3, 0.2, 0.36); g.add(pot);
      g.add(cyl(0.085, 0.085, 0.01, 9, M('#c98a4a', { roughness: 0.3 }), 0.3, 0.19, 0.36));
      const f = cone(0.06, 0.12, 6, mat.flame2, 0.3, 0.03, 0.36); g.add(f);
      shadowed(g); f.castShadow = false;
      const h1 = halo(0.9, '#ff9a4a', 0.8), h2 = halo(0.7, '#ffb060', 0.65); h1.position.set(0.3, 0.12, 0.4); h1.userData.fire = true; h2.position.set(0.02, 0.22, 0.26); g.add(h1, h2);
      g.userData = { steam: new T.Vector3(0.3, 0.3, 0.36), wins: [[w, mat.win, mat.winCold]], halos: [h1, h2], flames: [f] };
      return g;
    },
    infirmary() {
      const g = new T.Group();
      g.add(box(0.72, 0.4, 0.6, mat.white));
      snowRoof(g, 0.86, 0.74, 0.26, 0.4, M('#8fa3c2'), 0, 0, 7);
      g.add(box(0.2, 0.06, 0.02, mat.red, 0, 0.24, 0.305), box(0.06, 0.2, 0.02, mat.red, 0, 0.17, 0.305));
      const w1 = box(0.12, 0.1, 0.02, mat.win, 0.25, 0.18, 0.305), w2 = box(0.12, 0.1, 0.02, mat.win, -0.25, 0.18, 0.305); g.add(w1, w2);
      g.add(cyl(0.012, 0.012, 0.95, 5, mat.iron2, 0.42, 0, -0.32));
      const flag = new T.Mesh(new T.PlaneGeometry(0.24, 0.16).translate(0.12, 0, 0), new T.MeshStandardMaterial({ map: flagTex, side: T.DoubleSide, roughness: 0.9 }));
      flag.position.set(0.42, 0.85, -0.32); g.add(flag);
      shadowed(g);
      const h1 = halo(0.6, '#ffc070', 0.6), h2 = halo(0.6, '#ffc070', 0.6); h1.position.set(0.25, 0.23, 0.36); h2.position.set(-0.25, 0.23, 0.36); g.add(h1, h2);
      g.userData = { flag, wins: [[w1, mat.win, mat.winCold], [w2, mat.win, mat.winCold]], halos: [h1, h2] };
      return g;
    },
    hub() {
      const g = new T.Group();
      g.add(cyl(0.34, 0.38, 0.08, 8, mat.stone2), cyl(0.2, 0.25, 0.6, 8, mat.iron, 0, 0.08));
      for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3, rib = box(0.04, 0.6, 0.04, mat.iron2, Math.cos(a) * 0.23, 0.08, Math.sin(a) * 0.23); rib.rotation.y = Math.PI / 2 - a; g.add(rib); }
      const band = new T.Mesh(new T.CylinderGeometry(0.235, 0.24, 0.1, 8, 1, true), mat.glow); band.position.y = 0.36; g.add(band);
      g.add(cone(0.26, 0.16, 8, mat.iron2, 0, 0.68), cyl(0.06, 0.07, 0.3, 6, mat.iron2, 0, 0.8));
      for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4, p = box(0.32, 0.05, 0.05, mat.iron2, Math.cos(a) * 0.36, 0.07, Math.sin(a) * 0.36); p.rotation.y = -a; g.add(p); }
      shadowed(g); band.castShadow = false;
      const h = halo(1.5, '#ff9a4a', 0.75); h.position.set(0, 0.42, 0); h.userData.fire = true; g.add(h);
      g.userData = { steam: new T.Vector3(0, 1.12, 0), halos: [h] };
      return g;
    },
    barracks() {
      const g = new T.Group();
      g.add(box(0.8, 0.12, 0.6, mat.stone2, 0, 0, -0.06));
      g.add(box(0.74, 0.34, 0.54, mat.log, 0, 0.12, -0.06));
      snowRoof(g, 0.9, 0.7, 0.28, 0.46, M('#3e4a63'), 0, -0.06, 7);
      g.add(box(0.16, 0.26, 0.02, mat.darker, -0.12, 0.12, 0.215));
      const w = box(0.12, 0.09, 0.02, mat.win, 0.18, 0.26, 0.215); g.add(w);
      for (const x of [-0.3, 0.3]) g.add(box(0.05, 0.5, 0.05, mat.dark, x, 0, 0.23));
      // banner
      g.add(cyl(0.012, 0.012, 1.15, 5, mat.iron2, -0.42, 0, 0.3));
      const ban = new T.Mesh(new T.PlaneGeometry(0.18, 0.3).translate(0.09, -0.15, 0), M('#2f5fa8', { side: T.DoubleSide })); ban.position.set(-0.42, 1.1, 0.3); g.add(ban);
      g.add(box(0.05, 0.05, 0.005, mat.brass, -0.33, 0.95, 0.305));
      // weapon rack and a straw dummy
      g.add(box(0.3, 0.03, 0.03, mat.wood, 0.3, 0.28, 0.38), box(0.03, 0.3, 0.03, mat.wood, 0.17, 0, 0.38), box(0.03, 0.3, 0.03, mat.wood, 0.43, 0, 0.38));
      for (let i = 0; i < 3; i++) { const sp = cyl(0.008, 0.008, 0.46, 4, mat.wood, 0.21 + i * 0.09, 0, 0.36); sp.rotation.x = -0.15; g.add(sp, cone(0.018, 0.06, 4, mat.iron2, 0.21 + i * 0.09, 0.46, 0.3)); }
      g.add(cyl(0.015, 0.015, 0.36, 4, mat.wood, -0.12, 0, 0.46), cyl(0.07, 0.06, 0.18, 7, M('#d8b45a'), -0.12, 0.2, 0.46), new T.Mesh(new T.SphereGeometry(0.055, 7, 5), M('#d8b45a')).translateX(-0.12).translateY(0.44).translateZ(0.46));
      shadowed(g);
      const h = halo(0.7, '#ffb060', 0.7); h.position.set(0.18, 0.3, 0.26); g.add(h);
      g.userData = { flag: ban, wins: [[w, mat.win, mat.winCold]], halos: [h] };
      return g;
    },
  };
  // Scaffolding over anything being built or upgraded.
  const scafGeo = (() => {
    const parts = [];
    for (const [x, z] of [[-0.42, -0.36], [0.42, -0.36], [-0.42, 0.36], [0.42, 0.36]]) parts.push([gBox(0.035, 0.9, 0.035, x, 0.45, z), '#8a6a48']);
    for (const y of [0.3, 0.62]) { parts.push([gBox(0.88, 0.03, 0.03, 0, y, 0.36), '#a07a50'], [gBox(0.88, 0.03, 0.03, 0, y, -0.36), '#a07a50'], [gBox(0.03, 0.03, 0.75, 0.42, y, 0), '#a07a50'], [gBox(0.03, 0.03, 0.75, -0.42, y, 0), '#a07a50']); }
    parts.push([gBox(0.9, 0.02, 0.2, 0, 0.62, 0.3), '#c9a478']);
    return merge(parts);
  })();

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
      ghostView.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.transparent = true; m.material.opacity = 0.82; m.castShadow = false; } if (m.isSprite) m.visible = false; });
      ghostView.userData.halos = [];
      scene.add(ghostView);
    }
  }
  function syncBuildings(dt, t, night, lit, flick) {
    const seen = new Set();
    for (const b of S().buildings) {
      seen.add(b.id);
      let v = views.get(b.id);
      if (v && v.type !== b.type) { scene.remove(v.g); views.delete(b.id); v = null; }
      if (!v) {
        const g = MAKE[b.type](); g.position.set(wx(b.c + 0.5), 0, wz(b.r + 0.5));
        scene.add(g); v = { g, type: b.type, born: b.type === 'furnace' ? 1 : 0, warmK: 1 }; views.set(b.id, v);
        if (v.born < 1) { g.scale.setScalar(0.01); for (let i = 0; i < 8; i++) { const a = i * 0.785; puff(g.position.x + Math.cos(a) * 0.4, 0.1, g.position.z + Math.sin(a) * 0.4, '#ffffff', 0.35, 1.1, 0.25); } }
      }
      v.g.visible = !(ghost && ghost.id === b.id);
      v.g.position.set(wx(b.c + 0.5), 0, wz(b.r + 0.5));
      if (b.up && !v.scaf) { v.scaf = new T.Mesh(scafGeo, vcMat); v.scaf.castShadow = true; v.g.add(v.scaf); }
      if (!b.up && v.scaf) { v.g.remove(v.scaf); v.scaf = null; v.g.scale.y = v.g.scale.x; for (let i = 0; i < 8; i++) { const a = i * 0.785; puff(v.g.position.x + Math.cos(a) * 0.45, 0.2, v.g.position.z + Math.sin(a) * 0.45, '#ffe0a0', 0.4, 1.0, 0.3); } }
      if (v.scaf && v.born >= 1) {
        const k = Math.min(1, (PSV.now() - b.up.start) / Math.max(1, b.up.end - b.up.start));
        if (b.lv === 0) { v.g.scale.set(1, 0.3 + 0.7 * k, 1); v.scaf.scale.y = 1 / (0.3 + 0.7 * k); }
        v.scaf.position.y = Math.sin(t * 9) * 0.004;
      }
      if (v.born < 1) { v.born = Math.min(1, v.born + dt * 2.5); const k = v.born; v.g.scale.setScalar(Math.max(0.01, k) * (1 + Math.sin(k * Math.PI) * 0.18)); }
      const u = v.g.userData;
      const warm = b.type === 'furnace' || sim.feltAt(b.c + 0.5, b.r + 0.5) >= -5;
      v.warmK = lerp(v.warmK, warm ? 1 : 0, Math.min(1, dt * 2));
      if (u.tints) for (const tn of u.tints) tn.m.color.set(tn.cold).lerp(tmpCol.set(tn.warm), v.warmK);
      if (u.cap) u.cap.visible = v.warmK < 0.5;
      if (u.wins) for (const [m, on, off] of u.wins) { const want = v.warmK > 0.5 ? on : off; if (m.material !== want) m.material = want; }
      if (u.halos) for (const h of u.halos) {
        const on = h.userData.fire ? lit : (u.lantern ? b.workers.length > 0 || night > 0.3 : v.warmK > 0.5);
        const o = on ? h.userData.k * (0.12 + night * 0.9) * (h.userData.fire ? flick : 1) : 0;
        h.material.opacity = o; h.visible = o > 0.01;
      }
      if (u.flames && b.type === 'cookhouse') u.flames[0].visible = b.workers.length > 0 && lit;
      if (u.wheel) u.wheel.rotation.z += dt * (b.workers.length && sim.isWork() ? 3 : 0);
      if (u.flag) { u.flag.rotation.y = -0.6 + Math.sin(t * 3 + b.id) * 0.35; u.flag.scale.x = 0.9 + Math.sin(t * 5 + b.id) * 0.1; }
    }
    for (const [id, v] of views) if (!seen.has(id)) { for (let i = 0; i < 6; i++) puff(v.g.position.x + (Math.random() - 0.5) * 0.6, 0.15, v.g.position.z + (Math.random() - 0.5) * 0.6, '#ffffff', 0.4, 1.2, 0.3); scene.remove(v.g); views.delete(id); }
  }
  const furnaceView = () => views.get(S().buildings[0].id);

  /* ---------- scenery: forest, dead trees, rocks, drifts, the fence and the gate ---------- */
  const SNOW = '#eef3f9';
  function pineGeo(tiers, snowy, hue) {
    const parts = [[gCyl(0.05, 0.08, 0.36, 5), '#5a3d27']];
    for (let i = 0; i < tiers; i++) {
      const r = 0.5 - i * (0.36 / tiers), y = 0.24 + i * (0.86 / tiers), h = 0.58 - i * 0.04;
      parts.push([gCone(r, h, 7, 0, y), i % 2 ? hue[0] : hue[1]]);
      const sh = h * 0.3 * snowy;
      parts.push([gCone(r * 0.5 * snowy, sh, 7, 0, y + h - sh * 0.98), SNOW]);
      for (let k = 0; k < 7; k += 2) { const a = k * Math.PI * 2 / 7 + i; parts.push([gBox(r * 0.35, 0.035, r * 0.22, Math.cos(a) * r * 0.62, y + 0.06, Math.sin(a) * r * 0.62).rotateY(0), SNOW]); }
    }
    return merge(parts);
  }
  function deadGeo() {
    const parts = [[gCyl(0.04, 0.08, 1.1, 5), '#6a5a4c']];
    [[0.5, 0.7, 0], [0.7, -0.8, 2], [0.85, 0.6, 4], [0.35, -0.6, 1]].forEach(([y, tilt, rot]) => {
      const b = new T.CylinderGeometry(0.015, 0.03, 0.42, 4).translate(0, 0.21, 0).rotateZ(tilt).rotateY(rot).translate(0, y, 0);
      parts.push([b, '#6a5a4c']);
    });
    parts.push([gCone(0.05, 0.06, 5, 0, 1.1), SNOW]);
    return merge(parts);
  }
  {
    const geos = [pineGeo(3, 0.8, ['#2b574b', '#356b5a']), pineGeo(4, 1, ['#2a5249', '#33644f']), pineGeo(3, 1.3, ['#31604f', '#3d7260']), deadGeo()];
    const lists = [[], [], [], []];
    for (let i = 0; i < 420 && lists.flat().length < 300; i++) {
      const a = rnd() * Math.PI * 2, d = 6.5 + Math.pow(rnd(), 0.8) * 12;
      const x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (Math.max(Math.abs(x), Math.abs(z)) < 6.4) continue;
      if (x < -5 && Math.abs(z) < 1.4) continue;                         // the road
      const v = rnd() < 0.07 ? 3 : Math.floor(rnd() * 3);
      lists[v].push({ x, z, s: 0.75 + rnd() * 0.85, ry: rnd() * 6.3 });
    }
    lists.forEach((l, i) => instances(geos[i], l));
    GEOS.pines = geos.slice(0, 3);
    const rockGeo = merge([[new T.DodecahedronGeometry(0.3, 0), '#7f8ea3'], [new T.DodecahedronGeometry(0.24, 0).scale(1, 0.45, 1).translate(0, 0.17, 0), SNOW]]);
    const rocks = []; for (let i = 0; i < 46; i++) { const a = rnd() * Math.PI * 2, d = 6.5 + rnd() * 7, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) < 6.3 || (x < -5 && Math.abs(z) < 1.3)) continue; rocks.push({ x, z, y: 0.05, s: 0.5 + rnd() * 1.1, ry: rnd() * 6, rx: rnd() * 0.4 }); }
    instances(rockGeo, rocks); GEOS.rock = rockGeo;
    const moundGeo = merge([[new T.SphereGeometry(1, 9, 5, 0, Math.PI * 2, 0, Math.PI / 2), SNOW]]);
    const mounds = []; for (let i = 0; i < 40; i++) { const a = rnd() * Math.PI * 2, d = 6.3 + rnd() * 9, x = Math.cos(a) * d, z = Math.sin(a) * d; if (Math.max(Math.abs(x), Math.abs(z)) < 6.2 || (x < -5 && Math.abs(z) < 1.4)) continue; mounds.push({ x, z, s: 0.3 + rnd() * 0.6, sy: 0.1 + rnd() * 0.12, ry: rnd() * 6 }); }
    instances(moundGeo, mounds, false);
    // The fence: posts with snow caps, two rails, a gate on the west side where the haulers go out.
    const F = HALF + 0.15, posts = [];
    for (let t = -F; t <= F + 0.01; t += 0.55) for (const [x, z] of [[t, -F], [t, F], [-F, t], [F, t]]) { if (x === -F && Math.abs(z) < 0.9) continue; posts.push({ x, z, s: 1, ry: rnd() }); }
    GEOS.post = merge([[gCyl(0.04, 0.05, 0.42, 6), '#6b4a30'], [gCone(0.045, 0.08, 6, 0, 0.42), '#6b4a30'], [gCyl(0.05, 0.05, 0.03, 6, 0, 0.42), SNOW]]);
    instances(GEOS.post, posts);
    const rails = [];
    const rail = (x1, z1, x2, z2) => { const L = Math.hypot(x2 - x1, z2 - z1), a = Math.atan2(z2 - z1, x2 - x1); for (const y of [0.16, 0.32]) { const g = gBox(L, 0.035, 0.03, 0, y).rotateY(-a).translate((x1 + x2) / 2, 0, (z1 + z2) / 2); rails.push([g, '#7a5535']); rails.push([gBox(L, 0.012, 0.035, 0, y + 0.035).rotateY(-a).translate((x1 + x2) / 2, 0, (z1 + z2) / 2), SNOW]); } };
    rail(-F, -F, F, -F); rail(-F, F, F, F); rail(F, -F, F, F); rail(-F, -F, -F, -0.9); rail(-F, 0.9, -F, F);
    const railMesh = new T.Mesh(merge(rails), vcMat); railMesh.castShadow = railMesh.receiveShadow = true; scene.add(railMesh);
    // A waiting sledge and crates by the gate, outside the fence
    const sl = merge([[gBox(0.6, 0.06, 0.3, 0, 0.08), '#7a5535'], [gBox(0.7, 0.03, 0.03, 0, 0.02, -0.13), '#3d4964'], [gBox(0.7, 0.03, 0.03, 0, 0.02, 0.13), '#3d4964'], [gBox(0.25, 0.16, 0.22, 0.1, 0.14), '#8d6440'], [gBox(0.26, 0.03, 0.23, 0.1, 0.3), SNOW]]);
    const sled = new T.Mesh(sl, vcMat); sled.position.set(-F - 0.9, 0, 0.75); sled.rotation.y = 0.2; sled.castShadow = sled.receiveShadow = true; scene.add(sled);
    instances(merge([[gBox(0.26, 0.24, 0.26), '#8d6440'], [gBox(0.27, 0.03, 0.27, 0, 0.24), SNOW]]), [{ x: -F - 0.5, z: -1.1, s: 1, ry: 0.3 }, { x: -F - 0.8, z: -1.25, s: 0.8, ry: 1.1 }, { x: -F - 0.55, z: -1.1, y: 0.27, s: 0.7, ry: 0.9 }]);
  }
  // Gate torches
  const torches = [];
  for (const z of [-0.95, 0.95]) {
    const x = -HALF - 0.15, g = new T.Group();
    g.add(cyl(0.035, 0.045, 0.72, 6, mat.dark), cyl(0.06, 0.045, 0.07, 6, mat.iron2, 0, 0.7));
    const f = cone(0.05, 0.14, 6, mat.flame3, 0, 0.75), f2 = cone(0.03, 0.1, 6, mat.flame, 0, 0.76);
    const h = halo(1.3, '#ff9a4a', 0.8); h.position.y = 0.85;
    g.add(f, f2, h); g.position.set(x, 0, z); shadowed(g); f.castShadow = f2.castShadow = false;
    scene.add(g); torches.push({ f, f2, h });
  }

  /* ---------- people: hooded, walking, faces going blue in the cold ---------- */
  const COATS = ['#34466a', '#5a3d2e', '#2f5a4f', '#6b3b3b', '#4a4a5e', '#7a5a2e', '#3a5a7a', '#5e4a6e'];
  const SCARVES = ['#b8462f', '#d9a441', '#3f7fb8', '#9a3f6e', '#4f9a5e'];
  const SKIN = new T.Color('#f0c8a2'), FROST = new T.Color('#8fc4ff');
  const legGeo = new T.BoxGeometry(0.045, 0.13, 0.055); legGeo.translate(0, -0.065, 0);
  const armGeo = new T.CapsuleGeometry(0.022, 0.09, 2, 5); armGeo.translate(0, -0.06, 0);
  const bodyGeo = new T.CapsuleGeometry(0.075, 0.1, 3, 8); bodyGeo.translate(0, 0.21, 0);
  const headGeo = new T.SphereGeometry(0.058, 10, 8); headGeo.translate(0, 0.355, 0.008);
  const hoodGeo = new T.SphereGeometry(0.07, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.62); hoodGeo.rotateX(-0.35); hoodGeo.translate(0, 0.36, -0.008);
  const scarfGeo = new T.TorusGeometry(0.058, 0.022, 5, 10); scarfGeo.rotateX(Math.PI / 2); scarfGeo.translate(0, 0.295, 0);
  const pviews = new Map();
  function personView(p) {
    let v = pviews.get(p.id);
    if (!v) {
      const g = new T.Group(), coat = M(COATS[p.id % COATS.length]), face = M('#f0c8a2', { flatShading: false, roughness: 0.6 }), scarf = M(SCARVES[(p.id * 7) % SCARVES.length]);
      const legs = [-1, 1].map(s => { const l = new T.Mesh(legGeo, mat.darker); l.position.set(s * 0.032, 0.14, 0); return l; });
      const arms = [-1, 1].map(s => { const a = new T.Mesh(armGeo, coat); a.position.set(s * 0.085, 0.27, 0); a.rotation.z = s * 0.15; return a; });
      [...legs, ...arms, new T.Mesh(bodyGeo, coat), new T.Mesh(headGeo, face), new T.Mesh(hoodGeo, coat), new T.Mesh(scarfGeo, scarf)].forEach(o => { o.castShadow = true; g.add(o); });
      g.scale.setScalar(1.45); scene.add(g);
      v = { g, face, coat, legs, arms, phase: Math.random() * 6, breath: Math.random() * 3 }; pviews.set(p.id, v);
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

  /* ---------- smoke, breath, embers, blowing snow, snowfall ---------- */
  const puffs = [];
  for (let i = 0; i < 80; i++) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color: '#7d8799', transparent: true, depthWrite: false, opacity: 0 }));
    s.userData = { life: 0 }; s.visible = false; scene.add(s); puffs.push(s);
  }
  function puff(x, y, z, col, size, life, rise) {
    const s = puffs.find(p => !p.visible); if (!s) return;
    s.visible = true; Object.assign(s.userData, { life: 0, size: size || 0.22, max: life || 3.2, rise: rise == null ? 0.6 : rise, a: col === '#ffffff' ? 0.55 : 0.34 });
    s.position.set(x, y, z); s.material.color.set(col || '#7d8799');
  }
  let puffClock = 0;
  const embers = [];
  for (let i = 0; i < 40; i++) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color: '#ffae5c', transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0 }));
    s.visible = false; s.userData = { life: 0 }; s.renderOrder = 8; scene.add(s); embers.push(s);
  }
  let emberClock = 0;
  const drifts = [];
  for (let i = 0; i < 26; i++) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color: '#ffffff', transparent: true, depthWrite: false, opacity: 0 }));
    s.userData = { x: (Math.random() - 0.5) * 22, z: (Math.random() - 0.5) * 22, y: 0.1 + Math.random() * 0.4, sp: 2 + Math.random() * 3 }; scene.add(s); drifts.push(s);
  }
  function flakeLayer(n, size) {
    const pos = new Float32Array(n * 3), spd = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = (Math.random() - 0.5) * 20; pos[i * 3 + 1] = Math.random() * 8; pos[i * 3 + 2] = (Math.random() - 0.5) * 20; spd[i] = 0.5 + Math.random() * 0.7; }
    const geo = new T.BufferGeometry(); geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    const m = new T.PointsMaterial({ color: '#ffffff', size, sizeAttenuation: false, map: puffTex, transparent: true, depthWrite: false, opacity: 0.95 });
    const pts = new T.Points(geo, m); pts.frustumCulled = false; pts.renderOrder = 9; scene.add(pts);
    return { n, pos, spd, geo, m, size };
  }
  const flakes = [flakeLayer(1000, 2.4), flakeLayer(160, 5.5)];

  /* ---------- the screen: vignette, and frost creeping in from the edges in the cold ---------- */
  const fxEl = document.createElement('div'); fxEl.id = 'fx'; cv.after(fxEl);
  const frostEl = document.createElement('div'); frostEl.id = 'frost'; fxEl.after(frostEl);
  {
    const c = document.createElement('canvas'); c.width = 360; c.height = 780; const g = c.getContext('2d');
    const edge = (x0, y0, x1, y1) => { const gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, 'rgba(225,240,255,.75)'); gr.addColorStop(1, 'rgba(225,240,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, c.width, c.height); };
    edge(0, 0, 70, 0); edge(c.width, 0, c.width - 70, 0); edge(0, 0, 0, 90); edge(0, c.height, 0, c.height - 110);
    g.lineCap = 'round';
    function branch(x, y, a, len, w, depth) {
      let px = x, py = y;
      for (let i = 0; i < len; i += 4) {
        const nx = px + Math.cos(a) * 4, ny = py + Math.sin(a) * 4; a += (Math.random() - 0.5) * 0.25;
        g.strokeStyle = `rgba(240,248,255,${0.55 * (1 - i / len)})`; g.lineWidth = w * (1 - i / len) + 0.4; g.beginPath(); g.moveTo(px, py); g.lineTo(nx, ny); g.stroke();
        if (depth < 2 && Math.random() < 0.12) branch(nx, ny, a + (Math.random() < 0.5 ? 1 : -1) * 1.05, len * 0.45, w * 0.6, depth + 1);
        px = nx; py = ny;
      }
    }
    for (let i = 0; i < 110; i++) {
      const side = i % 4, t = Math.random();
      const [x, y, a] = side === 0 ? [0, t * c.height, 0] : side === 1 ? [c.width, t * c.height, Math.PI] : side === 2 ? [t * c.width, 0, Math.PI / 2] : [t * c.width, c.height, -Math.PI / 2];
      branch(x, y, a + (Math.random() - 0.5) * 1.2, 30 + Math.random() * 90, 1.6, 0);
    }
    frostEl.style.backgroundImage = `url(${c.toDataURL()})`;
  }
  let fxNight = -1, frostK = -1;

  /* ---------- input: pan with momentum, pinch about the fingers, tap, drag the ghost ---------- */
  const ray = new T.Raycaster(), ndc = new T.Vector2(), floor = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3(), hit2 = new T.Vector3();
  const ptrs = new Map(); let moved = 0, pinch0 = 0, zoom0 = zoom, dragGhost = false, lastMove = 0; const grab = { c: 0, r: 0 };
  const camRight = new T.Vector3(), camFwd = new T.Vector3();
  let mode = 'camp', campSaved = null;
  const zmin = () => (mode === 'world' ? 0.55 : 0.8), zmax = () => (mode === 'world' ? 2.2 : 2.8), bound = () => (mode === 'world' ? 19 : 5.6);
  function floorAt(x, y, out) {
    const b = cv.getBoundingClientRect();
    ndc.set(((x - b.left) / b.width) * 2 - 1, -((y - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    return ray.ray.intersectPlane(floor, out);
  }
  function clampTarget() { const B = bound(); target.x = Math.max(-B, Math.min(B, target.x)); target.z = Math.max(-B, Math.min(B, target.z)); }
  function pan(dx, dy) {
    const wpp = (cam.right - cam.left) / zoom / cv.clientWidth;
    camRight.setFromMatrixColumn(cam.matrixWorld, 0); camRight.y = 0; camRight.normalize();
    camFwd.setFromMatrixColumn(cam.matrixWorld, 1); camFwd.y = 0; camFwd.normalize();
    target.addScaledVector(camRight, -dx * wpp).addScaledVector(camFwd, dy * wpp / Math.sin(PITCH));
    clampTarget(); placeCam();
  }
  // Zoom so the ground point under (x, y) stays under it.
  function zoomAbout(z, x, y) {
    z = Math.max(zmin(), Math.min(zmax(), z));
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
      if (ghost && mode === 'camp') { const t = tileUnder(e.clientX, e.clientY); if (t && Math.abs(t.c - ghost.c) <= 1 && Math.abs(t.r - ghost.r) <= 1 && Math.hypot(hit.x - wx(ghost.c + 0.5), hit.z - wz(ghost.r + 0.5)) < 0.95) { dragGhost = true; grab.c = ghost.c - t.c; grab.r = ghost.r - t.r; } }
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
    if (moved <= 8 && e.type === 'pointerup') {
      vel.x = vel.y = 0;
      if (mode === 'world') { if (floorAt(e.clientX, e.clientY, hit) && PSV.world3d) PSV.world3d.tap(hit.x, hit.z); return; }
      const t = tileUnder(e.clientX, e.clientY); if (t) PSV.ui.tileTap(t.c, t.r, hit.x + HALF, hit.z + HALF);
    }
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
  let clock = 0, perfT = 0, perfN = 0, perfSum = 0;
  function draw(dt) {
    const st = S(); if (!st) return;
    clock += dt;
    if (mode === 'world' && PSV.world3d) {
      moveCam(dt); PSV.world3d.draw(dt);
      if (frostK !== 0) { frostK = 0; frostEl.style.opacity = 0; }
      renderer.render(PSV.world3d.scene, cam); return;
    }
    const t = clock, night = sim.nightness(), storm = sim.stormNow(), lit = st.coal > 0;
    const flick = 1 + Math.sin(t * 9) * 0.06 + Math.sin(t * 23) * 0.04;
    moveCam(dt);
    buildSeams();
    drawPaths();
    syncBuildings(dt, t, night, lit, flick);
    grid.visible = !!placing;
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
    hemi.intensity = lerp(1.3, 0.4, night) * (storm ? 1.1 : 1);
    hemi.color.set(night > 0.5 ? '#8fa8d8' : '#d6e4ff');
    sun.intensity = lerp(1.9, 0.35, night) * (storm ? 0.45 : 1);
    sun.color.set(night > 0.5 ? '#9fb7ff' : '#ffe2bd');
    fire.intensity = lit ? (3 + st.burn * 2.6 + st.level) * flick * (1 + night * 0.8) : 0.4;
    fire.distance = Math.max(2, st.r * 2.3);

    // Heat glows
    const hs = sim.heatSources();
    hs.forEach((h, i) => {
      const g = glow(i), R = Math.max(0.05, h.r);
      g.heat.visible = g.ring.visible = true;
      g.heat.position.set(wx(h.x), 0.02, wz(h.y)); g.ring.position.set(wx(h.x), 0.03 + i * 0.001, wz(h.y));
      g.heat.scale.set(R * 1.12, R * 1.12, 1);
      g.heat.material.opacity = (lit ? (h.kind === 'hub' ? 0.4 : 0.55) + night * 0.25 : 0.12) * flick;
      g.ring.scale.set(R, R, 1); g.ring.rotation.z = t * (i % 2 ? -0.15 : 0.12);
      g.ring.material.color.set(storm ? '#a7d3ff' : '#ffc27a'); g.ring.material.opacity = (lit ? 0.6 : 0.3) * (placing ? 1.4 : 1);
    });
    for (let i = hs.length; i < glows.length; i++) glows[i].heat.visible = glows[i].ring.visible = false;

    // Furnace fire and level
    const fv = furnaceView();
    if (fv) {
      const u = fv.g.userData;
      u.flames.forEach((f, i) => { f.visible = lit; f.scale.set(1 + Math.sin(t * (7 + i * 3)) * 0.08, (0.6 + st.burn * 0.28) * (1 + Math.sin(t * (13 + i * 5)) * 0.14), 1 + Math.cos(t * (6 + i * 4)) * 0.08); f.rotation.y = t * (2 + i); });
      if (u.extra.children.length !== st.level - 1) {
        u.extra.clear();
        for (let l = 1; l < st.level; l++) { const ring = new T.Mesh(new T.TorusGeometry(0.52 + l * 0.03, 0.035, 5, 16), mat.brass); ring.rotation.x = Math.PI / 2; ring.position.y = 0.3 + l * 0.17; u.extra.add(ring); }
        fv.g.scale.setScalar(1 + 0.1 * (st.level - 1));
      }
    }
    mat.glow.color.set(lit ? '#ffb347' : '#5a2c1c');
    for (const tc of torches) { tc.f.scale.set(1, 1 + Math.sin(t * 17 + tc.h.id) * 0.2, 1); tc.f2.scale.y = 1 + Math.cos(t * 21) * 0.2; tc.h.material.opacity = (0.3 + night * 0.7) * 0.8 * flick; }

    // People
    const seenP = new Set(), temp = sim.tempNow();
    for (const p of st.people) {
      const v = personView(p); seenP.add(p.id);
      v.g.visible = p.away <= 0;
      if (!v.g.visible) continue;
      const k = Math.max(0, Math.min(1, (p.cold - 0.15) / 0.65));
      v.face.color.copy(SKIN).lerp(FROST, k);
      const shiver = p.cold > 0.25 ? Math.sin(t * 45) * p.cold * 0.025 : 0;
      if (p.moving) v.phase += dt * 11;
      const sw = p.moving ? Math.sin(v.phase) * 0.6 : 0;
      v.legs[0].rotation.x = sw; v.legs[1].rotation.x = -sw;
      v.arms[0].rotation.x = -sw * 0.8; v.arms[1].rotation.x = sw * 0.8;
      const bob = p.moving ? Math.abs(Math.sin(v.phase)) * 0.025 : 0;
      v.g.position.set(wx(p.x) + shiver, bob, wz(p.y)); v.g.rotation.y = p.face;
      // Breath shows in the cold
      if ((v.breath -= dt) <= 0) {
        v.breath = 1.6 + Math.random() * 1.4;
        if (temp + sim.heatAt(p.x, p.y) < 0) puff(v.g.position.x + Math.sin(p.face) * 0.1, 0.52, v.g.position.z + Math.cos(p.face) * 0.1, '#ffffff', 0.07, 0.9, 0.12);
      }
    }
    for (const [id, v] of pviews) if (!seenP.has(id)) { scene.remove(v.g); v.face.dispose(); v.coat.dispose(); pviews.delete(id); }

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
      if (lit && fv) { const k = fv.g.scale.x, s = fv.g.userData.smoke; puff(s.x * k, s.y * k, s.z * k, '#6f7889', 0.26, 3.4, 0.7); }
      for (const b of st.buildings) {
        const v = views.get(b.id); if (!v || Math.random() > 0.3) continue;
        const s = v.g.userData.steam || (v.g.userData.chimney && v.warmK > 0.5 ? v.g.userData.chimney : null); if (!s) continue;
        if (b.type === 'hub' && !lit) continue;
        if (b.type === 'cookhouse' && !b.workers.length) continue;
        puff(v.g.position.x + s.x, s.y, v.g.position.z + s.z, b.type === 'cabin' ? '#8a93a3' : '#e8eef6');
      }
    }
    for (const s of puffs) {
      if (!s.visible) continue;
      const u = s.userData; u.life += dt;
      s.position.y += dt * u.rise; s.position.x += dt * (storm ? 1.2 : 0.18); s.position.z += dt * (storm ? 0.5 : 0.05);
      const k = u.life / u.max;
      s.scale.setScalar(u.size + k * u.size * 4);
      s.material.opacity = Math.max(0, u.a * (1 - k) * Math.min(1, u.life * 6));
      if (k >= 1) s.visible = false;
    }
    // Embers off the fire
    emberClock -= dt;
    if (lit && fv && emberClock <= 0) {
      emberClock = 0.22 / st.burn;
      const e = embers.find(x => !x.visible), k = fv.g.scale.x;
      if (e) { e.visible = true; Object.assign(e.userData, { life: 0, max: 1.2 + Math.random(), vx: (Math.random() - 0.5) * 0.3, vz: (Math.random() - 0.5) * 0.3, ph: Math.random() * 6 }); e.position.set((Math.random() - 0.5) * 0.3 * k, 1.1 * k, (Math.random() - 0.5) * 0.3 * k); }
    }
    for (const e of embers) {
      if (!e.visible) continue;
      const u = e.userData; u.life += dt;
      e.position.x += dt * (u.vx + Math.sin(t * 4 + u.ph) * 0.15 + (storm ? 1 : 0)); e.position.z += dt * u.vz; e.position.y += dt * 0.75;
      const k = u.life / u.max; e.scale.setScalar(0.06 * (1 - k * 0.5)); e.material.opacity = (1 - k) * (0.7 + Math.sin(t * 30 + u.ph) * 0.3);
      if (k >= 1) e.visible = false;
    }
    // Blowing snow along the ground in storms
    for (const d of drifts) {
      const u = d.userData;
      u.x += dt * u.sp * (storm ? (storm.whiteout ? 1.6 : 1.1) : 0.2); if (u.x > target.x + 11) { u.x = target.x - 11; u.z = target.z + (Math.random() - 0.5) * 22; }
      d.position.set(u.x, u.y, u.z); d.scale.set(2.2, 0.35, 1);
      d.material.opacity = lerp(d.material.opacity, storm ? (storm.whiteout ? 0.42 : 0.28) : 0, Math.min(1, dt * 1.5));
      d.visible = d.material.opacity > 0.01;
    }

    // Snowfall
    const wind = storm ? (storm.whiteout ? 4.5 : 3.2) : 0.25, fall = storm ? 2.4 : 0.7;
    flakes.forEach((L, li) => {
      const visible = storm ? L.n : Math.floor(L.n * (li ? 0.25 : 0.38)), pos = L.pos;
      L.geo.setDrawRange(0, visible);
      for (let i = 0; i < visible; i++) {
        const j = i * 3;
        pos[j] += dt * (wind * L.spd[i] * (li ? 1.3 : 1) + Math.sin(t * 1.3 + i) * 0.08);
        pos[j + 1] -= dt * fall * L.spd[i] * (li ? 1.4 : 1);
        pos[j + 2] += dt * Math.cos(t * 0.9 + i) * 0.06;
        if (pos[j + 1] < 0) { pos[j + 1] = 8; pos[j] = target.x + (Math.random() - 0.5) * 20; pos[j + 2] = target.z + (Math.random() - 0.5) * 20; }
        if (pos[j] > target.x + 10) pos[j] -= 20;
      }
      L.geo.attributes.position.needsUpdate = true;
      L.m.size = L.size * (storm ? 1.3 : 1) * renderer.getPixelRatio() * Math.sqrt(zoom);
      L.m.opacity = li ? 0.75 : 0.95;
    });

    // Screen: vignette deepens at night, frost creeps in with storms and a cold ring
    const nv = Math.round((0.35 + night * 0.45) * 50) / 50;
    if (nv !== fxNight) { fxNight = nv; fxEl.style.opacity = nv; }
    const ringFelt = sim.feltAt(sim.FC + 0.5, sim.FR + 0.5);
    const fk = Math.round(Math.max(storm ? (storm.whiteout ? 0.95 : 0.6) : 0, Math.min(0.5, Math.max(0, (-5 - ringFelt) / 30)), lit ? 0 : 0.45) * 40) / 40;
    if (fk !== frostK) { frostK = fk; frostEl.style.opacity = fk; }

    renderer.render(scene, cam);

    // Slow phone? Drop the resolution a step at a time (never below 1).
    perfSum += dt; perfN++;
    if ((perfT += dt) > 2.5) {
      const avg = perfSum / perfN; perfT = perfSum = perfN = 0;
      if (!HQ && avg > 0.036 && pixelRatio > 1) { pixelRatio = Math.max(1, pixelRatio - 0.25); renderer.setPixelRatio(pixelRatio); resize(); }
    }
  }

  resize();
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
  PSV.gfx = { T, M, mat, merge, gBox, gCyl, gCone, halo, snowTex, glowTex, puffTex, vcMat, MAKE, geos: GEOS,
    instances: (parent, geo, list, shadow) => instances(geo, list, shadow, parent), target: () => target };
  PSV.view = {
    kind: '3d', draw, renderer, scene, cam,
    setPlacing(type) { placing = type; },
    setGhost, focus,
    select(tile) { selected = tile; },
    project(c, r) { return this.at(c + 0.5, r + 0.5, 0); },
    // Screen position of a sim point (x, y in tile units) at height h: for the bubbles, the action ring, the ✓.
    at(x, y, h) { const v = new T.Vector3(wx(x), h || 0, wz(y)).project(cam); const b = cv.getBoundingClientRect(); return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height }; },
    get zoom() { return zoom; },
    get mode() { return mode; },
    setMode(m) {
      if (m === mode) return;
      if (m === 'world') { campSaved = { x: target.x, z: target.z, zoom }; mode = m; target.set(0, 0, 0.35); zoom = 1.7; }
      else { mode = m; if (campSaved) { target.x = campSaved.x; target.z = campSaved.z; zoom = campSaved.zoom; } }
      glide.to = glide.zoom = null; vel.x = vel.y = 0; placeCam();
    },
    atWorld(x, h, z) { const v = new T.Vector3(x, h, z).project(cam); const b = cv.getBoundingClientRect(); return { x: b.left + (v.x + 1) / 2 * b.width, y: b.top + (1 - v.y) / 2 * b.height }; },
    focusWorld(x, z) { glide.to = new T.Vector3(x, 0, z + 0.35); glide.zoom = null; vel.x = vel.y = 0; },
    reset() { setGhost(null); views.forEach(v => scene.remove(v.g)); views.clear(); pviews.forEach(v => scene.remove(v.g)); pviews.clear(); seamKey = ''; pathKey = ''; },
  };
})();
