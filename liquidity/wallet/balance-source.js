/* Wallet plug-in: one place that says where the wallet's balances come from (Madden, Dec 27: "just replace the real module with
   these fake ones ... and show the balance at the top", "just have a demo Banner somewhere").
   While the owner has the test shop on (admin.giddys.ca/test-shop) and this wallet is on its test list ("Test list only", Dec 27), the wallet reads the connected wallet's Solana devnet test
   tokens (giddy-key-swaps testShop/, GET /api/test-shop/balances/:wallet) in place of the main network: the same rows and the
   same total, test GIDDY counted at 1 CAD as in the shop's Demo checkout, and the demo note shown on the balance card.
   Otherwise, and for every wallet not on the list, the main network, as always (GET /api/balances/:wallet). The server's answer
   for a wallet is read once a page load.

     loadBalances(wallet, mainUrl) -> { balances: { SYM: 'exact amount' }, prices: { SYM: usd } | null, test }
       mainUrl: the main network's balances address for that wallet (wallet.js getApiUrl)
       prices:  only what the source settles itself (test GIDDY); every other token keeps the page's market price */
const API = (globalThis.GIDDYS_SERVERS && globalThis.GIDDYS_SERVERS.swap) || "https://api.giddys.ca";
const modes = new Map();   // wallet -> the server's answer for it

const getJson = (url) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));

/** { test: true, cadUsd } while the test shop is on for this wallet, else { test: false } (and on any error: the main network is the safe side) */
export function balanceSource(wallet) {
  if (!modes.has(wallet)) modes.set(wallet, getJson(`${API}/api/test-shop?wallet=${encodeURIComponent(wallet)}`).then((s) => (s && s.on ? { test: true, cadUsd: Number(s.cadUsd) || 0.73 } : { test: false })).catch(() => ({ test: false })));
  return modes.get(wallet);
}

export async function loadBalances(wallet, mainUrl) {
  const src = await balanceSource(wallet);
  const note = document.getElementById("demoNote");
  if (note) note.hidden = !src.test;
  if (!src.test) return { balances: await getJson(mainUrl), prices: null, test: false };
  const r = await getJson(`${API}/api/test-shop/balances/${encodeURIComponent(wallet)}`);
  const b = (r && r.balances) || {};
  return { balances: { SOL: b.SOL || "0", USDC: b.USDC || "0", GIDDY: b.GIDDY || "0" }, prices: { GIDDY: src.cadUsd }, test: true };
}
