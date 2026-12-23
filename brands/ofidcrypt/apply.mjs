// Writes the shared header (brands/ofidcrypt/header.mjs) and footer (brands/ofidcrypt/footer.mjs)
// into the static pages each one lists. Each page's <head>, and so its SEO, is left as it is.
// Run: node brands/ofidcrypt/apply.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { PAGES as HEADER_PAGES, applyHeader } from './header.mjs';
import { PAGES as FOOTER_PAGES, applyFooter } from './footer.mjs';

const root = new URL('../../', import.meta.url);

// Runs one part (header or footer) over its pages and reports how many changed.
function run(label, pages, apply) {
  let changed = 0;
  for (const file of Object.keys(pages)) {
    const url = new URL(file, root);
    const before = readFileSync(url, 'utf8');
    const after = apply(before, file);
    if (after !== before) { writeFileSync(url, after); changed++; }
  }
  console.log(`${label}: ${changed} of ${Object.keys(pages).length} pages updated`);
}

run('headers', HEADER_PAGES, applyHeader);
run('footers', FOOTER_PAGES, applyFooter);
