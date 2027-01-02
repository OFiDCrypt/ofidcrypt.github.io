// Dark pictures of the sign-up page, seller terms, plans page and privacy page, with every server answered by sample data
// (Playwright routes; nothing reaches a real server).
//   node cloudflare/shots/signup-gaps-shots.js http://localhost:8150 /tmp/shots/after [list of shot ids]
// Side branch signup-gaps-shots only (never merge).
const { chromium } = require('playwright');
const fs = require('fs');
const [base, out, only] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });

const OPTIONS = {
  countries: [{ code: 'CA', name: 'Canada', on: true, sell: 'ofid', numbers: [{ id: 'registration', label: 'business number', hint: 'Your CRA business number, if you have one' }, { id: 'tax', label: 'GST/HST number', hint: 'Optional' }] }],
  businessTypes: [{ id: 'sole_proprietor', name: 'Sole proprietor' }, { id: 'partnership', name: 'Partnership' }, { id: 'corporation', name: 'Corporation' }, { id: 'non_profit', name: 'Non-profit' }],
  sells: [{ id: 'physical', name: 'Things you ship' }, { id: 'digital', name: 'Digital goods' }],
  plans: [
    { id: 'starter', name: 'Starter', monthlyCad: 0, cardFeePercent: 1, note: 'No monthly fee. 1% on card sales, 0% on token sales.' },
    { id: 'plus', name: 'Plus', monthlyCad: 19, cardFeePercent: 0, note: 'No fee on sales. Your own domain and gifts with purchase.', soon: true },
    { id: 'pro', name: 'Pro', monthlyCad: 49, cardFeePercent: 0, note: 'No fee on sales. Staff, more stores and priority review.', soon: true },
  ],
  charges: false,
  sellerTerms: { version: '1.0', url: '/pages/seller-terms', draft: true },
};

async function page(browser, { signedIn = true, merchant = true, tester = true, w = 393, h = 852 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, colorScheme: 'dark' });
  const p = await ctx.newPage();
  const json = (route, body, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(body) });
  await p.route(/accounts\.ofidcrypt\.com/, r => {
    const u = r.request().url();
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.includes('/v1/auth/refresh')) return signedIn ? json(r, { accessToken: 'a', refreshToken: 'r' }) : json(r, { error: 'bad' }, 401);
    if (u.endsWith('/v1/me')) return json(r, { id: 'acc', emailHint: 'to***@gmail.com' });
    if (u.includes('/v1/me/profile')) return json(r, { profile: { name: 'Tokin', phone: '', street: '', city: 'Kelowna', region: 'BC', postal: '' } });
    if (u.includes('/v1/engine/token')) return json(r, { token: 't' });
    return json(r, {});
  });
  await p.route(/commerce-production/, r => {
    const u = r.request().url();
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.includes('/setup/options')) return json(r, OPTIONS);
    if (u.includes('/me/merchant')) return json(r, { merchant: merchant ? { id: 'm', displayName: "Giddy's Test Toys", isTest: false, plan: 'starter', stores: [{ id: 'st', address: 'giddys-test' }] } : null });
    if (u.includes('/concierge/me/seller')) return json(r, { seller: null });
    if (u.includes('/me/payouts')) return json(r, { square: { offered: false } });
    return json(r, {});
  });
  await p.route(/points\.giddys\.ca|api\.giddys\.ca/, r => {
    const u = r.request().url();
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
    if (u.includes('/v1/me/features')) return json(r, { on: [], tester });
    if (u.endsWith('/v1/me')) return json(r, { profile: { name: 'Tokin', nameChosen: true } });
    if (u.includes('/v1/auth')) return json(r, { accessToken: 'e', refreshToken: 'er', playerKey: 'pk' });
    return json(r, {});
  });
  await p.route(/fonts\.googleapis|fonts\.gstatic|googletagmanager|media\.giddys\.ca/, r => r.abort());
  if (signedIn) await p.addInitScript(() => {
    localStorage.setItem('ofid.account', JSON.stringify({ refreshToken: 'r' }));
    localStorage.setItem('lq:ofidcrypt-site:account', JSON.stringify({ playerKey: 'pk', refreshToken: 'er' }));
  });
  return { ctx, p };
}

