/**
 * scraper.js — live price collection
 *
 * Only Blinkit is scraped. Zepto, Swiggy Instamart and BigBasket put their web
 * search behind bot-protection challenges (AWS WAF / Akamai); we do not try to
 * evade those. Prices for those stores are clearly marked as estimates.
 *
 * How Blinkit works:
 *  - The delivery location is taken from the gr_1_lat / gr_1_lon cookies, so we
 *    open one browser context per pincode with those cookies set.
 *  - The search page calls /v1/layout/search; we read that JSON response and
 *    pick the product that matches brand, keywords and pack size.
 */

const { chromium } = require('playwright');
const { PRODUCTS, PINCODE_COORDS } = require('../data/products');

const LIVE_TTL_MS = 2 * 60 * 60 * 1000; // live prices older than this fall back to estimates
const BLOCKED_TYPES = new Set(['image', 'media', 'font', 'stylesheet']);

// cache key: `${store}:${pincode}:${productId}` → { price, originalPrice, inStock, deliveryTime, url, name, updatedAt }
const cache = new Map();
const wantedPincodes = new Set(['560001']);
let isScraping = false;

// ─── Matching helpers ──────────────────────────────────────────────────────
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9.]+/g, ' ').replace(/\s+/g, ' ').trim();

/** "1 kg" → 1000, "500 ml" → 500, "1 L" → 1000, unknown → null (grams / millilitres) */
function unitSize(text) {
  const t = String(text || '').toLowerCase();
  const m = t.match(/(?:(\d+)\s*x\s*)?(\d+(?:\.\d+)?)\s*(kg|g|gm|gms|grams?|l|ltr|litre|liter|ml)\b/);
  if (!m) return null;
  const packs = m[1] ? parseInt(m[1], 10) : 1; // "2 x 100 g" multipacks
  const n = parseFloat(m[2]) * packs;
  const u = m[3];
  if (u === 'kg' || u === 'l' || u === 'ltr' || u === 'litre' || u === 'liter') return Math.round(n * 1000);
  return Math.round(n);
}

function pickMatch(product, items) {
  const { keywords = [], exclude = [] } = product.match || {};
  const wantSize = unitSize(product.quantity);
  const candidates = items.filter((it) => {
    const name = norm(`${it.brand} ${it.name}`);
    if (!keywords.every((k) => name.includes(norm(k)))) return false;
    if (exclude.some((k) => name.includes(norm(k)))) return false;
    // Require the same pack size, so we never compare 100 g against 500 g
    return wantSize !== null && unitSize(it.unit) === wantSize;
  });
  if (!candidates.length) return null;
  // Prefer in-stock, then cheapest
  candidates.sort((a, b) => (b.inventory > 0) - (a.inventory > 0) || a.price - b.price);
  return candidates[0];
}

function extractBlinkitItems(json) {
  const out = [];
  for (const snip of json?.response?.snippets ?? []) {
    const ci = snip?.data?.atc_action?.add_to_cart?.cart_item;
    if (!ci || typeof ci.price !== 'number') continue;
    out.push({
      id: ci.product_id,
      name: ci.display_name || ci.product_name,
      brand: ci.brand || '',
      unit: ci.unit,
      price: ci.price,
      mrp: ci.mrp || ci.price,
      inventory: ci.inventory ?? 0,
    });
  }
  return out;
}

// ─── Browser plumbing ──────────────────────────────────────────────────────
async function newBlinkitContext(browser, coords) {
  const context = await browser.newContext({
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    viewport: { width: 1280, height: 900 },
  });
  await context.addCookies([
    { name: 'gr_1_lat', value: String(coords.lat), domain: 'blinkit.com', path: '/' },
    { name: 'gr_1_lon', value: String(coords.lon), domain: 'blinkit.com', path: '/' },
  ]);
  await context.route('**/*', (route) =>
    BLOCKED_TYPES.has(route.request().resourceType()) ? route.abort() : route.continue()
  );
  return context;
}

class BlockedError extends Error {}

