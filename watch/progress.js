// Same Studio /api/results store as practice. Keep unmarks so an older
// device cannot restore a tick after it has been cleared.
var watchProgress = (function () {
  var key = 'watchProgressV1';
  var bases = ['http://AIs-Mac-Studio.local:8377', 'http://192.168.4.57:8377'];
  var marks = {};
  var syncing = false;
  var pending = false;

  function merge(raw) {
    var incoming;
    try { incoming = JSON.parse(raw); } catch (e) { return; }
    if (!incoming || typeof incoming !== 'object') return;
    Object.keys(incoming).forEach(function (id) {
      var entry = incoming[id];
      if (!entry || typeof entry !== 'object' || typeof entry.watched !== 'boolean' || !Number.isSafeInteger(entry.at)) return;
      if (!marks[id] || entry.at > marks[id].at) marks[id] = entry;
    });
  }
  function save() {
    try { localStorage.setItem(key, JSON.stringify(marks)); } catch (e) {}
  }
  try { merge(localStorage.getItem(key)); } catch (e) {}

  async function request(url, options) {
    var controller = new AbortController();
    var timeout = setTimeout(function () { controller.abort(); }, 2500);
    try {
      options.signal = controller.signal;
      var response = await fetch(url, options);
      if (!response.ok) throw new Error('Bridge unavailable');
      return await response.json();
    } finally { clearTimeout(timeout); }
  }

  async function sync(refresh) {
    if (syncing) { pending = true; return; }
    syncing = true;
    for (var base of bases) {
      try {
        var url = base + '/api/results';
        var result = await request(url, {});
        // Merge from bridge: read the top-level watchProgressV1 key.
        var remoteVal = null;
        if (result && typeof result === 'object' && typeof result.watchData === 'string') {
          // No-app /api/results response: bridge exposes the blob as watchData.
          remoteVal = result.watchData;
        } else if (result && typeof result === 'object' && result.watchProgressV1) {
          remoteVal = result.watchProgressV1.blob || null;
        } else if (result && result.data && typeof result.data === 'object') {
          remoteVal = result.data[key] || null;
        }
        merge(remoteVal);
        save();
        refresh();
        var value = JSON.stringify(marks);
        if (value !== '{}' && value !== (remoteVal || '{}')) {
          await request(url, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ app: 'watch', data: { [key]: value } })
          });
        }
        break;
      } catch (e) { /* Away from home, the next visit retries local changes. */ }
    }
    syncing = false;
    if (pending) { pending = false; sync(refresh); }
  }

  return {
    has: function (id) { return !!(marks[id] && marks[id].watched); },
    toggle: function (id) {
      marks[id] = { watched: !this.has(id), at: Math.max(Date.now(), marks[id] ? marks[id].at + 1 : 0) };
      save();
    },
    sync: sync
  };
})();
