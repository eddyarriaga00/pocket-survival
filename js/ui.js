/* PocketSurvival: the toy's HUD, buttons and banner. Reads PSV.sim; the renderer (3D or 2D) calls PSV.ui.tick(dt). */
(function () {
  'use strict';
  const PSV = window.PSV, sim = PSV.sim, S = sim.S;
  const $ = id => document.getElementById(id);
  const hud = { coal: $('hCoal'), wood: $('hWood'), temp: $('hTemp'), warm: $('hWarm') };
  const banner = $('banner'), gatherBtn = $('gather'), gatherT = $('gatherT');

  function vibrate(p) { try { navigator.vibrate && navigator.vibrate(p); } catch (e) { /* iPhones refuse it */ } }

  document.querySelectorAll('[data-burn]').forEach(b => b.addEventListener('click', () => { sim.setBurn(+b.dataset.burn); vibrate(8); }));
  sim.on('burn', n => document.querySelectorAll('[data-burn]').forEach(x => x.classList.toggle('on', +x.dataset.burn === n)));
  gatherBtn.addEventListener('click', () => { if (sim.gather()) vibrate(15); });
  const modeBtns = document.querySelectorAll('[data-story]');
  const showMode = () => modeBtns.forEach(x => x.classList.toggle('on', (x.dataset.story === '1') === S.story));
  modeBtns.forEach(b => b.addEventListener('click', () => { sim.setStory(b.dataset.story === '1'); showMode(); }));
  showMode();
  sim.on('build', () => vibrate(12));
  sim.on('storm', on => on && vibrate([20, 40, 20]));
  sim.on('lost', () => vibrate([30, 60, 30]));

  let t = 0;
  function tick(dt) {
    t -= dt; if (t > 0) return; t = 0.15;
    hud.coal.textContent = Math.floor(S.coal);
    hud.coal.parentElement.classList.toggle('low', S.coal < 10);
    hud.wood.textContent = Math.floor(S.wood);
    hud.temp.textContent = Math.round(sim.outsideTemp()) + '°';
    hud.warm.textContent = `${S.tents.filter(x => x.warm).length}/${S.tents.length}`;
    let text, cls = '';
    if (S.msgT > 0) text = S.msg;
    else if (S.storm) { text = `🌨️ Storm · ${Math.ceil(sim.STORM - S.cycle)}s`; cls = 'storm'; }
    else if (sim.CALM - S.cycle <= sim.FORECAST) { text = `⚠️ Storm in ${Math.ceil(sim.CALM - S.cycle)}s · stock coal`; cls = 'storm'; }
    else if (S.coal <= 0) text = '🔥 The furnace is out!';
    else text = `Day ${S.day} · ${sim.nightness() > 0.35 ? 'night' : 'day'}`;
    banner.textContent = text; banner.className = 'banner ' + cls;
    gatherBtn.disabled = S.gatherCd > 0 || S.storm;
    gatherT.textContent = S.storm ? 'too dangerous' : S.gatherCd > 0 ? `back in ${Math.ceil(S.gatherCd)}s` : '+14 coal +8 wood';
  }

  // One loop for whichever renderer is active: PSV.view = { draw(dt) } is set by camp3d.js or camp2d.js.
  let last = 0, started = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    if (!document.hidden && PSV.view) { sim.step(dt); PSV.view.draw(dt); tick(dt); }
    requestAnimationFrame(frame);
  }
  PSV.ui = { tick, vibrate, start() { if (!started) { started = true; requestAnimationFrame(frame); } } };
})();
