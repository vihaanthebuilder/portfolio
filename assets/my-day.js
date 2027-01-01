// Today's visible time. Wrapped keeps its independent, local practice log.
(() => {
  if (window.top !== window) return;
  const page = document.currentScript.dataset.section;
  const board = document.getElementById('my-day');
  const labels = {
    hub: '🎯 Practice Hub', spelling: '🐝 Spelling', math: '🦘 Math',
    chess: '♟️ Chess Lab & study', watch: '📺 Watch', world: '🌍 World', chat: '💬 Chat'
  };
  const hosts = ['AIs-Mac-Studio.local', '192.168.4.57'];
  let preferred = hosts[0];
  async function home(path, options = {}, port = 8377) {
    for (const host of new Set([preferred, ...hosts])) {
      try {
        const r = await fetch('http://' + host + ':' + port + path, {
          cache: 'no-store', signal: AbortSignal.timeout(3000), ...options
        });
        if (r.ok) {
          preferred = host;
          return options.method === 'POST' ? true : await r.json();
        }
      } catch { /* Home network unavailable. */ }
    }
    return null;
  }

  function parse(value, fallback) {
    try { return typeof value === 'string' ? JSON.parse(value) ?? fallback : value ?? fallback; }
    catch { return fallback; }
  }
  function local(key, fallback) {
    try { return parse(localStorage.getItem(key), fallback); } catch { return fallback; }
  }
  function dateKey(d) {
    return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
  }
  const key = 'myDayV1';
  function readDay() {
    const today = dateKey(new Date());
    const saved = local(key, {});
    if (saved.date === today) return saved;
    // A new random counter key each day lets two profiles sync without
    // sending an identity, URL, message, or any browsing history.
    return {date: today, first: saved.first || today, id: crypto.randomUUID(), counters: {}};
  }
  let day = readDay();
  function save() {
    try { localStorage.setItem(key, JSON.stringify(day)); } catch { /* memory only */ }
  }
  save();
  function merge(other) {
    if (!other) return;
    if (other.first && other.first < day.first) day.first = other.first;
    if (other.date !== day.date) return;
    for (const [id, values] of Object.entries(other.counters || {})) {
      if (!/^[a-f0-9-]{36}$/.test(id)) continue;
      const row = day.counters[id] ||= {};
      for (const name of Object.keys(labels)) {
        if (Number.isFinite(values[name])) row[name] = Math.max(row[name] || 0, values[name]);
      }
    }
  }

  let synced = false, pending = false;
  function push() {
    const {date, first, counters} = day;
    return home('/api/results', {
      method: 'POST', keepalive: true, headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({app: 'myDay', data: {[key]: JSON.stringify({date, first, counters})}})
    });
  }
  async function sync() {
    if (pending) return;
    pending = true;
    try {
      const remote = await home('/api/results?app=myDayV1');
      synced = false;
      if (remote) {
        const blob = typeof remote.blob === 'string' ? JSON.parse(remote.blob) : null;
        merge(blob);
        merge(local(key, null));
        save();
        synced = await push();
        // After sync, fetch archived history for "all time" display.
        fetchAllTime();
      } else {
        // No bridge data — load existing history if available.
        fetchAllTime();
      }
    } finally {
      pending = false;
      render();
    }
  }

  const rows = {};
  if (board) {
    for (const [name, title] of Object.entries(labels)) {
      const row = document.createElement('div');
      const label = document.createElement('strong');
      label.textContent = title;
      const time = document.createElement('b');
      const activity = document.createElement('small');
      row.append(label, time, activity);
      board.querySelector('#day-rows').append(row);
      rows[name] = {time, activity};
    }
  }
  function minutes(ms) {
    return ms > 0 && ms < 60000 ? '<1 min' : Math.floor(ms / 60000) + ' min';
  }
  function allTimeHuman(totalMs) {
    if (totalMs < 60000) return minutes(totalMs);
    const h = Math.floor(totalMs / 3600000);
    const m = Math.floor((totalMs % 3600000) / 60000);
    return h + 'h ' + (m > 0 ? m + 'm' : '') + ' all time';
  }

  // Fetch archived daily history and compute "all time" totals.
  let allTimeMs = 0;
  async function fetchAllTime() {
    const result = await home('/api/results?app=myDayV1');
    if (!result || !Array.isArray(result.history)) return;
    allTimeMs = 0;
    for (const entry of result.history) {
      if (entry && typeof entry === 'object') {
        try {
          const blob = typeof entry.blob === 'string' ? JSON.parse(entry.blob) : null;
          if (blob && blob.counters && typeof blob.counters === 'object') {
            for (const values of Object.values(blob.counters)) {
              for (const v of Object.values(values || {})) {
                if (Number.isFinite(v)) allTimeMs += v;
              }
            }
          }
        } catch { /* skip corrupt entries */ }
      }
    }
    renderAllTime();
  }

  function renderAllTime() {
    if (!board || allTimeMs === 0) return;
    let el = board.querySelector('#all-time-line');
    if (!el) {
      el = document.createElement('p');
      el.id = 'all-time-line';
      el.style.cssText = 'text-align:center;color:#6d5c43;font-size:.82rem;margin-top:-4px;';
      board.querySelector('#day-note').after(el);
    }
    el.textContent = 'All time: ' + allTimeHuman(allTimeMs);
  }

  function render() {
    if (!board) return;
    let total = 0;
    for (const [name, row] of Object.entries(rows)) {
      const ms = Object.values(day.counters).reduce((sum, c) => sum + (c[name] || 0), 0);
      row.time.textContent = minutes(ms);
      total += ms;
    }
    board.querySelector('#day-total').textContent = minutes(total) + ' total';
    board.querySelector('#day-note').textContent =
      (day.first === day.date ? 'Tracking started today' : 'Today') +
      ' · Visible tabs only' + (synced ? '' : ' · Saved locally');
  }

  function today(value) {
    if (value == null) return false;
    if (value === new Date().toLocaleDateString()) return true;
    if (typeof value === 'string' && /^\d{4}-\d\d-\d\d$/.test(value)) return value === day.date;
    if (typeof value === 'number' && value < 1e11) value *= 1000;
    return dateKey(new Date(value)) === day.date;
  }
  function count(items, noun, stamp) {
    const dated = items.filter(item => stamp(item) != null);
    const n = dated.filter(item => today(stamp(item))).length;
    const text = num => num + ' ' + noun + (num === 1 ? '' : 's');
    return dated.length === items.length ? text(n) + ' today' :
      (dated.length ? text(n) + ' today · ' : '') + text(items.length) + ' recorded';
  }
  async function practice(app, attempts, progress) {
    const result = await home('/api/results?app=' + app);
    const data = result?.data || {};
    const device = local(attempts, []);
    const saved = parse(data[attempts], []);
    const items = [...new Map([device, saved].filter(Array.isArray).flat()
      .map(item => [JSON.stringify(item), item])).values()];
    const best = parse(data[progress], local(progress, {})).best || {};
    const words = parse(data.sbStatsV1, local('sbStatsV1', {})).words || {};
    let text = count(items, app === 'math' ? 'test' : 'round', a => a.date);
    if (!items.length && Object.keys(best).length) text = Object.keys(best).length + ' best scores recorded';
    if (!items.length && app === 'spelling' && Object.keys(words).length) text = Object.keys(words).length + ' words on record';
    rows[app].activity.textContent = text + (result ? '' : ' on this device');
  }
  async function puzzles() {
    const data = await home('/api/puzzles', {}, 8378);
    const list = Array.isArray(data) ? data : data?.puzzles;
    const items = Array.isArray(list) ? list : null;
    const attempts = Array.isArray(data?.attempts) ? data.attempts : items?.flatMap(p => {
      if (Array.isArray(p.attempts)) return p.attempts;
      const at = p.last_attempt_at ?? p.attempted_at ?? p.lastAttemptAt;
      return at ? [{at}] : [];
    });
    const solved = items?.filter(p => p.solved || p.solved_at || p.solvedAt) || [];
    const parts = [];
    if (Array.isArray(attempts) && attempts.length) parts.push(count(attempts, 'attempt', a => typeof a === 'object' ? a?.timestamp ?? a?.ts ?? a?.date ?? a?.at : a));
    if (solved.length) parts.push(count(solved, 'solve', p => p.solved_at ?? p.solvedAt));
    if (!parts.length) {
      const totals = await home('/api/puzzles/counts', {}, 8378);
      if (Number.isFinite(totals?.waiting) && Number.isFinite(totals.solved)) parts.push(totals.waiting + ' waiting · ' + totals.solved + ' solved overall');
      else if (items) parts.push(items.length + ' puzzles on record');
    }
    rows.chess.activity.textContent = parts.join(' · ') || 'Puzzle counts available at home';
  }
  async function chat() {
    const history = await home('/api/history');
    const messages = Array.isArray(history?.messages) ? history.messages.filter(m => m.role === 'user') : null;
    rows.chat.activity.textContent = messages ? count(messages, 'question', m => m.timestamp ?? m.ts ?? m.date ?? m.created_at) : 'Questions available at home';
  }
  function activity() {
    if (!board) return;
    practice('math', 'mkAttemptsV1', 'mathProgressV1');
    practice('spelling', 'sbAttemptsV1', 'sbProgressV1');
    puzzles();
    chat();
  }

  const panel = page === 'world' && document.getElementById('scp-panel');
  if (panel && new URLSearchParams(location.search).get('chat') === 'open') {
    document.getElementById('goku-chat-btn').click();
  }
  const section = () => panel && panel.classList.contains('scp-open') ? 'chat' : page;
  let current = section();
  let last = document.hidden ? null : Date.now();
  function tick(visible = !document.hidden) {
    const now = Date.now();
    const midnight = new Date(now).setHours(0, 0, 0, 0);
    if (day.date !== dateKey(new Date(now))) {
      day = readDay();
      save();
      activity();
      fetchAllTime();
    }
    if (last !== null) {
      merge(local(key, null));
      const row = day.counters[day.id] ||= {};
      row[current] = (row[current] || 0) + Math.max(0, now - Math.max(last, midnight));
      save();
    }
    last = visible ? now : null;
    current = section();
    render();
  }
  if (panel) new MutationObserver(() => tick()).observe(panel, {attributes: true, attributeFilter: ['class']});
  document.addEventListener('visibilitychange', () => {
    tick();
    if (!document.hidden) { sync(); activity(); }
    else if (synced && !pending) push();
  });
  window.addEventListener('pagehide', () => { tick(false); });
  window.addEventListener('pageshow', e => {
    if (e.persisted) { tick(); sync(); activity(); }
    // On fresh page load, also fetch all-time.
    fetchAllTime();
  });
  setInterval(() => {
    if (!document.hidden) { tick(); sync(); }
  }, 15000);
  render();
  activity();
  sync();
})();
