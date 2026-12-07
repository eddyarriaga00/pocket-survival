/* PocketSurvival: shared data. One namespace for the whole game, as in the sister games (PS, PB, PG). */
(function () {
  'use strict';
  const PSV = (typeof window !== 'undefined' ? window : globalThis).PSV = (typeof window !== 'undefined' ? window : globalThis).PSV || {};
  PSV.VERSION = '0.4.0';
  PSV.STAGE = 'prototype';

  // Fictional names only (the series keeps its own world).
  PSV.NAMES = ['Mara', 'Ivo', 'Tess', 'Bram', 'Oona', 'Kit', 'Sorrel', 'Juno', 'Pell', 'Rhea', 'Anselm', 'Wren',
    'Hollis', 'Edda', 'Corin', 'Lumi', 'Tobin', 'Sigrid', 'Ansel', 'Brisk', 'Dagny', 'Fenn', 'Greta', 'Isak',
    'Liv', 'Moss', 'Nell', 'Orrin', 'Pia', 'Rune', 'Saga', 'Teo', 'Ulla', 'Vale', 'Yara', 'Bo'];
  // Traits do something small and visible.
  PSV.TRAITS = {
    hardy: { name: 'Hardy', desc: 'Feels the cold 30% less' },
    quick: { name: 'Quick hands', desc: 'Works 25% faster' },
    cook: { name: 'Cook', desc: 'Doubles what a cookhouse adds' },
    tracker: { name: 'Tracker', desc: 'Hunts 30% better' },
    story: { name: 'Storyteller', desc: '+1 Hope every evening' },
  };

  /* Buildings. Costs in wood/coal. jobs = worker places. Rates are per worker per game second while at work. */
  PSV.BUILD = {
    furnace: { name: 'Furnace', icon: '🔥', unique: true, desc: 'The heart of the camp. More burn, wider ring, faster coal.' },
    tent: { name: 'Tent', icon: '⛺', cost: { wood: 6 }, beds: 2, insul: 0.6, desc: 'Beds for 2. Outside the heat they freeze at night.' },
    cabin: { name: 'Cabin', icon: '🛖', beds: 3, insul: 0.3, upgradeOf: 'tent', cost: { wood: 14 }, desc: 'Beds for 3, and keeps the cold out far better.' },
    woodyard: { name: 'Woodyard', icon: '🪓', cost: { wood: 8 }, jobs: 2, makes: 'wood', rate: 0.11, desc: '2 workers cut wood by day.' },
    coalmine: { name: 'Coal mine', icon: '⛏️', cost: { wood: 12 }, jobs: 3, makes: 'coal', rate: 0.1, seam: true, desc: 'Must sit on a dark coal seam. 3 workers.' },
    hunters: { name: "Hunter's lodge", icon: '🏹', cost: { wood: 10 }, jobs: 2, makes: 'food', rate: 0.045, desc: '2 hunters bring in food by day.' },
    cookhouse: { name: 'Cookhouse', icon: '🍲', cost: { wood: 14, coal: 4 }, jobs: 1, desc: 'A cook makes the hunt go 50% further.' },
    infirmary: { name: 'Infirmary', icon: '🩺', cost: { wood: 14, coal: 6 }, jobs: 1, beds: 3, desc: 'Heals the sick and frostbitten 3× faster. A medic doubles it.' },
    hub: { name: 'Heat hub', icon: '♨️', cost: { wood: 18, coal: 10 }, desc: 'A small ring of heat of its own. Burns extra coal.' },
  };
  PSV.BUILD_ORDER = ['tent', 'woodyard', 'coalmine', 'hunters', 'cookhouse', 'infirmary', 'hub'];
  PSV.FURNACE_UP = [null, null, { wood: 30, coal: 20 }, { wood: 50, coal: 40 }]; // cost to reach level 2, 3

  /* Goals: they teach the camp one step at a time. */
  PSV.GOALS = [
    { id: 'mine', text: 'Build a coal mine on a dark seam' },
    { id: 'hunt', text: "Build a hunter's lodge" },
    { id: 'beds', text: 'Give everyone a bed' },
    { id: 'cook', text: 'Build a cookhouse' },
    { id: 'hub', text: 'Warm the mine: put a heat hub near it' },
    { id: 'infirmary', text: 'Build an infirmary before the storms get worse' },
    { id: 'furnace2', text: 'Upgrade the furnace' },
    { id: 'whiteout', text: 'Survive the Whiteout (day 30)' },
  ];

  /* Event cards: a choice with a visible cost. Effects are applied by sim.choose(). */
  PSV.EVENTS = [
    { id: 'stranger', title: 'A stranger at the gate', text: 'A woman with frost in her hair asks to come in. She has nothing but her hands.',
      options: [{ label: 'Let her in', fx: { people: 1, hope: 3 } }, { label: 'Turn her away', fx: { hope: -6 } }] },
    { id: 'family', title: 'A family in the snow', text: 'Three of them, half frozen, carrying a child between them.',
      options: [{ label: 'Take them in', fx: { people: 3, newCold: 0.5, hope: 5 } }, { label: 'Food, then send them on', fx: { food: -6, hope: 1 } }, { label: 'Turn them away', fx: { hope: -10 } }] },
    { id: 'thief', title: 'Coal is going missing', text: 'Someone has been taking coal from the pile at night.',
      options: [{ label: 'Search the tents', fx: { coal: 8, hope: -5 } }, { label: 'Let it go', fx: { coal: -10 } }] },
    { id: 'hunt', title: 'The hunters see a herd', text: 'Elk, close, but the sky is turning. They want to go now.',
      options: [{ label: 'Let them go', fx: { food: 12, hurt: 2, hurtCold: 0.3 } }, { label: 'Keep everyone in', fx: {} }] },
    { id: 'depot', title: 'An old depot', text: 'Scouts saw a buried supply depot an hour out.',
      options: [{ label: 'Send a team', fx: { coal: 20, wood: 10, hurt: 2, hurtCold: 0.25 } }, { label: 'Too far', fx: {} }] },
    { id: 'fever', title: 'A fever in the camp', text: 'One of yours is burning up. The warmest bed is the furnace itself.',
      options: [{ label: 'Burn extra coal tonight', fx: { coal: -8, heal: 1, hope: 2 } }, { label: 'Hope it breaks', fx: { sicken: 1 } }] },
    { id: 'song', title: 'A song by the fire', text: 'Someone starts singing. People drift over from their tents.',
      options: [{ label: 'Let it go on late', fx: { hope: 6, coal: -4 } }, { label: 'Everyone to bed', fx: { hope: 1 } }] },
    { id: 'wolves', title: 'Wolves on the hunters’ path', text: 'Tracks around the lodge this morning. Big ones.',
      options: [{ label: 'Hunt them down', fx: { food: 8, hurt: 1, hurtCold: 0.35 } }, { label: 'Stay close to camp', fx: { food: -4 } }] },
  ];
})();
