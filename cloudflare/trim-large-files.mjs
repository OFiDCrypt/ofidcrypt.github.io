// Cloudflare Pages refuses any single file over 25 MiB, and the whole deploy fails if one is there.
// This runs after the Vite build (npm run build:cloudflare) and takes such files out of dist,
// listing each one, so the rest of the site deploys. GitHub Pages builds are not affected.
// The pages that use a listed file will miss it on the Cloudflare site until the file is made
// smaller or moved (for example to Cloudflare R2 or a video host).
import { readdirSync, statSync, rmSync } from 'node:fs';
import { join, relative } from 'node:path';

const LIMIT = 25 * 1024 * 1024;
const root = new URL('../dist', import.meta.url).pathname;
const removed = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walk(p);
    else if (st.size > LIMIT) { removed.push([relative(root, p), st.size]); rmSync(p); }
  }
})(root);
if (removed.length) {
  console.warn(`Left out of the Cloudflare deploy (over 25 MiB each): ${removed.length} files`);
  for (const [p, size] of removed) console.warn(`  ${p}  ${(size / 1048576).toFixed(1)} MiB`);
} else {
  console.log('No files over 25 MiB.');
}
