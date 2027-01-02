/**
 * Giddy's Blinko inside the iOS and Android apps only (never the website): the account's secrets in the phone's secure storage.
 *
 * The points engine host (src/engineHost.js) keeps one storage entry, `giddys-blinko.engine.v1`. Two fields in it are the account itself:
 *   playerKey     the long secret that IS the account (anyone with it is that player)
 *   refreshToken  the engine's 30-day rotating refresh token
 * In the app those two live only in the iPhone Keychain or the Android Keystore, through capacitor-secure-storage-plugin
 * (MIT, by martinkasa). The rest of the entry (round tickets, the outbox of finished rounds, the last synced profile) is not secret
 * and stays in the web storage, as on the website. The 15-minute access token never leaves memory (engineHost.js).
 *
 * How it fits in:
 *   - mobile/build-www.js loads this file after Capacitor's runtime and before native/blinko-native.js, and starts src/main.js only once
 *     BlinkoSecure.ready has settled (native/start-game.js), so the engine host reads the account at its first look.
 *   - It passes BlinkoSecure.engineStorage to GBlinko.EngineHost.create as `storage`: a getItem / setItem / removeItem object that
 *     joins the two halves when read and splits them when written. Writes to the secure store run in order, in the background.
 *   - Opened in a plain browser (no Capacitor), it does nothing: engineStorage is null and the engine host keeps using localStorage.
 *
 * Moving from older app builds: if the web storage still holds a player key or refresh token, they are copied into the secure store,
 * and only after that write succeeds are they taken out of the web storage. If the secure store fails, nothing is deleted, so the
 * account is never lost; the move is tried again at the next start.
 *
 * If the secure store cannot be read at start (it errors or does not answer in time), this visit keeps any new secret in memory only
 * and never writes or deletes anything in the secure store, so a slow start can't overwrite or erase a saved account. A secret an
 * older build left in web storage is then left where it is (never erased, never added to) until a later start can move it.
 *
 * Reinstalling and new phones (see mobile/README.md, "Keeping a guest's account"):
 *   - iPhone: Keychain items usually survive deleting the app, so a reinstall picks the account back up. Apple doesn't promise this.
 *     This plugin's items are not "this device only", so they also move to a new iPhone set up from an encrypted backup.
 *   - Android: the Keystore key is deleted with the app, and the backup rules (android/app/src/main/res/xml/) leave the plugin's file
 *     out of every backup, so the secrets never travel. A reinstall or new phone needs the recovery code (native/blinko-native.js).
 */
