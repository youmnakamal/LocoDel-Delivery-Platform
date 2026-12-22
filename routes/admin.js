/* Admin component (3.2 accounts and governance, 3.3 zones and platform insights). */
const router = require('express').Router();
const db = require('../db');
const { requireRole, wrap, int, dec, str } = require('../lib/guard');
const { todayIso, isoDate } = require('../lib/view-helpers');
const h = require('../lib/view-helpers');
const support = require('../lib/support');

router.use(requireRole('admin'));

// Who is signed in: name, role and zone (3.2.a). Super-Admin-only items are hidden for Zone Admins.
router.use(wrap(async (req, res, next) => {
  const me = (await db.query('SELECT * FROM dbo.h_AdminProfile(@id)', { id: req.session.user.id }))[0];
  if (!me) { req.session.destroy(() => res.redirect('/')); return; }
  req.admin = me;
  req.isSuper = me.role === 'Super Admin';
  res.locals.admin = me;
  res.locals.isSuper = req.isSuper;
  res.locals.pendingCount = (await db.query('SELECT COUNT(*) AS n FROM dbo.PendingBusinessApprovals'))[0].n;
  res.locals.supportCount = support.openCount();
  next();
}));

const superOnly = (req, res, next) => {
  if (req.isSuper) return next();
  req.say('error', 'Only a Super Admin can open this page.', 'You were taken back to your dashboard.');
  res.redirect('/admin');
};

async function dateRange(q) {
  const r = (await db.query('SELECT first_order_date, last_order_date FROM dbo.t56_OrderDateRange'))[0] || {};
  const from = q.from || isoDate(r.first_order_date) || todayIso();
  const to = q.to || todayIso();
  return { from, to, first: isoDate(r.first_order_date), last: isoDate(r.last_order_date) };
}

/* ---------------- Live wall: one full-screen page for a big monitor (refreshes every 10 s) ---------------- */
async function wallData(req) {
  const today = todayIso();
  const health = (await db.query('SELECT * FROM dbo.Platform_Health_Snapshot()'))[0] || {};
  const rev = await db.query('SELECT * FROM dbo.Daily_Revenue_Report(@d)', { d: today });
  const pulse = await db.query('SELECT * FROM dbo.t56_ZonePulse ORDER BY zone_name');
  const ZONES = require('../lib/live').ZONES;
  const open = support.all().filter(t => t.status === 'open');
  return {
    now: Date.now(),
    health,
    revenue: rev.reduce((s, r) => s + Number(r.gross_sales || 0), 0),
    commission: rev.reduce((s, r) => s + Number(r.platform_commission || 0), 0),
    parts: rev.reduce((s, r) => s + Number(r.number_of_suborders || 0), 0),
    zones: pulse.map(z => Object.assign({}, z, { lat: (ZONES[z.zone_name] || {}).lat, lng: (ZONES[z.zone_name] || {}).lng })),
    feed: await activity(req),
    tickets: open.length, wantsPerson: open.filter(t => t.escalated).length,
    latest: open.sort((a, b) => b.updated - a.updated).slice(0, 4).map(t => ({ id: t.id, who: t.customer_name, topic: (support.TOPICS[t.topic] || support.TOPICS.other).label, escalated: !!t.escalated }))
  };
}
router.get('/wall', wrap(async (req, res) => { res.render('admin/wall', { title: 'Live wall', data: await wallData(req) }); }));
router.get('/wall.json', wrap(async (req, res) => { res.json(await wallData(req)); }));

