/**
 * historyStore.js
 *
 * In-memory time-series store for price history.
 *
 * - On startup: pre-seeds 7 days × 24 hours of synthetic hourly history
 *   for every (product, store, pincode) combination using the price engine
 *   with synthetic past timestamps.
 * - Every 5 minutes: appends the current live price as a new snapshot.
 * - GET /api/products/:id/history returns the last 7 days of daily
 *   averaged prices (same shape as the old mockData getPriceHistory).
 */

const { PRODUCTS, STORE_IDS } = require('../data/products');
const { computePrice } = require('./priceEngine');

const PINCODES = ['560001', '110001', '400001', '600001'];

// history[productId][store][pincode] = Array<{ ts: Date, price: number }>
const history = {};

function seedHistory() {
  const now = Date.now();
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;

  for (const product of PRODUCTS) {
    history[product.id] = {};
    for (const store of STORE_IDS) {
      history[product.id][store] = {};
      for (const pincode of PINCODES) {
        const entries = [];
        // One snapshot per hour for 7 days (= 168 entries)
        for (let i = 168; i >= 0; i--) {
          const ts = new Date(now - i * 60 * 60 * 1000);
          const { price } = computePrice(product.id, store, pincode, ts);
          entries.push({ ts, price });
        }
        history[product.id][store][pincode] = entries;
      }
    }
  }
  console.log('[historyStore] Pre-seeded 7-day history for', PRODUCTS.length, 'products');
}

function appendSnapshot() {
  const now = new Date();
  for (const product of PRODUCTS) {
    for (const store of STORE_IDS) {
      for (const pincode of PINCODES) {
        const { price } = computePrice(product.id, store, pincode, now);
        const arr = history[product.id]?.[store]?.[pincode];
        if (arr) {
          arr.push({ ts: now, price });
          // Keep only last 200 entries per series to bound memory
          if (arr.length > 200) arr.splice(0, arr.length - 200);
        }
      }
    }
  }
}

/**
 * Returns 7 daily price points (Mon–Sun label, average price for that day).
 * Compatible with the old mockData getPriceHistory() shape.
 */
function getDailyHistory(productId, store, pincode) {
  const arr = history[productId]?.[store]?.[pincode] ?? [];
  if (arr.length === 0) return [];

  const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const dayBuckets = {};

  for (const { ts, price } of arr) {
    const d = new Date(ts);
    const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
    const label = DAY_LABELS[d.getDay()];
    if (!dayBuckets[key]) dayBuckets[key] = { label, prices: [] };
    dayBuckets[key].prices.push(price);
  }

  return Object.values(dayBuckets)
    .slice(-7) // last 7 days
    .map(({ label, prices }) => ({
      day: label,
      price: Math.round(prices.reduce((s, p) => s + p, 0) / prices.length),
    }));
}

// Seed on module load, then snapshot every 5 minutes
seedHistory();
setInterval(appendSnapshot, 5 * 60 * 1000);

module.exports = { getDailyHistory };
