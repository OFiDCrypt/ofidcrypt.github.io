/**
 * PULSE: is everything the game leans on reachable right now? Shown as the Pulse box at the bottom of the Account drawer.
 *   connection  the phone's own online / offline state (bridge.online)
 *   github      the site the game is served from (GitHub Pages): a small file of the game is fetched fresh, skipping the saved copy
 *   server      the points/redeem server on Railway (CONFIG.pulse.serverUrl; its "/" answers with a health message): is it reachable at all. A host can overrule it with bridge.setServerStatus
 *   solana      the Solana network: first the Railway server's /api/solana-health (it asks the private Helius RPC, the key never reaches the browser);
 *               if that cannot be reached, the public RPC's getHealth call
 * Each is 'ok' | 'down' | 'checking' | 'unknown'. Nothing here is needed to play; it only reports.
 * Checks run when the Account drawer opens, every PULSE_EVERY_MS while it stays open, and when the phone goes online.
 */
(function (GB) {
  'use strict';

  class Pulse {
    /** opts: { fetch, assetBase, solanaRpc, timeoutMs } (all optional; tests pass a fake fetch). */
    constructor(opts) {
      opts = opts || {};
      const cfg = GB.CONFIG.pulse || {};
      this.fetch = opts.fetch || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);
      this.base = opts.assetBase || '';
      this.file = cfg.serverFile || 'manifest.webmanifest';
      this.rpcOverride = !!opts.solanaRpc;
      this.skipSolana = !!opts.skipSolana;   // the points-only store apps: no Solana row, and no request to any Solana address
      this.healthUrl = opts.solanaHealthUrl || cfg.solanaHealthUrl || '';
      this.rpc = opts.solanaRpc || cfg.solanaRpc || 'https://api.mainnet-beta.solana.com';
      this.timeoutMs = opts.timeoutMs || cfg.timeoutMs || 6000;
      this.serverUrl = opts.serverUrl || cfg.serverUrl || '';
      this.state = { github: 'unknown', server: 'unknown', solana: 'unknown' };
      this.override = {};
      this.onChange = null;
      this.run = 0;
    }

    /** The status to show for 'github', 'server' or 'solana' (a host's own report wins). */
    get(name) { return this.override[name] || this.state[name]; }

    /** A host reports a line itself (normally 'server'): 'ok' | 'down', or null to go back to the game's own check. */
    set(name, value) { this.override[name] = value === 'ok' || value === 'down' ? value : null; this.changed(); }

    changed() { if (typeof this.onChange === 'function') this.onChange(); }

    withTimeout(promise) {
      return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), this.timeoutMs))]);
    }

    async checkGithub() {
      const res = await this.withTimeout(this.fetch(`${this.base}${this.file}?ping=${Date.now()}`, { cache: 'no-store' }));
      return res && res.ok ? 'ok' : 'down';
    }

    /** Reachable at all? no-cors: the server need not allow this site's address; any answer (even one the page may not read) proves it is up, a network failure rejects. */
    async checkServer() {
      if (!this.serverUrl) return 'unknown';
      const res = await this.withTimeout(this.fetch(`${this.serverUrl}${this.serverUrl.includes('?') ? '&' : '?'}ping=${Date.now()}`, { mode: 'no-cors', cache: 'no-store' }));
      return res ? 'ok' : 'down';
    }

    async checkSolana() {
      if (this.healthUrl && !this.rpcOverride) {   // the server's own answer, from its private RPC; a host's own solanaRpc skips this
        try {
          const res = await this.withTimeout(this.fetch(`${this.healthUrl}${this.healthUrl.includes('?') ? '&' : '?'}ping=${Date.now()}`, { cache: 'no-store' }));
          if (res && res.ok) { const body = await res.json(); if (body && (body.status === 'ok' || body.status === 'down')) return body.status; }
        } catch (e) { /* the server or its permission list is not ready: fall back to the public RPC below */ }
      }
      const res = await this.withTimeout(
        this.fetch(this.rpc, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getHealth' }),
        })
      );
      if (!res || !res.ok) return 'down';
      const body = await res.json();
      return body && body.result === 'ok' ? 'ok' : 'down';
    }

    /** Check both now. With no signal nothing is fetched (both 'unknown'). Draws again as each answer arrives. */
    async refresh(online) {
      const run = ++this.run;
      if (!online || !this.fetch) { this.state = { github: 'unknown', server: 'unknown', solana: 'unknown' }; this.changed(); return; }
      this.state = { github: 'checking', server: this.serverUrl ? 'checking' : 'unknown', solana: this.skipSolana ? 'unknown' : 'checking' }; this.changed();
      const one = (name, fn) => fn.call(this).catch(() => 'down').then(v => { if (run === this.run) { this.state[name] = v; this.changed(); } });
      await Promise.all([one('github', this.checkGithub), one('server', this.checkServer), ...(this.skipSolana ? [] : [one('solana', this.checkSolana)])]);
    }
  }

  GB.Pulse = Pulse;
})(globalThis.GBlinko = globalThis.GBlinko || {});
