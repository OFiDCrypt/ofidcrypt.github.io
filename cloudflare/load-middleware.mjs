// Loads functions/_middleware.js for the tests in this folder.
//
// The repo's package.json says CommonJS, but Pages Functions are ES modules, so the tests can't import the file
// where it is. This copies it, with the files it imports, into a temporary folder that says ESM, keeping the same
// folder layout so its relative imports (../cloudflare/page-homes.mjs) still work. Add a file to FILES when the
// middleware starts importing it.
//   import { loadMiddleware } from './load-middleware.mjs';
//   const M = await loadMiddleware();
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const FILES = ['functions/_middleware.js', 'cloudflare/page-homes.mjs', 'cloudflare/app-links.mjs', 'cloudflare/store-seo.mjs'];

// Copies `files` (repo paths) into a new temporary folder that says ESM, same layout; returns the folder. Any test that
// loads a browser module uses this (redeem.test.mjs, redeem-check.test.mjs).
export function copyEsm(files = FILES, prefix = 'middleware-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  for (const rel of files) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    writeFileSync(join(dir, rel), readFileSync(join(ROOT, rel)));
  }
  return dir;
}

export async function loadMiddleware() {
  return import(join(copyEsm(), 'functions/_middleware.js'));
}
