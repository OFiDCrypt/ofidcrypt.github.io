// Writes the document viewer pages (docs/src/viewers.mjs) into docs/. Run: node docs/src/build.mjs
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { VIEWERS, viewerHtml } from './viewers.mjs';

const docs = new URL('../', import.meta.url);
let changed = 0;
for (const v of VIEWERS) {
  if (!existsSync(new URL(`files/${v.pdf}`, docs))) throw new Error(`${v.page}: docs/files/${v.pdf} is missing`);
  const url = new URL(`${v.page}.html`, docs);
  const html = viewerHtml(v);
  if (!existsSync(url) || readFileSync(url, 'utf8') !== html) { writeFileSync(url, html); changed++; }
}
console.log(`document viewers: ${changed} of ${VIEWERS.length} pages written`);
