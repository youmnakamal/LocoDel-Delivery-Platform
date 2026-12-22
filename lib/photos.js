/*
 * Real photos for shops, people and products.
 * All photos are from Unsplash and free to use under the Unsplash License
 * (https://unsplash.com/license). They load from the internet; when there is
 * no connection, each page shows its drawn fallback instead (onerror removes the image).
 * A photo is picked by matching words in the business or product name, description and category.
 */
const fs = require('fs');
const path = require('path');

/*
 * Your own pictures win: put files in public/shops/<business id>-<any name>/
 *   logo.png   cover.jpg   team.jpg   product-<product id>.jpg
 * (png, jpg, jpeg, webp or svg). Anything missing falls back to the Unsplash photo.
 */
const SHOPS_DIR = path.join(__dirname, '..', 'public', 'shops');
function ownFile(businessId, base) {
  let dirs;
  try { dirs = fs.readdirSync(SHOPS_DIR); } catch (e) { return null; }
  // Product ids are unique across shops, so a product photo is found even when the shop is not known
  const look = businessId == null
    ? (base.startsWith('product-') ? dirs : [])
    : dirs.filter(d => d === String(businessId) || d.startsWith(businessId + '-'));
  const re = new RegExp('^' + base + '\\.(png|jpe?g|webp|svg|avif)$', 'i');
  for (const dir of look) {
    let files;
    try { files = fs.readdirSync(path.join(SHOPS_DIR, dir)); } catch (e) { continue; }
    const f = files.find(n => re.test(n));
    if (f) return `/public/shops/${encodeURIComponent(dir)}/${encodeURIComponent(f)}`;
  }
  return null;
}

/* The shop's logo, or null (then the page shows its initials) */
function logo(b) {
  return ownFile(b.business_id, 'logo');
}

