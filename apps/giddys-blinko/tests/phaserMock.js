'use strict';

/**
 * A tiny stand-in for Phaser, just enough to run the scene and view code in Node.
 * It checks our code calls things correctly; it does not draw anything.
 */
function makeObject(extra) {
  const state = { x: 0, y: 0, scaleX: 1, scaleY: 1, scale: 1, alpha: 1, rotation: 0, visible: true, destroyed: false, handlers: {}, ...extra };
  const proxy = new Proxy(state, {
    get(t, key) {
      if (key in t) return t[key];
      if (typeof key === 'symbol') return undefined;
      switch (key) {
        case 'setPosition': return (x, y) => { t.x = x; t.y = y; return proxy; };
        case 'setRotation': return r => { t.rotation = r; return proxy; };
        case 'setScale': return (sx, sy = sx) => { t.scale = t.scaleX = sx; t.scaleY = sy; return proxy; };
        case 'setVisible': return v => { t.visible = v; return proxy; };
        case 'setAlpha': return a => { t.alpha = a === undefined ? 1 : a; return proxy; };
        case 'setColor': return c => { t.color = c; return proxy; };
        case 'setX': return x => { t.x = x; return proxy; };
        case 'setY': return y => { t.y = y; return proxy; };
        case 'setText': return s => { t.text = s; return proxy; };
        case 'on': return (e, cb) => { t.handlers[e] = cb; return proxy; };
        case 'destroy': return () => { t.destroyed = true; };
        default: return () => proxy;
      }
    },
    set(t, key, value) { t[key] = value; return true; },
  });
  return proxy;
}

function install() {
  const created = [];
  const track = obj => { created.push(obj); return obj; };

  globalThis.Phaser = {
    AUTO: 0,
    Scale: { FIT: 1, CENTER_BOTH: 1 },
    Scene: class { constructor(config) { this.config = config; } },
    Game: class { constructor(config) { this.config = config; } destroy() {} },
  };

  const textures = new Set();
  const attach = (scene, loaded) => {
    scene.add = {
      image: (x, y, key) => track(makeObject({ x, y, key })),
      sprite: (x, y, key) => track(makeObject({ x, y, key, played: null, flipX: false, play(k) { this.played = k; return this; }, setFlipX(v) { this.flipX = v; return this; } })),
      rectangle: (x, y, w, h, color, alpha) => track(makeObject({ x, y, fillAlpha: alpha === undefined ? 1 : alpha })),
      circle: (x, y) => track(makeObject({ x, y })),
      text: (x, y, message) => track(makeObject({ x, y, text: message })),   // keeps its words, so a test can read them
      graphics: () => track(makeObject()),
      container: () => track(makeObject()),
    };
    scene.make = { graphics: () => makeObject({ generateTexture: (key) => textures.add(key) }) };
    scene.cameras = { main: makeObject() };
    scene.removedTextures = [];
    scene.textures = { exists: key => textures.has(key) || loaded.includes(key), remove: key => { textures.delete(key); for (let i = loaded.indexOf(key); i >= 0; i = loaded.indexOf(key)) loaded.splice(i, 1); scene.removedTextures.push(key); } };
    scene.anims = { made: [], exists(k) { return this.made.includes(k); }, create(c) { this.made.push(c.key); }, remove(k) { this.made = this.made.filter(m => m !== k); }, generateFrameNumbers: (k, r) => ({ key: k, ...r }) };
    // a load after preload (load.start) arrives at once: its 'complete' handlers run straight away
    const once = [];
    scene.load = { on: (name, fn) => { scene.loadHandlers = Object.assign(scene.loadHandlers || {}, { [name]: fn }); }, off() {}, once: (name, fn) => { if (name === 'complete') once.push(fn); }, start: () => { scene.loadStarts = (scene.loadStarts || 0) + 1; once.splice(0).forEach(f => f()); }, spritesheet: (key, path, cfg) => { loaded.push(key); scene.sheets = (scene.sheets || []).concat({ key, path, cfg }); }, setBaseURL: base => { scene.baseUrl = base; }, image: (key, path) => { loaded.push(key); scene.loadedPaths = (scene.loadedPaths || []).concat(path); } };
    scene.inputHandlers = {};
    // several listeners per event, as in Phaser: inputHandlers[event] calls them all
    const lists = {};
    const all = event => (...args) => (lists[event] || []).slice().forEach(f => f(...args));
    scene.input = {
      on: (event, cb) => { (lists[event] = lists[event] || []).push(cb); scene.inputHandlers[event] = all(event); if (event === 'pointerdown') scene.pointerHandler = scene.inputHandlers[event]; },
      off: (event, cb) => { lists[event] = (lists[event] || []).filter(f => f !== cb); },
    };
    scene.clock = 0;
    scene.time = { get now() { return scene.clock; } };
    scene.tweenLog = [];
    scene.tweens = { add: config => { scene.tweenLog.push(config); if (config.onComplete) config.onComplete(); }, killTweensOf: () => {} };
  };

  return { attach, created };
}

module.exports = { install, makeObject };
