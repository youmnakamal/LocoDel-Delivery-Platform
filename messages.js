/*
 * Return code -> message shown to the user (Table 3.1 of the description).
 * Every action names the problem in the user's words and says how to fix it.
 * A message is { title, fix } so the page can show "what happened" and "what to do".
 * The website never shows a raw SQL error or a bare error code.
 */
const money = n => `${Number(n || 0).toFixed(2)} EGP`;

const M = {
  /* ---------- accounts ---------- */
  register: {
    0: c => ({ title: `Welcome aboard, ${c.first_name}! Your ${c.role} account was created.`, fix: 'Sign in with your new username and password.' }),
    '-1': () => ({ title: 'Some account details are missing or not valid.', fix: 'Fill in first name, last name, username, password and email. The phone must be exactly 11 digits and the birth date cannot be in the future.' }),
    '-2': c => ({ title: c.role === 'rider' ? 'This username, email, plate number or license number is already registered.' : 'This username or email is already registered.', fix: 'Choose another username or email' + (c.role === 'rider' ? ', and check your plate and license numbers.' : ', or sign in if this is your account.') })
  },
  createAdmin: {
    0: c => ({ title: `${c.first_name} ${c.last_name} is now a ${c.role}.`, fix: `They can sign in as "${c.username}".` }),
    '-1': () => ({ title: 'The admin details are not complete or not valid.', fix: 'Fill in every required field, use an 11-digit phone, and pick a zone for a Zone Admin (a Super Admin has no zone).' }),
    '-2': () => ({ title: 'This username or email is already used by another account.', fix: 'Choose a different username and email.' }),
    '-3': () => ({ title: 'Only a Super Admin can create admins.', fix: 'Ask a Super Admin to create this account.' })
  },
  assignZone: {
    0: c => ({ title: `${c.admin} now manages ${c.zone}.`, fix: 'The change applies to their next action.' }),
    '-1': () => ({ title: 'Only a Zone Admin can be moved to a zone.', fix: 'Pick a Zone Admin from the list and an existing zone.' }),
    '-3': () => ({ title: 'Only a Super Admin can assign zones.', fix: 'Ask a Super Admin to make this change.' })
  },

  /* ---------- business moderation ---------- */
  approve: {
    0: c => ({ title: `${c.name} is approved and now Active.`, fix: 'Customers in its zone can order from it right away.' }),
    '-1': () => ({ title: 'This business no longer exists.', fix: 'Refresh the list and try again.' }),
    '-3': c => ({ title: `${c.name || 'This business'} is outside your zone.`, fix: 'Only the Super Admin or the admin of its zone can review it.' }),
    '-4': () => ({ title: 'This business was already reviewed.', fix: 'Only Pending businesses can be approved or rejected. Refresh the list.' })
  },
  reject: {
    0: c => ({ title: `${c.name} was rejected.`, fix: 'The partner sees the rejection and can register the business again.' })
  },
  suspend: {
    0: c => ({ title: `${c.name} is suspended.`, fix: 'Its products were hidden, and orders not yet picked up were cancelled and refunded.' }),
    '-1': () => ({ title: 'A suspension needs a reason.', fix: 'Write the reason the partner will see, then suspend again.' }),
    '-3': c => ({ title: `${c.name || 'This business'} is outside your zone.`, fix: 'Only the Super Admin or the admin of its zone can suspend it.' }),
    '-4': () => ({ title: 'Only an Active business can be suspended.', fix: 'Check the business status in the list.' })
  },
  reinstate: {
    0: c => ({ title: `${c.name} is Active again.`, fix: 'The partner can now reactivate their products.' }),
    '-1': () => ({ title: 'This business no longer exists.', fix: 'Refresh the list.' }),
    '-3': () => ({ title: 'Only a Super Admin can reinstate a business.', fix: 'Ask a Super Admin to reinstate it.' }),
    '-4': () => ({ title: 'This business is not suspended.', fix: 'Only Suspended businesses can be reinstated.' })
  },

  /* ---------- zones ---------- */
  createZone: {
    0: c => ({ title: `Zone ${c.name} was created with a delivery fee of ${money(c.fee)}.`, fix: 'Customers and businesses can now pick it.' }),
    '-1': () => ({ title: 'The zone needs a name and a fee of 0 or more.', fix: 'Enter both and try again.' }),
    '-2': c => ({ title: `A zone called ${c.name} already exists.`, fix: 'Choose another name, or change the fee of the existing zone.' }),
    '-3': () => ({ title: 'Only a Super Admin can create zones.', fix: 'Ask a Super Admin.' })
  },
  updateFee: {
    0: c => ({ title: `The delivery fee of ${c.name} is now ${money(c.fee)}.`, fix: 'New orders in this zone use the new fee.' }),
    '-1': () => ({ title: 'The fee must be 0 or more.', fix: 'Enter a valid amount.' }),
    '-3': () => ({ title: 'Only a Super Admin can change delivery fees.', fix: 'Ask a Super Admin.' })
  },

  /* ---------- vouchers & customers ---------- */
  issueVoucher: {
    0: c => ({ title: `The voucher ${c.code} was issued to ${c.customer}.`, fix: 'It appears in their checkout until it expires.' }),
    '-1': () => ({ title: 'The voucher details are not valid.', fix: 'Pick a customer, enter a code, an amount above 0 (a percentage must be 1 to 50) and an expiry date from today on.' }),
    '-2': c => ({ title: `The promo code ${c.code} already exists.`, fix: 'Choose another code.' }),
    '-3': c => ({ title: `${c.customer || 'This customer'} is blacklisted and cannot receive vouchers.`, fix: 'Lift the blacklist first if this is a mistake.' })
  },
  blacklist: {
    0: c => ({ title: `${c.customer} is blacklisted.`, fix: 'Their open orders were cancelled and refunded, and their unused vouchers removed.' }),
    '-1': () => ({ title: 'Blacklisting needs a reason.', fix: 'Write the reason and try again.' }),
    '-3': c => ({ title: `${c.customer || 'This customer'} has no address in your zone.`, fix: 'Only the Super Admin or the admin of their zone can blacklist them.' }),
    '-4': c => ({ title: `${c.customer || 'This customer'} is already blacklisted.`, fix: 'Nothing to do.' })
  },
  lift: {
    0: c => ({ title: `${c.customer} can use the platform again.`, fix: 'They can sign in and order now.' }),
    '-3': c => ({ title: `Only ${c.owner || 'the admin who set it'} can lift this blacklist.`, fix: 'Ask that admin to lift it.' }),
    '-4': () => ({ title: 'This customer is not blacklisted any more.', fix: 'Refresh the list.' })
  },

  /* ---------- partner ---------- */
  registerBusiness: {
    0: c => ({ title: `${c.name} was sent for approval.`, fix: 'An admin reviews it; you will see the status on your home page.' }),
    '-1': () => ({ title: 'Some business details are missing or not valid.', fix: 'Fill in the name, zone, hours, a delivery time above 0 minutes and the type details. The phone must be 11 digits.' }),
    '-2': () => ({ title: 'You already have a business that is not rejected.', fix: 'A business can be registered again only after it is Rejected. Edit your hours, website and phones instead.' }),
    '-3': () => ({ title: 'Only a partner account can register a business.', fix: 'Sign in with your partner account.' })
  },
  updateBusiness: {
    0: () => ({ title: 'Your business details were saved.', fix: 'Customers see the change right away.' }),
    '-1': () => ({ title: 'Some details are not valid.', fix: 'The phone must be exactly 11 digits.' }),
    '-2': c => ({ title: `The phone ${c.phone} is already listed for your business.`, fix: 'Enter a different number.' })
  },
  upsertProduct: {
    0: c => ({ title: c.edit ? `${c.name} was updated.` : `${c.name} was added to your menu.`, fix: c.available ? 'Customers can order it now (once your business is Active).' : 'It stays hidden until you reactivate it.' }),
    '-1': c => ({ title: 'The product details are not valid.', fix: 'Enter a name, a category and a price above 0.' + (c.edit ? ' The current discount must stay within 50% of the new price: lower the discount first.' : '') }),
    '-3': () => ({ title: 'This product belongs to another business.', fix: 'You can only edit your own products.' }),
    '-4': () => ({ title: 'Your business is suspended, so products cannot be added or edited.', fix: 'Contact an admin to reinstate your business.' })
  },
  toggleProduct: {
    0: c => ({ title: c.on ? `${c.name} is available again.` : `${c.name} is now hidden from customers.`, fix: c.on ? 'Customers can order it.' : 'Reactivate it whenever you are ready.' }),
    '-1': () => ({ title: 'This product could not be found.', fix: 'Refresh your product list.' }),
    '-4': () => ({ title: 'Your business is suspended, so products cannot be reactivated.', fix: 'Contact an admin to reinstate your business.' })
  },
  promotion: {
    0: c => ({ title: Number(c.discount) > 0 ? `${c.name} now has ${money(c.discount)} off.` : `The discount on ${c.name} was removed.`, fix: 'The new price shows to customers right away.' }),
    '-1': c => ({ title: 'Sorry, the discount can’t be more than half the price.', fix: c.max != null ? `The most you can give on this product is ${money(c.max)}. Enter a smaller amount.` : 'Enter a smaller amount.' })
  },

  /* ---------- rider ---------- */
  availability: {
    0: c => ({ title: c.on ? 'You are online. New deliveries can be assigned to you.' : 'You are offline. No new deliveries will be assigned to you.', fix: 'Switch again at any time.' }),
    '-1': () => ({ title: 'Choose Online or Offline.', fix: 'Use the switch on the page.' }),
    '-3': () => ({ title: 'Only riders can change availability.', fix: 'Sign in with your rider account.' })
  },
  pickedUp: {
    0: c => ({ title: `Order #${c.order} from ${c.business} is picked up.`, fix: 'Head to the customer and mark it Delivered on arrival.' }),
    '-1': () => ({ title: 'This delivery could not be found.', fix: 'Refresh your deliveries.' }),
    '-4': () => ({ title: 'This delivery is not waiting for pick-up.', fix: 'It was already picked up or cancelled. Refresh the page.' })
  },
  delivered: {
    0: c => ({ title: `Order #${c.order} is delivered. Well done!`, fix: 'It moves to your delivery history.' }),
    '-1': () => ({ title: 'This delivery could not be found.', fix: 'Refresh your deliveries.' }),
    '-4': () => ({ title: 'This delivery has not been picked up yet.', fix: 'Mark it Picked Up first, then Delivered.' })
  },

  /* ---------- customer ---------- */
  addAddress: {
    0: () => ({ title: 'Your new address was saved and is now your active address.', fix: 'Businesses of its zone are shown to you now.' }),
    '-1': () => ({ title: 'The address needs a description and a zone.', fix: 'Fill in both and try again.' }),
    '-3': () => ({ title: 'Only customers can add addresses.', fix: 'Sign in with your customer account.' })
  },
  updateAddress: {
    0: () => ({ title: 'The address was updated.', fix: '' }),
    '-1': () => ({ title: 'The address needs a description and a zone.', fix: 'Fill in both and try again.' }),
    '-3': () => ({ title: 'This address belongs to another account.', fix: 'You can only change your own addresses.' }),
    '-4': () => ({ title: 'An order on its way is going to this address, so it cannot be changed now.', fix: 'Try again after the order is delivered.' })
  },
  deleteAddress: {
    0: () => ({ title: 'The address was deleted.', fix: 'If it was active, your first remaining address is active now.' }),
    '-1': () => ({ title: 'This address could not be found.', fix: 'Refresh the page.' }),
    '-3': () => ({ title: 'This address belongs to another account.', fix: 'You can only delete your own addresses.' }),
    '-4': () => ({ title: 'This address has a cart or past orders, so it cannot be deleted.', fix: 'Edit its description instead, or simply choose another active address.' })
  },
  activeAddress: {
    0: c => ({ title: `You are now ordering to ${c.address}.`, fix: 'Businesses and your cart follow this address.' }),
    '-3': () => ({ title: 'This address is not one of yours.', fix: 'Pick one of your saved addresses.' })
  },
  addCard: {
    0: c => ({ title: `Card ending in ${c.last4} was saved.`, fix: 'You can pay with it at checkout.' }),
    '-1': () => ({ title: 'The card details are not valid.', fix: 'Enter the 16-digit number, the holder name and an expiry date that has not passed.' }),
    '-2': c => ({ title: `The card ending in ${c.last4} is already saved.`, fix: 'Use the saved card, or add a different one.' }),
    '-3': () => ({ title: 'Only customers can save cards.', fix: 'Sign in with your customer account.' })
  },
  createCart: {
    0: () => ({ title: 'Your cart is ready.', fix: 'Add products from any business in your zone.' }),
    '-1': () => ({ title: 'You need an active address before you can start a cart.', fix: 'Add an address in My addresses.' }),
    '-2': () => ({ title: 'You already have a cart for this address.', fix: 'Keep adding to it, or check it out.' }),
    '-3': () => ({ title: 'Your account is blacklisted, so you cannot order.', fix: 'Contact support.' })
  },
  addToCart: {
    0: c => ({ title: `${c.qty} × ${c.name} added to your cart.`, fix: '' }),
    '-1': () => ({ title: 'Choose a quantity of at least 1.', fix: 'Pick the quantity and add again.' }),
    '-4': () => ({ title: 'This product cannot be added right now.', fix: 'It may be unavailable, its business may be suspended, or your cart belongs to another address. Refresh the page and try again.' }),
    '-5': c => ({ title: `${c.business || 'This business'} does not deliver to your active address.`, fix: 'Change your active address to its zone, or choose a business near you.' }),
    '-6': c => ({ title: 'Sorry, you can’t order more than 10 of one product.', fix: c.inCart ? `You already have ${c.inCart} in your cart, so you can add up to ${Math.max(0, 10 - c.inCart)} more.` : 'Lower the quantity to 10 or less.' })
  },
  removeFromCart: {
    0: c => ({ title: `${c.name} was removed from your cart.`, fix: '' }),
    '-1': () => ({ title: 'This product is not in your cart any more.', fix: 'Refresh the page.' }),
    '-4': () => ({ title: 'This cart cannot be changed now.', fix: 'It was checked out or belongs to another address. Refresh the page.' })
  },
  checkout: {
    0: c => ({ title: `Order #${c.order || ''} placed! You paid ${money(c.total)}.`, fix: 'Follow it here; riders were assigned to each part.' }),
    '-1': () => ({ title: 'The payment details are not valid.', fix: 'Choose Cash, Card or Wallet, and if you used a voucher make sure it has not expired.' }),
    '-3': () => ({ title: 'Your account is blacklisted, or this voucher is not yours, so you cannot check out.', fix: 'Remove the voucher, or contact support.' }),
    '-4': c => ({ title: c.reason || 'Something in your cart cannot be ordered right now.', fix: c.reasonFix || 'A product became unavailable, a business is closed or suspended, or the voucher was already used. Remove those items or the voucher, then try again.' }),
    '-5': () => ({ title: 'Some products come from a business outside the zone of your active address.', fix: 'Remove them, or change your active address.' }),
    '-7': c => ({ title: c.method === 'Wallet' ? 'Your wallet balance is not enough for this order.' : 'This card cannot be used.', fix: c.method === 'Wallet' ? 'Choose Cash or Card.' : 'Pick a saved card that has not expired, or add a new card.' }),
    '-8': () => ({ title: 'No rider is available in your zone right now.', fix: 'Try again in a few minutes.' }),
    '-9': () => ({ title: 'Your cart is empty.', fix: 'Add products before checking out.' })
  },
  cancelOrder: {
    0: c => ({ title: `Order #${c.order} was cancelled.`, fix: c.refund > 0 ? `${money(c.refund)} went back to your wallet.` : 'You paid cash, so nothing was charged.' }),
    '-1': () => ({ title: 'This order could not be found.', fix: 'Refresh your orders.' }),
    '-4': () => ({ title: 'This order cannot be cancelled because a part of it was already picked up or it is already cancelled.', fix: 'Wait for it to arrive; you can leave feedback after.' })
  },
  reorder: {
    0: c => ({ title: `Order #${c.order} was copied into a new cart.`, fix: 'Review it and check out. Products no longer available were left out.' }),
    '-1': () => ({ title: 'This order could not be found.', fix: 'Refresh your orders.' }),
    '-2': () => ({ title: 'This address already has an active cart.', fix: 'Check out or empty that cart first, or choose another address.' }),
    '-3': () => ({ title: 'You cannot reorder to this address.', fix: 'Pick one of your own addresses.' }),
    '-5': c => ({ title: `The address must be in ${c.zone || 'the zone of the original order'}.`, fix: 'Choose an address in that zone, or add one.' }),
    '-9': () => ({ title: 'None of the products of this order can be ordered now.', fix: 'Browse the businesses for something similar.' })
  },
  feedback: {
    0: c => ({ title: `Thanks! Your review of ${c.business} was posted.`, fix: '' }),
    '-1': () => ({ title: 'Your review needs a headline and a rating from 1 to 5 stars.', fix: 'Fill them in and send again.' }),
    '-2': () => ({ title: 'You already reviewed this part of the order.', fix: 'Each delivered part can be reviewed once.' }),
    '-4': () => ({ title: 'You can review only after this part is delivered.', fix: 'Come back after it arrives.' })
  },
  rateRider: {
    0: c => ({ title: `Thanks! You rated ${c.rider} ${c.stars} star${c.stars > 1 ? 's' : ''}.`, fix: '' }),
    '-1': () => ({ title: 'Pick 1 to 5 stars.', fix: 'Tap a star and send again.' }),
    '-2': () => ({ title: 'You already rated this rider for this delivery.', fix: '' }),
    '-4': () => ({ title: 'You can rate the rider only after this part is delivered.', fix: 'Come back after it arrives.' })
  },
  favorite: {
    0: c => ({ title: c.added ? `${c.name} was added to your favorites.` : `${c.name} was removed from your favorites.`, fix: '' }),
    '-1': () => ({ title: 'This item could not be found.', fix: 'Refresh the page.' }),
    '-3': () => ({ title: 'Only customers can keep favorites.', fix: 'Sign in with your customer account.' })
  }
};

