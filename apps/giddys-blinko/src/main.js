/** Standalone page: mount the game full-screen with the three characters. Other apps call GiddysBlinko.mount() themselves. */
(function () {
  'use strict';

  // The store apps' build adds more mount options to the line below (an app build edits this exact spot, see mobile/build-www.js): keep `level: 'level1' }` as it is.
  const options = { themes: ['giddy', 'buster', 'rex'], theme: 'giddy', level: 'level1' };

  // The points engine (src/engineHost.js): sign-in, counted rounds, unlocks and the real leaderboard. It keeps whatever onAction an app build passed and answers first for its own actions.
  const engine = GBlinko.EngineHost ? GBlinko.EngineHost.create({ client: options.client, onAction: options.onAction }) : null;
  const game = GiddysBlinko.mount(document.getElementById('game'), engine ? Object.assign({}, options, engine.options) : options);
  if (engine) engine.attach(game);
  // The admin panel's game switches (src/gameFeatures.js) and the counted Plinko round (src/plinkoBonus.js) both ask the engine through its api.
  if (engine && GBlinko.GameFeatures) GBlinko.GameFeatures.use(engine.api);
  if (engine && GBlinko.PlinkoBonus) GBlinko.PlinkoBonus.useEngine(engine.api);
  // Crash reports and usage counts to our own points engine (src/appReports.js): the store apps only (options.client android or ios).
  if (engine && GBlinko.AppReports) GBlinko.AppReports.use(engine.api, { client: options.client, element: document.getElementById('game') });

  // Offline play: keep the game on the phone (sw.js). Only on the standalone page over http(s); a host app that embeds the game does its own thing.
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    addEventListener('load', () => {
      navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(reg => {
        // Once the game has drawn, hand the worker the list of files this page used so the next visit works with no signal.
        setTimeout(() => {
          const urls = [location.href.split('#')[0]].concat(performance.getEntriesByType('resource').map(e => e.name));
          // the other characters' heavy pictures load only when picked (GB.ThemeAssets): keep them too, so a character picked offline still loads
          if (GBlinko.ThemeAssets && GBlinko.themes) GBlinko.ThemeAssets.paths(options.themes.map(id => GBlinko.themes[id]).filter(Boolean)).forEach(p => urls.push(new URL(p, location.href).href));
          if (GBlinko.CardArt) GBlinko.CardArt.fronts().forEach(p => urls.push(new URL(p, location.href).href));   // the full-size card fronts load on demand (GB.CardArt): kept for offline too
          if (GBlinko.Splash) GBlinko.Splash.fontFiles.forEach(p => urls.push(new URL(p, location.href).href));   // the splash font, every weight, even one this visit didn't draw
          if (reg.active) reg.active.postMessage({ type: 'keep', urls: Array.from(new Set(urls)) });
        }, 8000);
      }).catch(() => {});   // no service worker (private mode, old browser): the game simply needs a connection as before
    });
  }
})();
