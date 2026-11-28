/**
 * server.js — SmartCart Dynamic Price API
 *
 * Start with:  node server.js
 * Dev mode:    node --watch server.js  (Node 18+)
 *
 * Default port: 3001
 */

const express = require('express');
const cors    = require('cors');

const app  = express();
const PORT = process.env.PORT || 3001;

// ─── Middleware ────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// Request logger
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
  next();
});

// ─── Routes ────────────────────────────────────────────────────────────────
app.use('/api/products',    require('./routes/products'));
app.use('/api/stores',      require('./routes/stores'));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// ─── Safety net ────────────────────────────────────────────────────────────
// A failure in a background job (e.g. the scraper) must never take down the
// price API, so log stray async errors instead of letting Node exit.
process.on('unhandledRejection', (err) => {
  console.error('[server] Unhandled rejection (kept running):', err && err.message ? err.message.split('\n')[0] : err);
});

// ─── Background Jobs ───────────────────────────────────────────────────────
const { scrapeAll } = require('./services/scraper');

// Live price scrape 5 s after boot, then every 30 minutes.
// Set SCRAPE=0 to run on estimates only (no browser).
if (process.env.SCRAPE !== '0') {
  setTimeout(() => {
    scrapeAll();
    setInterval(scrapeAll, 30 * 60 * 1000);
  }, 5000);
}

// 404 fallback
app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ─── Start ─────────────────────────────────────────────────────────────────
app.listen(PORT, '0.0.0.0', () => {
  console.log('');
  console.log('┌─────────────────────────────────────────────────┐');
  console.log('│  🛒  SmartCart Dynamic Price API                │');
  console.log(`│  Listening on http://0.0.0.0:${PORT}              │`);
  console.log('│                                                  │');
  console.log('│  Endpoints:                                      │');
  console.log('│  GET /api/products?pincode=560001                │');
  console.log('│  GET /api/products/:id/history?pincode=&store=   │');
  console.log('│  GET /api/stores                                 │');
    console.log('│  GET /health                                     │');
  console.log('└─────────────────────────────────────────────────┘');
  console.log('');
});
