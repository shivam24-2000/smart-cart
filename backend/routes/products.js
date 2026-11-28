/**
 * products.js — route handlers
 *
 * GET /api/products
 *   Query params: pincode (required), search (optional), category (optional)
 *   Returns: GroceryItem[]; each store price has source "live" (scraped) or "estimate" (priceEngine)
 *
 * GET /api/products/:id/history
 *   Query params: pincode (required), store (required)
 *   Returns: 7-day daily price history array
 */

const router = require('express').Router();
const { PRODUCTS, STORE_IDS }    = require('../data/products');
const { computePrice }           = require('../services/priceEngine');
const { getDailyHistory }        = require('../services/historyStore');
const { getLivePrice, notePincode } = require('../services/scraper');

const SEARCH_URLS = {
  blinkit:   (q) => `https://blinkit.com/s/?q=${encodeURIComponent(q)}`,
  zepto:     (q) => `https://www.zeptonow.com/search?query=${encodeURIComponent(q)}`,
  swiggy:    (q) => `https://www.swiggy.com/instamart/search?custom_back=true&query=${encodeURIComponent(q)}`,
  bigbasket: (q) => `https://www.bigbasket.com/ps/?q=${encodeURIComponent(q)}`,
};

// GET /api/products
// Each store price carries `source`: 'live' (scraped from the store) or 'estimate'
// (modelled by priceEngine because we have no live data for that store/pincode).
router.get('/', (req, res) => {
  const { pincode = '560001', search = '', category = 'All' } = req.query;
  notePincode(pincode);

  let filtered = PRODUCTS;
  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(
      (p) => p.name.toLowerCase().includes(q) || p.brand.toLowerCase().includes(q)
    );
  }
  if (category && category !== 'All') {
    filtered = filtered.filter((p) => p.category === category);
  }

  const now = new Date();
  const result = filtered.map(({ match, ...product }) => {
    const stores = {};
    for (const store of STORE_IDS) {
      const live = getLivePrice(store, pincode, product.id);
      if (live) {
        stores[store] = {
          price: live.price,
          originalPrice: live.originalPrice,
          inStock: live.inStock,
          deliveryTime: live.deliveryTime,
          source: 'live',
          updatedAt: live.updatedAt,
          url: live.url,
        };
      } else {
        const est = computePrice(product.id, store, pincode, now);
        stores[store] = {
          price: est.price,
          originalPrice: est.originalPrice,
          inStock: true, // unknown — we don't pretend to know stock for estimates
          deliveryTime: est.deliveryTime,
          source: 'estimate',
          url: SEARCH_URLS[store](match?.query || product.name),
        };
      }
    }
    return { ...product, stores };
  });

  res.json({ products: result, fetchedAt: now.toISOString() });
});

// GET /api/products/:id/history?pincode=560001&store=zepto
router.get('/:id/history', (req, res) => {
  const { id } = req.params;
  const { pincode = '560001', store = 'zepto' } = req.query;

  const history = getDailyHistory(id, store, pincode);
  res.json({ history, productId: id, store, pincode });
});

module.exports = router;
