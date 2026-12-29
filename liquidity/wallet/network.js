/* Wallet plug-in: the one place the website and the app ask which Solana network a wallet's token features use (Madden, Dec 27:
   "seamlessly switch between devnet and main net without affecting customer flow"; "Anything associated to tokens should be
   considered part of the devnet testing"). The shop server decides (giddy-key-swaps network/, GET /api/network/:wallet):
     devnet  while the owner has the test shop on (admin.giddys.ca/test-shop) and this wallet is on its test list: Demo mode
     main    every other wallet, and on any error (the main network is the safe side): customers never see devnet

   In Demo mode the wallet's rows and total show the wallet's devnet test tokens (test GIDDY counted at 1 CAD, as in the shop's
   Demo checkout) with the demo note on the balance card, swaps run on devnet between the test tokens (testSwap/ on the server),
   and Send sends test tokens on devnet. The shop's Demo checkout asks the same server question (liquidity/store/checkout-test.js).

     NETWORKS.main / .devnet      { chain, rpc(), explorer(sig), serverSends }: where the wallet's signing (Privy), Send and the
                                  swap result talk to Solana. Both nodes are the shop server's (/api/rpc, /api/rpc/devnet: Helius),
                                  so no key reaches a browser and the free public devnet node, which turns busy apps away, is never used.
                                  serverSends: the wallet only signs and the page sends through that node (sendSigned), as swaps do,
                                  so a wallet's own sending can't stop a payment (Madden, Dec 27: Privy's own devnet send failed
                                  out of sight). On for both: a live SOL send (Dec 29, 02:19 UTC) stopped inside Privy before any send
                                  reached /api/rpc, the same failure Demo mode had on Dec 27.
     sendSigned(net, bytes)       sends a signed transaction through that network's node -> its signature
     networkOf(wallet)            -> { name: 'main' | 'devnet', tokens: { SYM: { mint, decimals } } | null }   read once a page load
     loadBalances(wallet, mainUrl) -> { balances: { SYM: 'exact amount' }, cadPrices: { SYM: cad } | null, network, pool }
       mainUrl:   the main network's balances address for that wallet (wallet.js getApiUrl)
       cadPrices: only what the network settles itself, in CAD (test GIDDY: 1); every other token keeps the page's market price
       pool:      in Demo mode, what the test swap wallet holds ({ SYM: 'amount' }, GET /api/test-swap/pool), so the swap sheet can stop
                  a swap it can't pay out; null on the main network or when it can't be read */
const API = (globalThis.GIDDYS_SERVERS && globalThis.GIDDYS_SERVERS.swap) || "https://api.giddys.ca";
export const NETWORKS = Object.freeze({
  main: Object.freeze({ chain: "solana:mainnet", rpc: () => `${API}/api/rpc`, explorer: (sig) => `https://solscan.io/tx/${sig}`, serverSends: true }),
  devnet: Object.freeze({ chain: "solana:devnet", rpc: () => `${API}/api/rpc/devnet`, explorer: (sig) => `https://solscan.io/tx/${sig}?cluster=devnet`, serverSends: true }),
});

/** Sends a signed transaction (bytes) through the network's own node and returns its signature; the node checks it first. */
export async function sendSigned(net, bytes) {
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  const res = await fetch(net.rpc(), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "sendTransaction", params: [btoa(bin), { encoding: "base64", preflightCommitment: "confirmed", maxRetries: 3 }] }),
  });
  const body = await res.json().catch(() => null);
  if (body && typeof body.result === "string") return body.result;
  throw new Error((body && body.error && body.error.message) || `Solana did not take the transaction (HTTP ${res.status})`);
}
const MAIN = Object.freeze({ name: "main", tokens: null });
const answers = new Map();   // wallet -> the server's answer for it

const getJson = (url) => fetch(url, { cache: "no-store" }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))));

export function networkOf(wallet) {
  if (!wallet) return Promise.resolve(MAIN);
  if (!answers.has(wallet)) {
    answers.set(wallet, getJson(`${API}/api/network/${encodeURIComponent(wallet)}`)
      .then((r) => (r && r.network === "devnet" && Array.isArray(r.tokens)
        ? { name: "devnet", tokens: Object.fromEntries(r.tokens.map((t) => [t.sym, { mint: t.mint, decimals: t.decimals }])) }
        : MAIN))
      .catch(() => MAIN));
  }
  return answers.get(wallet);
}

export async function loadBalances(wallet, mainUrl) {
  const network = await networkOf(wallet);
  window.LiquidityDemoTab?.set(network.name === "devnet");   // the Demo mode tab above the lower nav, on every page (liquidity/demo-tab.js)
  if (network.name !== "devnet") return { balances: await getJson(mainUrl), cadPrices: null, network, pool: null };
  const [r, p] = await Promise.all([
    getJson(`${API}/api/test-shop/balances/${encodeURIComponent(wallet)}`),
    getJson(`${API}/api/test-swap/pool`).catch(() => null),
  ]);
  const b = (r && r.balances) || {};
  const balances = Object.fromEntries(Object.keys(network.tokens).map((sym) => [sym, b[sym] || "0"]));
  return { balances, cadPrices: { GIDDY: 1 }, network, pool: (p && p.pool) || null };
}
