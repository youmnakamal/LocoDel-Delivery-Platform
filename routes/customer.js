/* Customer component (3.5 account, cart and checkout; 3.6 browsing, orders and feedback). */
const live = require('../lib/live');
const router = require('express').Router();
const db = require('../db');
const photos = require('../lib/photos');
const h = require('../lib/view-helpers');
const { requireRole, wrap, int, str } = require('../lib/guard');
const { estimate } = require('../lib/eta');

router.use(requireRole('customer'));

// My profile (name, wallet, active address) and cart size on every customer page (3.5.a).
router.use(wrap(async (req, res, next) => {
  const id = req.session.user.id;
  const me = (await db.query('SELECT * FROM dbo.h_CustomerProfile(@id)', { id }))[0];
  if (!me) { req.session.destroy(() => res.redirect('/')); return; }
  const cartId = await db.scalar('dbo.h_MyActiveCart(@id)', { id });
  let cartCount = 0;
  if (cartId) cartCount = (await db.query('SELECT ISNULL(SUM(quantity), 0) AS n FROM dbo.h_CartItems(@c)', { c: cartId }))[0].n;
  req.me = me; req.cartId = cartId;
  res.locals.me = me; res.locals.cartCount = cartCount; res.locals.hasCart = !!cartId;
  // Birthday surprise: the date of birth the customer registered with (t56_MyBirthday, read once per sign-in)
  if (req.session.user.dob === undefined) {
    try { const u = (await db.query('SELECT dob FROM dbo.t56_MyBirthday(@id)', { id }))[0] || {}; req.session.user.dob = u.dob ? h.isoDate(u.dob) : null; }
    catch (e) { req.session.user.dob = null; }
  }
  const dob = req.session.user.dob, today = h.todayIso();
  // ?birthday=1 shows the surprise on any day (for demos: Ahmed's birthday in the seed data is 2 February)
  res.locals.birthday = !!(dob && dob.slice(5) === today.slice(5)) || req.query.birthday === '1';
  res.locals.bdayMD = req.query.birthday === '1' || req.query.birthday === 'soon' ? (req.query.birthday === 'soon' ? 'soon' : today.slice(5)) : (dob ? dob.slice(5) : '');
  res.locals.birthdayAge = res.locals.birthday && dob ? Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) : null;
  next();
}));

const back = (req, fallback) => req.get('Referer') || fallback;

/* Ratings + open-now for a list of businesses. */
async function enrich(list) {
  const ratings = Object.fromEntries((await db.query('SELECT * FROM dbo.BusinessRatingsSummary')).map(r => [r.business_id, r]));
  for (const b of list) {
    const d = (await db.query('SELECT * FROM dbo.h_BusinessDetails(@id)', { id: b.business_id }))[0] || {};
    b.is_open_now = d.is_open_now; b.opening_hour = d.opening_hour; b.closing_hour = d.closing_hour;
    b.expected_delivery_time = b.expected_delivery_time || d.expected_delivery_time;
    b.description = b.description || d.description;
    b.avg_rating = ratings[b.business_id] ? ratings[b.business_id].avg_rating : null;
    b.ratings_count = ratings[b.business_id] ? ratings[b.business_id].ratings_count : 0;
  }
  return list;
}

async function zoneSpeeds() {
  return Object.fromEntries((await db.query('SELECT * FROM dbo.ZoneDeliveryPerformance')).map(z => [z.zone_name, z.avg_tracking_time]));
}

/* Order parts with their estimated arrival (3.6.c). */
async function partsWithEta(order, speeds) {
  const parts = await db.query('SELECT * FROM dbo.h_OrderSubOrders(@o) ORDER BY suborder_id', { o: order.order_id });
  for (const p of parts) p.eta = estimate(p, speeds[order.zone_name], order.zone_name);
  return parts;
}

/* ---------------- Home ---------------- */
router.get('/', wrap(async (req, res) => {
  const id = req.session.user.id;
  const categories = await db.query('SELECT * FROM dbo.t56_ProductCategories ORDER BY products DESC, category');
  const near = req.me.active_address_id ? await enrich(await db.query('SELECT * FROM dbo.t56_BusinessesNearMe(@id) ORDER BY business_name', { id })) : [];
  const recommended = await db.query('SELECT * FROM dbo.Recommended_Products(@id)', { id });
  const history = await db.query('SELECT * FROM dbo.My_Order_History(@id) ORDER BY order_date DESC', { id });
  const speeds = await zoneSpeeds();
  const active = history.filter(o => o.status === 'Placed' || o.status === 'In Progress');
  for (const o of active) o.parts = await partsWithEta(o, speeds);
  const vouchers = await db.query('SELECT * FROM dbo.h_MyVouchers(@id)', { id });
  const story = await foodStory(history);
  const mapZones = await zoneMap();
  const stories = await offerStories(near);
  const addresses = await db.query('SELECT * FROM dbo.h_MyAddresses(@c) ORDER BY is_active DESC, address_id', { c: id });
  const wheel = await wheelItems(near);
  // "Order again": the newest order in the zone of the active address, with its products
  const again = history.find(o => o.zone_name === req.me.active_zone) || null;
  const againItems = again ? await db.query('SELECT * FROM dbo.t56_OrderItems(@o) ORDER BY product_name', { o: again.order_id }) : [];
  res.render('customer/home', { title: 'Home', categories, near, recommended, active, vouchers, story, mapZones, stories, addresses, wheel, again, againItems });
}));


