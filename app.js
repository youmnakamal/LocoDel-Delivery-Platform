/*
 * LocoDel – Local Business Delivery and Fulfillment Management System
 * Databases I – Milestone 3 – Team 56
 *
 * Start with:  npm install   then   npm start   and open http://localhost:5056
 */
const path = require('path');
const fs = require('fs');
const express = require('express');
const session = require('express-session');
const cfg = require('./config');
const db = require('./db');
const helpers = require('./lib/view-helpers');
const { message, DB_ERROR } = require('./messages');

const app = express();
const VERSION = '22-Dec-final-6';
app.locals.VERSION = VERSION;
app.locals.ASSET = Date.now().toString(36);   // new file names for CSS/JS on every start, so no browser keeps an old copy
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.locals.replyOf = require('./lib/replies').get;   // shop answers to reviews, used by views/partials/review.ejs
app.use(express.urlencoded({ extended: false }));
app.use(express.json());
// Photos, icons and fonts never change while the site runs: let the browser keep them for a day (faster pages, also in the app window)
app.use('/public/img', express.static(path.join(__dirname, 'public', 'img'), { maxAge: '1d' }));
app.use('/public/shops', express.static(path.join(__dirname, 'public', 'shops'), { maxAge: '1d' }));
app.use('/public/app', express.static(path.join(__dirname, 'public', 'app'), { maxAge: '1d' }));
app.use('/public', express.static(path.join(__dirname, 'public')));
// Install as an app: the manifest and the app worker must be served from the root of the site
app.get('/manifest.webmanifest', (req, res) => res.type('application/manifest+json').sendFile(path.join(__dirname, 'public', 'app', 'manifest.webmanifest')));
app.get('/sw.js', (req, res) => { res.set('Service-Worker-Allowed', '/'); res.type('application/javascript').sendFile(path.join(__dirname, 'public', 'app', 'sw.js')); });
app.use('/vendor/chart.js', express.static(path.join(__dirname, 'node_modules', 'chart.js', 'dist')));
app.use('/vendor/display', express.static(path.join(__dirname, 'node_modules', '@fontsource-variable', 'bricolage-grotesque', 'files'), { maxAge: '7d' }));
app.use('/vendor/font', express.static(path.join(__dirname, 'node_modules', '@fontsource-variable', 'plus-jakarta-sans', 'files'), { maxAge: '7d' }));

app.use(session({
  secret: cfg.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 8 }
}));

// Pages are never cached, so "Back" after "Log out" cannot show a signed-in page.
app.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  res.locals.h = helpers;
  res.locals.icon = helpers.icon;
  res.locals.photos = require('./lib/photos');
  res.locals.user = req.session.user || null;
  res.locals.flash = req.session.flash || [];
  res.locals.old = req.session.old || {};
  res.locals.path = req.path;
  res.locals.dbInfo = db.info();
  delete req.session.flash;
  delete req.session.old;

  // Shows the result of an action on the next page (requirement 3.1.a).
  req.notify = (action, rc, ctx) => {
    const m = { ...message(action, rc, ctx), action };
    (req.session.flash = req.session.flash || []).push(m);
    return m;
  };
  req.say = (type, title, fix = '', action = '') => (req.session.flash = req.session.flash || []).push({ type, title, fix, action });
  // Keeps what the user typed when a form must be corrected (never the passwords or card numbers).
  req.keep = body => {
    const copy = { ...body };
    for (const k of Object.keys(copy)) if (/password|card_no/i.test(k)) delete copy[k];
    req.session.old = copy;
  };
  next();
});

app.use('/', require('./routes/auth'));
app.use('/', require('./routes/palette'));
app.use('/', require('./routes/together'));
app.use('/admin', require('./routes/admin'));
app.use('/partner', require('./routes/partner'));
app.use('/rider', require('./routes/rider'));
app.use('/customer', require('./routes/customer'));

app.use((req, res) => {
  res.status(404).render('error', { title: 'Page not found', notFound: true, heading: 'This street isn\'t on our map… yet.', detail: 'The page you are looking for does not exist. Our rider looked everywhere.' });
});