/* ---------------- Ask the data: a question in plain words -> an answer and a chart from the Milestone 2 reports ---------------- */
router.get('/ask', wrap(async (req, res) => {
  const q = String(req.query.q || '').toLowerCase().trim();
  const range = await dateRange({});
  const has = (...w) => w.some(x => q.includes(x));
  const out = (answer, chart, link) => res.json({ ok: true, answer, chart: chart || null, link: link || null });
  if (!q) return out('Ask me something like "busiest zone", "top riders", "revenue today", "pending businesses" or "complaints".');
  if (has('busiest', 'zone', 'منطقة')) {
    const zones = await db.query('SELECT zone_id, zone_name FROM dbo.h_ZoneList ORDER BY zone_name');
    const rows = [];
    for (const z of zones) { const r = (await db.query('SELECT * FROM dbo.ZoneOrderReport(@z, @f, @t)', { z: z.zone_id, f: range.from, t: range.to }))[0]; rows.push({ n: z.zone_name, v: r ? Number(r.number_of_orders) || 0 : 0 }); }
    rows.sort((a, b) => b.v - a.v);
    return out(rows.length && rows[0].v ? `${rows[0].n} is the busiest zone with ${rows[0].v} order${rows[0].v === 1 ? '' : 's'} since ${h.fmtDate(range.from)}.` : 'No orders yet in any zone.', { label: 'Orders', labels: rows.map(r => r.n), values: rows.map(r => r.v) }, '/admin/insights/zones');
  }
  if (has('rider', 'مندوب')) {
    const top = await db.query('SELECT * FROM dbo.TopRiders(@f, @t) ORDER BY rider_rank', { f: range.from, t: range.to });
    return out(top.length ? `${top[0].rider_name} is the top rider with ${top[0].completed_delivery_count} completed deliveries since ${h.fmtDate(range.from)}.` : 'No completed deliveries yet.', { label: 'Deliveries', labels: top.slice(0, 6).map(r => r.rider_name), values: top.slice(0, 6).map(r => r.completed_delivery_count) }, '/admin/insights/riders');
  }
  if (has('revenue', 'sales', 'money', 'earn', 'commission', 'فلوس', 'ايراد', 'إيراد')) {
    const m = q.match(/\d{4}-\d{2}-\d{2}/);
    const date = m ? m[0] : has('yesterday', 'امبارح') ? isoDate(new Date(h.naiveNow().getTime() - 86400000)) : has('last order', 'last day') ? range.last : todayIso();
    const rows = await db.query('SELECT * FROM dbo.Daily_Revenue_Report(@d) ORDER BY zone_name, business_type', { d: date });
    const g = rows.reduce((s, r) => s + Number(r.gross_sales || 0), 0), c = rows.reduce((s, r) => s + Number(r.platform_commission || 0), 0);
    return out(g ? `On ${h.fmtDate(date)}: ${h.money(g)} in sales, ${h.money(c)} commission for LocoDel.` : `No sales on ${h.fmtDate(date)}. Try "revenue ${range.last}" (the last day with orders).`, rows.length ? { label: 'Sales (EGP)', labels: rows.map(r => r.zone_name + ' · ' + r.business_type), values: rows.map(r => Number(r.gross_sales)) } : null, '/admin/insights/revenue?date=' + date);
  }
  if (has('pending', 'waiting', 'approve', 'new business', 'مستني')) {
    const p = await db.query('SELECT * FROM dbo.PendingBusinessApprovals ORDER BY business_id');
    return out(p.length ? `${p.length} business${p.length === 1 ? ' is' : 'es are'} waiting for approval: ${p.slice(0, 4).map(b => b.business_name || b.name).join(', ')}.` : 'No business is waiting for approval.', null, '/admin/businesses');
  }
  if (has('complain', 'support', 'ticket', 'شكوى', 'شكاوى')) {
    const all = support.all(); const open = all.filter(t => t.status === 'open');
    return out(`${open.length} open support ticket${open.length === 1 ? '' : 's'} (${open.filter(t => t.escalated).length} asking for a person), ${all.length - open.length} solved.`, null, '/admin/support');
  }
  if (has('business', 'shop', 'محل')) {
    const per = await db.query('SELECT * FROM dbo.BusinessesPerZone ORDER BY business_count DESC');
    return out(`There are ${per.reduce((s, r) => s + r.business_count, 0)} businesses across ${per.length} zones.`, { label: 'Businesses', labels: per.map(r => r.zone_name), values: per.map(r => r.business_count) }, '/admin/businesses?tab=all');
  }
  if (has('today', 'health', 'now', 'النهارده')) {
    const x = (await db.query('SELECT * FROM dbo.Platform_Health_Snapshot()'))[0] || {};
    return out(`Today: ${x.orders_today || 0} orders, ${x.active_businesses || 0} active businesses, ${x.available_riders || 0} riders available${x.avg_delivery_time_today != null ? ', ' + Math.round(x.avg_delivery_time_today) + ' min average delivery' : ''}.`, null, '/admin');
  }
  return out('I did not understand. Try: "busiest zone", "top riders", "revenue today", "revenue ' + (range.last || '2026-09-21') + '", "pending businesses", "complaints" or "how is today?".');
}));

