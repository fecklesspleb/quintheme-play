/* Quintheme UI. Plain JS, no dependencies, no network calls, no cookies. */
(function () {
  'use strict';
  var PG = window.QTPG, SFX = window.QTSfx;
  // Required startup order: Bridge initialize + save restore first; nothing is shown (html.booting) until then.
  PG.boot().then(function (blob) { start(blob); }, function () { start({}); });
  function start(save) {
  var L = window.QTLogic, D = window.QT_DATA;
  var LEN = L.WORD_LEN, MAX = L.MAX_GUESSES;
  var K_STATE = 'quintheme.v1.state', K_STATS = 'quintheme.v1.stats', K_SET = 'quintheme.v1.settings', K_HELP = 'quintheme.v1.helpSeen';

  function $(id) { return document.getElementById(id); }
  // Playgama build: progress lives in one save blob handled by Bridge storage (see js/pg.js). No browser storage APIs are used.
  var store = {
    get: function (k, d) { var v = save[k]; return (v === undefined || v === null) ? d : v; },
    set: function (k, v) { save[k] = v; PG.save(save); }
  };

  // Date: America/New_York. ?date=YYYY-MM-DD lets testers load another day's puzzle.
  var q = PG.debugDateAllowed() ? /[?&]date=(\d{4}-\d{2}-\d{2})/.exec(location.search) : null;
  var today = q ? q[1] : L.nyDateString(new Date());
  var puzzle = L.pickPuzzle(D, today);
  var validSet = new Set(D.valid.split(' '));

  var settings = store.get(K_SET, {});
  if (typeof settings.colorblind !== 'boolean') settings.colorblind = false;
  if (typeof settings.sound !== 'boolean') settings.sound = true;
  if (typeof settings.music !== 'boolean') settings.music = true;
  var saved = store.get(K_STATE, null);
  var state = (saved && saved.number === puzzle.number && saved.date === today) ? saved : { number: puzzle.number, date: today, guesses: [], status: 'playing' };
  state.hints = L.cleanHints(state.hints, puzzle.word); // 1.0.2: hints used for this puzzle (older saves have none)
  var stats = store.get(K_STATS, null) || L.newStats();
  var current = '';
  var busy = false;

  var board = $('board'), toast = $('toast'), live = $('live');
  var rows = [];

  function announce(msg) { live.textContent = ''; setTimeout(function () { live.textContent = msg; }, 30); }
  var toastTimer;
  function say(msg, sticky) {
    toast.textContent = msg; announce(msg);
    clearTimeout(toastTimer);
    if (!sticky) toastTimer = setTimeout(function () { toast.textContent = ''; }, 2200);
  }

  function applySettings() {
    document.documentElement.classList.toggle('cb', !!settings.colorblind); $('opt-cb').checked = !!settings.colorblind;
    $('opt-sound').checked = !!settings.sound; $('opt-music').checked = !!settings.music; $('opt-music').disabled = !settings.sound;
    var mb = $('btn-mute'); mb.setAttribute('aria-pressed', settings.sound ? 'false' : 'true'); mb.setAttribute('aria-label', settings.sound ? 'Sound on. Tap to mute' : 'Sound off. Tap to unmute'); mb.classList.toggle('off', !settings.sound);
    SFX.set({ sound: settings.sound, music: settings.music });
  }
  function setSound(on) { settings.sound = !!on; store.set(K_SET, settings); applySettings(); }
  // Platform / ad / visibility mute: the Bridge audio + pause state and an open ad silence everything (2.1.6, 3.3.4, 3.3.5).
  function syncPlatformMute() { SFX.setPlatformMuted(PG.platformMuted); }
  PG.onPause(syncPlatformMute); PG.onAudio(syncPlatformMute); syncPlatformMute();

  function statePhrase(s) {
    return s === 'correct' ? 'correct spot' : s === 'present' ? 'in the word, wrong spot' : 'not in the word';
  }

  // Build board
  function buildBoard() {
    board.innerHTML = '';
    for (var r = 0; r < MAX; r++) {
      var row = document.createElement('div'); row.className = 'row'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Guess ' + (r + 1));
      var tiles = [];
      for (var c = 0; c < LEN; c++) {
        var t = document.createElement('div'); t.className = 'tile'; t.setAttribute('role', 'img'); t.style.setProperty('--i', c);
        t.setAttribute('aria-label', 'empty'); row.appendChild(t); tiles.push(t);
      }
      board.appendChild(row); rows.push({ el: row, tiles: tiles });
    }
  }
  function paintRow(r, word, results, animate) {
    var row = rows[r];
    for (var c = 0; c < LEN; c++) {
      var t = row.tiles[c], ch = word[c] || '';
      t.textContent = ch; t.dataset.filled = ch ? 'true' : 'false'; delete t.dataset.hint;
      if (results) { t.dataset.state = results[c]; t.setAttribute('aria-label', ch + ', ' + statePhrase(results[c])); }
      else { t.removeAttribute('data-state'); t.setAttribute('aria-label', ch ? ch : 'empty'); }
    }
    if (results && animate) { row.el.classList.add('reveal'); }
  }
  function paintCurrent() {
    var r = state.guesses.length;
    if (state.status !== 'playing' || !rows[r]) return;
    paintRow(r, current, null, false);
    // Hinted letters show as dashed placeholders on the active row until the player types over them.
    state.hints.forEach(function (h) {
      var t = rows[r].tiles[h.i];
      if (!current[h.i]) { t.textContent = h.c; t.dataset.hint = 'true'; t.setAttribute('aria-label', 'hint: ' + h.c + ' is the letter in position ' + (h.i + 1)); }
      else { delete t.dataset.hint; }
    });
    rows[r].tiles.forEach(function (t, i) { if (current[i]) delete t.dataset.hint; });
  }

  // Keyboard
  var LAYOUT = ['qwertyuiop', 'asdfghjkl', '+zxcvbnm-'];
  function buildKeyboard() {
    var kb = $('keyboard'); kb.innerHTML = '';
    LAYOUT.forEach(function (rowStr) {
      var r = document.createElement('div'); r.className = 'krow';
      rowStr.split('').forEach(function (k) {
        var b = document.createElement('button'); b.type = 'button'; b.className = 'key';
        if (k === '+') { b.textContent = 'Enter'; b.dataset.key = 'Enter'; b.classList.add('wide'); b.setAttribute('aria-label', 'Enter'); }
        else if (k === '-') { b.textContent = '\u232B'; b.dataset.key = 'Backspace'; b.classList.add('wide'); b.setAttribute('aria-label', 'Backspace'); }
        else { b.textContent = k; b.dataset.key = k; }
        r.appendChild(b);
      });
      kb.appendChild(r);
    });
  }
  function paintKeys() {
    var st = L.keyStates(state.guesses, puzzle.word);
    document.querySelectorAll('.key').forEach(function (b) {
      var k = b.dataset.key;
      if (st[k]) { b.dataset.state = st[k]; b.setAttribute('aria-label', k + ', ' + statePhrase(st[k])); } else { b.removeAttribute('data-state'); if (k.length === 1) b.removeAttribute('aria-label'); }
    });
  }

  function resultSummary(word, res) {
    return word.split('').map(function (ch, i) { return ch + ' ' + (res[i] === 'correct' ? 'correct' : res[i] === 'present' ? 'elsewhere' : 'absent'); }).join(', ');
  }

  function typeLetter(ch) { if (state.status !== 'playing' || busy) return; if (current.length < LEN) { PG.gameplayStart(); SFX.play('tap'); current += ch; paintCurrent(); } }
  function backspace() { if (state.status !== 'playing' || busy) return; if (current) SFX.play('tap'); current = current.slice(0, -1); paintCurrent(); }
  function shake() { var r = rows[state.guesses.length]; if (!r) return; r.el.classList.remove('shake'); void r.el.offsetWidth; r.el.classList.add('shake'); }

  function submit() {
    if (state.status !== 'playing' || busy) return;
    if (current.length < LEN) { say('Not enough letters'); SFX.play('invalid'); shake(); return; }
    if (!validSet.has(current)) { say('Not in the word list'); SFX.play('invalid'); shake(); return; }
    SFX.play('submit');
    var word = current, r = state.guesses.length;
    var res = L.evaluate(word, puzzle.word);
    state.guesses.push(word); current = '';
    var won = word === puzzle.word, lost = !won && state.guesses.length >= MAX;
    if (won) state.status = 'won'; else if (lost) state.status = 'lost';
    paintRow(r, word, res, true); paintKeys();
    store.set(K_STATE, state);
    var msg = 'Guess ' + (r + 1) + ' of ' + MAX + ': ' + resultSummary(word, res) + '.';
    if (won) { msg += ' Solved in ' + state.guesses.length + '.'; }
    else if (lost) { msg += ' Out of guesses. The word was ' + puzzle.word + '.'; }
    announce(msg);
    if (won) toast.textContent = ['Genius!', 'Superb!', 'Great!', 'Nice!', 'Phew!', 'Just in time!'][state.guesses.length - 1];
    else if (lost) toast.textContent = 'The word was ' + puzzle.word.toUpperCase();
    else toast.textContent = '';
    if (!won && !lost) paintCurrent();
    updateHintBtn();
    if (won || lost) { finish(won); }
  }

  var FLIP_BEAT_MS = 250, FLIP_FALLBACK_MS = 1400;
  function afterLastFlip(cb) {
    var fired = false;
    function go() { if (fired) return; fired = true; setTimeout(cb, FLIP_BEAT_MS); }
    var row = rows[state.guesses.length - 1], last = row && row.tiles[LEN - 1];
    var reduced = false; try { reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { /* ignore */ }
    if (!last || reduced || !row.el.classList.contains('reveal')) { setTimeout(go, 300); return; }
    function onEnd(e) { if (e.target !== last) return; last.removeEventListener('animationend', onEnd); go(); }
    last.addEventListener('animationend', onEnd);
    setTimeout(go, FLIP_FALLBACK_MS);
  }

  function finish(won) {
    stats = L.recordResult(stats, puzzle.number, won, state.guesses.length);
    store.set(K_STATS, stats);
    PG.gameplayStop(); PG.levelResult(won);
    // QT-009: wait until the last tile's flip animation has ended (plus a short beat) before the win/lose
    // sound and the interstitial. Falls back to a timer if the animation events never arrive.
    afterLastFlip(function () {
      SFX.play(won ? 'win' : 'lose');
      // Natural break: the puzzle just ended. Show the interstitial, then the results dialog (also when no ad is shown).
      PG.interstitial('puzzle_complete', function () { openStats(); });
    });
  }

  // Hints (1.0.2): 3 per puzzle, saved in the puzzle state so a reload does not reset them.
  var hintBtn = $('btn-hint'), hintNote = $('hint-note');
  function updateHintBtn() {
    var left = L.MAX_HINTS - state.hints.length;
    var noCand = state.status === 'playing' && left > 0 && !L.pickHint(puzzle.word, state.guesses, state.hints, function () { return 0; });
    hintBtn.textContent = 'Hint (' + left + ')';
    hintBtn.disabled = state.status !== 'playing' || left <= 0 || noCand;
    hintBtn.setAttribute('aria-label', 'Hint, ' + left + (left === 1 ? ' hint' : ' hints') + ' left');
    hintNote.textContent = state.status !== 'playing' ? 'Hints are off: the puzzle is over.' : left <= 0 ? 'No hints left.' : noCand ? 'No more letters to reveal.' : '';
  }
  function useHint() {
    if (state.status !== 'playing' || busy) return;
    var h = L.pickHint(puzzle.word, state.guesses, state.hints);
    if (!h) { updateHintBtn(); return; }
    state.hints.push(h); store.set(K_STATE, state);
    SFX.play('tap'); paintCurrent(); updateHintBtn();
    var left = L.MAX_HINTS - state.hints.length;
    say('Hint: letter ' + (h.i + 1) + ' is ' + h.c.toUpperCase() + '. ' + left + (left === 1 ? ' hint' : ' hints') + ' left.');
  }
  hintBtn.addEventListener('click', useHint);

  // Stats dialog
  function shareString() {
    return L.shareText({ number: puzzle.number, theme: puzzle.theme, guesses: state.guesses, answer: puzzle.word, won: state.status === 'won', colorblind: !!settings.colorblind, hints: state.hints.length, url: L.SITE_URL });
  }
  function renderStats() {
    var streak = L.currentStreak(stats, puzzle.number);
    var pct = stats.played ? Math.round(100 * stats.wins / stats.played) : 0;
    $('stat-grid').innerHTML = [[stats.played, 'Played'], [pct, 'Win %'], [streak, 'Streak'], [stats.maxStreak, 'Best']].map(function (x) { return '<div><b>' + x[0] + '</b><span>' + x[1] + '</span></div>'; }).join('');
    var max = Math.max.apply(null, stats.dist.concat([1]));
    var last = state.status === 'won' ? state.guesses.length : 0;
    $('dist').innerHTML = stats.dist.map(function (n, i) {
      return '<div class="bar"><span>' + (i + 1) + '</span><div class="fill' + (last === i + 1 ? ' hit' : '') + '" style="width:' + Math.max(8, Math.round(100 * n / max)) + '%">' + n + '</div></div>';
    }).join('');
    var done = state.status !== 'playing';
    $('end-block').hidden = !done;
    if (done) {
      $('end-msg').textContent = state.status === 'won' ? 'Solved in ' + state.guesses.length + ' of ' + MAX + '!' + (state.hints.length ? ' (' + state.hints.length + ' of ' + L.MAX_HINTS + ' hints used)' : '') : 'The word was ' + puzzle.word.toUpperCase() + '. Back tomorrow!';
      $('share-preview').textContent = shareString();
      tickCountdown();
    }
  }
  var cdTimer;
  function tickCountdown() {
    clearInterval(cdTimer);
    function f() {
      var s = L.secondsUntilNYMidnight(new Date());
      var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
      $('next-in').textContent = 'Next puzzle in ' + [h, m, sec].map(function (n) { return String(n).padStart(2, '0'); }).join(':') + ' (midnight New York time)';
      if (!q && L.nyDateString(new Date()) !== today) { clearInterval(cdTimer); $('next-in').textContent = 'A new puzzle is ready. Reload the page.'; }
    }
    f(); cdTimer = setInterval(f, 1000);
  }
  function openStats() { renderStats(); var d = $('dlg-stats'); if (!d.open) d.showModal(); }

  // Copy: Clipboard API first, execCommand fallback, then a selectable text box.
  function copyText(text) {
    function legacy() {
      try {
        var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;';
        (document.querySelector('dialog[open]') || document.body).appendChild(ta); ta.focus(); ta.select(); ta.setSelectionRange(0, text.length);
        var ok = document.execCommand('copy'); ta.remove(); return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && window.isSecureContext && navigator.clipboard.writeText) {
      return navigator.clipboard.writeText(text).then(function () { return true; }, function () { return legacy(); });
    }
    return Promise.resolve(legacy());
  }
  function onShare() {
    var text = shareString();
    copyText(text).then(function (ok) {
      if (ok) { $('share-fallback-wrap').hidden = true; $('btn-share').textContent = 'Copied!'; say('Results copied to clipboard'); setTimeout(function () { $('btn-share').textContent = 'Copy results'; }, 2000); }
      else { var ta = $('share-fallback'); ta.value = text; $('share-fallback-wrap').hidden = false; ta.focus(); ta.select(); say('Copy was blocked. Select the text and copy it manually.', true); }
    });
  }

  // Input
  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;
    var t = e.target, onHeaderBtn = t && t.closest && t.closest('.actions');
    // A header button keeps Enter/Space (so keyboard users can open dialogs) unless a guess is in progress.
    if (onHeaderBtn && (e.key === ' ' || (e.key === 'Enter' && !current))) return;
    if (e.key === 'Enter') { e.preventDefault(); submit(); }
    else if (e.key === 'Backspace') { e.preventDefault(); backspace(); }
    else if (/^[a-zA-Z]$/.test(e.key)) { if (onHeaderBtn) t.blur(); typeLetter(e.key.toLowerCase()); }
  });
  $('keyboard').addEventListener('click', function (e) {
    var b = e.target.closest('.key'); if (!b) return;
    var k = b.dataset.key;
    if (k === 'Enter') submit(); else if (k === 'Backspace') backspace(); else typeLetter(k);
  });
  function pinHelpToTop() {
    var d = $('dlg-help'), h = $('help-h');
    if (!d || !d.open) return;
    d.scrollTop = 0;
    if (h) { try { h.focus({ preventScroll: true }); } catch (e) { h.focus(); } }
    d.scrollTop = 0;
  }
  function openHelp() {
    var d = $('dlg-help');
    if (!d.open) d.showModal();
    try { window.focus(); } catch (e) { /* ignore */ }
    pinHelpToTop();
    requestAnimationFrame(function () { pinHelpToTop(); requestAnimationFrame(pinHelpToTop); });
    // Inside an iframe the first focus() at load can be ignored (the frame is not focused yet), so Esc would go to the
    // parent page. Retry for ~2 s while the overlay is open and this frame still has no keyboard focus.
    var tries = 0;
    (function retry() {
      if (!d.open || ++tries > 8) return;
      var has = true; try { has = document.hasFocus(); } catch (e) { /* ignore */ }
      if (!has) { try { window.focus(); } catch (e) { /* ignore */ } pinHelpToTop(); }
      setTimeout(retry, 250);
    })();
  }
  $('btn-help').addEventListener('click', openHelp);
  $('btn-stats').addEventListener('click', openStats);
  $('btn-settings').addEventListener('click', function () { $('dlg-settings').showModal(); });
  $('btn-share').addEventListener('click', onShare);
  $('btn-mute').addEventListener('click', function () { setSound(!settings.sound); });
  $('opt-sound').addEventListener('change', function (e) { setSound(e.target.checked); });
  $('opt-music').addEventListener('change', function (e) { settings.music = e.target.checked; store.set(K_SET, settings); applySettings(); });
  $('opt-cb').addEventListener('change', function (e) { settings.colorblind = e.target.checked; store.set(K_SET, settings); applySettings(); if (state.status !== 'playing') $('share-preview').textContent = shareString(); });
  // Dialogs are closed from JavaScript only. 1.0.2 fix: the old <form method="dialog"> buttons are blocked inside
  // Playgama's sandboxed iframe (no allow-forms), so X / Got it did nothing there.
  function closeDialog(d) {
    if (!d || !d.open) return;
    if (d.id === 'dlg-help') { helpSeen(); }
    try { d.close(); } catch (e) { d.removeAttribute('open'); }
    try { window.focus(); } catch (e) { /* ignore */ }
  }
  var helpAutoShown = false; // in-memory guard: the first-visit auto-open can happen once per page load, never again
  function helpSeen() { if (!store.get(K_HELP, false)) store.set(K_HELP, true); }
  document.querySelectorAll('dialog').forEach(function (d) {
    d.addEventListener('click', function (e) { if (e.target === d) closeDialog(d); });          // backdrop
    d.addEventListener('close', function () { if (d.id === 'dlg-help') helpSeen(); });            // any close path (native Esc too)
    d.addEventListener('cancel', function (e) { e.preventDefault(); closeDialog(d); });          // Esc (native cancel)
  });
  document.addEventListener('click', function (e) {
    var b = e.target && e.target.closest && e.target.closest('dialog [data-close]'); if (b) closeDialog(b.closest('dialog'));
  });
  // Esc even when the browser does not route it as a dialog cancel (focus on a button, iframe quirks).
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' && e.key !== 'Esc') return;
    var d = document.querySelector('dialog[open]'); if (d) { e.preventDefault(); closeDialog(d); }
  }, true);
  // Inside an iframe the first click anywhere gives the frame keyboard focus, so Esc/typing reach the game.
  document.addEventListener('pointerdown', function () { try { if (!document.hasFocus()) window.focus(); } catch (e) { /* ignore */ } }, true);

  // Init
  var coarse = false; try { coarse = window.matchMedia('(pointer: coarse)').matches; } catch (e) { /* ignore */ }
  var dev = PG.deviceType || (coarse ? 'mobile' : 'desktop');
  document.documentElement.setAttribute('data-device', dev === 'desktop' ? 'desktop' : 'touch');
  $('theme-name').textContent = puzzle.theme; $('puzzle-num').textContent = '#' + puzzle.number;
  $('help-len').textContent = String(LEN); $('help-max').textContent = String(MAX);
  applySettings(); buildBoard(); buildKeyboard();
  state.guesses.forEach(function (g, i) { paintRow(i, g, L.evaluate(g, puzzle.word), false); });
  paintKeys();
  if (state.status === 'won') toast.textContent = 'Solved in ' + state.guesses.length + '. Come back tomorrow!';
  if (state.status === 'lost') toast.textContent = 'The word was ' + puzzle.word.toUpperCase();
  announce('Quintheme number ' + puzzle.number + '. Theme: ' + puzzle.theme + '. ' + MAX + ' guesses.');
  // First visit: show How to Play. Mark it seen immediately so a reload does not open it again.
  // Opening or closing the overlay does not change guesses, status, or stats.
  if (!helpAutoShown && !store.get(K_HELP, false)) {
    helpAutoShown = true;
    store.set(K_HELP, true);
    openHelp();
  }
  updateHintBtn(); paintCurrent();
  // The first playable frame is on screen: reveal the game, report 100% and send game_ready.
  document.documentElement.classList.remove('booting');
  PG.setProgress(100);
  requestAnimationFrame(function () { requestAnimationFrame(function () { PG.gameReady(); if (state.status === 'playing') PG.levelStarted(); }); });
  window.__qt = { PG: PG, SFX: SFX, get state() { return state; }, puzzle: puzzle, settings: settings };
  }
})();
