/**
 * OFFLINE: keeps the game on the phone after the first visit so it opens with no signal.
 * Online it always asks the network first (so a new build arrives at once); if the network is gone it uses the saved copy.
 * One page never mixes builds: a page whose first file came from the network gets all its files from the network (waiting longer if the
 * signal is weak), and a page that opened from the saved copy gets the rest from the saved copy. Every network read revalidates with the
 * server (cache: 'no-cache'), because the host's own 10-minute browser cache used to hand an old file to a new page after an update, which
 * left the game stuck on the loading screen with TRY AGAIN (the page needs old and new files to agree).
 * Only this game's own files are kept (nothing from other sites, no failed replies). The saved copy is replaced on every build:
 * CACHE below must carry the build number (tests/offline.test.js checks it matches GB.BUILD).
 * The page (src/main.js) tells this worker which files the game used, once it has loaded, so the first visit is saved too.
 */
'use strict';

const CACHE = 'giddys-blinko-build-106';
const PAGE_WAIT_MS = 4000;     // the page itself: on a weak signal give the network this long, then open the saved copy if there is one
const FILE_WAIT_MS = 12000;    // a file of a page that came from the network: wait this long for the network (an old file next to new ones breaks the game)

// Which kind of page each open tab got: 'saved' or 'network'. Kept in memory; after the worker restarts the tab is treated as 'network'.
const origin = new Map();

self.addEventListener('install', () => { self.skipWaiting(); });

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(n => n.startsWith('giddys-blinko-') && n !== CACHE).map(n => caches.delete(n)));   // old builds' copies
    await self.clients.claim();
  })());
});

const ours = url => { try { const u = new URL(url); return u.origin === self.location.origin && u.pathname.startsWith(new URL('./', self.location).pathname); } catch (e) { return false; } };
const fresh = (req, extra) => fetch(req, Object.assign({ cache: 'no-cache' }, extra));   // always asks the server whether the file changed (a 304 is cheap)

self.addEventListener('message', event => {
  const data = event.data || {};
  if (data.type !== 'keep' || !Array.isArray(data.urls)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(data.urls.filter(ours).slice(0, 400).map(async url => {
      try { if (!(await cache.match(url))) { const res = await fresh(url, { cache: 'reload' }); if (res && res.ok && res.type === 'basic') await cache.put(url, res); } } catch (e) { /* offline or missing: skip */ }
    }));
  })());
});

const withTimeout = (promise, ms) => Promise.race([promise, new Promise(resolve => setTimeout(() => resolve(null), ms))]);

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || !ours(req.url)) return;
  if (new URL(req.url).searchParams.has('ping')) return;   // the Pulse box's "is the site up" check: straight to the network, never the saved copy
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const isPage = req.mode === 'navigate';
    const saved = await cache.match(req, { ignoreSearch: isPage });
    const tab = isPage ? event.resultingClientId : event.clientId;
    const kind = isPage ? null : origin.get(tab);
    if (kind === 'saved' && saved) return saved;   // this page opened from the saved copy: the rest of it comes from the same copy
    const network = fresh(req).then(res => { if (res && res.ok && res.type === 'basic') cache.put(req, res.clone()).catch(() => {}); return res; });
    if (!saved) { if (isPage && tab) origin.set(tab, 'network'); return network; }   // nothing saved: the network is the only way (errors reach the game's own load error screen)
    try {
      const res = await withTimeout(network, isPage ? PAGE_WAIT_MS : FILE_WAIT_MS);
      if (isPage && tab) origin.set(tab, res ? 'network' : 'saved');
      if (res) return res;
      network.catch(() => {});   // a late answer is still stored for next time
      return saved;
    } catch (e) { if (isPage && tab) origin.set(tab, 'saved'); return saved; }
  })());
});
