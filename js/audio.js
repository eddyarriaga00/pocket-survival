/* PocketSurvival: sound, all synthesized in WebAudio (no files yet). Wind that rises with storms, the furnace's
   crackle that follows the burn, and small cues for building, storms, losses and choices. Buses into a limiter,
   as in the sister games. Starts on the first tap (browsers require it). */
(function () {
  'use strict';
  const PSV = window.PSV;
  const KEY = 'pocketsurvival.settings.v1';
  let ac = null, master, wind, windGain, windFilter, fireGain, sfx, on = true;
  try { on = (JSON.parse(localStorage.getItem(KEY)) || {}).sound !== false; } catch (e) { /* */ }

  function noiseBuffer(secs) {
    const b = ac.createBuffer(1, ac.sampleRate * secs, ac.sampleRate), d = b.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } // brown noise
    return b;
  }
  function start() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    ac = new AC();
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -10; lim.ratio.value = 12; lim.connect(ac.destination);
    master = ac.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(lim);
    // Wind
    wind = ac.createBufferSource(); wind.buffer = noiseBuffer(4); wind.loop = true;
    windFilter = ac.createBiquadFilter(); windFilter.type = 'bandpass'; windFilter.frequency.value = 400; windFilter.Q.value = 0.7;
    windGain = ac.createGain(); windGain.gain.value = 0.08;
    wind.connect(windFilter).connect(windGain).connect(master); wind.start();
    // Fire bus and sfx bus
    fireGain = ac.createGain(); fireGain.gain.value = 0.25; fireGain.connect(master);
    sfx = ac.createGain(); sfx.gain.value = 0.5; sfx.connect(master);
  }
  function crackle() {
    if (!ac) return;
    const t = ac.currentTime, len = 0.01 + Math.random() * 0.03;
    const src = ac.createBufferSource(), b = ac.createBuffer(1, Math.ceil(ac.sampleRate * len), ac.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
    src.buffer = b;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1500 + Math.random() * 3000; f.Q.value = 1.5;
    const g = ac.createGain(); g.gain.value = 0.3 + Math.random() * 0.7;
    src.connect(f).connect(g).connect(fireGain); src.start(t);
  }
  function tone(freq, dur, type, vol, slide) {
    if (!ac || !on) return;
    const t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
    o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol || 0.3, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(sfx); o.start(t); o.stop(t + dur + 0.05);
  }
  const cues = {
    tap: () => tone(660, 0.06, 'triangle', 0.12),
    build: () => { tone(140, 0.18, 'square', 0.18, 70); setTimeout(() => tone(180, 0.12, 'square', 0.12, 90), 90); },
    storm: () => tone(90, 1.6, 'sawtooth', 0.12, 50),
    lost: () => { tone(330, 0.5, 'sine', 0.2, 220); setTimeout(() => tone(247, 0.9, 'sine', 0.18, 196), 300); },
    goal: () => { tone(523, 0.12, 'triangle', 0.18); setTimeout(() => tone(784, 0.2, 'triangle', 0.18), 110); },
    event: () => tone(392, 0.25, 'triangle', 0.15),
    haul: () => tone(440, 0.15, 'triangle', 0.14, 660),
    collect: () => { tone(880, 0.07, 'triangle', 0.13); setTimeout(() => tone(1320, 0.1, 'triangle', 0.11), 60); },
    tick: () => tone(1200, 0.025, 'square', 0.04),
    no: () => tone(200, 0.15, 'square', 0.1, 150),
  };

  let crackT = 0;
  function update(dt) {
    if (!ac || !PSV.sim.S) return;
    const S = PSV.sim.S, st = PSV.sim.stormNow(), t = ac.currentTime;
    const w = st ? (st.whiteout ? 0.55 : 0.35) : 0.07 + PSV.sim.nightness() * 0.05;
    windGain.gain.setTargetAtTime(w, t, 0.8);
    windFilter.frequency.setTargetAtTime((st ? 700 : 380) + Math.sin(t * 0.4) * 160 + Math.sin(t * 1.7) * 60, t, 0.3);
    fireGain.gain.setTargetAtTime(S.coal > 0 ? 0.12 + S.burn * 0.08 : 0, t, 0.3);
    crackT -= dt;
    if (S.coal > 0 && crackT <= 0) { crackle(); crackT = Math.random() * (0.25 / S.burn); }
  }
  function setOn(v) {
    on = !!v;
    try { const s = JSON.parse(localStorage.getItem(KEY)) || {}; s.sound = on; localStorage.setItem(KEY, JSON.stringify(s)); } catch (e) { /* */ }
    if (master) master.gain.setTargetAtTime(on ? 0.9 : 0, ac.currentTime, 0.05);
  }
  document.addEventListener('visibilitychange', () => { if (ac) document.hidden ? ac.suspend() : ac.resume(); });

  PSV.audio = { start, update, cue: n => cues[n] && cues[n](), setOn, get on() { return on; } };
})();
