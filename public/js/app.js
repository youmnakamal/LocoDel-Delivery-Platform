/* LocoDel — small progressive enhancements. Every page also works as plain forms. */
try { (function () {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  /* ---------- Menu on small screens ---------- */
  $$('[data-menu]').forEach(b => b.addEventListener('click', () => document.body.classList.toggle('menu-open')));
  document.addEventListener('click', e => {
    if (document.body.classList.contains('menu-open') && !e.target.closest('.side') && !e.target.closest('[data-menu]')) {
      document.body.classList.remove('menu-open');
    }
  });

  /* ---------- Toasts: the result of the last action ---------- */
  $$('.toast').forEach(t => {
    const close = () => { t.style.transition = 'opacity .25s, transform .25s'; t.style.opacity = 0; t.style.transform = 'translateY(8px)'; setTimeout(() => t.remove(), 260); };
    t.querySelector('button').addEventListener('click', close);
    setTimeout(close, t.classList.contains('error') ? 14000 : 6500);
  });

  /* ---------- Show / hide password ---------- */
  $$('.pw button').forEach(b => b.addEventListener('click', () => {
    const i = b.parentElement.querySelector('input');
    const show = i.type === 'password';
    i.type = show ? 'text' : 'password';
    b.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
    b.classList.toggle('on', show);
  }));

  /* ---------- Fields shown only for some choices (e.g. zone for a Zone Admin) ---------- */
  function syncConditional(form) {
    $$('[data-show-when]', form).forEach(el => {
      const [name, value] = el.dataset.showWhen.split('=');
      const ctl = $$(`[name="${name}"]`, form);
      const cur = ctl.length && ctl[0].type === 'radio' ? (ctl.find(c => c.checked) || {}).value : (ctl[0] || {}).value;
      const on = value.split('|').includes(cur);
      el.hidden = !on;
      $$('input, select, textarea', el).forEach(i => { i.disabled = !on; });
    });
  }
  $$('form').forEach(f => {
    if ($('[data-show-when]', f)) {
      syncConditional(f);
      f.addEventListener('change', () => syncConditional(f));
    }
  });

  /* ---------- Checking input before it reaches the database (3.1.e) ---------- */
  function fieldOf(input) { return input.closest('.field') || input.closest('.qv-row') || input.parentElement; }
  function setError(input, msg) {
    const f = fieldOf(input);
    let e = f.querySelector('.err');
    if (!e) { e = document.createElement('div'); e.className = 'err'; f.appendChild(e); }
    e.textContent = msg; f.classList.add('bad');
    input.setAttribute('aria-invalid', 'true');
  }
  function clearError(input) {
    const f = fieldOf(input); f.classList.remove('bad'); input.removeAttribute('aria-invalid');
  }
  const todayStr = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
  function check(input) {
    if (input.disabled || input.type === 'hidden') return true;
    if (input.type === 'radio' || input.type === 'checkbox') {
      if (!input.required) return true;
      const group = input.form.querySelectorAll(`[name="${input.name}"]`);
      if (!Array.from(group).some(r => r.checked)) { setError(input, `Choose ${(input.dataset.label || 'an option').toLowerCase()}.`); return false; }
      clearError(input); return true;
    }
    const v = (input.value || '').trim();
    const label = input.dataset.label || (fieldOf(input).querySelector('label') || {}).textContent || 'This field';
    const name = label.replace('*', '').trim();
    if (input.required && !v) { setError(input, input.dataset.reqMsg || (input.tagName === 'SELECT' ? `${name}: please choose one from the list.` : `Please fill in ${name.toLowerCase()}.`)); return false; }
    if (v && input.dataset.digits) {
      const n = Number(input.dataset.digits);
      const digits = v.replace(/\s+/g, '');
      if (!new RegExp(`^\\d{${n}}$`).test(digits)) { setError(input, `${name} must be exactly ${n} digits (you typed ${digits.replace(/\D/g, '').length}).`); return false; }
    }
    if (v && input.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) { setError(input, 'Enter an email like name@mail.com.'); return false; }
    if (v && input.type === 'number') {
      const n = Number(v);
      if (isNaN(n)) { setError(input, `${name} must be a number.`); return false; }
      if (input.min !== '' && n < Number(input.min)) { setError(input, input.dataset.minMsg || `${name} must be at least ${input.min}.`); return false; }
      if (input.max !== '' && n > Number(input.max)) { setError(input, input.dataset.maxMsg || `${name} must be at most ${input.max}.`); return false; }
      if (input.dataset.int !== undefined && !Number.isInteger(n)) { setError(input, `${name} must be a whole number.`); return false; }
    }
    if (v && input.type === 'date') {
      if (input.dataset.past !== undefined && v > todayStr()) { setError(input, `${name} cannot be in the future.`); return false; }
      if (input.dataset.future !== undefined && v < todayStr()) { setError(input, `${name} must be today or later.`); return false; }
    }
    if (v && input.type === 'month' && input.dataset.future !== undefined && v < todayStr().slice(0, 7)) { setError(input, 'This card has expired. Use a card that is still valid.'); return false; }
    if (input.dataset.match) {
      const other = input.form.querySelector(`[name="${input.dataset.match}"]`);
      if (other && other.value !== input.value) { setError(input, 'The two passwords do not match.'); return false; }
    }
    clearError(input);
    return true;
  }
  Array.from(new Set($$('form[data-validate], form[method="post"], form[method="POST"]'))).filter(f => !f.hasAttribute('data-no-check')).forEach(form => {
    form.setAttribute('novalidate', '');
    form.addEventListener('submit', e => {
      if (e.submitter && e.submitter.hasAttribute('formnovalidate')) return;
      const bad = $$('input, select, textarea', form).filter(i => !check(i));
      if (bad.length) { e.preventDefault(); e.stopImmediatePropagation(); bad[0].focus(); }
    }, true);
    $$('input, select, textarea', form).forEach(i => {
      i.addEventListener('blur', () => { if (i.value && i.type !== 'radio') check(i); });
      if (i.type === 'radio') i.addEventListener('change', () => { const r = i.form.querySelector(`[name="${i.name}"][required]`); if (r) check(r); });
      i.addEventListener('input', () => { if (fieldOf(i).classList.contains('bad')) check(i); });
    });
  });
  // Keep only digits in digit fields (phone, card), grouping card numbers by 4 for readability.
  $$('input[data-digits]').forEach(i => i.addEventListener('input', () => {
    const pos = i.selectionStart;
    const raw = i.value.replace(/\D/g, '').slice(0, Number(i.dataset.digits));
    i.value = i.dataset.digits === '16' ? raw.replace(/(\d{4})(?=\d)/g, '$1 ') : raw;
    try { i.setSelectionRange(pos + (i.value.length > raw.length ? 1 : 0), pos + (i.value.length > raw.length ? 1 : 0)); } catch (_) { /* ignore */ }
  }));

  /* ---------- Confirmation before actions that cannot be undone (3.1.f) ---------- */
  const confirmDlg = $('#confirm-dialog');
  let pending = null;
  $$('form[data-confirm]').forEach(form => form.addEventListener('submit', e => {
    if (form.dataset.confirmed === '1' || !confirmDlg) return;
    e.preventDefault();
    pending = form;
    $('#confirm-title').textContent = form.dataset.confirm;
    $('#confirm-text').textContent = form.dataset.confirmText || '';
    const ok = $('#confirm-ok');
    ok.textContent = form.dataset.confirmOk || 'Confirm';
    const danger = form.dataset.danger !== undefined;
    ok.className = 'btn ' + (danger ? 'btn-danger-solid' : 'btn-go');
    $('#confirm-icon').className = 'modal-ic' + (danger ? ' danger' : '');
    confirmDlg.showModal();
  }));
  if (confirmDlg) {
    $('#confirm-ok').addEventListener('click', () => { if (pending) { pending.dataset.confirmed = '1'; confirmDlg.close(); pending.requestSubmit ? pending.requestSubmit() : pending.submit(); } });
    $$('[data-close]', confirmDlg).forEach(b => b.addEventListener('click', () => confirmDlg.close()));
  }

  /* ---------- Dialogs holding small forms (reason, edit, discount...) ---------- */
  $$('[data-open]').forEach(btn => btn.addEventListener('click', () => {
    const dlg = document.getElementById(btn.dataset.open);
    if (!dlg) return;
    const form = dlg.querySelector('form');
    if (btn.dataset.action && form) form.action = btn.dataset.action;
    if (btn.dataset.fill && form) {
      const data = JSON.parse(btn.dataset.fill);
      form.reset();
      Object.entries(data).forEach(([k, v]) => {
        const els = $$(`[name="${k}"]`, form);
        els.forEach(el => {
          if (el.type === 'radio' || el.type === 'checkbox') el.checked = String(el.value) === String(v);
          else el.value = v == null ? '' : v;
        });
        const txt = $(`[data-text="${k}"]`, dlg);
        if (txt) txt.textContent = v;
      });
      $$('.field.bad', form).forEach(f => f.classList.remove('bad'));
      syncConditional(form);
    }
    dlg.showModal();
    const first = dlg.querySelector('input:not([type=hidden]):not([disabled]), textarea, select');
    if (first) setTimeout(() => first.focus(), 30);
  }));
  $$('dialog.modal').forEach(d => {
    $$('[data-close]', d).forEach(b => b.addEventListener('click', () => d.close()));
    d.addEventListener('click', e => { if (e.target === d) d.close(); });
  });

  /* ---------- Quantity steppers ---------- */
  $$('.qty').forEach(q => {
    const i = q.querySelector('input');
    q.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
      const n = Math.max(Number(i.min || 1), Math.min(Number(i.max || 10), (Number(i.value) || 1) + Number(b.dataset.step)));
      i.value = n;
    }));
  });

  /* ---------- Live filter for long tables ---------- */
  $$('input[data-filter]').forEach(inp => {
    const rows = $$(`${inp.dataset.filter} tbody tr, ${inp.dataset.filter} [data-card]`);
    inp.addEventListener('input', () => {
      const q = inp.value.trim().toLowerCase();
      let shown = 0;
      rows.forEach(r => { const on = !q || r.textContent.toLowerCase().includes(q); r.hidden = !on; if (on) shown++; });
      const none = document.querySelector(inp.dataset.empty || '#none');
      if (none) none.hidden = shown > 0;
    });
  });

  /* ---------- Checkout: payment method and voucher preview ---------- */
  const co = $('#checkout-form');
  if (co) {
    const money = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' EGP';
    const sync = () => {
      const m = (co.querySelector('input[name=payment_method]:checked') || {}).value;
      $('#card-pick').hidden = m !== 'Card';
      $('#card-pick select').disabled = m !== 'Card';
      const total = Number($('#r-total').dataset.value);
      const wallet = Number(co.dataset.wallet);
      $('#wallet-warn').hidden = !(m === 'Wallet' && wallet < total);
    };
    co.addEventListener('change', sync); sync();
    const vSel = $('#voucher');
    if (vSel) vSel.addEventListener('change', async () => {
      const id = vSel.value;
      $('#r-voucher-row').hidden = !id;
      try {
        const r = await fetch(`/customer/checkout/voucher?voucher_id=${encodeURIComponent(id)}`, { headers: { accept: 'application/json' } });
        const d = await r.json();
        if (!d.ok) throw new Error();
        $('#r-discount').textContent = '− ' + money(d.discount);
        $('#r-voucher-name').textContent = d.voucher || '';
        $('#r-total').textContent = money(d.total);
        $('#r-total').dataset.value = d.total;
        $('#r-total-btn').textContent = money(d.total);
        const why = $('#r-voucher-why');
        if (why) why.textContent = d.voucher ? ` − ${d.voucher} ${money(d.discount)}` : '';
        history.replaceState(null, '', id ? `?voucher_id=${id}` : location.pathname);
        sync();
      } catch (_) { /* the server recalculates at confirmation anyway */ }
    });
  }

  /* ---------- Charts (Chart.js, loaded only where needed) ---------- */
  if (window.Chart) {
    Chart.defaults.font.family = getComputedStyle(document.body).fontFamily;
    Chart.defaults.color = '#5A6B80';
    Chart.defaults.borderColor = '#E6ECE8';
    Chart.defaults.plugins.legend.labels.usePointStyle = true;
    $$('canvas[data-chart]').forEach(c => {
      const cfg = JSON.parse(c.dataset.chart);
      cfg.options = Object.assign({ responsive: true, maintainAspectRatio: false, plugins: { legend: { display: (cfg.data.datasets || []).length > 1 } } }, cfg.options || {});
      new Chart(c, cfg);
    });
  }
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Live trip: place the shop, the door and the rider on the route, and move the rider as time passes */
try { (function () {
  const trips = document.querySelectorAll('[data-trip]');
  if (!trips.length) return;
  const loaded = Date.now();
  function place(el, path, f) {
    const p = path.getPointAtLength(path.getTotalLength() * f);
    el.style.left = (p.x / 600 * 100) + '%'; el.style.top = (p.y / 120 * 100) + '%';
  }
  function update() {
    trips.forEach(function (t) {
      const path = t.querySelector('.trip-base'), done = t.querySelector('.trip-done');
      const now = Number(t.dataset.now) + (Date.now() - loaded);
      const from = Number(t.dataset.from), to = Number(t.dataset.to);
      const k = from && to && to > from ? Math.min(Math.max((now - from) / (to - from), 0), 1) : 0;
      let f = 0;
      if (t.dataset.phase === 'prep') f = 0.18 * k;
      else if (t.dataset.phase === 'ride') f = Math.min(0.18 + 0.8 * k, 0.96);
      else if (t.dataset.phase === 'done') f = 1;
      place(t.querySelector('.trip-end.shop'), path, 0);
      place(t.querySelector('.trip-end.home'), path, 1);
      place(t.querySelector('.trip-rider'), path, f);
      done.style.strokeDashoffset = String(100 - f * 100);
    });
  }
  update();
  setInterval(update, 15000);
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Order placed: close the celebration and drop ?placed=1 from the address so a refresh does not show it again */
try { (function () {
  const box = document.querySelector('[data-placed]');
  if (!box) return;
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
  const btn = box.querySelector('[data-placed-close]');
  function close() { box.classList.add('out'); setTimeout(function () { box.remove(); }, 320); }
  btn.addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  setTimeout(function () { btn.focus(); }, 50);
  setTimeout(function () { if (window.LocoSfx) LocoSfx.play('yay'); }, 900);
  confetti(document.querySelector('[data-confetti]'));
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Order cancelled: the sad moment */
try { (function () {
  const box = document.querySelector('[data-sad]');
  if (!box) return;
  try { history.replaceState(null, '', location.pathname); } catch (e) {}
  const btn = box.querySelector('[data-sad-close]');
  function close() { box.classList.add('out'); setTimeout(function () { box.remove(); }, 320); }
  btn.addEventListener('click', close);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  setTimeout(function () { btn.focus(); }, 50);
  setTimeout(function () { if (window.LocoSfx) LocoSfx.play('sad'); }, 500);
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Confetti in the LocoDel colours, from both bottom corners */
function confetti(cv) {
  if (!cv || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  const cx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2);
  const W = cv.width = innerWidth * dpr, H = cv.height = innerHeight * dpr;
  const cols = ['#E2521A', '#FDD87A', '#12163F', '#9CC3D3', '#FFF0E4', '#F07A35'];
  const bits = [];
  function burst(x, dir, n, delay) {
    setTimeout(function () {
      for (let i = 0; i < n; i++) {
        const a = (dir > 0 ? -60 : -120) + (Math.random() - .5) * 50, v = (14 + Math.random() * 16) * dpr;
        bits.push({ x: x, y: H, vx: Math.cos(a * Math.PI / 180) * v, vy: Math.sin(a * Math.PI / 180) * v, w: (6 + Math.random() * 8) * dpr, h: (8 + Math.random() * 10) * dpr,
                    r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[i % cols.length], round: Math.random() < .3, life: 0 });
      }
    }, delay);
  }
  burst(0, 1, 90, 1200); burst(W, -1, 90, 1200); burst(W / 2, Math.random() < .5 ? 1 : -1, 40, 1900);
  const t0 = performance.now();
  (function tick(t) {
    cx.clearRect(0, 0, W, H);
    bits.forEach(function (b) {
      b.vy += .45 * dpr; b.vx *= .985; b.vy *= .985; b.x += b.vx; b.y += b.vy; b.r += b.vr; b.life++;
      cx.save(); cx.translate(b.x, b.y); cx.rotate(b.r); cx.scale(1, Math.cos(b.life / 6)); cx.fillStyle = b.c;
      if (b.round) { cx.beginPath(); cx.arc(0, 0, b.w / 2, 0, 6.3); cx.fill(); } else cx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      cx.restore();
    });
    if (t - t0 < 6500) requestAnimationFrame(tick); else cv.remove();
  })(t0);
}

/* Little sounds made right in the browser (no sound files): a happy chime when an order is placed,
   a sad "wah wah wah waaah" when it is cancelled. If the browser has not allowed sound yet,
   it plays on your first click or key press on the page. */
try { window.LocoSfx = (function () {
  let ctx = null, bus = null, wet = null;
  // One sound system for the whole site: a soft compressor so nothing is harsh, and a small room
  // echo (made in code, no files) that makes bells and chimes ring.
  function getCtx() {
    if (ctx) return ctx;
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return null;
    ctx = new C();
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -18; comp.ratio.value = 4; comp.connect(ctx.destination);
    bus = ctx.createGain(); bus.gain.value = .55; /* calmer */ bus.connect(comp);
    const rev = ctx.createConvolver(), len = ctx.sampleRate * 1.6, buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
    rev.buffer = buf; wet = ctx.createGain(); wet.gain.value = .22; wet.connect(rev); rev.connect(comp);
    return ctx;
  }
  function out(node, dry) { node.connect(bus); if (dry !== true) node.connect(wet); }
  function tone(c, o) {
    const osc = c.createOscillator(), g = c.createGain(), t = c.currentTime + (o.at || 0);
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(o.f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t + (o.glide || o.d));
    if (o.det) osc.detune.value = o.det;
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vib; lg.gain.value = o.f * .025; l.connect(lg); lg.connect(osc.frequency); l.start(t); l.stop(t + o.d); }
    let node = g;
    if (o.lp) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(o.lp, t); if (o.lpTo) f.frequency.exponentialRampToValueAtTime(o.lpTo, t + o.d); g.connect(f); node = f; }
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(o.v || .2, t + (o.a || .008));
    if (o.hold) g.gain.setValueAtTime(o.v || .2, t + o.hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + o.d);
    osc.connect(g); out(node, o.dry); osc.start(t); osc.stop(t + o.d + .05);
  }
  // Instruments
  function bell(c, f, at, v, d) { [[1, 1], [2, .45], [2.76, .3], [5.4, .12], [8.93, .05]].forEach(function (p) { tone(c, { f: f * p[0], at: at, d: (d || 1.6) / (p[0] > 3 ? 2.2 : 1), v: (v || .12) * p[1] }); }); }
  function marimba(c, f, at, v) { tone(c, { f: f, at: at, d: .5, v: v || .2, a: .004 }); tone(c, { f: f * 4, at: at, d: .09, v: (v || .2) * .35, a: .002 }); tone(c, { f: f * 10, at: at, d: .03, v: (v || .2) * .12, a: .001, dry: true }); }
  function pluck(c, f, at, v) { tone(c, { f: f, at: at, d: .7, v: v || .14, type: 'triangle', lp: 4200, lpTo: 600, a: .003 }); tone(c, { f: f * 2, at: at, d: .25, v: (v || .14) * .25 }); }
  function brass(c, f, at, d, v) { [-7, 0, 7].forEach(function (dt) { tone(c, { f: f, det: dt, at: at, d: d, v: (v || .07), type: 'sawtooth', lp: 700, lpTo: 2600, a: .04, hold: d * .6 }); }); }
  function noise(c, at, d, v, f1, f2) {
    const len = Math.floor(c.sampleRate * d), b = c.createBuffer(1, len, c.sampleRate), x = b.getChannelData(0);
    for (let i = 0; i < len; i++) x[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(), bp = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime + at;
    s.buffer = b; bp.type = 'bandpass'; bp.Q.value = 1.4; bp.frequency.setValueAtTime(f1, t); bp.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d * .4); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    s.connect(bp); bp.connect(g); out(g); s.start(t); s.stop(t + d);
  }
  const N = { C4: 261.63, D4: 293.66, E4: 329.63, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880, B5: 987.77, C6: 1046.5, D6: 1174.66, E6: 1318.5, G6: 1567.98, A6: 1760, C7: 2093 };
  const SONGS = {
    // Order placed: a marimba run up, a whoosh and a sparkling bell chord
    yay: function (c) {
      ['C5', 'E5', 'G5', 'C6', 'E6'].forEach(function (n, i) { marimba(c, N[n], i * .075, .22); });
      noise(c, .05, .5, .05, 600, 5000);
      [N.C6, N.E6, N.G6].forEach(function (f) { bell(c, f, .42, .06, 1.8); });
      for (let i = 0; i < 6; i++) tone(c, { f: 2600 + Math.random() * 2200, at: .55 + i * .06, d: .2, v: .03 });
    },
    // Sign in: a warm chord swells up with a bell on top
    welcome: function (c) {
      [N.C4, N.E4, N.G4, N.B4].forEach(function (f) { tone(c, { f: f, at: 0, d: 1.6, v: .045, type: 'sawtooth', lp: 500, lpTo: 1800, a: .5, det: (Math.random() - .5) * 10 }); });
      bell(c, N.G5, .35, .1, 1.6); bell(c, N.C6, .6, .1, 2);
    },
    // Most actions: a clear two-note glass "ding-dong"
    chime: function (c) { bell(c, N.E6, 0, .11, 1.2); bell(c, N.A6, .12, .09, 1.4); },
    // Saved something: two soft wooden notes
    save: function (c) { marimba(c, N.G5, 0, .2); marimba(c, N.D6, .09, .18); },
    // Removed something: two notes going down and a soft swish
    remove: function (c) { marimba(c, N.E5, 0, .18); marimba(c, N.C5, .1, .16); noise(c, .02, .3, .03, 3000, 500); },
    // Add to cart: a bubbly pop and a bright tick
    pop: function (c) { tone(c, { f: 320, to: 1250, glide: .07, d: .16, v: .36, a: .003 }); marimba(c, N.G6, .07, .16); },
    // Cart created: a whoosh in and a "ready" bell
    cart: function (c) { noise(c, 0, .35, .06, 400, 4000); marimba(c, N.C6, .25, .16); bell(c, N.G6, .33, .08, 1.3); },
    // Favorite, review, rating: a little harp going up
    sparkle: function (c) { ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6', 'E6'].forEach(function (n, i) { pluck(c, N[n], i * .045, .1); }); bell(c, N.G6, .4, .05, 1.2); },
    // Voucher issued: "ka-ching"
    coin: function (c) { tone(c, { f: N.B5, at: 0, d: .09, v: .15, type: 'square', lp: 3500, dry: true }); tone(c, { f: N.E6, at: .08, d: .5, v: .15, type: 'square', lp: 3500 }); bell(c, N.E6 * 2, .1, .04, .8); noise(c, .06, .18, .04, 6000, 9000); },
    // Rider picks up: engine starts, revs, two horn beeps
    vroom: function (c) {
      tone(c, { f: 55, to: 150, d: .55, v: .15, type: 'sawtooth', lp: 900, a: .05, dry: true });
      tone(c, { f: 82, to: 240, at: .42, d: .55, v: .15, type: 'sawtooth', lp: 1300, a: .03, dry: true });
      noise(c, .4, .7, .04, 300, 1200);
      [[.95, .13], [1.13, .2]].forEach(function (b) { tone(c, { f: 440, at: b[0], d: b[1], v: .08, type: 'square', lp: 2000, hold: b[1] * .7 }); tone(c, { f: 554.37, at: b[0], d: b[1], v: .06, type: 'square', lp: 2000, hold: b[1] * .7 }); });
    },
    // Delivered, registered, created: ta-ta-ta-taaa with a drum and a shimmer
    fanfare: function (c) {
      [[N.G4, 0, .14], [N.G4, .16, .14], [N.G4, .32, .14], [N.C5, .48, 1.1]].forEach(function (n) { brass(c, n[0], n[1], n[2] + .08, .06); brass(c, n[0] * 1.5, n[1], n[2] + .08, .03); });
      [0, .48].forEach(function (at) { tone(c, { f: 110, to: 55, at: at, d: .5, v: .3, a: .004 }); });
      [N.C6, N.E6, N.G6, N.C7].forEach(function (f, i) { bell(c, f, .6 + i * .05, .045, 1.6); });
    },
    // New order for a shop: the counter bell, twice
    order: function (c) { bell(c, N.C7 * .75, 0, .14, 1.4); bell(c, N.C7 * .75, .25, .12, 1.6); },
    // Rider goes online / offline
    online: function (c) { tone(c, { f: 300, to: 1200, glide: .35, d: .45, v: .09, type: 'triangle' }); bell(c, N.C6, .3, .09, 1.2); },
    offline: function (c) { tone(c, { f: 900, to: 220, glide: .4, d: .5, v: .09, type: 'triangle' }); marimba(c, N.C5, .35, .12); },
    // Blacklist, suspend: a deep gong
    thud: function (c) { bell(c, 98, 0, .22, 2.6); tone(c, { f: 140, to: 50, d: .5, v: .3, a: .003 }); noise(c, 0, .25, .05, 200, 80); },
    // Something went wrong: a gentle wooden "uh-oh"
    bonk: function (c) { marimba(c, N.A4, 0, .2); marimba(c, N.E4, .14, .2); },
    // Happy birthday to you (the 1893 melody), on a music box
    birthday: function (c) {
      const t = [[N.G4, 0, .3], [N.G4, .3, .15], [N.A4, .45, .45], [N.G4, .9, .45], [N.C5, 1.35, .45], [N.B4, 1.8, .9],
                 [N.G4, 2.7, .3], [N.G4, 3.0, .15], [N.A4, 3.15, .45], [N.G4, 3.6, .45], [N.D5, 4.05, .45], [N.C5, 4.5, .9]];
      t.forEach(function (n) { bell(c, n[0] * 2, n[1], .09, n[2] + .9); marimba(c, n[0], n[1], .12); });
      [N.C6, N.E6, N.G6].forEach(function (f, i) { bell(c, f, 5.3 + i * .06, .05, 1.6); });
    },
    // The wheel clicking past a slice
    tick: function (c) { tone(c, { f: 2200, d: .03, v: .08, type: 'square', lp: 4000, a: .001, dry: true }); },
    // Order cancelled: the sad trombone, wah wah wah waaah
    sad: function (c) {
      [[293.66, 0, .42], [277.18, .5, .42], [261.63, 1.0, .42], [246.94, 1.5, 1.5]].forEach(function (n, i) {
        tone(c, { f: n[0], to: n[0] * (i === 3 ? .94 : .97), at: n[1], d: n[2], v: .2, type: 'sawtooth', lp: 900, a: .06, vib: i === 3 ? 6 : 0 });
      });
    }
  };
  function play(name, maxWait) {
    try { if (localStorage.getItem('locodel-sound') === 'off') return; } catch (e) {}
    const c = getCtx(); if (!c || !SONGS[name]) return;
    const asked = Date.now();
    function go() { if (!maxWait || Date.now() - asked < maxWait) SONGS[name](c); }
    if (c.state === 'running') return go();
    c.resume().then(function () { if (c.state === 'running') go(); else later(); }).catch(later);
    function later() {
      function once() { document.removeEventListener('pointerdown', once, true); document.removeEventListener('keydown', once, true); c.resume().then(go); }
      document.addEventListener('pointerdown', once, true); document.addEventListener('keydown', once, true);
    }
  }
  return { play: play, list: Object.keys(SONGS), running: function () { return !!ctx && ctx.state === 'running'; } };
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Big moments on every page: burst of confetti from a point, a rider zooming past, a stamp */
try { window.LocoFx = (function () {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const cols = ['#E2521A', '#FDD87A', '#12163F', '#9CC3D3', '#F07A35', '#FFF0E4'];
  function burst(x, y, n, power) {
    if (reduce) return;
    const cv = document.createElement('canvas'); cv.className = 'fx-canvas'; document.body.appendChild(cv);
    const cx = cv.getContext('2d'), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cv.width = innerWidth * dpr; cv.height = innerHeight * dpr; cx.scale(dpr, dpr);
    const bits = [];
    for (let i = 0; i < (n || 60); i++) {
      const a = Math.random() * 6.283, v = (power || 9) * (.4 + Math.random());
      bits.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 4, w: 5 + Math.random() * 7, h: 6 + Math.random() * 9, r: Math.random() * 6, vr: (Math.random() - .5) * .4, c: cols[i % cols.length], round: Math.random() < .35, life: 1 });
    }
    (function tick() {
      cx.clearRect(0, 0, innerWidth, innerHeight);
      let alive = 0;
      bits.forEach(function (b) {
        b.vy += .32; b.vx *= .985; b.x += b.vx; b.y += b.vy; b.r += b.vr; b.life -= .009;
        if (b.life <= 0 || b.y > innerHeight + 30) return; alive++;
        cx.save(); cx.globalAlpha = Math.min(1, b.life * 2); cx.translate(b.x, b.y); cx.rotate(b.r); cx.fillStyle = b.c;
        if (b.round) { cx.beginPath(); cx.arc(0, 0, b.w / 2, 0, 6.3); cx.fill(); } else cx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        cx.restore();
      });
      if (alive) requestAnimationFrame(tick); else cv.remove();
    })();
  }
  function rain() { burst(innerWidth * .2, innerHeight * .75, 90, 14); setTimeout(function () { burst(innerWidth * .8, innerHeight * .75, 90, 14); }, 180); setTimeout(function () { burst(innerWidth * .5, innerHeight * .45, 70, 11); }, 420); }
  function rideBy() {
    if (reduce) return;
    const d = document.createElement('div'); d.className = 'fx-ride'; d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<img src="/public/img/scene/motorcycle.png" alt=""><i></i><i></i><i></i>';
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600);
  }
  function stamp(text, tone) {
    const d = document.createElement('div'); d.className = 'fx-stamp ' + (tone || ''); d.setAttribute('aria-hidden', 'true');
    d.innerHTML = '<span></span>'; d.firstChild.textContent = text;
    document.body.appendChild(d); setTimeout(function () { d.classList.add('out'); }, 1700); setTimeout(function () { d.remove(); }, 2200);
  }
  return { burst: burst, rain: rain, rideBy: rideBy, stamp: stamp };
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Every action gets its moment: the result message on the page decides the sound and the show */
try { (function () {
  const t = document.querySelector('.toasts .toast');
  if (!t || document.querySelector('[data-placed], [data-sad]')) return;
  const act = t.dataset.act || '';
  const ok = t.classList.contains('success'), bad = t.classList.contains('error');
  const at = function () { const r = t.getBoundingClientRect(); return [r.left + 30, r.top + r.height / 2]; };
  const play = function (n, d) { setTimeout(function () { if (window.LocoSfx) LocoSfx.play(n, 6000); }, d || 250); };
  if (bad) { play('bonk'); t.classList.add('fx-shake'); return; }
  if (!ok) return;
  const BIG = { delivered: 1, register: 1, registerBusiness: 1, createZone: 1, createAdmin: 1, approve: 1 };
  const SAVE = { upsertProduct: 1, updateBusiness: 1, updateAddress: 1, addAddress: 1, addCard: 1, activeAddress: 1, promotion: 1, toggleProduct: 1, updateFee: 1, assignZone: 1 };
  if (act === 'pickedUp') { play('vroom', 150); LocoFx.rideBy(); LocoFx.stamp('On the way!'); return; }
  if (act === 'delivered') { play('fanfare'); LocoFx.rain(); LocoFx.stamp('Delivered!'); return; }
  if (act === 'cancelOrder') { play('sad'); return; }
  if (act === 'blacklist' || act === 'suspend' || act === 'reject') { play('thud'); t.classList.add('fx-shake'); return; }
  if (act === 'addToCart') { play('pop'); const c = document.querySelector('[data-cart-target]'); if (c) c.classList.add('fx-jump'); return; }
  if (act === 'createCart') { play('cart'); return; }
  if (act === 'removeFromCart' || act === 'deleteAddress') { play('remove'); return; }
  if (act === 'availability') { play(/online/i.test(t.textContent) ? 'online' : 'offline'); return; }
  if (act === 'issueVoucher') { play('coin'); return; }
  if (act === 'favorite' || act === 'rateRider' || act === 'feedback') { play('sparkle'); return; }
  if (act === 'welcome' || act === 'reorder' || act === 'reinstate') { play(act === 'welcome' ? 'welcome' : 'chime'); return; }
  if (BIG[act]) { play('fanfare'); LocoFx.rain(); return; }
  if (SAVE[act]) { play('save'); return; }
  play('chime');
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Add to cart: fly the product photo into the cart, then send the form */
try { (function () {
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.addEventListener('submit', function (e) {
    const f = e.target;
    if (reduce || e.defaultPrevented || !f.matches || !f.matches('form[action="/customer/cart/add"]') || f.dataset.flown) return;
    if (location.pathname.indexOf('/customer/cart') === 0) return;
    const card = f.closest('.prod, .panel, tr');
    const img = card && card.querySelector('img');
    const target = Array.prototype.find.call(document.querySelectorAll('[data-cart-target]'), function (t) { return t.offsetParent !== null; });
    if (!img || !target || !img.complete || !img.naturalWidth) return;
    e.preventDefault();
    const a = img.getBoundingClientRect(), b = target.getBoundingClientRect();
    const fly = img.cloneNode(); fly.className = 'fly'; fly.removeAttribute('loading');
    const size = Math.min(a.width, a.height, 120);
    Object.assign(fly.style, { left: (a.left + a.width / 2 - size / 2) + 'px', top: (a.top + a.height / 2 - size / 2) + 'px', width: size + 'px', height: size + 'px' });
    document.body.appendChild(fly);
    const dx = b.left + b.width / 2 - (a.left + a.width / 2), dy = b.top + b.height / 2 - (a.top + a.height / 2);
    const anim = fly.animate([
      { transform: 'translate(0,0) scale(1)', opacity: 1 },
      { transform: 'translate(' + dx * 0.5 + 'px,' + (dy * 0.5 - 80) + 'px) scale(.6)', opacity: 1, offset: 0.55 },
      { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(.15)', opacity: .4 }
    ], { duration: 650, easing: 'cubic-bezier(.5,0,.6,1)' });
    const submitter = e.submitter;
    anim.onfinish = function () {
      fly.remove(); target.classList.add('bump');
      f.dataset.flown = '1';
      setTimeout(function () { if (f.requestSubmit) f.requestSubmit(submitter || undefined); else f.submit(); }, 120);
    };
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Today's offers: a story per shop. Tap the right side for the next offer, the left for the previous one;
   each offer stays 5 seconds; hold to pause; Escape closes. */
try { (function () {
  const box = document.querySelector('[data-stories]');
  if (!box) return;
  const data = JSON.parse(box.querySelector('[data-stories-json]').textContent);
  const card = box.querySelector('.sv-card'), bars = box.querySelector('.sv-bars');
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const DUR = 5000;
  let s = 0, i = 0, timer = null, started = 0, left = DUR, opener = null;
  const seenKey = 'localdel-seen-offers';
  let seen = []; try { seen = JSON.parse(localStorage.getItem(seenKey) || '[]'); } catch (e) {}
  function markSeen(id) { if (seen.indexOf(id) < 0) seen.push(id); try { localStorage.setItem(seenKey, JSON.stringify(seen)); } catch (e) {} paintSeen(); }
  function paintSeen() { document.querySelectorAll('[data-story]').forEach(function (b) { b.classList.toggle('seen', seen.indexOf(data[b.dataset.story].business_id) >= 0); }); }
  paintSeen();
  const money = function (n) { return n.toFixed(2) + ' EGP'; };
  function show() {
    const st = data[s], it = st.items[i];
    bars.innerHTML = st.items.map(function (_, k) { return '<i class="' + (k < i ? 'done' : k === i ? 'now' : '') + '"><b></b></i>'; }).join('');
    const lg = box.querySelector('.sv-logo');
    lg.innerHTML = st.logo ? '<img alt="" src="' + st.logo + '">' : st.name.split(' ').map(function (w) { return w[0]; }).join('').slice(0, 2);
    box.querySelector('.sv-shop').textContent = st.name;
    const ph = box.querySelector('.sv-photo'); ph.classList.toggle('contain', it.fit === 'contain');
    const img = ph.querySelector('img'); img.src = it.photo; img.alt = it.name;
    box.querySelector('.sv-save').textContent = 'Save ' + money(it.save);
    box.querySelector('.sv-name').textContent = it.name;
    box.querySelector('.sv-price b').textContent = money(it.final);
    box.querySelector('.sv-price s').textContent = money(it.price);
    const f = box.querySelector('.sv-add');
    f.querySelector('[name=product_id]').value = it.product_id; f.querySelector('[name=name]').value = it.name; f.querySelector('[name=business]').value = st.name;
    markSeen(st.business_id);
    clearTimeout(timer); left = DUR; started = Date.now();
    if (!reduce) timer = setTimeout(next, DUR);
  }
  function next() { if (i < data[s].items.length - 1) i++; else if (s < data.length - 1) { s++; i = 0; } else return close(); show(); }
  function prev() { if (i > 0) i--; else if (s > 0) { s--; i = data[s].items.length - 1; } show(); }
  function open(k, btn) { s = k; i = 0; opener = btn; box.hidden = false; document.body.style.overflow = 'hidden'; show(); box.querySelector('.sv-x').focus(); }
  function close() { clearTimeout(timer); box.hidden = true; document.body.style.overflow = ''; if (opener) opener.focus(); }
  document.querySelectorAll('[data-story]').forEach(function (b) { b.addEventListener('click', function () { open(Number(b.dataset.story), b); }); });
  box.querySelector('.sv-next').addEventListener('click', next);
  box.querySelector('.sv-prev').addEventListener('click', prev);
  box.querySelector('.sv-x').addEventListener('click', close);
  box.addEventListener('click', function (e) { if (e.target === box) close(); });
  document.addEventListener('keydown', function (e) {
    if (box.hidden) return;
    if (e.key === 'Escape') close(); else if (e.key === 'ArrowRight') next(); else if (e.key === 'ArrowLeft') prev();
  });
  function pause() { if (box.hidden || card.classList.contains('paused')) return; card.classList.add('paused'); clearTimeout(timer); left -= Date.now() - started; }
  function resume() { if (!card.classList.contains('paused')) return; card.classList.remove('paused'); started = Date.now(); if (!reduce) timer = setTimeout(next, Math.max(left, 300)); }
  card.addEventListener('pointerdown', function (e) { if (!e.target.closest('button, form')) pause(); });
  window.addEventListener('pointerup', resume);
  box.querySelector('.sv-add').addEventListener('focusin', pause);
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Quick search: Ctrl + K (or Cmd + K, or "/") opens it from any page */
try { (function () {
  const dlg = document.getElementById('palette');
  if (!dlg || !dlg.showModal) return;
  const q = document.getElementById('pal-q'), list = document.getElementById('pal-list');
  let items = null, shown = [], at = 0;
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  function load() {
    if (items) return Promise.resolve(items);
    return fetch('/palette.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : []; }).then(function (d) { items = d; return d; }).catch(function () { return []; });
  }
  function score(it, t) {
    if (!t) return 1;
    const l = it.label.toLowerCase(), hint = (it.hint || '').toLowerCase();
    if (l.indexOf(t) === 0) return 4;
    if (l.indexOf(' ' + t) >= 0) return 3;
    if (l.indexOf(t) >= 0) return 2;
    if (hint.indexOf(t) >= 0) return 1;
    return 0;
  }
  function render() {
    const t = q.value.trim().toLowerCase();
    shown = (items || []).map(function (it) { return { it: it, s: score(it, t) }; }).filter(function (x) { return x.s > 0; })
      .sort(function (a, b) { return t ? b.s - a.s : 0; }).slice(0, t ? 40 : 14).map(function (x) { return x.it; });
    if (at >= shown.length) at = 0;
    if (!shown.length) { list.innerHTML = '<li class="pal-empty">Nothing matches "' + esc(q.value) + '". Try a shop, a product or a page name.</li>'; return; }
    let html = '', last = null;
    shown.forEach(function (it, i) {
      if (it.group !== last) { html += '<li class="pal-group" role="presentation">' + esc(it.group) + '</li>'; last = it.group; }
      html += '<li class="pal-item' + (i === at ? ' on' : '') + '" role="option" id="pal-o' + i + '" aria-selected="' + (i === at) + '"><a href="' + esc(it.href) + '">' + it.icon + '<b>' + esc(it.label) + '</b><small>' + esc(it.hint || '') + '</small></a></li>';
    });
    list.innerHTML = html;
    q.setAttribute('aria-activedescendant', 'pal-o' + at);
    const on = list.querySelector('.pal-item.on'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function open() { if (dlg.open) return; q.value = ''; at = 0; dlg.showModal(); q.focus(); list.innerHTML = '<li class="pal-empty">Loading…</li>'; load().then(render); }
  document.querySelectorAll('[data-palette-open]').forEach(function (b) { b.addEventListener('click', open); });
  document.addEventListener('keydown', function (e) {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target || {}).tagName || '') || (e.target && e.target.isContentEditable);
    if ((e.key === 'k' || e.key === 'K') && (e.ctrlKey || e.metaKey)) { e.preventDefault(); dlg.open ? dlg.close() : open(); }
    else if (e.key === '/' && !typing && !dlg.open) { e.preventDefault(); open(); }
  });
  q.addEventListener('input', function () { at = 0; render(); });
  q.addEventListener('keydown', function (e) {
    if (e.key === 'ArrowDown') { e.preventDefault(); at = Math.min(at + 1, shown.length - 1); render(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); at = Math.max(at - 1, 0); render(); }
    else if (e.key === 'Enter' && shown[at]) { e.preventDefault(); location.href = shown[at].href; }
  });
  list.addEventListener('mousemove', function (e) {
    const li = e.target.closest('.pal-item'); if (!li) return;
    const i = Number(li.id.slice(5)); if (i !== at) { at = i; render(); }
  });
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Rider: slide to confirm. Dragging the handle to the end confirms; a tap only shows how to slide.
   Keyboard users press Enter on the handle and get the usual confirmation dialog instead. */
try { (function () {
  document.querySelectorAll('form[data-slide]').forEach(function (form) {
    const track = form.querySelector('.slide'), handle = form.querySelector('.slide-handle'), fill = form.querySelector('.slide-fill');
    let startX = 0, x = 0, max = 0, dragging = false, moved = false;
    function set(v) { x = Math.max(0, Math.min(v, max)); handle.style.transform = 'translateX(' + x + 'px)'; fill.style.width = (x + 56) + 'px'; }
    handle.addEventListener('pointerdown', function (e) {
      dragging = true; moved = false; startX = e.clientX - x; max = track.clientWidth - handle.offsetWidth - 12;
      handle.setPointerCapture(e.pointerId); handle.style.transition = fill.style.transition = 'none';
    });
    handle.addEventListener('pointermove', function (e) { if (!dragging) return; const v = e.clientX - startX; if (Math.abs(v) > 4) moved = true; set(v); });
    function end() {
      if (!dragging) return; dragging = false;
      if (x >= max * 0.88) {
        set(max); track.classList.add('done'); form.dataset.confirmed = '1'; form.dataset.slid = '1';
        setTimeout(function () { form.requestSubmit ? form.requestSubmit() : form.submit(); }, 160);
      } else {
        handle.style.transition = 'transform .3s ease'; fill.style.transition = 'width .3s ease'; set(0);
      }
    }
    handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
    handle.addEventListener('click', function (e) {
      if (form.dataset.slid === '1') return;
      if (e.detail === 0) return;               // keyboard: Enter / Space, the confirm dialog takes over
      e.preventDefault();
      if (!moved) { track.classList.remove('hint'); void track.offsetWidth; track.classList.add('hint'); }
    });
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Live areas: refresh a fragment every 30 seconds; new kitchen tickets "print" in */
try { (function () {
  document.querySelectorAll('[data-tickets]').forEach(function (box) {
    let known = new Set([].map.call(box.querySelectorAll('[data-ticket]'), function (t) { return t.dataset.ticket; }));
    setInterval(function () {
      if (document.hidden) return;
      fetch(box.dataset.tickets, { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.text() : null; }).then(function (html) {
        if (html == null) return;
        box.innerHTML = html;
        let fresh = 0;
        box.querySelectorAll('[data-ticket]').forEach(function (t) { if (!known.has(t.dataset.ticket)) { t.classList.add('printing'); fresh++; } });
        if (fresh && window.LocoSfx) LocoSfx.play('order', 4000);
        known = new Set([].map.call(box.querySelectorAll('[data-ticket]'), function (t) { return t.dataset.ticket; }));
      }).catch(function () {});
    }, Number(box.dataset.every) || 30000);
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Navigation: the clicked link or card grows a little, then the page fades into the next one.
   Only for normal clicks on links to this site; everything else (forms, new tabs, # links) works as before. */
try { (function () {
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var a = e.target.closest && e.target.closest('a[href]');
    if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
    var raw = a.getAttribute('href');
    if (!raw || raw.charAt(0) === '#' || /^(mailto|tel|javascript):/i.test(raw)) return;
    var url;
    try { url = new URL(a.href, location.href); } catch (err) { return; }
    if (url.origin !== location.origin) return;
    if (url.pathname === location.pathname && url.search === location.search && url.hash) return;
    e.preventDefault();
    a.classList.add('nav-pop');
    var col = a.closest('.s4-col');
    if (col) { var img = col.querySelector('.s4-img'); if (img) img.classList.add('nav-pop-img'); }
    window.__navTimers = window.__navTimers || [];
    window.__navTimers.push(setTimeout(function () { document.documentElement.classList.add('page-leaving'); }, 90));
    window.__navTimers.push(setTimeout(function () { location.href = a.href; }, 240));
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Log in / Register side: three scenes that change every 6 seconds, falling flakes, and a little
   parallax when the mouse moves. Pauses when the tab is hidden; stays on scene 1 with reduced motion. */
try { (function () {
  const box = document.querySelector('[data-cine]');
  if (!box) return;
  const slides = [].slice.call(box.querySelectorAll('.cine-slide'));
  const dots = [].slice.call(box.querySelectorAll('[data-go]'));
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let at = 0, timer = null;
  function go(n) {
    if (n === at) return;
    const old = slides[at];
    old.classList.remove('on'); old.classList.add('out'); old.setAttribute('aria-hidden', 'true');
    setTimeout(function () { old.classList.remove('out'); }, 600);
    at = (n + slides.length) % slides.length;
    slides[at].classList.add('on'); slides[at].removeAttribute('aria-hidden');
    dots.forEach(function (d, i) { d.setAttribute('aria-selected', String(i === at)); });
    restart(); landSoon();
  }
  // When the hero lands: the stage shakes a little and sparks burst out of it
  let landT = null;
  function landSoon() { clearTimeout(landT); if (!reduce) landT = setTimeout(land, 1050); }
  function land() {
    box.classList.remove('boom'); void box.offsetWidth; box.classList.add('boom');
    if (window.__cineBurst) window.__cineBurst(slides[at].querySelector('.cine-obj'));
  }
  function restart() { clearTimeout(timer); if (!reduce && slides.length > 1) timer = setTimeout(function () { if (!document.hidden) go(at + 1); else restart(); }, 6000); }
  dots.forEach(function (d) { d.addEventListener('click', function () { go(Number(d.dataset.go)); }); });
  restart(); landSoon();
  if (reduce) return;

  // Parallax: the dish and the bits lean towards the mouse
  box.addEventListener('pointermove', function (e) {
    const r = box.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    box.querySelectorAll('.cine-slide.on [data-depth]').forEach(function (el) {
      const k = Number(el.dataset.depth) * 14;
      el.style.translate = (x * k) + 'px ' + (y * k) + 'px';
    });
  });

  // Falling flakes in the account colour, like gold leaf
  const cv = box.querySelector('.cine-flakes'), cx = cv.getContext('2d');
  const css = getComputedStyle(box);
  const cols = [css.getPropertyValue('--c-acc').trim() || '#FDD87A', css.getPropertyValue('--c-ink').trim() || '#FFF0E4'];
  let W = 0, H = 0, flakes = [];
  function size() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight; cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function flake(top) {
    return { x: Math.random() * W, y: top ? Math.random() * H : -20, s: 3 + Math.random() * 7, vy: .25 + Math.random() * .7, vx: -.3 + Math.random() * .6,
             a: Math.random() * 6.28, va: -.03 + Math.random() * .06, w: Math.random() * 6.28, c: cols[Math.random() < .75 ? 0 : 1], o: .35 + Math.random() * .5 };
  }
  size(); for (let i = 0; i < 34; i++) flakes.push(flake(true));
  let sparks = [];
  window.__cineBurst = function (obj) {
    if (!obj) return;
    const a = obj.getBoundingClientRect(), c = cv.getBoundingClientRect();
    const ox = a.left + a.width / 2 - c.left, oy = a.top + a.height * .62 - c.top;
    for (let i = 0; i < 70; i++) {
      const ang = Math.random() * 6.283, sp = 3 + Math.random() * 9;
      sparks.push({ x: ox, y: oy, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 3, life: 1, s: 2 + Math.random() * 5, c: cols[Math.random() < .7 ? 0 : 1], r: Math.random() < .5 });
    }
  };
  window.addEventListener('resize', size);
  let lastFlake = 0;
  (function tick(stamp) {
    if (!document.hidden && !(stamp && stamp - lastFlake < 32)) {
      lastFlake = stamp || 0;
      cx.clearRect(0, 0, W, H);
      flakes.forEach(function (f, i) {
        f.y += f.vy; f.w += .02; f.x += f.vx + Math.sin(f.w) * .4; f.a += f.va;
        if (f.y > H + 20) flakes[i] = flake(false);
        cx.save(); cx.translate(f.x, f.y); cx.rotate(f.a); cx.scale(1, Math.abs(Math.sin(f.w * 2)) * .8 + .2);
        cx.globalAlpha = f.o; cx.fillStyle = f.c;
        cx.beginPath(); cx.moveTo(-f.s, 0); cx.quadraticCurveTo(0, -f.s * .9, f.s, 0); cx.quadraticCurveTo(0, f.s * .5, -f.s, 0); cx.fill();
        cx.restore();
      });
      sparks = sparks.filter(function (p) { return p.life > 0; });
      sparks.forEach(function (p) {
        p.x += p.vx; p.y += p.vy; p.vy += .22; p.vx *= .97; p.life -= .016;
        cx.globalAlpha = Math.max(p.life, 0); cx.fillStyle = p.c;
        if (p.r) { cx.beginPath(); cx.arc(p.x, p.y, p.s * .6, 0, 6.283); cx.fill(); } else cx.fillRect(p.x, p.y, p.s, p.s * .5);
      });
      cx.globalAlpha = 1;
    }
    requestAnimationFrame(tick);
  })();
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }


/* Map helpers shared by the customer's live map and the rider's delivery map */
try { window.LocoMap = (function () {
  if (!window.L) return null;
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  function make(el, center) {
    const map = L.map(el, { scrollWheelZoom: false, zoomControl: true }).setView(center, 15);
    // Night mode: after sunset (6 pm to 6 am) the rider's map turns dark, like a car navigation screen (?night=1 to try it)
    const hr = new Date().getHours();
    if (el.matches('[data-ridermap]') && (hr >= 18 || hr < 6 || /[?&]night=1/.test(location.search))) { el.classList.add('map-night'); el.setAttribute('data-night-label', '🌙 Night map'); }
    // OpenStreetMap streets (free, no key), washed out to almost white by CSS. Without internet the map stays white.
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, className: 'lm-tiles', attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
    }).addTo(map);
    return map;
  }
  const HOUSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M10 21v-6h4v6"/></svg>';
  const STORE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l1.5-5h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9h18"/><path d="M9 20v-6h6v6"/></svg>';
  function pin(kind, label, img) {
    return L.divIcon({ className: 'lm-pin lm-' + kind, iconSize: [48, 48], iconAnchor: [24, 48],
      html: '<span>' + (img ? '<img src="' + esc(img) + '" alt="">' : (kind === 'home' ? HOUSE : STORE)) + '</span><em>' + esc(label) + '</em>' });
  }
  function riderIcon(extra) { return L.divIcon({ className: 'lm-rider ' + (extra || ''), iconSize: [70, 70], iconAnchor: [35, 46], html: '<i></i><i class="r2"></i><img src="/public/img/scene/motorcycle.png" alt=""><b></b>' }); }
  // A smooth curve, used when the road service cannot be reached
  function curve(a, b) {
    const pts = [], c = [(a[0] + b[0]) / 2 - (b[1] - a[1]) * .22, (a[1] + b[1]) / 2 + (b[0] - a[0]) * .22];
    for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push([(1 - t) * (1 - t) * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0], (1 - t) * (1 - t) * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1]]); }
    return pts;
  }
  // The real road between two points, from the free OSRM router (kept for the visit)
  function road(a, b) {
    const key = 'lm-road-' + a.join(',') + '-' + b.join(',');
    try { const c = sessionStorage.getItem(key); if (c) return Promise.resolve(JSON.parse(c)); } catch (e) {}
    const ctl = window.AbortController ? new AbortController() : null;
    if (ctl) setTimeout(function () { ctl.abort(); }, 6000);
    return fetch('https://router.project-osrm.org/route/v1/driving/' + a[1] + ',' + a[0] + ';' + b[1] + ',' + b[0] + '?overview=full&geometries=geojson', ctl ? { signal: ctl.signal } : {})
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        const c = j && j.routes && j.routes[0] && j.routes[0].geometry.coordinates;
        if (!c || c.length < 2) return curve(a, b);
        const pts = [a].concat(c.map(function (p) { return [p[1], p[0]]; }), [b]);
        try { sessionStorage.setItem(key, JSON.stringify(pts)); } catch (e) {}
        return pts;
      }).catch(function () { return curve(a, b); });
  }
  function measure(map, pts) { const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + map.distance(pts[i - 1], pts[i])); return cum; }
  // The point at fraction f of the way, the part already ridden, and the direction of travel
  function along(pts, cum, f) {
    const total = cum[cum.length - 1], target = total * Math.min(Math.max(f, 0), 1), done = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      if (cum[i] >= target) {
        const s = (target - cum[i - 1]) / ((cum[i] - cum[i - 1]) || 1);
        const p = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * s, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * s];
        done.push(p);
        return { at: p, done: done, east: pts[i][1] >= pts[i - 1][1] };
      }
      done.push(pts[i]);
    }
    return { at: pts[pts.length - 1], done: pts.slice(), east: true };
  }
  return { make: make, pin: pin, riderIcon: riderIcon, road: road, measure: measure, along: along };
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Customer: the live map of an order */
try { (function () {
  const el = document.querySelector('[data-livemap]');
  if (!el) return;
  const card = el.closest('.livemap-card');
  function off() { card.querySelectorAll('.livemap, .lm-legend, .lm-tools').forEach(function (x) { x.hidden = true; }); card.querySelector('.livemap-off').hidden = false; }
  if (!window.LocoMap) return off();
  el.onOffline = off;
  const M = window.LocoMap, D = JSON.parse(el.dataset.livemap);
  let clock = D.now, synced = Date.now();
  const now = function () { return clock + (Date.now() - synced); };
  const map = M.make(el, D.home);
  L.marker(D.home, { icon: M.pin('home', D.homeLabel), zIndexOffset: 500 }).addTo(map);
  const all = [D.home];
  const legs = D.legs.map(function (g, i) {
    all.push(g.shop, g.start);
    L.marker(g.shop, { icon: M.pin('shop', g.name), zIndexOffset: 400 }).addTo(map);
    const leg = { g: g, come: null, ride: null,
      comeLine: L.polyline([g.start, g.shop], { color: '#12163F', weight: 4, opacity: .45, dashArray: '2 9', lineCap: 'round' }).addTo(map),
      rideBase: L.polyline([g.shop, D.home], { color: '#12163F', weight: 7, opacity: .18, lineCap: 'round' }).addTo(map),
      rideDone: L.polyline([g.shop], { color: '#E2521A', weight: 7, opacity: .95, lineCap: 'round' }).addTo(map),
      rider: L.marker(g.start, { icon: M.riderIcon(i % 2 ? 'alt' : ''), zIndexOffset: 1000 }), shown: false };
    M.road(g.start, g.shop).then(function (pts) { leg.come = { pts: pts, cum: M.measure(map, pts) }; leg.comeLine.setLatLngs(pts); });
    M.road(g.shop, D.home).then(function (pts) { leg.ride = { pts: pts, cum: M.measure(map, pts) }; leg.rideBase.setLatLngs(pts); });
    return leg;
  });
  function fit() { const px = Math.max(70, Math.min(130, map.getSize().x * .3)); map.fitBounds(L.latLngBounds(all), { paddingTopLeft: [px, 110], paddingBottomRight: [px, 80], maxZoom: 16 }); /* room for the name labels above the pins */ }
  fit();
  let follow = false;
  const fb = card.querySelector('[data-lm-follow]');
  fb.addEventListener('click', function () { follow = !follow; fb.setAttribute('aria-pressed', String(follow)); if (!follow) fit(); });
  card.querySelector('[data-lm-fit]').addEventListener('click', function () { follow = false; fb.setAttribute('aria-pressed', 'false'); fit(); });
  map.on('dragstart', function () { if (follow) { follow = false; fb.setAttribute('aria-pressed', 'false'); } });
  const say = card.querySelector('[data-lm-say]');
  const mins = function (t) { return Math.max(1, Math.round((t - now()) / 60000)); };

  // Where each rider is right now
  let lastLine = 0;
  // Moving the riders 12 times a second looks smooth and costs far less than every screen frame
  let lastFrame = 0;
  function frame(stamp) {
    if (document.hidden || (stamp && stamp - lastFrame < 80)) { requestAnimationFrame(frame); return; }
    lastFrame = stamp || 0;
    const t = now(), lines = [], riders = [];
    const drawLines = Date.now() - lastLine > 400; if (drawLines) lastLine = Date.now();
    legs.forEach(function (leg) {
      const g = leg.g, who = g.rider || 'Your rider';
      let pos = null, text = '', east = true;
      const k = g.from && g.to && g.to > g.from ? (t - g.from) / (g.to - g.from) : 0;
      if (g.phase === 'come' && leg.come) {
        if (k < 1) { const a = M.along(leg.come.pts, leg.come.cum, k); pos = a.at; east = a.east; text = who + ' · riding to ' + g.name; lines.push(who + ' is on the way to ' + g.name + ' to pick up your order'); }
        else { pos = [g.shop[0] - .00035, g.shop[1] + .00045]; text = who + ' · waiting at the shop'; lines.push(who + ' is at ' + g.name + ', your order is almost ready'); }
        if (drawLines && leg.ride) leg.rideDone.setLatLngs([g.shop]);
      } else if (g.phase === 'ride' && leg.ride) {
        const a = M.along(leg.ride.pts, leg.ride.cum, Math.min(k, .97)); pos = a.at; east = a.east;
        text = k < 1 ? who + ' · ' + mins(g.to) + ' min away' : who + ' · almost at your door';
        lines.push(k < 1 ? who + ' is bringing your order from ' + g.name + ', about ' + mins(g.to) + ' min away' : who + ' is almost at your door');
        if (drawLines) { leg.rideDone.setLatLngs(a.done); leg.comeLine.setStyle({ opacity: .15 }); }
      } else if (g.phase === 'done' && leg.ride) {
        pos = D.home; text = 'Delivered'; lines.push(g.name + ' was delivered');
        if (drawLines) leg.rideDone.setLatLngs(leg.ride.pts);
      } else if (g.phase === 'wait') { lines.push(g.name + ' is waiting for a free rider'); }
      if (pos) {
        if (!leg.shown) { leg.rider.addTo(map); leg.shown = true; }
        leg.rider.setLatLng(pos); riders.push(pos);
        const e = leg.rider.getElement();
        if (e) { e.classList.toggle('west', !east); const b = e.querySelector('b'); if (b && b.textContent !== text) b.textContent = text; }
      } else if (leg.shown) { leg.rider.remove(); leg.shown = false; }
    });
    if (lines.length && say.textContent !== lines.join('. ') + '.') say.textContent = lines.join('. ') + '.';
    if (follow && riders.length) map.panTo(riders.length === 1 ? riders[0] : L.latLngBounds(riders).getCenter(), { animate: false });
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  // Ask the database every 8 seconds: when the rider picks up or delivers, the map and the page react
  function poll() {
    if (document.hidden) return;
    fetch('/customer/orders/' + D.orderId + '/live', { credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !j.ok) return;
        clock = j.now; synced = Date.now();
        let picked = null, delivered = null;
        j.legs.forEach(function (n) {
          const leg = legs.find(function (l) { return l.g.id === n.id; }); if (!leg) return;
          if (leg.g.phase !== 'ride' && n.phase === 'ride') picked = leg.g;
          if (leg.g.phase !== 'done' && n.phase === 'done') delivered = leg.g;
          Object.assign(leg.g, { status: n.status, phase: n.phase, from: n.from, to: n.to });
        });
        if (delivered) { if (window.LocoSfx) LocoSfx.play('fanfare', 3000); if (window.LocoFx) { LocoFx.rain(); LocoFx.stamp('Delivered!'); } setTimeout(function () { location.reload(); }, 4200); }
        else if (picked) { if (window.LocoSfx) LocoSfx.play('vroom', 3000); if (window.LocoFx) { LocoFx.rideBy(); LocoFx.stamp('On the way!'); } setTimeout(function () { location.reload(); }, 4200); }
      }).catch(function () {});
  }
  setInterval(poll, 8000);
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Rider: the map of the next delivery, like a navigation app: you, the shop, the customer, and the leg to ride now */
try { (function () {
  const el = document.querySelector('[data-ridermap]');
  if (!el || !window.LocoMap) { if (el) el.hidden = true; return; }
  const M = window.LocoMap, D = JSON.parse(el.dataset.ridermap);
  el.onOffline = function () { el.hidden = true; };
  const map = M.make(el, D.shop);
  const picked = D.status === 'Picked Up';
  const me = picked ? [D.shop[0] - .00035, D.shop[1] + .00045] : D.start;
  L.marker(D.shop, { icon: M.pin('shop', D.shopName), zIndexOffset: 400 }).addTo(map);
  L.marker(D.home, { icon: M.pin('home', D.homeLabel), zIndexOffset: 400 }).addTo(map);
  const rider = L.marker(me, { icon: M.riderIcon(''), zIndexOffset: 1000 }).addTo(map);
  const r = rider.getElement(); if (r) r.querySelector('b').textContent = picked ? 'You · ride to ' + D.homeLabel : 'You · ride to ' + D.shopName;
  const now1 = L.polyline([me, picked ? D.home : D.shop], { color: '#E2521A', weight: 7, opacity: .95, lineCap: 'round' }).addTo(map);
  const later = picked ? null : L.polyline([D.shop, D.home], { color: '#12163F', weight: 5, opacity: .35, dashArray: '2 10', lineCap: 'round' }).addTo(map);
  M.road(picked ? D.shop : D.start, picked ? D.home : D.shop).then(function (pts) { now1.setLatLngs(pts); });
  if (later) M.road(D.shop, D.home).then(function (pts) { later.setLatLngs(pts); });
  const px = Math.max(60, Math.min(130, map.getSize().x * .3)); map.fitBounds(L.latLngBounds([D.start, D.shop, D.home]), { paddingTopLeft: [px, 100], paddingBottomRight: [px, 70], maxZoom: 16 }); /* room for the name labels */
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Customer home: the deal cards slide by themselves every 4 seconds, and the arrows move them */
try { (function () {
  const tr = document.querySelector('[data-deals]');
  if (!tr) return;
  const step = function (d) { const c = tr.querySelector('.deal'); if (!c) return; const w = c.getBoundingClientRect().width + 18;
    if (d > 0 && tr.scrollLeft + tr.clientWidth >= tr.scrollWidth - 10) tr.scrollTo({ left: 0, behavior: 'smooth' }); else tr.scrollBy({ left: d * w, behavior: 'smooth' }); };
  document.querySelector('[data-deals-next]').addEventListener('click', function () { step(1); });
  document.querySelector('[data-deals-prev]').addEventListener('click', function () { step(-1); });
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let pause = false; tr.addEventListener('pointerenter', function () { pause = true; }); tr.addEventListener('pointerleave', function () { pause = false; });
  setInterval(function () { if (!pause && !document.hidden) step(1); }, 4000);
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Settings in the top bar: sound on/off, dark mode, Arabic / English. Remembered in this browser. */
try { (function () {
  const store = { get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const html = document.documentElement;
  function sync() {
    document.querySelectorAll('[data-pref="sound"]').forEach(function (b) { b.setAttribute('aria-pressed', String(store.get('locodel-sound') !== 'off')); });
    document.querySelectorAll('[data-pref="theme"]').forEach(function (b) { b.setAttribute('aria-pressed', String(html.getAttribute('data-theme') === 'dark')); });
    document.querySelectorAll('[data-pref="lang"]').forEach(function (b) { b.setAttribute('aria-pressed', String(html.getAttribute('lang') === 'ar')); });
  }
  document.addEventListener('click', function (e) {
    const b = e.target.closest && e.target.closest('[data-pref]'); if (!b) return;
    const k = b.dataset.pref;
    if (k === 'sound') { const on = store.get('locodel-sound') === 'off'; store.set('locodel-sound', on ? 'on' : 'off'); if (on && window.LocoSfx) LocoSfx.play('chime'); }
    if (k === 'theme') {
      const dark = html.getAttribute('data-theme') !== 'dark';
      html.classList.add('theme-fade'); setTimeout(function () { html.classList.remove('theme-fade'); }, 500);
      if (dark) html.setAttribute('data-theme', 'dark'); else html.removeAttribute('data-theme');
      store.set('locodel-theme', dark ? 'dark' : 'light');
      if (window.LocoSfx) LocoSfx.play(dark ? 'offline' : 'online');
    }
    if (k === 'lang') { store.set('locodel-lang', html.getAttribute('lang') === 'ar' ? 'en' : 'ar'); location.reload(); return; }
    sync();
  });
  sync();
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Arabic: the website's own words are swapped for Arabic and the page turns right-to-left.
   Data from the database (names, products, addresses) stays as it is. */
try { (function () {
  if (document.documentElement.getAttribute('lang') !== 'ar') return;
  function run() {
    const D = window.LOCO_AR || {}, RX = window.LOCO_AR_RX || [];
    function tr(t) {
      const k = t.replace(/\s+/g, ' ').trim(); if (!k) return null;
      if (D[k]) return t.replace(k, D[k]);
      for (let i = 0; i < RX.length; i++) if (RX[i][0].test(k)) return t.replace(k, k.replace(RX[i][0], RX[i][1]));
      return null;
    }
    function walk(root) {
      const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; const todo = [];
      while ((n = w.nextNode())) { const p = n.parentElement; if (!p || p.closest('script, style, textarea, [data-no-i18n]')) continue; todo.push(n); }
      todo.forEach(function (x) { const v = tr(x.nodeValue); if (v != null && v !== x.nodeValue) x.nodeValue = v; });
      (root.querySelectorAll ? root : document).querySelectorAll('[placeholder], [aria-label], [title]').forEach(function (e) {
        ['placeholder', 'aria-label', 'title'].forEach(function (a) { const v = e.getAttribute(a); if (v) { const t = tr(v); if (t) e.setAttribute(a, t); } });
      });
    }
    walk(document.body);
    new MutationObserver(function (ms) { ms.forEach(function (m) { m.addedNodes.forEach(function (n) { if (n.nodeType === 1) walk(n); else if (n.nodeType === 3 && n.parentElement) { const v = tr(n.nodeValue); if (v) n.nodeValue = v; } }); }); })
      .observe(document.body, { childList: true, subtree: true });
    document.documentElement.classList.remove('i18n-wait');
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Pills that filter cards (admin pages): Everyone, a zone, Blacklisted, a status... */
try { (function () {
  document.querySelectorAll('[data-pills]').forEach(function (bar) {
    const cards = document.querySelectorAll(bar.dataset.pills + ' [data-card]');
    bar.addEventListener('click', function (e) {
      const b = e.target.closest('[data-pill]'); if (!b) return;
      bar.querySelectorAll('[data-pill]').forEach(function (x) { x.classList.toggle('on', x === b); });
      const want = b.dataset.pill;
      let shown = 0;
      cards.forEach(function (c) { const on = !want || (' ' + c.dataset.tags + ' ').indexOf(' ' + want + ' ') >= 0 || c.dataset.tags.indexOf(want) >= 0; c.hidden = !on; if (on) shown++; });
      const none = document.querySelector('#none'); if (none) none.hidden = shown > 0;
    });
  });
  // Big numbers count up from zero
  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('[data-count]').forEach(function (el) {
    const end = Number(el.dataset.count); if (!isFinite(end) || end <= 0) return;
    const t0 = performance.now(), dur = 900 + Math.min(end, 50) * 10;
    (function step(t) { const k = Math.min((t - t0) / dur, 1); el.textContent = Math.round(end * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); })(t0);
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Spin the wheel: the slices are real products near you; it slows down, clicks past each slice and lands */
try { (function () {
  const svg = document.querySelector('[data-wheel]');
  if (!svg) return;
  const items = JSON.parse(svg.dataset.wheel), n = items.length, NS = 'http://www.w3.org/2000/svg';
  const cols = ['#E2521A', '#12163F', '#F6C75E', '#3F86A3', '#F07A35', '#2E3C8A', '#FDD87A', '#1F4D66'];
  const ink = ['#fff', '#FDD87A', '#12163F', '#fff', '#fff', '#FDD87A', '#12163F', '#fff'];
  const R = 100, step = 360 / n;
  const el = function (tag, at) { const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); return e; };
  const rot = el('g', { class: 'wheel-rot' }); svg.appendChild(rot);
  items.forEach(function (it, i) {
    const a0 = (i * step - 90) * Math.PI / 180, a1 = ((i + 1) * step - 90) * Math.PI / 180;
    const d = 'M0 0 L' + (R * Math.cos(a0)).toFixed(2) + ' ' + (R * Math.sin(a0)).toFixed(2) + ' A' + R + ' ' + R + ' 0 ' + (step > 180 ? 1 : 0) + ' 1 ' + (R * Math.cos(a1)).toFixed(2) + ' ' + (R * Math.sin(a1)).toFixed(2) + ' Z';
    rot.appendChild(el('path', { d: d, fill: cols[i % cols.length], stroke: '#fff', 'stroke-width': 1.5 }));
    const mid = i * step + step / 2;
    const g = el('g', { transform: 'rotate(' + mid + ')' });
    // The name sits between the photo (outside) and the Spin button (inside), on one or two lines,
    // and is squeezed to fit that space so it never runs under the photo or the button.
    const fs = n > 6 ? 7 : 8.5, room = R * .36, y0 = -R * .68;
    const words = it.name.split(' '), lines = [];
    if (it.name.length > 10 && words.length > 1) { let a = '', b = ''; words.forEach(function (w) { if (!b && (a + ' ' + w).trim().length <= Math.ceil(it.name.length / 2) + 2) a = (a + ' ' + w).trim(); else b = (b + ' ' + w).trim(); }); lines.push(a, b); } else lines.push(it.name);
    lines.forEach(function (ln, k) {
      const off = lines.length === 1 ? fs * .35 : (k === 0 ? -fs * .2 : fs * .95);
      const t = el('text', { x: 0, y: y0 + off, 'text-anchor': 'start', direction: 'ltr', 'font-size': fs, 'font-weight': 800, fill: ink[i % ink.length], transform: 'rotate(90 0 ' + y0 + ')' });
      t.textContent = ln.length > 14 ? ln.slice(0, 13) + '…' : ln;
      g.appendChild(t);
      try { if (t.getComputedTextLength() > room) { t.setAttribute('textLength', room); t.setAttribute('lengthAdjust', 'spacingAndGlyphs'); } } catch (e) {}
    });
    const img = el('image', { href: it.photo, x: -11, y: -R * .93, width: 22, height: 22, 'clip-path': 'circle(11px at 11px 11px)', preserveAspectRatio: 'xMidYMid slice' });
    g.appendChild(img); rot.appendChild(g);
  });
  rot.appendChild(el('circle', { r: R, fill: 'none', stroke: '#fff', 'stroke-width': 4 }));
  for (let i = 0; i < n; i++) { const a = (i * step - 90) * Math.PI / 180; rot.appendChild(el('circle', { cx: (R - 4) * Math.cos(a), cy: (R - 4) * Math.sin(a), r: 2.4, fill: '#FDD87A' })); }
  let angle = 0, busy = false;
  const win = document.querySelector('[data-wheel-win]');
  function spin() {
    if (busy) return; busy = true;
    const pick = Math.floor(Math.random() * n);
    const target = 360 * (5 + Math.floor(Math.random() * 3)) + (360 - (pick * step + step / 2)) - (angle % 360);
    const from = angle, to = angle + target, dur = 4600, t0 = performance.now();
    let lastSlice = -1;
    (function frame(t) {
      const k = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - k, 4);
      angle = from + (to - from) * e;
      rot.setAttribute('transform', 'rotate(' + angle + ')');
      const slice = Math.floor(((angle % 360) + 360) % 360 / step);
      if (slice !== lastSlice) { lastSlice = slice; if (window.LocoSfx) LocoSfx.play('tick'); }
      if (k < 1) requestAnimationFrame(frame); else { busy = false; land(items[pick]); }
    })(t0);
  }
  function land(it) {
    win.querySelector('.ww-photo').src = it.photo;
    win.querySelector('.ww-name').textContent = it.name;
    win.querySelector('.ww-shop').textContent = it.shop + ' · ' + it.price.toFixed(2) + ' EGP';
    const f = win.querySelector('form');
    f.product_id.value = it.product_id; f.name.value = it.name; f.business.value = it.shop;
    win.querySelector('.ww-open').href = '/customer/business/' + it.business_id;
    win.hidden = false;
    if (window.LocoSfx) LocoSfx.play('yay');
    const old = win.querySelector('canvas.confetti'); if (old) old.remove();
    const cv = document.createElement('canvas'); cv.className = 'confetti'; win.querySelector('.ww-card').prepend(cv); if (typeof confetti === 'function') confetti(cv);
  }
  document.querySelectorAll('[data-wheel-spin]').forEach(function (b) { b.addEventListener('click', spin); });
  win.addEventListener('click', function (e) { if (e.target === win) win.hidden = true; });
  win.querySelector('[data-ww-again]').addEventListener('click', function () { win.hidden = true; spin(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') win.hidden = true; });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Voice search: press the microphone, say a shop or a product, and it searches.
   Uses the browser's own speech recognition (Chrome and Edge); the button stays hidden where it is missing. */
try { (function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SR) return;
  document.querySelectorAll('[data-voice]').forEach(function (btn) {
    btn.hidden = false;
    btn.addEventListener('click', function () {
      const box = btn.closest('form, .pal-in'), input = box && box.querySelector('input');
      if (!input) return;
      const rec = new SR();
      rec.lang = document.documentElement.getAttribute('lang') === 'ar' ? 'ar-EG' : 'en-US';
      rec.interimResults = true; rec.maxAlternatives = 1;
      const was = input.placeholder;
      btn.classList.add('listening'); input.placeholder = document.documentElement.getAttribute('lang') === 'ar' ? 'بسمعك…' : 'Listening…';
      if (window.LocoSfx) LocoSfx.play('pop');
      rec.onresult = function (e) {
        const r = e.results[e.results.length - 1];
        input.value = r[0].transcript.replace(/[.?!]+$/, '');
        input.dispatchEvent(new Event('input', { bubbles: true }));
        if (r.isFinal && btn.dataset.voice !== 'palette' && box.tagName === 'FORM' && input.value) setTimeout(function () { box.requestSubmit ? box.requestSubmit() : box.submit(); }, 350);
      };
      rec.onend = rec.onerror = function () { btn.classList.remove('listening'); input.placeholder = was; };
      try { rec.start(); } catch (e) { btn.classList.remove('listening'); }
    });
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Rider: a new delivery pops in with the shop bell, on any rider page, without refreshing */
try { (function () {
  if (!document.body.classList.contains('role-rider')) return;
  let known = null;
  function check() {
    if (document.hidden) return;
    fetch('/rider/deliveries.json', { credentials: 'same-origin', headers: { accept: 'application/json' } })
      .then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || !j.ok) return;
        const ids = j.deliveries.map(function (d) { return d.id; });
        if (known) {
          const fresh = j.deliveries.filter(function (d) { return known.indexOf(d.id) < 0; });
          if (fresh.length) show(fresh[0], fresh.length);
        }
        known = ids;
      }).catch(function () {});
  }
  function show(d, n) {
    if (window.LocoSfx) LocoSfx.play('order');
    const box = document.createElement('div'); box.className = 'new-job'; box.setAttribute('role', 'alert');
    box.innerHTML = '<img src="/public/img/scene/package.png" alt=""><div><b>New delivery!</b><span></span></div><a class="btn btn-go btn-sm" href="/rider">Open it</a><button type="button" aria-label="Close">×</button>';
    box.querySelector('span').textContent = 'Order #' + d.order + ' from ' + d.shop + ' to ' + d.to + (n > 1 ? ' (+' + (n - 1) + ' more)' : '');
    box.querySelector('button').addEventListener('click', function () { box.remove(); });
    document.body.appendChild(box);
  }
  check(); setInterval(check, 10000);
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Mood buttons bounce with a sound, then open the category. Faces make a sound that matches the rating. */
try { (function () {
  const SND = { starving: 'pop', sweet: 'sparkle', sick: 'chime', light: 'save' };
  document.querySelectorAll('[data-mood]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (e.metaKey || e.ctrlKey || e.shiftKey) return;
      e.preventDefault(); a.classList.add('bounce');
      if (window.LocoSfx) LocoSfx.play(SND[a.dataset.mood] || 'pop');
      setTimeout(function () { location.href = a.href; }, 380);
    });
  });
  const FACE = ['bonk', 'remove', 'save', 'chime', 'sparkle'];
  document.querySelectorAll('[data-faces] input').forEach(function (i) {
    i.addEventListener('change', function () { if (window.LocoSfx) LocoSfx.play(FACE[Number(i.value) - 1] || 'pop'); });
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }



/* Admin: live activity feed. Times count up ("2 min"), and every 12 seconds new events slide in with a soft chime. */
try { (function () {
  const box = document.querySelector('[data-feed]');
  if (!box) return;
  const list = box.querySelector('[data-feed-list]');
  let clock = Number(box.dataset.now), synced = Date.now();
  const now = function () { return clock + (Date.now() - synced); };
  function ago(t) {
    const m = Math.max(0, Math.round((now() - t) / 60000));
    if (m < 1) return 'now'; if (m < 60) return m + ' min'; const hrs = Math.round(m / 60);
    if (hrs < 24) return hrs + ' h'; const d = Math.round(hrs / 24); return d + (d === 1 ? ' day' : ' days');
  }
  function tick() { list.querySelectorAll('[data-ago]').forEach(function (t) { t.textContent = ago(Number(t.dataset.ago)); }); }
  tick(); setInterval(tick, 20000);
  function poll() {
    if (document.hidden) return;
    fetch(location.pathname.replace(/\/$/, '') + '/feed', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.text() : null; }).then(function (html) {
      if (!html) return;
      const known = new Set(Array.from(list.children).map(function (li) { return li.dataset.key; }));
      const tmp = document.createElement('ol'); tmp.innerHTML = html;
      const fresh = Array.from(tmp.children).filter(function (li) { return li.dataset.key && !known.has(li.dataset.key); });
      if (!fresh.length) return;
      const empty = list.querySelector('.feed-empty'); if (empty) empty.remove();
      fresh.reverse().forEach(function (li) { li.classList.add('fe-new'); list.prepend(li); });
      while (list.children.length > 12) list.lastElementChild.remove();
      tick();
    }).catch(function () {});
  }
  setInterval(poll, 12000);
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Birthday surprise.
   - On the birthday, the home page opens the card with confetti and the song EVERY time the customer comes in,
     and the first page of each visit does too.
   - If the customer is on the site when the clock reaches 12:00 midnight and the birthday starts, it sings right away,
     no refresh needed. (Demo: /customer?birthday=soon starts it 10 seconds after the page opens.)
   Browsers only allow sound after the first tap on the page; if it is still blocked, the card says "Tap anywhere". */
try { (function () {
  const pop = document.querySelector('[data-bday-pop]'); if (!pop) return;
  const md = pop.dataset.md, banner = document.querySelector('[data-birthday]');
  const tap = pop.querySelector('.bday-tap');
  function close() { pop.hidden = true; }
  function sing() {
    if (window.LocoSfx) LocoSfx.play('birthday');
    if (window.LocoFx) LocoFx.rain();
    setTimeout(function () { if (tap) tap.hidden = !!(window.LocoSfx && LocoSfx.running && LocoSfx.running()); }, 400);
  }
  function show() { pop.hidden = false; sing(); }
  pop.querySelector('[data-bday-close]').addEventListener('click', close);
  const again = pop.querySelector('[data-bday-sing]'); if (again) again.addEventListener('click', sing);
  pop.addEventListener('click', function (e) { if (e.target === pop) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });
  document.addEventListener('pointerdown', function () { if (tap) tap.hidden = true; }, true);
  if (banner) { const cake = banner.querySelector('.bday-cake'); if (cake) cake.addEventListener('click', sing); }

  /* Calm: the card and the song come only ONCE per birthday in this browser. The cake or "Sing again" plays it again on purpose. */
  const sungKey = 'locodel-bday-sung-' + md + '-' + new Date().getFullYear();
  const sungAlready = function () { try { return md !== 'soon' && new URLSearchParams(location.search).get('birthday') !== '1' && localStorage.getItem(sungKey) === '1'; } catch (e) { return false; } };
  const markSung = function () { try { localStorage.setItem(sungKey, '1'); } catch (e) {} };
  if (pop.dataset.today === '1' && !sungAlready()) { markSung(); setTimeout(show, 600); }

  // Wait for midnight while the page stays open
  const pad = function (n) { return (n < 10 ? '0' : '') + n; };
  const mmdd = function (d) { return pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };
  function armMidnight() {
    const now = new Date(), next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
    setTimeout(function () { if (mmdd(new Date()) === md && !sungAlready()) { markSung(); show(); } armMidnight(); }, Math.min(next - now, 2147000000));
  }
  if (md === 'soon') {
    const t = document.createElement('div'); t.className = 'bday-count'; document.body.appendChild(t);
    let n = 10; (function tick() { t.textContent = '🎂 Pretend it is midnight on the birthday… ' + n; if (n-- > 0) setTimeout(tick, 1000); else { t.remove(); show(); } })();
  } else if (md) armMidnight();
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Product quick view: tap a product's photo or name for a big card with the same "Add to cart" (Add_To_Cart) */
try { (function () {
  const box = document.querySelector('[data-qv-box]');
  if (!box) return;
  const f = box.querySelector('form'), q = f.quantity, total = box.querySelector('.qv-total');
  let cur = null;
  function sum() { if (cur) total.textContent = 'Add to cart · ' + (cur.each * (Number(q.value) || 1)).toFixed(2) + ' EGP'; }
  function open(d) {
    cur = d;
    const pic = box.querySelector('.qv-pic'); pic.className = 'qv-pic fit-' + d.fit; pic.querySelector('img').src = d.photo; pic.querySelector('img').alt = d.name;
    const sv = box.querySelector('.qv-save'); sv.hidden = !d.save; sv.textContent = d.save ? 'Save ' + d.save : '';
    box.querySelector('.qv-cat').textContent = d.cat;
    box.querySelector('#qv-name').textContent = d.name;
    box.querySelector('.qv-desc').textContent = d.desc;
    box.querySelector('.qv-final').textContent = d.final;
    box.querySelector('.qv-price s').textContent = d.save ? d.price : '';
    const had = box.querySelector('.qv-had'); had.hidden = !d.had; had.textContent = d.had ? d.had + ' already in your cart' : '';
    f.product_id.value = d.id; f.name.value = d.name; f.notes.value = ''; box.querySelectorAll('.note-chips .on').forEach(function (x) { x.classList.remove('on'); });
    q.max = d.max; q.value = 1; q.dataset.maxMsg = 'Sorry, you can’t order more than 10 of one product.' + (d.had ? ' You already have ' + d.had + ' in your cart, so you can add up to ' + Math.max(0, 10 - d.had) + ' more.' : ''); { const fl = q.closest('.qv-row'); if (fl) fl.classList.remove('bad'); } f.querySelector('[type=submit]').disabled = !!d.off;
    sum(); box.hidden = false; if (window.LocoSfx) LocoSfx.play('pop');
    setTimeout(function () { q.focus(); }, 50);
  }
  function close() { box.hidden = true; cur = null; }
  document.querySelectorAll('[data-qv]').forEach(function (row) {
    const d = JSON.parse(row.dataset.qv);
    row.querySelectorAll('.pthumb, h3').forEach(function (t) { t.addEventListener('click', function () { open(d); }); });
  });
  q.addEventListener('input', sum); f.querySelectorAll('[data-step]').forEach(function (b) { b.addEventListener('click', function () { setTimeout(sum, 0); }); });
  box.querySelector('[data-qv-close]').addEventListener('click', close);
  box.addEventListener('click', function (e) { if (e.target === box) close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !box.hidden) close(); });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Start page and Pick your character: a whoosh and a short exit before moving on */
try { (function () {
  function go(e, a, body) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); if (window.LocoSfx) LocoSfx.play('cart');
    document.body.classList.add('leaving');
    window.__navTimers = window.__navTimers || [];
    window.__navTimers.push(setTimeout(function () { location.href = a.href; }, 300));
  }
  document.querySelectorAll('[data-wall-go]').forEach(function (a) { a.addEventListener('click', function (e) { go(e, a); }); });
  document.querySelectorAll('[data-char-go]').forEach(function (a) { a.addEventListener('click', function (e) { const c = a.closest('.char'); if (c) c.classList.add('go'); go(e, a); }); });
  // touch screens: the first tap flips the card, the second uses its buttons
  document.querySelectorAll('[data-char]').forEach(function (c) {
    c.addEventListener('mouseenter', function () { if (window.LocoSfx) LocoSfx.play('tick'); });
    c.addEventListener('click', function (e) { if (!e.target.closest('a')) { c.classList.toggle('flip'); if (window.LocoSfx) LocoSfx.play('pop'); } });
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Coming back with the Back button: cancel any move that was still waiting and show the page again at once
   (the browser keeps the old page frozen, so without this it stayed faded out or jumped forward again). */
try { (function () {
  function reset() {
    (window.__navTimers || []).forEach(clearTimeout); window.__navTimers = [];
    document.documentElement.classList.remove('page-leaving');
    if (document.body) document.body.classList.remove('leaving');
    document.querySelectorAll('.nav-pop, .nav-pop-img, .char.go').forEach(function (el) { el.classList.remove('nav-pop', 'nav-pop-img', 'go'); });
  }
  window.addEventListener('pageshow', reset);
  window.addEventListener('pagehide', function () { (window.__navTimers || []).forEach(clearTimeout); });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Checkout: picture cards and voucher tickets. They only set the normal <select> underneath, so the
   form sends exactly what it sent before; without JavaScript the selects work on their own. */
try { (function () {
  const co = document.getElementById('checkout-form'); if (!co) return;
  const cardSel = document.getElementById('card_id');
  document.querySelectorAll('.ccard').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.disabled) return;
      cardSel.value = b.dataset.card; cardSel.dispatchEvent(new Event('change', { bubbles: true }));
      document.querySelectorAll('.ccard').forEach(function (o) { o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', o === b ? 'true' : 'false'); });
      const f = cardSel.closest('.field'); if (f) f.classList.remove('bad');
      if (window.LocoSfx) LocoSfx.play('tick');
    });
  });
  const vSel = document.getElementById('voucher');
  document.querySelectorAll('.vticket').forEach(function (t) {
    t.addEventListener('click', function () {
      const on = !t.classList.contains('used');
      document.querySelectorAll('.vticket').forEach(function (o) { o.classList.remove('used', 'cutting'); o.setAttribute('aria-pressed', 'false'); });
      if (on) {
        t.classList.add('cutting'); t.setAttribute('aria-pressed', 'true');
        if (window.LocoSfx) { LocoSfx.play('tick'); setTimeout(function () { LocoSfx.play('tick'); }, 230); setTimeout(function () { LocoSfx.play('tick'); }, 460); }
        setTimeout(function () { t.classList.remove('cutting'); t.classList.add('used'); if (window.LocoFx) { const r = t.getBoundingClientRect(); LocoFx.burst(r.right - 40, r.top + r.height / 2, 24, 5); } }, 750);
      }
      if (vSel) { vSel.value = on ? t.dataset.voucher : ''; vSel.dispatchEvent(new Event('change', { bubbles: true })); }
    });
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Quick notes: tap a chip (Extra hot, Fresh, ...) to add it to the note or review text; tap again to remove it. */
try { (function () {
  document.querySelectorAll('[data-chips]').forEach(function (box) {
    const form = box.closest('form'); if (!form) return;
    const field = form.querySelector('[name="' + box.dataset.chips + '"]'); if (!field) return;
    const parts = function () { return field.value.split(',').map(function (x) { return x.trim(); }).filter(Boolean); };
    const paint = function () { const now = parts(); box.querySelectorAll('[data-chip]').forEach(function (c) { c.classList.toggle('on', now.indexOf(c.dataset.chip) >= 0); }); };
    box.querySelectorAll('[data-chip]').forEach(function (c) {
      c.addEventListener('click', function () {
        let now = parts(); const v = c.dataset.chip; const i = now.indexOf(v);
        if (i >= 0) now.splice(i, 1); else now.push(v);
        const text = now.join(', ');
        if (text.length > Number(field.maxLength > 0 ? field.maxLength : 500)) return;
        field.value = text; const d = field.closest('details'); if (d) d.open = true;
        paint(); if (window.LocoSfx) LocoSfx.play('tick');
      });
    });
    field.addEventListener('input', paint);
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Copy a phone number with one tap */
try { document.querySelectorAll('[data-copy]').forEach(function (b) {
  b.addEventListener('click', function () {
    const done = function () { const old = b.lastChild.textContent; b.lastChild.textContent = 'Copied'; setTimeout(function () { b.lastChild.textContent = old; }, 1500); };
    if (navigator.clipboard) navigator.clipboard.writeText(b.dataset.copy).then(done, done); else done();
  });
}); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Guided first-visit tour: on the first visit to each home page a few steps point at the best parts.
   It is remembered per account type, and the "?" button in the top bar plays it again. */
try { (function () {
  const role = (document.body.className.match(/role-(\w+)/) || [])[1];
  const home = location.pathname.replace(/\/+$/, '') === '/' + role;
  const STEPS = {
    customer: [
      ['.stories', 'Today’s offers', 'Tap a shop circle to see its deals like stories.'],
      ['.moods', 'What’s your mood?', 'Starving, sweet tooth, feeling sick… one tap opens the right shops.'],
      ['.wheel-sec', 'Can’t decide?', 'Spin the wheel and let it pick a dish near you.'],
      ['[data-cart-target]', 'Your cart', 'Everything you add lands here. Checkout shows exactly how your total is built.'],
      ['.prefs', 'Make it yours', 'Sound on or off, dark mode, and Arabic.'],
      ['.kbtn', 'Find anything fast', 'Press Ctrl + K on any page to jump to a shop, product or page.']
    ],
    partner: [
      ['.page-head', 'Your business', 'Its status is always shown here, with the reason if an admin suspends it.'],
      ['[data-tickets]', 'Open orders', 'New orders print in as kitchen tickets every 30 seconds.'],
      ['.tnav', 'Products and performance', 'Add products, set discounts and see your sales charts.'],
      ['.prefs', 'Make it yours', 'Sound, dark mode and Arabic.']
    ],
    rider: [
      ['.rings', 'Your day', 'What you earned, how many you delivered and your rating.'],
      ['.ridermap', 'Where to go', 'The map shows you, the shop and the customer.'],
      ['.slide', 'Slide to confirm', 'Slide to the end for picked up and delivered, so a wrong tap never counts.'],
      ['.switch', 'Online or offline', 'Go offline when you take a break; no new deliveries come to you.']
    ],
    admin: [
      ['.verdict', 'Is the platform healthy?', 'This banner answers it in one line every time you open the dashboard.'],
      ['.kpis', 'Today in numbers', 'Active businesses, available riders, orders and low ratings.'],
      ['.feed', 'Happening now', 'A live feed of what happens on the platform.'],
      ['.doors', 'Insights', 'Zones, revenue, riders and market, each with charts.'],
      ['[data-day-report]', 'Day report', 'Download today’s report as a PDF to share.']
    ]
  };
  const seen1 = function (sel) { return Array.prototype.find.call(document.querySelectorAll(sel), function (e) { return e.getClientRects().length; }); }; // first one you can see (phone tab bar or top menu)
  const steps = (STEPS[role] || []).filter(function (st) { return seen1(st[0]); });
  const key = 'locodel-tour-' + role;
  // the replay button in the top bar
  const tools = document.querySelector('.prefs');
  if (tools && STEPS[role]) {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pref tour-btn'; b.title = 'Show me around'; b.setAttribute('aria-label', 'Show me around'); b.textContent = '?';
    b.addEventListener('click', function () { if (!home) { try { localStorage.removeItem(key); } catch (_) {} location.href = '/' + role; } else start(); });
    tools.appendChild(b);
  }
  if (!home || !steps.length) return;
  let seen = false; try { seen = localStorage.getItem(key) === '1'; } catch (_) {}
  let i = 0, ov, ring, tip;
  // Scroll the step into view at once (no smooth scroll), then draw the ring on the real spot.
  // The ring follows the page if it scrolls or the layout moves (pictures loading).
  function place() {
    const el = seen1(steps[i][0]); if (!el) return;
    const r0 = el.getBoundingClientRect();
    const y = window.scrollY + r0.top - Math.max(16, (window.innerHeight - r0.height) / 2);
    window.scrollTo({ top: Math.max(0, y), left: 0, behavior: 'instant' });
    draw();
  }
  function draw() {
    if (!ring) return;
    const el = seen1(steps[i][0]); if (!el) return;
    const r = el.getBoundingClientRect(), pad = 8;
    ring.style.left = (r.left - pad) + 'px'; ring.style.top = (r.top - pad) + 'px'; ring.style.width = (r.width + pad * 2) + 'px'; ring.style.height = (r.height + pad * 2) + 'px';
    tip.querySelector('.tt-n').textContent = (i + 1) + ' of ' + steps.length;
    tip.querySelector('h3').textContent = steps[i][1];
    tip.querySelector('p').textContent = steps[i][2];
    tip.querySelector('[data-tt-back]').hidden = i === 0;
    tip.querySelector('[data-tt-next]').textContent = i === steps.length - 1 ? 'Got it!' : 'Next';
    const tw = Math.min(320, window.innerWidth - 24);
    tip.style.width = tw + 'px';
    tip.style.left = Math.max(12, Math.min(window.innerWidth - tw - 12, r.left + r.width / 2 - tw / 2)) + 'px';
    const th = tip.offsetHeight || 170, vh = window.innerHeight;
    let top;
    if (r.bottom + 14 + th <= vh - 8) top = r.bottom + 14;           // room below the box
    else if (r.top - 14 - th >= 8) top = r.top - 14 - th;              // room above the box
    else top = vh - th - 12;                                           // tall box: sit at the bottom of the screen
    tip.style.top = Math.max(8, top) + 'px';
  }
  let raf = 0; function follow() { if (!raf) raf = requestAnimationFrame(function () { raf = 0; draw(); }); }
  function end() { try { localStorage.setItem(key, '1'); } catch (_) {} if (ov) ov.remove(); ov = ring = tip = null; document.removeEventListener('keydown', keys); window.removeEventListener('resize', place); window.removeEventListener('scroll', follow); clearInterval(tick); }
  let tick = 0;
  function keys(e) { if (e.key === 'Escape') end(); if (e.key === 'ArrowRight') next(); if (e.key === 'ArrowLeft' && i > 0) { i--; place(); } }
  function next() { if (i < steps.length - 1) { i++; place(); if (window.LocoSfx) LocoSfx.play('tick'); } else { end(); if (window.LocoFx) LocoFx.burst(window.innerWidth / 2, window.innerHeight / 2, 40, 7); } }
  function start() {
    i = 0;
    ov = document.createElement('div'); ov.className = 'tour';
    ov.innerHTML = '<div class="tour-ring"></div><div class="tour-tip" role="dialog" aria-live="polite"><span class="tt-n"></span><h3></h3><p></p><div class="tt-acts"><button type="button" class="tt-skip" data-tt-skip>Skip tour</button><span><button type="button" class="btn btn-line btn-sm" data-tt-back>Back</button> <button type="button" class="btn btn-go btn-sm" data-tt-next>Next</button></span></div></div>';
    document.body.appendChild(ov);
    ring = ov.querySelector('.tour-ring'); tip = ov.querySelector('.tour-tip');
    tip.querySelector('[data-tt-next]').addEventListener('click', next);
    tip.querySelector('[data-tt-back]').addEventListener('click', function () { if (i > 0) { i--; place(); } });
    tip.querySelector('[data-tt-skip]').addEventListener('click', end);
    document.addEventListener('keydown', keys); window.addEventListener('resize', place); window.addEventListener('scroll', follow, { passive: true });
    clearInterval(tick); tick = setInterval(draw, 400);
    place(); tip.querySelector('[data-tt-next]').focus({ preventScroll: true });
  }
  if (!seen) setTimeout(start, 900);
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Rider tips (demo): picking an amount shows a thank-you on this page. Nothing is charged or saved in
   the database; the choice is only remembered in this browser so the page shows it again. */
try { (function () {
  document.querySelectorAll('[data-tip]').forEach(function (box) {
    const key = 'locodel-tip-' + box.dataset.tip, rider = box.dataset.rider;
    const show = function (amt, fresh) {
      box.classList.add('tipped');
      box.querySelector('.tip-amts').hidden = true;
      const d = box.querySelector('.tip-done'); d.hidden = false;
      d.innerHTML = '<span class="tip-heart">❤</span> You thanked ' + rider + ' with <b>' + amt + ' EGP</b>. ' + (fresh ? rider + ' says thank you!' : '');
      if (fresh) { if (window.LocoSfx) LocoSfx.play('yay'); }
    };
    let saved = null; try { saved = localStorage.getItem(key); } catch (_) {}
    if (saved) show(saved, false);
    box.querySelectorAll('[data-amt]').forEach(function (b) {
      b.addEventListener('click', function () { try { localStorage.setItem(key, b.dataset.amt); } catch (_) {} show(b.dataset.amt, true); });
    });
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Install as an app: register the app worker and show an "Install app" button when the browser allows it
   (Chrome and Edge on the computer, Chrome on Android). Once installed, LocoDel opens in its own window. */
try { (function () {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', function () { navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {}); });
  if (window.matchMedia('(display-mode: standalone)').matches) { document.documentElement.classList.add('as-app'); return; }
  let ask = null, btn = null;
  function make() {
    if (btn) return btn;
    btn = document.createElement('button'); btn.type = 'button'; btn.className = 'install-app';
    btn.innerHTML = '<img src="/public/app/icon-192.png" alt=""><span><b>Install LocoDel</b><small>Open it like an app</small></span>';
    btn.addEventListener('click', function () {
      if (!ask) return;
      ask.prompt();
      ask.userChoice.then(function (c) { if (c.outcome === 'accepted') { btn.remove(); if (window.LocoFx) LocoFx.burst(window.innerWidth / 2, window.innerHeight / 2, 50, 8); } ask = null; });
    });
    const x = document.createElement('span'); x.className = 'install-x'; x.textContent = '×'; x.setAttribute('aria-label', 'Hide');
    x.addEventListener('click', function (e) { e.stopPropagation(); btn.remove(); try { sessionStorage.setItem('locodel-install-hide', '1'); } catch (_) {} });
    btn.appendChild(x);
    return btn;
  }
  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault(); ask = e;
    try { if (sessionStorage.getItem('locodel-install-hide')) return; } catch (_) {}
    document.body.appendChild(make());
  });
  window.addEventListener('appinstalled', function () { if (btn) btn.remove(); });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* "Hey LocoDel": voice commands. Press the round microphone (bottom right) and say things like
   "dark mode", "open Pizza Roma", "my cart", "spin the wheel", "Arabic" or "day report". LocoDel answers out loud.
   Uses the browser's own speech recognition and voice (Chrome and Edge); hidden where they are missing. */
try { (function () {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const role = (document.body.className.match(/role-(\w+)/) || [])[1];
  if (!SR || !role || document.body.classList.contains('is-public') || document.body.classList.contains('rep')) return;
  const ar = function () { return document.documentElement.getAttribute('lang') === 'ar'; };
  const fab = document.createElement('button');
  fab.type = 'button'; fab.className = 'hey'; fab.setAttribute('aria-label', 'Voice commands');
  fab.innerHTML = '<span class="hey-ring"></span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10a7 7 0 0 0 14 0M12 17v4M8 21h8"/></svg>';
  document.body.appendChild(fab);
  const bub = document.createElement('div'); bub.className = 'hey-bubble'; bub.hidden = true;
  bub.innerHTML = '<div class="hey-wave"><i></i><i></i><i></i><i></i><i></i></div><div class="hey-txt"><b class="hey-say">Listening…</b><small class="hey-heard"></small></div><button type="button" class="hey-x" aria-label="Close">×</button>';
  document.body.appendChild(bub);
  const sayEl = bub.querySelector('.hey-say'), heard = bub.querySelector('.hey-heard');
  bub.querySelector('.hey-x').addEventListener('click', function () { bub.hidden = true; try { rec && rec.abort(); } catch (_) {} });
  function speak(text) {
    sayEl.textContent = text;
    if (!('speechSynthesis' in window)) return;
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(text); u.lang = ar() ? 'ar-EG' : 'en-US'; u.rate = 1.03; speechSynthesis.speak(u); } catch (_) {}
  }
  function pref(name, wantOn) {
    const b = document.querySelector('[data-pref="' + name + '"]'); if (!b) return false;
    const on = b.getAttribute('aria-pressed') === 'true';
    if (wantOn === undefined || on !== wantOn) b.click();
    return true;
  }
  function go(url, text) { speak(text); setTimeout(function () { location.href = url; }, 900); }
  let items = null;
  function loadItems() { return items ? Promise.resolve(items) : fetch('/palette.json', { credentials: 'same-origin' }).then(function (r) { return r.ok ? r.json() : []; }).then(function (d) { items = d; return d; }).catch(function () { return []; }); }
  function act(raw) {
    const t = raw.toLowerCase().replace(/[.?!,]/g, '').trim();
    const has = function () { for (let i = 0; i < arguments.length; i++) if (t.indexOf(arguments[i]) >= 0) return true; return false; };
    if (has('dark', 'night', 'داكن', 'ليلي')) { pref('theme', true); return speak(ar() ? 'تم تشغيل الوضع الداكن' : 'Dark mode is on. Easy on the eyes.'); }
    if (has('light mode', 'bright', 'فاتح')) { pref('theme', false); return speak('Light mode is on.'); }
    if (has('arabic', 'عربي')) { pref('lang', true); return speak('تم التحويل إلى العربية'); }
    if (has('english', 'انجليزي', 'إنجليزي')) { pref('lang', false); return speak('Switched to English.'); }
    if (has('mute', 'sound off', 'quiet')) { pref('sound', false); return speak('Sounds are off.'); }
    if (has('sound on', 'unmute')) { pref('sound', true); return speak('Sounds are on.'); }
    if (has('tour', 'show me around', 'help me', 'جولة')) { const b = document.querySelector('.tour-btn'); speak('Let me show you around.'); if (b) setTimeout(function () { b.click(); }, 700); return; }
    if (has('what can', 'help', 'commands', 'مساعدة')) return speak('Try: open Pizza Roma, my cart, spin the wheel, dark mode, Arabic, or my orders.');
    if (role === 'customer') {
      if (has('birthday', 'عيد ميلاد') && document.body.classList.contains('role-customer')) return go('/customer?birthday=1', 'Happy birthday!');
      if (has('wheel', 'spin', 'surprise', 'decide', 'عجلة')) { const w = document.querySelector('.wheel-go'); if (w) { w.scrollIntoView({ block: 'center' }); speak('Spinning the wheel for you!'); setTimeout(function () { w.click(); }, 700); return; } return go('/customer?spin=1', 'Spinning the wheel for you!'); }
      if (has('cart', 'basket', 'سلة')) return go('/customer/cart', 'Here is your cart.');
      if (has('checkout', 'pay', 'ادفع')) return go('/customer/checkout', 'Let’s check out.');
      if (has('track', 'where is', 'my order', 'orders', 'طلبات', 'طلبي')) return go('/customer/orders', 'Here are your orders.');
      if (has('favorite', 'favourite', 'المفضلة')) return go('/customer/favorites', 'Your favourites.');
      if (has('voucher', 'coupon')) return go('/customer/checkout', 'Your vouchers are waiting at checkout.');
      if (has('home', 'الرئيسية')) return go('/customer', 'Going home.');
    }
    if (role === 'admin' && has('report')) return go('/admin/report', 'Opening the day report.');
    if (role === 'admin' && has('revenue', 'money')) return go('/admin/insights/revenue', 'Here is the revenue of a day.');
    if (role === 'admin' && has('rider')) return go('/admin/insights/riders', 'Here are the riders.');
    if (role === 'rider' && has('earn', 'money', 'performance')) return go('/rider/performance', 'Here are your earnings.');
    if (role === 'partner' && has('product', 'menu')) return go('/partner/products', 'Here are your products.');
    if (has('home', 'dashboard')) return go('/' + role, 'Going home.');
    loadItems().then(function (list) {
      const q = t.replace(/^(open|show|go to|find|search|search for|order|افتح|اعرض)\s+/, '').replace(/^the\s+/, '');
      let best = null, bs = 0;
      list.forEach(function (it) {
        const l = it.label.toLowerCase(); let sc = 0;
        if (l === q) sc = 5; else if (l.indexOf(q) === 0) sc = 4; else if (l.indexOf(q) >= 0) sc = 3;
        else { const words = q.split(/\s+/).filter(function (w) { return w.length > 2; }); const hit = words.filter(function (w) { return l.indexOf(w) >= 0; }).length; if (hit) sc = 1 + hit / Math.max(words.length, 1); }
        if (sc > bs) { bs = sc; best = it; }
      });
      if (best && bs >= 1.5) go(best.href, 'Opening ' + best.label + '.');
      else speak('Sorry, I did not catch that. Try: open Pizza Roma, or my cart.');
    });
  }
  let rec = null;
  fab.addEventListener('click', function () {
    if (fab.classList.contains('on')) { try { rec.stop(); } catch (_) {} return; }
    rec = new SR(); rec.lang = ar() ? 'ar-EG' : 'en-US'; rec.interimResults = true; rec.maxAlternatives = 1;
    bub.hidden = false; bub.classList.add('listening'); sayEl.textContent = ar() ? 'بسمعك… قول مثلاً: افتح بيتزا روما' : 'Listening… say “open Pizza Roma”'; heard.textContent = '';
    fab.classList.add('on'); if (window.LocoSfx) LocoSfx.play('pop');
    let final = '';
    rec.onresult = function (e) { const r = e.results[e.results.length - 1]; heard.textContent = '“' + r[0].transcript + '”'; if (r.isFinal) final = r[0].transcript; };
    rec.onerror = function (e) { bub.classList.remove('listening'); sayEl.textContent = e.error === 'not-allowed' ? 'Allow the microphone in the browser to use voice commands.' : 'I could not hear you. Press the microphone and try again.'; };
    rec.onend = function () { fab.classList.remove('on'); bub.classList.remove('listening'); if (final) act(final); setTimeout(function () { if (!bub.classList.contains('listening')) bub.hidden = true; }, 6000); };
    try { rec.start(); } catch (_) { fab.classList.remove('on'); }
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* "Spin the wheel" asked by voice from another page: spin as soon as the home page opens */
if (/[?&]spin=1/.test(location.search)) window.addEventListener('load', function () { const w = document.querySelector('.wheel-go'); if (w) { w.scrollIntoView({ block: 'center' }); setTimeout(function () { w.click(); }, 600); } });

/* Live map: "Read it to me" says where the order is, out loud */
try { (function () {
  const card = document.querySelector('.livemap-card'); if (!card || !('speechSynthesis' in window)) return;
  const tools = card.querySelector('.lm-tools'), say = card.querySelector('[data-lm-say]'); if (!tools || !say) return;
  const b = document.createElement('button'); b.type = 'button'; b.className = 'btn btn-sm lm-btn';
  b.innerHTML = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M11 5 6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/></svg>Read it to me';
  b.addEventListener('click', function () { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(say.textContent); u.lang = 'en-US'; speechSynthesis.speak(u); } catch (_) {} });
  tools.insertBefore(b, tools.firstChild);
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* LocoDel Care chat: shows the conversation, sends messages without reloading the page, and checks for
   new answers every 4 seconds (the other side sees yours just as fast). */
try { (function () {
  const box = document.querySelector('[data-chat]'); if (!box) return;
  const me = box.dataset.me, url = box.dataset.chat, body = box.querySelector('[data-chat-body]');
  const form = box.querySelector('[data-chat-form]'), ta = form.querySelector('textarea');
  let data = JSON.parse(box.querySelector('[data-chat-seed]').textContent || '{}'), count = 0;
  const esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  const time = function (ms) { const d = new Date(ms); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) + ', ' + d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }); };
  function draw(fresh) {
    const msgs = data.messages || [];
    let html = '', lastDay = '';
    msgs.forEach(function (m, i) {
      const day = new Date(m.at).toDateString();
      if (day !== lastDay) { html += '<div class="chat-day"><span>' + new Date(m.at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }) + '</span></div>'; lastDay = day; }
      const mine = m.from === me, kind = m.from === 'bot' ? 'bot' : (mine ? 'mine' : 'them');
      const isNew = fresh && i >= count;
      html += '<div class="msg ' + kind + (isNew ? ' pop' : '') + '"><div class="msg-b">' + (kind === 'them' || kind === 'bot' ? '<b class="msg-n">' + esc(m.name) + '</b>' : '') + esc(m.text).replace(/\n/g, '<br>') + '</div><small class="msg-t">' + time(m.at) + (mine && i === msgs.length - 1 ? ' · sent ✓' : '') + '</small></div>';
    });
    const atBottom = body.scrollHeight - body.scrollTop - body.clientHeight < 80;
    body.innerHTML = html;
    if (atBottom || !count || fresh) body.scrollTop = body.scrollHeight;
    if (fresh && msgs.length > count && count && msgs[msgs.length - 1].from !== me && window.LocoSfx) LocoSfx.play('chime');
    count = msgs.length;
    const st = box.querySelector('.chat-state');
    if (st && data.status) { st.className = 'chip ' + (data.status === 'resolved' ? 'st-active' : 'st-pending') + ' chat-state'; st.innerHTML = '<span class="dot"></span>' + (data.status === 'resolved' ? 'Solved' : 'Open'); }
  }
  draw(false);
  function poll() {
    if (document.hidden) return;
    fetch(url, { headers: { accept: 'application/json' }, credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) { if (d.ok) { const changed = d.messages.length !== count || d.status !== data.status; data = d; if (changed) draw(true); showTyping(); } }).catch(function () {});
  }
  const typingEl = box.querySelector('[data-chat-typing]');
  let fastUntil = 0, timer = null;
  function showTyping() { if (typingEl) typingEl.hidden = !data.typing; if (data.typing) body.scrollTop = body.scrollHeight; }
  function schedule() { clearTimeout(timer); timer = setTimeout(function () { poll(); schedule(); }, (data.typing || Date.now() < fastUntil) ? 1000 : 3500); }
  fastUntil = Date.now() + 8000; showTyping(); schedule();
  function send(text) {
    text = (text || '').trim(); if (!text) return;
    const btn = form.querySelector('.chat-go'); btn.disabled = true;
    fetch(url, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ text: text }) })
      .then(function (r) { return r.json(); }).then(function (d) { if (d.ok) { data = d; ta.value = ''; ta.style.height = ''; draw(true); showTyping(); fastUntil = Date.now() + 8000; schedule(); if (window.LocoSfx) LocoSfx.play('pop'); } })
      .catch(function () { form.submit(); }).finally(function () { btn.disabled = false; ta.focus(); });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); send(ta.value); });
  ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(ta.value); } });
  ta.addEventListener('input', function () { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 140) + 'px'; });
  box.querySelectorAll('[data-chat-quick]').forEach(function (b) { b.addEventListener('click', function () { send(b.dataset.chatQuick); }); });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Payment scene: after the checks pass, a short full-screen moment shows the payment happening
   (card slides into the reader, wallet counts down, or cash note for the rider), then the normal
   form is sent. It changes nothing in what the form sends. */
try { (function () {
  const co = document.getElementById('checkout-form'); if (!co) return;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const money = n => Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' EGP';
  co.addEventListener('submit', function (e) {
    if (e.defaultPrevented || co.dataset.paid) return;
    const m = (co.querySelector('input[name=payment_method]:checked') || {}).value;
    const tEl = document.getElementById('r-total'); const total = tEl ? Number(tEl.dataset.value) : 0;
    const wallet = Number(co.dataset.wallet || 0);
    if (!m || (m === 'Wallet' && wallet < total)) return;           // let the server explain the problem
    e.preventDefault(); co.dataset.paid = '1';
    const shops = document.querySelectorAll('.receipt .line:not(.sub):not(.total) > span:first-child > b').length || 1;
    const go = function () { HTMLFormElement.prototype.submit.call(co); };
    if (reduce) return go();
    let art = '', head = '';
    if (m === 'Card') {
      const c = document.querySelector('.ccard.on');
      art = '<div class="ps-reader"><div class="ps-slot"></div><div class="ps-screen">' + money(total) + '</div><div class="ps-keys">' + '<i></i>'.repeat(9) + '</div></div>' + (c ? '<div class="ps-card">' + c.outerHTML + '</div>' : '');
      head = 'Paying with your card';
    } else if (m === 'Wallet') {
      art = '<div class="ps-wallet"><div class="ps-wal-body"><span class="ps-wal-lbl">Wallet</span><b class="ps-count" data-from="' + wallet + '" data-to="' + (wallet - total) + '">' + money(wallet) + '</b></div>' + '<span class="ps-coin"></span>'.repeat(6) + '</div>';
      head = 'Paying from your wallet';
    } else {
      art = '<div class="ps-cash"><div class="ps-note"><span>LocoDel</span><b>' + money(total) + '</b><span>pay the rider</span></div><div class="ps-note n2"></div></div>';
      head = 'Cash on delivery';
    }
    const steps = m === 'Cash'
      ? ['Saving your order', 'Sending it to ' + shops + (shops > 1 ? ' shops' : ' shop'), 'Keep ' + money(total) + ' ready for the rider']
      : [m === 'Card' ? 'Reading your card' : 'Taking ' + money(total) + ' from your wallet', 'Sending it to ' + shops + (shops > 1 ? ' shops' : ' shop'), 'Getting riders ready'];
    const ov = document.createElement('div'); ov.className = 'pay-scene pm-' + m.toLowerCase(); ov.setAttribute('role', 'status'); ov.style.fontFamily = getComputedStyle(document.body).fontFamily;
    ov.innerHTML = '<div class="ps-stage">' + art + '</div><h2 class="ps-head">' + head + '</h2><ol class="ps-steps">' + steps.map(function (s) { return '<li><span class="ps-dot"></span>' + s + '</li>'; }).join('') + '</ol><div class="ps-bar"><i></i></div>';
    document.documentElement.appendChild(ov);
    requestAnimationFrame(function () { ov.classList.add('in'); });
    const lis = ov.querySelectorAll('.ps-steps li');
    lis.forEach(function (li, i) { setTimeout(function () { li.classList.add('doing'); }, 350 + i * 650); setTimeout(function () { li.classList.remove('doing'); li.classList.add('done'); if (window.LocoSfx) LocoSfx.play('tick'); }, 850 + i * 650); });
    const cnt = ov.querySelector('.ps-count');
    if (cnt) { const a = Number(cnt.dataset.from), b = Number(cnt.dataset.to), t0 = performance.now() + 300; (function step(now) { const k = Math.max(0, Math.min(1, (now - t0) / 1200)); cnt.textContent = money(a + (b - a) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(step); })(performance.now()); }
    setTimeout(function () { ov.classList.add('ok'); if (window.LocoSfx) LocoSfx.play('chime'); }, 350 + steps.length * 650);
    setTimeout(go, 700 + steps.length * 650);
  });
  window.addEventListener('pageshow', function (ev) { if (ev.persisted) { delete co.dataset.paid; document.querySelectorAll('.pay-scene').forEach(function (o) { o.remove(); }); } });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Review reply: tap a suggestion to put it in the box (the shop can still edit it). */
try { document.querySelectorAll('[data-rv-chip]').forEach(function (b) {
  b.addEventListener('click', function () { const ta = b.closest('form').querySelector('textarea'); ta.value = b.dataset.rvChip; ta.focus(); });
}); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* Printing the receipt: move it straight under <body> so no page wrapper, animation or transform can hide it */
try { (function () {
  const r = document.querySelector('.print-receipt'); if (!r) return;
  window.addEventListener('beforeprint', function () { document.body.appendChild(r); document.body.classList.add('printing-receipt'); });
  window.addEventListener('afterprint', function () { document.body.classList.remove('printing-receipt'); });
})(); } catch (e) { console.error('LocoDel feature skipped:', e); }

/* Cart: type the quantity by hand. Typing above 10 shows the "Sorry" message straight away;
   the new quantity is saved when you press Enter or click somewhere else. */
try { (function () {
  document.querySelectorAll('form[data-qty-set]').forEach(function (f) {
    const i = f.querySelector('input[name=quantity]'); const start = i.value;
    function send() { if (i.value === start || !i.value) return; if (f.requestSubmit) f.requestSubmit(); else f.submit(); }
    i.addEventListener('input', function () { i.value = i.value.replace(/[^0-9]/g, ''); i.dispatchEvent(new Event('blur')); });
    i.addEventListener('change', send);
    i.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); send(); } });
    i.addEventListener('focus', function () { i.select(); });
  });
})(); } catch (e) { console.error('LocoDel feature skipped:', e); }

/* Order together: friends' picks pop in live on the cart page (checked every 4 seconds). */
try { (function () {
  const box = document.querySelector('[data-together]'); if (!box) return;
  let count = box.querySelectorAll('.tg-pick').length;
  setInterval(function () {
    if (document.hidden) return;
    fetch(box.dataset.poll, { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
      if (d.picks.length > count) {
        if (window.LocoSfx) LocoSfx.play('chime');
        const a = document.activeElement; if (a && /INPUT|TEXTAREA/.test(a.tagName) && !a.readOnly) { count = d.picks.length; return; }
        sessionStorage.setItem('locodel-tg-scroll', '1'); location.reload();
      }
      count = d.picks.length;
    }).catch(function () {});
  }, 4000);
  if (sessionStorage.getItem('locodel-tg-scroll')) { sessionStorage.removeItem('locodel-tg-scroll'); box.scrollIntoView({ block: 'center' }); box.classList.add('tg-new'); }
})(); } catch (e) { console.error('LocoDel feature skipped:', e); }

/* Trip story: full-screen slides of the order's real moments (like Instagram stories).
   Tap the right side for next, the left side for back; each slide plays for 3.2 seconds. */
try { (function () {
  const btn = document.querySelector('[data-story-open]'), data = document.querySelector('[data-story]');
  if (!btn || !data) return;
  const story = JSON.parse(data.textContent || '[]');
  const ART = { placed: '🧾', assigned: '🛵', picked: '🥡', delivered: '🏠', cancelled: '↩️' };
  const BG = { placed: 'linear-gradient(160deg,#12163F,#2B3A8C)', assigned: 'linear-gradient(160deg,#E2521A,#B8400F)', picked: 'linear-gradient(160deg,#B07D0A,#F3C33C)', delivered: 'linear-gradient(160deg,#1F6B43,#2F8F5B)', cancelled: 'linear-gradient(160deg,#4b5694,#12163F)' };
  btn.addEventListener('click', function () {
    let i = 0, timer = null;
    const ov = document.createElement('div'); ov.className = 'trip-story'; ov.setAttribute('role', 'dialog'); ov.style.fontFamily = getComputedStyle(document.body).fontFamily;
    ov.innerHTML = '<div class="st-bars">' + story.map(function () { return '<i><b></b></i>'; }).join('') + '</div><button class="st-x" type="button" aria-label="Close">✕</button><div class="st-slide"></div><div class="st-tap st-l"></div><div class="st-tap st-r"></div>';
    document.documentElement.appendChild(ov);
    const slide = ov.querySelector('.st-slide'), bars = ov.querySelectorAll('.st-bars b');
    function close() { clearTimeout(timer); ov.remove(); }
    function show(n) {
      if (n >= story.length) return close();
      i = Math.max(0, n); const s = story[i];
      ov.style.background = BG[s.kind] || BG.placed;
      slide.innerHTML = '<div class="st-art">' + (ART[s.kind] || '✨') + '</div><div class="st-time">' + s.time + '</div><div class="st-date">' + s.date + '</div><h2>' + s.text.replace(/</g, '&lt;') + '</h2><p>' + s.sub.replace(/</g, '&lt;') + '</p><div class="st-step">' + (i + 1) + ' of ' + story.length + '</div>';
      bars.forEach(function (b, k) { b.style.transition = 'none'; b.style.width = k < i ? '100%' : '0'; });
      void bars[i].offsetWidth; bars[i].style.transition = 'width 3.2s linear'; bars[i].style.width = '100%';
      if (window.LocoSfx) LocoSfx.play(s.kind === 'delivered' ? 'yay' : 'tick');
      clearTimeout(timer); timer = setTimeout(function () { show(i + 1); }, 3200);
    }
    ov.querySelector('.st-x').addEventListener('click', close);
    ov.querySelector('.st-l').addEventListener('click', function () { show(i - 1); });
    ov.querySelector('.st-r').addEventListener('click', function () { show(i + 1); });
    document.addEventListener('keydown', function k(e) { if (!document.contains(ov)) return document.removeEventListener('keydown', k); if (e.key === 'Escape') close(); if (e.key === 'ArrowRight') show(i + 1); if (e.key === 'ArrowLeft') show(i - 1); });
    show(0);
  });
})(); } catch (e) { console.error('LocoDel feature skipped:', e); }

/* Scratch card: rub the gold foil with a finger or the mouse; once about half is gone, it opens fully. */
try { (function () {
  document.querySelectorAll('[data-scratch]').forEach(function (card) {
    const cv = card.querySelector('canvas'), key = 'locodel-scratch-' + card.dataset.scratch;
    let done = false; try { done = localStorage.getItem(key) === '1'; } catch (e) {}
    if (done) { card.classList.add('open'); cv.remove(); return; }
    const r = card.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    cv.width = r.width * dpr; cv.height = r.height * dpr;
    const c = cv.getContext('2d', { willReadFrequently: true }); c.scale(dpr, dpr);
    const g = c.createLinearGradient(0, 0, r.width, r.height); g.addColorStop(0, '#F3C33C'); g.addColorStop(.5, '#FFE7A0'); g.addColorStop(1, '#D9A821');
    c.fillStyle = g; c.fillRect(0, 0, r.width, r.height);
    c.fillStyle = 'rgba(18,22,63,.85)'; c.font = '800 16px ' + getComputedStyle(document.body).fontFamily; c.textAlign = 'center';
    c.fillText('✨ Scratch me ✨', r.width / 2, r.height / 2 + 6);
    c.globalCompositeOperation = 'destination-out';
    let down = false, n = 0, lastTick = 0;
    function at(e) { const b = cv.getBoundingClientRect(); const p = e.touches ? e.touches[0] : e; return [p.clientX - b.left, p.clientY - b.top]; }
    function rub(e) {
      if (!down || done) return; e.preventDefault();
      const p = at(e); c.beginPath(); c.arc(p[0], p[1], 18, 0, Math.PI * 2); c.fill();
      if (Date.now() - lastTick > 90 && window.LocoSfx) { LocoSfx.play('tick'); lastTick = Date.now(); }
      if (++n % 12 === 0) {
        const px = c.getImageData(0, 0, cv.width, cv.height).data; let clear = 0;
        for (let k = 3; k < px.length; k += 64) if (px[k] === 0) clear++;
        if (clear / (px.length / 64) > .4) { done = true; card.classList.add('open'); cv.classList.add('gone'); try { localStorage.setItem(key, '1'); } catch (e2) {} if (window.LocoSfx) LocoSfx.play('yay'); if (window.LocoFx) { const b = card.getBoundingClientRect(); LocoFx.burst(b.left + b.width / 2, b.top + b.height / 2, 40, 7); } }
      }
    }
    cv.addEventListener('pointerdown', function (e) { down = true; cv.setPointerCapture && cv.setPointerCapture(e.pointerId); rub(e); });
    cv.addEventListener('pointermove', rub); window.addEventListener('pointerup', function () { down = false; });
    cv.style.touchAction = 'none';
  });
})(); } catch (e) { console.error('LocoDel feature skipped:', e); }

/* Admin live wall: numbers count up, the zone map pulses with the orders on the way, refreshed every 10 seconds. */
try { (function () {
  const seed = document.querySelector('[data-ws-seed]'); if (!seed) return;
  let data = JSON.parse(seed.textContent), map = null, marks = [];
  const money = function (n) { return Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 }) + ' EGP'; };
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  const clock = document.querySelector('[data-ws-clock]');
  setInterval(function () { clock.textContent = new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }, 1000);
  function count(el, to, fmt) { const from = Number(el.dataset.v || 0); el.dataset.v = to; const t0 = performance.now(); (function st(t) { const k = Math.min(1, (t - t0) / 900); el.textContent = fmt(from + (to - from) * (1 - Math.pow(1 - k, 3))); if (k < 1) requestAnimationFrame(st); })(t0); }
  const W = function (k) { return document.querySelector('[data-ws="' + k + '"]'); };
  const ago = function (t) { const m = Math.max(0, Math.round((data.now - t) / 60000)); return m < 1 ? 'now' : m < 60 ? m + ' min' : Math.round(m / 60) + ' h'; };
  const KIND = { assigned: ['🛵', 'took the job'], order: ['🧾', 'ordered'], pickup: ['🛵', 'picked up'], delivered: ['🏠', 'delivered'], cancel: ['↩️', 'cancelled'], review: ['⭐', 'reviewed'] };
  function draw(prev) {
    const hl = data.health || {};
    count(W('revenue'), data.revenue, money); W('commission').textContent = money(data.commission) + ' commission';
    count(W('orders'), hl.orders_today || 0, function (v) { return Math.round(v); }); W('parts').textContent = data.parts + ' shop parts with sales';
    count(W('riders'), hl.available_riders || 0, function (v) { return Math.round(v); }); W('biz').textContent = (hl.active_businesses || 0) + ' active businesses';
    count(W('tickets'), data.tickets, function (v) { return Math.round(v); }); W('person').textContent = data.wantsPerson ? data.wantsPerson + ' want a person' : 'all calm';
    document.querySelector('[data-ws-feed]').innerHTML = (data.feed || []).map(function (f) { const k = KIND[f.kind] || ['•', f.kind]; return '<li><span class="wf-ic">' + k[0] + '</span><span><b>' + esc(f.who || '') + '</b> ' + k[1] + (f.shop ? ' · ' + esc(f.shop) : '') + ' <em>#' + f.order + ' · ' + esc(f.zone) + '</em></span><time>' + ago(f.at) + '</time></li>'; }).join('') || '<li class="muted">Quiet for now.</li>';
    document.querySelector('[data-ws-tix]').innerHTML = (data.latest || []).map(function (t) { return '<li class="' + (t.escalated ? 'esc' : '') + '"><b>#LD-' + t.id + ' ' + esc(t.who) + '</b><span>' + esc(t.topic) + (t.escalated ? ' · wants a person' : '') + '</span></li>'; }).join('') || '<li class="muted">No open tickets 🎉</li>';
    if (window.L) {
      if (!map) {
        map = L.map(document.querySelector('[data-ws-map]'), { zoomControl: false, attributionControl: false, scrollWheelZoom: false }).setView([30.03, 31.33], 11);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, className: 'lm-tiles' }).addTo(map);
      }
      marks.forEach(function (m) { m.remove(); }); marks = [];
      const pts = [];
      (data.zones || []).forEach(function (z) {
        if (z.lat == null) return; pts.push([z.lat, z.lng]);
        const n = z.parts_on_the_way || 0;
        marks.push(L.circleMarker([z.lat, z.lng], { radius: 14 + n * 6, color: '#F3C33C', weight: 3, fillColor: n ? '#E2521A' : '#2F8F5B', fillOpacity: .55, className: n ? 'ws-pulse' : '' }).addTo(map));
        marks.push(L.marker([z.lat, z.lng], { icon: L.divIcon({ className: 'ws-lbl', html: '<b>' + esc(z.zone_name) + '</b><span>' + n + ' on the way · ' + (z.riders_free || 0) + ' riders free</span>', iconSize: [170, 40], iconAnchor: [85, -14] }) }).addTo(map));
      });
      if (pts.length && !prev) map.fitBounds(pts, { padding: [60, 60] });
    }
    if (prev && data.tickets > prev.tickets && window.LocoSfx) LocoSfx.play('chime');
    if (prev && (data.health || {}).orders_today > (prev.health || {}).orders_today && window.LocoSfx) LocoSfx.play('order');
  }
  draw(null);
  setInterval(function () { fetch('/admin/wall.json', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) { const prev = data; data = d; draw(prev); }).catch(function () {}); }, 10000);
})(); } catch (e) { console.error('LocoDel feature skipped:', e); }

/* Ask the data: plain-words question -> answer + small bar chart, from /admin/ask */
try { (function () {
  const box = document.querySelector('[data-ask]'); if (!box) return;
  const form = box.querySelector('form'), out = box.querySelector('[data-ask-out]');
  const esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); };
  function ask(q) {
    form.q.value = q; out.hidden = false; out.querySelector('.ask-answer').textContent = 'Thinking…'; out.querySelector('.ask-chart').innerHTML = ''; out.querySelector('.ask-link').hidden = true;
    fetch('/admin/ask?q=' + encodeURIComponent(q), { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
      out.querySelector('.ask-answer').textContent = d.answer;
      if (d.chart && d.chart.values.length) {
        const mx = Math.max.apply(null, d.chart.values) || 1;
        out.querySelector('.ask-chart').innerHTML = d.chart.labels.map(function (l, i) { const v = d.chart.values[i]; return '<div class="ak-row"><span>' + esc(l) + '</span><i style="--w:' + (v / mx * 100).toFixed(0) + '%"></i><b>' + (Math.round(v * 100) / 100) + '</b></div>'; }).join('');
      }
      const a = out.querySelector('.ask-link'); if (d.link) { a.href = d.link; a.hidden = false; }
      if (window.LocoSfx) LocoSfx.play('pop');
    }).catch(function () { out.querySelector('.ask-answer').textContent = 'Could not reach the server. Try again.'; });
  }
  form.addEventListener('submit', function (e) { e.preventDefault(); if (form.q.value.trim()) ask(form.q.value.trim()); });
  box.querySelectorAll('[data-ask-q]').forEach(function (b) { b.addEventListener('click', function () { ask(b.dataset.askQ); }); });
})(); } catch (e) { console.error('LocoDel feature skipped:', e); }

/* Keyboard shortcuts: press ? anywhere for the sheet; single keys work when you are not typing. */
try { (function () {
  const KEYS = [['?', 'Show this sheet'], ['Ctrl / ⌘ + K', 'Quick search'], ['/', 'Quick search'], ['D', 'Dark mode on / off'], ['A', 'Arabic / English'], ['M', 'Sound on / off'], ['T', 'Replay the guided tour'], ['V', 'Voice commands (Hey LocoDel)'], ['S', 'Change the season theme'], ['H', 'Go to my home page'], ['P', 'Play the demo (it runs by itself)'], ['Esc', 'Close any window']];
  let sheet = null;
  function close() { if (sheet) { sheet.remove(); sheet = null; } }
  function open() {
    if (sheet) return close();
    sheet = document.createElement('div'); sheet.className = 'keys-sheet'; sheet.setAttribute('role', 'dialog'); sheet.style.fontFamily = getComputedStyle(document.body).fontFamily;
    sheet.innerHTML = '<div class="ks-card"><div class="ks-head"><b>⌨️ Keyboard shortcuts</b><button type="button" class="ks-x" aria-label="Close">✕</button></div><div class="ks-grid">' + KEYS.map(function (k) { return '<div class="ks-row"><span>' + k[0].split(' + ').map(function (x) { return '<kbd>' + x + '</kbd>'; }).join(' + ') + '</span><em>' + k[1] + '</em></div>'; }).join('') + '</div><p class="ks-foot">Season now: <b data-ks-season></b> · press <kbd>S</kbd> to change</p></div>';
    document.documentElement.appendChild(sheet);
    sheet.querySelector('[data-ks-season]').textContent = (window.LocoSeason && LocoSeason.label()) || 'None';
    sheet.addEventListener('click', function (e) { if (e.target === sheet || e.target.closest('.ks-x')) close(); });
    if (window.LocoSfx) LocoSfx.play('pop');
  }
  const click = function (sel) { const b = document.querySelector(sel); if (b) { b.click(); return true; } return false; };
  document.addEventListener('keydown', function (e) {
    const t = e.target || {}; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Escape') return close();
    if (e.key === '?') { e.preventDefault(); return open(); }
    const k = e.key.toLowerCase();
    if (k === 'd') click('[data-pref="theme"]');
    else if (k === 'a') click('[data-pref="lang"]');
    else if (k === 'm') click('[data-pref="sound"]');
    else if (k === 't') click('.tour-btn');
    else if (k === 'v') click('.hey');
    else if (k === 's' && window.LocoSeason) LocoSeason.next();
    else if (k === 'h') { const r = (document.body.className.match(/role-(\w+)/) || [])[1]; if (r) location.href = '/' + r; }
  });
})(); } catch (e) { console.error('LocoDel feature skipped:', e); }

/* Season themes: Christmas (15 Dec – 8 Jan, Coptic Christmas included) and Ramadan turn on by themselves.
   Press S, or open any page with ?theme=christmas / ramadan / none, to switch (remembered on this browser). */
try { window.LocoSeason = (function () {
  const RAMADAN = [['2027-02-07', '2027-03-09'], ['2028-01-27', '2028-02-26'], ['2029-01-15', '2029-02-14']];
  const LIST = ['auto', 'christmas', 'ramadan', 'none'];
  function auto() {
    const d = new Date(), md = (d.getMonth() + 1) * 100 + d.getDate(), iso = d.toISOString().slice(0, 10);
    if (RAMADAN.some(function (r) { return iso >= r[0] && iso <= r[1]; })) return 'ramadan';
    if (md >= 1215 || md <= 108) return 'christmas';
    return 'none';
  }
  let pick = 'auto';
  try { const q = (location.search.match(/[?&]theme=(\w+)/) || [])[1]; if (q && LIST.indexOf(q) >= 0) localStorage.setItem('locodel-season', q); pick = localStorage.getItem('locodel-season') || 'auto'; } catch (e) {}
  const now = function () { return pick === 'auto' ? auto() : pick; };
  function clear() { document.body.classList.remove('season-christmas', 'season-ramadan'); document.querySelectorAll('.season-deco, .season-chip, body > .xm-lights').forEach(function (n) { n.remove(); }); }
  function apply() {
    clear(); const s = now(); if (s === 'none' || document.body.classList.contains('kitchen-body') || document.body.classList.contains('wall-screen') || document.body.classList.contains('tg-body')) return;
    document.body.classList.add('season-' + s);
    const deco = document.createElement('div'); deco.className = 'season-deco'; deco.setAttribute('aria-hidden', 'true');
    if (s === 'christmas') {
      // the string of lights hangs at the very top of the page and scrolls away with it, so it never covers text
      let h = '<div class="xm-lights" aria-hidden="true">'; for (let i = 0; i < 28; i++) h += '<i style="--d:' + (i % 4) * .35 + 's"></i>'; h += '</div>';
      document.body.insertAdjacentHTML('beforeend', h); h = '';
      for (let i = 0; i < 22; i++) h += '<span class="xm-snow" style="left:' + ((i * 37) % 100) + '%;--t:' + (9 + (i % 7)) + 's;--d:-' + (i * 1.3) + 's;--s:' + (8 + (i % 4) * 4) + 'px">❄</span>';
      deco.innerHTML = h;
    } else {
      const lantern = '<svg viewBox="0 0 40 90"><line x1="20" y1="0" x2="20" y2="18" stroke="#F3C33C" stroke-width="1.5"/><path d="M14 18h12l3 8H11z" fill="#D9A821"/><path d="M11 26h18l4 30-4 14H11L7 56z" fill="#F3C33C" opacity=".9"/><path d="M15 30h10l2 24-2 10H15l-2-10z" fill="#FFF1C2"/><circle cx="20" cy="46" r="5" fill="#FDD87A"/><path d="M11 70h18l-3 8H14z" fill="#D9A821"/></svg>';
      deco.innerHTML = '<span class="rm-lan l1">' + lantern + '</span><span class="rm-lan l2">' + lantern + '</span><span class="rm-lan l3">' + lantern + '</span><span class="rm-moon">🌙</span>';
    }
    document.body.appendChild(deco);
    // the greeting shows once per visit, not on every page
    let greeted = false; try { greeted = sessionStorage.getItem('locodel-greet-' + s) === '1'; sessionStorage.setItem('locodel-greet-' + s, '1'); } catch (e) {}
    if (greeted) return;
    const chip = document.createElement('div'); chip.className = 'season-chip';
    chip.textContent = s === 'christmas' ? '🎄 Merry Christmas from LocoDel' : '🌙 Ramadan Kareem from LocoDel';
    document.body.appendChild(chip); setTimeout(function () { chip.classList.add('hide'); }, 5000);
  }
  function next() {
    pick = LIST[(LIST.indexOf(pick) + 1) % LIST.length];
    try { localStorage.setItem('locodel-season', pick); } catch (e) {}
    apply();
    const t = document.createElement('div'); t.className = 'season-chip'; t.textContent = 'Season theme: ' + label(); document.body.appendChild(t); setTimeout(function () { t.remove(); }, 2200);
  }
  function label() { const s = now(); return (pick === 'auto' ? 'Automatic (' : '') + ({ christmas: 'Christmas 🎄', ramadan: 'Ramadan 🌙', none: 'None' })[s] + (pick === 'auto' ? ')' : ''); }
  apply();
  return { next: next, label: label };
})(); } catch (e) { console.error('LocoDel feature skipped:', e); }

/* 22 Dec: shop menu like the delivery apps. Section tabs that follow you as you scroll, and a search inside this menu. */
try { (function () {
  const box = document.querySelector('[data-menu-tabs]'); if (!box) return;
  const heads = Array.prototype.slice.call(document.querySelectorAll('h3.menu-cat'));
  const tabs = Array.prototype.slice.call(box.querySelectorAll('.mt-cats a'));
  const q = box.querySelector('[data-menu-q]'), none = document.querySelector('[data-menu-none]');
  function mark(i) {
    tabs.forEach(function (t, k) { t.classList.toggle('on', k === i); });
    const t = tabs[i]; if (t && t.parentNode.scrollWidth > t.parentNode.clientWidth) t.parentNode.scrollTo({ left: t.offsetLeft - 40, behavior: 'smooth' });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function (e) {
      e.preventDefault(); const h = heads[i]; if (!h) return;
      window.scrollTo({ top: window.scrollY + h.getBoundingClientRect().top - box.offsetHeight - 16, behavior: 'smooth' }); mark(i);
    });
  });
  let busy = false;
  window.addEventListener('scroll', function () {
    if (busy || !tabs.length) return; busy = true;
    requestAnimationFrame(function () {
      busy = false; const line = box.getBoundingClientRect().bottom + Math.min(160, window.innerHeight * .25); let cur = 0;
      heads.forEach(function (h, i) { if (!h.hidden && h.getBoundingClientRect().top < line) cur = i; });
      if (!(tabs[cur] && tabs[cur].classList.contains('on'))) mark(cur);
    });
  }, { passive: true });
  if (q) q.addEventListener('input', function () {
    const w = q.value.trim().toLowerCase(); let shown = 0;
    heads.forEach(function (h) {
      let n = 0, el = h.nextElementSibling;
      while (el && !el.matches('h3.menu-cat')) {
        if (el.classList.contains('prod')) { const on = !w || el.textContent.toLowerCase().indexOf(w) >= 0; el.hidden = !on; if (on) n++; }
        el = el.nextElementSibling;
      }
      h.hidden = n === 0; shown += n;
    });
    if (none) none.hidden = shown > 0;
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }

/* 22 Dec: signature features. Each standout feature gets the LocoDel ribbon, a soft light that follows the mouse,
   and rises in gently when you scroll to it. Calm on purpose: no sound, no confetti. */
try { (function () {
  const SIG = '.wheel-sec, .usual, .rings, .jar-card, .podium-panel, .ask, .verdict, .together, .again';
  const els = Array.prototype.slice.call(document.querySelectorAll(SIG)).filter(function (e) { return !e.closest('.sig') && e.offsetParent !== null; });
  if (!els.length) return;
  const calm = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const io = !calm && 'IntersectionObserver' in window ? new IntersectionObserver(function (list) {
    list.forEach(function (en) { if (en.isIntersecting) { en.target.classList.add('sig-in'); io.unobserve(en.target); } });
  }, { threshold: .12 }) : null;
  els.forEach(function (e) {
    e.classList.add('sig');
    const tag = document.createElement('span'); tag.className = 'sig-tag'; tag.setAttribute('aria-hidden', 'true'); tag.textContent = '✦ LocoDel original';
    const glow = document.createElement('span'); glow.className = 'sig-glow'; glow.setAttribute('aria-hidden', 'true');
    e.appendChild(glow); e.appendChild(tag);
    e.addEventListener('pointermove', function (ev) { const r = e.getBoundingClientRect(); e.style.setProperty('--mx', (ev.clientX - r.left) + 'px'); e.style.setProperty('--my', (ev.clientY - r.top) + 'px'); });
    if (io && e.getBoundingClientRect().top > window.innerHeight) { e.classList.add('sig-wait'); io.observe(e); }
  });
})(); } catch (e) { console.error("LocoDel feature skipped:", e); }
