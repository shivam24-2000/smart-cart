const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: 'new' });
  const page = await browser.newPage();
  
  // Set user agent to avoid basic bot blocks
  await page.setUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
  
  console.log('Navigating to BigBasket search for milk...');
  await page.goto('https://www.bigbasket.com/pd/1207046/amul-taaza-homogenised-toned-milk-1-l-carton/', { waitUntil: 'domcontentloaded' });
  
  try {
    // Try to extract price
    const priceText = await page.evaluate(() => {
      // Bigbasket product page price selector
      const el = document.querySelector('td[data-qa="productPrice"]');
      return el ? el.innerText : 'Not found';
    });
    console.log('Price found:', priceText);

    // If it's a search page instead: https://www.bigbasket.com/custompage/sysgen/?type=pc&slug=milk
    // We would need different selectors.
  } catch (err) {
    console.error('Error extracting:', err);
  }
  
  await browser.close();
})();
