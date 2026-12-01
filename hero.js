/* Portfolio — hero.js (design.md §14.40)
   The globe in the header. It is the Numit figure (real, sourced events, drawn by
   lab.js) made into something to hold: drag it, or use the arrow keys, and it turns.
   Let go and it coasts to a stop. Nothing moves until the reader moves it. */

(function () {
  'use strict';
  const root = document.documentElement;
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* the globe */
  const box = document.querySelector('[data-globe]');
  const L = window.Lab;
  if (!box || !L || !L.renderGlobe) return;
  const stage = box.querySelector('.globe-stage');
  const read = box.querySelector('.globe-read');
  const st = { lon: L.GL.LON, lit: 1, dim: false, focus: null };
  const OPT = { full: false };
  let w = 0, h = 0, raf = 0;

  const radius = () => Math.max(30, Math.min((h - 42) / 2, (w - 20) / 2));   // lab.js's own radius for a stage this size
  const east = (l) => `${Math.abs(l)}°${l < 0 ? 'W' : 'E'}`;
  const norm = (l) => { l = Math.round(l) % 360; if (l > 180) l -= 360; if (l <= -180) l += 360; return l; };

  const draw = () => {
    raf = 0;
    if (!w) return;
    stage.innerHTML = L.renderGlobe(st, { w, h, ...OPT });
    // the drawing's own key sits in the corners of its box; here the count is written beside the globe
    stage.querySelectorAll('text, .gl-key-s, .gl-key-l').forEach((n) => n.remove());
    const view = L.globeView(st, w, h, OPT), D = L.globe();
    const said = `${view.shadow.length} of ${D.shadow.length} events of breaking and ${view.light.length} of ${D.light.length} of repair in view`;
    if (read) read.textContent = said + '.';
    const lon = norm(st.lon);
    stage.setAttribute('aria-valuenow', lon);
    stage.setAttribute('aria-valuetext', `${east(lon)}: ${said}`);
  };
  const queue = () => { if (!raf) raf = requestAnimationFrame(draw); };

  new ResizeObserver(() => {
    const b = stage.getBoundingClientRect();
    w = Math.round(b.width); h = Math.round(b.height);
    queue();
  }).observe(stage);

  // drag sideways to turn; on release the globe keeps a little of its speed and slows
  let turn = null, speed = 0, coast = 0;
  const glide = () => {
    coast = 0;
    if (Math.abs(speed) < 0.12) return;
    st.lon -= speed;
    speed *= 0.94;
    queue();
    coast = requestAnimationFrame(glide);
  };
  stage.addEventListener('pointerdown', (e) => {
    if (coast) { cancelAnimationFrame(coast); coast = 0; }
    turn = { x: e.clientX, lon: st.lon, last: e.clientX, t: performance.now() };
    speed = 0;
    stage.setPointerCapture(e.pointerId);
    stage.classList.add('is-held');
  });
  stage.addEventListener('pointermove', (e) => {
    if (!turn) return;
    const perPx = (180 / Math.PI) / radius();
    st.lon = turn.lon - (e.clientX - turn.x) * perPx;
    const now = performance.now(), dt = Math.max(1, now - turn.t);
    speed = ((e.clientX - turn.last) * perPx) * (16 / dt);        // degrees a frame
    turn.last = e.clientX; turn.t = now;
    queue();
  });
  const letGo = () => {
    if (!turn) return;
    turn = null;
    stage.classList.remove('is-held');
    st.lon = norm(st.lon);
    if (!calm && Math.abs(speed) > 0.4) coast = requestAnimationFrame(glide);
    queue();
  };
  stage.addEventListener('pointerup', letGo);
  stage.addEventListener('pointercancel', letGo);
  stage.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 30 : 10;
    if (e.key === 'ArrowLeft') st.lon = norm(st.lon - step);
    else if (e.key === 'ArrowRight') st.lon = norm(st.lon + step);
    else if (e.key === 'Home') st.lon = L.GL.LON;
    else return;
    e.preventDefault();
    queue();
  });

  root.classList.add('globe-on');
})();
