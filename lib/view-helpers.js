/* Small helpers available in every page template. */
const fs = require('fs');
const path = require('path');

const ICON_DIR = path.join(__dirname, '..', 'node_modules', 'lucide-static', 'icons');
const iconCache = {};

function icon(name, cls = '') {
  if (!iconCache[name]) {
    let svg = '';
    try { svg = fs.readFileSync(path.join(ICON_DIR, `${name}.svg`), 'utf8'); } catch (_) { svg = ''; }
    svg = svg.replace(/<!--[\s\S]*?-->/, '').replace(/\s*width="24"\s*height="24"/, '')
      .replace(/class="[^"]*"/, 'class="ic __CLS__" aria-hidden="true" focusable="false"')
      .replace(/\n\s*/g, ' ').trim();
    iconCache[name] = svg;
  }
  return iconCache[name].replace('__CLS__', cls);
}

const pad = n => String(n).padStart(2, '0');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/* DB dates arrive as "wall clock in UTC" (see db.js), so always read them with getUTC*. */
function toDate(v) {
  if (v == null || v === '') return null;
  const d = v instanceof Date ? v : new Date(v);
  return isNaN(d) ? null : d;
}
function fmtDate(v) {
  const d = toDate(v); if (!d) return '—';
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}
function fmtTime(v) {
  const d = toDate(v); if (!d) return '—';
  let h = d.getUTCHours(); const m = pad(d.getUTCMinutes());
  const ap = h >= 12 ? 'PM' : 'AM'; h = h % 12 || 12;
  return `${h}:${m} ${ap}`;
}
function fmtDateTime(v) {
  const d = toDate(v); if (!d) return '—';
  return `${fmtDate(d)}, ${fmtTime(d)}`;
}
function isoDate(v) {
  const d = toDate(v); if (!d) return '';
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
}
function hhmm(v) {
  const d = toDate(v); if (!d) return '';
  return `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
}
function hours(open, close) {
  if (hhmm(open) === hhmm(close)) return 'Open 24 hours';
  return `${fmtTime(open)} – ${fmtTime(close)}`;
}
function money(n) {
  if (n == null || n === '') return '—';
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' EGP';
}
function num(n, digits = 0) {
  if (n == null || n === '') return '—';
  return Number(n).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function stars(avg) {
  if (avg == null) return '';
  const v = Math.max(0, Math.min(5, Number(avg)));
  const tier = Math.max(1, Math.round(v));
  let s = '';
  for (let i = 1; i <= 5; i++) {
    const fill = Math.round(Math.max(0, Math.min(1, v - (i - 1))) * 100);
    s += `<span class="st" style="--f:${fill}%;--i:${i - 1}">★</span>`;
  }
  return `<span class="stars r${tier}" role="img" aria-label="${v.toFixed(1)} out of 5">${s}</span>`;
}
function initials(name) {
  return String(name || '?').split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0].toUpperCase()).join('');
}
function statusClass(s) {
  return 'st-' + String(s || '').toLowerCase().replace(/\s+/g, '-');
}
/* "Now" as wall-clock-in-UTC, so it compares with DB times. */
function naiveNow() {
  const d = new Date();
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()));
}
function todayIso() { return isoDate(naiveNow()); }
function minutesBetween(a, b) { return Math.round((toDate(b) - toDate(a)) / 60000); }
function duration(min) {
  if (min == null || isNaN(min)) return '—';
  min = Math.round(min);
  if (Math.abs(min) < 60) return `${min} min`;
  if (Math.abs(min) >= 2880) return `${Math.round(Math.abs(min) / 1440)} days`;
  if (Math.abs(min) >= 1440) return 'over a day';
  const h = Math.floor(Math.abs(min) / 60), m = Math.abs(min) % 60;
  return `${min < 0 ? '-' : ''}${h} h${m ? ` ${m} min` : ''}`;
}
function plural(n, word, many) { return `${n} ${Number(n) === 1 ? word : (many || word + 's')}`; }

module.exports = {
  icon, fmtDate, fmtTime, fmtDateTime, isoDate, hhmm, hours, money, num, stars, initials,
  statusClass, naiveNow, todayIso, minutesBetween, duration, plural, toDate
};