/* ---------------- Support inbox: answer customers (LocoDel Care, saved in data/support.json) ---------------- */
const tview = t => ({ id: t.id, status: t.status, rating: t.rating, typing: (t.typing_until || 0) > Date.now(), messages: t.messages.map(m => ({ from: m.from, name: m.name, text: m.text, at: m.at })) });
router.get('/support', wrap(async (req, res) => {
  const tab = req.query.tab === 'resolved' ? 'resolved' : 'open';
  const all = support.all();
  const list = all.filter(t => t.status === tab).sort((a, b) => b.updated - a.updated);
  res.locals.heat = await ticketHeat(all);
  res.render('admin/support', { title: 'Support inbox', tab, list, counts: { open: all.filter(t => t.status === 'open').length, resolved: all.filter(t => t.status === 'resolved').length }, topics: support.TOPICS, t: null });
}));
/* Ticket heat: which shops are in the most support tickets (from each ticket's order parts) */
async function ticketHeat(all) {
  const count = {};
  for (const t of all) {
    const parts = await db.query('SELECT business_name FROM dbo.h_OrderSubOrders(@o)', { o: t.order_id }).catch(() => []);
    new Set(parts.map(p => p.business_name)).forEach(n => { count[n] = (count[n] || 0) + 1; });
  }
  return Object.entries(count).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([name, n]) => ({ name, n }));
}

router.get('/support/:tid', wrap(async (req, res) => {
  res.locals.heat = await ticketHeat(support.all());
  const t = support.get(req.params.tid);
  if (!t) { req.say('error', 'This ticket does not exist.', 'Pick one from the inbox.'); return res.redirect('/admin/support'); }
  support.seen(t, 'admin');
  const all = support.all();
  const list = all.filter(x => x.status === t.status).sort((a, b) => b.updated - a.updated);
  const parts = await db.query('SELECT * FROM dbo.h_OrderSubOrders(@o) ORDER BY suborder_id', { o: t.order_id });
  res.render('admin/support', { title: `Ticket #LD-${t.id}`, tab: t.status, list, counts: { open: all.filter(x => x.status === 'open').length, resolved: all.filter(x => x.status === 'resolved').length }, topics: support.TOPICS, t, parts, seed: tview(t) });
}));
router.get('/support/:tid/messages', wrap(async (req, res) => {
  const t = support.get(req.params.tid); if (!t) return res.status(404).json({ ok: false });
  support.seen(t, 'admin'); res.json({ ok: true, ...tview(t) });
}));
router.post('/support/:tid/messages', wrap(async (req, res) => {
  const t = support.get(req.params.tid); if (!t) return res.status(404).json({ ok: false });
  const m = support.add(t, 'admin', (req.admin.admin_name || req.session.user.name || 'Admin').split(' ')[0] + ' from LocoDel Care', req.body.text);
  if (req.get('accept') && req.get('accept').includes('json')) return res.json({ ok: !!m, ...tview(t) });
  res.redirect('/admin/support/' + t.id);
}));
router.post('/support/:tid/status', wrap(async (req, res) => {
  const t = support.get(req.params.tid); if (!t) return res.redirect('/admin/support');
  support.setStatus(t, req.body.status, (req.admin.admin_name || 'An admin').split(' ')[0]);
  req.say('success', t.status === 'resolved' ? `Ticket #LD-${t.id} is solved.` : `Ticket #LD-${t.id} is open again.`, '');
  res.redirect('/admin/support/' + t.id);
}));

