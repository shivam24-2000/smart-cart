/**
 * stores.js — route handler
 *
 * GET /api/stores
 * Returns store configs including current dynamic delivery time estimate.
 */

const router = require('express').Router();
const { STORES } = require('../data/products');

router.get('/', (req, res) => {
  res.json({ stores: STORES });
});

module.exports = router;
