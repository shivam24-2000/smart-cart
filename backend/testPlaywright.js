const { chromium } = require('playwright');

(async () => {
  console.log('Launching Playwright...');
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    viewport: { width: 1280, height: 720 }
  });
  const page = await context.newPage();
  
  try {
    console.log('Navigating to Blinkit search for milk...');
    await page.goto('https://blinkit.com/s/?q=milk', { waitUntil: 'domcontentloaded', timeout: 30000 });
    
    console.log('Waiting for price element...');
    await page.waitForTimeout(3000);
    
    const prices = await page.evaluate(() => {
      const allElements = Array.from(document.querySelectorAll('*'));
      return allElements
        .map(el => el.innerText || '')
        .filter(text => text.includes('₹') && text.length < 20)
        .slice(0, 10);
    });
    
    console.log('Found price-like text:', prices);
    
    const title = await page.title();
    console.log('Page Title:', title);

  } catch (err) {
    console.error('Error extracting:', err);
  }
  
  await browser.close();
})();