/* "Your food story": a small summary of the customer's own orders, from My_Order_History and the items of each order.
   Cancelled orders are left out; the amount spent is what was paid minus refunds. */
async function foodStory(history) {
  const kept = history.filter(o => o.status !== 'Cancelled');
  if (!kept.length) return null;
  const spent = kept.reduce((t, o) => t + Number(o.total_amount || 0) - Number(o.refunded_amount || 0), 0);
  const units = {}; const shops = {};
  for (const o of kept) {
    const items = await db.query('SELECT * FROM dbo.t56_OrderItems(@o)', { o: o.order_id });
    for (const i of items) {
      const k = i.product_id;
      units[k] = units[k] || { product_id: i.product_id, product_name: i.product_name, business_id: i.business_id, qty: 0 };
      units[k].qty += Number(i.quantity) || 0;
      shops[i.business_id] = (shops[i.business_id] || 0) + (Number(i.quantity) || 0);
    }
  }
  const dish = Object.values(units).sort((a, b) => b.qty - a.qty)[0] || null;
  const shopId = Object.keys(shops).sort((a, b) => shops[b] - shops[a])[0];
  let shop = null;
  if (shopId) shop = (await db.query('SELECT business_id, business_name FROM dbo.allBusinessProfiles WHERE business_id = @id', { id: Number(shopId) }))[0] || null;
  const first = kept[kept.length - 1].order_date;
  return { orders: kept.length, spent, dish, shop, shopUnits: shopId ? shops[shopId] : 0, first };
}

/* Zone map on the home banner: shops and the real average delivery time of each zone
   (BusinessesPerZone, ZoneDeliveryPerformance). */
async function zoneMap() {
  const shops = await db.query('SELECT * FROM dbo.BusinessesPerZone');
  const speed = await db.query('SELECT * FROM dbo.ZoneDeliveryPerformance');
  return shops.map(z => {
    const s = speed.find(x => x.zone_id === z.zone_id);
    const mins = s && s.avg_tracking_time != null ? Math.round(Number(s.avg_tracking_time)) : null;
    const n = Number(z.business_count) || 0;
    return { name: z.zone_name, sub: `${n} ${n === 1 ? 'shop' : 'shops'}${mins ? `, ${mins} min` : ''}` };
  });
}

/* Spin the wheel: up to 8 available products from the open shops near me (h_BusinessProducts), mixed so
   every shop gets a slice. */
async function wheelItems(near) {
  const lists = [];
  for (const b of near.slice(0, 8)) {
    if (b.status && b.status !== 'Active') continue;
    if (b.business_type === 'Pharmacy') continue;   // the wheel is for food only
    const items = (await db.query('SELECT * FROM dbo.h_BusinessProducts(@id)', { id: b.business_id }))
      .filter(p => p.is_available === undefined || p.is_available)
      .map(p => {
        const ph = photos.product({ ...p, business_id: b.business_id }, b.business_type, 400, 400);
        return { product_id: p.product_id, name: p.product_name, shop: b.business_name, business_id: b.business_id, price: Number(p.final_price != null ? p.final_price : p.price), photo: ph.src };
      });
    if (items.length) lists.push(items);
  }
  const out = [];
  for (let round = 0; out.length < 8 && lists.some(l => l.length > round); round++) for (const l of lists) if (l[round] && out.length < 8) out.push(l[round]);
  return out;
}

/* "Today's offers": the discounted products of the open shops near me, one story per shop. */
async function offerStories(near) {
  const out = [];
  for (const b of near.slice(0, 8)) {
    if (b.status && b.status !== 'Active') continue;
    const items = (await db.query('SELECT * FROM dbo.h_BusinessProducts(@id)', { id: b.business_id }))
      .filter(p => Number(p.discount_amount) > 0 && (p.is_available === undefined || p.is_available));
    if (!items.length) continue;
    out.push({
      business_id: b.business_id, name: b.business_name, logo: photos.logo(b),
      items: items.slice(0, 6).map(p => {
        const ph = photos.product({ ...p, business_id: b.business_id }, b.business_type, 720, 720);
        return { product_id: p.product_id, name: p.product_name, price: Number(p.price), final: Number(p.final_price),
          save: Number(p.discount_amount), photo: ph.src, fit: ph.fit, desc: p.description || '' };
      })
    });
  }
  return out;
}

/* ---------------- Browse (3.6.a) ---------------- */
router.get('/search', wrap(async (req, res) => {
  const q = str(req.query.q);
  const results = q ? await enrich(await db.query('SELECT * FROM dbo.Search_Platform(@id, @q) ORDER BY priority, business_id', { id: req.session.user.id, q })) : [];
  res.render('customer/browse', { title: q ? `Results for "${q}"` : 'Search', mode: 'search', q, category: null, results });
}));

router.get('/category', wrap(async (req, res) => {
  const c = str(req.query.c);
  if (!req.me.active_address_id) { req.notify('createCart', -1); return res.redirect('/customer/addresses'); }
  const results = c ? await enrich(await db.query('SELECT * FROM dbo.Nearby_Businesses_By_Category(@a, @c) ORDER BY same_zone DESC, zone_avg_delivery_time, business_id', { a: req.me.active_address_id, c })) : [];
  const categories = await db.query('SELECT * FROM dbo.t56_ProductCategories ORDER BY category');
  res.render('customer/browse', { title: c || 'Categories', mode: 'category', q: null, category: c, results, categories });
}));

