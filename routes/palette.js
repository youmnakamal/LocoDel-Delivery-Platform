/* Quick search (Ctrl + K): everything the signed-in user can jump to, in one small JSON list.
   Read only; uses the same views and functions as the pages. */
const router = require('express').Router();
const db = require('../db');
const { wrap } = require('../lib/guard');
const { icon } = require('../lib/view-helpers');

const PAGES = {
  customer: [['Home', '/customer', 'house'], ['My cart', '/customer/cart', 'shopping-bag'], ['Checkout', '/customer/checkout', 'credit-card'],
    ['My orders', '/customer/orders', 'package-check'], ['Favorites', '/customer/favorites', 'heart'],
    ['My addresses', '/customer/addresses', 'map-pin'], ['My cards', '/customer/cards', 'credit-card'],
    ['Help and support chat', '/customer/help', 'headset'], ['Birthday surprise (demo)', '/customer?birthday=1', 'cake'], ['Spin the wheel', '/customer?spin=1', 'disc-3']],
  partner: [['My business', '/partner', 'store'], ['Business details', '/partner/business', 'pencil'], ['My products', '/partner/products', 'package'],
    ['My performance', '/partner/performance', 'chart-line']],
  rider: [['My deliveries', '/rider', 'route'], ['My performance', '/rider/performance', 'chart-line']],
  admin: [['Dashboard', '/admin', 'layout-dashboard'], ['Businesses', '/admin/businesses', 'store'], ['All business profiles', '/admin/businesses?tab=all', 'list'],
    ['Admins', '/admin/admins', 'shield'], ['Vouchers', '/admin/vouchers', 'ticket'], ['Customers and blacklist', '/admin/customers', 'users'],
    ['Zones and fees', '/admin/zones', 'map'], ['Zone comparison', '/admin/insights/zones', 'chart-column'], ['Revenue of a day', '/admin/insights/revenue', 'banknote'],
    ['Riders', '/admin/insights/riders', 'bike'], ['Market', '/admin/insights/market', 'trending-up']]
};

router.get('/palette.json', wrap(async (req, res) => {
  const u = req.session.user;
  if (!u) return res.status(401).json([]);
  const items = (PAGES[u.role] || []).map(([label, href, ic]) => ({ label, href, group: 'Pages', icon: icon(ic) }));
  const add = (group, label, hint, href, ic) => items.push({ group, label, hint, href, icon: icon(ic) });
  if (u.role === 'customer') {
    const near = await db.query('SELECT * FROM dbo.t56_BusinessesNearMe(@id) ORDER BY business_name', { id: u.id }).catch(() => []);
    for (const b of near) {
      add('Shops near you', b.business_name, b.description || '', `/customer/business/${b.business_id}`, 'store');
      const ps = await db.query('SELECT * FROM dbo.h_BusinessProducts(@id)', { id: b.business_id }).catch(() => []);
      ps.forEach(p => add('Products', p.product_name, `${b.business_name}, ${Number(p.final_price).toFixed(2)} EGP`, `/customer/business/${b.business_id}#p-${p.product_id}`, 'utensils'));
    }
    const cats = await db.query('SELECT * FROM dbo.t56_ProductCategories ORDER BY category').catch(() => []);
    cats.forEach(c => add('Categories', c.category, 'Shops near you that sell it', `/customer/category?c=${encodeURIComponent(c.category)}`, 'tag'));
    const orders = await db.query('SELECT TOP 8 * FROM dbo.My_Order_History(@id) ORDER BY order_date DESC', { id: u.id }).catch(() => []);
    orders.forEach(o => add('My orders', `Order #${o.order_id}`, o.status, `/customer/orders/${o.order_id}`, 'receipt-text'));
  } else if (u.role === 'partner') {
    const ps = await db.query('SELECT * FROM dbo.h_MyProducts(@p) ORDER BY product_name', { p: u.id }).catch(() => []);
    ps.forEach(p => add('My products', p.product_name, p.category || '', '/partner/products', 'package'));
  } else if (u.role === 'rider') {
    const ds = await db.query('SELECT * FROM dbo.My_Active_Deliveries(@id)', { id: u.id }).catch(() => []);
    ds.forEach(d => add('My deliveries', `Order #${d.order_id}, ${d.business_name}`, d.status, '/rider', 'package'));
  } else if (u.role === 'admin') {
    const bs = await db.query('SELECT * FROM dbo.allBusinessProfiles ORDER BY business_name').catch(() => []);
    bs.forEach(b => add('Businesses', b.business_name, `${b.status}, ${b.zone_name}`, `/admin/businesses?tab=all`, 'store'));
  }
  res.json(items);
}));

module.exports = router;
