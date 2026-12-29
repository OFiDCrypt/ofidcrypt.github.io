// Pictures of the builder's Submit for review and the admin Builder levels page (Madden, Dec 29), at 320 and 412 px. Branch-only
// (level-submissions-shots.yml); never merged. The points engine and the admin API are stand-ins in the page: nothing real is reached.
//   node level-submissions.js <out folder> <site root url>
'use strict';
const { chromium } = require('playwright');
const [OUT, ROOT] = process.argv.slice(2);
const wait = ms => new Promise(r => setTimeout(r, ms));
const log = [];
const ok = (c, w) => log.push(`${c ? 'ok' : 'FAIL'} ${w}`);
const LEVEL = { platforms: [{ x: 120, y: 430, w: 110, h: 14 }, { x: 250, y: 330, w: 90, h: 14 }], chests: [{ platform: 0, offsetX: 10 }], bars: [{ x: 180, y: 250, spin: 1.5 }], spikes: [{ x: 180, y: 380, speed: 60, randomStart: true }] };
const SAVED = [{ name: 'Sky ladder', savedAt: Date.UTC(2026, 11, 29, 17, 5), pal: 'PAL-01', swap: {}, level: LEVEL }];
const SUB = { id: 'lv_TestLevel0001', name: 'Sky ladder', description: 'Two shelves and a spinner up top. The spike lane makes the last crate tricky.', difficulty: 6, email: 'player@example.com', build: '134', palette: 'PAL-01', swap: {}, pieces: { shelves: 2, crates: 1, spinners: 1, spikes: 1 }, status: 'pending', playerId: 'p_AbCdEfGh12345678', author: 'Tiffy', ending: '5678', createdAt: new Date(Date.now() - 3600e3).toISOString(), reviewedAt: null, reviewedBy: null, note: null };

async function engine(p) {
  await p.route(/points\.giddys\.ca/, async r => {
    const u = new URL(r.request().url());
    const body = (o, s = 200) => r.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, body: JSON.stringify(o) });
    if (r.request().method() === 'OPTIONS') return body({});
    if (u.pathname === '/v1/auth/player-key') return body({ playerId: 'p_AbCdEfGh12345678', accessToken: 'at', refreshToken: 'rt', me: { profile: { id: 'p_AbCdEfGh12345678', name: 'Tiffy' } } });
    if (u.pathname === '/v1/levels/submissions') return body({ submission: { id: 'lv_x', name: 'Sky ladder', status: 'pending' }, limits: { perDay: 3, waiting: 10 } }, 201);
    return body({ error: { code: 'not_here', message: 'stand-in' } }, 404);
  });
}

