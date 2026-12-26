/**
 * Giddy's Shop inside the iOS and Android apps only: a get / set / remove store whose chosen keys live in the phone's secure storage
 * (iPhone Keychain, Android Keystore) through capacitor-secure-storage-plugin 0.15.0. Every other key stays in web storage.
 *
 * The points panel (liquidity/points/liquidity-panel.js) keeps this app's points account under one key, lq:giddys-shop:account,
 * which holds the player key (the account itself) and the refresh token. That key is the secure one here.
 *
 *   const store = await GiddysShopSecure.open(['lq:giddys-shop:account']);
 *   store.get(k)  store.set(k, v)  store.remove(k)      (same shape the panel takes as `storage`)
 *
 * open() reads the secure keys once, so get() can answer at once afterwards. Writes go to the secure store in order, in the background.
 * If the secure store can't be read at start (an error, or no answer in 8 seconds), this visit keeps new values in memory only and
 * writes nothing, so a slow start can't erase a saved account. In a plain browser it falls back to web storage for everything.
 * Android backups leave the plugin's file (cap_sec.xml) out: android/app/src/main/res/xml/.
 */
(function (root) {
  'use strict';

  const TIMEOUT_MS = Number(root.__shopSecureTimeoutMs) || 8000;   // the override is for tests only
  const cap = root.Capacitor;
  const plugin = cap && cap.isNativePlatform && cap.isNativePlatform() && cap.Plugins && cap.Plugins.SecureStoragePlugin;

  function webStore() {
    return {
      get: (k) => { try { return root.localStorage.getItem(k); } catch (e) { return null; } },
      set: (k, v) => { try { root.localStorage.setItem(k, v); } catch (e) { /* storage full or private mode */ } },
      remove: (k) => { try { root.localStorage.removeItem(k); } catch (e) { /* nothing saved */ } },
    };
  }

  const withTimeout = (p) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('timeout')), TIMEOUT_MS))]);

  async function open(secureKeys) {
    const web = webStore();
    if (!plugin) return web;
    const secure = new Set(secureKeys);
    const memory = new Map();
    let writable = true;
    for (const k of secure) {
      try {
        const out = await withTimeout(plugin.get({ key: k }));
        memory.set(k, out && out.value != null ? out.value : null);
      } catch (e) {
        if (!/not.*found|does not exist|item with given key/i.test(String(e && e.message))) writable = false;   // missing key is fine
        memory.set(k, null);
      }
    }
    // An account saved by an earlier build in web storage moves into the secure store; it leaves web storage only once that worked.
    for (const k of secure) {
      const old = web.get(k);
      if (old == null || memory.get(k) != null) continue;
      memory.set(k, old);   // used this visit either way; never erased while the secure store can't take it
      if (writable) {
        try { await withTimeout(plugin.set({ key: k, value: old })); web.remove(k); } catch (e) { writable = false; }
      }
    }
    let queue = Promise.resolve();
    const write = (fn) => { if (writable) queue = queue.then(fn).catch(() => {}); };
    return {
      get: (k) => (secure.has(k) ? memory.get(k) : web.get(k)),
      set: (k, v) => {
        if (!secure.has(k)) return web.set(k, v);
        memory.set(k, v);
        write(() => plugin.set({ key: k, value: String(v) }));
      },
      remove: (k) => {
        if (!secure.has(k)) return web.remove(k);
        memory.set(k, null);
        write(() => plugin.remove({ key: k }));
      },
      whenWritten: () => queue,
    };
  }

  root.GiddysShopSecure = Object.freeze({ open, available: !!plugin });
})(window);
