/* PocketSurvival: shared data. One namespace for the whole game, as in the sister games (PS, PB, PG).
   v1.0 is a fresh start: a fixed town of building plots around a great furnace. */
(function () {
  'use strict';
  const G = typeof window !== 'undefined' ? window : globalThis;
  const PSV = G.PSV = G.PSV || {};
  PSV.VERSION = '1.0.0';

  /* Buildings. cost = to build (level 1). rate = per minute at level 1. time = build seconds. */
  PSV.BUILD = {
    furnace: { name: 'Great Furnace', icon: '🔥', desc: 'The heart of the town. Its level caps every other building and opens new plots. Burns coal.' },
    shelter: { name: 'Shelter', icon: '🏠', cost: { wood: 30 }, time: 30, desc: 'Beds for survivors. More beds, more survivors arrive.' },
    sawmill: { name: 'Sawmill', icon: '🪚', cost: { wood: 20 }, time: 20, makes: 'wood', rate: 10, desc: 'Cuts wood all day, even while you are away.' },
    coalmine: { name: 'Coal Mine', icon: '⛏️', cost: { wood: 40 }, time: 30, makes: 'coal', rate: 6, desc: 'Digs the coal the furnace burns.' },
    hunters: { name: 'Hunting Lodge', icon: '🏹', cost: { wood: 35 }, time: 25, makes: 'food', rate: 8, desc: 'Brings in food to feed your survivors.' },
    cookhouse: { name: 'Cookhouse', icon: '🍲', cost: { wood: 80, coal: 30 }, time: 120, desc: 'Every hunting lodge brings 10% more food per level.' },
    barracks: { name: 'Barracks', icon: '🛡️', cost: { wood: 60, food: 20 }, time: 60, desc: 'Trains guards for the world map: gathering and hunting beasts.' },
    storehouse: { name: 'Storehouse', icon: '📦', cost: { wood: 70, coal: 20 }, time: 60, desc: 'Buildings hold 30% more before you collect, per level.' },
  };
  PSV.MAX_LV = 10;
  PSV.FREE_SECS = 180;                                 // the last three minutes of any build are free

  // The town plan: the furnace at tile (8, 8); an inner ring of six plots and an outer ring of eight.
  // Each plot is for one kind of building and opens at a furnace level.
  PSV.PLOTS = (() => {
    const out = [], ring = (n, r, a0, types, lvs) => {
      for (let k = 0; k < n; k++) {
        const a = (a0 + k * 360 / n) * Math.PI / 180;
        out.push({ id: out.length, type: types[k], unlock: lvs[k], c: 8 + Math.round(Math.cos(a) * r), r: 8 + Math.round(Math.sin(a) * r) });
      }
    };
    ring(6, 3.6, 30, ['shelter', 'sawmill', 'shelter', 'coalmine', 'shelter', 'hunters'], [1, 1, 1, 1, 2, 1]);
    ring(8, 6.6, 22.5, ['barracks', 'shelter', 'sawmill', 'cookhouse', 'coalmine', 'storehouse', 'hunters', 'shelter'], [2, 3, 3, 4, 4, 2, 3, 5]);
    return out;
  })();

  const r5 = n => Math.round(n / 5) * 5;
  // Cost to go from level lv to lv + 1.
  PSV.upCost = (type, lv) => {
    if (type === 'furnace') { const k = Math.pow(2.05, lv - 1); return lv >= 2 ? { wood: r5(60 * k), coal: r5(40 * k), food: r5(25 * k) } : { wood: r5(60 * k), coal: r5(40 * k) }; }
    const base = PSV.BUILD[type].cost, k = Math.pow(1.85, lv), out = {};
    for (const r in base) out[r] = r5(base[r] * k);
    if (lv >= 2 && !out.coal) out.coal = r5(base.wood * 0.35 * Math.pow(1.7, lv - 1));
    return out;
  };
  // Seconds for an upgrade to level `to`.
  PSV.upTime = (type, to) => Math.round(type === 'furnace' ? 90 * Math.pow(2.35, to - 1) : (PSV.BUILD[type].time || 20) * Math.pow(2.05, to - 1));
  PSV.bedsAt = lv => 3 + lv;                                        // a shelter's beds
  PSV.rateMul = lv => 1 + 0.35 * (lv - 1);
})();
