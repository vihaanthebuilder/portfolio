// The calendar owns the events, lessons and shared completion rules used by Harry.
(() => {
  const {events, today, label, practice} = window.vihaanCalendar;
  const {takeaways, chapters, storageKey, readProgress, requirements, done} = practice;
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
    add(parent, 'a', item.title + ' ↗').href = item.url;
  }

  // Save only explicit changes. Following a link or loading a game never earns a tick.
  function change(card, key, checked) {
    const state = readProgress();
    const event = target();
    const marks = state.ticks[card.id] ||= {};
    marks[key] = checked;
    if (event) {
      // Only the active cycle is editable. Past achievements survive later unchecks.
      const cycle = state.history[event.date] ||= {title:event.title, date:event.date, items:{}};
      if (done(card, state)) cycle.items[card.id] = card.title;
      else delete cycle.items[card.id];
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      byId('prep-source').textContent = 'I couldn’t save this tick. Browser storage is unavailable.';
    }
    refresh();
  }

  const views = takeaways.map((card, index) => {
    const box = add(byId('takeaway-list'), 'article', '', 'card takeaway');
    const title = add(box, 'h3');
    add(title, 'span', String(index + 1));
    title.append(card.title);
    add(box, 'p', card.lesson);
    for (const [caption, links] of [['Practice it', card.puzzles], ['Learn it once', card.chapters]]) {
      if (!links.length) continue;
      add(box, 'h4', caption);
      const row = add(box, 'div', '', 'prep-links');
      links.forEach(item => link(row, item));
    }
    const checks = add(box, 'div', '', 'prep-checks');
    const controls = requirements(card).map(key => {
      const wrap = add(checks, 'label');
      const input = add(wrap, 'input');
      input.type = 'checkbox';
      const text = key === 'lesson' ? 'Lesson done' : '10 puzzles done';
      input.setAttribute('aria-label', card.title + ' — ' + text);
      const caption = add(wrap, 'span', text);
      const source = add(caption, 'small');
      input.addEventListener('change', () => change(card, key, input.checked));
      return {key, input, source};
    });
    return {card, box, controls};
  });

  const map = byId('prep-chapters');
  const sections = new Map();
  for (const chapter of chapters) {
    if (!sections.has(chapter.section)) {
      add(map, 'h3', chapter.section.replaceAll('-', ' '));
      sections.set(chapter.section, add(map, 'div', '', 'prep-links'));
    }
    link(sections.get(chapter.section), chapter);
  }

  function refresh() {
    const state = readProgress();
    const event = target();
    const days = event && Math.round((Date.parse(event.date) - Date.parse(today())) / 86400000);
    byId('prep-name').textContent = event ? event.title : 'More tournaments to come';
    byId('prep-date').textContent = event ? dateLabel(event) : '';
    byId('prep-days').textContent = !event ? '' : days <= 0 ? 'Today' : days === 1 ? '1 day left' : days + ' days left';
    let count = 0;
    for (const {card, box, controls} of views) {
      const ready = done(card, state) === true;
      if (ready) count++;
      box.classList.toggle('ready', ready);
      for (const {key, input, source} of controls) {
        input.checked = state.ticks[card.id]?.[key] === true;
        source.textContent = input.checked ? 'my tick' : '';
      }
    }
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