router.get('/business/:id', wrap(async (req, res) => {
  const id = int(req.params.id);
  const b = (await db.query('SELECT * FROM dbo.h_BusinessDetails(@id)', { id }))[0];
  if (!b || b.status !== 'Active') { req.say('error', 'This business is not taking orders right now.', 'Choose another business.'); return res.redirect('/customer'); }
  const products = await db.query('SELECT * FROM dbo.h_BusinessProducts(@id) ORDER BY category, product_name', { id });
  const rating = (await db.query('SELECT * FROM dbo.BusinessRatingsSummary WHERE business_id = @id', { id }))[0];
  const reviews = await db.query('SELECT TOP 6 * FROM dbo.t56_BusinessReviews(@id) ORDER BY feedback_date DESC', { id });
  const favProducts = new Set((await db.query('SELECT product_id FROM dbo.My_Favorites(@c)', { c: req.session.user.id })).map(r => r.product_id));
  const favBusiness = (await db.query('SELECT 1 AS x FROM dbo.t56_MyFavoriteBusinesses(@c) WHERE business_id = @id', { c: req.session.user.id, id })).length > 0;
  const profile = (await db.query('SELECT * FROM dbo.allBusinessProfiles WHERE business_id = @id', { id }))[0] || {};
  const inMyZone = profile.zone_name === req.me.active_zone;
  let inCart = {};
  const cartSum = { n: 0, total: 0 };
  if (req.cartId) {
    const rows = await db.query('SELECT product_id, quantity, line_total FROM dbo.h_CartItems(@c)', { c: req.cartId });
    inCart = Object.fromEntries(rows.map(r => [r.product_id, r.quantity]));
    for (const r of rows) { cartSum.n += Number(r.quantity) || 0; cartSum.total += Number(r.line_total) || 0; }
  }
  const grouped = {};
  for (const p of products) (grouped[p.category] = grouped[p.category] || []).push(p);
  // "Your usual?": the product I ordered most often from this shop, if I ordered here before (t56_MyUsual)
  let usual = null;
  try {
    const u = (await db.query('SELECT * FROM dbo.t56_MyUsual(@c, @b)', { c: req.session.user.id, b: id }))[0];
    const p = u && products.find(x => x.product_id === u.product_id);
    if (u && p) usual = { ...u, product: p, photo: photos.product({ ...p, business_id: id }, profile.business_type, 400, 400).src };
  } catch (e) { usual = null; }
  res.render('customer/business', { title: b.business_name, b, grouped, rating, reviews, favProducts, favBusiness, profile, inMyZone, inCart, productCount: products.length, usual, cartSum });
}));

/* ---------------- Favorites (3.6.b) ---------------- */
router.post('/favorite', wrap(async (req, res) => {
  const type = req.body.item_type === 'Business' ? 'Business' : 'Product';
  const itemId = int(req.body.item_id);
  const c = req.session.user.id;
  const was = type === 'Business'
    ? (await db.query('SELECT 1 AS x FROM dbo.t56_MyFavoriteBusinesses(@c) WHERE business_id = @i', { c, i: itemId })).length > 0
    : (await db.query('SELECT 1 AS x FROM dbo.My_Favorites(@c) WHERE product_id = @i', { c, i: itemId })).length > 0;
  const rc = await db.proc('Toggle_Favorite', { customer_id: c, item_id: itemId, item_type: type });
  req.notify('favorite', rc, { name: str(req.body.name) || 'It', added: !was });
  res.redirect(back(req, '/customer/favorites'));
}));

router.get('/favorites', wrap(async (req, res) => {
  const c = req.session.user.id;
  const products = await db.query('SELECT * FROM dbo.My_Favorites(@c) ORDER BY is_orderable DESC, product_name', { c });
  const businesses = await db.query('SELECT * FROM dbo.t56_MyFavoriteBusinesses(@c) ORDER BY business_name', { c });
  const recommended = await db.query('SELECT * FROM dbo.Recommended_Products(@c)', { c });
  res.render('customer/favorites', { title: 'Favorites', products, businesses, recommended });
}));

/* ---------------- Addresses (3.5.b) ---------------- */
router.get('/addresses', wrap(async (req, res) => {
  const addresses = await db.query('SELECT * FROM dbo.h_MyAddresses(@c) ORDER BY is_active DESC, address_id', { c: req.session.user.id });
  const zones = await db.query('SELECT zone_id, zone_name, delivery_fee FROM dbo.h_ZoneList ORDER BY zone_name');
  res.render('customer/addresses', { title: 'My addresses', addresses, zones });
}));

router.post('/addresses', wrap(async (req, res) => {
  const d = str(req.body.description), z = int(req.body.zone_id);
  if (!d || !z) { req.keep(req.body); req.notify('addAddress', -1); return res.redirect('/customer/addresses'); }
  const rc = await db.proc('Add_Customer_Address', { customer_id: req.session.user.id, description: d, zone_id: z });
  req.notify('addAddress', rc);
  res.redirect('/customer/addresses');
}));

router.post('/addresses/:id/:action(update|delete)', wrap(async (req, res) => {
  const update = req.params.action === 'update';
  const d = str(req.body.description), z = int(req.body.zone_id);
  if (update && (!d || !z)) { req.notify('updateAddress', -1); return res.redirect('/customer/addresses'); }
  const rc = await db.proc('Update_Delete_Customer_Address', {
    customer_id: req.session.user.id, address_id: int(req.params.id),
    description: update ? d : null, zone_id: update ? z : null, action: update ? 'Update' : 'Delete'
  });
  req.notify(update ? 'updateAddress' : 'deleteAddress', rc);
  res.redirect('/customer/addresses');
}));

