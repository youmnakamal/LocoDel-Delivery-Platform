/* Partner component (3.4.a–d). */
const router = require('express').Router();
const db = require('../db');
const { requireRole, wrap, int, dec, str } = require('../lib/guard');
const { todayIso, isoDate } = require('../lib/view-helpers');
const h = require('../lib/view-helpers');
const replies = require('../lib/replies');

router.use(requireRole('partner'));

// My business (if any) on every partner page.
router.use(wrap(async (req, res, next) => {
  const biz = (await db.query('SELECT * FROM dbo.h_MyBusiness(@id)', { id: req.session.user.id }))[0] || null;
  req.biz = biz;
  res.locals.biz = biz;
  next();
}));

const needActiveBusiness = (req, res, next) => {
  if (req.biz) return next();
  req.say('error', 'Register your business first.', 'Fill in the form below; an admin will review it.');
  res.redirect('/partner/business');
};

/* ---------- Home: where my business stands (3.4.b) ---------- */
router.get('/', wrap(async (req, res) => {
  let phones = [], products = [], feedback = null, reviews = [];
  if (req.biz) {
    const id = req.biz.business_id;
    phones = await db.query('SELECT * FROM dbo.h_BusinessPhones(@id)', { id });
    products = await db.query('SELECT * FROM dbo.h_MyProducts(@p)', { p: req.session.user.id });
    feedback = (await db.query('SELECT * FROM dbo.BusinessFeedbackOverview(@id)', { id }))[0];
    reviews = await db.query('SELECT TOP 3 * FROM dbo.t56_BusinessReviews(@id) ORDER BY feedback_date DESC', { id });
  }
  const tickets = req.biz && req.biz.status === 'Active' ? await openTickets(req.biz.business_id) : [];
  let waiting = 0;
  if (req.biz) { const all = await db.query('SELECT feedback_id FROM dbo.t56_BusinessReviews(@id)', { id: req.biz.business_id }); waiting = all.filter(x => !replies.get(x.feedback_id)).length; }
  res.render('partner/home', { title: 'My business', phones, products, feedback, reviews, tickets, waiting });
}));

/* Open orders of my business as kitchen tickets (one per order part), newest first. */
async function openTickets(id) {
  const rows = await db.query('SELECT * FROM dbo.t56_BusinessOpenOrders(@id) ORDER BY order_date DESC, suborder_id DESC', { id });
  const by = new Map();
  for (const r of rows) {
    if (!by.has(r.suborder_id)) by.set(r.suborder_id, { ...r, items: [] });
    by.get(r.suborder_id).items.push({ product_name: r.product_name, quantity: r.quantity, notes: r.notes });
  }
  return [...by.values()];
}

/* The tickets alone, for the 30-second refresh on the home page */
router.get('/tickets', wrap(async (req, res) => {
  if (!req.biz || req.biz.status !== 'Active') return res.send('');
  res.render('partner/tickets', { tickets: await openTickets(req.biz.business_id) });
}));

/* Kitchen screen: the open tickets full screen, big text, for a tablet in the kitchen (refreshes every 15 s) */
router.get('/kitchen', needActiveBusiness, wrap(async (req, res) => {
  res.render('partner/kitchen', { title: 'Kitchen screen', tickets: await openTickets(req.biz.business_id) });
}));

/* ---------- Register / update my business (3.4.b) ---------- */
router.get('/business', wrap(async (req, res) => {
  const zones = await db.query('SELECT zone_id, zone_name, delivery_fee FROM dbo.h_ZoneList ORDER BY zone_name');
  const phones = req.biz ? await db.query('SELECT * FROM dbo.h_BusinessPhones(@id)', { id: req.biz.business_id }) : [];
  const canRegister = !req.biz || req.biz.status === 'Rejected';
  res.render('partner/business', { title: canRegister ? 'Register my business' : 'Business details', zones, phones, canRegister });
}));

router.post('/business/register', wrap(async (req, res) => {
  const b = req.body;
  const back = () => { req.keep(b); return res.redirect('/partner/business'); };
  const type = b.business_type === 'Pharmacy' ? 'Pharmacy' : 'Restaurant';
  if (!str(b.name) || !int(b.zone_id) || !str(b.opening_hour) || !str(b.closing_hour) || !(int(b.expected_delivery_time) > 0)) {
    req.notify('registerBusiness', -1); return back();
  }
  if (str(b.phone) && !/^\d{11}$/.test(b.phone.trim())) { req.say('error', 'The phone number must be exactly 11 digits.', 'For example 02212345678.'); return back(); }
  if (type === 'Restaurant' && (!str(b.cuisine_type) || !str(b.food_category))) { req.say('error', 'A restaurant needs a cuisine and a food category.', 'Fill in both.'); return back(); }
  if (type === 'Pharmacy' && !str(b.pharmacy_type)) { req.say('error', 'A pharmacy needs a pharmacy type.', 'For example Retail or 24-hour.'); return back(); }
  const rc = await db.proc('Register_Business', {
    partner_id: req.session.user.id, name: str(b.name), description: str(b.description), link_website: str(b.link_website),
    zone_id: int(b.zone_id), opening_hour: str(b.opening_hour), closing_hour: str(b.closing_hour),
    expected_delivery_time: int(b.expected_delivery_time), phone: str(b.phone), business_type: type,
    cuisine_type: type === 'Restaurant' ? str(b.cuisine_type) : null,
    food_category: type === 'Restaurant' ? str(b.food_category) : null,
    pharmacy_type: type === 'Pharmacy' ? str(b.pharmacy_type) : null
  });
  req.notify('registerBusiness', rc, { name: str(b.name) });
  if (rc !== 0) return back();
  res.redirect('/partner');
}));

