const { chromium } = require('playwright');
const { PRODUCTS } = require('../data/products');

// In-memory cache for scraped Blinkit data
// Format: { [productId]: { price: number, originalPrice: number, deliveryTime: string, lastUpdated: Date } }
const scrapedCache = {};

let isScraping = false;

async function scrapeBlinkit() {
  if (isScraping) {
    console.log('[scraper] Scraping already in progress. Skipping...');
    return;
  }
  isScraping = true;
  console.log(`[scraper] Starting background scraping for Blinkit (${PRODUCTS.length} products)...`);
  
  let browser;
  try {
    browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      viewport: { width: 1280, height: 720 }
    });
    
    // Scrape one by one to avoid rate limits/blocks
    for (const product of PRODUCTS) {
      const page = await context.newPage();
      try {
        // Construct search URL
        const query = encodeURIComponent(product.name + ' ' + product.brand);
        const url = `https://blinkit.com/s/?q=${query}`;
        
        console.log(`[scraper] Scraping: ${product.name}...`);
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
        
        // Wait for results to load
        await page.waitForTimeout(2000);
        
        // We evaluate the page to extract data from the first product card
        const result = await page.evaluate(() => {
          // Find the first product container (Blinkit uses specific classes, but we can look for 'ADD' buttons)
          // A robust heuristic: find the first div that contains an "ADD" button and has prices
          const addButtons = Array.from(document.querySelectorAll('div, button')).filter(el => el.innerText === 'ADD');
          if (addButtons.length === 0) return null;
          
          // Go up the DOM tree from the first ADD button to find the product card wrapper
          let card = addButtons[0];
          for (let i = 0; i < 5; i++) {
            if (card.parentElement) card = card.parentElement;
          }
          
          if (!card) return null;
          
          // Extract text from the card
          const text = card.innerText;
          
          // Parse price from text (e.g. "₹55\n₹59\nADD" or "8 MINS\n₹55\nADD")
          const lines = text.split('\n');
          const prices = lines.filter(l => l.includes('₹')).map(p => parseInt(p.replace(/[^0-9]/g, ''), 10));
          
          if (prices.length === 0) return null;
          
          const price = prices[0]; // Current price
          const originalPrice = prices.length > 1 ? Math.max(...prices) : price;
          
          // Look for delivery time (e.g. "8 MINS" or "10 mins")
          const timeMatch = text.match(/([0-9]+)\s*mins?/i);
          const deliveryTime = timeMatch ? `${timeMatch[1]} mins` : '10 mins';
          
          return { price, originalPrice, deliveryTime };
        });
        
        if (result) {
          scrapedCache[product.id] = {
            ...result,
            lastUpdated: new Date()
          };
          console.log(`[scraper] Success -> ₹${result.price} (${result.deliveryTime})`);
        } else {
          console.log(`[scraper] Failed to find price for ${product.name}`);
        }
        
      } catch (err) {
        console.log(`[scraper] Error scraping ${product.name}: ${err.message}`);
      } finally {
        await page.close();
      }
      
      // Delay between requests to prevent IP ban
      await new Promise(r => setTimeout(r, 2000));
    }
    
    console.log(`[scraper] Scraping complete! Updated ${Object.keys(scrapedCache).length} products.`);
  } catch (err) {
    console.error('[scraper] Fatal error during scraping:', err);
  } finally {
    if (browser) await browser.close();
    isScraping = false;
  }
}

function getScrapedData(productId) {
  return scrapedCache[productId] || null;
}

module.exports = {
  scrapeBlinkit,
  getScrapedData
};