router.post('/addresses/:id/activate', wrap(async (req, res) => {
  const id = int(req.params.id);
  const a = (await db.query('SELECT description FROM dbo.h_MyAddresses(@c) WHERE address_id = @id', { c: req.session.user.id, id }))[0];
  const rc = await db.proc('Change_Active_Address', { customer_id: req.session.user.id, new_address_id: id });
  req.notify('activeAddress', rc, { address: a ? a.description : 'this address' });
  res.redirect(back(req, '/customer/addresses'));
}));

/* ---------------- Cards (3.5.c) ---------------- */
router.get('/cards', wrap(async (req, res) => {
  const cards = await db.query('SELECT * FROM dbo.h_MyCards(@c) ORDER BY expiration_date DESC', { c: req.session.user.id });
  res.render('customer/cards', { title: 'My cards', cards });
}));

router.post('/cards', wrap(async (req, res) => {
  const no = String(req.body.card_no || '').replace(/\s+/g, '');
  const holder = str(req.body.card_holder_name);
  const month = str(req.body.expiry_month); // YYYY-MM from the month picker
  const last4 = no.slice(-4);
  if (!/^\d{16}$/.test(no) || !holder || !/^\d{4}-\d{2}$/.test(month || '')) {
    req.keep(req.body); req.notify('addCard', -1); return res.redirect('/customer/cards');
  }
  // A card is valid until the last day of its expiry month
  const [y, m] = month.split('-').map(Number);
  const lastDay = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const rc = await db.proc('Add_Card', { customer_id: req.session.user.id, card_no: no, card_holder_name: holder, expiration_date: `${month}-${String(lastDay).padStart(2, '0')}` });
  req.notify('addCard', rc, { last4 });
  if (rc !== 0) req.keep(req.body);
  res.redirect('/customer/cards');
}));

/* ---------------- Cart (3.5.d) ---------------- */
async function cartItems(cartId) {
  return cartId ? db.query('SELECT * FROM dbo.h_CartItems(@c) ORDER BY business_name, product_name', { c: cartId }) : [];
}
function groupByBusiness(items) {
  const map = new Map();
  for (const i of items) {
    if (!map.has(i.business_id)) map.set(i.business_id, { business_id: i.business_id, business_name: i.business_name, items: [], subtotal: 0 });
    const g = map.get(i.business_id);
    g.items.push(i); g.subtotal += Number(i.line_total);
  }
  return [...map.values()];
}

/* Order together (lib/together.js): the share link and the friends' picks */
const together = require('../lib/together');
router.get('/together/picks.json', wrap(async (req, res) => {
  const g = together.forCustomer(req.session.user.id, req.session.user.name || 'Friend');
  res.json({ picks: g.picks });
}));
router.post('/together/picks/:id/add', wrap(async (req, res) => {
  const g = together.forCustomer(req.session.user.id, req.session.user.name || 'Friend');
  const pick = g.picks.find(p => p.id === req.params.id);
  if (!pick) { req.say('error', 'That pick is not there any more.', ''); return res.redirect('/customer/cart'); }
  let cartId = req.cartId;
  if (!cartId) {
    const rcCart = await db.proc('Create_Cart', { customer_id: req.session.user.id });
    if (rcCart !== 0 && rcCart !== -2) { req.notify('createCart', rcCart); return res.redirect('/customer/cart'); }
    cartId = await db.scalar('dbo.h_MyActiveCart(@id)', { id: req.session.user.id });
  }
  const existing = (await db.query('SELECT quantity FROM dbo.h_CartItems(@c) WHERE product_id = @p', { c: cartId, p: pick.product_id }))[0];
  if ((existing ? existing.quantity : 0) + pick.quantity > 10) { req.notify('addToCart', -6, { inCart: existing ? existing.quantity : 0 }); return res.redirect('/customer/cart'); }
  const rc = await db.proc('Add_To_Cart', { cart_id: cartId, product_id: pick.product_id, quantity: pick.quantity, notes: (pick.note ? pick.note + ' · ' : '') + 'for ' + pick.who });
  req.notify('addToCart', rc, { qty: pick.quantity, name: pick.product_name, business: pick.business_name, inCart: existing ? existing.quantity : 0 });
  if (rc === 0) together.removePick(g.token, pick.id);
  res.redirect('/customer/cart');
}));
router.post('/together/picks/:id/remove', wrap(async (req, res) => {
  const g = together.forCustomer(req.session.user.id, req.session.user.name || 'Friend');
  together.removePick(g.token, req.params.id);
  res.redirect('/customer/cart');
}));

router.get('/cart', wrap(async (req, res) => {
  const items = await cartItems(req.cartId);
  const groups = groupByBusiness(items);
  for (const g of groups) {
    const d = (await db.query('SELECT is_open_now, status, opening_hour, closing_hour FROM dbo.h_BusinessDetails(@id)', { id: g.business_id }))[0] || {};
    Object.assign(g, d);
  }
  const g = together.forCustomer(req.session.user.id, req.session.user.name || (req.me && req.me.customer_name) || 'Friend');
  const cfg = require('../config');
  res.render('customer/cart', { title: 'My cart', groups, items, group: g, shareUrl: together.lanUrl(cfg.PORT) + '/together/' + g.token });
}));