async function builder(browser, w) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  await ctx.addInitScript(saved => {
    localStorage.setItem('giddys-blinko.engine.v1', JSON.stringify({ playerKey: 'pk_test', refreshToken: 'rt' }));
    localStorage.setItem('blinko-builder-levels', JSON.stringify(saved));
    if (!sessionStorage.getItem('draftSet')) { localStorage.setItem('blinko-builder-draft', JSON.stringify({ level: saved[0].level, pal: 'PAL-01', swap: {}, name: 'Sky ladder' })); sessionStorage.setItem('draftSet', '1'); }
  }, SAVED);
  const p = await ctx.newPage();
  p.on('pageerror', e => log.push(`pageerror builder ${w} ${e.message}`));
  await engine(p);
  await p.goto(`${ROOT}/apps/giddys-blinko/builder/`, { waitUntil: 'load' });
  await p.waitForSelector('.bl-submit-open', { timeout: 40000 }); await wait(1500);
  const shot = async (name, sel) => { await (sel ? p.locator(sel).first() : p).screenshot({ path: `${OUT}/${name}-${w}.png` }); };
  await shot('1-closed-button', '.bl-stage');
  const g = await p.evaluate(() => { const t = document.querySelector('.bl-tools').getBoundingClientRect(), b = document.querySelector('.bl-submit-open').getBoundingClientRect(); return { tw: t.width, bw: b.width, gap: b.top - t.bottom, bh: b.height }; });
  ok(Math.abs(g.tw - g.bw) < 1.5, `${w}: button as wide as the tool row (${g.bw.toFixed(1)} vs ${g.tw.toFixed(1)})`); ok(g.gap >= 6 && g.gap <= 10, `${w}: gap under the tools ${g.gap.toFixed(1)} px`);
  await p.click('.bl-submit-open'); await wait(800);
  await p.fill('#sub-desc', 'Two shelves and a spinner up top. The spike lane makes the last crate tricky.');
  await p.locator('#sub-diff').fill('6'); await p.fill('#sub-email', 'player@example.com'); await wait(300);
  await shot('2-form-saved', '#submit');
  ok(await p.locator('[data-sub="send"]').isEnabled(), `${w}: Send is on for a saved level`);
  ok((await p.locator('#sub-who').textContent()).includes('5678'), `${w}: the player ID ending shows`);
  await p.click('[data-sub="send"]'); await wait(600);
  await shot('3-confirm', '.bl-sheet');
  ok((await p.locator('#modal-title').textContent()).includes('Sky ladder'), `${w}: the confirm names the level`);
  await p.click('#sub-go'); await wait(900);
  await shot('4-sent', '#submit');
  // unsaved changes: mirror the board, then open the form again
  await p.click('[data-sub="close"]'); await p.click('[data-act="mirror"]'); await wait(300);
  await p.click('.bl-submit-open'); await wait(700);
  await shot('5-unsaved', '#submit');
  ok(await p.locator('[data-sub="send"]').isDisabled(), `${w}: Send waits until the level is saved`);
  // a reviewer opening a submitted level
  const hash = await p.evaluate(lv => { const b = new TextEncoder().encode(JSON.stringify({ name: 'Sky ladder', difficulty: 6, palette: 'PAL-01', swap: {}, level: lv })); let s = ''; b.forEach(x => { s += String.fromCharCode(x); }); return '#review=' + btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }, LEVEL);
  await p.goto(`${ROOT}/apps/giddys-blinko/builder/${hash}`, { waitUntil: 'load' }); await p.reload({ waitUntil: 'load' });
  await p.waitForSelector('#review-bar', { timeout: 40000 }); await wait(1500);
  await p.screenshot({ path: `${OUT}/6-review-${w}.png` });
  ok(await p.locator('#submit').isHidden(), `${w}: no Submit while reviewing`);
  await ctx.close();
}

async function admin(browser, w) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
  const p = await ctx.newPage();
  p.on('pageerror', e => log.push(`pageerror admin ${w} ${e.message}`));
  await p.route(/\/admin\/api\/levels/, r => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ submissions: [SUB, { ...SUB, id: 'lv_TestLevel0002', name: 'Spinner storm', difficulty: 9, email: null, description: 'Five spinners. Good luck.' }], counts: { pending: 2, approved: 0, rejected: 0 }, status: 'pending' }) }));
  await p.route(/\/admin\/api\/testing/, r => r.fulfill({ status: 200, contentType: 'application/json', body: '{"mode":{"demo":true}}' }));
  await p.goto(`${ROOT}/admin/levels.html`, { waitUntil: 'load' }); await wait(1500);
  await p.screenshot({ path: `${OUT}/7-admin-levels-${w}.png`, fullPage: true });
  ok((await p.locator('.lv-item').count()) === 2, `${w}: two levels listed`);
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  for (const w of [320, 412]) { try { await builder(browser, w); } catch (e) { log.push(`FAIL builder ${w} ${e.message.split('\n')[0]}`); } try { await admin(browser, w); } catch (e) { log.push(`FAIL admin ${w} ${e.message.split('\n')[0]}`); } }
  await browser.close();
  console.log(log.join('\n'));
})();