/* ---------------- 3.3.a Dashboard ---------------- */
router.get('/', wrap(async (req, res) => {
  const health = (await db.query('SELECT * FROM dbo.Platform_Health_Snapshot()'))[0] || {};
  const mismatches = await db.query('SELECT * FROM dbo.Reconcile_Order_Totals() ORDER BY order_id');
  const zones = await db.query('SELECT * FROM dbo.ZoneDeliveryPerformance ORDER BY zone_name');
  const pending = await db.query('SELECT TOP 5 * FROM dbo.PendingBusinessApprovals ORDER BY business_id');
  const pulse = await db.query('SELECT * FROM dbo.t56_ZonePulse ORDER BY zone_name');
  const feed = await activity(req);
  res.render('admin/home', { title: 'Dashboard', health, mismatches, zones, pending, pulse, speed: zones, feed });
}));

/* Live activity feed: the newest events on the platform (t56_ActivityFeed, read only).
   A Zone Admin sees the events of their own zone. */
async function activity(req) {
  const zone = req.isSuper ? null : (req.admin.zone_name || null);
  const rows = await db.query(`SELECT TOP 12 * FROM dbo.t56_ActivityFeed ${zone ? 'WHERE zone_name = @z' : ''} ORDER BY happened_at DESC, order_id DESC`, { z: zone });
  return rows.map(r => ({ kind: r.kind, at: h.toDate(r.happened_at).getTime(), order: r.order_id, who: r.who, shop: r.business_name, zone: r.zone_name, rating: r.rating }));
}
router.get('/feed', wrap(async (req, res) => {
  res.render('admin/feed', { feed: await activity(req) });
}));

/* City pulse alone, for the 30-second refresh on the dashboard */
router.get('/pulse', wrap(async (req, res) => {
  const pulse = await db.query('SELECT * FROM dbo.t56_ZonePulse ORDER BY zone_name');
  const speed = await db.query('SELECT * FROM dbo.ZoneDeliveryPerformance ORDER BY zone_name');
  res.render('admin/pulse', { pulse, speed });
}));

/* ---------------- 3.2.b / 3.2.c Businesses ---------------- */
router.get('/businesses', wrap(async (req, res) => {
  const tab = req.query.tab || 'pending';
  const status = req.query.status || '';
  const type = req.query.type || '';
  const zone = req.query.zone !== undefined ? req.query.zone : (req.isSuper ? '' : (req.admin.zone_name || ''));
  const pending = await db.query('SELECT * FROM dbo.PendingBusinessApprovals ORDER BY business_id');
  const where = [];
  const p = {};
  if (status) { where.push('status = @status'); p.status = status; }
  if (type) { where.push('business_type = @type'); p.type = type; }
  if (zone) { where.push('zone_name = @zone'); p.zone = zone; }
  const all = await db.query(`SELECT * FROM dbo.allBusinessProfiles ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY business_name`, p);
  const suspended = await db.query('SELECT * FROM dbo.h_SuspendedBusinesses');
  const reasons = Object.fromEntries(suspended.map(s => [s.business_id, s.suspension_reason]));
  const zones = await db.query('SELECT zone_id, zone_name FROM dbo.h_ZoneList ORDER BY zone_name');
  const counts = (await db.query('SELECT status, COUNT(*) AS n FROM dbo.allBusinessProfiles GROUP BY status'))
    .reduce((o, r) => (o[r.status] = r.n, o), {});
  res.render('admin/businesses', { title: 'Businesses', tab, pending, all, reasons, zones, filters: { status, type, zone }, counts });
}));

async function businessName(id) {
  const r = await db.query('SELECT business_name FROM dbo.allBusinessProfiles WHERE business_id = @id', { id });
  return r[0] ? r[0].business_name : 'This business';
}

