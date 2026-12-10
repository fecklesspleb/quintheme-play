/* Quintheme sound: short recorded effects + one music loop (all CC0, see CREDITS.md). Files are plain
   HTMLAudioElements loaded lazily after game_ready. Everything is silent while the player has sound off,
   the platform says audio is off or paused, an ad is open, or the page is hidden. */
(function () {
  'use strict';
  var FILES = { tap: 'sfx_click', submit: 'sfx_pick', invalid: 'sfx_warn', win: 'sfx_buy', lose: 'sfx_heal' };
  var VOL = { tap: 0.5, submit: 0.6, invalid: 0.5, win: 0.7, lose: 0.6 }, MUSIC_VOL = 0.28;
  var st = { sound: true, music: true, platformMuted: false, unlocked: false, ext: null, music_el: null, cache: {}, plays: [], musicPlaying: false };
  function ext() {
    if (st.ext) return st.ext;
    try { var a = document.createElement('audio'); st.ext = (a.canPlayType && a.canPlayType('audio/ogg; codecs="vorbis"')) ? 'ogg' : 'mp3'; } catch (e) { st.ext = 'mp3'; }
    return st.ext;
  }
  function silent() { return !st.sound || st.platformMuted || document.hidden; }
  function musicEl() {
    if (st.music_el) return st.music_el;
    try { var a = new Audio('audio/music_puzzle.' + ext()); a.loop = true; a.preload = 'auto'; a.volume = MUSIC_VOL; st.music_el = a; } catch (e) { st.music_el = null; }
    return st.music_el;
  }
  function apply() {
    var wantMusic = st.unlocked && st.music && !silent();
    var m = st.music_el;
    if (wantMusic) {
      m = musicEl(); if (!m) return;
      var p; try { p = m.play(); } catch (e) { p = null; }
      st.musicPlaying = true;
      if (p && p.catch) p.catch(function () { st.musicPlaying = false; });
    } else if (m) { try { m.pause(); } catch (e) { /* ignore */ } st.musicPlaying = false; }
  }
  var SFX = {
    get state() { return st; },
    set: function (o) { if ('sound' in o) st.sound = !!o.sound; if ('music' in o) st.music = !!o.music; apply(); },
    setPlatformMuted: function (m) { st.platformMuted = !!m; apply(); },
    unlock: function () { if (st.unlocked) return; st.unlocked = true; apply(); },
    play: function (name) {
      if (silent() || !FILES[name]) return;
      try {
        var src = 'audio/' + FILES[name] + '.' + ext();
        var base = st.cache[name] || (st.cache[name] = new Audio(src));
        var a = base.cloneNode(); a.volume = VOL[name] || 0.5;
        st.plays.push(name);
        var p = a.play(); if (p && p.catch) p.catch(function () { /* blocked until a gesture */ });
      } catch (e) { /* ignore */ }
    }
  };
  document.addEventListener('visibilitychange', apply);
  window.addEventListener('pagehide', function () { var m = st.music_el; if (m) { try { m.pause(); } catch (e) { /* ignore */ } } });
  ['pointerdown', 'keydown', 'touchend'].forEach(function (n) { window.addEventListener(n, function () { SFX.unlock(); }, { passive: true }); });
  window.QTSfx = SFX;
})();
