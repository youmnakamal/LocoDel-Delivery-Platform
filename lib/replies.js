/* Shop answers to customer reviews. The course database keeps the review itself (Feedback table);
   the shop's answer is saved here in data/replies.json, keyed by feedback_id, so the SQL is not changed. */
const fs = require('fs');
const path = require('path');
const FILE = path.join(__dirname, '..', 'data', 'replies.json');
let cache = null;
function load() { if (cache) return cache; try { cache = JSON.parse(fs.readFileSync(FILE, 'utf8')) || {}; } catch (_) { cache = {}; } return cache; }
function save() { try { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE + '.tmp', JSON.stringify(cache, null, 1)); fs.renameSync(FILE + '.tmp', FILE); } catch (e) { console.error('  Could not save the review reply: ' + e.message); } }
function get(feedbackId) { return load()[String(feedbackId)] || null; }
function set(feedbackId, businessId, by, text) {
  const body = String(text || '').trim().slice(0, 600);
  const db = load();
  if (!body) delete db[String(feedbackId)];
  else db[String(feedbackId)] = { business_id: businessId, by, text: body, at: Date.now() };
  save();
  return db[String(feedbackId)] || null;
}
module.exports = { get, set };
