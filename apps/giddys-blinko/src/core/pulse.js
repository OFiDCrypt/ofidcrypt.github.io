/**
 * PULSE: is everything the game leans on reachable right now? Shown as the Pulse box at the bottom of the Account drawer.
 *   connection  the phone's own online / offline state (bridge.online)
 *   github      the site the game is served from (GitHub Pages): a small file of the game is fetched fresh, skipping the saved copy
 *   server      the host's own server (the points engine): only the host knows, so it reports it (bridge.setServerStatus); until then 'unknown'
 *   solana      the Solana network: the RPC's getHealth call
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
      this.rpc = opts.solanaRpc || cfg.solanaRpc || 'https://api.mainnet-beta.solana.com';
      this.timeoutMs = opts.timeoutMs || cfg.timeoutMs || 6000;
      this.state = { github: 'unknown', solana: 'unknown' };
      this.override = {};
      this.onChange = null;
      this.run = 0;
    }

    /** The status to show for 'github', 'server' or 'solana'. The server line is only what a host reports. */
    get(name) { return this.override[name] || (name === 'server' ? 'unknown' : this.state[name]); }

    /** A host reports a line itself (normally 'server'): 'ok' | 'down', or null to clear it. */
    set(name, value) { this.override[name] = value === 'ok' || value === 'down' ? value : null; this.changed(); }

    changed() { if (typeof this.onChange === 'function') this.onChange(); }

    withTimeout(promise) {
      return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), this.timeoutMs))]);
    }

    async checkGithub() {
      const res = await this.withTimeout(this.fetch(`${this.base}${this.file}?ping=${Date.now()}`, { cache: 'no-store' }));
      return res && res.ok ? 'ok' : 'down';
    }

    async checkSolana() {
      const res = await this.withTimeout(this.fetch(this.rpc, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getHealth' }) }));
      if (!res || !res.ok) return 'down';
      const body = await res.json();
      return body && body.result === 'ok' ? 'ok' : 'down';
    }

    /** Check both now. With no signal nothing is fetched (both 'unknown'). Draws again as each answer arrives. */
    async refresh(online) {
      const run = ++this.run;
      if (!online || !this.fetch) { this.state = { github: 'unknown', solana: 'unknown' }; this.changed(); return; }
      this.state = { github: 'checking', solana: 'checking' }; this.changed();
      const one = (name, fn) => fn.call(this).catch(() => 'down').then(v => { if (run === this.run) { this.state[name] = v; this.changed(); } });
      await Promise.all([one('github', this.checkGithub), one('solana', this.checkSolana)]);
    }
  }

  GB.Pulse = Pulse;
})(globalThis.GBlinko = globalThis.GBlinko || {});
