// Writes each brand's footer (brands/ofidcrypt/footer.mjs) into the static pages listed there.
// Run: node brands/ofidcrypt/footer-apply.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { PAGES, applyFooter } from './footer.mjs';

const root = new URL('../../', import.meta.url);
let changed = 0;
for (const file of Object.keys(PAGES)) {
  const url = new URL(file, root);
  const before = readFileSync(url, 'utf8');
  const after = applyFooter(before, file);
  if (after !== before) { writeFileSync(url, after); changed++; }
}
console.log(`footers: ${changed} of ${Object.keys(PAGES).length} pages updated`);
