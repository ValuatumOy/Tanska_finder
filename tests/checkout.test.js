const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../js/checkout.js'), 'utf8');
const flush = () => new Promise(resolve => setImmediate(resolve));

function run(quote, lang = 'en', postResponses = [{ url: 'https://checkout.example/mock', sessionId: 'cs_live_mock', unitAmount: 5900, currency: 'dkk' }]) {
  const nodes = {}, listeners = {}, requests = [];
  const events = [];
  const errors = [];
  const quotes = Array.isArray(quote) ? quote.slice() : [quote];
  const posts = postResponses.slice();
  for (const id of ['orderModalOverlay', 'orderConfirmModal', 'orderConfirmClose', 'orderConfirmSubmit', 'orderConfirmCompany', 'orderConfirmPrice', 'orderConfirmError']) {
    nodes[id] = {
      textContent: id === 'orderConfirmSubmit' ? 'Continue to payment' : '',
      classList: { add() {}, remove() {}, contains() { return true; } },
      setAttribute() {}, focus() {},
      addEventListener: (name, callback) => { listeners[id + ':' + name] = callback; },
    };
  }
  const window = {
    location: { pathname: '/' + lang + '/ai-credit-report/order/' }, setTimeout() {}, addEventListener() {},
    CRAnalytics: { purchaseContext: async () => ({ consent: 'granted' }), track: (name, params) => { events.push([name, params]); return true; } },
  };
  vm.runInNewContext(source, {
    window, Intl, console: { error: (...args) => errors.push(args) },
    document: { getElementById: id => nodes[id], body: { style: {} }, addEventListener: (name, callback) => { listeners[name] = callback; } },
    fetch: async (url, options) => {
      requests.push({ url, options });
      if (options.method === 'POST') {
        const response = posts.shift();
        return { status: response.status || 200, ok: !response.status || response.status < 400, json: async () => response };
      }
      const currentQuote = quotes.length > 1 ? quotes.shift() : quotes[0];
      return { ok: currentQuote !== null, json: async () => currentQuote };
    },
  });
  listeners.DOMContentLoaded();
  return { nodes, requests, events, errors, open: () => window.CRCheckout.open({ fid: '123', businessId: '12345678', companyName: 'Example' }), submit: () => listeners['orderConfirmSubmit:click'](), window };
}

test('confirmation blocks checkout until the actual DKK Stripe price is loaded', async () => {
  const result = run({ reportType: 'dk_ai_credit_risk', unitAmount: 5900, currency: 'dkk' });
  result.open();
  assert.equal(result.nodes.orderConfirmSubmit.disabled, true);
  result.submit();
  assert.equal(result.requests.length, 1);
  await flush();
  assert.equal(result.nodes.orderConfirmPrice.textContent, 'DKK 59');
  assert.equal(result.nodes.orderConfirmSubmit.disabled, false);
  result.submit();
  await flush();
  assert.equal(result.requests.length, 2);
  const payload = JSON.parse(result.requests[1].options.body);
  assert.equal(payload.reportType, 'dk_ai_credit_risk');
  assert.equal(payload.businessId, '12345678');
  assert.equal(payload.fid, '123');
  assert.equal(result.nodes.orderConfirmCompany.textContent, 'Example · CVR: 12345678');
  assert.equal(payload.reportLang, 'en');
  assert.equal(payload.cancelPath, '/en/ai-credit-report/order/');
  assert.equal(payload.expectedPriceCents, 5900);
  assert.equal(payload.expectedCurrency, 'dkk');
  assert.deepEqual(result.events.map(event => event[0]), ['report_offer_open', 'begin_checkout', 'ai_report_checkout_redirect']);
  assert.equal(result.events[0][1].value, 59);
  assert.equal(result.events[0][1].currency, 'DKK');
  assert.equal(JSON.stringify(result.events[0][1].items), JSON.stringify([{ item_id: 'dk_ai_credit_risk', item_name: 'dk_ai_credit_risk', price: 59, quantity: 1 }]));
  assert.equal(result.events[1][1].checkout_id, 'cs_live_mock');
  assert.equal(result.events[1][1].value, 59);
  assert.equal(result.window.location.href, 'https://checkout.example/mock');
});