router.post('/cart/create', wrap(async (req, res) => {
  const rc = await db.proc('Create_Cart', { customer_id: req.session.user.id });
  req.notify('createCart', rc);
  res.redirect(back(req, '/customer/cart'));
}));

router.post('/cart/add', wrap(async (req, res) => {
  const productId = int(req.body.product_id);
  const qty = int(req.body.quantity);
  const name = str(req.body.name) || 'The product';
  const business = str(req.body.business);
  if (!qty || qty < 1) { req.notify('addToCart', -1); return res.redirect(back(req, '/customer')); }
  if (qty > 10) { req.notify('addToCart', -6); return res.redirect(back(req, '/customer')); }
  let cartId = req.cartId;
  if (!cartId) {
    // No cart yet: it is created for the active address automatically on the first add, with Create_Cart (3.5.d)
    const rcCart = await db.proc('Create_Cart', { customer_id: req.session.user.id });
    if (rcCart !== 0 && rcCart !== -2) { req.notify('createCart', rcCart); return res.redirect(rcCart === -1 ? '/customer/addresses' : back(req, '/customer')); }
    cartId = await db.scalar('dbo.h_MyActiveCart(@id)', { id: req.session.user.id });
    if (!cartId) { req.notify('createCart', -1); return res.redirect('/customer/addresses'); }
  }
  const existing = (await db.query('SELECT quantity FROM dbo.h_CartItems(@c) WHERE product_id = @p', { c: cartId, p: productId }))[0];
  const rc = await db.proc('Add_To_Cart', { cart_id: cartId, product_id: productId, quantity: qty, notes: str(req.body.notes) });
  req.notify('addToCart', rc, { qty, name, business, inCart: existing ? existing.quantity : 0 });
  res.redirect(back(req, '/customer/cart'));
}));

router.post('/cart/remove', wrap(async (req, res) => {
  const productId = int(req.body.product_id);
  const item = (await cartItems(req.cartId)).find(i => i.product_id === productId);
  const rc = req.cartId ? await db.proc('Remove_From_Cart', { cart_id: req.cartId, product_id: productId }) : -1;
  req.notify('removeFromCart', rc, { name: item ? item.product_name : 'The product' });
  res.redirect('/customer/cart');
}));

/* Type the quantity by hand (1 to 10): remove the line, then add it back with the new quantity (both Milestone 2 procedures).
   If adding back fails, the old quantity is put back so nothing is lost. */
router.post('/cart/set', wrap(async (req, res) => {
  const productId = int(req.body.product_id);
  const qty = int(req.body.quantity);
  const item = (await cartItems(req.cartId)).find(i => i.product_id === productId);
  if (!item) { req.notify('removeFromCart', -1); return res.redirect('/customer/cart'); }
  if (qty > 10) { req.notify('addToCart', -6, { name: item.product_name }); return res.redirect('/customer/cart'); }
  if (!qty || qty < 1) { req.say('error', 'The quantity must be at least 1.', 'To take the product out of your cart, press Remove.'); return res.redirect('/customer/cart'); }
  if (qty === item.quantity) return res.redirect('/customer/cart');
  let rc = await db.proc('Remove_From_Cart', { cart_id: req.cartId, product_id: productId });
  if (rc !== 0) { req.notify('removeFromCart', rc, { name: item.product_name }); return res.redirect('/customer/cart'); }
  rc = await db.proc('Add_To_Cart', { cart_id: req.cartId, product_id: productId, quantity: qty, notes: item.notes });
  if (rc !== 0) {
    await db.proc('Add_To_Cart', { cart_id: req.cartId, product_id: productId, quantity: item.quantity, notes: item.notes });
    req.notify('addToCart', rc, { name: item.product_name });
  } else req.say('success', `${item.product_name}: now ${qty} in your cart.`, '');
  res.redirect('/customer/cart');
}));

/* Lower the quantity by one: remove the line, then add it back with one less (both Milestone 2 procedures). */
router.post('/cart/decrease', wrap(async (req, res) => {
  const productId = int(req.body.product_id);
  const item = (await cartItems(req.cartId)).find(i => i.product_id === productId);
  if (!item) { req.notify('removeFromCart', -1); return res.redirect('/customer/cart'); }
  let rc = await db.proc('Remove_From_Cart', { cart_id: req.cartId, product_id: productId });
  if (rc === 0 && item.quantity > 1) {
    rc = await db.proc('Add_To_Cart', { cart_id: req.cartId, product_id: productId, quantity: item.quantity - 1, notes: item.notes });
    if (rc !== 0) req.notify('addToCart', rc, { name: item.product_name });
    return res.redirect('/customer/cart');
  }
  req.notify('removeFromCart', rc, { name: item.product_name });
  res.redirect('/customer/cart');
}));