(function (root) {
  'use strict';

  const ENGINE_KEY = 'giddys-blinko.engine.v1';   // must match KEY in src/engineHost.js
  const SECRETS = ['playerKey', 'refreshToken'];
  const SECURE_NAME = { playerKey: 'giddys-blinko.playerKey', refreshToken: 'giddys-blinko.refreshToken' };
  const LOAD_TIMEOUT_MS = Number(root.__blinkoSecureTimeoutMs) || 8000;   // the override is for mobile/tests only

  const cap = root.Capacitor;
  const isNative = !!(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  const register = root.capacitorExports && root.capacitorExports.registerPlugin;
  const Secure = root.__blinkoSecurePlugin /* mobile/tests only */ || (isNative && typeof register === 'function' ? register('SecureStoragePlugin') : null);

  const web = () => { try { return root.localStorage || null; } catch (e) { return null; } };
  const parse = raw => {
    try {
      const v = raw ? JSON.parse(raw) : null;
      return v && typeof v === 'object' && !Array.isArray(v) ? v : null;
    } catch (e) { return null; }
  };
  const clean = v => (typeof v === 'string' && v.length > 0 ? v : null);

  if (!Secure) {
    root.BlinkoSecure = {
      isNative: false,
      available: false,
      ready: Promise.resolve(false),
      engineStorage: null,
      secrets: () => ({ playerKey: null, refreshToken: null }),
      saveSecrets: () => Promise.resolve(false),
      whenWritten: () => Promise.resolve(),
    };
    return;
  }

  const secrets = { playerKey: null, refreshToken: null };   // what the secure store holds (or will once queued writes finish)
  const touched = { playerKey: false, refreshToken: false };  // set this visit by the engine (only matters if the store failed)
  let available = false;                                       // true once the secure store answered at start
  let gaveUp = false;                                          // true if the store did not answer in time: memory only this visit
  let queue = Promise.resolve();                               // secure writes, one after another

  // The plugin answers get() with an error when nothing is saved under the name; any error counts as "nothing there".
  const readSecure = name => Secure.get({ key: SECURE_NAME[name] }).then(r => clean(r && r.value), () => null);

  function writeSecure(name, value) {
    queue = queue.then(() => (value
      ? Secure.set({ key: SECURE_NAME[name], value })
      : Secure.remove({ key: SECURE_NAME[name] }).catch(() => null)   // removing what isn't there is fine
    )).then(() => true, () => false);
    return queue;
  }

  function setSecret(name, value) {
    value = clean(value);
    touched[name] = true;
    if (secrets[name] === value) return Promise.resolve(true);
    secrets[name] = value;
    if (!available) return Promise.resolve(false);   // the store didn't answer at start: memory only this visit
    return writeSecure(name, value);
  }

  /** The engine entry without its secrets, as kept in web storage. */
  function webPart() {
    const store = web();
    const v = parse(store && store.getItem(ENGINE_KEY)) || {};
    SECRETS.forEach(k => { delete v[k]; });
    return v;
  }

  /** What the engine should see for one secret. If the store failed, a secret still in web storage from an older build is shown
   *  (and kept there untouched) unless the engine changed it this visit. */
  function shownSecret(name, webValue) {
    if (available || touched[name]) return secrets[name];
    return clean(webValue);
  }

  const engineStorage = {
    getItem(key) {
      const store = web();
      if (key !== ENGINE_KEY) return store ? store.getItem(key) : null;
      const raw = store && store.getItem(ENGINE_KEY);
      const v = parse(raw);
      const key1 = shownSecret('playerKey', v && v.playerKey), key2 = shownSecret('refreshToken', v && v.refreshToken);
      if (!v && !key1 && !key2) return raw || null;
      return JSON.stringify(Object.assign({}, v || {}, { playerKey: key1, refreshToken: key2 }));
    },
    setItem(key, value) {
      const store = web();
      if (key !== ENGINE_KEY) { if (store) store.setItem(key, value); return; }
      const v = parse(value);
      if (!v) { if (store) store.setItem(key, value); return; }
      const before = available ? null : parse(store && store.getItem(ENGINE_KEY));
      SECRETS.forEach(k => {
        setSecret(k, v[k]);
        delete v[k];
        // The store failed this visit: never add a secret to web storage, and never erase one an older build left there.
        if (before && clean(before[k])) v[k] = before[k];
      });
      if (store) store.setItem(ENGINE_KEY, JSON.stringify(v));
    },
    removeItem(key) {
      const store = web();
      if (key === ENGINE_KEY) SECRETS.forEach(k => setSecret(k, null));
      if (store && (key !== ENGINE_KEY || available)) store.removeItem(key);
    },
  };

  async function load() {
    const [key, refresh] = await Promise.all([readSecure('playerKey'), readSecure('refreshToken')]);
    if (gaveUp) return false;   // too late: this visit already runs on memory only
    available = true;
    secrets.playerKey = key;
    secrets.refreshToken = refresh;
    // An older app build (or an Android backup made by one) may still hold the secrets in web storage: move them.
    const store = web();
    const old = parse(store && store.getItem(ENGINE_KEY));
    if (old && SECRETS.some(k => clean(old[k]))) {
      let ok = true;
      for (const k of SECRETS) {
        if (!secrets[k] && clean(old[k])) { secrets[k] = clean(old[k]); ok = (await writeSecure(k, secrets[k])) && ok; }
      }
      if (!ok) { available = false; return false; }   // the copy failed: leave web storage as it is and try again next start
      store.setItem(ENGINE_KEY, JSON.stringify(webPart()));   // only once the secure copy is safe
    }
    return true;
  }

  let timer = null;
  const timeout = new Promise(resolve => { timer = setTimeout(() => resolve('timeout'), LOAD_TIMEOUT_MS); });
  const ready = Promise.race([load().catch(() => false), timeout]).then(r => {
    if (timer) clearTimeout(timer);
    if (r !== true) { gaveUp = true; available = false; return false; }
    return true;
  });

  root.BlinkoSecure = {
    isNative: true,
    get available() { return available; },
    ready,
    engineStorage,
    /** A copy of the two secrets, for the recovery code screen only. Never logged, never put in an address. */
    secrets: () => ({ playerKey: secrets.playerKey, refreshToken: secrets.refreshToken }),
    /** Save a player key typed from a recovery code (and the refresh token the engine gave for it). Resolves true once written. */
    saveSecrets(next) {
      const a = setSecret('playerKey', next && next.playerKey);
      const b = setSecret('refreshToken', next && next.refreshToken);
      return Promise.all([a, b]).then(([x, y]) => x && y);
    },
    /** Resolves when every secure write asked for so far has finished. */
    whenWritten: () => queue.then(() => undefined),
  };
})(window);
