/* PocketSurvival: hero portraits, drawn in code as SVG (no image files). A head-and-shoulders bust turned a little
   to the viewer's left, with big glossy eyes, soft shading, a rim light and a thick fur collar. Each hero's look
   (colors, hairStyle, hat, extra) picks the parts; unknown keys fall back to plain ones.
     PSV.portrait(hero, { frame: true }) -> '<svg ...>' (viewBox 0 0 120 120, width/height 100%, so CSS sizes it)
     PSV.portraitURI(hero, opts)         -> 'data:image/svg+xml;utf8,...' for <img src> or CSS backgrounds
   frame: true (default) draws a rarity card (rare blue, epic purple, legend gold); frame: false is the character
   alone on a transparent background, for round avatars. Every gradient/filter id gets a per-call prefix, so any
   number of portraits can share one page. */
(function () {
  'use strict';
  const PSV = window.PSV = window.PSV || {};
  let seq = 0;

  const RAR = {
    rare: { a: '#6cc0f5', b: '#2353a3', c: '#0f2654', line: '#c4ecff', glow: '#e2f5ff', rim: '#c9ecff' },
    epic: { a: '#c08cf5', b: '#5a2aa6', c: '#2a1052', line: '#f0dcff', glow: '#f6eaff', rim: '#ecd2ff' },
    legend: { a: '#ffd36e', b: '#d47a1e', c: '#5c2606', line: '#fff2c0', glow: '#fff6d6', rim: '#ffe6a6' },
  };
  const FACE = 'M37 50C37 35 47 27 60 27C73 27 83 35 83 50C83 63 77 73 66 78C61 80.5 56 80.5 52 78C43 73 37 63 37 50Z';
  const TAU = Math.PI * 2;

  /* ---------- helpers ---------- */
  function rgb(h) {
    h = String(h || '#888888').replace('#', '');
    if (h.length === 3) h = h.replace(/./g, '$&$&');
    const v = parseInt(h, 16) || 0;
    return [v >> 16 & 255, v >> 8 & 255, v & 255];
  }
  function mix(a, b, t) {
    const x = rgb(a), y = rgb(b);
    return '#' + x.map((c, i) => Math.max(0, Math.min(255, Math.round(c + (y[i] - c) * t))).toString(16).padStart(2, '0')).join('');
  }
  const dk = (c, t) => mix(c, '#1c1530', t);   // darken toward a deep cool tone (softer than black)
  const lt = (c, t) => mix(c, '#ffffff', t);
  const n = v => String(+v.toFixed(1)).replace(/^(-?)0\./, '$1.');   // short numbers: 0.5 -> .5
  function rng(s) {
    let h = 2166136261;
    for (const ch of String(s)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return () => ((h = Math.imul(h ^ h >>> 15, 2246822507) ^ Math.imul(h ^ h >>> 13, 3266489909)) >>> 0) / 4294967296;
  }
  const stops = s => s.map(t => `<stop${t[0] ? ` offset="${n(t[0])}"` : ''} stop-color="${t[1]}"${t[2] != null ? ` stop-opacity="${n(t[2])}"` : ''}/>`).join('');
  const lin = (id, at, s) => `<linearGradient id="${id}" ${at}>${stops(s)}</linearGradient>`;
  const rad = (id, at, s) => `<radialGradient id="${id}" ${at}>${stops(s)}</radialGradient>`;
  const V = 'x2="0" y2="1"';                                   // vertical gradient
  const US = 'gradientUnits="userSpaceOnUse"';
  const path = (d, fill, ex) => `<path d="${d}" fill="${fill}"${ex || ''}/>`;
  const line = (d, col, w, ex) => `<path d="${d}" fill="none" stroke="${col}" stroke-width="${String(w).replace(/^0\./, '.')}"${ex || ''}/>`;  // the root sets round caps
  function arcPts(cx, cy, rx, ry, a0, a1, k, r, wob) {
    const o = [];
    for (let i = 0; i < k; i++) { const a = a0 + (a1 - a0) * i / (k - 1); o.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a), r * (i % 2 ? 1 : wob)]); }
    return o;
  }

  /* ---------- the portrait ---------- */
  function portrait(hero, opts) {
    hero = hero || {}; opts = opts || {};
    const L = Object.assign({ skin: '#f1c7a0', hair: '#5a3a2a', hairStyle: 'short', hat: null, coat: '#3a4a6a', trim: '#f0e8d8', eyes: '#3b6ea5', extra: '' }, hero.look || {});
    const frame = opts.frame !== false;
    const R = RAR[hero.rarity] || RAR.rare;
    const P = 'ps' + String(hero.id || 'h').replace(/\W/g, '').slice(0, 2) + (++seq).toString(36) + '_';
    const X = L.extra, HS = L.hairStyle;
    const hatKind = !L.hat ? '' : (L.hatStyle || { goggles: 'beanie', beard: 'cap', bow: 'hood', medic: 'medic' }[X] || 'beanie');
    const skinSh = mix(L.skin, '#b2506a', 0.32), skinLn = dk(L.skin, 0.55);
    const hairDk = dk(L.hair, 0.42), hairLn = dk(L.hair, 0.6);
    const lightHair = rgb(L.hair).reduce((a, b) => a + b) > 560;
    const warm = X === 'flame';
    const furEdge = dk(L.trim, 0.42), u = id => `url(#${P}${id})`;
    let defs = '', c = '', fx = '';

    // A fluffy fur shape: overlapping balls in one shared gradient, a soft shadow copy below, and a few tufts.
    function fur(id, pts, grad, tufts) {
      defs += `<g id="${P}F${id}">${pts.map(p => `<circle cx="${Math.round(p[0])}" cy="${Math.round(p[1])}" r="${n(p[2])}"/>`).join('')}</g>`;
      let t = '';
      if (tufts) pts.forEach((p, i) => { if (i % 2) t += `M${n(p[0] - p[2] * 0.4)} ${n(p[1] + p[2] * 0.35)}q${n(p[2] * 0.35)} ${n(p[2] * 0.3)} ${n(p[2] * 0.75)} 0`; });
      return `<use href="#${P}F${id}" fill="${furEdge}" y="1.3"/><use href="#${P}F${id}" fill="${grad}"/>` + (t && line(t, furEdge, 0.7, ' opacity=".55"'));
    }

    /* defs */
    defs += lin(P + 's', '', [[0, lt(L.skin, 0.14)], [0.55, L.skin], [1, skinSh]]);
    defs += lin(P + 'h', V, lightHair
      ? [[0, '#fff'], [0.45, L.hair], [1, mix(L.hair, '#7f8fc4', 0.5)]]
      : [[0, lt(L.hair, 0.28)], [0.5, L.hair], [1, dk(L.hair, 0.35)]]);
    defs += lin(P + 'c', 'x2=".3" y2="1"', [[0, lt(L.coat, 0.18)], [0.6, L.coat], [1, dk(L.coat, 0.4)]]);
    if (L.hat) defs += lin(P + 't', 'x2=".4" y2="1"', [[0, lt(L.hat, 0.3)], [0.55, L.hat], [1, dk(L.hat, 0.3)]]);
    defs += lin(P + 'f', `${US} x1="0" y1="78" x2="0" y2="103"`, [[0, lt(L.trim, 0.7)], [0.5, L.trim], [1, dk(L.trim, 0.3)]]);
    defs += lin(P + 'w', V, [[0, '#cbd5ea'], [0.42, '#fff']]);
    defs += lin(P + 'i', V, [[0, dk(L.eyes, 0.55)], [0.5, L.eyes], [1, lt(L.eyes, warm ? 0.7 : 0.5)]]);
    defs += rad(P + 'b', '', [[0, '#ff6f86', 0.5], [1, '#ff6f86', 0]]);
    defs += lin(P + 'd', V, [[0, skinSh, 0.75], [1, skinSh, 0]]);
    defs += `<clipPath id="${P}k"><path d="${FACE}"/></clipPath>`;
    const rimCol = frame ? (warm ? '#ffe0b0' : R.rim) : '#d9eeff';
    defs += `<filter id="${P}r" x="-.1" y="-.1" width="1.2" height="1.2"><feMorphology in="SourceAlpha" operator="dilate" radius="1.1" result="d"/><feFlood flood-color="#1b1530"/><feComposite in2="d" operator="in" result="o"/>` +
      `<feOffset in="SourceAlpha" dx="2.6" dy="1.6" result="s"/><feComposite in="SourceAlpha" in2="s" operator="out"/><feGaussianBlur stdDeviation=".8"/><feComposite in2="SourceAlpha" operator="in" result="g"/><feFlood flood-color="${rimCol}"/><feComposite in2="g" operator="in" result="r"/>` +
      `<feMerge><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/><feMergeNode in="r"/></feMerge></filter>`;
    // one eye (the near one) drawn at the origin; the far one reuses it, a little narrower
    const lid = lightHair ? '#3a3550' : dk(L.hair, 0.65), sq = X === 'scar' || X === 'beard' ? 0.86 : 1, ey = 7 * sq;
    defs += `<g id="${P}e"><ellipse rx="6.1" ry="${n(ey)}" fill="${u('w')}"/><ellipse cx=".5" cy="${n(ey * 0.12)}" rx="4.9" ry="${n(ey * 0.8)}" fill="${u('i')}"/>` +
      `<ellipse cx=".5" cy="${n(ey * 0.18)}" rx="2.2" ry="${n(ey * 0.42)}" fill="${dk(L.eyes, 0.75)}"/><circle cx="1.8" cy="${n(-ey * 0.26)}" r="2.2" fill="#fff"/><circle cx="-2" cy="${n(ey * 0.42)}" r="1" fill="${warm ? '#ffe2a8' : '#fff'}"/>` +
      line(`M-6.6 ${n(-ey * 0.05)}Q-3.4 ${n(-ey * 1.2)} 1.2 ${n(-ey * 1.07)}Q5.8 ${n(-ey * 0.95)} 7.6 ${n(-ey * 0.15)}`, lid, 2.3) +
      line(`M-3.4 ${n(ey * 0.97)}Q0 ${n(ey * 1.12)} 3.7 ${n(ey * 0.92)}`, lid, 0.8, ' opacity=".45"') + '</g>';

    /* background card */
    let bg = '';
    if (frame) {
      defs += lin(P + 'g', 'x2=".2" y2="1"', [[0, R.a], [0.55, R.b], [1, R.c]]);
      defs += rad(P + 'o', 'cy=".4" r=".55"', [[0, R.glow, 0.9], [0.45, R.glow, 0.3], [1, R.glow, 0]]);
      defs += `<clipPath id="${P}q"><rect width="120" height="120" rx="12"/></clipPath>`;
      bg += `<rect width="120" height="120" fill="${u('g')}"/>`;
      if (hero.rarity === 'legend') bg += path('M60 46L34 0H48ZM60 46L70 0H84ZM60 46L0 10V26ZM60 46L120 18V34ZM60 46L104 0H118ZM60 46L0 44V58Z', '#fff', ' opacity=".14"');
      bg += `<rect width="120" height="120" fill="${u('o')}"/>`;
      const r = rng(hero.id || 'x'); let a = '', b = '';
      for (let i = 0; i < 13; i++) { const s = `M${n(4 + r() * 112)} ${n(4 + r() * 84)}h0`; if (i % 3) a += s; else b += s; }
      bg += line(a, '#fff', 1.4, ' opacity=".55"') + line(b, '#fff', 2.6, ' opacity=".8"');
    }

    /* character, back to front */
    const H = u('h');
    if (X === 'bow') {
      c += line('M97 10Q124 52 103 104', '#6e4123', 3.6) + line('M97 10L103 104', '#efe3c4', 0.7) + line('M100.5 13.5Q104 18 106 24', '#a8703e', 1.2) + path('M111 50h4v12h-4z', '#3d2a1c');
    }
    if (hatKind === 'hood') {
      c += path('M24 66C19 30 38 10 60 10C83 10 101 30 96 66C95 80 91 90 87 97L33 97C29 90 25 80 24 66Z', u('t'));
      c += path('M33 60C30 35 44 22 60 22C77 22 90 35 87 60C86 72 82 80 80 84L40 84C37 80 34 72 33 60Z', dk(L.hat, 0.5));
    }
    // back hair
    if (HS === 'flowing') {
      c += path('M30 52C24 26 42 12 62 13C84 14 98 30 94 52C96 64 102 74 113 79C107 84 105 89 110 97C101 95 97 99 97 107L30 107C21 96 24 76 30 52Z', H);
      c += line('M94 58Q98 70 106 78M90 70Q94 86 102 96', mix(L.hair, '#7f8fc4', 0.45), 0.9);
    } else if (HS === 'long') {
      c += path('M32 50C30 28 45 19 60 19C76 19 90 28 88 50C90 70 92 86 86 98L34 98C28 86 30 70 32 50Z', H);
    } else if (HS !== 'mohawk') {
      c += path('M34 56C30 31 44 18 60 18C77 18 90 31 86 56C85 64 82 70 80 72L40 72C37 68 35 62 34 56Z', H);
    }
    if (HS === 'bun') c += `<circle cx="88" cy="39" r="8.5" fill="${H}" stroke="${hairLn}" stroke-width=".8"/>` + line('M83 35Q88 32 92 36', lt(L.hair, 0.35), 1.2);
    // body
    c += path('M6 120C8 101 22 92 42 89L78 89C98 92 112 101 114 120Z', u('c'));
    c += line('M34 104Q38 112 36 120M86 104Q82 112 84 120', dk(L.coat, 0.35), 1, ' opacity=".7"') + line('M59 100V120', dk(L.coat, 0.45), 1.2);
    c += `<ellipse cx="60" cy="99" rx="32" ry="7" fill="${dk(L.coat, 0.5)}" opacity=".45"/>`;
    if (!warm) c += `<path d="M61.5 105.3h6M61.5 113.3h6" stroke="${L.trim}" stroke-width="2.6"/>`;
    if (X === 'bow') c += line('M90 96L42 120', '#6b4428', 5) + line('M90 96L42 120', '#8a5a34', 2.4, ' opacity=".7"') + `<rect x="62" y="105" width="6" height="5" rx="1" fill="#d8b25a" transform="rotate(-27 65 107.5)"/>`;
    if (X === 'medic') c += `<circle cx="38" cy="109" r="5.5" fill="#fff" stroke="#b9c3d3" stroke-width=".8"/>` + path('M36.8 105.4h2.4v2.4h2.4v2.4h-2.4v2.4h-2.4v-2.4h-2.4v-2.4h2.4z', '#e0393e');
    // neck and the back of the collar
    const big = X === 'scar' ? 1.15 : 1;
    c += fur('a', arcPts(60, 87, 21 * big, 3, Math.PI * 1.1, Math.PI * 1.9, 4, 6.5 * big, 1.1), u('f'));
    c += path('M50 70L50 88Q59 93 68 88L68 70Z', skinSh);
    // ear, scalp, face
    c += `<ellipse cx="83" cy="58" rx="4.3" ry="6" fill="${mix(L.skin, skinSh, 0.6)}"/>` + line('M84.3 55Q82.4 58 84.3 61.5', skinLn, 0.8, ' opacity=".6"');
    if (HS === 'mohawk') c += path('M36 53C35 30 46 21 60 21C75 21 85 30 84 53Z', mix(L.skin, dk(L.hair, 0.3), 0.32));
    c += path(FACE, u('s'));
    c += `<g clip-path="url(#${P}k)"><rect x="30" y="27" width="60" height="${HS === 'mohawk' ? 6 : 20}" fill="${u('d')}"/><ellipse cx="85" cy="64" rx="9" ry="22" fill="${skinSh}" opacity=".35"/><ellipse cx="42.5" cy="58" rx="3" ry="6" fill="#fff" opacity=".22"/>` +
      (X === 'scar' ? path('M38 60C42 74 50 80 60 80C70 80 78 74 82 60C82 78 70 84 60 84C50 84 38 78 38 60Z', dk(L.hair, 0.2), ' opacity=".35"') : '') + '</g>';
    // face features
    c += `<ellipse cx="44.5" cy="67.5" rx="5" ry="3" fill="${u('b')}"/><ellipse cx="69.5" cy="67.5" rx="5.6" ry="3.2" fill="${u('b')}"/>`;
    c += `<use href="#${P}e" transform="translate(47 58.5) scale(.87 .94)"/><use href="#${P}e" x="66.5" y="58.5"/>`;
    const bw = X === 'beard' || X === 'scar' ? 2.4 : 1.7, bc = lightHair ? mix(L.hair, '#6a6f8a', 0.55) : hairDk;
    c += X === 'scar' ? line('M42 47.5Q47 47.5 51.5 50.5M61.5 50.5Q66 47 72.5 46.5', bc, bw) : line('M42.5 48.6Q47 45.2 51.5 47M61.5 47Q66.5 44.6 72 47.4', bc, bw);
    c += line('M55.4 64.2Q54 66.6 56.4 67', skinLn, 0.9, ' opacity=".7"');
    const mouth = { goggles: 'open', beard: 'grin', scar: 'smirk', bow: 'soft', flame: 'soft' }[X] || 'smile', ml = dk(L.skin, 0.6);
    if (X === 'beard') {
      c += path('M37 58C38 72 46 85 58 87C71 86 81 74 83 58C80 66 76 70 70 70.5C66 68.5 62 68.4 59 69.4C55 68.4 50 68.6 47 70.5C42 70 39 65 37 58Z', H);
      c += line('M46 76Q48 80 52 82M58 79V84M68 77Q67 81 63 83', lt(L.hair, 0.25), 0.8, ' opacity=".8"');
    }
    if (mouth === 'open') c += path('M51.5 71Q57 72.6 61.6 70.6Q61 76.4 56.4 76.4Q52.3 76.4 51.5 71Z', '#7b2836') + path('M53.4 74.6Q56.4 73 59.4 74.8Q57.6 76.4 56.4 76.4Q54.4 76.4 53.4 74.6Z', '#f08a96');
    else if (mouth === 'grin') c += path('M51.5 73Q57 74.5 62.5 72.6Q61 77.6 56.8 77.6Q53 77.6 51.5 73Z', '#5a1e28') + path('M52.4 73.4Q57 74.6 61.8 73.2L61.4 74.6Q57 75.8 52.8 74.8Z', '#fff');
    else if (mouth === 'smirk') c += line('M52 72.6Q57.5 73.6 62 69.8', ml, 1.3);
    else if (mouth === 'soft') c += line('M53.6 72Q56.8 73.8 60 71.8', ml, 1.2);
    else c += line('M52 71.4Q56.5 75 61 71', ml, 1.3);
    if (X === 'scar') c += line('M41.5 44.5L45.5 51.5M48 66L52.5 74', '#b04a58', 1.8) + line('M41.5 44.5L45.5 51.5M48 66L52.5 74', '#f2a3a8', 0.6) + line('M42 48.6L45 46.8M49 70.6L52 69', '#b04a58', 0.8);
    if (X === 'beard') c += `<ellipse cx="71" cy="64.5" rx="4.6" ry="2" fill="#2a2a34" opacity=".35" transform="rotate(-18 71 64.5)"/>` + line('M40.5 63.5Q43.5 62 46.5 63.4', '#2a2a34', 1.6, ' opacity=".3"');

    // front hair
    if (HS === 'braid') {
      c += path('M35 48C37 50.5 40 51.5 43 50C45 52 50 51.5 52 48.5C55 50.5 61 50 63 47.5C68 49.5 78 49 85 47.5L85 44L35 44Z', H);
      c += path('M36 46C33 56 34 65 38 71C39 63 40 55 42.5 48Z', H);
    } else if (HS === 'short') {
      c += path('M35.5 44C34.5 52 35.5 58 38 63L41 60C40 54 40 49 41 44Z', H) + path('M84.5 44C85.5 52 84.5 58 82 63L79 60C80 54 80 49 79 44Z', H);
      c += path('M39 44Q45 51 50 47.5Q55 51 60.5 46.5Q66 50 73 46.5Q78 49 82 45L82 43L39 43Z', H);
    } else if (HS === 'long') {
      c += path('M37.5 52C37 34 48 25.5 60 25.5C72 25.5 83 34 82.5 52C79 44 73 38 67 36C64 43 55 47 45 46.5C42 48 39.5 50 37.5 52Z', H);
    } else if (HS === 'bun') {
      c += path('M35.5 47C33.5 57 34.5 65 38 72C39.5 64 40.5 56 43 49Z', H);
      c += path('M36 46Q46 56 58 48Q66 52 75 49Q80 50 84.5 46L84.5 43L36 43Z', H);
    } else if (HS === 'mohawk') {
      defs += lin(P + 'x', V, [[0, lt(L.hair, 0.4)], [1, dk(L.hair, 0.2)]]);
      c += path('M43 34C38 25 38 16 42 9C45 15 48 18 52 19C51 11 54 5 60 1C59 8 61 13 65 16C66 9 71 5 78 4C74 10 74 15 75 20C79 16 85 16 91 17C86 21 86 27 87 34C78 26 56 25 43 34Z', u('x'));
      c += line('M47 23Q47 17 45 13M56 18Q56 11 58 6M67 17Q68 12 73 8M77 23Q81 20 86 19', lt(L.hair, 0.5), 1, ' opacity=".75"');
    } else if (HS === 'flowing') {
      c += path('M36.5 54C34 32 47 21.5 62 21.5C77 21.5 86 32 84 50C80 42 74 36.5 66 34C63 42 53 47 42 46.5C39.5 48.5 37.5 51 36.5 54Z', H);
    }
    // hats
    if (hatKind === 'beanie') {
      c += path('M33 45C31 25 44 14 60 14C77 14 90 25 87 45Z', u('t'));
      c += line('M47 18Q42 30 43 40M60 15V40M73 18Q78 30 77 40', dk(L.hat, 0.3), 0.8, ' opacity=".6"');
      c += path('M30 48.5C29 42.5 31 38.5 35 38Q60 34.5 85 38C89 38.5 91 42.5 90 48.5Q60 43 30 48.5Z', dk(L.hat, 0.12));
      c += line('M31.5 43.5Q60 38 88.5 43.5', dk(L.hat, 0.3), 6.4, ' stroke-linecap="butt" stroke-dasharray=".9 5"');
      defs += rad(P + 'p', `${US} cx="60" cy="6" r="11"`, [[0, '#fff'], [0.5, L.trim], [1, dk(L.trim, 0.3)]]);
      c += fur('p', [[63, 13, 5.5], [58.5, 10, 4.5], [67.5, 9.5, 4.5], [63, 6.5, 4], [62, 10, 4]], u('p'));
    } else if (hatKind === 'cap') {
      c += path('M34 44C33 25 45 16 60 16C76 16 87 25 86 44Z', u('t'));
      c += path('M33 44.5Q60 38 87 44.5L87 48Q60 41.5 33 48Z', '#3a2a22');
      c += path('M22 48Q28 41 45 42.5Q42 48 34 49.6Q27 50.6 22 48Z', dk(L.hat, 0.25));
      c += line('M44 21Q52 18 60 18', '#fff', 1.4, ' opacity=".35"');
      c += `<rect x="50" y="24" width="15" height="13" rx="4" fill="#b98a3c" stroke="#5e4320" stroke-width=".8"/>`;
      defs += rad(P + 'l', '', [[0, '#fff'], [0.45, '#fff3a0'], [1, '#ffb43a']]);
      defs += rad(P + 'y', '', [[0, '#fff6b0', 0.85], [0.4, '#ffd860', 0.3], [1, '#ffd860', 0]]);
      c += `<circle cx="57.5" cy="30.5" r="4.8" fill="${u('l')}" stroke="#7a5a24" stroke-width=".8"/>`;
      fx += `<circle cx="57.5" cy="30.5" r="17" fill="${u('y')}"/>`;
    } else if (hatKind === 'hood') {
      defs += rad(P + 'u', `${US} cx="60" cy="52" r="36"`, [[0.62, dk(L.trim, 0.35)], [0.82, lt(L.trim, 0.55)], [1, L.trim]]);
      c += fur('u', arcPts(60, 52, 27.5, 31, Math.PI * 0.86, Math.PI * 2.14, 15, 4.7, 1.15), u('u'), 1);
    } else if (hatKind === 'medic') {
      c += path('M33 45C31 24 44 13 60 13C77 13 90 24 87 45Z', u('t'));
      c += line('M42 22Q52 16 62 16', '#fff', 1.6, ' opacity=".8"');
      c += path('M53.2 21.5h5.6v5h5v5.6h-5v5h-5.6v-5h-5v-5.6h5z', '#e0393e', ' stroke="#9a1f28" stroke-width=".6"');
      defs += lin(P + 'v', `${US} x1="0" y1="36" x2="0" y2="50"`, [[0, '#fff'], [0.55, L.trim], [1, '#aab6ca']]);
      c += fur('v', arcPts(60, 64, 28, 21, Math.PI * 1.18, Math.PI * 1.82, 12, 4, 1.12), u('v'));
    }
    if (X === 'goggles') {
      defs += lin(P + 'n', 'x2=".3" y2="1"', [[0, '#d8fbff'], [0.5, '#4fb0d8'], [1, '#1b4a78']]);
      c += line('M33 32Q60 21 87 32', '#3b2e28', 3.6);
      for (const g of [[50, 28.5], [70, 27.5]]) c += `<circle cx="${g[0]}" cy="${g[1]}" r="7" fill="#c9973f" stroke="#5e4320" stroke-width=".9"/><circle cx="${g[0]}" cy="${g[1]}" r="5" fill="${u('n')}"/>` + line(`M${g[0] - 3} ${g[1] - 2}Q${g[0] - 1} ${g[1] - 4} ${g[0] + 1.5} ${g[1] - 3.6}`, '#fff', 1.2);
    }
    // the front of the collar
    c += fur('z', arcPts(60, 82, 28 * big, 11.5 * big, Math.PI * 0.97, Math.PI * 0.03, 11, 6.6 * big, 1.15), u('f'), 1);
    if (X === 'scar') {   // steel shoulder plates over the fur
      defs += lin(P + 'm', V, [[0, '#eef2f8'], [0.5, '#9aa6b8'], [1, '#4c556c']]);
      const pl = ` stroke="#2e3346" stroke-width=".8"`;
      c += path('M80 95C94 88 112 96 116 114L107 116C103 104 94 99 82 101Z', u('m'), pl) + path('M83 102C95 100 105 106 109 117L100 119C97 111 91 107 84 108Z', u('m'), pl);
      c += `<path d="M95 94.5h0M106 101h0" stroke="#2e3346" stroke-width="2.2" stroke-linecap="round"/>` + line('M88 93.5Q100 91 109 99', '#fff', 1, ' opacity=".7"');
    }
    // long locks falling over the collar
    if (HS === 'braid') {
      c += `<g fill="${H}" stroke="${hairLn}" stroke-width=".7">`;
      for (let i = 0; i < 5; i++) {   // braid lobes, tilted alternately
        const x = 83 + i * 1.3, y = 66 + i * 7, a = i % 2 ? 0.44 : -0.44, dx = 4.6 * Math.cos(a), dy = 4.6 * Math.sin(a), A = `A4.6 4.2 ${i % 2 ? 25 : -25} 1 0 `;
        c += `<path d="M${n(x - dx)} ${n(y - dy)}${A}${n(x + dx)} ${n(y + dy)}${A}${n(x - dx)} ${n(y - dy)}Z"/>`;
      }
      c += '</g>';
      c += `<rect x="85" y="96" width="6" height="3.4" rx="1.4" fill="${L.hat || '#c0392b'}"/>` + path('M86 99L84 106L88 103L91 107L90.5 99Z', H);
    } else if (HS === 'long') {
      c += path('M39.5 49C33 64 36 84 31 103C40 101 45 91 44 79C43 68 41 58 43.5 50Z', H) + path('M80.5 49C87 64 84 84 89 103C80 101 75 91 76 79C77 68 79 58 76.5 50Z', H);
      c += line('M38 62Q36 78 34 94M82 62Q84 78 86 94', lt(L.hair, 0.4), 0.9, ' opacity=".7"');
    } else if (HS === 'flowing') {
      c += path('M38 48C30 62 32 82 22 100C27 105 36 104 39 97C44 89 44 80 43.5 72C43 64 41 56 42.5 50Z', H) + path('M82.5 48C90 62 88 80 99 97C93 102 85 100 81.5 92C79 86 79 78 79 72C79 64 80 56 79 50Z', H);
      c += line('M37 60Q35 80 28 97M84 60Q86 80 94 95M51 30Q46 38 44 45M63 26Q61 34 57 41', mix(L.hair, '#7f8fc4', 0.45), 0.9);
    }
    // crown shine on visible hair
    if (!L.hat && HS !== 'mohawk') c += line('M44 31Q56 23.5 72 27.5', '#fff', 2, ' opacity=".55"');
    if (hatKind === 'hood') c += line('M47 31Q57 27 69 29', '#fff', 1.6, ' opacity=".5"');
    // flame charm, circlet and embers
    if (warm) {
      defs += lin(P + 'j', V, [[0, '#fff7c2'], [0.45, '#ffb347'], [1, '#e8452a']]);
      defs += rad(P + 'G', '', [[0, '#ffcf6a', 0.9], [0.35, '#ff9a3a', 0.45], [1, '#ff7a2a', 0]]);
      defs += `<g id="${P}M"><circle r="4" fill="${u('G')}"/><circle r="1" fill="#fff1b8"/></g>`;
      c += line('M47 92Q59 104 72 92', '#ffd27a', 0.9);
      c += path('M59.5 99C63 103.5 65 106 64 110.5C63.4 113.6 61.6 115 59.5 115C57.2 115 55 113.4 55 110.4C55 107.2 57.3 106 57.8 103C59 105.3 60.2 104.6 59.5 99Z', u('j'), ' stroke="#9a3a14" stroke-width=".6"');
      c += path('M59.6 106.5C61.2 108.5 61.8 110 61.3 111.6C60.9 112.8 60.2 113.3 59.5 113.3C58.6 113.3 57.8 112.6 57.8 111.4C57.8 109.8 59 109 59.6 106.5Z', '#fff7d0');
      c += line('M40 38.5Q60 31 82 38', '#e8b24a', 1.3) + path('M60 31.8l2.4 3-2.4 3-2.4-3z', '#ff8a3a', ' stroke="#8a3a10" stroke-width=".5"');
      fx += `<circle cx="59.5" cy="109" r="12" fill="${u('G')}"/>`;
      const r = rng('ember' + hero.id);
      for (const p of [[16, 72], [24, 42], [101, 40], [107, 66], [13, 98], [99, 84], [32, 22], [90, 16]]) {
        const s = n(0.8 + r() * 0.9);
        fx += `<use href="#${P}M" transform="translate(${p[0]} ${p[1]}) scale(${s})"/>`;
      }
    }

    const body = `<g filter="url(#${P}r)">${c}</g>${fx}`;
    let svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120" width="100%" height="100%" stroke-linecap="round" role="img"><title>${String(hero.name || '').replace(/[<>&"]/g, '')}</title><defs>${defs}</defs>`;
    if (frame) {
      svg += `<g clip-path="url(#${P}q)">${bg}${body}</g>`;
      svg += `<rect x="3.5" y="3.5" width="113" height="113" rx="9" fill="none" stroke="${R.line}" stroke-opacity=".85" stroke-width="1.4"/><rect x=".8" y=".8" width="118.4" height="118.4" rx="11.4" fill="none" stroke="${R.c}" stroke-width="1.6"/>`;
    } else svg += body;
    return svg + '</svg>';
  }

  PSV.portrait = portrait;
  PSV.portraitURI = (hero, opts) => 'data:image/svg+xml;utf8,' + encodeURIComponent(portrait(hero, opts));
})();
