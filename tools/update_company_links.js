const fs = require('node:fs');
const path = require('node:path');

const START = '<!-- verified-company-links:start -->';
const END = '<!-- verified-company-links:end -->';

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
}

function renderCompanyLinks(manifest) {
  if (!Array.isArray(manifest) || !manifest.length) throw new Error('Expected a non-empty verified company array');
  const paths = new Set();
  for (const company of manifest) {
    if (!company || typeof company.name !== 'string' || !company.name.trim() ||
        !/^\/da\/companies\/\d+\/[a-z0-9]+(?:-[a-z0-9]+)*\/$/.test(company.path) ||
        !Number.isInteger(company.year) || company.year < 1900 ||
        company.year > new Date().getUTCFullYear() || paths.has(company.path)) {
      throw new Error('Invalid or duplicate verified company entry');
    }
    paths.add(company.path);
  }
  return [...manifest].sort((a, b) => b.year - a.year || a.name.localeCompare(b.name, 'da')).slice(0, 24).map(company => {
    return `        <li><a href="https://companies.creditreports.dk${company.path}">${escapeHtml(company.name.trim())}</a><span>Regnskabsår ${company.year}</span></li>`;
  }).join('\n');
}

function updateCompanyLinks(html, manifest) {
  const start = html.indexOf(START);
  const end = html.indexOf(END);
  if (start === -1 || end < start) throw new Error('Missing company link markers');
  return html.slice(0, start + START.length) + '\n' + renderCompanyLinks(manifest) + '\n        ' + html.slice(end);
}

if (require.main === module) {
  if (process.argv.length !== 3) throw new Error('Usage: node tools/update_company_links.js <verified-manifest.json>');
  const manifest = JSON.parse(fs.readFileSync(process.argv[2], 'utf8').replace(/^\uFEFF/, ''));
  const homepage = path.join(__dirname, '../da/index.html');
  fs.writeFileSync(homepage, updateCompanyLinks(fs.readFileSync(homepage, 'utf8'), manifest));
  console.log(`Updated ${Math.min(manifest.length, 24)} static company links in da/index.html`);
}

module.exports = { renderCompanyLinks, updateCompanyLinks };
