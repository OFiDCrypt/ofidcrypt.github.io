// ================================================================
// test-copy.mjs
// One helper for the admin page tests: copies a site file into a test folder, optionally edited on the way (a stand-in
// import, a shorter timer). Each test makes its own folder and gets its own copier:
//   const copy = copier(root);   copy('admin/plans.js', 'admin/plans.js', (s) => s.replace(...));
// ================================================================
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';

const SITE = new URL('../', import.meta.url);

/** A copy function for the test folder root: from is a path in the site, to a path in the folder. */
export function copier(root) {
  return (from, to, edit = (s) => s) => {
    const p = join(root, to);
    mkdirSync(dirname(p), { recursive: true });
    writeFileSync(p, edit(readFileSync(new URL(from, SITE), 'utf8')));
  };
}
