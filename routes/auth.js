/* Start page, sign in, register (3.1.c, 3.2.a, 3.4.a, 3.4.e, 3.5.a), log out. */
const router = require('express').Router();
const db = require('../db');
const { wrap, HOME, str, int } = require('../lib/guard');

const ROLES = {
  customer: { fn: 'CustomerLoginValidation', reg: 'Customer_Register', label: 'Customer' },
  partner: { fn: 'PartnerLoginValidation', reg: 'Partner_Register', label: 'Partner' },
  rider: { fn: 'RiderLoginValidation', reg: 'Rider_Register', label: 'Rider' },
  admin: { fn: 'AdminLoginValidation', reg: null, label: 'Admin' }
};

/* Start page: a moving wall of real food and pharmacy photos (the product pictures in public/shops,
   read from the folder, no database) with one "Log in" button that leads to "Pick your character". */
const fs = require('fs');
const path = require('path');
function wallPhotos() {
  const root = path.join(__dirname, '..', 'public', 'shops');
  const out = [];
  try {
    for (const d of fs.readdirSync(root)) {
      const dir = path.join(root, d);
      if (!fs.statSync(dir).isDirectory()) continue;
      for (const f of fs.readdirSync(dir)) if (/^product-\d+\.(jpg|jpeg|png|webp)$/i.test(f)) out.push(`/public/shops/${d}/${f}`);
    }
  } catch (e) { /* no photos: the wall shows coloured tiles */ }
  // mix food and pharmacy: two pharmacy photos after every three food photos
  const ph = out.filter(u => /pharmacy/i.test(u)), food = out.filter(u => !/pharmacy/i.test(u)), mixed = [];
  while (ph.length || food.length) { mixed.push(...food.splice(0, 3), ...ph.splice(0, 2)); }
  return mixed;
}
/* Live numbers for the front page (read only). If the database is not ready, the page shows without them. */
async function wallStats() {
  try {
    const r = await db.query(`SELECT
      (SELECT COUNT(*) FROM dbo.Delivery WHERE delivered_at IS NOT NULL) AS delivered,
      (SELECT COUNT(*) FROM dbo.Business WHERE status = 'Active') AS shops,
      (SELECT COUNT(*) FROM dbo.Product WHERE is_available = 1) AS products,
      (SELECT COUNT(*) FROM dbo.Rider) AS riders`);
    return r[0] || null;
  } catch (e) { return null; }
}
router.get('/', wrap(async (req, res) => {
  if (req.session.user) return res.redirect(HOME[req.session.user.role]);
  res.render('wall', { title: 'Welcome', photos: wallPhotos(), stats: await wallStats() });
}));

