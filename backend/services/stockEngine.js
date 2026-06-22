/**
 * stockEngine.js
 *
 * Manages in-memory stock availability for all (product, store) pairs.
 * - On startup: assigns initial stock levels with realistic probabilities
 * - Every 15 minutes: randomly restocks out-of-stock items and occasionally
 *   marks in-stock items as out-of-stock (simulates real inventory churn)
 */

const { PRODUCTS, STORE_IDS } = require('../data/products');

// Stock state: Map<`${productId}-${store}`, boolean>
const stockState = new Map();

// Per-store base availability probability
const STORE_AVAILABILITY = {
  swiggy:    0.95,
  blinkit:   0.93,
  zepto:     0.91,
  bigbasket: 0.97,
};

function initStock() {
  for (const product of PRODUCTS) {
    for (const store of STORE_IDS) {
      const prob = STORE_AVAILABILITY[store] ?? 0.93;
      stockState.set(`${product.id}-${store}`, Math.random() < prob);
    }
  }
  console.log('[stockEngine] Initialized stock state for', PRODUCTS.length * STORE_IDS.length, 'combinations');
}

function churnStock() {
  for (const [key, inStock] of stockState.entries()) {
    if (!inStock) {
      // Out-of-stock: 70% chance of restocking on each cycle
      if (Math.random() < 0.70) stockState.set(key, true);
    } else {
      // In-stock: 5% chance of going out of stock
      if (Math.random() < 0.05) stockState.set(key, false);
    }
  }
  console.log('[stockEngine] Stock churn complete at', new Date().toISOString());
}

function isInStock(productId, store) {
  const key = `${productId}-${store}`;
  if (!stockState.has(key)) {
    // Fallback if not initialised yet
    return Math.random() < 0.93;
  }
  return stockState.get(key);
}

// Initialise immediately, then churn every 15 minutes
initStock();
setInterval(churnStock, 15 * 60 * 1000);

module.exports = { isInStock };