async function searchBlinkit(page, query) {
  // Start listening before navigating so we don't miss the response, but attach a
  // catch immediately: if goto() throws first, this promise would otherwise reject
  // later with nobody awaiting it, and an unhandled rejection kills the server.
  const searchResponse = page
    .waitForResponse((r) => r.url().includes('/v1/layout/search') && r.status() === 200, { timeout: 15000 })
    .catch(() => null);

  const nav = await page.goto(`https://blinkit.com/s/?q=${encodeURIComponent(query)}`, {
    waitUntil: 'domcontentloaded',
    timeout: 25000,
  });
  const status = nav ? nav.status() : 0;
  if (status === 403 || status === 429) throw new BlockedError(`Blinkit returned HTTP ${status}`);

  const res = await searchResponse;
  if (!res) throw new Error('search results did not load');
  const items = extractBlinkitItems(await res.json());
  const bodyText = await page.evaluate(() => document.body.innerText || '').catch(() => '');
  const eta = bodyText.match(/(\d+)\s*MINS?/i);
  return { items, deliveryTime: eta ? `${eta[1]} mins` : null };
}

const MAX_CONSECUTIVE_FAILURES = 4;

async function scrapeBlinkitPincode(browser, pincode) {
  const coords = PINCODE_COORDS[pincode];
  if (!coords) return 0;
  let context = null;
  let page = null;
  let ok = 0;
  let failuresInARow = 0;

  // (Re)open a page whenever the previous one was closed or crashed
  const ensurePage = async () => {
    if (page && !page.isClosed()) return page;
    if (context) await context.close().catch(() => {});
    context = await newBlinkitContext(browser, coords);
    page = await context.newPage();
    return page;
  };

  try {
    for (const product of PRODUCTS) {
      if (!browser.isConnected()) throw new Error('browser disconnected');
      try {
        const { items, deliveryTime } = await searchBlinkit(await ensurePage(), product.match?.query || product.name);
        failuresInARow = 0;
        const hit = pickMatch(product, items);
        if (hit) {
          cache.set(`blinkit:${pincode}:${product.id}`, {
            price: hit.price,
            originalPrice: Math.max(hit.mrp, hit.price),
            inStock: hit.inventory > 0,
            deliveryTime: deliveryTime || '10 mins',
            url: `https://blinkit.com/prn/x/prid/${hit.id}`,
            name: hit.name,
            updatedAt: new Date().toISOString(),
          });
          ok++;
          console.log(`[scraper] ✓ ${pincode} ${product.name.slice(0, 30).padEnd(30)} ₹${hit.price}  (${hit.name}, ${hit.unit})`);
        } else {
          console.log(`[scraper] – ${pincode} ${product.name.slice(0, 30).padEnd(30)} no matching pack (${items.length} results)`);
        }
      } catch (err) {
        if (err instanceof BlockedError) {
          // Retrying every product would only waste ~20 s each; stop and wait for the next cycle.
          console.log(`[scraper] ✗ ${pincode}: ${err.message}, so Blinkit is refusing automated requests. Skipping this cycle; prices stay estimates.`);
          break;
        }
        failuresInARow++;
        console.log(`[scraper] ⚠ ${pincode} ${product.name}: ${String(err.message).split('\n')[0].slice(0, 90)}`);
        if (page && !page.isClosed()) await page.close().catch(() => {}); // start clean next time
        if (failuresInARow >= MAX_CONSECUTIVE_FAILURES) {
          console.log(`[scraper] ✗ ${pincode}: ${failuresInARow} failures in a row, giving up until the next cycle.`);
          break;
        }
      }
      // Polite delay with jitter (1.5–3 s)
      await new Promise((r) => setTimeout(r, 1500 + Math.floor(Math.random() * 1500)));
    }
  } finally {
    if (context) await context.close().catch(() => {});
  }
  return ok;
}

async function scrapeAll() {
  if (isScraping) return;
  isScraping = true;
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    for (const pincode of [...wantedPincodes]) {
      const ok = await scrapeBlinkitPincode(browser, pincode);
      console.log(`[scraper] Blinkit ${pincode}: ${ok}/${PRODUCTS.length} live prices`);
    }
  } catch (err) {
    console.error('[scraper] Cycle aborted:', String(err.message).split('\n')[0]);
  } finally {
    if (browser) await browser.close().catch(() => {});
    isScraping = false;
  }
}

/** Called by the products route so we only scrape locations people actually use. */
function notePincode(pincode) {
  if (!PINCODE_COORDS[pincode] || wantedPincodes.has(pincode)) return;
  wantedPincodes.add(pincode);
  setTimeout(scrapeAll, 1000); // picks it up now, or on the next cycle if one is running
}

function getLivePrice(store, pincode, productId) {
  const hit = cache.get(`${store}:${pincode}:${productId}`);
  if (!hit) return null;
  if (Date.now() - new Date(hit.updatedAt).getTime() > LIVE_TTL_MS) return null;
  return hit;
}

module.exports = { scrapeAll, notePincode, getLivePrice, pickMatch, unitSize };
