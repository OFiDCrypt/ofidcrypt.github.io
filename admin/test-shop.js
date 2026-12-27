// admin.giddys.ca/test-shop (Madden, Dec 27): the app's test shop switch and its test products, saved on the swap server
// (giddy-key-swaps testShop/). Nothing here moves money: the test shop takes Square sandbox cards and Solana devnet tokens only.
(function () {
  'use strict';
  const { $, esc, status, api, confirmChange, ago } = window.Admin;
  const call = api('/admin/api/shop-settings', 'X-Shop-Settings-Panel');
  const EXAMPLE = [
    { id: 1, title: 'Test book', kind: 'Test product', price: 5, desc: 'A pretend chapter book for trying checkout.', image: 'stores/giddys/media/p1a.webp' },
    { id: 2, title: 'Test bouncy balls', kind: 'Test product', price: 2.5, desc: 'A pretend pack for trying a cart with two items.', image: 'stores/giddys/media/p2a.webp' },
    { id: 3, title: 'Test digital gift', kind: 'Test product', price: 1, desc: 'A pretend gift code, the smallest test order.', image: 'stores/giddys/media/p1c.webp' },
  ];
  let saved = null;                 // the settings as the server has them
  let draft = null;                 // the page's copy while editing
  let tokensReady = false;          // whether the swap server has a wallet for devnet payments

  const pick = (s) => ({ on: s.on, products: s.products, testers: s.testers || [] });
  const same = () => JSON.stringify(pick(draft)) === JSON.stringify(pick(saved));
  // The test list box: one address a line, blank lines and repeats left out
  const readTesters = () => [...new Set($('testers').value.split(/[\s,]+/).map((w) => w.trim()).filter(Boolean))];
  const changed = () => { $('savebar').hidden = same(); };

  function draw() {
    $('on').checked = draft.on;
    if (document.activeElement !== $('testers')) $('testers').value = (draft.testers || []).join('\n');
    $('onLabel').textContent = draft.on ? 'On: the shop\'s Checkout runs as a Demo' : 'Off: no Demo checkout';
    $('products').innerHTML = draft.products.length ? draft.products.map((p, i) => `<tr data-i="${i}">
      <td data-label="No."><input class="admin-input admin-input-sm" data-k="id" inputmode="numeric" value="${esc(p.id)}" aria-label="Number"></td>
      <td data-label="Name" class="admin-wide"><input class="admin-input" data-k="title" maxlength="80" value="${esc(p.title)}" aria-label="Name"></td>
      <td data-label="Kind" class="admin-wide"><input class="admin-input" data-k="kind" maxlength="40" value="${esc(p.kind)}" aria-label="Kind"></td>
      <td data-label="Price CAD" class="num"><input class="admin-input admin-input-sm" data-k="price" inputmode="decimal" value="${esc(p.price)}" aria-label="Price in CAD"></td>
      <td data-label="Description" class="admin-wide"><input class="admin-input" data-k="desc" maxlength="300" value="${esc(p.desc)}" aria-label="Description"></td>
      <td data-label="Picture" class="admin-wide"><input class="admin-input" data-k="image" maxlength="200" value="${esc(p.image)}" aria-label="Picture"></td>
      <td class="admin-wide"><button class="btn" type="button" data-remove="${i}">Remove</button></td>
    </tr>`).join('') : '<tr><td class="admin-empty" colspan="7">No test products. The app\'s test shop will be empty.</td></tr>';
    changed();
  }

  function show(settings) {
    saved = settings;
    draft = JSON.parse(JSON.stringify(settings));
    $('ready').textContent = `Devnet token payments ${tokensReady ? 'are ready' : 'need the shop wallet (REVENUE_WALLET) on the swap server'}. ${settings.updatedAt ? `Last saved ${ago(settings.updatedAt)}.` : 'Never saved: these are the example products.'}`;
    draw();
  }

  async function load() {
    try {
      const r = await call('GET', '/test-shop');
      tokensReady = r.tokensReady;
      show(r.settings);
      status('Ready.', 'good');
    } catch (e) { status(`Could not load: ${e.message}`, 'bad'); }
    loadSwapWallet();
  }

  // The devnet test swap wallet (giddy-key-swaps testSwap/): read only, its address and what it holds
  async function loadSwapWallet() {
    try {
      const { wallet: w } = await call('GET', '/test-swap');
      const held = ['SOL', 'USDC', 'GIDDY'].filter((s) => s in w).map((s) => `${esc(w[s] ?? '?')} test ${s}`).join(', ');
      $('swapWallet').innerHTML = `<code>${esc(w.address)}</code><br>Holds ${held}.`;
    } catch (e) { $('swapWallet').textContent = `Could not read it: ${e.message}`; }
  }

  $('on').addEventListener('change', () => { draft.on = $('on').checked; draw(); });
  $('testers').addEventListener('input', () => { draft.testers = readTesters(); changed(); });
  $('products').addEventListener('input', (e) => {
    const box = e.target.closest('[data-k]'); if (!box) return;
    const p = draft.products[Number(box.closest('tr').dataset.i)];
    p[box.dataset.k] = ['id', 'price'].includes(box.dataset.k) ? Number(box.value) : box.value;
    changed();
  });
  $('products').addEventListener('click', (e) => {
    const b = e.target.closest('[data-remove]'); if (!b) return;
    draft.products.splice(Number(b.dataset.remove), 1);
    draw();
  });
  $('add').addEventListener('click', () => {
    const next = Math.max(0, ...draft.products.map((p) => Number(p.id) || 0)) + 1;
    draft.products.push({ id: next, title: '', kind: 'Test product', price: 1, desc: '', image: EXAMPLE[0].image });
    draw();
  });
  $('reset').addEventListener('click', () => { draft.products = JSON.parse(JSON.stringify(EXAMPLE)); draw(); });
  $('undo').addEventListener('click', () => { draft = JSON.parse(JSON.stringify(saved)); draw(); });
  $('save').addEventListener('click', async () => {
    const turning = draft.on !== saved.on ? (draft.on ? 'This switches the Demo checkout on in the shop. ' : 'This switches the Demo checkout off in the shop. ') : '';
    if (!(await confirmChange('Save the test shop?', `${turning}${draft.products.length} test product${draft.products.length === 1 ? '' : 's'}, ${(draft.testers || []).length} wallet${(draft.testers || []).length === 1 ? '' : 's'} on the test list. No real money moves in the test shop.`))) return;
    $('save').disabled = true;
    try {
      const r = await call('PUT', '/test-shop', { settings: { on: draft.on, products: draft.products, testers: draft.testers || [] } });
      const dropped = draft.products.length - r.settings.products.length;
      const badWallets = (draft.testers || []).length - (r.settings.testers || []).length;
      show(r.settings);
      const notes = [dropped > 0 ? `${dropped} product${dropped === 1 ? ' was' : 's were'} left out: each needs a number from 1 to 999, a name and a price from $0.50 to $1,000.` : '',
        badWallets > 0 ? `${badWallets} line${badWallets === 1 ? ' on the test list isn\'t' : 's on the test list aren\'t'} a Solana wallet address, so ${badWallets === 1 ? 'it was' : 'they were'} left out.` : ''].filter(Boolean);
      status(notes.length ? `Saved. ${notes.join(' ')}` : 'Saved.', notes.length ? 'bad' : 'good');
    } catch (err) { status(`Not saved: ${err.message}`, 'bad'); }
    $('save').disabled = false;
  });

  load();
})();
