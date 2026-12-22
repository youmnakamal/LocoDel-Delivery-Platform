/* Rider component (3.4.e–g). */
const live = require('../lib/live');
const router = require('express').Router();
const db = require('../db');
const { requireRole, wrap, int } = require('../lib/guard');
const { todayIso, isoDate, minutesBetween, naiveNow } = require('../lib/view-helpers');

router.use(requireRole('rider'));
router.use(wrap(async (req, res, next) => {
  const me = (await db.query('SELECT * FROM dbo.h_RiderProfile(@id)', { id: req.session.user.id }))[0];
  if (!me) { req.session.destroy(() => res.redirect('/')); return; }
  req.rider = me;
  res.locals.rider = me;
  next();
}));

async function myDeliveries(id) {
  const rows = await db.query('SELECT * FROM dbo.My_Active_Deliveries(@id) ORDER BY assigned_at, delivery_id', { id });
  const now = naiveNow();
  for (const d of rows) d.waiting = minutesBetween(d.assigned_at, now);
  return rows;
}

/* Home + active deliveries: "what do I do next?" (3.4.e, 3.4.f) */
router.get('/', wrap(async (req, res) => {
  const deliveries = await myDeliveries(req.session.user.id);
  const rating = (await db.query('SELECT * FROM dbo.My_Rating_Summary(@id)', { id: req.session.user.id }))[0];
  const next = deliveries.find(d => d.status === 'Picked Up') || deliveries[0] || null;
  // Today's rings: earnings and deliveries today against the rider's own daily average of the last 30 days,
  // and the rating out of 5 (My_Earnings, My_Rating_Summary)
  const today = todayIso();
  const from = isoDate(new Date(naiveNow().getTime() - 29 * 86400000));
  const t = (await db.query('SELECT * FROM dbo.My_Earnings(@id, @f, @t)', { id: req.session.user.id, f: today, t: today }))[0] || {};
  const m = (await db.query('SELECT * FROM dbo.My_Earnings(@id, @f, @t)', { id: req.session.user.id, f: from, t: today }))[0] || {};
  const rings = {
    earned: Number(t.total_earnings) || 0, delivered: Number(t.completed_deliveries) || 0,
    avgEarned: (Number(m.total_earnings) || 0) / 30, avgDelivered: (Number(m.completed_deliveries) || 0) / 30,
    rating: rating && rating.avg_rating != null ? Number(rating.avg_rating) : null
  };
  const nextMap = next ? live.forRider(next) : null;
  // On-time streak: delivered trips in a row (newest first) that took no longer than the zone's average ride, at least 30 min
  let streak = 0, streakBest = 0, limit = 30;
  // Earnings jar: everything earned since the first order, against the next milestone
  let jar = { total: 0, next: 100 };
  try {
    const r0 = (await db.query('SELECT first_order_date FROM dbo.t56_OrderDateRange'))[0] || {};
    const first = isoDate(r0.first_order_date) || today;
    const zs = (await db.query('SELECT avg_tracking_time FROM dbo.ZoneDeliveryPerformance WHERE zone_name = @z', { z: req.rider.zone_name }))[0];
    limit = Math.max(30, Math.round(Number(zs && zs.avg_tracking_time) || 0));
    const hist = await db.query('SELECT * FROM dbo.My_Delivery_History(@id, @f, @t) ORDER BY assigned_at DESC', { id: req.session.user.id, f: first, t: today });
    let run = 0, counting = true;
    hist.filter(x => x.tracking_time != null).forEach(x => { if (x.tracking_time <= limit) { run++; if (counting) streak = run; } else { counting = false; run = 0; } streakBest = Math.max(streakBest, run); });
    const all = (await db.query('SELECT * FROM dbo.My_Earnings(@id, @f, @t)', { id: req.session.user.id, f: first, t: today }))[0] || {};
    const total = Number(all.total_earnings) || 0;
    const steps = [100, 250, 500, 1000, 2500, 5000, 10000];
    jar = { total, next: steps.find(s => s > total) || Math.ceil((total + 1) / 10000) * 10000, prev: [0].concat(steps).filter(s => s <= total).pop() || 0 };
  } catch (_) { /* older database: the cards simply show zero */ }
  res.render('rider/home', { title: 'My deliveries', deliveries, next, rating, rings, nextMap, streak, streakBest, streakLimit: limit, jar });
}));

/* New delivery alert: the rider's pages ask every few seconds which deliveries are active (My_Active_Deliveries). */
router.get('/deliveries.json', wrap(async (req, res) => {
  const list = await myDeliveries(req.session.user.id);
  res.json({ ok: true, deliveries: list.map(d => ({ id: d.delivery_id, order: d.order_id, shop: d.business_name, to: d.address_description, status: d.status })) });
}));

router.post('/availability', wrap(async (req, res) => {
  const on = req.body.is_available === '1';
  const rc = await db.proc('Set_Rider_Availability', { rider_id: req.session.user.id, is_available: on });
  req.notify('availability', rc, { on });
  res.redirect(req.get('Referer') || '/rider');
}));

router.post('/deliveries/:id/:step(picked-up|delivered)', wrap(async (req, res) => {
  const id = int(req.params.id);
  // Only my own deliveries can be updated (3.1.d)
  const d = (await myDeliveries(req.session.user.id)).find(x => x.delivery_id === id);
  if (!d) { req.notify(req.params.step === 'picked-up' ? 'pickedUp' : 'delivered', -1); return res.redirect('/rider'); }
  if (req.params.step === 'picked-up') {
    const rc = await db.proc('Mark_Picked_Up', { delivery_id: id });
    req.notify('pickedUp', rc, { order: d.order_id, business: d.business_name });
  } else {
    const rc = await db.proc('Mark_Delivered', { delivery_id: id });
    req.notify('delivered', rc, { order: d.order_id });
  }
  res.redirect('/rider');
}));

/* My performance (3.4.g) */
router.get('/performance', wrap(async (req, res) => {
  const r = (await db.query('SELECT first_order_date FROM dbo.t56_OrderDateRange'))[0] || {};
  const from = req.query.from || isoDate(r.first_order_date) || todayIso();
  const to = req.query.to || todayIso();
  const id = req.session.user.id;
  let error = null;
  if (from > to) error = 'The start date is after the end date. Pick a start date on or before the end date.';
  const earnings = error ? null : (await db.query('SELECT * FROM dbo.My_Earnings(@id, @f, @t)', { id, f: from, t: to }))[0];
  const rating = (await db.query('SELECT * FROM dbo.My_Rating_Summary(@id)', { id }))[0];
  const history = error ? [] : await db.query('SELECT * FROM dbo.My_Delivery_History(@id, @f, @t) ORDER BY assigned_at DESC', { id, f: from, t: to });
  const timed = history.filter(h => h.tracking_time != null);
  const speed = timed.length ? timed.reduce((s, h) => s + h.tracking_time, 0) / timed.length : null;
  const zoneSpeed = (await db.query('SELECT avg_tracking_time FROM dbo.ZoneDeliveryPerformance WHERE zone_name = @z', { z: req.rider.zone_name }))[0];
  res.render('rider/performance', { title: 'My performance', from, to, earnings, rating, history, speed, zoneSpeed: zoneSpeed ? zoneSpeed.avg_tracking_time : null, error });
}));

module.exports = router;
