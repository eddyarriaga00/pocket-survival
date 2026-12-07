/* PocketSurvival: the 3D camp. three.js r159 (window.THREE, loaded in index.html as the sister games do), an
   orthographic camera at an isometric angle, low-poly flat-shaded models built in code, and one shadow-casting sun
   or moon. The furnace's warm light and the heat ring on the snow are the picture: who is warm is plain at a glance.
   Draws js/sim.js; tile (c, r) maps to world x = c + .5 - 4.5, z = r + .5 - 4.5. */
(function () {
  'use strict';
  const T = window.THREE, PSV = window.PSV, sim = PSV.sim, S = sim.S;
  const cv = document.getElementById('toy');
  const HALF = sim.COLS / 2;
  const wx = c => c - HALF, wz = r => r - HALF;          // tile units (sim) → world
  const lerp = (a, b, k) => a + (b - a) * k;

  /* ---------- renderer, scene, camera ---------- */
  const renderer = new T.WebGLRenderer({ canvas: cv, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.outputColorSpace = T.SRGBColorSpace;

  const scene = new T.Scene();
  const skyDay = new T.Color('#a9bfdc'), skyNight = new T.Color('#1b2740'), skyStorm = new T.Color('#c9d6e6');
  scene.background = skyDay.clone();
  scene.fog = new T.Fog(scene.background, 26, 46);

  const cam = new T.OrthographicCamera(-6, 6, 6, -6, 0.1, 100);
  const YAW = Math.PI / 4, PITCH = 0.62;                  // 45° around, about 35° down: the classic camp angle
  cam.position.set(Math.sin(YAW) * Math.cos(PITCH) * 20, Math.sin(PITCH) * 20, Math.cos(YAW) * Math.cos(PITCH) * 20);
  cam.lookAt(0, 0, 0);

  function resize() {
    const w = cv.clientWidth, h = cv.clientHeight;
    renderer.setSize(w, h, false);
    const half = 4.7, aspect = w / h;
    cam.left = -half; cam.right = half; cam.top = half / aspect; cam.bottom = -half / aspect;
    cam.zoom = 1; cam.updateProjectionMatrix();
  }

  /* ---------- light ---------- */
  const hemi = new T.HemisphereLight('#cfe0ff', '#ffffff', 1.4);
  scene.add(hemi);
  const sun = new T.DirectionalLight('#fff1dc', 1.6);
  sun.position.set(-6, 12, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 30 });
  sun.shadow.bias = -0.0015; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const fire = new T.PointLight('#ff8a3a', 6, 7, 1.2);
  fire.position.set(0, 0.9, 0);
  scene.add(fire);

  /* ---------- materials ---------- */
  const M = (color, o) => new T.MeshStandardMaterial(Object.assign({ color, roughness: 0.85, metalness: 0, flatShading: true }, o));
  const mat = {
    snow: M('#dde7f2', { roughness: 0.95 }), snowDark: M('#dce7f3', { roughness: 0.95 }),
    iron: M('#2a3346', { roughness: 0.6, metalness: 0.35 }), iron2: M('#3a4560', { roughness: 0.55, metalness: 0.35 }),
    glow: new T.MeshBasicMaterial({ color: '#ffb347' }), flame: new T.MeshBasicMaterial({ color: '#ffd27a', transparent: true, opacity: 0.95 }),
    flame2: new T.MeshBasicMaterial({ color: '#ff6a2b', transparent: true, opacity: 0.9 }),
    coal: M('#22252c', { roughness: 0.5 }), wood: M('#7a5232'), woodEnd: M('#c79a6a'),
    pine: M('#2f5a4f'), pine2: M('#3b6b5c'), trunk: M('#5a3d27'), rock: M('#7f8ea3'),
    coat: M('#2b3550', { roughness: 0.9 }), scarf: M('#b8462f'),
    door: new T.MeshBasicMaterial({ color: '#ffc46e', side: T.DoubleSide }), doorCold: M('#263148', { side: T.DoubleSide }),
    cross: M('#6b4a30', { transparent: true }),
  };

  /* ---------- ground ---------- */
  const groundGeo = new T.PlaneGeometry(26, 26, 52, 52);
  groundGeo.rotateX(-Math.PI / 2);
  { // drifts: flat in the camp, rolling outside it
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = Math.max(Math.abs(x), Math.abs(z));
      const out = Math.max(0, Math.min(1, (d - 4.8) / 2.5));
      const n = Math.sin(x * 0.9 + z * 0.4) * 0.5 + Math.sin(z * 1.3 - x * 0.7) * 0.35 + Math.sin(x * 2.1 + z * 1.7) * 0.15;
      pos.setY(i, out * (0.35 + n * 0.5) - 0.01);       // the camp itself stays flat under the heat ring
    }
    groundGeo.computeVertexNormals();
  }
  const ground = new T.Mesh(groundGeo, M('#dde7f2', { roughness: 0.95, flatShading: false }));
  ground.receiveShadow = true;
  scene.add(ground);

  // Faint tile grid inside the camp
  {
    const pts = [];
    for (let i = 0; i <= sim.COLS; i++) { pts.push(i - HALF, 0.012, -HALF, i - HALF, 0.012, HALF, -HALF, 0.012, i - HALF, HALF, 0.012, i - HALF); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pts, 3));
    scene.add(new T.LineSegments(g, new T.LineBasicMaterial({ color: '#7d93b3', transparent: true, opacity: 0.18 })));
  }

  /* ---------- heat ring on the snow ---------- */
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
  const ringTex = canvasTex(512, (g, n) => {
    g.strokeStyle = '#fff'; g.lineWidth = 7; g.setLineDash([22, 26]);
    g.beginPath(); g.arc(n / 2, n / 2, n / 2 - 6, 0, Math.PI * 2); g.stroke();
  });
  const heat = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.55 }));
  heat.rotation.x = -Math.PI / 2; heat.position.y = 0.02; heat.renderOrder = 1;
  const ring = new T.Mesh(new T.PlaneGeometry(2, 2), new T.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, color: '#ffc27a' }));
  ring.rotation.x = -Math.PI / 2; ring.position.y = 0.03; ring.renderOrder = 2;
  scene.add(heat, ring);

  /* ---------- the furnace ---------- */
  const fur = new T.Group();
  {
    const add = (geo, m, x, y, z, shadow = true) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; fur.add(o); return o; };
    add(new T.CylinderGeometry(0.62, 0.7, 0.16, 8), mat.iron2, 0, 0.08, 0);
    add(new T.CylinderGeometry(0.42, 0.55, 0.62, 8), mat.iron, 0, 0.47, 0);
    const band = add(new T.CylinderGeometry(0.47, 0.5, 0.12, 8, 1, true), mat.glow, 0, 0.42, 0, false);
    band.userData.glow = true;
    add(new T.CylinderGeometry(0.47, 0.42, 0.1, 8), mat.iron2, 0, 0.83, 0);
    add(new T.CylinderGeometry(0.11, 0.13, 0.75, 6), mat.iron2, 0.18, 1.2, -0.12);
    add(new T.CylinderGeometry(0.16, 0.16, 0.08, 6), mat.iron, 0.18, 1.6, -0.12);
    // fire bowl on top
    const flameA = add(new T.ConeGeometry(0.2, 0.5, 6), mat.flame2, -0.08, 1.1, 0.08, false);
    const flameB = add(new T.ConeGeometry(0.12, 0.36, 6), mat.flame, -0.06, 1.08, 0.1, false);
    fur.userData.flames = [flameA, flameB];
    // coal pile and wood stack beside it
    const lump = new T.DodecahedronGeometry(0.1, 0);
    for (let i = 0; i < 11; i++) { const a = i * 2.39, r = 0.12 + (i % 4) * 0.06; add(lump, mat.coal, 0.95 + Math.cos(a) * r, 0.07 + (i < 3 ? 0.08 : 0), 0.55 + Math.sin(a) * r).rotation.set(i, i * 2, 0); }
    const log = new T.CylinderGeometry(0.07, 0.07, 0.55, 6); log.rotateZ(Math.PI / 2);
    for (let i = 0; i < 6; i++) { const row = i < 3 ? 0 : 1; add(log, mat.wood, -0.95, 0.08 + row * 0.13, 0.45 + (i % 3) * 0.15 - row * 0.07 + (row ? 0.07 : 0)); }
  }
  fur.position.set(0, 0, 0);
  scene.add(fur);
  // soft halo above the fire (fakes bloom)
  const halo = new T.Sprite(new T.SpriteMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: T.AdditiveBlending, opacity: 0.7 }));
  halo.position.set(-0.07, 1.15, 0.08); halo.scale.set(1.3, 1.3, 1);
  scene.add(halo);

  /* ---------- scenery: pines and rocks outside the camp ---------- */
  function pine(x, z, s) {
    const g = new T.Group();
    const trunk = new T.Mesh(new T.CylinderGeometry(0.06, 0.08, 0.3, 5), mat.trunk); trunk.position.y = 0.15; g.add(trunk);
    for (let i = 0; i < 3; i++) {
      const cone = new T.Mesh(new T.ConeGeometry(0.42 - i * 0.1, 0.55, 6), i % 2 ? mat.pine2 : mat.pine); cone.position.y = 0.45 + i * 0.3; g.add(cone);
      const cap = new T.Mesh(new T.ConeGeometry(0.22 - i * 0.05, 0.2, 6), mat.snow); cap.position.y = 0.62 + i * 0.3; g.add(cap);
    }
    g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(x, 0, z); g.scale.setScalar(s); g.rotation.y = x * 3 + z;
    scene.add(g);
  }
  const seeded = (i => () => { i = (i * 16807) % 2147483647; return (i - 1) / 2147483646; })(7);
  for (let i = 0; i < 46; i++) {
    const a = seeded() * Math.PI * 2, d = 5.6 + seeded() * 5;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (Math.max(Math.abs(x), Math.abs(z)) < 5.1) continue;
    pine(x, z, 0.8 + seeded() * 0.7);
  }
  for (let i = 0; i < 14; i++) {
    const a = seeded() * Math.PI * 2, d = 5.2 + seeded() * 3;
    const r = new T.Mesh(new T.DodecahedronGeometry(0.18 + seeded() * 0.25, 0), mat.rock);
    r.position.set(Math.cos(a) * d, 0.1, Math.sin(a) * d); r.rotation.set(seeded() * 3, seeded() * 3, 0); r.castShadow = r.receiveShadow = true;
    scene.add(r);
  }

  /* ---------- tents and people (built on demand, keyed by tent object) ---------- */
  const tentGeo = new T.ConeGeometry(0.42, 0.62, 4); tentGeo.rotateY(Math.PI / 4); tentGeo.translate(0, 0.31, 0);
  const capGeo = new T.ConeGeometry(0.16, 0.22, 4); capGeo.rotateY(Math.PI / 4); capGeo.translate(0, 0.53, 0);
  const doorGeo = new T.BufferGeometry();
  doorGeo.setAttribute('position', new T.Float32BufferAttribute([-0.13, 0, 0, 0.13, 0, 0, 0, 0.3, 0], 3)); doorGeo.computeVertexNormals();
  const bodyGeo = new T.CapsuleGeometry(0.075, 0.12, 3, 8); bodyGeo.translate(0, 0.15, 0);
  const headGeo = new T.SphereGeometry(0.068, 10, 8); headGeo.translate(0, 0.34, 0);
  const scarfGeo = new T.TorusGeometry(0.06, 0.022, 5, 10); scarfGeo.rotateX(Math.PI / 2); scarfGeo.translate(0, 0.27, 0);
  const warmCol = new T.Color('#c46a34'), coldCol = new T.Color('#6f86a8');
  const views = new Map();

  function makeTent(tent) {
    const g = new T.Group();
    const m = M('#c46a34');
    const body = new T.Mesh(tentGeo, m); body.castShadow = body.receiveShadow = true; g.add(body);
    const cap = new T.Mesh(capGeo, mat.snow); cap.castShadow = true; g.add(cap);
    const door = new T.Mesh(doorGeo, mat.door);
    door.position.set(0, 0.0, 0.3); door.rotation.x = -0.6; door.scale.set(1, 1, 1); g.add(door);
    g.position.set(wx(tent.c + 0.5), 0, wz(tent.r + 0.5));
    g.scale.setScalar(0.01);
    scene.add(g);
    const person = new T.Group();
    const headMat = M('#ffb347', { flatShading: false, roughness: 0.6 });
    const b = new T.Mesh(bodyGeo, mat.coat), h = new T.Mesh(headGeo, headMat), sc = new T.Mesh(scarfGeo, mat.scarf);
    [b, h, sc].forEach(o => { o.castShadow = true; person.add(o); });
    scene.add(person);
    const v = { g, m, cap, door, person, headMat, born: 0, warmK: tent.warm ? 1 : 0 };
    views.set(tent, v);
    return v;
  }
  function dropView(tent) {
    const v = views.get(tent); if (!v) return;
    scene.remove(v.g, v.person); v.m.dispose(); v.headMat.dispose(); views.delete(tent);
  }

  // Lost markers: a small wooden cross that fades
  const crossGeo = (() => {
    const a = new T.BoxGeometry(0.05, 0.4, 0.05); a.translate(0, 0.2, 0);
    const b = new T.BoxGeometry(0.24, 0.05, 0.05); b.translate(0, 0.28, 0);
    const g = new T.BufferGeometry();
    const pa = a.toNonIndexed().attributes, pb = b.toNonIndexed().attributes;
    g.setAttribute('position', new T.Float32BufferAttribute([...pa.position.array, ...pb.position.array], 3));
    g.setAttribute('normal', new T.Float32BufferAttribute([...pa.normal.array, ...pb.normal.array], 3));
    return g;
  })();
  const crosses = new Map();

  /* ---------- smoke and snow ---------- */
  const puffTex = canvasTex(64, (g, n) => {
    const r = g.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, n, n);
  });
  const puffs = [];
  for (let i = 0; i < 28; i++) {
    const s = new T.Sprite(new T.SpriteMaterial({ map: puffTex, color: '#7d8799', transparent: true, depthWrite: false, opacity: 0 }));
    s.userData = { life: 0 }; s.visible = false; scene.add(s); puffs.push(s);
  }
  let puffClock = 0;

  const FLAKES = 900;
  const flakePos = new Float32Array(FLAKES * 3), flakeSpd = new Float32Array(FLAKES);
  for (let i = 0; i < FLAKES; i++) { flakePos[i * 3] = (Math.random() - 0.5) * 16; flakePos[i * 3 + 1] = Math.random() * 7; flakePos[i * 3 + 2] = (Math.random() - 0.5) * 16; flakeSpd[i] = 0.5 + Math.random() * 0.7; }
  const flakeGeo = new T.BufferGeometry(); flakeGeo.setAttribute('position', new T.BufferAttribute(flakePos, 3));
  const flakeMat = new T.PointsMaterial({ color: '#ffffff', size: 3, sizeAttenuation: false, map: puffTex, transparent: true, depthWrite: false, opacity: 0.9 });
  const snow = new T.Points(flakeGeo, flakeMat);
  scene.add(snow);

  /* ---------- input: tap a tile ---------- */
  const ray = new T.Raycaster(), ndc = new T.Vector2(), floor = new T.Plane(new T.Vector3(0, 1, 0), 0), hit = new T.Vector3();
  cv.addEventListener('pointerdown', e => {
    const b = cv.getBoundingClientRect();
    ndc.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ndc, cam);
    if (!ray.ray.intersectPlane(floor, hit)) return;
    sim.tap(Math.floor(hit.x + HALF), Math.floor(hit.z + HALF));
  });
  sim.on('lost', tent => dropView(tent));

  /* ---------- per-frame ---------- */
  const tmpC = new T.Color();
  function draw(dt) {
    const t = S.t, night = sim.nightness(), storm = S.storm ? 1 : 0;
    const lit = S.coal > 0;

    // Sky, fog and light follow the day clock and the storm
    tmpC.copy(skyDay).lerp(skyNight, night * 0.85);
    if (storm) tmpC.lerp(skyStorm, 0.45);
    scene.background.lerp(tmpC, Math.min(1, dt * 3));
    scene.fog.color.copy(scene.background);
    scene.fog.near = lerp(scene.fog.near, storm ? 15 : 26, Math.min(1, dt * 2));
    scene.fog.far = lerp(scene.fog.far, storm ? 34 : 46, Math.min(1, dt * 2));
    hemi.intensity = lerp(1.45, 0.45, night) * (storm ? 1.1 : 1);
    hemi.color.set(night > 0.5 ? '#8fa8d8' : '#cfe0ff');
    sun.intensity = lerp(1.7, 0.35, night) * (storm ? 0.45 : 1);
    sun.color.set(night > 0.5 ? '#9fb7ff' : '#fff1dc');
    const flick = 1 + Math.sin(t * 9) * 0.06 + Math.sin(t * 23) * 0.04;
    fire.intensity = lit ? (3 + S.burn * 2.6) * flick * (1 + night * 0.8) : 0.4;
    fire.distance = Math.max(2, S.r * 2.3);

    // Heat ring
    const R = Math.max(0.05, S.r);
    heat.scale.set(R * 1.12, R * 1.12, 1);
    heat.material.opacity = (lit ? 0.6 + night * 0.25 : 0.12) * flick;
    ring.scale.set(R, R, 1); ring.rotation.z = t * 0.12;
    ring.material.color.set(storm ? '#a7d3ff' : '#ffc27a');
    ring.material.opacity = lit ? 0.9 : 0.4;

    // Furnace fire
    const fl = fur.userData.flames;
    fl.forEach((f, i) => { f.visible = lit; f.scale.set(1, (0.65 + S.burn * 0.25) * (1 + Math.sin(t * (13 + i * 5)) * 0.12), 1); f.rotation.y = t * (2 + i); });
    mat.glow.color.set(lit ? '#ffb347' : '#5a2c1c');
    halo.visible = lit; halo.material.opacity = (0.45 + S.burn * 0.12) * flick; halo.scale.setScalar(0.9 + S.burn * 0.35);

    // Tents and people
    for (const tent of S.tents) {
      const v = views.get(tent) || makeTent(tent), p = tent.p;
      v.born = Math.min(1, v.born + dt * 3);
      const pop = v.born < 1 ? 1 + Math.sin(v.born * Math.PI) * 0.25 : 1;
      v.g.scale.setScalar(Math.max(0.01, v.born) * pop);
      v.warmK = lerp(v.warmK, tent.warm ? 1 : 0, Math.min(1, dt * 2));
      v.m.color.copy(coldCol).lerp(warmCol, v.warmK);
      v.cap.visible = v.warmK < 0.5;
      v.door.material = v.warmK > 0.5 ? mat.door : mat.doorCold;
      const st = sim.status(p);
      v.headMat.color.set(st.col);
      const shiver = p.cold > 0.12 ? Math.sin(t * 45) * p.cold * 0.025 : 0;
      const bob = p.moving ? Math.abs(Math.sin(t * 10)) * 0.03 : 0;
      v.person.position.set(wx(p.x) + shiver, bob, wz(p.y));
      v.person.rotation.y = p.face;
      v.person.scale.setScalar(v.born * 1.45);
    }
    for (const tent of [...views.keys()]) if (!S.tents.includes(tent)) dropView(tent);

    // Lost markers
    for (const m of S.marks) {
      let c = crosses.get(m);
      if (!c) { c = new T.Mesh(crossGeo, mat.cross.clone()); c.position.set(wx(m.x), 0, wz(m.y)); c.castShadow = true; scene.add(c); crosses.set(m, c); }
      c.material.opacity = Math.min(1, m.t / 3);
    }
    for (const [m, c] of crosses) if (!S.marks.includes(m)) { scene.remove(c); c.material.dispose(); crosses.delete(m); }

    // Smoke from the chimney
    puffClock -= dt;
    if (lit && puffClock <= 0) {
      puffClock = 0.5 / (1 + S.burn);
      const s = puffs.find(x => !x.visible);
      if (s) { s.visible = true; s.userData.life = 0; s.position.set(0.18, 1.7, -0.12); }
    }
    for (const s of puffs) {
      if (!s.visible) continue;
      const u = s.userData; u.life += dt;
      s.position.y += dt * 0.6; s.position.x += dt * (storm ? 1.2 : 0.18); s.position.z += dt * (storm ? 0.5 : 0.05);
      const k = u.life / 3.2;
      s.scale.setScalar(0.25 + k * 0.9);
      s.material.opacity = Math.max(0, 0.35 * (1 - k));
      if (k >= 1) s.visible = false;
    }

    // Snowfall: light when calm, sideways and thick in a storm
    const visible = storm ? FLAKES : 320, wind = storm ? 3.2 : 0.25, fall = storm ? 2.4 : 0.7;
    flakeGeo.setDrawRange(0, visible);
    for (let i = 0; i < visible; i++) {
      const j = i * 3;
      flakePos[j] += dt * (wind * flakeSpd[i] + Math.sin(t * 1.3 + i) * 0.08);
      flakePos[j + 1] -= dt * fall * flakeSpd[i];
      flakePos[j + 2] += dt * Math.cos(t * 0.9 + i) * 0.06;
      if (flakePos[j + 1] < 0) { flakePos[j + 1] = 7; flakePos[j] = (Math.random() - 0.5) * 16; flakePos[j + 2] = (Math.random() - 0.5) * 16; }
      if (flakePos[j] > 8) flakePos[j] = -8;
    }
    flakeGeo.attributes.position.needsUpdate = true;
    flakeMat.size = (storm ? 3.2 : 2.4) * renderer.getPixelRatio();

    renderer.render(scene, cam);
  }

  resize();
  window.addEventListener('resize', resize);
  if (window.ResizeObserver) new ResizeObserver(resize).observe(cv);
  PSV.view = { kind: '3d', draw, renderer, scene, cam };
})();
