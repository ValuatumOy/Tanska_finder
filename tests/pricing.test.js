const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = relative => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');

test('Danish and English price pages show the current one-off and three-for-two prices', () => {
  for (const [file, prices, estimates] of [
    ['da/pricing/index.html', ['€4,90', '€7,90', '€9,80', '€15,80'], ['37 kr.', '59 kr.', '73 kr.', '118 kr.']],
    ['en/pricing/index.html', ['&euro;4.90', '&euro;7.90', '&euro;9.80', '&euro;15.80'], ['DKK 37', 'DKK 59', 'DKK 73', 'DKK 118']],
  ]) {
    const page = read(file);
    for (const value of [...prices, ...estimates]) assert.ok(page.includes(value), `${file} should include ${value}`);
  }
});

test('sales pages, order fallback, autocomplete and Danish page generator use current report prices', () => {
  const expected = new Map([
    ['da/index.html', ['&euro;4,90', '37 kr.']],
    ['da/ai-credit-report/index.html', ['€7,90', '59 kr.']],
    ['da/ai-credit-report/order/index.html', ['&euro;7,90', '59 kr.']],
    ['en/index.html', ['&euro;4.90', '&euro;7.90', 'DKK 37', 'DKK 59']],
    ['en/product/index.html', ['&euro;7.90', 'DKK 59']],
    ['en/ai-credit-report/order/index.html', ['&euro;7.90', 'DKK 59']],
    ['js/search.js', ['€7.90 (approx. DKK 59)', '€7,90 (ca. 59 kr.)']],
    ['js/modal.js', ['€7.90', 'DKK 59']],
    ['tools/create_danish_pages.js', ['€4,90', '37 kr.', '€7,90', '59 kr.', '€9,80', '73 kr.', '€15,80', '118 kr.']],
    ['companies/en/companies/example-company/index.html', ['&euro;4.90', 'DKK 37', '&euro;9.80', 'DKK 73', '&euro;7.90', 'DKK 59']],
  ]);
  for (const [file, values] of expected) {
    const source = read(file);
    for (const value of values) assert.ok(source.includes(value), `${file} should include ${value}`);
  }
});

test('AI product structured data uses the EUR checkout price in both languages', () => {
  for (const file of ['da/ai-credit-report/index.html', 'en/ai-credit-report/index.html']) {
    const html = read(file);
    const jsonLd = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    assert.ok(jsonLd, `${file} should have product structured data`);
    const product = JSON.parse(jsonLd);
    assert.equal(product.offers.price, '7.90');
    assert.equal(product.offers.priceCurrency, 'EUR');
    assert.equal(product.offers.priceSpecification.price, '7.90');
  }
});
