/* Portfolio — count.js (design.md §14.36, §14.43)
   Records visits with the site's own counter (Munnetrum/portfolio-visits, a Cloudflare
   Worker). No cookie, no IP stored, no third party. Nothing is sent before the page has
   loaded, so it never delays reading.
   - a page view, once the page has loaded;
   - how long the page was on screen and how far down it was read, when the reader leaves it;
   - which links were used (email, LinkedIn, GitHub, the résumé, the live apps), which
     figures were worked, which photos were opened, a copy, a print, reaching Contact.
   ?via=<tag> on any link is kept for the rest of the visit, so a reader who arrives from
   the résumé and opens two case studies counts as one tagged visit.
   ?nocount (once, in your own browser) stops your own visits being counted.
   The note form on the home page (#note) is sent here too, whether or not counting is on. */
(function () {
  'use strict';
  var BASE = 'https://portfolio-visits.work-sarveshvishnu.workers.dev';
  var live = location.hostname === 'sarvesh-vishnu.github.io';
  if (!live) {
    if (!/[?&]counttest\b/.test(location.search)) { wireNote(null); return; }   // local test only: send to a local counter
    BASE = 'http://localhost:8799';
  }
  var started = Date.now();
  var q, via = '', counting = false;
  try {
    q = new URLSearchParams(location.search);
    if (q.has('nocount')) localStorage.setItem('nocount', '1');
    if (q.has('count')) localStorage.removeItem('nocount');
    counting = !localStorage.getItem('nocount') && !navigator.webdriver;
    via = (q.get('via') || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 40);
    try {
      if (via) sessionStorage.setItem('via', via); else via = sessionStorage.getItem('via') || '';
    } catch (e) { /* private mode */ }
  } catch (e) { counting = false; /* storage blocked: count nothing rather than break the page */ }

  wireNote(BASE);
  if (!counting) return;

  var path = location.pathname;
  var beacon = function (url, data) {
    var body = JSON.stringify(data);
    try {
      if (navigator.sendBeacon && navigator.sendBeacon(url, body)) return;
      fetch(url, { method: 'POST', body: body, keepalive: true, mode: 'no-cors' });
    } catch (e) { /* never break the page */ }
  };
  var event = function (kind, target, extra) {
    var d = { p: path, k: kind, t: target || '' };
    if (extra) { d.n = extra.n; d.d = extra.d; }
    beacon(BASE + '/e', d);
  };
  var once = {};
  var first = function (key, fn) { if (!once[key]) { once[key] = 1; fn(); } };

  // the page view
  var view = function () { beacon(BASE + '/v', { p: path, r: document.referrer, v: via, w: window.innerWidth }); };
  if (document.readyState === 'complete') setTimeout(view, 0);
  else window.addEventListener('load', function () { setTimeout(view, 0); });

  // reading: seconds while the page is on screen, and the deepest point reached
  var shown = document.visibilityState === 'visible' ? Date.now() : 0, kept = 0, depth = 0;
  var measure = function () {
    var h = document.documentElement.scrollHeight - window.innerHeight;
    var d = h > 0 ? Math.round(((window.scrollY || 0) / h) * 100) : 100;
    if (d > depth) depth = Math.min(100, d);
  };
  window.addEventListener('scroll', measure, { passive: true });
  var flush = function () {
    if (shown) { kept += Date.now() - shown; shown = 0; }
    var s = Math.round(kept / 1000);
    if (s >= 1) { measure(); event('read', '', { n: s, d: depth }); kept = 0; }
  };
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush(); else if (!shown) shown = Date.now();
  });
  window.addEventListener('pagehide', flush);

  // links: name the ones that matter, keep only the host for the rest
  var name = function (a) {
    var href = a.getAttribute('href') || '';
    if (/^mailto:/i.test(href)) return 'email';
    if (/linkedin\.com/i.test(href)) return 'linkedin';
    if (/github\.com/i.test(href)) return 'github';
    if (/resume\.pdf/i.test(href)) return 'resume-pdf';
    if (/resume\.html/i.test(href)) return 'resume-page';
    if (/ObscureMusicRecSys/i.test(href)) return 'obscure-app';
    if (/on-paper/i.test(href)) return 'on-paper';
    if (/numit\.vercel/i.test(href)) return 'numit-app';
    if (/substack/i.test(href)) return 'substack';
    try {
      var u = new URL(href, location.href);
      if (u.host !== location.host) return u.hostname.replace(/^www\./, '');
    } catch (e) { /* not a link we can read */ }
    return '';                                          // a page on this site: its view is counted already
  };
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href]');
    if (a) { var n = name(a); if (n) event('click', n); return; }
    var photo = e.target.closest && e.target.closest('.photo-frame img, .photo-frame');
    if (photo) {
      var img = photo.querySelector ? (photo.querySelector('img') || photo) : photo;
      var src = (img.getAttribute && img.getAttribute('src')) || '';
      var slug = (src.split('/').pop() || '').replace(/-\d+\.jpg$/, '');
      first('photo:' + slug, function () { event('photo', slug); });
    }
  }, true);

  // figures: the first time each one is worked on this page
  var worked = function (e) {
    var lab = e.target.closest && e.target.closest('[data-lab]');
    if (lab) { var n = lab.getAttribute('data-lab'); first('fig:' + n, function () { event('figure', n); }); }
  };
  document.addEventListener('pointerdown', worked, true);
  document.addEventListener('keydown', worked, true);
  document.addEventListener('input', worked, true);

  // a copy: only whether it held an email address, never what was copied
  document.addEventListener('copy', function () {
    var t = String(window.getSelection ? window.getSelection() : '');
    event('copy', /@/.test(t) ? 'email' : 'text');
  });
  window.addEventListener('beforeprint', function () { first('print', function () { event('print'); }); });

  // reaching Contact on the home page
  var contact = document.getElementById('contact');
  if (contact && 'IntersectionObserver' in window) {
    var seen = new IntersectionObserver(function (es) {
      es.forEach(function (x) { if (x.isIntersecting) { first('see:contact', function () { event('see', 'contact'); }); seen.disconnect(); } });
    }, { threshold: 0.4 });
    seen.observe(contact);
  }

  /* ------------------------------------------------------------ the note form */
  function wireNote(base) {
    var form = document.getElementById('note');
    if (!form) return;
    if (!base) return;                                  // off the live site with no local counter: leave the form hidden
    form.hidden = false;
    var status = form.querySelector('.note-status');
    var button = form.querySelector('button[type="submit"]');
    var say = function (text, bad) { status.textContent = text; status.classList.toggle('is-bad', !!bad); };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var m = form.elements.message.value.trim();
      if (m.length < 2) { say('Write a few words first.', true); form.elements.message.focus(); return; }
      button.disabled = true;
      say('Sending…');
      var v = '';
      try { v = sessionStorage.getItem('via') || ''; } catch (x) { /* private mode */ }
      fetch(base + '/n', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: JSON.stringify({ p: location.pathname, v: v, m: m, c: form.elements.reach.value.trim(), h: form.elements.website.value, s: Math.round((Date.now() - started) / 1000) }),
      }).then(function (r) { return r.json(); }).then(function (r) {
        if (r && r.ok) { form.reset(); say('Thank you. Your note reached me.'); }
        else if (r && r.why === 'limit') say('That is the most notes for today. Email me instead: sarveshvishnu@gmail.com', true);
        else say('That did not send. Email me instead: sarveshvishnu@gmail.com', true);
      }).catch(function () {
        say('That did not send. Email me instead: sarveshvishnu@gmail.com', true);
      }).then(function () { button.disabled = false; });
    });
  }
})();
