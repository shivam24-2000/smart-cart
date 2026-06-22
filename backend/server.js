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
app.use('/api/flash-deals', require('./routes/flashDeals'));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// ─── Background Jobs ───────────────────────────────────────────────────────
const { scrapeBlinkit } = require('./services/scraper');

// Start initial scrape 5 seconds after boot, then every 30 minutes
setTimeout(() => {
  scrapeBlinkit();
  setInterval(scrapeBlinkit, 30 * 60 * 1000);
}, 5000);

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
  console.log('│  GET /api/flash-deals                            │');
  console.log('│  GET /health                                     │');
  console.log('└─────────────────────────────────────────────────┘');
  console.log('');
});