router.post('/businesses/:id/:action(approve|reject|suspend|reinstate)', wrap(async (req, res) => {
  const id = int(req.params.id);
  const action = req.params.action;
  const name = await businessName(id);
  let rc;
  if (action === 'approve') rc = await db.proc('Approve_Business', { business_id: id, admin_id: req.admin.admin_id });
  if (action === 'reject') rc = await db.proc('Reject_Business', { business_id: id, admin_id: req.admin.admin_id });
  if (action === 'suspend') {
    const reason = str(req.body.reason);
    if (!reason) { req.notify('suspend', -1, { name }); return res.redirect(req.get('Referer') || '/admin/businesses'); }
    rc = await db.proc('Suspend_Business', { business_id: id, admin_id: req.admin.admin_id, reason });
  }
  if (action === 'reinstate') rc = await db.proc('Reinstate_Business', { business_id: id, super_admin_id: req.admin.admin_id });
  req.notify(action, rc, { name });
  res.redirect(req.get('Referer') || '/admin/businesses');
}));

/* ---------------- 3.2.d Admins (Super Admin only) ---------------- */
router.get('/admins', superOnly, wrap(async (req, res) => {
  const admins = await db.query('SELECT * FROM dbo.h_AdminList ORDER BY role DESC, admin_name');
  const zones = await db.query('SELECT zone_id, zone_name FROM dbo.h_ZoneList ORDER BY zone_name');
  res.render('admin/admins', { title: 'Admins', admins, zones });
}));

router.post('/admins', superOnly, wrap(async (req, res) => {
  const b = req.body;
  const role = b.role === 'Zone Admin' ? 'Zone Admin' : 'Super Admin';
  const back = () => { req.keep(b); return res.redirect('/admin/admins'); };
  if (!str(b.first_name) || !str(b.last_name) || !str(b.username) || !b.password || !str(b.email)) {
    req.say('error', 'Some required fields are empty.', 'Fill in first name, last name, username, password and email.'); return back();
  }
  if (b.password !== b.password_repeat) { req.say('error', 'The two passwords do not match.', 'Type the same password in both boxes.'); return back(); }
  if (str(b.phone) && !/^\d{11}$/.test(b.phone.trim())) { req.say('error', 'The phone number must be exactly 11 digits.', 'For example 01012345678.'); return back(); }
  if (role === 'Zone Admin' && !int(b.zone_id)) { req.say('error', 'A Zone Admin needs a zone.', 'Pick the zone they will manage.'); return back(); }
  const params = {
    first_name: str(b.first_name), middle_name: str(b.middle_name), last_name: str(b.last_name),
    username: str(b.username), password: b.password, email: str(b.email), phone: str(b.phone), dob: str(b.dob),
    role, zone_id: role === 'Zone Admin' ? int(b.zone_id) : null, super_admin_id: req.admin.admin_id
  };
  const rc = await db.proc('Create_Admin', params);
  req.notify('createAdmin', rc, params);
  if (rc !== 0) return back();
  res.redirect('/admin/admins');
}));

router.post('/admins/assign', superOnly, wrap(async (req, res) => {
  const adminId = int(req.body.admin_id), zoneId = int(req.body.zone_id);
  if (!adminId || !zoneId) { req.notify('assignZone', -1); return res.redirect('/admin/admins'); }
  const rc = await db.proc('Assign_Admin_Zone', { admin_id: adminId, zone_id: zoneId, super_admin_id: req.admin.admin_id });
  const a = (await db.query('SELECT admin_name FROM dbo.h_AdminList WHERE admin_id = @id', { id: adminId }))[0];
  const z = (await db.query('SELECT zone_name FROM dbo.h_ZoneList WHERE zone_id = @id', { id: zoneId }))[0];
  req.notify('assignZone', rc, { admin: a ? a.admin_name : 'The admin', zone: z ? z.zone_name : 'the zone' });
  res.redirect('/admin/admins');
}));

