/**
 * products.js — route handlers
 *
 * GET /api/products
 *   Query params: pincode (required), search (optional), category (optional)
 *   Returns: array of GroceryItem with live prices from priceEngine + stock from stockEngine
 *
 * GET /api/products/:id/history
 *   Query params: pincode (required), store (required)
 *   Returns: 7-day daily price history array
 */

const router = require('express').Router();
const { PRODUCTS, STORE_IDS } = require('../data/products');
const { computePrice }         = require('../services/priceEngine');
const { isInStock }            = require('../services/stockEngine');
const { getDailyHistory }      = require('../services/historyStore');
const { getScrapedData }       = require('../services/scraper');

// GET /api/products
router.get('/', (req, res) => {
  const { pincode = '560001', search = '', category = 'All' } = req.query;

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

  const result = filtered.map((product) => {
    const stores = {};
    for (const store of STORE_IDS) {
      let { price, originalPrice, deliveryTime } = computePrice(product.id, store, pincode, now);
      let inStock = isInStock(product.id, store);
      
      // Override with real scraped data if available (currently Blinkit only)
      if (store === 'blinkit') {
        const liveData = getScrapedData(product.id);
        if (liveData) {
          price = liveData.price;
          originalPrice = liveData.originalPrice;
          deliveryTime = liveData.deliveryTime;
          inStock = true; // if scraped successfully, it's in stock
        }
      }

      stores[store] = {
        price,
        originalPrice,
        inStock,
        deliveryTime,
      };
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
