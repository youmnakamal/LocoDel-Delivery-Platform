/* Self-playing demo ("Watch the demo").
   One button plays a short tour of all four apps by itself: it signs in with the demo accounts, opens the best
   pages, taps the fun parts and shows a caption for each one. It only looks and never saves anything
   (no order is placed, nothing is changed in the database). Stop it any time with the Stop button or Esc.
   The demo remembers where it is in sessionStorage, so it carries on after each page change. */
(function () {
  'use strict';
  var KEY = 'locodel-demo', TOURS = 'locodel-demo-tours';
  var ROLES = ['customer', 'partner', 'rider', 'admin'];
  var LOGIN = { customer: ['ahmed.salem', 'Pass@017'], partner: ['tarek.fouad', 'Pass@004'], rider: ['ali.ibrahim', 'Pass@012'], admin: ['mona.hassan', 'Pass@001'] };

  function $(s) { return document.querySelector(s); }
  function visible(s) { return Array.prototype.find.call(document.querySelectorAll(s), function (e) { return e.getClientRects().length; }); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function esc() { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); }
  function tap(s) { var e = visible(s); if (e) e.click(); return !!e; }
  function to(s, ms) {
    var e = visible(s); if (!e) return wait(300);
    var r = e.getBoundingClientRect();
    window.scrollTo({ top: Math.max(0, window.scrollY + r.top - Math.max(80, (window.innerHeight - r.height) / 2)), behavior: 'smooth' });
    ring(e);
    return wait(ms || 900);
  }

  /* The steps. who = the account the page needs ('public' = signed out). Each step shows its caption, then plays. */
  var STEPS = [
    { who: 'public', path: '/', say: 'Welcome to LocoDel: food and medicine from the shops around you.', play: function () { return wait(4200); } },
    { who: 'public', path: '/choose', say: 'Four apps in one website. Pick your character.', play: function () { return wait(3800); } },
    { who: 'customer', path: '/customer', say: 'Ahmed, a customer. His home page knows his zone, his wallet and his last order.', play: function () { return wait(3800); } },
    { who: 'customer', path: '/customer', say: 'Today’s offers play like stories.', play: function () { return to('.stories', 700).then(function () { tap('[data-story="0"]'); return wait(5200); }).then(function () { esc(); return wait(500); }); } },
    { who: 'customer', path: '/customer', say: 'What’s your mood? One tap opens the right shops.', play: function () { return to('.moods', 3200); } },
    { who: 'customer', path: '/customer', say: 'Can’t decide? Spin the wheel: every slice is a real dish near you.', play: function () { return to('.wheel-sec', 800).then(function () { tap('.wheel-go'); return wait(7500); }).then(function () { esc(); return wait(500); }); } },
    { who: 'customer', path: '/customer', say: 'Quick search on every page: Ctrl + K.', play: function () {
        tap('[data-palette-open]'); return wait(600).then(function () {
          var i = $('#palette input'); if (i) { var t = 'pizza', k = 0; return new Promise(function (r) { var iv = setInterval(function () { i.value = t.slice(0, ++k); i.dispatchEvent(new Event('input', { bubbles: true })); if (k >= t.length) { clearInterval(iv); r(); } }, 160); }); }
        }).then(function () { return wait(2600); }).then(function () { var d = $('#palette'); if (d && d.open) d.close(); esc(); return wait(400); }); } },
    { who: 'customer', path: '/customer/business/1', say: 'A shop page: photos, menu, ratings, and “Your usual?” to order again.', play: function () { return wait(2200).then(function () { return to('.menu, [class*=menu]', 2600); }); } },
    { who: 'customer', path: '/customer/checkout', say: 'Checkout shows exactly how the total is built. A voucher is cut with scissors.', play: function () { return wait(1600).then(function () { tap('[data-voucher]'); return wait(3600); }); } },
    { who: 'customer', path: '/customer/orders/6', say: 'Where is my order? Each rider moves on the live map.', play: function () { return to('[data-livemap], .livemap', 5000); } },
    { who: 'customer', path: '/customer/orders/6', say: 'Watch your order’s trip, step by step.', play: function () { return to('[data-story-open]', 600).then(function () { tap('[data-story-open]'); return wait(9000); }).then(function () { esc(); return wait(600); }); } },
    { who: 'customer', path: '/customer', say: 'Dark mode with one tap (key D). Arabic is one tap too (key A).', play: function () {
        tap('[data-pref="theme"]'); return wait(3000).then(function () { tap('[data-pref="theme"]'); return to('[data-pref="lang"]', 2400); }); } },
    { who: 'partner', path: '/partner', say: 'Tarek, a shop owner. New orders print in like kitchen tickets.', play: function () { return wait(2000).then(function () { return to('[data-tickets]', 2600); }); } },
    { who: 'partner', path: '/partner/kitchen', say: 'The kitchen screen, for a big screen on the kitchen wall.', play: function () { return wait(4200); } },
    { who: 'partner', path: '/partner/performance', say: 'Best sellers on a podium, and the rush hours of the week.', play: function () { return to('.podium2', 2800).then(function () { return to('.heat-wrap', 2600); }); } },
    { who: 'rider', path: '/rider', say: 'Ali, a rider. His day in rings, his streak and his earnings jar.', play: function () { return to('.rings', 3200).then(function () { return to('.rider-fun', 2600); }); } },
    { who: 'rider', path: '/rider', say: 'The next job on a map. He slides to confirm, so a wrong tap never counts.', play: function () { return to('.job', 4200); } },
    { who: 'admin', path: '/admin', say: 'Mona, the admin. One line says if the platform is healthy.', play: function () { return to('.verdict', 3000); } },
    { who: 'admin', path: '/admin', say: 'Ask the data in plain words.', play: function () { return to('[data-ask]', 700).then(function () { tap('[data-ask-q="Busiest zone"]'); return wait(3800); }); } },
    { who: 'admin', path: '/admin', say: 'City pulse and a live feed of everything happening now.', play: function () { return to('section:has(#pulse-h)', 2600).then(function () { return to('.feed-row', 2600); }); } },
    { who: 'admin', path: '/admin/wall', say: 'The live wall, for a big TV in the office.', play: function () { return wait(4500); } },
    { who: 'admin', path: '/admin/report', say: 'A one-page day report, ready to download as a PDF.', play: function () { return wait(4200); } }
  ];

  function state() { try { return JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch (e) { return null; } }
  function save(s) { try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch (e) {} }
  function who() {
    if (document.body.classList.contains('is-public')) return 'public';
    var m = (document.body.className.match(/role-(\w+)/) || [])[1]; return m || 'public';
  }

  // Keep the guided tour quiet while the demo plays, and put it back as it was afterwards
  function quietTours() {
    try { var was = {}; ROLES.forEach(function (r) { was[r] = localStorage.getItem('locodel-tour-' + r); localStorage.setItem('locodel-tour-' + r, '1'); }); sessionStorage.setItem(TOURS, JSON.stringify(was)); } catch (e) {}
  }
  function restoreTours() {
    try { var was = JSON.parse(sessionStorage.getItem(TOURS) || 'null'); if (was) ROLES.forEach(function (r) { if (was[r] === null) localStorage.removeItem('locodel-tour-' + r); }); sessionStorage.removeItem(TOURS); } catch (e) {}
  }

  function post(url, data) { return fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(data || {}).toString() }).catch(function () {}); }

  // Go to a step: sign out / in with the right demo account first if needed
  function go(i) {
    var st = STEPS[i], now = who(), p = Promise.resolve();
    if (st.who !== now) {
      if (now !== 'public') p = p.then(function () { return post('/logout'); });
      if (st.who !== 'public') p = p.then(function () { return post('/login/' + st.who, { username: LOGIN[st.who][0], password: LOGIN[st.who][1] }); });
    }
    p.then(function () {
      var here = location.pathname + location.search;
      if (st.who === now && here === st.path) run(); else location.href = st.path;
    });
  }

  /* ---- the caption bar, the ring and the end card ---- */
  var bar, ringEl, followed, raf;
  function ui(i) {
    if (!bar) {
      bar = document.createElement('div'); bar.className = 'demo-bar'; bar.setAttribute('role', 'status'); bar.setAttribute('aria-live', 'polite');
      bar.innerHTML = '<span class="demo-dot"></span><span class="demo-n"></span><span class="demo-say"></span><span class="demo-prog"><i></i></span><button type="button" class="demo-stop">■ Stop</button>';
      bar.querySelector('.demo-stop').addEventListener('click', stop);
      document.body.appendChild(bar);
    }
    bar.querySelector('.demo-n').textContent = (i + 1) + ' / ' + STEPS.length;
    bar.querySelector('.demo-say').textContent = STEPS[i].say;
    bar.querySelector('.demo-prog i').style.width = ((i + 1) / STEPS.length * 100) + '%';
    bar.classList.remove('pop'); void bar.offsetWidth; bar.classList.add('pop');
  }
  function ring(el) {
    if (!ringEl) { ringEl = document.createElement('div'); ringEl.className = 'demo-ring'; document.body.appendChild(ringEl); }
    followed = el; ringEl.hidden = false;
    cancelAnimationFrame(raf);
    (function loop() { if (!followed || !ringEl) return; var r = followed.getBoundingClientRect(), p = 8; ringEl.style.left = (r.left - p) + 'px'; ringEl.style.top = (r.top - p) + 'px'; ringEl.style.width = (r.width + p * 2) + 'px'; ringEl.style.height = (r.height + p * 2) + 'px'; raf = requestAnimationFrame(loop); })();
  }
  function clearRing() { followed = null; cancelAnimationFrame(raf); if (ringEl) ringEl.hidden = true; }

  function finish() {
    save(null); clearRing(); if (bar) { bar.remove(); bar = null; }
    var then = post('/logout');
    then.then(function () { try { sessionStorage.setItem(KEY + '-end', '1'); } catch (e) {} location.href = '/'; });
  }
  function endCard() {
    var d = document.createElement('div'); d.className = 'demo-end';
    d.innerHTML = '<div class="demo-end-card"><div class="demo-end-art">✿</div><h2>That was LocoDel</h2><p>Four apps, one database. Now try it yourself: press <b>Log in</b> and pick a character, or play the demo again.</p><div class="demo-end-acts"><button type="button" class="btn btn-go" data-demo-again>▶ Play again</button><button type="button" class="btn btn-line" data-demo-close>Try it myself</button></div></div>';
    document.body.appendChild(d);
    d.querySelector('[data-demo-again]').addEventListener('click', function () { d.remove(); start(); });
    d.querySelector('[data-demo-close]').addEventListener('click', function () { d.remove(); });
    d.addEventListener('click', function (e) { if (e.target === d) d.remove(); });
    if (window.LocoFx && LocoFx.burst) LocoFx.burst(window.innerWidth / 2, window.innerHeight / 2, 60, 8);
  }

  var stopped = false;
  function stop() {
    stopped = true; save(null); restoreTours(); clearRing(); esc();
    var d = $('#palette'); if (d && d.open) d.close();
    if (bar) { bar.remove(); bar = null; }
  }

  function run() {
    var s = state(); if (!s) return;
    var i = s.i, st = STEPS[i];
    if (!st) return finish();
    var here = (location.pathname + location.search) === st.path;
    if (!here) {
      // the page sent us somewhere else (for example an empty cart has no checkout): skip this step
      save({ i: i + 1 }); return STEPS[i + 1] ? go(i + 1) : finish();
    }
    ui(i); clearRing();
    Promise.resolve().then(function () { return wait(700); }).then(function () { return st.play(); }).catch(function () {}).then(function () {
      if (stopped || !state()) return;
      clearRing();
      save({ i: i + 1 });
      if (!STEPS[i + 1]) return finish();
      go(i + 1);
    });
  }

  function start() {
    stopped = false; quietTours(); save({ i: 0 });
    var d = $('#palette'); if (d && d.open) d.close();
    go(0);
  }
  window.LocoDemo = { start: start, stop: stop };

  function boot() {
    // buttons that start the demo
    document.querySelectorAll('[data-demo-start]').forEach(function (b) { b.addEventListener('click', function (e) { e.preventDefault(); start(); }); });
    // Esc (a real key press) or the Stop button ends it; P starts it
    document.addEventListener('keydown', function (e) {
      if (!e.isTrusted) return;
      if (e.key === 'Escape' && state()) { stop(); return; }
      var t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if ((e.key === 'p' || e.key === 'P') && !e.ctrlKey && !e.metaKey && !e.altKey && !state()) start();
    });
    var s = state();
    if (s) { if (document.readyState === 'complete') run(); else window.addEventListener('load', run); }
    else { try { if (sessionStorage.getItem(KEY + '-end')) { sessionStorage.removeItem(KEY + '-end'); restoreTours(); setTimeout(endCard, 600); } } catch (e) {} }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();

/* Loading shimmers: once a photo has arrived, its shimmer stops */
(function () {
  function done(img) { img.classList.add('loaded'); }
  function watch(root) {
    (root || document).querySelectorAll('img').forEach(function (img) {
      if (img.dataset.sh) return; img.dataset.sh = '1';
      if (img.complete && img.naturalWidth) done(img); else { img.addEventListener('load', function () { done(img); }, { once: true }); img.addEventListener('error', function () { done(img); }, { once: true }); }
    });
  }
  function boot() { watch(); try { new MutationObserver(function (m) { m.forEach(function (r) { r.addedNodes.forEach(function (n) { if (n.nodeType === 1) watch(n.tagName === 'IMG' ? n.parentNode : n); }); }); }).observe(document.body, { childList: true, subtree: true }); } catch (e) {} }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
