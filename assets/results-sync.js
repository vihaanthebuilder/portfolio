// results-sync.js — keeps Vihaan's practice results in the app (the
// Studio bridge) instead of only in one browser profile's localStorage
// (Nishant, Dec 29, 2026: "his test results stored locally so does not
// show up on his profile — keep it on the app itself").
//
// Each page sets window.RESULTS_SYNC = { app, keys } before loading
// this file. Behaviour:
//  * On load, if the home bridge answers, the local results and the
//    app store are MERGED key by key (attempts unioned, progress and
//    stats max-merged — nothing already earned is ever lost), the
//    merged values are written back to BOTH localStorage and the
//    bridge, and the page reloads once if anything changed so its own
//    rendering picks the merged data up.
//  * Every later localStorage write of a watched key is pushed to the
//    bridge (debounced), so a result earned on any profile at home is
//    in the app store within a second and shows up on every profile.
//  * Away from home (bridge unreachable) it silently does nothing and
//    the pages work exactly as before, on localStorage alone.
(function () {
  var cfg = window.RESULTS_SYNC;
  if (!cfg || !cfg.app || !cfg.keys || !cfg.keys.length) return;
  var BASES = [
    'http://AIs-Mac-Studio.local:8377',
    'http://192.168.4.57:8377'
  ];
  var base = null;

  function fetchT(url, opts, ms) {
    return new Promise(function (resolve, reject) {
      var ctl = new AbortController();
      var t = setTimeout(function () {
        ctl.abort(); reject(new Error('timeout'));
      }, ms);
      var o = {};
      if (opts) for (var k in opts) o[k] = opts[k];
      o.signal = ctl.signal;
      fetch(url, o).then(function (r) {
        clearTimeout(t); resolve(r);
      }, function (e) { clearTimeout(t); reject(e); });
    });
  }
  function call(path, opts, ms) {
    if (base) return fetchT(base + path, opts, ms || 2500);
    var chain = Promise.reject(new Error('no base yet'));
    BASES.forEach(function (b) {
      chain = chain.catch(function () {
        return fetchT(b + path, opts, ms || 2500).then(function (r) {
          base = b; return r;
        });
      });
    });
    return chain;
  }
  function snapshot() {
    var d = {};
    cfg.keys.forEach(function (k) {
      var v = null;
      try { v = localStorage.getItem(k); } catch (e) {}
      if (v !== null) d[k] = v;
    });
    return d;
  }
  var pushTimer = null;
  function push() {
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () {
      call('/api/results', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app: cfg.app, data: snapshot() })
      }, 2500).catch(function () {});
    }, 600);
  }
  // Push every save the page itself makes, without touching page code.
  try {
    var origSet = localStorage.setItem.bind(localStorage);
    localStorage.setItem = function (k, v) {
      origSet(k, v);
      if (cfg.keys.indexOf(k) >= 0) push();
    };
  } catch (e) {}

  function parse(v) { try { return JSON.parse(v); } catch (e) { return null; } }
  function mergeAttempts(a, b, cap) {
    var out = [], seen = {};
    [a, b].forEach(function (arr) {
      (arr || []).forEach(function (item) {
        var id = JSON.stringify(item);
        if (!seen[id]) { seen[id] = 1; out.push(item); }
      });
    });
    return out.slice(0, cap);
  }
  function mergeProgress(a, b) {
    a = a || {}; b = b || {};
    var out = { unlocked: Math.max(a.unlocked || 1, b.unlocked || 1), best: {} };
    [a.best || {}, b.best || {}].forEach(function (src) {
      Object.keys(src).forEach(function (k) {
        if (!(k in out.best) || src[k] > out.best[k]) out.best[k] = src[k];
      });
    });
    return out;
  }
  function mergeStats(a, b) {
    a = a || {}; b = b || {};
    var out = {};
    ['words', 'patterns'].forEach(function (sect) {
      out[sect] = {};
      [a[sect] || {}, b[sect] || {}].forEach(function (src) {
        Object.keys(src).forEach(function (k) {
          if (!(k in out[sect]) || src[k] > out[sect][k]) {
            out[sect][k] = src[k];
          }
        });
      });
    });
    [a, b].forEach(function (src) {
      Object.keys(src).forEach(function (k) {
        if (!(k in out)) out[k] = src[k];
      });
    });
    return out;
  }
  var MERGERS = {
    mkAttemptsV1: function (a, b) { return mergeAttempts(a, b, 30); },
    sbAttemptsV1: function (a, b) { return mergeAttempts(a, b, 40); },
    mathProgressV1: mergeProgress,
    sbProgressV1: mergeProgress,
    sbStatsV1: mergeStats
  };
  function mergeKey(key, localVal, remoteVal) {
    if (remoteVal === undefined || remoteVal === null) return localVal;
    if (localVal === undefined || localVal === null) return remoteVal;
    if (localVal === remoteVal) return localVal;
    var m = MERGERS[key];
    if (m) {
      var lv = parse(localVal), rv = parse(remoteVal);
      if (lv !== null && rv !== null) return JSON.stringify(m(lv, rv));
    }
    return remoteVal;
  }

  // Initial sync + one-time migration of whatever this profile holds.
  call('/api/results?app=' + encodeURIComponent(cfg.app), null, 2500)
    .then(function (r) { return r.json(); })
    .then(function (j) {
      var remote = (j && j.data) || {};
      var changed = false;
      cfg.keys.forEach(function (k) {
        var lv = null;
        try { lv = localStorage.getItem(k); } catch (e) {}
        var merged = mergeKey(k, lv, remote[k]);
        if (merged !== undefined && merged !== null && merged !== lv) {
          try { localStorage.setItem(k, merged); } catch (e) {}
          changed = true;
        }
      });
      push(); // the app store now holds the union, whichever side had more
      if (changed) {
        try {
          if (!sessionStorage.getItem('rsReloaded')) {
            sessionStorage.setItem('rsReloaded', '1');
            location.reload();
          }
        } catch (e) {}
      }
    })
    .catch(function () { /* away from home: localStorage only */ });
})();
