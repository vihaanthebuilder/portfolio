/* ——— Integrated side chat (Dec 29, 2026) ———
   The floating Harry button opens a slide-in panel rendered natively by
   this script — no iframe, no popup window. The panel talks straight to
   the home chat bridge (the same bridge that serves the standalone chat
   page and the Desk):
       GET  /api/history        POST /api/chat
       POST /api/new-chat       GET  /api/build-requests
       GET  /api/lights
   The bridge lives on the home network over plain HTTP. Chrome lets
   this HTTPS page call it once the browser's Local Network Access
   permission for vihaanadhikari.com is granted (Chrome asks once, the
   first time the panel reaches out — tap Allow). Tested in Chrome 159
   on the Studio, Dec 29, 2026: with the permission granted, history,
   chat POSTs and the lights API all answer from inside this page.
   Away from home (or if the permission is denied) the panel shows a
   friendly "works at home" state instead of an error. */
(() => {
  const btn = document.getElementById('goku-chat-btn');
  if (!btn) return;

  const BASES = [
    'http://AIs-Mac-Studio.local:8377',
    'http://192.168.4.57:8377'
  ];
  const AVATAR = 'assets/harry-avatar.webp';
  const GREETING = "Hi Vihaan! 🪄 I am Harry Potter, your wizard coach. Tap a big button above — chess, spelling, or a build request — or type me a message!";
  const PAGE_NAMES = {
    '/': 'the home page', '/index.html': 'the home page', '': 'the home page',
    '/hub/': 'the Practice Hub', '/chess-lab/': 'the Chess Lab page',
    '/math-kangaroo/': 'the Math page', '/spelling-bee/': 'the Spelling Bee page',
    '/watch/': 'the Watch page', '/leaderboard/': 'the Leaderboard page',
    '/wrapped/': 'the Wrapped page', '/calendar/': 'the Calendar page',
    '/leaderboard': 'the Leaderboard page', '/wrapped': 'the Wrapped page'
  };
  const currentPage = location.pathname;
  const pageName = p => PAGE_NAMES[p] || ('this page (' + p + ')');

  /* ---------- panel DOM ---------- */
  const panel = document.createElement('aside');
  panel.id = 'scp-panel';
  panel.setAttribute('role', 'dialog');
  panel.setAttribute('aria-label', 'Chat with Harry Potter');
  panel.setAttribute('aria-hidden', 'true');
  panel.innerHTML = `
    <div class="scp-top">
      <div class="scp-idrow">
        <img class="scp-avatar" src="${AVATAR}" alt="Harry Potter">
        <div class="scp-idtext">
          <h2>💬 Chat with Harry Potter</h2>
          <p class="scp-status">🟢 Online at home · Your coach is here. Ask me anything!</p>
        </div>
        <button class="scp-x" id="scp-close" type="button" aria-label="Close chat">✕</button>
      </div>
      <div class="scp-headbtns">
        <button class="scp-hbtn" id="scp-new" type="button">🆕 New chat</button>
        <button class="scp-hbtn" id="scp-build" type="button">🛠 Ask Harry Potter to build or fix</button>
        <button class="scp-hbtn" id="scp-list" type="button">🧾 My workshop list</button>
      </div>
      <div id="scp-buildbar">🛠 <b>Build mode is ON!</b> You are looking at <b id="scp-buildpage"></b>. Tell me what to build or fix on your website — or tap the 🛠 button again to turn it off.</div>
      <div id="scp-workshop">
        <h3>🧾 My workshop list</h3>
        <div id="scp-reqlist"></div>
        <button class="scp-hbtn" id="scp-closelist" type="button">⬅ Back to chat</button>
      </div>
    </div>
    <div id="scp-msgs" aria-live="polite"></div>
    <div id="scp-away">
      <div class="scp-away-emoji">🏠</div>
      <p>Chat only works at home, on our own network.</p>
      <p class="scp-away-sub">If Chrome pops up a question about reaching other devices on your local network, tap <b>Allow</b> — that is how this page talks to Harry at home. Then tap Try again!</p>
      <button id="scp-retry" type="button">🔄 Try again</button>
    </div>
    <div class="scp-chips" id="scp-chips">
      <button class="scp-chip" id="scp-chip-music" type="button" aria-expanded="false">🎵 Music</button>
      <button class="scp-chip" id="scp-chip-lights" type="button" aria-expanded="false">💡 Lights</button>
    </div>
    <div class="scp-picker" id="scp-music" role="group" aria-label="Pick a song">
      <div class="scp-mp-head">
        <span class="scp-mp-title">🎵 Pick a song — Vihaan's Vinyl</span>
        <button class="scp-mp-close" id="scp-music-close" type="button" aria-label="Close music picker">✕</button>
      </div>
      <div id="scp-tracklist"></div>
      <div class="scp-mp-section">🏆 Tournament Calm</div>
      <div id="scp-tracklist-calm"></div>
      <div class="scp-mp-controls">
        <button class="scp-chip" id="scp-mp-pause" type="button">⏸ Pause</button>
        <button class="scp-chip" id="scp-mp-resume" type="button">▶️ Resume</button>
        <button class="scp-chip" id="scp-mp-next" type="button">⏭ Next song</button>
      </div>
    </div>
    <div class="scp-picker" id="scp-lights" role="group" aria-label="Office lights">
      <div class="scp-mp-head">
        <span class="scp-mp-title">💡 Office lights</span>
        <button class="scp-mp-close" id="scp-lights-close" type="button" aria-label="Close lights panel">✕</button>
      </div>
      <div class="scp-lp-sub">Tap to ask Harry — try saying it like this:</div>
      <div id="scp-lightideas"></div>
      <div id="scp-lightrows"></div>
    </div>
    <form class="scp-sendform" id="scp-form">
      <div class="scp-composer">
        <textarea id="scp-text" rows="1" placeholder="Type your message…" autocomplete="off"></textarea>
        <button class="scp-sendbtn" type="submit" aria-label="Send" title="Send">➤</button>
      </div>
      <div class="scp-questions">
        <button class="scp-chip" id="scp-chip-chess" type="button">♟️ Analyze today's chess games and find improvement patterns</button>
        <button class="scp-chip" id="scp-chip-spell" type="button">🐝 Spelling bee practice — give me 5 words</button>
      </div>
    </form>
    <p class="scp-note">🏠 This chat works at home, on our own network.</p>`;
  document.body.appendChild(panel);

  const $ = id => panel.querySelector('#' + id);
  const msgsEl = $('scp-msgs');
  const awayEl = $('scp-away');
  const ta = $('scp-text');
  const history = [];
  let buildMode = false;
  let base = null;          // working bridge base URL, once proven
  let connected = false;    // thread loaded at least once
  let connecting = null;    // in-flight connect promise

  /* ---------- bridge plumbing ---------- */
  function fetchWithTimeout(url, opts, ms) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    return fetch(url, Object.assign({}, opts, { signal: ctl.signal }))
      .finally(() => clearTimeout(t));
  }
  async function api(path, opts) {
    opts = opts || {};
    const timeout = opts.method === 'POST' ? 120000 : 6000;
    if (base) return fetchWithTimeout(base + path, opts, timeout);
    let lastErr = null;
    for (const b of BASES) {
      try {
        const r = await fetchWithTimeout(b + path, opts, 5000);
        base = b;
        return r;
      } catch (e) { lastErr = e; }
    }
    throw lastErr || new Error('unreachable');
  }
  function showAway(show) {
    awayEl.classList.toggle('scp-show', show);
    msgsEl.style.display = show ? 'none' : '';
    $('scp-chips').style.display = show ? 'none' : '';
    $('scp-form').style.display = show ? 'none' : '';
  }

  /* ---------- messages (mirrors the Studio chat page) ---------- */
  function addMsg(who, text, isMe) {
    const d = document.createElement('div');
    d.className = 'scp-msg ' + (isMe ? 'scp-me' : 'scp-harry');
    const w = document.createElement('div'); w.className = 'scp-who'; w.textContent = who;
    const t = document.createElement('div'); t.className = 'scp-txt'; t.textContent = text;
    d.appendChild(w); d.appendChild(t);
    if (!isMe) {
      const row = document.createElement('div'); row.className = 'scp-row';
      const img = document.createElement('img'); img.className = 'scp-av'; img.src = AVATAR; img.alt = 'Harry Potter';
      row.appendChild(img); row.appendChild(d);
      msgsEl.appendChild(row);
      row.scrollIntoView({ behavior: 'smooth', block: 'end' });
      return d;
    }
    msgsEl.appendChild(d);
    d.scrollIntoView({ behavior: 'smooth', block: 'end' });
    return d;
  }

  async function connect() {
    if (connected) { showAway(false); return true; }
    if (connecting) return connecting;
    connecting = (async () => {
      try {
        const r = await api('/api/history');
        const data = await r.json();
        const saved = (data && data.messages) || [];
        msgsEl.innerHTML = '';
        history.length = 0;
        if (saved.length) {
          for (const m of saved) {
            if (m.role === 'user') addMsg('Vihaan', m.content, true);
            else addMsg('Harry Potter', m.content, false);
            history.push({ role: m.role, content: m.content });
          }
        } else {
          addMsg('Harry Potter', GREETING, false);
        }
        connected = true;
        showAway(false);
        return true;
      } catch (e) {
        showAway(true);
        return false;
      } finally { connecting = null; }
    })();
    return connecting;
  }

  async function send(text) {
    text = (text || '').trim(); if (!text) return;
    if (!connected) { const ok = await connect(); if (!ok) return; }
    addMsg('Vihaan', text, true);
    const wait = addMsg('Harry Potter', 'Harry is thinking… 🪄', false);
    try {
      const guide = window.harryCalendarReply(text);
      if (guide) {
        // A tab may have moved off the home network since it first connected.
        const home = await api('/api/history', { cache: 'no-store' });
        if (!home.ok) throw new Error('Home bridge unavailable');
        const out = wait.querySelector('.scp-txt');
        out.replaceChildren();
        for (const part of guide.split(/(https:\/\/lichess\.org\/[\w/-]+)/)) {
          if (!part.startsWith('https://lichess.org/')) { out.append(part); continue; }
          const link = document.createElement('a');
          link.href = part;
          link.textContent = part;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          out.append(link);
        }
        wait.scrollIntoView({block:'nearest'});
        return;
      }
      history.push({ role: 'user', content: text });
      const r = await api('/api/chat', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, history: history.slice(-8),
                               buildMode: buildMode, page: currentPage })
      });
      const data = await r.json();
      const reply = data.reply || 'Hmm, I have no words. Try again!';
      wait.querySelector('.scp-txt').textContent = reply;
      history.push({ role: 'assistant', content: reply });
      if (data.exitBuild) setBuildMode(false);
    } catch (e) {
      base = null;
      wait.querySelector('.scp-txt').textContent =
        'I cannot reach my brain right now. Check we are at home and try again!';
    }
  }

  /* ---------- build mode + workshop ---------- */
  function setBuildMode(on) {
    buildMode = on;
    $('scp-build').classList.toggle('scp-on', on);
    $('scp-buildbar').classList.toggle('scp-show', on);
    $('scp-buildpage').textContent = pageName(currentPage);
  }
  $('scp-build').addEventListener('click', () => setBuildMode(!buildMode));

  const STATUS_LABELS = { waiting: '⏳ Waiting', building: '🔨 Building…',
    ready: '👀 Ready for Papa to see', live: '✅ Live on your website!' };
  async function showWorkshop() {
    const ws = $('scp-workshop');
    const list = $('scp-reqlist');
    ws.classList.add('scp-show');
    list.innerHTML = '<p>Loading…</p>';
    try {
      const r = await api('/api/build-requests');
      const data = await r.json();
      const reqs = (data && data.requests) || [];
      if (!reqs.length) {
        list.innerHTML = '<p>No build requests yet. Tap the 🛠 button and tell Harry Potter what to build!</p>';
        return;
      }
      list.innerHTML = '';
      for (const q of reqs.slice().reverse()) {
        const d = document.createElement('div'); d.className = 'scp-req';
        const what = document.createElement('div'); what.className = 'scp-what'; what.textContent = q.request;
        const meta = document.createElement('div'); meta.className = 'scp-meta';
        meta.textContent = 'On: ' + pageName(q.pageContext || '') + ' · ' + (q.ts || '').replace('T', ' ').slice(0, 16);
        const st = document.createElement('span'); st.className = 'scp-rstatus ' + (q.status || 'waiting');
        st.textContent = STATUS_LABELS[q.status] || q.status;
        d.appendChild(what); d.appendChild(meta); d.appendChild(st);
        list.appendChild(d);
      }
    } catch (e) {
      list.innerHTML = '<p>I cannot load your list right now. Are we at home?</p>';
    }
  }
  $('scp-list').addEventListener('click', showWorkshop);
  $('scp-closelist').addEventListener('click', () =>
    $('scp-workshop').classList.remove('scp-show'));

  /* ---------- composer ---------- */
  function autoGrow() {
    ta.style.height = 'auto';
    ta.style.height = Math.min(ta.scrollHeight, 110) + 'px';
  }
  ta.addEventListener('input', autoGrow);
  ta.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      $('scp-form').requestSubmit();
    }
  });
  $('scp-form').addEventListener('submit', e => {
    e.preventDefault();
    send(ta.value); ta.value = ''; autoGrow();
  });

  /* ---------- chips ---------- */
  $('scp-chip-chess').onclick = () => send("Analyze today's chess games and find improvement patterns");
  $('scp-chip-spell').onclick = () => send("Spelling bee practice — give me 5 words");

  /* ---------- music picker (same songs as the Studio chat page) ---------- */
  const TRACKS = [
    ["CAN'T STOP THE FEELING!", "Trolls"],
    ["Try Everything", "Shakira"],
    ["A Million Dreams", "The Greatest Showman"],
    ["Roar", "Katy Perry"],
    ["Happy", "Pharrell Williams"],
    ["Best Day Of My Life", "American Authors"],
    ["Count on Me", "Bruno Mars"],
    ["You've Got a Friend in Me", "Randy Newman"]
  ];
  const TRACKS_CALM = [
    ["Nuvole Bianche", "Ludovico Einaudi"],
    ["Experience", "Ludovico Einaudi"],
    ["Clair de Lune", "Debussy"],
    ["Gymnopédie No. 1", "Erik Satie"],
    ["Nocturne Op. 9 No. 2", "Chopin"],
    ["Weightless", "Marconi Union"],
    ["An Ending (Ascent)", "Brian Eno"],
    ["Near Light", "Ólafur Arnalds"],
    ["Says", "Nils Frahm"],
    ["Canon in D", "Pachelbel"]
  ];
  const musicEl = $('scp-music'), lightsEl = $('scp-lights');
  function addTrackRows(el, tracks, icon) {
    for (const [title, artist] of tracks) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'scp-track';
      const t = document.createElement('span'); t.textContent = icon + ' ' + title + ' — ';
      const a = document.createElement('span'); a.className = 'scp-t-artist'; a.textContent = artist;
      b.appendChild(t); b.appendChild(a);
      b.onclick = () => { setMusic(false); send('play ' + title); };
      el.appendChild(b);
    }
  }
  addTrackRows($('scp-tracklist'), TRACKS, '🎵');
  addTrackRows($('scp-tracklist-calm'), TRACKS_CALM, '🏆');
  function setMusic(open) {
    musicEl.classList.toggle('scp-show', open);
    $('scp-chip-music').setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) setLights(false);
  }
  function setLights(open) {
    lightsEl.classList.toggle('scp-show', open);
    $('scp-chip-lights').setAttribute('aria-expanded', open ? 'true' : 'false');
    if (open) { setMusic(false); loadLightRows(); }
  }
  $('scp-chip-music').addEventListener('click', () =>
    setMusic(!musicEl.classList.contains('scp-show')));
  $('scp-music-close').addEventListener('click', () => setMusic(false));
  $('scp-mp-pause').onclick = () => { setMusic(false); send('pause'); };
  $('scp-mp-resume').onclick = () => { setMusic(false); send('resume'); };
  $('scp-mp-next').onclick = () => { setMusic(false); send('next song'); };

  /* ---------- lights panel (same behaviour as the Studio chat page) ---------- */
  const LIGHT_IDEAS = ['Make my desk light blue', 'Make my desk light warm',
    'Make my desk light purple', 'Dim my desk light', 'Switch off my desk light'];
  const lightIdeasEl = $('scp-lightideas');
  LIGHT_IDEAS.forEach((phrase, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'scp-chip';
    b.textContent = (i === 0 ? '💡 ' : '') + phrase;
    b.onclick = () => { setLights(false); send(phrase); };
    lightIdeasEl.appendChild(b);
  });
  const LIGHT_COLORS = [['red', '#ff0000'], ['orange', '#ff8c00'], ['yellow', '#ffc800'],
    ['green', '#00c800'], ['blue', '#003cff'], ['purple', '#9600ff'], ['pink', '#ff50a0'],
    ['white', '#ffffff'], ['warm', '#ffaa3c']];
  async function loadLightRows() {
    const el = $('scp-lightrows');
    el.innerHTML = '<p class="scp-lp-note">Asking the lights…</p>';
    try {
      const r = await api('/api/lights');
      const data = await r.json();
      el.innerHTML = '';
      for (const L of (data.lights || [])) el.appendChild(lightRow(L));
      if (!data.configured) {
        const p = document.createElement('p'); p.className = 'scp-lp-note';
        p.textContent = '🔌 Papa needs to connect the lights first — then these buttons wake up!';
        el.appendChild(p);
      }
    } catch (e) {
      el.innerHTML = '<p class="scp-lp-note">I cannot reach the lights right now. Are we at home?</p>';
    }
  }
  function lightRow(L) {
    const d = document.createElement('div'); d.className = 'scp-lrow';
    const head = document.createElement('div'); head.className = 'scp-lrow-head';
    const name = document.createElement('span'); name.className = 'scp-lrow-name';
    name.textContent = '💡 ' + L.label;
    const st = document.createElement('span'); st.className = 'scp-lrow-state';
    if (!L.connected) st.textContent = '🔌 Not connected yet';
    else if (L.state) st.textContent = L.state.on ? ('On · ' + (L.state.colorName || '') + ' · ' + L.state.brightness + '%') : 'Off';
    head.appendChild(name); head.appendChild(st);
    d.appendChild(head);
    if (L.connected) {
      const btns = document.createElement('div'); btns.className = 'scp-lrow-btns';
      const on = document.createElement('button'); on.type = 'button'; on.className = 'scp-chip';
      on.textContent = '⏻ Turn on';
      on.onclick = () => { setLights(false); send('turn on the ' + L.label.toLowerCase()); };
      const off = document.createElement('button'); off.type = 'button'; off.className = 'scp-chip';
      off.textContent = '⏻ Turn off';
      off.onclick = () => { setLights(false); send('turn off the ' + L.label.toLowerCase()); };
      btns.appendChild(on); btns.appendChild(off);
      d.appendChild(btns);
      const dots = document.createElement('div'); dots.className = 'scp-ldots';
      for (const [cname, hex] of LIGHT_COLORS) {
        const dot = document.createElement('button');
        dot.type = 'button'; dot.className = 'scp-cdot'; dot.title = cname;
        dot.style.background = hex;
        dot.setAttribute('aria-label', L.label + ' ' + cname);
        dot.onclick = () => { setLights(false); send('make the ' + L.label.toLowerCase() + ' ' + cname); };
        dots.appendChild(dot);
      }
      d.appendChild(dots);
    } else {
      const p = document.createElement('p'); p.className = 'scp-lp-note';
      p.textContent = 'This light is not connected to Harry yet — Papa can add it later!';
      d.appendChild(p);
    }
    return d;
  }
  $('scp-chip-lights').addEventListener('click', () =>
    setLights(!lightsEl.classList.contains('scp-show')));
  $('scp-lights-close').addEventListener('click', () => setLights(false));

  /* ---------- new chat ---------- */
  $('scp-new').addEventListener('click', async () => {
    if (!confirm('Start a new chat? This chat will be saved, not deleted.')) return;
    try { await api('/api/new-chat', { method: 'POST' }); } catch (e) {}
    msgsEl.innerHTML = '';
    history.length = 0;
    connected = true;
    showAway(false);
    addMsg('Harry Potter', GREETING, false);
  });

  /* ---------- open / close ---------- */
  let open = false;
  function setOpen(o) {
    open = o;
    panel.classList.toggle('scp-open', o);
    panel.setAttribute('aria-hidden', String(!o));
    btn.setAttribute('aria-expanded', String(o));
    btn.setAttribute('aria-controls', 'scp-panel');
    if (o) {
      connect();
      if (window.matchMedia('(pointer:fine)').matches) {
        setTimeout(() => ta.focus(), 340);
      }
    }
  }
  btn.addEventListener('click', () => setOpen(!open));
  $('scp-close').addEventListener('click', () => { setOpen(false); btn.focus(); });
  $('scp-retry').addEventListener('click', () => { base = null; connect(); });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && open) { setOpen(false); btn.focus(); }
  });

  /* ---------- item 7: quiet Tournament Calm autostart (Dec 29, 2026) ----------
     Once per browser session, if the home bridge answers, ask it to
     start Tournament Calm on the Studio (the Marshall). The bridge
     itself refuses to interrupt anything already playing or cued.
     Off-home the probe simply never gets an answer: nothing happens,
     nothing shows, no error anywhere. The chat's pause intent is the
     standing way to stop it. */
  try {
    if (!sessionStorage.getItem('scp-autostart-calm')) {
      sessionStorage.setItem('scp-autostart-calm', '1');
      api('/spotify/now-playing')
        .then(() => api('/api/autostart-calm', { method: 'POST' }))
        .catch(() => { /* not at home - stay silent */ });
    }
  } catch (e) { /* sessionStorage unavailable - skip quietly */ }
})();
