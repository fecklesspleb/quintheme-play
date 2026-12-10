/* Quintheme: web platform layer (GitHub Pages build). Same interface as the Playgama layer (js/platform.js = pg.js),
   but there is no SDK and no ads. Progress is saved in the browser's localStorage under the same keys the Pages
   version always used (quintheme.v1.*), one key per item, so existing players keep their stats and settings. */
(function () {
  'use strict';
  var KEYS = ['quintheme.v1.state', 'quintheme.v1.stats', 'quintheme.v1.settings', 'quintheme.v1.helpSeen'];
  var s = { log: { messages: [], ads: [] } };
  function lsGet(k) { try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode: play on without saving */ } }

  var PG = {
    get ready() { return false; },
    get language() { return 'en'; },
    get platformId() { return 'web'; },
    get deviceType() { return null; },
    get storageKind() { return 'localStorage'; },
    get platformMuted() { return false; },
    get info() { return s; },
    onPause: function () { /* no platform pause events on the web */ },
    onAudio: function () { /* no platform audio events on the web */ },
    debugDateAllowed: function () { return true; },  // same tester override as the Pages version

    boot: function () {
      var blob = {};
      KEYS.forEach(function (k) { var v = lsGet(k); if (v !== null && v !== undefined) blob[k] = v; });
      return Promise.resolve(blob);
    },
    save: function (blob) {
      KEYS.forEach(function (k) { if (k in blob) lsSet(k, blob[k]); });
    },

    setProgress: function () { },
    send: function (msg) { s.log.messages.push(msg); },
    gameReady: function () { },
    levelStarted: function () { },
    gameplayStart: function () { },
    gameplayStop: function () { },
    levelResult: function () { },
    interstitial: function (placement, done) { setTimeout(function () { try { done(); } catch (e) { /* ignore */ } }, 0); }
  };
  window.QTPG = PG;
})();
