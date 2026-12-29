// Pictures of the Demo mode swap sheet's labels, before and after tSOL / tUSDC (Madden, Dec 28: "instead of using the word test
// ... just put a t in front of the ticker on the labels"; the drop-downs keep SOL and USDC). The Wallet tab at 360 and 412 px,
// dark, connected in Demo mode, swapping 2.60915966 tSOL to tUSDC against a test swap wallet that holds 4.08 tUSDC (the case in
// his screenshot), then a small swap that fits. Run by a branch-only workflow (tusdc-wording-shots.yml on branch tusdc-wording, left out at merge):
//   node tusdc-wording.js <android app base url> <out folder> <before|after>
'use strict';
const { chromium } = require('playwright');
const [APP, OUT, LABEL] = process.argv.slice(2);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const log = [];
const ADDR = '7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU';   // a made-up test-list wallet for the pictures
const WALLET = JSON.stringify({ address: ADDR, walletName: 'Privy', signIn: true, savedAt: 1 });
const SOL_MINT = 'So11111111111111111111111111111111111111112';
const USDC_MINT = '4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU';   // Circle's devnet USDC (the server's default, TEST_USDC=circle)

(async () => {
  const browser = await chromium.launch();
  for (const w of [360, 412]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'dark' });
    await ctx.addInitScript(`window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {} };`);
    await ctx.addInitScript(([wallet, addr]) => {
      try { localStorage.setItem('ofid_wallet', wallet); localStorage.setItem('lq-demo-wallet', addr); } catch (e) { /* frames with no storage */ }
    }, [WALLET, ADDR]);
    const p = await ctx.newPage();
    p.on('pageerror', (e) => log.push(`pageerror ${e.message}`));
    // The shop server's answers in Demo mode: devnet, the wallet's test tokens, what the test swap wallet holds, prices
    await p.route('**/api/network/**', (r) => r.fulfill({ json: { network: 'devnet', tokens: [{ sym: 'SOL', mint: null, decimals: 9 }, { sym: 'USDC', mint: USDC_MINT, decimals: 6 }] } }));
    await p.route('**/api/test-shop/balances/**', (r) => r.fulfill({ json: { success: true, network: 'devnet', balances: { SOL: '13.11985508', USDC: '0' } } }));
    await p.route('**/api/test-swap/pool', (r) => r.fulfill({ json: { success: true, network: 'devnet', pool: { SOL: '11.9', USDC: '4.081438' } } }));
    await p.route('**/api/prices', (r) => r.fulfill({ json: { SOL: { price: 58.76 }, USDC: { price: 1 } } }));
    await p.goto(`${APP}/wallet.html`, { waitUntil: 'load' });
    await wait(2500);
    for (const [step, amount] of [['too-big', '2.60915966'], ['fits', '0.05']]) {
      await p.evaluate(() => window.openSwap && window.openSwap('SOL', 'USDC'));
      await wait(700);
      await p.fill('#swapAmount', amount);
      await p.dispatchEvent('#swapAmount', 'input');
      await wait(900);
      const t = await p.evaluate(() => Object.fromEntries(['swapH', 'swapHave', 'swapGet', 'swapGo', 'swapMsg', 'swapFromName', 'swapToName']
        .map((id) => [id, (document.getElementById(id) || {}).textContent || ''])));
      log.push(`${LABEL} ${w} ${step}: title "${t.swapH.trim()}" | have "${t.swapHave.trim()}" | get "${t.swapGet.trim()}" | button "${t.swapGo.trim()}" | message "${t.swapMsg.trim()}" | pickers "${t.swapFromName.trim()}" / "${t.swapToName.trim()}"`);
      await p.screenshot({ path: `${OUT}/${LABEL}-${w}-${step}.png` });
      await p.evaluate(() => window.closeSwapSheet && window.closeSwapSheet());
      await wait(500);
    }
    await ctx.close();
  }
  await browser.close();
  console.log(log.join('\n'));
})().catch((e) => { console.log(`FAIL ${e.message}`); process.exit(1); });
