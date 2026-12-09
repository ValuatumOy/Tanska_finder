const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const read = relative => fs.readFileSync(path.join(__dirname, '..', relative), 'utf8');

test('Danish and English price pages show current one-off and three-pack DKK prices', () => {
  for (const [file, prices, estimates] of [
    ['da/pricing/index.html', ['39 kr.', '59 kr.', '79 kr.', '119 kr.'], ['39 kr.', '59 kr.', '79 kr.', '119 kr.']],
    ['en/pricing/index.html', ['DKK 39', 'DKK 59', 'DKK 79', 'DKK 119'], ['DKK 39', 'DKK 59', 'DKK 79', 'DKK 119']],
  ]) {
    const page = read(file);
    for (const value of [...prices, ...estimates]) assert.ok(page.includes(value), `${file} should include ${value}`);
  }
});

test('sales pages, order fallback, autocomplete and Danish page generator use current report prices', () => {
  const expected = new Map([
    ['da/index.html', ['Kreditrapporter fra 39 kr.']],
    ['da/ai-credit-report/index.html', ['59 kr.', 'Betaling sker i DKK']],
    ['da/ai-credit-report/order/index.html', ['59 kr.', 'opkræves i DKK']],
    ['da/guides/tjek-virksomhed-cvr/index.html', ['Rapportkøb opkræves i DKK']],
    ['en/index.html', ['DKK 39', 'DKK 59', 'Report payments are in DKK']],
    ['en/product/index.html', ['DKK 59', 'Charged in DKK']],
    ['en/ai-credit-report/order/index.html', ['DKK 59', 'charged in DKK']],
    ['js/search.js', ['localized("DKK 59", "59 kr.")']],
    ['js/modal.js', ['const AI_CREDIT_REPORT_PRICE = \'DKK 59\';']],
    ['tools/create_danish_pages.js', ['39 kr.', '59 kr.', '79 kr.', '119 kr.', 'priceCurrency": "DKK"']],
    ['companies/en/companies/example-company/index.html', ['DKK 39', 'DKK 79', 'DKK 59', 'charged in DKK']],
  ]);
  for (const [file, values] of expected) {
    const source = read(file);
    for (const value of values) assert.ok(source.includes(value), `${file} should include ${value}`);
  }
});

test('AI product structured data uses the DKK checkout price in both languages', () => {
  for (const file of ['da/ai-credit-report/index.html', 'en/ai-credit-report/index.html']) {
    const html = read(file);
    const jsonLd = html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1];
    assert.ok(jsonLd, `${file} should have product structured data`);
    const product = JSON.parse(jsonLd);
    assert.equal(product.offers.price, '59.00');
    assert.equal(product.offers.priceCurrency, 'DKK');
    assert.equal(product.offers.priceSpecification.price, '59.00');
  }
});