/* Generic wording, used when an action has no specific text for a code. */
const GENERIC = {
  '-1': { title: 'Some details are missing or not valid.', fix: 'Check the highlighted fields and try again.' },
  '-2': { title: 'This already exists.', fix: 'Choose a different value.' },
  '-3': { title: 'You are not allowed to do this.', fix: 'Sign in with an account that has this permission.' },
  '-4': { title: 'This cannot be done in its current state.', fix: 'Refresh the page to see the latest status.' },
  '-5': { title: 'This is outside the zone of your active address.', fix: 'Change your active address or choose another business.' },
  '-6': { title: 'This is over the allowed limit.', fix: 'Lower the amount.' },
  '-7': { title: 'The payment cannot be made.', fix: 'Choose another payment method.' },
  '-8': { title: 'No rider is available right now.', fix: 'Try again in a few minutes.' },
  '-9': { title: 'There is nothing to process.', fix: 'Add items first.' }
};

function message(action, rc, ctx = {}) {
  const table = M[action] || {};
  // "reject" shares the wording of "approve" for its error codes
  const fallback = action === 'reject' ? M.approve : {};
  const f = table[String(rc)] || fallback[String(rc)];
  let m;
  if (f) m = f(ctx);
  else if (rc === 0) m = { title: 'Done.', fix: '' };
  else m = GENERIC[String(rc)] || { title: 'This action could not be completed.', fix: 'Please try again.' };
  return { type: rc === 0 ? 'success' : 'error', title: m.title, fix: m.fix };
}

const DB_ERROR = {
  type: 'error',
  title: 'We could not reach the database just now.',
  fix: 'Please try again in a moment. If it keeps happening, check that SQL Server is running.'
};

module.exports = { message, DB_ERROR, money };
