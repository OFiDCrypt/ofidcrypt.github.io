// assets/js/site/servers.js - the one place the site names its servers.
//
// Every page, script and Cloudflare function reads the addresses from here instead of typing a Railway address.
// Moving a server then means changing one line here (and the DNS name behind it), not hunting through the site.
//
//   swap     giddy-key-swaps, the web service: prices, balances, swaps, checkout, redeem, Ask Giddy, /api/rpc
//   points   the points engine: accounts' points, leaderboards, real cards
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
    });
})(globalThis);