test('older checkout response is blocked until currency and final price can be verified', async () => {
  const result = run({ reportType: 'dk_ai_credit_risk', unitAmount: 5900, currency: 'dkk' }, 'en', [{ url: 'https://checkout.example/old' }]);
  result.open();
  await flush();
  result.submit();
  await flush();
  assert.equal(result.events.filter(event => event[0] === 'begin_checkout').length, 0);
  assert.equal(result.window.location.href, undefined);
  assert.match(result.nodes.orderConfirmError.textContent, /went wrong/i);
});

test('checkout response with a different currency or amount cannot redirect to payment', async () => {
  for (const response of [
    { url: 'https://checkout.example/eur', sessionId: 'cs_live_eur', unitAmount: 5900, currency: 'eur' },
    { url: 'https://checkout.example/changed', sessionId: 'cs_live_changed', unitAmount: 3900, currency: 'dkk' },
  ]) {
    const result = run(
      { reportType: 'dk_ai_credit_risk', unitAmount: 5900, currency: 'dkk' },
      'en',
      [response],
    );
    result.open();
    await flush();
    result.submit();
    await flush();
    assert.equal(result.window.location.href, undefined);
    assert.equal(result.events.filter(event => event[0] === 'begin_checkout').length, 0);
  }
});

test('price conflict refreshes the quote and requires a second explicit submit', async () => {
  const result = run(
    [
      { reportType: 'dk_ai_credit_risk', unitAmount: 5900, currency: 'dkk' },
      { reportType: 'dk_ai_credit_risk', unitAmount: 3900, currency: 'dkk' },
    ],
    'en',
    [{ status: 409 }, { url: 'https://checkout.example/repriced', sessionId: 'cs_live_repriced', unitAmount: 3900, currency: 'dkk' }],
  );
  result.open();
  await flush();
  result.submit();
  await flush();
  await flush();
  assert.equal(result.nodes.orderConfirmPrice.textContent, 'DKK 39');
  assert.match(result.nodes.orderConfirmError.textContent, /price changed/i);
  assert.equal(result.events.filter(event => event[0] === 'begin_checkout').length, 0);
  result.submit();
  await flush();
  const payload = JSON.parse(result.requests.filter(request => request.options.method === 'POST')[1].options.body);
  assert.equal(payload.expectedPriceCents, 3900);
  assert.equal(payload.expectedCurrency, 'dkk');
  assert.equal(result.events.filter(event => event[0] === 'begin_checkout').length, 1);
  assert.equal(result.events.find(event => event[0] === 'begin_checkout')[1].value, 39);
  assert.equal(result.window.location.href, 'https://checkout.example/repriced');
});

test('Danish confirmation displays the actual DKK quote', async () => {
  const result = run({ reportType: 'dk_ai_credit_risk', unitAmount: 5900, currency: 'dkk' }, 'da');
  result.open();
  await flush();
  assert.equal(result.nodes.orderConfirmPrice.textContent, '59 kr.');
  result.submit();
  await flush();
  const payload = JSON.parse(result.requests[1].options.body);
  assert.equal(payload.lang, 'da');
  assert.equal(payload.reportType, 'dk_ai_credit_risk');
  assert.equal(payload.currency, undefined);
  assert.equal(payload.unitAmount, undefined);
});

test('failed or invalid price lookup keeps payment blocked with a recovery message', async () => {
  for (const quote of [null, { reportType: 'other', unitAmount: 5900, currency: 'dkk' }, { reportType: 'dk_ai_credit_risk', unitAmount: 0, currency: 'dkk' }, { reportType: 'dk_ai_credit_risk', unitAmount: 5900, currency: 'eur' }]) {
    const result = run(quote);
    result.open();
    await flush();
    assert.equal(result.nodes.orderConfirmSubmit.disabled, true);
    assert.match(result.nodes.orderConfirmError.textContent, /select the company again/);
    result.submit();
    assert.equal(result.requests.length, 1);
  }
});