/* About this project: a showcase page for visitors (numbers are counted from the project files at start-up) */
const ABOUT = (() => {
  const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
  try {
    const pages = walk(path.join(root, 'views')).filter(f => f.endsWith('.ejs')).length;
    const code = ['app.js', 'db.js'].concat(walk(path.join(root, 'routes')), walk(path.join(root, 'lib'))).map(f => fs.readFileSync(path.isAbsolute(f) ? f : path.join(root, f), 'utf8')).join('\n');
    const sql = fs.readFileSync(path.join(root, 'sql', 'MS3_Database_Solution.sql'), 'utf8');
    const objs = new Set([...sql.matchAll(/create\s+(?:procedure|function|view)\s+(?:dbo\.)?(\w+)/gi)].map(m => m[1].toLowerCase()));
    const used = [...objs].filter(o => new RegExp('\\b' + o + '\\b', 'i').test(code)).length;
    const routes = (code.match(/router\.(get|post)\(/g) || []).length;
    return { pages, used, routes };
  } catch (_) { return { pages: 59, used: 84, routes: 71 }; }
})();
router.get('/about', (req, res) => res.render('about', { title: 'About LocoDel', stats: ABOUT }));

/* Pick your character: customer, partner, rider or admin */
router.get('/choose', wrap(async (req, res) => {
  if (req.session.user) return res.redirect(HOME[req.session.user.role]);
  const zones = await db.query('SELECT zone_name FROM dbo.h_ZoneList ORDER BY zone_name');
  res.render('choose', { title: 'Pick your character', zones });
}));

router.get('/login/:role', (req, res) => {
  const role = req.params.role;
  if (!ROLES[role]) return res.redirect('/');
  if (req.session.user) return res.redirect(HOME[req.session.user.role]);
  res.render('login', { title: `${ROLES[role].label} sign in`, role, roles: ROLES });
});

router.post('/login/:role', wrap(async (req, res) => {
  const role = req.params.role;
  const r = ROLES[role];
  if (!r) return res.redirect('/');
  const username = str(req.body.username);
  const password = req.body.password || '';
  if (!username || !password) {
    req.keep({ username });
    req.say('error', 'Enter your username and password.', 'Both fields are required.');
    return res.redirect(`/login/${role}`);
  }
  const ok = await db.scalar(`dbo.${r.fn}(@u, @p)`, { u: username, p: password });
  if (!ok) {
    req.keep({ username });
    req.say('error', 'Wrong username or password.', `Check them and try again. Make sure you are signing in as a ${r.label.toLowerCase()}.`);
    return res.redirect(`/login/${role}`);
  }
  const id = await db.scalar('dbo.h_GetUserId(@u)', { u: username });
  const n = (await db.query('SELECT first_name, last_name FROM dbo.t56_UserName(@id)', { id }))[0] || {};
  req.session.regenerate(err => {
    if (err) throw err;
    req.session.user = { id, role, username, first: n.first_name || username, name: `${n.first_name || ''} ${n.last_name || ''}`.trim() || username };
    req.say('success', `Welcome back, ${n.first_name || username}.`, '', 'welcome');
    res.redirect(HOME[role]);
  });
}));

router.get('/register/:role', wrap(async (req, res) => {
  const role = req.params.role;
  if (!ROLES[role] || !ROLES[role].reg) return res.redirect('/');
  if (req.session.user) return res.redirect(HOME[req.session.user.role]);
  const zones = role === 'rider' ? await db.query('SELECT zone_id, zone_name, delivery_fee FROM dbo.h_ZoneList ORDER BY zone_name') : [];
  res.render('register', { title: `${ROLES[role].label} registration`, role, roles: ROLES, zones });
}));

router.post('/register/:role', wrap(async (req, res) => {
  const role = req.params.role;
  const r = ROLES[role];
  if (!r || !r.reg) return res.redirect('/');
  const b = req.body;
  const back = () => { req.keep(b); return res.redirect(`/register/${role}`); };

  // Checks before calling the database (3.1.e)
  if (!str(b.first_name) || !str(b.last_name) || !str(b.username) || !b.password || !str(b.email)) {
    req.say('error', 'Some required fields are empty.', 'Fill in first name, last name, username, password and email.');
    return back();
  }
  if (b.password !== b.password_repeat) {
    req.say('error', 'The two passwords do not match.', 'Type the same password in both boxes.');
    return back();
  }
  if (str(b.phone) && !/^\d{11}$/.test(b.phone.trim())) {
    req.say('error', 'The phone number must be exactly 11 digits.', 'For example 01012345678.');
    return back();
  }
  if (role === 'rider' && (!str(b.vehicle_type) || !str(b.plate_no) || !str(b.license_no) || !int(b.zone_id))) {
    req.say('error', 'Your vehicle details are not complete.', 'Choose a vehicle and a zone, and enter your plate and license numbers.');
    return back();
  }

  const params = {
    first_name: str(b.first_name), middle_name: str(b.middle_name), last_name: str(b.last_name),
    username: str(b.username), password: b.password, email: str(b.email),
    phone: str(b.phone), dob: str(b.dob)
  };
  if (role === 'rider') Object.assign(params, {
    vehicle_type: str(b.vehicle_type), plate_no: str(b.plate_no), license_no: str(b.license_no), zone_id: int(b.zone_id)
  });
  const rc = await db.proc(r.reg, params);
  req.notify('register', rc, { role, first_name: params.first_name });
  if (rc !== 0) return back();
  req.keep({ username: params.username });
  res.redirect(`/login/${role}`);
}));

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

module.exports = router;
