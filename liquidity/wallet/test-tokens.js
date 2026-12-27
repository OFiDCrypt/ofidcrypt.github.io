/* Wallet plug-in: the connected wallet's devnet test tokens (SOL, USDC and the test GIDDY), for paying in the shop's Demo
   checkout (Madden, Dec 27: "my test tokens are not shown"). Shown only while the owner has the test shop on
   (admin.giddys.ca/test-shop), as its own group after the others, apart from the total: test tokens have no money value.
   The server reads them on Solana's devnet (giddy-key-swaps testShop/, GET /api/test-shop/balances/:wallet).
   Loaded by wallet-page.js. To take it out: delete this file and its import there. */
{
  const API = (globalThis.GIDDYS_SERVERS && globalThis.GIDDYS_SERVERS.swap) || "https://api.giddys.ca";
  const LOOK = {
    SOL: { name: "Solana test network", img: "/stores/giddys/media/sol.webp" },
    USDC: { name: "Circle's devnet USDC", img: "/stores/giddys/media/usdc.webp" },
    GIDDY: { name: "GIDDY Dollar (Test)", img: "/stores/giddys/media/token-giddy.webp" },
  };
  const EVERY_MS = 30000, WATCH_MS = 2000;   // amounts every 30 s; a newly connected wallet within 2 s
  const anchor = document.getElementById("worldwide-content")?.closest(".group");
  let group = null, wallet = null;

  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const amount = (text) => { const n = Number(text); return Number.isFinite(n) ? n.toLocaleString(undefined, { maximumFractionDigits: n >= 1 ? 2 : 6 }) : "—"; };
  const getJson = (path) => fetch(API + path, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

  /** The group: its header and one row a token, drawn once; the amounts change in place. */
  function draw(tokens) {
    group = document.createElement("section");
    group.className = "group";
    group.id = "testTokens";
    group.setAttribute("aria-label", "Test tokens on devnet");
    group.innerHTML = `<div class="ghead" role="presentation"><div><h2>Test tokens (devnet)</h2><p>For the shop's Demo checkout. No money value.</p></div></div>
      <div class="list">${tokens.map((t) => `<div class="trow" id="test-card-${esc(t.sym)}"><img src="${esc(LOOK[t.sym]?.img || "")}" alt="">
        <div><h4>${esc(t.sym)}</h4><div class="sub">${esc(LOOK[t.sym]?.name || t.label)}</div></div>
        <div class="val"><b id="test-qty-${esc(t.sym)}">—</b><span>devnet</span></div></div>`).join("")}</div>`;
    anchor.insertAdjacentElement("afterend", group);
  }

  async function refresh() {
    const now = globalThis.connectedWallet || null;
    if (now !== wallet) { wallet = now; group?.querySelectorAll("[id^=test-qty-]").forEach((el) => { el.textContent = "—"; }); }
    if (!wallet || !group) return;
    const r = await getJson(`/api/test-shop/balances/${encodeURIComponent(wallet)}`);
    if (!r?.balances || wallet !== globalThis.connectedWallet) return;
    for (const [sym, text] of Object.entries(r.balances)) {
      const el = document.getElementById(`test-qty-${sym}`);
      if (el) el.textContent = amount(text);
    }
  }

  async function start() {
    if (!anchor) return;
    const shop = await getJson("/api/test-shop");
    if (!shop?.on || !shop.tokens?.length) return;   // the test shop is off: no group at all
    draw(shop.tokens);
    refresh();
    setInterval(refresh, EVERY_MS);
    setInterval(() => { if ((globalThis.connectedWallet || null) !== wallet) refresh(); }, WATCH_MS);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
  }

  start();
}
