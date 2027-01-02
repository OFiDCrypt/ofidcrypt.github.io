// assets/js/site/servers.js - the one place the site names its servers.
//
// Every page, script and Cloudflare function reads the addresses from here instead of typing a Railway address.
// Moving a server then means changing one line here (and the DNS name behind it), not hunting through the site.
//
//   swap     giddy-key-swaps, the web service: prices, balances, swaps, checkout, redeem, Ask Giddy, /api/rpc
//   points   the points engine: accounts' points, leaderboards, real cards
//   accounts the account service (team 2's main sign-in: email codes, sessions), read by liquidity/account/sign-in.js
//   commerce OFiDCrypt Commerce (stores, products, Concierge requests), read by liquidity/concierge/request.js. Its Railway
//            address until commerce.ofidcrypt.com is set up; changing that is this one line.
//   solanaSocket   the Solana websocket the sign-in wallet (Privy) uses for live updates. Every other Solana call from the
//            site goes through swap's /api/rpc (Helius first, backups after). A websocket can't go through that gateway,
//            so this is Solana's public node until a second provider's browser key is set here: one limited to this
//            site's addresses in that provider's dashboard, because a browser can read it.
//
// Works three ways, with no build step:
//   <script src="/assets/js/site/servers.js"></script>        then  window.GIDDYS_SERVERS.swap
//   import '/assets/js/site/servers.js';  (in a module)          then  globalThis.GIDDYS_SERVERS.swap
//   import '../../assets/js/site/servers.js';  (Cloudflare function, same)
(function (root) {
    if (root.GIDDYS_SERVERS) return;   // loaded twice on one page: keep the first
    root.GIDDYS_SERVERS = Object.freeze({
        swap: 'https://api.giddys.ca',
        points: 'https://points.giddys.ca',
        accounts: 'https://accounts.ofidcrypt.com',
        commerce: 'https://commerce-production-94700dea.up.railway.app',
        solanaSocket: 'wss://api.mainnet-beta.solana.com',
    });
})(globalThis);
