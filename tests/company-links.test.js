const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderCompanyLinks, updateCompanyLinks } = require('../tools/update_company_links');

const company = { name: 'A & B <ApS>', path: '/da/companies/123/a-b-aps/', year: 2025 };

test('manifest renders crawlable Danish links, actual fiscal year and escaped names', () => {
  const html = renderCompanyLinks([{ name: 'Older', path: '/da/companies/456/older/', year: 2024 }, company]);
  assert.match(html, /href="https:\/\/companies.creditreports.dk\/da\/companies\/123\/a-b-aps\/"/);
  assert.match(html, /A &amp; B &lt;ApS&gt;/);
  assert.match(html, /Regnskabsår 2025/);
  assert.ok(html.indexOf('A &amp;') < html.indexOf('Older'));
});

test('invalid, foreign, duplicate and fabricated future fiscal entries are rejected', () => {
  for (const change of [{ path: 'https://evil.test/' }, { path: '/en/companies/123/a/' }, { path: '/da/companies/123/../' }, { name: '' }, { year: '2025' }, { year: 9999 }]) {
    assert.throws(() => renderCompanyLinks([{ ...company, ...change }]));
  }
  assert.throws(() => renderCompanyLinks([company, company]));
  assert.throws(() => renderCompanyLinks([]));
});

test('updates are idempotent and preserve all content outside the static link block', () => {
  const original = '<main><ul><!-- verified-company-links:start -->old<!-- verified-company-links:end --></ul></main>';
  const updated = updateCompanyLinks(original, [company]);
  assert.equal(updateCompanyLinks(updated, [company]), updated);
  assert.ok(updated.startsWith('<main><ul>'));
  assert.ok(updated.endsWith('</ul></main>'));
  assert.throws(() => updateCompanyLinks('<main>unrelated</main>', [company]));
});