const url = (id, w, h) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&h=${h}&q=72`;

// [words to look for, photo id, description used as alt text]
const COVERS = [
  [/pizza|italian/i, 'photo-1622880833523-7cf1c0bd4296', 'A pizza baking in a wood-fired oven'],
  [/sushi|japan/i, 'photo-1553621042-f6e147245754', 'A platter of different sushi'],
  [/grill|kebab|kofta|bbq|barbecue|meat/i, 'photo-1603360946369-dc9bb6258143', 'Grilled meat skewers with fries and pita bread'],
  [/sweet|dessert|konafa|kunafa|basbousa|cake|bakery/i, 'photo-1761828122856-8703baac8e86', 'Golden baklava with chopped pistachios'],
  [/koshar|egypt|fast food|foul|falafel/i, 'photo-1682862279256-b2a9e4f3d22c', 'A table full of Egyptian dishes'],
  [/pharma|medic|drug|health/i, 'photo-1765031092161-a9ebe556117e', 'Inside a well-stocked pharmacy']
];
const COVER_DEFAULT = {
  Restaurant: ['photo-1748540459503-19efc015143b', 'A spread of food ready to eat'],
  Pharmacy: ['photo-1580281657527-47f249e8f4df', 'A pharmacist reaching for medicine on a shelf']
};

// The people behind the business
const TEAM = [
  [/pizza|italian/i, 'photo-1757621788643-395dc581dc6d', 'A chef preparing food next to a large pizza oven', 'Our pizzaiolo at the oven'],
  [/sushi|japan/i, 'photo-1761095596591-a56b0296c190', 'Two chefs preparing food in a kitchen', 'Our chefs roll every order fresh'],
  [/grill|kebab|kofta|meat/i, 'photo-1730082460730-573793ec7c8f', 'A cook grilling food with tongs', 'Grilled over charcoal, to order'],
  [/pharma|medic|drug|health/i, 'photo-1576091358783-a212ec293ff3', 'A pharmacist showing a pill bottle to a customer', 'Our pharmacists are here to help']
];
const TEAM_DEFAULT = {
  Restaurant: ['photo-1600565193348-f74bd3c7ccdf', 'A chef in a white uniform cooking', 'Cooked fresh in our kitchen'],
  Pharmacy: ['photo-1576091358783-a212ec293ff3', 'A pharmacist showing a pill bottle to a customer', 'Our pharmacists are here to help']
};

const PRODUCTS = [
  [/rice pudding|roz|pudding/i, 'photo-1777613112969-d7511ddfbe15', 'A bowl of creamy rice pudding'],
  [/koshar/i, 'photo-1661994215679-cde7c2c5c060', 'A table full of Egyptian food'],
  [/feteer|hawawshi|pastry|pie|bread/i, 'photo-1521791697570-e1f13d0b81d0', 'Freshly baked pastries'],
  [/pepperoni/i, 'photo-1621538997517-58ce53933faa', 'A pizza on a white plate'],
  [/pizza|margherita/i, 'photo-1579751626657-72bc17010498', 'A pizza on a wooden table'],
  [/tiramisu/i, 'photo-1782458786741-eb404fea310a', 'A plate of tiramisu'],
  [/ice cream|gelato/i, 'photo-1568627175730-73d05bd69ca9', 'A tub of ice cream'],
  [/basbousa|konafa|kunafa|baklava|sweet/i, 'photo-1772729294786-7a264601887b', 'Baklava with nuts in a glass bowl'],
  [/salmon|sushi|roll|maki/i, 'photo-1579584425555-c3ce17fd4351', 'Salmon sushi rolls'],
  [/soup|miso/i, 'photo-1763470260582-894ae15f43bb', 'A bowl of miso soup'],
  [/sandwich|shawarma|wrap/i, 'photo-1529006557810-274b9b2fc783', 'A beef shawarma sandwich'],
  [/grill|kebab|kofta|chicken|meat/i, 'photo-1555939594-58d7cb561ad1', 'Grilled meat and vegetables'],
  [/vitamin|supplement|omega/i, 'photo-1707129785947-ddc627a8bab9', 'Vitamin capsules with citrus slices'],
  [/sanitizer|soap|hygiene|wash/i, 'photo-1608564348103-2b78891150cf', 'A bottle of hand sanitising gel'],
  [/mask/i, 'photo-1598971037244-8310c3f886b8', 'A woman wearing a face mask'],
  [/panadol|aspirin|pain|tablet|pill|brufen|paracetamol/i, 'photo-1587854692152-cbe660dbde88', 'Medicine tablets'],
  [/dessert|cake/i, 'photo-1782458786741-eb404fea310a', 'A dessert on a plate'],
  [/main|dish|meal/i, 'photo-1748540459503-19efc015143b', 'A spread of food']
];
const PRODUCT_DEFAULT = {
  Restaurant: ['photo-1748540459503-19efc015143b', 'A dish of food'],
  Pharmacy: ['photo-1512069772995-ec65ed45afd6', 'Assorted medicine']
};

function guessType(text) {
  return /pharma|medic|drug|vitamin|pain|hygiene|tablet/i.test(text || '') ? 'Pharmacy' : 'Restaurant';
}
function pick(list, text) {
  return list.find(([re]) => re.test(text || ''));
}

/*
 * No photo of its own: a default picture that comes with the website, so nothing depends on the internet.
 *   Restaurant = "R", Pharmacy = "PH", Product = "P" (public/img/default).
 */
const DEF = '/public/img/default/';
const isPharmacy = (type, text) => (type || guessType(text)) === 'Pharmacy';

/* Cover photo of a business: { src, alt } */
function cover(b) {
  const text = [b.business_name, b.description, b.business_type, b.subtype, b.cuisine_type, b.food_category, b.pharmacy_type].join(' ');
  const own = ownFile(b.business_id, 'cover');
  if (own) return { src: own, alt: 'Photo of ' + (b.business_name || 'the shop') };
  const ph = isPharmacy(b.business_type, text);
  return { src: DEF + (ph ? 'pharmacy' : 'restaurant') + '-cover.jpg', alt: (ph ? 'Pharmacy' : 'Restaurant') + ' picture', isDefault: true };
}

/* The shop's logo: its own, or the R / PH default */
function logoOrDefault(b) {
  const own = ownFile(b.business_id, 'logo');
  if (own) return own;
  const text = [b.business_name, b.description, b.business_type].join(' ');
  return DEF + (isPharmacy(b.business_type, text) ? 'pharmacy' : 'restaurant') + '-logo.jpg';
}

/* A photo of the people at the business, only when the shop has its own team.jpg; else null */
function team(b) {
  const own = ownFile(b.business_id, 'team');
  if (!own) return null;
  const ph = isPharmacy(b.business_type, [b.business_name, b.description].join(' '));
  return { src: own, alt: 'The team at ' + (b.business_name || 'the shop'), caption: ph ? 'Our pharmacists' : 'Our kitchen team' };
}

/* Photo of a product: { src, alt, fit } */
function product(p, businessType) {
  const text = [p.product_name, p.name, p.description, p.category, p.business_name].join(' ');
  const ph = isPharmacy(businessType, text);
  const own = ownFile(p.business_id, 'product-' + p.product_id);
  if (own) return { src: own, alt: p.product_name || p.name || 'Product photo', fit: ph ? 'contain' : 'cover' };
  return { src: DEF + (ph ? 'product-pharmacy' : 'product') + '.jpg', alt: 'Product picture', fit: 'cover', isDefault: true };
}

module.exports = { cover, team, product, logo: logoOrDefault, ownLogo: logo };
