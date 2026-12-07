/* PocketSurvival: the camp sim. No DOM and no drawing, so the same rules run under the 3D view, the 2D fallback and
   (from M1) headless in Node. Units are tiles: tile (c, r) covers x in [c, c+1), y in [r, r+1); the furnace sits in the
   middle tile. Time is real time while the page is open (the day clock); nothing advances while it is closed. */
(function () {
  'use strict';
  const PSV = window.PSV = window.PSV || {};

  const COLS = 9, ROWS = 9;
  const RADIUS = [0, 1.7, 2.6, 3.5];      // heat ring in tiles, by burn
  const BURN = [0, 0.22, 0.45, 0.95];     // coal per second, by burn
  const CALM = 42, STORM = 14, FORECAST = 12, DAY = 40, GATHER_CD = 6, MAX_TENTS = 12;
  const furnace = { c: 4, r: 4 };
  const SETTINGS_KEY = 'pocketsurvival.settings.v1';

  const rnd = (a, b) => a + Math.random() * (b - a);
  const pick = a => a[Math.floor(Math.random() * a.length)];
  const settings = (() => { try { return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {}; } catch (e) { return {}; } })();

  const S = {
    coal: 40, wood: 30, burn: 2, r: RADIUS[2], strain: 0,
    t: DAY * 0.3, cycle: 0, storm: false, day: 1,
    story: !!settings.story,                // Story difficulty: people get frostbitten but are never lost
    tents: [], marks: [], names: (PSV.NAMES || []).slice(),
    gatherCd: 0, msg: '', msgT: 0, lost: 0,
  };
  const listeners = {};
  const emit = (ev, a) => (listeners[ev] || []).forEach(f => f(a));

  function say(text, secs) { S.msg = text; S.msgT = secs || 2.6; emit('say', text); }

  function outsideTemp() { return S.storm ? -42 : -20 - 6 * nightness(); }
  function dayFrac() { return (S.t % DAY) / DAY; }               // 0 = midnight, .5 = noon
  function nightness() { return Math.max(0, Math.cos(dayFrac() * Math.PI * 2)) ** 2; }
  function status(p) {
    if (p.cold < 0.12) return { key: 'warm', label: 'Warm', col: '#ffb347' };
    if (p.cold < 0.45) return { key: 'cold', label: 'Cold', col: '#cfe6ff' };
    if (p.cold < 0.8) return { key: 'freezing', label: 'Freezing', col: '#7fb8ff' };
    return { key: 'frostbite', label: 'Frostbitten', col: '#5b8cff' };
  }
  const inRing = (c, r) => Math.hypot(c - furnace.c, r - furnace.r) <= S.r + 0.25;

  function addTent(c, r) {
    const name = S.names.length ? S.names.splice(Math.floor(Math.random() * S.names.length), 1)[0] : 'Stranger';
    const tent = { c, r, warm: inRing(c, r), p: { name, trait: pick(PSV.TRAITS || ['Hardy']), x: c + 0.5, y: r + 0.8, tx: c + 0.5, ty: r + 0.8, cold: 0, wait: rnd(0, 2), face: 0 } };
    S.tents.push(tent);
    return tent;
  }

  /* ---------- actions ---------- */
  function tap(c, r) {
    if (c < 0 || r < 0 || c >= COLS || r >= ROWS) return;
    if (c === furnace.c && r === furnace.r) {
      const secs = S.coal / Math.max(0.01, BURN[S.burn]);
      return say(S.coal > 0 ? `Furnace · ${['', 'Low', 'Steady', 'Overdrive'][S.burn]} · coal lasts ${Math.round(secs)}s` : 'The furnace is out. Send an expedition!');
    }
    const tent = S.tents.find(t => t.c === c && t.r === r);
    if (tent) return say(`${tent.p.name} · ${tent.p.trait} · ${status(tent.p).label}`);
    if (S.tents.length >= MAX_TENTS) return say('The camp is full for now.');
    if (S.wood < 5) return say('Not enough wood (5). Send an expedition.');
    S.wood -= 5;
    const t = addTent(c, r);
    emit('build', t);
    say(t.warm ? `${t.p.name} moves in. Warm, for now.` : `${t.p.name} moves in… outside the heat.`);
  }
  function setBurn(n) { S.burn = n; emit('burn', n); }
  function gather() {
    if (S.gatherCd > 0 || S.storm) return false;
    S.coal += 14; S.wood += 8; S.gatherCd = GATHER_CD;
    say('The haulers are back: +14 coal, +8 wood');
    return true;
  }
  function setStory(on) {
    S.story = !!on;
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify({ story: S.story })); } catch (e) { /* private mode */ }
    say(S.story ? 'Story: no one is lost to the cold.' : 'Survival: the cold can take people for good.');
  }

  /* ---------- step ---------- */
  function step(dt) {
    S.t += dt; S.cycle += dt;
    S.day = 1 + Math.floor((S.t - DAY * 0.3) / DAY);
    if (!S.storm && S.cycle >= CALM) { S.storm = true; S.cycle = 0; say('🌨️ The storm hits. The ring shrinks.', 3); emit('storm', true); }
    else if (S.storm && S.cycle >= STORM) { S.storm = false; S.cycle = 0; say('The storm passes. Count your people.', 3); emit('storm', false); }

    if (S.coal > 0) S.coal = Math.max(0, S.coal - BURN[S.burn] * dt);
    if (S.burn === 3 && S.coal > 0) {
      S.strain += dt;
      if (S.strain > 18) { setBurn(2); S.strain = 0; say('⚠️ The furnace groans. Back to Steady before it cracks.', 3); }
    } else S.strain = Math.max(0, S.strain - dt * 0.6);
    let target = S.coal > 0 ? RADIUS[S.burn] : 0.6;
    if (S.storm) target = Math.max(0.6, target - 0.9);
    S.r += (target - S.r) * Math.min(1, dt * 1.6);

    S.gatherCd = Math.max(0, S.gatherCd - dt);
    S.msgT = Math.max(0, S.msgT - dt);

    const temp = outsideTemp(), fx = furnace.c + 0.5, fy = furnace.r + 0.5;
    for (let i = S.tents.length - 1; i >= 0; i--) {
      const tent = S.tents[i], p = tent.p, hx = tent.c + 0.5, hy = tent.r + 0.5;
      tent.warm = inRing(tent.c, tent.r);
      if (tent.warm) p.cold = Math.max(0, p.cold - dt * 0.12);
      else p.cold = Math.min(S.story ? 0.79 : 1, p.cold + dt * (-temp / 20) * 0.022);
      if (p.cold >= 1) {
        S.marks.push({ x: hx, y: hy, t: 8 });
        S.tents.splice(i, 1); S.lost++;
        say(`💔 ${p.name} was lost to the cold.`, 3.5);
        emit('lost', tent);
        continue;
      }
      // Warm people walk to the fire and back; cold ones huddle by their door.
      p.wait -= dt;
      if (p.wait <= 0) {
        p.wait = rnd(1.5, 4);
        if (tent.warm && !S.storm && Math.random() < 0.55) {
          const a = rnd(0, Math.PI * 2), d = rnd(0.7, Math.max(0.9, S.r * 0.8));
          p.tx = fx + Math.cos(a) * d; p.ty = fy + Math.sin(a) * d;
        } else { p.tx = hx + rnd(-0.18, 0.18); p.ty = hy + 0.38; }
      }
      const spd = (tent.warm ? 0.9 : 0.4) * dt;
      const dx = p.tx - p.x, dy = p.ty - p.y, dd = Math.hypot(dx, dy);
      if (dd > 0.01) { p.x += dx / dd * Math.min(spd, dd); p.y += dy / dd * Math.min(spd, dd); p.face = Math.atan2(dx, dy); p.moving = true; }
      else p.moving = false;
    }
    for (const m of S.marks) m.t -= dt;
    S.marks = S.marks.filter(m => m.t > 0);
  }

  function reset() {
    S.tents.length = 0;
    addTent(3, 3); addTent(5, 4); addTent(4, 6); addTent(7, 2);
  }
  reset();

  PSV.sim = {
    S, COLS, ROWS, CALM, STORM, FORECAST, DAY, furnace,
    step, tap, setBurn, gather, setStory, say, status, outsideTemp, nightness, dayFrac,
    on(ev, f) { (listeners[ev] = listeners[ev] || []).push(f); },
  };
  PSV.toy = S; // for the console and tools
})();
