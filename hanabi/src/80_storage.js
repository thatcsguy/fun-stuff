// ---------------------------------------------------------------------------
// 80_storage.js: settings, the game in progress, and history (localStorage hanabi_v1).
// ---------------------------------------------------------------------------
(function (H) {
  'use strict';
  var KEY = 'hanabi_v1';
  var mem = null;
  function load() {
    if (mem) return mem;
    try { mem = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { mem = null; }
    if (!mem || typeof mem !== 'object') mem = {};
    mem.settings = Object.assign({ coach: 1, speed: 1, level: 1, vol: 100, mute: false }, mem.settings || {});
    mem.history = mem.history || [];
    return mem;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* private mode */ } }
  H.Store = {
    settings: function () { return load().settings; },
    setSetting: function (k, v) { load().settings[k] = v; save(); },
    current: function () { return load().current || null; },
    setCurrent: function (c) { load().current = c; save(); },
    history: function () { return load().history; },
    addHistory: function (h) {
      var list = load().history;
      list.unshift(h);
      if (list.length > 40) list.length = 40;
      save();
    }
  };
})(globalThis.H);
