/*
 * Estimated arrival of one part of an order (requirement 3.6.c).
 * Uses only data the database already has:
 *   - the business's expected_delivery_time (from h_OrderSubOrders)
 *   - the real average ride time of delivered orders in the zone (ZoneDeliveryPerformance.avg_tracking_time,
 *     measured from pick-up to delivery)
 *   - the times the rider was assigned and picked the order up.
 *
 *   ride  = zone average ride time, or half the business's expected time if the zone has no history yet
 *   prep  = expected time - ride (at least 5 minutes): how long the business usually needs before pick-up
 *   Picked Up : ETA = picked_up_at + ride
 *   Assigned  : ETA = assigned_at + prep + ride
 */
const { toDate, naiveNow, minutesBetween } = require('./view-helpers');

function estimate(part, zoneAvg, zoneName) {
  const expected = Number(part.expected_delivery_time) || 30;
  // An old test delivery that was only marked delivered days later makes the zone average useless
  // (thousands of minutes); then we fall back to the shop's own time.
  const hasZone = zoneAvg != null && !isNaN(zoneAvg) && Number(zoneAvg) > 0 && Number(zoneAvg) <= Math.max(90, expected * 3);
  const ride = hasZone ? Number(zoneAvg) : Math.round(expected / 2);
  const prep = Math.max(expected - ride, 5);
  const now = naiveNow();
  const basis = hasZone
    ? `${part.business_name} usually needs about ${expected} min, and riders in ${zoneName} take ${Math.round(ride)} min on average from pick-up to your door.`
    : `${part.business_name} usually needs about ${expected} min. ${zoneName} has no usable delivery times yet, so we assume half of that is the ride.`;

  let eta = null;
  if (part.status === 'Picked Up' && part.picked_up_at) {
    eta = new Date(toDate(part.picked_up_at).getTime() + ride * 60000);
  } else if ((part.status === 'Assigned' || part.status === 'Placed') && part.assigned_at) {
    eta = new Date(toDate(part.assigned_at).getTime() + (prep + ride) * 60000);
  }
  if (!eta) return null;
  const minutesLeft = minutesBetween(now, eta);
  return { eta, minutesLeft, late: minutesLeft < 0, basis, ride: Math.round(ride), prep: Math.round(prep) };
}

module.exports = { estimate };
