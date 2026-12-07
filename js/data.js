/* PocketSurvival: shared data. One namespace for the whole game, as in the sister games (PS, PB, PG). */
(function () {
  'use strict';
  const PSV = window.PSV = window.PSV || {};
  PSV.VERSION = '0.1.0';
  PSV.STAGE = 'planning';
  // Fictional names only (the series keeps its own world).
  PSV.NAMES = ['Mara', 'Ivo', 'Tess', 'Bram', 'Oona', 'Kit', 'Sorrel', 'Juno', 'Pell', 'Rhea', 'Anselm', 'Wren',
    'Hollis', 'Edda', 'Corin', 'Lumi', 'Tobin', 'Sigrid'];
  PSV.TRAITS = ['Hardy', 'Cook', 'Night owl', 'Stubborn', 'Quick hands', 'Storyteller'];
})();
