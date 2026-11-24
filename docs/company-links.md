# Danish homepage company links

The homepage contains real `<a>` links in static HTML, available without JavaScript.
The checked-in initial JYSK and Saphe links make no claim about the freshness of their accounts.

After a directory build, use its verified manifest to refresh the links before releasing this site:

```powershell
node tools/update_company_links.js C:\path\to\verified-company-links.json
node --test tests/*.test.js
```

The input is a UTF-8 JSON array. Each entry must have `name`, a canonical Danish relative
`path` (`/da/companies/<fid>/<slug>/`), and integer `year` from the available annual report.
The directory build must verify that each public profile exists and actually contains that
fiscal year. This tool validates format and escapes HTML; it does not establish source accuracy.

It inserts up to 24 profiles, ordered by fiscal year descending. The displayed year is an
accounting year, never a filing date or a claim that data was just updated. Review and commit
the resulting `da/index.html` together with the release. No runtime fetch or JavaScript is needed.

`tools/create_danish_pages.js` is legacy page authoring tooling, not a deployment build step.
Do not rerun it across the site as part of this release: several existing product templates
predate the checked-in payment and sample-page fixes. The manually maintained homepage and
AI pages are excluded from it.
