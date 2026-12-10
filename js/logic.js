/* Quintheme game logic: pure functions, no DOM. Works in the browser (global QTLogic) and Node (require). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.QTLogic = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  var WORD_LEN = 5, MAX_GUESSES = 6, MAX_HINTS = 3, TZ = 'America/New_York';
  var SITE_URL = 'https://fecklesspleb.github.io/quintheme-play/'; // platform layer: the Pages URL on the web build, empty on the Playgama build

  /* Score a guess against the answer. Two passes so repeated letters are handled
     correctly: exact matches claim their letter first, then each remaining answer
     letter can mark at most one "present" tile. */
  function evaluate(guess, answer) {
    guess = String(guess).toLowerCase(); answer = String(answer).toLowerCase();
    var n = answer.length, res = new Array(n), left = {}, i;
    for (i = 0; i < n; i++) res[i] = 'absent';
    for (i = 0; i < n; i++) {
      if (guess[i] === answer[i]) res[i] = 'correct';
      else left[answer[i]] = (left[answer[i]] || 0) + 1;
    }
    for (i = 0; i < n; i++) {
      if (res[i] === 'correct') continue;
      var c = guess[i];
      if (left[c] > 0) { res[i] = 'present'; left[c]--; }
    }
    return res;
  }

  /* Best known state per letter across guesses: correct > present > absent. */
  var RANK = { absent: 1, present: 2, correct: 3 };
  function keyStates(guesses, answer) {
    var st = {};
    guesses.forEach(function (g) {
      var r = evaluate(g, answer);
      for (var i = 0; i < g.length; i++) {
        var c = g[i];
        if (!st[c] || RANK[r[i]] > RANK[st[c]]) st[c] = r[i];
      }
    });
    return st;
  }

  /* Calendar date (YYYY-MM-DD) in America/New_York for an instant. */
  function nyDateString(date) {
    date = date || new Date();
    var parts = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
    var o = {}; parts.forEach(function (p) { o[p.type] = p.value; });
    return o.year + '-' + o.month + '-' + o.day;
  }
  function dayIndexUTC(dateStr) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
    if (!m) throw new Error('bad date ' + dateStr);
    return Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000);
  }
  /* Puzzle number: epoch day is #1. Everyone on the same New York date gets the same number. */
  function puzzleNumber(dateStr, epoch) { return dayIndexUTC(dateStr) - dayIndexUTC(epoch) + 1; }

  /* Deterministic lookup into the precomputed schedule. Before launch, show #1.
     After the schedule is exhausted it repeats from the start. */
  function pickPuzzle(data, dateStr) {
    var num = Math.max(1, puzzleNumber(dateStr, data.epoch));
    var entry = data.schedule[(num - 1) % data.schedule.length];
    var theme = data.themes[entry[1]];
    return { number: num, word: entry[0], themeIndex: entry[1], theme: theme.name, icon: theme.icon };
  }

  function secondsUntilNYMidnight(date) {
    date = date || new Date();
    var parts = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date);
    var o = {}; parts.forEach(function (p) { o[p.type] = +p.value; });
    return 86400 - (o.hour * 3600 + o.minute * 60 + o.second);
  }


  /* Hints (1.0.2). A hint reveals one letter of the answer in its correct position.
     Candidates: positions that no guess has already solved (green) and not already hinted, whose letter has not
     been revealed by an earlier hint (so a hint never repeats a position or a letter). hints = [{i, c}, ...].
     Returns {i, c} or null (none left, or no candidate). rnd is an optional () => [0,1) for tests. */
  function hintCandidates(answer, guesses, hints) {
    answer = String(answer).toLowerCase(); hints = hints || []; guesses = guesses || [];
    var out = [];
    for (var i = 0; i < answer.length; i++) {
      var solved = guesses.some(function (g) { return String(g).toLowerCase()[i] === answer[i]; });
      var used = hints.some(function (h) { return h.i === i || h.c === answer[i]; });
      if (!solved && !used) out.push(i);
    }
    return out;
  }
  function pickHint(answer, guesses, hints, rnd) {
    if ((hints || []).length >= MAX_HINTS) return null;
    var c = hintCandidates(answer, guesses, hints);
    if (!c.length) return null;
    var i = c[Math.min(c.length - 1, Math.floor((rnd || Math.random)() * c.length))];
    return { i: i, c: String(answer).toLowerCase()[i] };
  }
  /* Drop anything in a saved hints array that is not a genuine, unique hint for this answer. */
  function cleanHints(arr, answer) {
    var out = [];
    (Array.isArray(arr) ? arr : []).forEach(function (h) {
      if (out.length >= MAX_HINTS || !h || typeof h.i !== 'number' || h.i < 0 || h.i >= answer.length || h.c !== answer[h.i]) return;
      if (out.some(function (o) { return o.i === h.i || o.c === h.c; })) return;
      out.push({ i: h.i, c: h.c });
    });
    return out;
  }

  var EMOJI = { normal: { correct: '🟩', present: '🟨', absent: '⬛' }, contrast: { correct: '🟦', present: '🟧', absent: '⬛' } };
  /* Share text: header, one emoji row per guess, site URL. Includes puzzle number and URL. */
  function shareText(o) {
    var set = EMOJI[o.colorblind ? 'contrast' : 'normal'];
    var score = o.won ? o.guesses.length + '/' + MAX_GUESSES : 'X/' + MAX_GUESSES;
    var rows = o.guesses.map(function (g) { return evaluate(g, o.answer).map(function (s) { return set[s]; }).join(''); });
    var hl = o.hints > 0 ? '\nHints: ' + o.hints + '/' + MAX_HINTS : ''; // omitted when no hint was used
    return 'Quintheme #' + o.number + ' ' + (o.icon ? o.icon + ' ' : '') + o.theme + ' ' + score + hl + '\n\n' + rows.join('\n') + ((o.url || SITE_URL) ? '\n\n' + (o.url || SITE_URL) : '');
  }

  function newStats() { return { played: 0, wins: 0, streak: 0, maxStreak: 0, dist: [0, 0, 0, 0, 0, 0], lastPlayed: 0, lastWon: 0 }; }
  /* Record a finished puzzle once. Streak = consecutive puzzle numbers won. */
  function recordResult(stats, number, won, guessCount) {
    var s = JSON.parse(JSON.stringify(stats || newStats()));
    if (s.lastPlayed === number) return s;
    s.played++; s.lastPlayed = number;
    if (won) {
      s.wins++; s.dist[guessCount - 1]++;
      s.streak = (s.lastWon === number - 1) ? s.streak + 1 : 1;
      s.lastWon = number;
      if (s.streak > s.maxStreak) s.maxStreak = s.streak;
    } else { s.streak = 0; }
    return s;
  }
  /* Streak shown to the player: a missed day breaks it even before a new loss is recorded. */
  function currentStreak(stats, todayNumber) {
    return stats.lastWon >= todayNumber - 1 && stats.lastWon > 0 ? stats.streak : 0;
  }

  return { WORD_LEN: WORD_LEN, MAX_GUESSES: MAX_GUESSES, MAX_HINTS: MAX_HINTS, hintCandidates: hintCandidates, pickHint: pickHint, cleanHints: cleanHints, TZ: TZ, SITE_URL: SITE_URL, evaluate: evaluate, keyStates: keyStates, nyDateString: nyDateString, puzzleNumber: puzzleNumber, pickPuzzle: pickPuzzle, secondsUntilNYMidnight: secondsUntilNYMidnight, shareText: shareText, newStats: newStats, recordResult: recordResult, currentStreak: currentStreak };
});
