/**
 * PLATFORM ADAPTER: the ONLY place the game touches the app that hosts it (same idea as Trip Sheet's kcPlat).
 * The game never calls the host's own API directly. It asks platform.use(name) for one of three capabilities:
 *   'user'       -> { id() }                                        who is signed in (async; null = guest)
 *   'db'         -> { doc(path) -> {get,set,delete},                saved progress, cards, settings, points
 *                     collection(path) -> {doc(id)} }
 *   'downloads'  -> { save({filename, data}) }                      exports
 * A host (Trip Sheet, Kinnected, the OFiDCrypt site) can pass its own adapter as mount(el, { platform }), with the
 * same shape, so the game runs on that app's accounts and database with no change to the game. Without one the game
 * uses local(): this browser's localStorage, one guest. Every capability returns a Promise, or null if unavailable.
 */
(function (GB) {
  'use strict';

  const DB_PREFIX = 'gb-db:';
  const memory = {};   // used when localStorage is blocked, so the adapter still works for the session

  const read = k => { try { const v = localStorage.getItem(DB_PREFIX + k); return v === null ? (k in memory ? memory[k] : null) : v; } catch (e) { return k in memory ? memory[k] : null; } };
  const write = (k, v) => { memory[k] = v; try { localStorage.setItem(DB_PREFIX + k, v); } catch (e) { /* kept in memory */ } };
  const erase = k => { delete memory[k]; try { localStorage.removeItem(DB_PREFIX + k); } catch (e) { /* ignore */ } };

  GB.HostPlatform = {
    /** The default adapter: this browser only. */
    local({ userId = null } = {}) {
      const doc = path => ({
        get: () => Promise.resolve(read(path) === null ? null : JSON.parse(read(path))),
        set: value => { write(path, JSON.stringify(value)); return Promise.resolve(); },
        delete: () => { erase(path); return Promise.resolve(); },
      });
      const capabilities = {
        user: { id: () => Promise.resolve(userId) },
        db: { doc, collection: path => ({ doc: id => doc(`${path}/${id}`) }) },
        downloads: {
          save: ({ filename, data }) => {
            if (typeof document === 'undefined') return Promise.resolve();
            const a = document.createElement('a');
            a.href = URL.createObjectURL(new Blob([data]));
            a.download = filename;
            a.click();
            return Promise.resolve();
          },
        },
      };
      return {
        name: 'local',
        available: () => true,
        use: name => Promise.resolve(capabilities[name] || null),
        /** True when a failed call means "this person may not save" (view-only), not "try again later". */
        refused: e => /not.?found|permission|denied|not_granted|not_writer|forbidden|unauthori[sz]ed/i.test(String((e && (e.code || '')) + ' ' + ((e && e.message) || e || ''))),
      };
    },
  };
})(globalThis.GBlinko = globalThis.GBlinko || {});