/* ---------------- Checkout (3.5.e) ---------------- */
async function checkoutData(req, voucherId) {
  const items = await cartItems(req.cartId);
  const groups = groupByBusiness(items);
  const zone = (await db.query('SELECT * FROM dbo.h_ZoneList WHERE zone_id = @z', { z: req.me.active_zone_id }))[0];
  const fee = zone ? Number(zone.delivery_fee) : 0;
  const problems = [];
  for (const g of groups) {
    const d = (await db.query('SELECT is_open_now, status, opening_hour, closing_hour FROM dbo.h_BusinessDetails(@id)', { id: g.business_id }))[0] || {};
    Object.assign(g, d);
    g.fee = fee;
    if (d.status !== 'Active') problems.push(`${g.business_name} is not taking orders now.`);
    else if (!d.is_open_now) problems.push(`${g.business_name} is closed right now.`);
    for (const i of g.items) if (!i.is_available) problems.push(`${i.product_name} is no longer available.`);
  }
  const subtotal = groups.reduce((s, g) => s + g.subtotal, 0);
  const fees = groups.length * fee;
  const vouchers = await db.query('SELECT * FROM dbo.h_MyVouchers(@c) ORDER BY expiry_date', { c: req.session.user.id });
  const voucher = vouchers.find(v => v.voucher_id === voucherId) || null;
  const discount = voucher ? Number(await db.scalar('dbo.Calculate_Voucher_Discount(@v, @s)', { v: voucher.voucher_id, s: subtotal })) : 0;
  const total = subtotal + fees - discount;
  return { items, groups, zone, fee, subtotal, fees, vouchers, voucher, discount, total, problems };
}

router.get('/checkout', wrap(async (req, res) => {
  if (!req.cartId) { req.notify('checkout', -9); return res.redirect('/customer/cart'); }
  const data = await checkoutData(req, int(req.query.voucher_id));
  if (!data.items.length) { req.notify('checkout', -9); return res.redirect('/customer/cart'); }
  const cards = await db.query('SELECT * FROM dbo.h_MyCards(@c) ORDER BY expiration_date DESC', { c: req.session.user.id });
  res.render('customer/checkout', { title: 'Checkout', ...data, cards });
}));

/* Live voucher preview while choosing (Calculate_Voucher_Discount). */
router.get('/checkout/voucher', wrap(async (req, res) => {
  const data = await checkoutData(req, int(req.query.voucher_id));
  res.json({ ok: true, discount: data.discount, total: data.total, subtotal: data.subtotal, fees: data.fees, voucher: data.voucher ? data.voucher.promo_code : null });
}));

router.post('/checkout', wrap(async (req, res) => {
  const method = ['Cash', 'Card', 'Wallet'].includes(req.body.payment_method) ? req.body.payment_method : null;
  const voucherId = int(req.body.voucher_id);
  const cardId = method === 'Card' ? int(req.body.card_id) : null;
  const back2 = `/customer/checkout${voucherId ? `?voucher_id=${voucherId}` : ''}`;
  if (!req.cartId) { req.notify('checkout', -9); return res.redirect('/customer/cart'); }
  if (!method) { req.notify('checkout', -1); return res.redirect(back2); }
  if (method === 'Card' && !cardId) { req.notify('checkout', -7, { method }); return res.redirect(back2); }
  const data = await checkoutData(req, voucherId);
  const cartId = req.cartId;
  const rc = await db.proc('Checkout_Cart', { cart_id: cartId, voucher_id: voucherId, payment_method: method, card_id: cardId });
  if (rc === 0) {
    const order = (await db.query('SELECT order_id, total_amount FROM dbo.My_Order_History(@c) ORDER BY order_id DESC', { c: req.session.user.id }))[0];
    req.notify('checkout', 0, { order: order ? order.order_id : '', total: order ? order.total_amount : data.total });
    return res.redirect(order ? `/customer/orders/${order.order_id}?placed=1` : '/customer/orders');
  }
  const ctx = { method };
  if (rc === -4 && data.problems.length) { ctx.reason = data.problems.join(' '); ctx.reasonFix = 'Remove those items from your cart, or come back when the business is open.'; }
  else if (rc === -4 && voucherId) { ctx.reason = 'This voucher was already used.'; ctx.reasonFix = 'Choose another voucher or check out without one.'; }
  req.notify('checkout', rc, ctx);
  res.redirect(back2);
}));

/* ---------------- Help: LocoDel Care chat (saved in data/support.json, the database is not touched) ---------------- */
const support = require('../lib/support');
const care = require('../lib/care-bot');
const ticketView = t => ({ id: t.id, status: t.status, rating: t.rating, typing: (t.typing_until || 0) > Date.now(), messages: t.messages.map(m => ({ from: m.from, name: m.name, text: m.text, at: m.at })) });
async function careCtx(req, orderId) {
  const order = await myOrder(req, orderId); if (!order) return null;
  const parts = await db.query('SELECT * FROM dbo.h_OrderSubOrders(@o) ORDER BY suborder_id', { o: orderId });
  let contacts = []; try { contacts = await db.query('SELECT * FROM dbo.t56_RiderContact(@o)', { o: orderId }); } catch (_) {}
  return { order, parts, contacts };
}
function myTicket(req) { const t = support.get(req.params.tid); return t && t.customer_id === req.session.user.id ? t : null; }

router.get('/help', wrap(async (req, res) => {
  const tickets = support.forCustomer(req.session.user.id);
  const orders = await db.query('SELECT TOP 12 * FROM dbo.My_Order_History(@c) ORDER BY order_date DESC', { c: req.session.user.id });
  const pick = int(req.query.order) || null;
  res.render('customer/help', { title: 'Help', tickets, orders, pick, topics: support.TOPICS });
}));