/* ---------------- 3.2.e Vouchers ---------------- */
router.get('/vouchers', wrap(async (req, res) => {
  const customers = await db.query('SELECT * FROM dbo.h_CustomerList ORDER BY customer_name');
  const byId = Object.fromEntries(customers.map(c => [c.customer_id, c]));
  const vouchers = (await db.query('SELECT * FROM dbo.ActiveVouchers ORDER BY expiry_date, promo_code'))
    .map(v => ({ ...v, customer: byId[v.customer_id] }));
  res.render('admin/vouchers', { title: 'Vouchers', customers, vouchers, today: todayIso() });
}));

router.post('/vouchers', wrap(async (req, res) => {
  const b = req.body;
  const customerId = int(b.customer_id);
  const isPct = b.is_percentage === '1';
  const amount = dec(b.amount);
  const code = str(b.promo_code) ? str(b.promo_code).toUpperCase() : null;
  const c = customerId ? (await db.query('SELECT customer_name FROM dbo.h_CustomerList WHERE customer_id = @id', { id: customerId }))[0] : null;
  if (!customerId || !code || amount == null || !str(b.expiry_date)) {
    req.keep(b); req.notify('issueVoucher', -1); return res.redirect('/admin/vouchers');
  }
  // Team rule: a percentage voucher can give at most 50% off
  if (isPct && amount > 50) {
    req.keep(b); req.say('error', 'Sorry, you can’t issue a voucher of more than 50%.', 'Enter a percentage of 50 or less.'); return res.redirect('/admin/vouchers');
  }
  const rc = await db.proc('Issue_Voucher', {
    customer_id: customerId, promo_code: code, is_percentage: isPct, amount, expiry_date: str(b.expiry_date), admin_id: req.admin.admin_id
  });
  req.notify('issueVoucher', rc, { code, customer: c ? c.customer_name : 'the customer' });
  if (rc !== 0) req.keep(b);
  res.redirect('/admin/vouchers');
}));

/* ---------------- 3.2.f Customers and blacklist ---------------- */
router.get('/customers', wrap(async (req, res) => {
  const customers = await db.query('SELECT * FROM dbo.h_CustomerList ORDER BY customer_name');
  const blacklisted = await db.query('SELECT * FROM dbo.h_BlacklistedCustomers ORDER BY customer_name');
  res.render('admin/customers', { title: 'Customers', customers, blacklisted });
}));

router.post('/customers/:id/blacklist', wrap(async (req, res) => {
  const id = int(req.params.id);
  const c = (await db.query('SELECT customer_name FROM dbo.h_CustomerList WHERE customer_id = @id', { id }))[0];
  const reason = str(req.body.reason);
  const rc = reason ? await db.proc('Blacklist_Customer', { customer_id: id, admin_id: req.admin.admin_id, reason }) : -1;
  req.notify('blacklist', rc, { customer: c ? c.customer_name : 'The customer' });
  res.redirect('/admin/customers');
}));

router.post('/customers/:id/lift', wrap(async (req, res) => {
  const id = int(req.params.id);
  const b = (await db.query('SELECT * FROM dbo.h_BlacklistedCustomers WHERE customer_id = @id', { id }))[0];
  const rc = await db.proc('Lift_Customer_Blacklist', { customer_id: id, admin_id: req.admin.admin_id });
  req.notify('lift', rc, { customer: b ? b.customer_name : 'The customer', owner: b ? b.blacklisted_by : null });
  res.redirect('/admin/customers');
}));

/* ---------------- 3.3.b Zones ---------------- */
router.get('/zones', wrap(async (req, res) => {
  const zones = await db.query('SELECT * FROM dbo.h_ZoneList ORDER BY zone_name');
  const perZone = Object.fromEntries((await db.query('SELECT * FROM dbo.BusinessesPerZone')).map(z => [z.zone_id, z.business_count]));
  res.render('admin/zones', { title: 'Zones', zones, perZone });
}));

router.post('/zones', superOnly, wrap(async (req, res) => {
  const name = str(req.body.zone_name), fee = dec(req.body.delivery_fee);
  if (!name || fee == null || fee < 0) { req.keep(req.body); req.notify('createZone', -1); return res.redirect('/admin/zones'); }
  const rc = await db.proc('Create_Zone', { zone_name: name, delivery_fee: fee, super_admin_id: req.admin.admin_id });
  req.notify('createZone', rc, { name, fee });
  if (rc !== 0) req.keep(req.body);
  res.redirect('/admin/zones');
}));