// Any unexpected database problem: friendly message, never the raw SQL error.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error('[error]', req.method, req.originalUrl, '\n', err);
  if (req.method === 'POST' || req.xhr || req.get('accept') === 'application/json') {
    if (req.get('accept') === 'application/json') return res.status(500).json({ ok: false, ...DB_ERROR });
    (req.session.flash = req.session.flash || []).push(DB_ERROR);
    const back = req.get('Referer') || '/';
    return res.redirect(back);
  }
  res.status(500).render('error', { title: 'Something went wrong', heading: DB_ERROR.title, detail: DB_ERROR.fix });
});

/* Creates our read-only page helpers (Team_56.sql) if they are not in the database yet. */
async function ensureHelpers() {
  // Up to date only when the newest helpers are there (t56_ActivityFeed, t56_MyUsual, t56_MyBirthday, t56_RiderContact)
  const exists = await db.scalar("CASE WHEN OBJECT_ID('dbo.t56_ZonePulse') IS NOT NULL AND OBJECT_ID('dbo.t56_ActivityFeed') IS NOT NULL AND OBJECT_ID('dbo.t56_MyUsual') IS NOT NULL AND OBJECT_ID('dbo.t56_MyBirthday') IS NOT NULL AND OBJECT_ID('dbo.t56_RiderContact') IS NOT NULL AND OBJECT_ID('dbo.t56_BusinessOrderTimes') IS NOT NULL THEN 1 ELSE 0 END");
  if (exists) return false;
  const text = fs.readFileSync(path.join(__dirname, 'Team_56.sql'), 'utf8');
  const batches = text.split(/^\s*GO\s*$/im).map(b => b.trim()).filter(b => b && !/^USE\s/i.test(b));
  for (const b of batches) {
    const body = b.replace(/^\/\*[\s\S]*?\*\/\s*/, '').trim();
    if (!body || /^USE\s/i.test(body)) continue;
    await db.query(body);
  }
  return true;
}

(async () => {
  console.log('\n  LocoDel – VERSION ' + VERSION + ' (self-playing demo, smooth pages)');
  console.log('  Connecting to SQL Server...');
  try {
    const info = await db.init();
    console.log(`  Connected to ${info.database} on ${info.server} (${info.auth}).`);
    if (await ensureHelpers()) console.log('  Created the Team 56 page helpers (Team_56.sql).');
  } catch (e) {
    const msg = String(e.message || e);
    console.error('\n  Could not connect to the database.\n  ' + msg.replace(/\n/g, '\n  '));
    if (/timeout|HYT00|1222|lock request/i.test(msg)) {
      const blockers = await db.whoBlocks();
      console.error('\n  SQL Server answered, but the database is busy: another program has an unfinished');
      console.error('  transaction that is holding the tables (usually an SSMS or Visual Studio query window,');
      console.error('  or an old copy of this website still running in another black window).');
      if (blockers && blockers.length) {
        console.error('\n  Holding the database right now:');
        blockers.forEach(b => console.error(`    session ${b.session_id}: ${b.program_name || 'unknown program'} (${b.login_name}${b.db ? ', ' + b.db : ''})`));
        console.error('\n  Close that program (or its query window), or in SSMS run:  KILL <session number>');
      }
      console.error('  Quickest fix: open "Services", right-click "SQL Server (SQLEXPRESS)" and choose Restart,');
      console.error('  then run start.bat again.\n');
      process.exit(1);
    }
    console.error('\n  Check that SQL Server is running and that the database script and seed_data.sql were run.');
    console.error('  You can set the server and database by hand in config.js.\n');
    process.exit(1);
  }
  app.listen(cfg.PORT, () => {
    console.log(`\n  Open http://localhost:${cfg.PORT} in your browser.`);
    // Addresses other devices on the same Wi-Fi (an iPad or a phone) can use
    const nets = require('os').networkInterfaces();
    const ips = Object.values(nets).flat().filter(n => n && n.family === 'IPv4' && !n.internal).map(n => n.address);
    if (ips.length) console.log('  On an iPad or phone on the same Wi-Fi: ' + ips.map(ip => `http://${ip}:${cfg.PORT}`).join('  or  '));
    console.log('');
    if (process.platform === 'win32' && process.env.LOCALDEL_OPEN) {
      require('child_process').exec(`start "" http://localhost:${cfg.PORT}`);
    } else if (process.platform === 'darwin' && process.env.LOCALDEL_OPEN) {
      require('child_process').exec(`open http://localhost:${cfg.PORT}`);
    }
  });
})();

module.exports = app;