router.post('/help', wrap(async (req, res) => {
  const order = await myOrder(req, int(req.body.order_id));
  if (!order) { req.say('error', 'Choose one of your orders first.', 'Pick the order you need help with.'); return res.redirect('/customer/help'); }
  if (!support.TOPICS[req.body.topic]) { req.say('error', 'Choose what went wrong.', 'Tap one of the topics, then send.'); return res.redirect('/customer/help?order=' + order.order_id); }
  const t = support.create({ order_id: order.order_id, customer_id: req.session.user.id, customer_name: req.session.user.name, zone: order.zone_name, topic: req.body.topic, text: req.body.text });
  care.reply(t, str(req.body.text) || support.TOPICS[t.topic].label, await careCtx(req, order.order_id), 2600);
  res.redirect('/customer/help/' + t.id);
}));

router.get('/help/:tid', wrap(async (req, res) => {
  const t = myTicket(req);
  if (!t) { req.say('error', 'This conversation is not yours or no longer exists.', 'Pick one from the list.'); return res.redirect('/customer/help'); }
  support.seen(t, 'customer');
  const order = await myOrder(req, t.order_id);
  const parts = order ? await db.query('SELECT * FROM dbo.h_OrderSubOrders(@o) ORDER BY suborder_id', { o: order.order_id }) : [];
  res.render('customer/help-chat', { title: `Ticket #LD-${t.id}`, t, order, parts, topics: support.TOPICS, seed: ticketView(t) });
}));

router.get('/help/:tid/messages', wrap(async (req, res) => {
  const t = myTicket(req); if (!t) return res.status(404).json({ ok: false });
  support.seen(t, 'customer'); res.json({ ok: true, ...ticketView(t) });
}));

router.post('/help/:tid/messages', wrap(async (req, res) => {
  const t = myTicket(req); if (!t) return res.status(404).json({ ok: false });
  const m = support.add(t, 'customer', req.session.user.name, req.body.text);
  if (m) care.reply(t, m.text, await careCtx(req, t.order_id));
  if (req.get('accept') && req.get('accept').includes('json')) return res.json({ ok: !!m, ...ticketView(t) });
  res.redirect('/customer/help/' + t.id);
}));

router.post('/help/:tid/solve', wrap(async (req, res) => {
  const t = myTicket(req); if (!t) return res.redirect('/customer/help');
  if (t.status !== 'resolved') support.setStatus(t, 'resolved', 'You');
  req.say('success', 'Glad it is solved!', 'Tell us how we did with one tap.');
  res.redirect('/customer/help/' + t.id);
}));

router.post('/help/:tid/rate', wrap(async (req, res) => {
  const t = myTicket(req); if (!t) return res.redirect('/customer/help');
  support.rate(t, req.body.stars); req.say('success', 'Thanks for rating our help!', '');
  res.redirect('/customer/help/' + t.id);
}));

/* ---------------- Orders (3.6.c–e) ---------------- */
async function myOrder(req, id) {
  return (await db.query('SELECT * FROM dbo.My_Order_History(@c) WHERE order_id = @o', { c: req.session.user.id, o: id }))[0];
}

router.get('/orders', wrap(async (req, res) => {
  const orders = await db.query('SELECT * FROM dbo.My_Order_History(@c) ORDER BY order_date DESC', { c: req.session.user.id });
  const speeds = await zoneSpeeds();
  for (const o of orders) if (o.status === 'Placed' || o.status === 'In Progress') o.parts = await partsWithEta(o, speeds);
  res.render('customer/orders', { title: 'My orders', orders });
}));

router.get('/orders/:id', wrap(async (req, res) => {
  const order = await myOrder(req, int(req.params.id));
  if (!order) { req.say('error', 'This order is not in your history.', 'Pick one of your orders from the list.'); return res.redirect('/customer/orders'); }
  const speeds = await zoneSpeeds();
  const parts = await partsWithEta(order, speeds);
  const items = await db.query('SELECT * FROM dbo.t56_OrderItems(@o) ORDER BY product_name', { o: order.order_id });
  try {
    const contacts = await db.query('SELECT * FROM dbo.t56_RiderContact(@o)', { o: order.order_id });
    for (const p of parts) p.contact = contacts.find(c => c.suborder_id === p.suborder_id) || null;
  } catch (_) { /* helper missing on an old database: the page simply shows the rider name */ }
  const addresses = await db.query('SELECT * FROM dbo.h_MyAddresses(@c) ORDER BY is_active DESC, address_id', { c: req.session.user.id });
  const cancellable = order.status !== 'Cancelled' && !parts.some(p => p.status === 'Picked Up' || p.status === 'Delivered');
  const remaining = Number(order.total_amount) - Number(order.refunded_amount || 0);
  const refund = order.payment_method === 'Cash' ? 0 : remaining;
  const liveMap = live.forOrder(order, parts, addresses);
  // Trip story: every real moment of this order, in time order (order date, assigned, picked up, delivered)
  const story = [{ t: order.order_date, kind: 'placed', text: 'You placed order #' + order.order_id, sub: h.plural(parts.length, 'shop') + ' · ' + h.money(order.total_amount) }];
  parts.forEach(p => {
    const rider = (p.rider_name || 'Your rider').split(' ')[0];
    if (p.assigned_at) story.push({ t: p.assigned_at, kind: 'assigned', text: rider + ' took the job', sub: 'Heading to ' + p.business_name });
    if (p.picked_up_at) story.push({ t: p.picked_up_at, kind: 'picked', text: rider + ' picked it up', sub: 'Fresh from ' + p.business_name });
    if (p.delivered_at) story.push({ t: p.delivered_at, kind: 'delivered', text: 'Delivered to your door', sub: p.business_name + (p.picked_up_at ? ' · ' + h.duration(h.minutesBetween(p.picked_up_at, p.delivered_at)) + ' on the road' : '') });
    if (p.status === 'Cancelled') story.push({ t: order.order_date, kind: 'cancelled', text: p.business_name + ' was cancelled', sub: 'The money went back as shown on this page' });
  });
  story.sort((a, b) => h.toDate(a.t) - h.toDate(b.t));
  story.forEach(s => { s.time = h.fmtTime(s.t); s.date = h.fmtDate(s.t); delete s.t; });
  // Scratch card: a dish to try next, from a shop near you that was not in this order
  let tryNext = null;
  try {
    const near = (await db.query('SELECT * FROM dbo.t56_BusinessesNearMe(@id)', { id: req.session.user.id })).filter(b => !parts.some(p => p.business_id === b.business_id));
    const shop = near.length ? near[(order.order_id * 7) % near.length] : null;
    if (shop) { const ps = await db.query('SELECT * FROM dbo.h_BusinessProducts(@b)', { b: shop.business_id }); const pr = ps.length ? ps[order.order_id % ps.length] : null; if (pr) tryNext = { shop: shop.business_name, id: shop.business_id, product: pr.product_name, price: h.money(pr.final_price) }; }
  } catch (_) { /* the card still shows a fun message */ }
  res.render('customer/order', { title: `Order #${order.order_id}`, order, parts, items, addresses, liveMap, cancellable, refund, remaining, zoneSpeed: speeds[order.zone_name], placed: req.query.placed === '1',
    cancelledNow: req.query.cancelled === '1' && order.status === 'Cancelled', refundNow: Number(req.query.refund) || 0, story, tryNext });
}));