router.post('/zones/:id/fee', superOnly, wrap(async (req, res) => {
  const id = int(req.params.id), fee = dec(req.body.delivery_fee);
  const z = (await db.query('SELECT zone_name FROM dbo.h_ZoneList WHERE zone_id = @id', { id }))[0];
  const rc = fee == null || fee < 0 ? -1 : await db.proc('Update_Zone_Fee', { zone_id: id, new_fee: fee, super_admin_id: req.admin.admin_id });
  req.notify('updateFee', rc, { name: z ? z.zone_name : 'the zone', fee });
  res.redirect('/admin/zones');
}));

/* ---------------- 3.3.c Zone comparison ---------------- */
router.get('/insights/zones', wrap(async (req, res) => {
  const range = await dateRange(req.query);
  const zones = await db.query('SELECT zone_id, zone_name, delivery_fee FROM dbo.h_ZoneList ORDER BY zone_name');
  const biz = Object.fromEntries((await db.query('SELECT * FROM dbo.BusinessesPerZone')).map(r => [r.zone_id, r.business_count]));
  const perf = Object.fromEntries((await db.query('SELECT * FROM dbo.ZoneDeliveryPerformance')).map(r => [r.zone_id, r]));
  let error = null;
  if (range.from > range.to) error = 'The start date is after the end date. Pick a start date on or before the end date.';
  const rows = [];
  for (const z of zones) {
    const rep = error ? null : (await db.query('SELECT * FROM dbo.ZoneOrderReport(@z, @f, @t)', { z: z.zone_id, f: range.from, t: range.to }))[0];
    rows.push({
      ...z,
      businesses: biz[z.zone_id] || 0,
      orders: rep ? rep.number_of_orders : 0,
      avg_order: rep ? rep.avg_order_total : null,
      commission: rep ? Number(rep.platform_commission || 0) : 0,
      deliveries: perf[z.zone_id] ? perf[z.zone_id].delivery_count : 0,
      speed: perf[z.zone_id] ? perf[z.zone_id].avg_tracking_time : null
    });
  }
  // Score: each measure scaled 0..1 against the best zone (faster delivery is better), then averaged.
  const max = k => Math.max(...rows.map(r => Number(r[k]) || 0), 0);
  const speeds = rows.filter(r => r.speed != null).map(r => Number(r.speed));
  const fastest = speeds.length ? Math.min(...speeds) : null;
  for (const r of rows) {
    const parts = [
      max('businesses') ? r.businesses / max('businesses') : 0,
      max('orders') ? r.orders / max('orders') : 0,
      max('commission') ? r.commission / max('commission') : 0,
      r.speed != null && fastest ? fastest / Number(r.speed) : 0
    ];
    r.score = Math.round(parts.reduce((a, b) => a + b, 0) / parts.length * 100);
  }
  const ranked = [...rows].sort((a, b) => b.score - a.score);
  res.render('admin/insights-zones', { title: 'Zone comparison', range, rows, ranked, error });
}));

/* ---------------- 3.3.d Revenue of a day ---------------- */
router.get('/insights/revenue', wrap(async (req, res) => {
  const range = await dateRange({});
  const date = req.query.date || range.last || todayIso();
  const rows = await db.query('SELECT * FROM dbo.Daily_Revenue_Report(@d) ORDER BY zone_name, business_type', { d: date });
  res.render('admin/insights-revenue', { title: 'Revenue of a day', date, rows, range });
}));

/* ---------------- Day report: one printable page for a chosen day (saved as PDF from the browser).
   Read only: it uses the Milestone 2 reports (Daily_Revenue_Report, ZoneOrderReport, TopRiders, ...). */
