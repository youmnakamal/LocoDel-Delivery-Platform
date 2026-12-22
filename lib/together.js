/* "Order together": a customer shares a link; friends open it on their phones (no account needed),
   choose dishes from the shops near the customer, and their picks show up live on the customer's cart page.
   Only the customer can put a pick into the real cart (Add_To_Cart). Saved in data/together.json. */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const FILE = path.join(__dirname, '..', 'data', 'together.json');
let cache = null;
function load() { if (cache) return cache; try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch (_) { cache = {}; } return cache; }
function save() { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(cache, null, 1)); fs.renameSync(FILE + '.tmp', FILE); } catch (e) { console.error('  Could not save the group order: ' + e.message); } }
function forCustomer(customerId, name) {
  const db = load();
  let token = Object.keys(db).find(k => db[k].customer_id === customerId);
  if (!token) { token = crypto.randomBytes(5).toString('hex'); db[token] = { customer_id: customerId, name, created: Date.now(), picks: [] }; save(); }
  return Object.assign({ token }, db[token]);
}
function get(token) { const g = load()[token]; return g ? Object.assign({ token }, g) : null; }
function addPick(token, pick) { const g = load()[token]; if (!g) return null; g.picks.push(Object.assign({ id: crypto.randomBytes(4).toString('hex'), at: Date.now() }, pick)); g.picks = g.picks.slice(-40); save(); return g; }
function removePick(token, id) { const g = load()[token]; if (!g) return; g.picks = g.picks.filter(p => p.id !== id); save(); }
function lanUrl(port) {
  const nets = require('os').networkInterfaces();
  for (const k of Object.keys(nets)) for (const n of nets[k] || []) if (n.family === 'IPv4' && !n.internal) return `http://${n.address}:${port}`;
  return `http://localhost:${port}`;
}
module.exports = { forCustomer, get, addPick, removePick, lanUrl };
