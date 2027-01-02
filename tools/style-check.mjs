#!/usr/bin/env node
// ================================================================
// style-check.mjs
// The repository's own style checks (Madden, Jan 2, 2027: "Add style checks"). Plain Node, no packages, so it runs
// anywhere the tests run, and on every push (.github/workflows/style.yml). The points engine's checker, plus one step:
// a .js file that is an ES module is parsed as one (parsesAsModule below).
//   node style-check.mjs [--config style-check.json]          checks every file the config names
//   node style-check.mjs --config style-check.json FILE...     checks just those
// Each problem prints as  file:line  what  and the run ends with a count; the exit code is 1 when anything is found.
//
// What it checks, and why:
//   1. JavaScript parses (node --check), so a broken edit never reaches a build.
//   2. CSS braces balance. An extra "}" makes browsers skip the next rule without a word (Trip Sheet's app.css, Jan 2).
//   3. No statement is too long to read: after the text inside quotes and CSS url(...) is set aside (pictures, SVG and
//      long words are data, not code), a code line stays within maxCode characters. Comment lines are prose and not counted.
//   4. No trailing spaces, and the file ends with one newline.
//   5. No debugging left behind: a debugger statement, or console.log where the config says the code is app code.
// The config (style-check.json beside this file) lists the folders to check, the ones to leave out and the limits.
// ================================================================
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

// ---------- the config ----------
const args = process.argv.slice(2);
const at = args.indexOf('--config');
const configFile = at >= 0 ? args.splice(at, 2)[1] : 'style-check.json';
const config = JSON.parse(fs.readFileSync(configFile, 'utf8'));
const root = path.dirname(path.resolve(configFile));
const MAX_CODE = config.maxCode || 160;

// ---------- which files ----------
const skipped = rel => (config.exclude || []).some(p => rel === p || rel.startsWith(p.replace(/\/?$/, '/')) || rel.includes('/' + p + '/'));
function walk(dir, out) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, e.name);
    const rel = path.relative(root, full).split(path.sep).join('/');
    if (e.name.startsWith('.') || e.name === 'node_modules' || skipped(rel)) continue;
    if (e.isDirectory()) walk(full, out);
    else if (/\.(m?js|css)$/.test(e.name)) out.push(rel);
  }
  return out;
}
const files = args.length
  ? args.map(f => path.relative(root, path.resolve(f)).split(path.sep).join('/'))
  : (config.include || ['.']).flatMap(d => walk(path.join(root, d), []));

// ---------- helpers ----------
const problems = [];
const report = (file, line, what) => problems.push(`${file}:${line}  ${what}`);

/**
 * The file with its comments and the text inside quotes emptied, line for line, so only code is measured: comments are prose,
 * and quoted text (pictures, SVG, long words) and CSS url(...) are data. A regular expression holding a quote can throw the
 * quoting off for the rest of its line only; this is a length check, not a parser.
 */
function codeLines(text, isCss) {
  const out = [];
  let inBlock = false,
    inTemplate = false; // a /* comment */ or a `template` that runs on past the end of its line
  for (const raw of text.split('\n')) {
    let line = '',
      i = 0;
    while (i < raw.length) {
      if (inTemplate) {
        let j = i;
        while (j < raw.length && raw[j] !== '`') j += raw[j] === '\\' ? 2 : 1;
        if (j >= raw.length) {
          i = raw.length;
          break;
        }
        inTemplate = false;
        line += '`';
        i = j + 1;
        continue;
      }
      if (inBlock) {
        const end = raw.indexOf('*/', i);
        if (end < 0) {
          i = raw.length;
          break;
        }
        inBlock = false;
        i = end + 2;
        continue;
      }
      const c = raw[i];
      if (c === '/' && raw[i + 1] === '*') {
        inBlock = true;
        i += 2;
        continue;
      }
      if (!isCss && c === '/' && raw[i + 1] === '/') break;
      if (c === '"' || c === "'" || c === '`') {
        let j = i + 1;
        while (j < raw.length && raw[j] !== c) j += raw[j] === '\\' ? 2 : 1;
        if (j >= raw.length && c === '`' && !isCss) inTemplate = true;
        line += c + c;
        i = j + 1;
        continue;
      }
      line += c;
      i++;
    }
    out.push(line.replace(/url\([^)]*\)/g, 'url()'));
  }
  return out;
}

/** The first place a CSS file's braces stop balancing, or null. Comments and quoted text are skipped. */
function cssBraceProblem(text) {
  let depth = 0,
    line = 1;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '\n') line++;
    else if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? text.length : end + 2;
      line += (text.slice(i, stop).match(/\n/g) || []).length;
      i = stop - 1;
    } else if (c === '"' || c === "'") {
      let j = i + 1;
      while (j < text.length && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1;
      i = j;
    } else if (c === '{') depth++;
    else if (c === '}' && --depth < 0) return { line, what: 'a "}" with no "{" before it (the next rule is dropped)' };
  }
  return depth > 0 ? { line, what: `${depth} "{" never closed` } : null;
}

/**
 * Cloudflare Pages functions and the admin pages are ES modules in a package that says "commonjs", and node --check
 * reads a .js file as CommonJS. When that is the only complaint, the file is parsed again as a module.
 */
function parsesAsModule(full, err) {
  if (!/Cannot use import statement outside a module|Unexpected token 'export'/.test(String(err.stderr))) return false;
  try {
    execFileSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(full), stdio: 'pipe' });
    return true;
  } catch {
    return false;
  }
}

// ---------- the checks ----------
for (const rel of files) {
  const full = path.join(root, rel);
  const text = fs.readFileSync(full, 'utf8');
  const lines = text.split('\n');
  const isCss = rel.endsWith('.css');

  if (!isCss) {
    try {
      execFileSync(process.execPath, ['--check', full], { stdio: 'pipe' });
    } catch (e) {
      if (parsesAsModule(full, e)) continue;
      report(
        rel,
        1,
        'does not parse: ' +
          String(e.stderr)
            .split('\n')
            .find(l => /Error/.test(l)),
      );
    }
  } else {
    const p = cssBraceProblem(text);
    if (p) report(rel, p.line, p.what);
  }

  const code = codeLines(text, isCss);
  lines.forEach((line, i) => {
    const n = i + 1;
    if (/[ \t]+$/.test(line)) report(rel, n, 'trailing spaces');
    const c = code[i];
    if (c.length > MAX_CODE) report(rel, n, `statement ${c.length} characters long (limit ${MAX_CODE}): split it`);
    if (!isCss && /(^|[^\w.])debugger\s*;/.test(c)) report(rel, n, 'debugger left in');
    if (!isCss && config.appCode && /\bconsole\.log\(/.test(c)) report(rel, n, 'console.log left in app code');
  });
  if (text.length && !text.endsWith('\n')) report(rel, lines.length, 'no newline at the end of the file');
  if (text.endsWith('\n\n')) report(rel, lines.length, 'blank lines at the end of the file');
}

// ---------- the result ----------
problems.forEach(p => console.log(p));
console.log(`style-check: ${files.length} files, ${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}`);
process.exit(problems.length ? 1 : 0);
