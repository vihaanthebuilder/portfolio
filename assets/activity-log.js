// Vihaan Activity Log — shared tracker for Vihaan's website.
// Records ONLY time spent on this website, per section, plus scored attempts.
// Everything lives in localStorage on this device. No server, no off-site tracking.
//
// localStorage key: "vihaan-activity-log" — an array of entries:
//   { kind:"session", section:"spelling"|"chess"|"math"|"hub", secs:<seconds on page, visible time only>, date:<ISO> }
//   { kind:"attempt", section:..., label:<what was done>, score:<n>, max:<n>, secs:<seconds the attempt took>, date:<ISO>, ... }
// Per-section attempt keys also exist for the sections' own history tables:
//   spelling -> "sbAttemptsV1", math -> "mkAttemptsV1" (pre-existing).
(function () {
  var KEY = 'vihaan-activity-log';
  var CAP = 600; // keep the newest 600 entries

  function read() {
    try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; }
  }
  function write(arr) {
    try { localStorage.setItem(KEY, JSON.stringify(arr.slice(-CAP))); } catch (e) {}
  }
  function push(entry) {
    entry.date = new Date().toISOString();
    var a = read(); a.push(entry); write(a);
  }

  // Tracks visible time on the current page and saves it as session entries.
  // Flushes every ~60s of visible time and again when the page is hidden/closed,
  // so long visits are never lost. Sessions under 5 seconds are not saved.
  function startSession(section) {
    var acc = 0, lastStart = Date.now(), visible = !document.hidden;
    function accrue() {
      if (visible) { acc += Date.now() - lastStart; }
      lastStart = Date.now();
    }
    function flush() {
      accrue();
      var secs = Math.round(acc / 1000);
      if (secs >= 5) { push({ kind: 'session', section: section, secs: secs }); }
      acc = 0; lastStart = Date.now();
    }
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { accrue(); visible = false; flush(); }
      else { visible = true; lastStart = Date.now(); }
    });
    window.addEventListener('pagehide', flush);
    setInterval(function () { accrue(); if (acc >= 60000) { flush(); } }, 20000);
    return { flush: flush };
  }

  function logAttempt(section, label, score, max, secs, extra) {
    var e = { kind: 'attempt', section: section, label: label, score: score, max: max, secs: secs || 0 };
    if (extra) { for (var k in extra) { e[k] = extra[k]; } }
    push(e);
  }

  // { section: { visitSecs, attempts } } — visitSecs counts session time only,
  // so attempt time is never double-counted.
  function totals() {
    var t = {};
    read().forEach(function (e) {
      if (!t[e.section]) { t[e.section] = { visitSecs: 0, attempts: 0 }; }
      if (e.kind === 'session') { t[e.section].visitSecs += e.secs || 0; }
      if (e.kind === 'attempt') { t[e.section].attempts += 1; }
    });
    return t;
  }

  window.VihaanActivity = { read: read, startSession: startSession, logAttempt: logAttempt, totals: totals };
})();
