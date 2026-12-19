/**
 * OFFLINE: keeps the game on the phone after the first visit so it opens with no signal.
 * Online it always asks the network first (so a new build arrives at once); if the network is slow or gone it uses the saved copy.
 * Only this game's own files are kept (nothing from other sites, no failed replies). The saved copy is replaced on every build:
 * CACHE below must carry the build number (tests/offline.test.js checks it matches GB.BUILD).
 * The page (src/main.js) tells this worker which files the game used, once it has loaded, so the first visit is saved too.
 */
'use strict';

const CACHE = 'giddys-blinko-build-49';
const NETWORK_WAIT_MS = 4000;   // on a weak signal give the network this long, then show the saved copy if there is one

self.addEventListener('install', () => { self.skipWaiting(); });

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('giddys-blinko-') && n !== CACHE).map(n => caches.delete(n)));   // old builds' copies
    await self.clients.claim();
  })());
});

const ours = url => { try { const u = new URL(url); return u.origin === self.location.origin && u.pathname.startsWith(new URL('./', self.location).pathname); } catch (e) { return false; } };

self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type !== 'keep' || !Array.isArray(data.urls)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(data.urls.filter(ours).slice(0, 400).map(async url => {
      try { if (!(await cache.match(url))) { const res = await fetch(url); if (res && res.ok) await cache.put(url, res); } } catch (e) { /* offline or missing: skip */ }
    }));
  })());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !ours(req.url)) return;
  if (new URL(req.url).searchParams.has('ping')) return;   // the Pulse box's "is the site up" check: straight to the network, never the saved copy
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const network = fetch(req).then(res => { if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {}); return res; });
    const saved = await cache.match(req, { ignoreSearch: req.mode === 'navigate' });
    if (!saved) return network;   // nothing saved: the network is the only way (errors reach the game's own load error screen)
    const wait = new Promise(resolve => setTimeout(() => resolve(null), NETWORK_WAIT_MS));
    try { return (await Promise.race([network, wait])) || saved; } catch (e) { return saved; }
  })());
});
