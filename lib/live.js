/* Live tracking map. The database has the times of each delivery (assigned, picked up, delivered) and the
   zone of each shop and address, but no GPS. So the website keeps a fixed spot for each seed shop, places any
   other shop or address at a stable spot inside its zone, and moves the rider along the real streets from
   those times: riding to the shop after being assigned, then to the customer after the pick-up.
   Nothing here is stored; the database is only read (h_OrderSubOrders, My_Active_Deliveries). */
const h = require('./view-helpers');

const ZONES = {
  'Maadi':      { lat: 29.9602, lng: 31.2585, r: .009 },
  'Zamalek':    { lat: 30.0612, lng: 31.2208, r: .006 },
  'New Cairo':  { lat: 30.0205, lng: 31.4790, r: .013 },
  'Heliopolis': { lat: 30.0905, lng: 31.3230, r: .010 }
};
const SHOPS = {
  1: [29.9617, 31.2566], 2: [29.9569, 31.2706], 3: [29.9658, 31.2518], 4: [30.0627, 31.2216],
  5: [30.0588, 31.2239], 6: [30.0281, 31.4718], 7: [30.0189, 31.4946], 8: [30.0082, 31.4702]
};
const BY_NAME = { 'Koshary El Tahrir': 1, 'Pizza Roma': 2, 'Seif Pharmacy': 3, 'Sushi Zen': 4, 'Zamalek Pharmacy': 5, 'Sweet Corner': 6, 'Cairo Grill': 7, 'Nile Sweets': 8 };

function hash(s) { let x = 2166136261; for (const c of String(s)) { x ^= c.charCodeAt(0); x = Math.imul(x, 16777619); } return x >>> 0; }
function spot(zone, key) {
  const z = ZONES[zone] || ZONES['Maadi'];
  const k = hash(key), a = (k % 360) * Math.PI / 180, d = z.r * (.45 + ((k >> 9) % 100) / 180);
  return [+(z.lat + Math.sin(a) * d).toFixed(5), +(z.lng + Math.cos(a) * d * 1.15).toFixed(5)];
}
const shopAt = (id, name, zone) => SHOPS[id || BY_NAME[name]] || spot(zone, 'shop-' + (id || name));
const homeAt = (address, zone) => spot(zone, 'addr-' + (address || zone));
const riderStart = (rider, zone, key) => spot(zone, 'rider-' + rider + '-' + key);
const ms = d => (d ? h.toDate(d).getTime() : null);

/* Where one part of an order is in its journey: coming to the shop, riding to you, or done. */
function legState(p) {
  const assigned = ms(p.assigned_at), picked = ms(p.picked_up_at), eta = p.eta ? p.eta.eta.getTime() : null;
  if (p.status === 'Delivered') return { phase: 'done', from: null, to: null };
  if (p.status === 'Picked Up' && picked && eta) return { phase: 'ride', from: picked, to: eta };
  if (p.status === 'Assigned' && assigned && p.eta) return { phase: 'come', from: assigned, to: assigned + p.eta.prep * 60000 };
  return { phase: 'wait', from: null, to: null };
}

function forOrder(order, parts, addresses) {
  const addr = addresses.find(a => a.is_active && a.zone_name === order.zone_name) || addresses.find(a => a.zone_name === order.zone_name);
  return {
    now: h.naiveNow().getTime(),
    home: homeAt(addr ? addr.description : '', order.zone_name),
    homeLabel: addr ? addr.description : 'Your door',
    legs: parts.filter(p => p.status !== 'Cancelled').map(p => Object.assign({
      id: p.suborder_id, status: p.status, name: p.business_name, rider: (p.rider_name || '').split(' ')[0],
      shop: shopAt(p.business_id, p.business_name, order.zone_name),
      start: riderStart(p.rider_name || 'r', order.zone_name, p.suborder_id)
    }, legState(p)))
  };
}

/* The live state only (polled every few seconds by the order page). */
function liveOnly(parts) {
  return { now: h.naiveNow().getTime(), legs: parts.filter(p => p.status !== 'Cancelled').map(p => Object.assign({ id: p.suborder_id, status: p.status }, legState(p))) };
}

/* Rider page: from the shop to the customer for each active delivery. */
function forRider(d) {
  return { shop: shopAt(null, d.business_name, d.zone_name), home: homeAt(d.address_description, d.zone_name), start: riderStart('me', d.zone_name, d.delivery_id),
           status: d.status, shopName: d.business_name, homeLabel: d.address_description };
}

module.exports = { forOrder, liveOnly, forRider, ZONES };
