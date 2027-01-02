// Pictures of the Linked apps lists with an email sign-in row, before and after the Jan 1 change (side branch signin-row-label;
// CI only, needs playwright). Blinko's Link apps window and the website's points panel (leaderboard.html), each fed a made-up
// account by a fake points server, so nothing real is read or changed.
// usage: node tests/shots/linked-apps.js <before game url> <after game url> <before site url> <after site url> <out dir>
const { chromium } = require('playwright');
const [beforeGame, afterGame, beforeSite, afterSite, out] = process.argv.slice(2);
const at = h => new Date(Date.now() - h * 3600000).toISOString();
// Jan 2 case: before = today's live answer (the session stands on the email row, first used on the website as giddys-shop, no appName);
// after = the engine fix (this app's own key row is current, rows carry appName) drawn by the new lists.
const ROWS_BEFORE = [
  { id: 'id_mail', provider: 'account', app: 'giddys-shop', client: 'web', linkedAt: at(30), lastUsedAt: at(0), current: true, device: 'Website', place: 'www.ofidcrypt.com' },
  { id: 'id_ts', provider: 'player-key', app: 'trip-sheet', client: 'android', linkedAt: at(1), lastUsedAt: null, current: false, device: 'Android browser' },
];
const ROWS_AFTER = [
  { id: 'id_this', provider: 'player-key', app: 'blinko', appName: 'Giddy\u2019s Blinko', client: 'web', linkedAt: at(1), lastUsedAt: at(0), current: true, place: 'blinko.giddys.ca' },
  { id: 'id_mail', provider: 'account', app: 'giddys-shop', appName: 'Giddy\u2019s Shop', client: 'web', linkedAt: at(30), lastUsedAt: at(0), current: false, device: 'Website', place: 'www.ofidcrypt.com' },
  { id: 'id_ts', provider: 'player-key', app: 'trip-sheet', appName: 'Trip Sheet', client: 'android', linkedAt: at(1), lastUsedAt: at(0), current: false, device: 'Android browser' },
];
const ROWS = ROWS_AFTER;
const withFlags = rows => rows.map(r => Object.assign({}, r, { signIn: r.provider !== 'player-key', canUnlink: !r.current && r.provider === 'player-key' }));
const rowsFor = tag => (tag === 'after' ? withFlags(ROWS_AFTER) : withFlags(ROWS_BEFORE));
const ME = { profile: { id: 'p_VToHnPIFJVkyjvK6', name: 'Tokin', points: 83749, lifetimePoints: 90210, onLeaderboards: true }, apps: ROWS.map(r => ({ app: r.app, client: r.client })), unlocks: [], owned: {}, choices: {} };

async function fakeServer(page, tag = 'after') {
  await page.route(/points\.giddys\.ca|points-engine-production/, route => {
    const u = new URL(route.request().url()), m = route.request().method();
    const json = (b, s = 200) => route.fulfill({ status: s, contentType: 'application/json', headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' }, body: JSON.stringify(b) });
    if (m === 'OPTIONS') return json({}, 204);
    if (u.pathname === '/v1/me/apps') return json({ apps: rowsFor(tag) });
    if (u.pathname === '/v1/me') return json(ME);
    if (/^\/v1\/auth\//.test(u.pathname)) return json({ playerId: ME.profile.id, accessToken: 'acc', refreshToken: 'ref', expiresIn: 3600 });
    if (u.pathname === '/v1/apps') return json({ apps: [{ id: 'blinko', name: 'Giddy\u2019s Blinko' }, { id: 'trip-sheet', name: 'Trip Sheet' }, { id: 'giddys-shop', name: 'Giddy\u2019s Shop' }] });
    if (/leaderboards/.test(u.pathname)) return json({ rows: [], me: null });
    return json({});
  });
}

async function gameShot(b, url, tag, w) {
  const p = await b.newPage({ viewport: { width: w, height: 760 }, deviceScaleFactor: 2 });
  await fakeServer(p, tag);
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForFunction(() => window.GBlinko && GBlinko.LinkFlow, null, { timeout: 20000 });
  await p.evaluate(rows => {
    const request = async (method, path) => (path === '/v1/me/apps' ? { apps: rows } : path === '/v1/apps' ? { apps: [] } : {});
    GBlinko.LinkFlow.create({ request, signedIn: () => true, restore: async () => {}, refreshMe: async () => {}, me: () => null, show: async () => {}, confirm: async () => false, showCode: () => {} }).sheet();
  }, rowsFor(tag));
  await p.waitForTimeout(900);
  const m = await p.evaluate(() => {
    const d = document.querySelector('[role=dialog]'); if (!d) return { found: false };
    const lis = [...d.querySelectorAll('li')];
    const mail = lis.find(li => /Email sign-in|first used in/.test(li.textContent)) || lis[1];
    const over = [...d.querySelectorAll('button')].some(x => { const r = x.getBoundingClientRect(); return r.right > innerWidth + 0.5 || r.left < -0.5; });
    return { found: true, mailUnlink: !!(mail && /UNLINK/.test(mail.textContent)), over };
  });
  console.log(`${m.found && !m.over ? 'ok  ' : 'FAIL'} game ${tag} ${w}px: email row has UNLINK ${m.mailUnlink}, outside ${m.over}`);
  await p.screenshot({ path: `${out}/blinko-${tag}-${w}.png` });
  await p.close();
}

async function siteShot(b, url, tag, w) {
  const p = await b.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 });
  await fakeServer(p, tag);
  await p.addInitScript(() => {
    localStorage.setItem('lq:giddys-shop:account', JSON.stringify({ playerKey: 'pk_fake', refreshToken: 'ref' }));
    localStorage.setItem('lq:giddys-shop:signed-in', '1');
  });
  await p.goto(url, { waitUntil: 'load' });
  await p.waitForTimeout(2500);
  const li = p.locator('.lq-apps').first();
  const has = await li.count();
  if (has) await li.scrollIntoViewIfNeeded().catch(() => {});
  await p.waitForTimeout(300);
  const m = await p.evaluate(() => { const rows = [...document.querySelectorAll('.lq-app')]; return { rows: rows.length, mailUnlink: rows.some(r => /first used in|Trip Sheet/.test(r.textContent) && /Unlink/.test(r.textContent) && /app\.trip-sheet\.com|first used/.test(r.textContent)) }; });
  console.log(`${m.rows ? 'ok  ' : 'FAIL'} site ${tag} ${w}px: ${m.rows} rows, email row has Unlink ${m.mailUnlink}`);
  if (has) await li.screenshot({ path: `${out}/site-${tag}-${w}.png` }).catch(() => p.screenshot({ path: `${out}/site-${tag}-${w}.png` }));
  else await p.screenshot({ path: `${out}/site-${tag}-${w}.png`, fullPage: true });
  await p.close();
}

(async () => {
  const b = await chromium.launch();
  for (const w of [320, 412]) {
    await gameShot(b, beforeGame, 'before', w); await gameShot(b, afterGame, 'after', w);
    await siteShot(b, beforeSite, 'before', w).catch(e => console.log('FAIL site before ' + w + ' ' + e.message));
    await siteShot(b, afterSite, 'after', w).catch(e => console.log('FAIL site after ' + w + ' ' + e.message));
  }
  await b.close();
})();
