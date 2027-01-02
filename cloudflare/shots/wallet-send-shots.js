// Pictures of the wallet's Send sheet, Swap sheet and first token cards at phone widths, before (redesign) and after (wallet-send-tidy),
// in Demo mode's look. Nothing outside the page is reached (Playwright aborts it); the sheets are filled with sample values by hand,
// so the pictures show the layout only. Run by .github/workflows/wallet-send-shots.yml.
//   node cloudflare/shots/wallet-send-shots.js http://localhost:8150 /tmp/shots after
const { chromium } = require('playwright');
const [base, out, tag] = process.argv.slice(2);

const FILL = () => {
  const $ = (id) => document.getElementById(id);
  const coin = (img, src) => { img.hidden = false; img.src = src; img.dataset.shape = 'coin'; };
  // the token cards: a long and a short holding
  const qty = (sym, v) => { const b = $(`qty-${sym}`); if (!b) return; if (document.body.dataset.shotTag === 'after') { b.classList.add('lq-tick'); b.replaceChildren(Object.assign(document.createElement('span'), { textContent: v })); } else b.textContent = v; };
  const long = document.body.dataset.shotTag === 'after' ? '6,787,484' : '6,787,484.078';
  qty('EXPB', long); qty('GIDDY', document.body.dataset.shotTag === 'after' ? '1,107.24' : '1,107.245');
  $('price-EXPB').innerHTML = '<span>$0.0000205</span><span>CAD</span>'; $('value-EXPB').textContent = '$139.22'; $('price-GIDDY').innerHTML = '<span>$1.02</span><span>CAD</span>'; $('value-GIDDY').textContent = '$1107.25';
  // Send, filled as in Madden's picture
  $('sendNet').hidden = false;
  $('sendToken').innerHTML = '<option>SOL</option>';
  coin($('sendLogo'), '/brands/ofidcrypt/media/token-giddy.webp');
  $('sendHaveLabel').hidden = false;
  const have = document.createElement('span');
  if (document.body.dataset.shotTag === 'after') have.append(Object.assign(document.createElement('b'), { textContent: '26' }), '.876131'); else have.textContent = '26.876131';
  $('sendHave').replaceChildren(have);
  $('sendTo').value = 'BaRKpuXPDtr5XUsvS52ihd189xxxxxxxxxxxxxxxxxx'; $('sendAmount').value = '1';
  $('sendWorth').textContent = document.body.dataset.shotTag === 'after' ? '$83.32 CAD' : '$83.32 CAD test value';
  if (document.body.dataset.shotTag === 'after') $('sendWorth').closest('.swap-sum').classList.add('is-test');
  $('sendMsg').textContent = document.body.dataset.shotTag === 'after' ? "Solana's test network didn't answer while getting the network fee. Nothing was sent. Please try again." : '';
  $('sendMsg').dataset.tone = 'bad';
  $('sendReview').textContent = 'Review';
  // Swap, as in Madden's picture
  coin($('swapFromLogo'), '/brands/ofidcrypt/media/token-expb.webp'); coin($('swapToLogo'), '/brands/ofidcrypt/media/token-giddy.webp');
  $('swapFromName').replaceChildren(Object.assign(document.createElement('span'), { textContent: 'eXPB' }));
  $('swapToName').replaceChildren(Object.assign(document.createElement('span'), { textContent: 'GIDDY' }));
  $('swapH').firstElementChild.textContent = 'Swap teXPB for tGIDDY';
};

(async () => {
  const browser = await chromium.launch();
  for (const w of [360, 393]) {
    const page = await browser.newPage({ viewport: { width: w, height: 900 }, deviceScaleFactor: 2 });
    await page.route(/^https?:\/\/(?!localhost)/, (r) => r.abort());
    await page.goto(`${base}/wallet.html`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);
    await page.evaluate((t) => { document.body.dataset.shotTag = t; }, tag);
    await page.evaluate(FILL);
    const cards = page.locator('#card-EXPB');
    await page.addStyleTag({ content: 'nav, .lower-nav, .bottom-nav, [class*="lower-nav"], .demo-tab { display: none !important; }' });
    await cards.scrollIntoViewIfNeeded();
    await page.locator('#card-EXPB').screenshot({ path: `${out}/${tag}-${w}-card-expb.png` });
    await page.locator('#card-GIDDY').screenshot({ path: `${out}/${tag}-${w}-card-giddy.png` });
    for (const id of ['send-sheet', 'swap-sheet']) {
      await page.evaluate((id) => { document.querySelectorAll('.wsheet').forEach((s) => { s.style.display = 'none'; }); const s = document.getElementById(id); s.classList.remove('hidden'); s.style.display = 'flex'; }, id);
      await page.waitForTimeout(300);
      const panel = page.locator(`#${id} .panel`).first();
      await panel.screenshot({ path: `${out}/${tag}-${w}-${id}.png` });
    }
    const fit = await page.evaluate(() => { const b = document.getElementById('qty-EXPB'); return b.scrollWidth <= b.clientWidth + 1; });
    console.log(`${tag} ${w}px: EXPB I hold ${fit ? 'fits' : 'scrolls'}`);
    await page.close();
  }
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