const SHOTS = {
  // The account panel, signed in with a store
  panel: async (b) => { const { ctx, p } = await page(b); await p.goto(base + '/pages/signup.html'); await p.waitForTimeout(1800); await p.screenshot({ path: `${out}/signup-panel.png`, fullPage: false }); await ctx.close(); },
  panelFull: async (b) => { const { ctx, p } = await page(b); await p.goto(base + '/pages/signup.html'); await p.waitForTimeout(1800); await p.screenshot({ path: `${out}/signup-full.png`, fullPage: true }); await ctx.close(); },
  // The Delete account card
  del: async (b) => {
    const { ctx, p } = await page(b); await p.goto(base + '/pages/signup.html'); await p.waitForTimeout(1800);
    await p.click('#signupDelete'); await p.waitForTimeout(900);
    await p.screenshot({ path: `${out}/delete-card.png` });
    await p.click('#setupNext'); await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}/delete-untick.png` });
    await ctx.close();
  },
  // Store setup's Plan step with the seller terms tick (signed in, no store yet)
  plan: async (b) => {
    const { ctx, p } = await page(b, { merchant: false }); await p.goto(base + '/pages/signup.html#store'); await p.waitForTimeout(2000);
    for (const [k, v] of [['store', "Giddy's Test Toys"], ['semail', 'me@example.com']]) await p.fill(`[data-k="${k}"]`, v);
    await p.click('#setupNext'); await p.waitForTimeout(500);
    await p.check('input[name="type"][value="sole_proprietor"]'); await p.check('input[name="sells"][value="physical"]');
    await p.click('#setupNext'); await p.waitForTimeout(500);
    await p.click('#setupNext'); await p.waitForTimeout(700);
    await p.screenshot({ path: `${out}/plan-step.png` });
    await p.check('input[name="adult"]');
    await p.click('#setupNext'); await p.waitForTimeout(500);
    await p.screenshot({ path: `${out}/plan-step-error.png` });
    await ctx.close();
  },
  terms: async (b) => { const { ctx, p } = await page(b, { signedIn: false }); await p.goto(base + '/pages/seller-terms.html'); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/seller-terms.png` }); await p.screenshot({ path: `${out}/seller-terms-full.png`, fullPage: true }); await ctx.close(); },
  plansTester: async (b) => { const { ctx, p } = await page(b); await p.goto(base + '/pages/plans.html'); await p.waitForTimeout(2200); await p.screenshot({ path: `${out}/plans-tester.png`, fullPage: true }); await ctx.close(); },
  plansOther: async (b) => { const { ctx, p } = await page(b, { tester: false }); await p.goto(base + '/pages/plans.html'); await p.waitForTimeout(2200); await p.screenshot({ path: `${out}/plans-not-tester.png` }); await ctx.close(); },
  plansOut: async (b) => { const { ctx, p } = await page(b, { signedIn: false }); await p.goto(base + '/pages/plans.html'); await p.waitForTimeout(2200); await p.screenshot({ path: `${out}/plans-signed-out.png` }); await ctx.close(); },
  privacy: async (b) => { const { ctx, p } = await page(b, { signedIn: false }); await p.goto(base + '/docs/privacy-policy.html'); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/privacy.png`, fullPage: true }); await ctx.close(); },
  privacyWide: async (b) => { const { ctx, p } = await page(b, { signedIn: false, w: 1280, h: 900 }); await p.goto(base + '/docs/privacy-policy.html'); await p.waitForTimeout(1200); await p.screenshot({ path: `${out}/privacy-wide.png` }); await ctx.close(); },
};

(async () => {
  const browser = await chromium.launch();
  const ids = only ? only.split(',') : Object.keys(SHOTS);
  for (const id of ids) { try { await SHOTS[id](browser); console.log('ok', id); } catch (e) { console.log('FAIL', id, e.message.split('\n')[0]); } }
  await browser.close();
})();
