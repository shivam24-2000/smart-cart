/**
 * flashDeals.js — route handler
 *
 * Picks 4 random products as "flash deals" every 30 minutes.
 * Each cycle a new set is randomly chosen with a random discount.
 */

const { PRODUCTS } = require('../data/products');

const DEAL_DURATION_MS = 30 * 60 * 1000; // 30 minutes

let currentDeals = [];
let expiresAt = 0;

const ACCENT_COLORS = ['#38BDF8', '#F59E0B', '#10B981', '#A78BFA', '#F43F5E'];
const DEAL_TAGS = ['🔥 Hot Deal', '⚡ Flash Sale', '🌟 Top Pick', '💸 Best Value', '🎯 Limited'];

function pickDeals() {
  const shuffled = [...PRODUCTS].sort(() => Math.random() - 0.5);
  currentDeals = shuffled.slice(0, 4).map((p, i) => ({
    productId: p.id,
    tag: DEAL_TAGS[i % DEAL_TAGS.length],
    discountPercent: 12 + Math.round(Math.random() * 18), // 12–30%
    accent: ACCENT_COLORS[i % ACCENT_COLORS.length],
  }));
  expiresAt = Date.now() + DEAL_DURATION_MS;
  console.log('[flashDeals] New deals picked, expires at', new Date(expiresAt).toISOString());
}

// Refresh every 30 minutes
pickDeals();
setInterval(pickDeals, DEAL_DURATION_MS);

const router = require('express').Router();

router.get('/', (req, res) => {
  // Refresh early if somehow expired
  if (Date.now() > expiresAt) pickDeals();

  res.json({
    deals: currentDeals,
    expiresAt,
    secondsRemaining: Math.max(0, Math.round((expiresAt - Date.now()) / 1000)),
  });
});

module.exports = router;
