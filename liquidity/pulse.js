/* ============================================================================================================================
   Liquidity Pulse: is everything an app leans on reachable right now? The checks behind the Pulse box (Signal, Giddy HQ,
   Point Vault, Solana Link), for DOM pages such as the Giddy's Shop app's Settings (liquidity/side-panel/pulse-box.js).
   ----------------------------------------------------------------------------------------------------------------------------
   The same checks and names as Giddy's Blinko's Pulse (apps/giddys-blinko/src/core/pulse.js, Madden Dec 25: "the fun names").
   The game keeps its own copy for now because it draws in its canvas; it can load this file instead later.

     const pulse = LiquidityPulse.create({ site, points, solanaHealth, solanaRpc, timeoutMs });
     pulse.onChange = () => draw(pulse.rows());
     pulse.check();          // runs every check now (nothing is fetched while the phone is offline)

   rows(): [{ id, name, text, tone }] with tone 'ok' | 'warn' | 'idle'; down(): how many are 'warn'.
   Each service is 'ok' | 'down' | 'checking' | 'unknown'. Nothing needs it: it only reports. No libraries.
   ============================================================================================================================ */
(function (root) {
  'use strict';
  if (root.LiquidityPulse) return;

  var NAMES = { site: 'Giddy HQ', points: 'Point Vault', solana: 'Solana Link' };
  var COLORS = ['#4ade80', '#facc15', '#fb923c', '#ef4444'];   // all up, one down, two down, three or more down (Blinko's)

  function create(opts) {
    opts = opts || {};
    var timeoutMs = opts.timeoutMs || 6000;
    var state = { site: 'unknown', points: 'unknown', solana: 'unknown' };
    var run = 0;
    var pulse = { onChange: null };
    var changed = function () { if (typeof pulse.onChange === 'function') pulse.onChange(); };
    var online = function () { return !root.navigator || root.navigator.onLine !== false; };
    var ping = function (url) { return url + (url.indexOf('?') > -1 ? '&' : '?') + 'ping=' + Date.now(); };
    var limit = function (p) { return Promise.race([p, new Promise(function (_, no) { setTimeout(function () { no(new Error('timeout')); }, timeoutMs); })]); };

    // ---------- the checks ----------
    var CHECKS = {
      // The site: any answer proves it is up (no-cors, so it need not allow the app's address)
      site: function () { return limit(root.fetch(ping(opts.site), { mode: 'no-cors', cache: 'no-store' })).then(function (r) { return r ? 'ok' : 'down'; }); },
      // The points engine's own health route
      points: function () { return limit(root.fetch(ping(String(opts.points).replace(/\/+$/, '') + '/health'), { cache: 'no-store' })).then(function (r) { return r.ok ? 'ok' : 'down'; }); },
      // Solana: the shop server's answer (its private RPC), else the public RPC's getHealth
      solana: function () {
        var viaServer = opts.solanaHealth ? limit(root.fetch(ping(opts.solanaHealth), { cache: 'no-store' })).then(function (r) { return r.ok ? r.json() : null; })
          .then(function (b) { return b && (b.status === 'ok' || b.status === 'down') ? b.status : null; }).catch(function () { return null; }) : Promise.resolve(null);
        return viaServer.then(function (s) {
          if (s) return s;
          return limit(root.fetch(opts.solanaRpc || 'https://api.mainnet-beta.solana.com', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getHealth' }) }))
            .then(function (r) { return r.ok ? r.json() : null; }).then(function (b) { return b && b.result === 'ok' ? 'ok' : 'down'; });
        });
      },
    };
    var ids = Object.keys(CHECKS).filter(function (id) { return id !== 'site' || opts.site; }).filter(function (id) { return id !== 'points' || opts.points; });

    pulse.check = function () {
      var mine = ++run;
      ids.forEach(function (id) { state[id] = online() ? 'checking' : 'unknown'; });
      changed();
      if (!online() || !root.fetch) return Promise.resolve();
      return Promise.all(ids.map(function (id) {
        return CHECKS[id]().catch(function () { return 'down'; }).then(function (v) { if (mine === run) { state[id] = v; changed(); } });
      }));
    };

    // ---------- what to show ----------
    pulse.rows = function () {
      var word = function (v) {
        return v === 'ok' ? { text: 'Ready', tone: 'ok' } : v === 'down' ? { text: 'Can\u2019t reach', tone: 'warn' }
          : v === 'checking' ? { text: 'Checking\u2026', tone: 'idle' } : { text: online() ? 'Not checked yet' : 'Waiting for a connection', tone: 'idle' };
      };
      return [online() ? { id: 'signal', name: 'Signal', text: 'Online', tone: 'ok' } : { id: 'signal', name: 'Signal', text: 'Offline', tone: 'warn' }]
        .concat(ids.map(function (id) { var w = word(state[id]); return { id: id, name: NAMES[id], text: w.text, tone: w.tone }; }));
    };
    pulse.down = function () { return pulse.rows().filter(function (r) { return r.tone === 'warn'; }).length; };
    pulse.color = function () { return COLORS[Math.min(pulse.down(), COLORS.length - 1)]; };

    root.addEventListener('online', function () { pulse.check(); });
    root.addEventListener('offline', function () { pulse.check(); });
    return pulse;
  }

  root.LiquidityPulse = Object.freeze({ create: create, COLORS: COLORS });
})(window);
