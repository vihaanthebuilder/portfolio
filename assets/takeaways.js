// The calendar owns the events, lessons and shared completion rules used by Harry.
(() => {
  const {events, today, label, practice} = window.vihaanCalendar;
  const {takeaways, chapters, storageKey, readProgress, requirements, ladder} = practice;
  const byId = id => document.getElementById(id);
  const tournaments = events.filter(e => e.date && !e.contest).sort((a,b) => a.date.localeCompare(b.date));
  const hourCT = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Chicago', hourCycle: 'h23', hour: '2-digit'
  });
  const dateLabel = event => label(new Date(event.date), {month:'short',day:'numeric',year:'numeric'});
  function target() {
    const date = today();
    const hour = Number(hourCT.format(new Date()));
    return tournaments.find(e => {
      const end = e.end || e.date;
      return end > date || (end === date && hour < (e.finishCT ?? 24));
    });
  }

  function add(parent, tag, text, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text) el.textContent = text;
    parent.append(el);
    return el;
  }
  function link(parent, item) {
    const anchor = add(parent, 'a', item.title);
    return enabled => {
      if (enabled) {
        anchor.href = item.url;
        anchor.removeAttribute('aria-disabled');
      } else {
        anchor.removeAttribute('href');
        anchor.setAttribute('aria-disabled', 'true');
      }
    };
  }

  // Save only explicit changes. Following a link or loading a game never earns a tick.
  function change(card, key, checked) {
    const state = readProgress();
    const step = ladder(state).find(row => row.card === card);
    if (step.locked || (key === 'puzzles' && !step.puzzlesOpen)) return refresh();
    const event = target();
    const marks = state.ticks[card.id] ||= {};
    marks[key] = checked;
    if (event) {
      // Only the active cycle is editable. Past achievements survive later unchecks.
      const cycle = state.history[event.date] ||= {title:event.title, date:event.date, items:{}};
      if (ladder(state).some(row => row.card === card && row.complete === true)) {
        cycle.items[card.id] = card.title;
      } else delete cycle.items[card.id];
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      byId('prep-source').textContent = 'I couldn't save this tick. Browser storage is unavailable.';
    }
    refresh();
  }

  const views = takeaways.map((card, index) => {
    const box = add(byId('takeaway-list'), 'article', '', 'card takeaway');
    const title = add(box, 'h3');
    add(title, 'span', String(index + 1));
    title.append(card.title);
    add(box, 'p', card.lesson);
    const message = add(box, 'strong', '', 'prep-status');
    const controls = requirements(card).map(key => {
      const lesson = key === 'lesson';
      add(box, 'h4', lesson ? 'Learn it once' : 'Practice it');
      const row = add(box, 'div', '', 'prep-links');
      const links = (lesson ? card.chapters : card.puzzles).map(item => link(row, item));
      const checks = add(box, 'div', '', 'prep-checks');
      const wrap = add(checks, 'label');
      const input = add(wrap, 'input');
      input.type = 'checkbox';
      const text = key === 'lesson' ? 'Lesson done' : '10 puzzles done';
      input.setAttribute('aria-label', card.title + ' — ' + text);
      const caption = add(wrap, 'span', text);
      const source = add(caption, 'small');
      input.addEventListener('change', () => change(card, key, input.checked));
      return {key, input, source, links};
    });
    return {box, message, controls};
  });

  const map = byId('prep-chapters');
  const sections = new Map();
  const mapLinks = new Map();
  const themes = byId('all-themes');
  const themesUrl = 'https://lichess.org/training/themes';
  for (const chapter of chapters) {
    if (!sections.has(chapter.section)) {
      add(map, 'h3', chapter.section.replaceAll('-', ' '));
      sections.set(chapter.section, add(map, 'div', '', 'prep-links'));
    }
    mapLinks.set(chapter, link(sections.get(chapter.section), chapter));
  }

  // ---- shared reader % display: "X of 12 ready — NN%" (NEVER show a % the ticks don't support) ---
  function refreshReadiness() {
    var el = byId('prep-percent');
    var bar = byId('prep-bar');
    if (!el || !bar) return;
    // Use vihaanProgress.getReady('chess') when available — the shared reader.
    if (typeof window.vihaanProgress !== 'undefined' && typeof window.vihaanProgress.getReady === 'function') {
      try {
        var ready = window.vihaanProgress.getReady('chess');
        el.textContent = ready.ready + ' of ' + ready.total + ' — ' + ready.pct + '%';
        bar.style.width = (ready.pct || 0) + '%';
        return;
      } catch (_) { /* fall through to fallback */ }
    }
    // Fallback: compute from the same tick state as the progress meter.
    var count = views.filter((_, i) => {
      var step = ladder(readProgress())[i];
      return step && step.complete === true;
    }).length;
    el.textContent = count + ' of ' + views.length + ' — ' + (views.length > 0 ? Math.round(count / views.length * 100) : 0) + '%';
    bar.style.width = (views.length > 0 ? (count / views.length * 100) : 0) + '%';
  }

  function refresh() {
    const state = readProgress();
    const event = target();
    const days = event && Math.round((Date.parse(event.date) - Date.parse(today())) / 86400000);
    byId('prep-name').textContent = event ? event.title : 'More tournaments to come';
    byId('prep-date').textContent = event ? dateLabel(event) : '';
    byId('prep-days').textContent = !event ? '' : days <= 0 ? 'Today' : days === 1 ? '1 day left' : days + ' days left';
    const steps = ladder(state);
    const count = steps.filter(step => step.complete === true).length;
    refreshReadiness(); // wire the % display to shared reader (same tick state as progress meter)
    var openChapters = new Map();
    for (const [chapter, enable] of mapLinks) { if (count === steps.length || openChapters.has(chapter)) openChapters.set(chapter, true); }
    for (const chapter of chapters) openChapters.set(chapter, count === steps.length);
    for (const [chapter, enable] of mapLinks) enable(openChapters.get(chapter));
    if (count === steps.length) themes.href = themesUrl;
    else themes.removeAttribute('href');
    themes.setAttribute('aria-disabled', String(count !== steps.length));
    byId('prep-meter').max = views.length;
    byId('prep-meter').value = count;
    byId('prep-count').textContent = count + ' of ' + views.length + ' takeaways ready';

    const strip = byId('mastered-history');
    strip.replaceChildren();
    const past = Object.values(state.history).filter(entry =>
      entry.date <= today() && entry.date !== event?.date && Object.keys(entry.items).length);
    for (const entry of past.sort((a,b) => b.date.localeCompare(a.date))) {
      const record = add(strip, 'div', '', 'prep-record');
      add(record, 'strong', entry.title);
      add(record, 'small', dateLabel(entry));
      for (const title of Object.values(entry.items)) add(record, 'span', title);
    }
    if (!past.length) strip.textContent = 'My finished takeaways appear here after each tournament.';
  }

  window.addEventListener('storage', e => { if (!e.key || e.key === storageKey) refresh(); });
  window.addEventListener('pageshow', refresh);
  document.addEventListener('visibilitychange', refresh);
  // Known finish times and midnight in Chicago fall on the hour.
  function onHour() {
    refresh();
    setTimeout(onHour, 3600000 - Date.now() % 3600000);
  }
  onHour();
})();