/* Live tracking: the current state of each part, read again from h_OrderSubOrders every few seconds (3.6.c). */
router.get('/orders/:id/live', wrap(async (req, res) => {
  const order = await myOrder(req, int(req.params.id));
  if (!order) return res.status(404).json({ ok: false });
  const parts = await partsWithEta(order, await zoneSpeeds());
  res.json(Object.assign({ ok: true, order: order.status }, live.liveOnly(parts)));
}));

router.post('/orders/:id/cancel', wrap(async (req, res) => {
  const order = await myOrder(req, int(req.params.id));
  if (!order) { req.notify('cancelOrder', -1); return res.redirect('/customer/orders'); }
  const rc = await db.proc('Cancel_Order', { order_id: order.order_id });
  let refund = 0;
  if (rc === 0) {
    const after = await myOrder(req, order.order_id);
    refund = order.payment_method === 'Cash' ? 0 : Number(after.refunded_amount) - Number(order.refunded_amount || 0);
  }
  req.notify('cancelOrder', rc, { order: order.order_id, refund });
  // A cancelled order gets its own little "oh no" moment on the next page
  res.redirect(`/customer/orders/${order.order_id}` + (rc === 0 ? `?cancelled=1&refund=${refund.toFixed(2)}` : ''));
}));

router.post('/orders/:id/reorder', wrap(async (req, res) => {
  const order = await myOrder(req, int(req.params.id));
  if (!order) { req.notify('reorder', -1); return res.redirect('/customer/orders'); }
  const addressId = int(req.body.address_id);
  if (!addressId) { req.notify('reorder', -3); return res.redirect(`/customer/orders/${order.order_id}`); }
  const rc = await db.proc('Reorder', { order_id: order.order_id, address_id: addressId });
  req.notify('reorder', rc, { order: order.order_id, zone: order.zone_name });
  res.redirect(rc === 0 ? '/customer/cart' : `/customer/orders/${order.order_id}`);
}));

async function myPart(req, orderId, partId) {
  const order = await myOrder(req, orderId);
  if (!order) return null;
  const part = (await db.query('SELECT * FROM dbo.h_OrderSubOrders(@o) WHERE suborder_id = @s', { o: orderId, s: partId }))[0];
  return part || null;
}

router.post('/orders/:oid/parts/:sid/feedback', wrap(async (req, res) => {
  const oid = int(req.params.oid);
  const part = await myPart(req, oid, int(req.params.sid));
  if (!part) { req.notify('feedback', -1); return res.redirect('/customer/orders'); }
  const rating = int(req.body.rating);
  const headline = str(req.body.headline);
  if (!headline || !rating || rating < 1 || rating > 5) { req.notify('feedback', -1); return res.redirect(`/customer/orders/${oid}`); }
  const rc = await db.proc('Submit_Feedback', { suborder_id: part.suborder_id, headline, description: str(req.body.description), rating });
  req.notify('feedback', rc, { business: part.business_name });
  res.redirect(`/customer/orders/${oid}`);
}));

router.post('/orders/:oid/parts/:sid/rate', wrap(async (req, res) => {
  const oid = int(req.params.oid);
  const part = await myPart(req, oid, int(req.params.sid));
  if (!part) { req.notify('rateRider', -1); return res.redirect('/customer/orders'); }
  const stars = int(req.body.rider_rating);
  if (!stars || stars < 1 || stars > 5) { req.notify('rateRider', -1); return res.redirect(`/customer/orders/${oid}`); }
  const rc = await db.proc('Rate_Rider', { suborder_id: part.suborder_id, rider_rating: stars });
  req.notify('rateRider', rc, { rider: part.rider_name || 'your rider', stars });
  res.redirect(`/customer/orders/${oid}`);
}));

module.exports = router;
