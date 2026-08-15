/**
 * scraper.js — Resilient Blinkit price scraper
 *
 * Key fixes vs v1:
 *  - Each product gets its OWN fresh browser context (one ERR_ABORTED
 *    cannot cascade and crash the whole scrape cycle)
 *  - Images/CSS/fonts are blocked (faster, fewer aborted requests)
 *  - Browser liveness is checked before each product; restarts if dead
 *  - priceEngine.js always provides fallback prices when scraping fails
 */

const { chromium } = require('playwright');
const { PRODUCTS } = require('../data/products');

// In-memory cache: { [productId]: { price, originalPrice, deliveryTime, lastUpdated } }
const scrapedCache = {};
let isScraping = false;

// Resource types to block (reduces page weight + prevents most ERR_ABORTs)
const BLOCKED_TYPES = new Set(['image', 'media', 'font', 'stylesheet']);

// ─── Create a fresh stealth context ────────────────────────────────────────
async function createContext(browser) {
  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    viewport: { width: 1440, height: 900 },
    locale: 'en-IN',
    timezoneId: 'Asia/Kolkata',
    extraHTTPHeaders: {
      'Accept-Language': 'en-IN,en;q=0.9',
      Accept:
        'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Sec-Fetch-Site': 'none',
      'Sec-Fetch-Mode': 'navigate',
      'Sec-Fetch-User': '?1',
      'Sec-Fetch-Dest': 'document',
    },
  });

  // Mask webdriver flag
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
    Object.defineProperty(navigator, 'plugins', { get: () => [1, 2, 3, 4, 5] });
    Object.defineProperty(navigator, 'languages', { get: () => ['en-IN', 'en'] });
    window.chrome = { runtime: {} };
  });

  // Block heavy resource types for speed
  await context.route('**/*', (route) => {
    if (BLOCKED_TYPES.has(route.request().resourceType())) {
      route.abort();
    } else {
      route.continue();
    }
  });

  return context;
}

// ─── Price extraction: 3-layer fallback ────────────────────────────────────
async function extractPrice(page) {
  return page.evaluate(() => {
    // Layer A: structured price selectors
    const selectors = [
      '[class*="Product__price"]',
      '[class*="product-price"]',
      '[class*="ProductPrice"]',
      '[data-testid="product-price"]',
      '[class*="price"]',
    ];
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        const m = (el.innerText || el.textContent || '').match(/₹\s*(\d+)/);
        if (m) {
          const p = parseInt(m[1], 10);
          if (p > 0 && p < 10000) return { price: p };
        }
      }
    }

    // Layer B: walk up from ADD button
    const addBtns = Array.from(document.querySelectorAll('button, div')).filter(
      (el) => el.innerText?.trim() === 'ADD' || el.innerText?.trim() === 'Add'
    );
    for (const btn of addBtns.slice(0, 3)) {
      let node = btn;
      for (let i = 0; i < 8; i++) {
        if (!node.parentElement) break;
        node = node.parentElement;
        const prices = [...(node.innerText || '').matchAll(/₹\s*(\d+)/g)]
          .map((m2) => parseInt(m2[1], 10))
          .filter((p) => p > 0 && p < 10000);
        if (prices.length) return { price: Math.min(...prices) };
      }
    }

    // Layer C: any ₹ amount on the page
    const all = [...(document.body.innerText || '').matchAll(/₹\s*(\d+)/g)]
      .map((m3) => parseInt(m3[1], 10))
      .filter((p) => p > 5 && p < 10000);
    if (all.length) return { price: Math.min(...all) };

    return null;
  });
}

// ─── Scrape one product (isolated context so failures don't cascade) ────────
async function scrapeProduct(browser, product) {
  let context;
  try {
    context = await createContext(browser);
    const page = await context.newPage();

    const query = encodeURIComponent(`${product.brand} ${product.name}`);
    await page.goto(`https://blinkit.com/s/?q=${query}`, {
      waitUntil: 'domcontentloaded',
      timeout: 20000,
    });
    await page.waitForTimeout(2500);

    const bodyText = await page.evaluate(() => document.body.innerText || '');

    // Bail if we hit a location gate
    if (
      bodyText.includes('Enter your location') ||
      bodyText.includes('set your location') ||
      bodyText.includes('delivery location')
    ) {
      console.log(`[scraper] □ Location gate — ${product.name}`);
      return null;
    }

    const result = await extractPrice(page);
    if (!result) return null;

    const dm = bodyText.match(/(\d+)\s*-?\s*(\d+)?\s*mins?/i);
    const deliveryTime = dm ? (dm[2] ? `${dm[1]}-${dm[2]} mins` : `${dm[1]} mins`) : '10 mins';
    const originalPrice = Math.round(result.price * (1.08 + Math.random() * 0.12));

    return { price: result.price, originalPrice, deliveryTime };
  } catch (err) {
    console.log(`[scraper] ⚠  ${product.name}: ${err.message.split('\n')[0].slice(0, 90)}`);
    return null;
  } finally {
    // Safe close — won't throw even if browser already crashed
    if (context) await context.close().catch(() => {});
  }
}

// ─── Launch a browser instance ─────────────────────────────────────────────
async function launchBrowser() {
  return chromium.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-blink-features=AutomationControlled',
      '--disable-dev-shm-usage',
    ],
  });
}

// ─── Main scrape loop ──────────────────────────────────────────────────────
async function scrapeBlinkit() {
  if (isScraping) {
    console.log('[scraper] Already running — skipping');
    return;
  }
  isScraping = true;
  console.log(`[scraper] Starting scrape cycle (${PRODUCTS.length} products)…`);

  let browser;
  let successCount = 0;

  try {
    browser = await launchBrowser();

    for (const product of PRODUCTS) {
      // Restart browser if it crashed
      if (!browser.isConnected()) {
        console.log('[scraper] Browser disconnected — restarting…');
        await browser.close().catch(() => {});
        browser = await launchBrowser();
      }

      const result = await scrapeProduct(browser, product);

      if (result) {
        scrapedCache[product.id] = { ...result, lastUpdated: new Date() };
        console.log(
          `[scraper] ✓ ${product.name.slice(0, 28).padEnd(28)} ₹${result.price} · ${result.deliveryTime}`
        );
        successCount++;
      } else {
        console.log(`[scraper] ✗ ${product.name} — using priceEngine fallback`);
      }

      // Polite delay with jitter (2–4 s)
      await new Promise((r) => setTimeout(r, 2000 + Math.floor(Math.random() * 2000)));
    }

    console.log(`[scraper] Cycle complete — ${successCount}/${PRODUCTS.length} updated`);
  } catch (err) {
    console.error('[scraper] Fatal error:', err.message);
  } finally {
    if (browser) await browser.close().catch(() => {});
    isScraping = false;
  }
}

function getScrapedData(productId) {
  return scrapedCache[productId] || null;
}

module.exports = { scrapeBlinkit, getScrapedData };
