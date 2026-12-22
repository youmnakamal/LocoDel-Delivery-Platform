/* Public page of "Order together" (friends do not need an account). Read only on the database:
   the shops near the customer (t56_BusinessesNearMe) and their products (h_BusinessProducts). */
const router = require('express').Router();
const db = require('../db');
const { wrap, int, str } = require('../lib/guard');
const together = require('../lib/together');
const photos = require('../lib/photos');

async function menuFor(customerId) {
  const shops = await db.query('SELECT * FROM dbo.t56_BusinessesNearMe(@id) ORDER BY business_name', { id: customerId }).catch(() => []);
  for (const s of shops) {
    s.products = (await db.query('SELECT * FROM dbo.h_BusinessProducts(@b) ORDER BY category, product_name', { b: s.business_id }).catch(() => []))
      .map(p => Object.assign(p, { business_id: s.business_id, photo: photos.product(Object.assign({ business_id: s.business_id }, p), s.business_type) }));
  }
  return shops.filter(s => s.products.length);
}

router.get('/together/:token', wrap(async (req, res) => {
  const g = together.get(req.params.token);
  if (!g) return res.status(404).render('error', { title: 'Link not found', notFound: true, heading: 'This group order link has expired.', detail: 'Ask your friend to send you the link again.' });
  const shops = await menuFor(g.customer_id);
  res.render('together', { title: `Order with ${g.name.split(' ')[0]}`, g, shops, sent: req.query.sent || '' });
}));

router.post('/together/:token/pick', wrap(async (req, res) => {
  const g = together.get(req.params.token); if (!g) return res.redirect('/');
  const who = (str(req.body.who) || 'A friend').slice(0, 30);
  const pid = int(req.body.product_id), qty = Math.min(10, Math.max(1, int(req.body.quantity) || 1));
  const shops = await menuFor(g.customer_id);
  let found = null; shops.forEach(s => s.products.forEach(p => { if (p.product_id === pid) found = { p, s }; }));
  if (found) together.addPick(g.token, { who, product_id: pid, product_name: found.p.product_name, business_id: found.s.business_id, business_name: found.s.business_name, quantity: qty, price: Number(found.p.final_price), note: (str(req.body.note) || '').slice(0, 80) });
  res.cookie('ld_who', who, { maxAge: 1000 * 60 * 60 * 24 * 30, sameSite: 'lax' });
  res.redirect(`/together/${g.token}?sent=${encodeURIComponent(found ? found.p.product_name : '')}`);
}));

module.exports = router;
