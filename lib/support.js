/* Customer support chat (LocoDel Care).
   Conversations are saved in data/support.json next to the website, so the course database is not
   changed at all. A customer opens a ticket about one of their orders; any admin answers it from the
   Support inbox. Both sides see new messages within a few seconds. */
const fs = require('fs');
const path = require('path');

const DIR = path.join(__dirname, '..', 'data');
const FILE = path.join(DIR, 'support.json');

const TOPICS = {
  late: { label: 'My order is late', ic: 'clock-alert' },
  missing: { label: 'Something is missing', ic: 'package-x' },
  wrong: { label: 'Wrong or damaged item', ic: 'badge-alert' },
  payment: { label: 'Payment or refund', ic: 'wallet' },
  rider: { label: 'About the rider', ic: 'bike' },
  other: { label: 'Something else', ic: 'message-circle-heart' }
};

// What LocoDel Care answers straight away, before a person replies
const FIRST_REPLY = {
  late: 'Sorry your order is taking longer than expected. We have flagged it to the shop and the rider, and an agent will update you here shortly.',
  missing: 'Sorry something is missing. Please tell us which item, and an agent will sort it out with the shop.',
  wrong: 'Sorry about that. Tell us what was wrong (and how), and an agent will make it right.',
  payment: 'We are checking the payment of this order now. Refunds of cancelled parts go back to your wallet automatically, except cash orders.',
  rider: 'Thanks for telling us. An agent will read your message and follow up with the rider’s team.',
  other: 'Thanks for reaching out. An agent will answer you here shortly.'
};

let cache = null;
function load() {
  if (cache) return cache;
  try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (_) { cache = { next: 1001, tickets: [] }; }
  if (!Array.isArray(cache.tickets)) cache = { next: 1001, tickets: [] };
  return cache;
}
function save() {
  try { fs.mkdirSync(DIR, { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(cache, (k, v) => k === 'typing_until' ? undefined : v, 1)); fs.renameSync(FILE + '.tmp', FILE); }
  catch (e) { console.error('  Could not save the support chat: ' + e.message); }
}
const clean = s => String(s == null ? '' : s).replace(/\s+$/g, '').slice(0, 1000);

function create({ order_id, customer_id, customer_name, zone, topic, text }) {
  const db = load();
  const t = TOPICS[topic] ? topic : 'other';
  const now = Date.now();
  const ticket = {
    id: db.next++, order_id, customer_id, customer_name, zone, topic: t, status: 'open',
    created: now, updated: now, unread_admin: 1, unread_customer: 1, rating: null,
    messages: []
  };
  if (clean(text)) ticket.messages.push({ from: 'customer', name: customer_name, text: clean(text), at: now });
  ticket.messages.push({ from: 'bot', name: 'LocoDel Care', text: `Ticket #LD-${ticket.id} is open ✓ I am checking your order now…`, at: now + 1 });
  db.tickets.unshift(ticket);
  save();
  return ticket;
}
function get(id) { return load().tickets.find(t => t.id === Number(id)) || null; }
function forCustomer(customerId) { return load().tickets.filter(t => t.customer_id === customerId); }
function all() { return load().tickets; }
function openCount() { return load().tickets.filter(t => t.status === 'open' && t.unread_admin).length; }

function add(ticket, from, name, text) {
  const body = clean(text);
  if (!body) return null;
  const m = { from, name, text: body, at: Date.now() };
  ticket.messages.push(m);
  ticket.updated = m.at;
  if (from === 'customer') { ticket.unread_admin = (ticket.unread_admin || 0) + 1; if (ticket.status === 'resolved') ticket.status = 'open'; }
  else { ticket.unread_customer = (ticket.unread_customer || 0) + 1; if (from === 'admin') ticket.escalated = false; }
  save();
  return m;
}
function setStatus(ticket, status, by) {
  ticket.status = status === 'resolved' ? 'resolved' : 'open';
  ticket.updated = Date.now();
  ticket.messages.push({ from: 'bot', name: 'LocoDel Care', text: ticket.status === 'resolved'
    ? `${by || 'Our team'} marked this ticket as solved. If anything is still wrong, just write here and it opens again.`
    : 'This ticket was opened again.', at: Date.now() });
  ticket.unread_customer = (ticket.unread_customer || 0) + 1;
  save();
}
// "LocoDel Care is typing…" for ms milliseconds (kept in memory only)
function typing(ticket, ms) { ticket.typing_until = ms ? Date.now() + ms : 0; }
function rate(ticket, stars) { const n = Number(stars); if (n >= 1 && n <= 5) { ticket.rating = n; save(); } }
function seen(ticket, who) { if (who === 'admin') ticket.unread_admin = 0; else ticket.unread_customer = 0; save(); }

module.exports = { TOPICS, create, get, forCustomer, all, openCount, add, setStatus, rate, seen, typing };