router.get('/report', wrap(async (req, res) => {
  const range = await dateRange({});
  const date = /^\d{4}-\d{2}-\d{2}$/.test(req.query.date || '') ? req.query.date : (range.last || todayIso());
  const revenue = await db.query('SELECT * FROM dbo.Daily_Revenue_Report(@d) ORDER BY zone_name, business_type', { d: date });
  const zones = await db.query('SELECT zone_id, zone_name, delivery_fee FROM dbo.h_ZoneList ORDER BY zone_name');
  const biz = Object.fromEntries((await db.query('SELECT * FROM dbo.BusinessesPerZone')).map(r => [r.zone_id, r.business_count]));
  const perZone = [];
  for (const z of zones) {
    const rep = (await db.query('SELECT * FROM dbo.ZoneOrderReport(@z, @d, @d)', { z: z.zone_id, d: date }))[0];
    perZone.push({ ...z, businesses: biz[z.zone_id] || 0, orders: rep ? rep.number_of_orders : 0, avg: rep ? rep.avg_order_total : null, commission: rep ? Number(rep.platform_commission || 0) : 0 });
  }
  const riders = await db.query('SELECT * FROM dbo.TopRiders(@d, @d) ORDER BY rider_rank', { d: date });
  const health = (await db.query('SELECT * FROM dbo.Platform_Health_Snapshot()'))[0] || {};
  const mismatches = await db.query('SELECT * FROM dbo.Reconcile_Order_Totals() ORDER BY order_id');
  const pending = (await db.query('SELECT COUNT(*) AS n FROM dbo.PendingBusinessApprovals'))[0].n;
  const sum = k => revenue.reduce((t, r) => t + Number(r[k] || 0), 0);
  const totals = { parts: sum('number_of_suborders'), gross: sum('gross_sales'), fees: sum('delivery_fees'), commission: sum('platform_commission') };
  res.render('admin/report', { title: 'Day report', layout: false, date, range, revenue, perZone, riders, health, mismatches, pending, totals, admin: req.admin, made: new Date() });
}));

/* ---------------- 3.3.e Riders ---------------- */
router.get('/insights/riders', wrap(async (req, res) => {
  const range = await dateRange(req.query);
  let error = null;
  if (range.from > range.to) error = 'The start date is after the end date. Pick a start date on or before the end date.';
  const top = error ? [] : await db.query('SELECT * FROM dbo.TopRiders(@f, @t) ORDER BY rider_rank', { f: range.from, t: range.to });
  const all = await db.query('SELECT * FROM dbo.RiderPerformanceSummary ORDER BY completed_deliveries DESC, rider_name');
  const avgDone = all.length ? all.reduce((s, r) => s + r.completed_deliveries, 0) / all.length : 0;
  for (const r of all) {
    r.flags = [];
    if (r.avg_rating != null && Number(r.avg_rating) < 3.5) r.flags.push('Low rating');
    if (r.completed_deliveries < avgDone / 2) r.flags.push('Few deliveries');
    if (r.avg_rating == null) r.flags.push('Not rated yet');
  }
  res.render('admin/insights-riders', { title: 'Riders', range, top, all, avgDone, error });
}));

/* ---------------- 3.3.f Market ---------------- */
router.get('/insights/market', wrap(async (req, res) => {
  const top = await db.query('SELECT * FROM dbo.TopSellingProducts ORDER BY units_sold DESC, product_id');
  const ratings = await db.query('SELECT * FROM dbo.BusinessRatingsSummary ORDER BY avg_rating DESC, ratings_count DESC');
  const statusById = Object.fromEntries((await db.query('SELECT business_id, status, business_type, zone_name FROM dbo.allBusinessProfiles')).map(b => [b.business_id, b]));
  for (const r of ratings) Object.assign(r, statusById[r.business_id] || {});
  const loved = ratings.filter(r => r.avg_rating != null && Number(r.avg_rating) >= 4);
  const avoided = ratings.filter(r => r.avg_rating != null && Number(r.avg_rating) < 4).sort((a, b) => a.avg_rating - b.avg_rating);
  const unrated = ratings.filter(r => r.avg_rating == null);
  res.render('admin/insights-market', { title: 'Market', top, loved, avoided, unrated });
}));

module.exports = router;