router.post('/business/info', needActiveBusiness, wrap(async (req, res) => {
  const b = req.body;
  const phone = str(b.phone);
  if (phone && !/^\d{11}$/.test(phone)) { req.notify('updateBusiness', -1); return res.redirect('/partner/business'); }
  const rc = await db.proc('Update_Business_Info', {
    business_id: req.biz.business_id, opening_hour: str(b.opening_hour), closing_hour: str(b.closing_hour),
    phone, link_website: str(b.link_website)
  });
  req.notify('updateBusiness', rc, { phone });
  res.redirect('/partner/business');
}));

/* ---------- Products (3.4.c) ---------- */
async function myProduct(req, id) {
  return (await db.query('SELECT * FROM dbo.h_MyProducts(@p) WHERE product_id = @id', { p: req.session.user.id, id }))[0];
}

router.get('/products', needActiveBusiness, wrap(async (req, res) => {
  const products = await db.query('SELECT * FROM dbo.h_MyProducts(@p) ORDER BY category, product_name', { p: req.session.user.id });
  const categories = [...new Set(products.map(p => p.category))].sort();
  res.render('partner/products', { title: 'My products', products, categories });
}));

router.post('/products', needActiveBusiness, wrap(async (req, res) => {
  const b = req.body;
  const productId = int(b.product_id);
  if (productId && !(await myProduct(req, productId))) { req.notify('upsertProduct', -3); return res.redirect('/partner/products'); }
  const price = dec(b.price);
  const available = b.is_available === '1';
  if (!str(b.name) || !str(b.category) || price == null || price <= 0) {
    req.notify('upsertProduct', -1, { edit: !!productId }); return res.redirect('/partner/products');
  }
  const rc = await db.proc('Upsert_Product', {
    business_id: req.biz.business_id, product_id: productId, name: str(b.name), description: str(b.description),
    category: str(b.category), price, is_available: available
  });
  req.notify('upsertProduct', rc, { edit: !!productId, name: str(b.name), available });
  res.redirect('/partner/products');
}));

router.post('/products/:id/toggle', needActiveBusiness, wrap(async (req, res) => {
  const p = await myProduct(req, int(req.params.id));
  if (!p) { req.notify('toggleProduct', -1); return res.redirect('/partner/products'); }
  const on = req.body.is_available === '1';
  const rc = await db.proc('Toggle_Product_Status', { product_id: p.product_id, is_available: on });
  req.notify('toggleProduct', rc, { name: p.product_name, on });
  res.redirect('/partner/products');
}));

router.post('/products/:id/promotion', needActiveBusiness, wrap(async (req, res) => {
  const p = await myProduct(req, int(req.params.id));
  if (!p) { req.notify('promotion', -1); return res.redirect('/partner/products'); }
  const discount = req.body.remove === '1' ? 0 : dec(req.body.discount_amount);
  const max = Number(p.price) * 0.5;
  if (discount == null || discount < 0 || discount > max) {
    req.notify('promotion', -1, { max }); return res.redirect('/partner/products');
  }
  const rc = await db.proc('Set_Product_Promotion', { product_id: p.product_id, discount_amount: discount });
  req.notify('promotion', rc, { name: p.product_name, discount, max });
  res.redirect('/partner/products');
}));

/* ---------- Performance (3.4.d) ---------- */
router.get('/performance', needActiveBusiness, wrap(async (req, res) => {
  const r = (await db.query('SELECT first_order_date FROM dbo.t56_OrderDateRange'))[0] || {};
  const from = req.query.from || isoDate(r.first_order_date) || todayIso();
  const to = req.query.to || todayIso();
  const id = req.biz.business_id;
  let error = null;
  if (from > to) error = 'The start date is after the end date. Pick a start date on or before the end date.';
  const sales = error ? [] : await db.query('SELECT * FROM dbo.BusinessSalesReport(@id, @f, @t) ORDER BY revenue_per_product DESC', { id, f: from, t: to });
  const feedback = (await db.query('SELECT * FROM dbo.BusinessFeedbackOverview(@id)', { id }))[0];
  const reviews = await db.query('SELECT * FROM dbo.t56_BusinessReviews(@id) ORDER BY feedback_date DESC', { id });
  // Rush hour heat map: how many order parts came in each weekday x hour, all time (t56_BusinessOrderTimes)
  const heat = Array.from({ length: 7 }, () => Array(24).fill(0));
  let heatTotal = 0;
  try {
    const times = await db.query('SELECT * FROM dbo.t56_BusinessOrderTimes(@id)', { id });
    times.forEach(t => { const d = h.toDate(t.order_date); if (!d) return; heat[(d.getUTCDay() + 6) % 7][d.getUTCHours()]++; heatTotal++; });
  } catch (_) { /* helper missing on an old database */ }
  res.render('partner/performance', { title: 'My performance', from, to, sales, feedback, reviews, error, heat, heatTotal });
}));

/* ---------- Answer a customer review (saved in data/replies.json) ---------- */
router.post('/reviews/:fid/reply', needActiveBusiness, wrap(async (req, res) => {
  const fid = int(req.params.fid);
  const mine = (await db.query('SELECT feedback_id FROM dbo.t56_BusinessReviews(@id) WHERE feedback_id = @f', { id: req.biz.business_id, f: fid }))[0];
  if (!mine) { req.say('error', 'This review is not about your business.', 'Pick one of the reviews on this page.'); return res.redirect('/partner/performance#reviews'); }
  const saved = replies.set(fid, req.biz.business_id, req.biz.business_name, req.body.text);
  req.say('success', saved ? 'Your reply is posted.' : 'Your reply was removed.', saved ? 'Customers see it under the review on your shop page.' : '');
  res.redirect('/partner/performance#rev-' + fid);
}));

module.exports = router;
