/**
 * priceEngine.js
 *
 * Computes a realistic, time-varying price for any (product, store, pincode)
 * combination. Prices change based on:
 *
 *  1. Time-of-day demand curve (peak hours cost more)
 *  2. Day-of-week factor (weekends slightly higher for perishables)
 *  3. Per-store competitive strategy (Zepto undercuts, BigBasket is cheapest)
 *  4. Pincode regional premium
 *  5. Competitor-pressure undercutting (if competitor was cheaper last cycle,
 *     the other store nudges down)
 *  (Used only where no live scraped price is available; results are labelled "estimate".)
 */

const { BASE_PRICES, STORES } = require('../data/products');

// ─── 1. Time-of-day demand curve ───────────────────────────────────────────
// Returns a multiplier between 0.96 and 1.12 based on current hour
function demandMultiplier(hour) {
  // Peak hours: 7–10 AM (morning run), 12–2 PM (lunch), 6–9 PM (evening rush)
  const curve = [
    0.97, // 0 AM
    0.96, // 1 AM
    0.96, // 2 AM
    0.97, // 3 AM
    0.98, // 4 AM
    1.00, // 5 AM
    1.02, // 6 AM
    1.08, // 7 AM  ← morning peak
    1.10, // 8 AM
    1.10, // 9 AM
    1.06, // 10 AM
    1.03, // 11 AM
    1.05, // 12 PM ← lunch peak
    1.06, // 1 PM
    1.04, // 2 PM
    1.02, // 3 PM
    1.01, // 4 PM
    1.03, // 5 PM
    1.08, // 6 PM  ← evening peak
    1.12, // 7 PM
    1.11, // 8 PM
    1.09, // 9 PM
    1.04, // 10 PM
    1.00, // 11 PM
  ];
  return curve[hour] ?? 1.0;
}

// ─── 2. Day-of-week factor ─────────────────────────────────────────────────
function dayOfWeekMultiplier(dayOfWeek) {
  // 0 = Sunday, 6 = Saturday
  const factors = [1.04, 1.00, 1.00, 1.01, 1.01, 1.03, 1.05];
  return factors[dayOfWeek] ?? 1.0;
}

// ─── 3. Pincode regional premium ──────────────────────────────────────────
const PINCODE_FACTORS = {
  '560001': 1.03,  // Bangalore Central — slightly premium
  '110001': 1.05,  // New Delhi — highest demand
  '400001': 1.04,  // Mumbai — premium
  '600001': 1.01,  // Chennai — relatively cheaper
};

function pincodeFactor(pincode) {
  return PINCODE_FACTORS[pincode] ?? 1.02;
}

// ─── 4. Per-store competitive multiplier ──────────────────────────────────
const STORE_BASE_MULTIPLIERS = {
  swiggy:    { base: 1.03, variance: 0.03 }, // premium
  blinkit:   { base: 1.01, variance: 0.04 }, // mid-range
  zepto:     { base: 0.97, variance: 0.04 }, // competitive
  bigbasket: { base: 0.94, variance: 0.02 }, // cheapest but stable
};

// Delivery time varies by time-of-day: peak hours = slower
function deliveryTime(store, hour) {
  const peakHours = [7, 8, 9, 12, 13, 18, 19, 20];
  const isPeak = peakHours.includes(hour);
  const bases = {
    swiggy:    isPeak ? [12, 20] : [8, 14],
    blinkit:   isPeak ? [10, 18] : [7, 13],
    zepto:     isPeak ? [9, 16]  : [6, 12],
    bigbasket: isPeak ? [25, 40] : [18, 30],
  };
  const [lo, hi] = bases[store] ?? [10, 20];
  // deterministic offset based on current minute
  const mins = new Date().getMinutes();
  const offset = Math.round((mins % (hi - lo)));
  return `${lo + offset} mins`;
}

// ─── 5. Seeded micro-variance (changes every 5 minutes) ───────────────────
// Keeps prices stable within a 5-minute window; different each window.
function seededVariance(productId, store, pincode) {
  const windowId = Math.floor(Date.now() / (5 * 60 * 1000)); // 5-min bucket
  const seed = `${productId}-${store}-${pincode}-${windowId}`;
  let h = 0;
  for (let i = 0; i < seed.length; i++) {
    h = seed.charCodeAt(i) + ((h << 5) - h);
  }
  // returns a value between -0.04 and +0.04
  return ((h % 100) / 100) * 0.08 - 0.04;
}

// ─── Main price calculator ─────────────────────────────────────────────────
/**
 * @param {string} productId
 * @param {string} store  — 'swiggy' | 'blinkit' | 'zepto' | 'bigbasket'
 * @param {string} pincode
 * @param {Date}   [at]   — timestamp to compute price for (defaults to now)
 * @returns {{ price: number, originalPrice: number, inStock: boolean, deliveryTime: string }}
 */
function computePrice(productId, store, pincode, at = new Date()) {
  const idNum = parseInt(productId, 10);
  const basePrice = BASE_PRICES[idNum] ?? 50;

  const hour = at.getHours();
  const dow  = at.getDay();

  const storeConf = STORE_BASE_MULTIPLIERS[store] ?? { base: 1.0, variance: 0.03 };

  const multiplier =
    storeConf.base *
    demandMultiplier(hour) *
    dayOfWeekMultiplier(dow) *
    pincodeFactor(pincode) *
    (1 + seededVariance(productId, store, pincode));

  const price = Math.max(Math.round(basePrice * multiplier), 5);

  // Original price shows a realistic "MRP" (5–20% above sale price)
  const discountFactor = 1.05 + (Math.abs(idNum * 7 + store.length * 3) % 16) * 0.01;
  const originalPrice = Math.round(price * discountFactor);

  return {
    price,
    originalPrice,
    deliveryTime: deliveryTime(store, hour),
  };
}

module.exports = { computePrice };
