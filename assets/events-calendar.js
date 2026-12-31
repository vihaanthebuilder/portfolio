// Shared by /calendar/ and /hub/. Central dates, shared class rules and event details.
(() => {
  const root = document.getElementById('events-calendar');
  function arena(date, title, when, url, finishCT) {
    return {
      date, title, when, url, finishCT,
      where: 'Online on Lichess · Standard chess · Rated classical · 20+10',
      badge: 'Open — can join',
      kind: 'plan',
      description: 'I can play! As vihaan_67, I’ve already played the 5 rated classical games I need. I can join, pause or leave anytime and play as many games as I like!',
      action: url.endsWith('/tournament') ? 'Find it on Lichess ↗' : 'View arena ↗'
    };
  }

  function dmv(weekday, title, when, control) {
    return {
      weekdays: [weekday], title: '♟️ DMV ' + title, when,
      where: 'DMV Chess · Online on Lichess · ' + control,
      badge: 'Not entered — Papa registers via DMV', kind: 'wait', registration: 'DMV',
      description: 'Paid event. Papa registers and pays through DMV Chess.'
    };
  }

  const events = [
    dmv(3, 'Open Action', '5:00 PM CT', '3 rounds · G/25+5'),
    dmv(4, 'Open Rapid', '5:00 PM CT', '4 rounds · G/10+2'),
    dmv(6, 'Scholastic (kids only)', '1:00 PM CT', '4 rounds · G/25+5'),
    dmv(0, 'Open Action', '1:00 PM CT', '4 rounds · G/30+5'),
    {
      weekdays: [1, 3],
      title: "♟️ UpStep Chess Class",
      when: "5:30–6:30 PM CT",
      where: "Online with Coach WFM Jishitha D",
      badge: "Weekly class",
      kind: "weekly",
      description: "My chess training every week — openings, tactics and tournament practice with my coach."
    },
    {
      weekdays: [2],
      title: "🇮🇳 Hindi Class (Upcademy)",
      when: "6:30–7:00 PM CT",
      where: "Zoom · Paid through Jan 16, 2027",
      badge: "Weekly class",
      kind: "weekly",
      description: "Hindi class with Ms Ankita — 30 minutes of Hindi practice."
    },
    {
      date: "2026-12-23",
      title: "♟️ December Action Showdown",
      when: "5:00–8:00 PM CT",
      where: "Online chess on Lichess — play from home",
      badge: "Result",
      kind: "past",
      description: "A big online tournament to finish the year. I played 3 games.",
      performance: 1459, score: "1/3"
    },
    {
      date: "2026-12-30", finishCT: 20,
      title: "♟️ DMV Year-End Action Tournament",
      when: "5:00–8:00 PM CT",
      where: "Online chess on Lichess — play from home",
      badge: "Registered",
      kind: "reg", registration: "DMV",
      description: "A big online chess tournament to finish the year. I'm already entered — time to play!",
      performance: 1463, score: "1/3"
    },
    arena("2027-01-01", "♟️ Monthly Classical Arena", "11:00 AM–5:00 PM CT (6 hours)", "https://lichess.org/tournament/5VKo2BtQ", 17),
    {
      date: "2027-01-02", title: "♟️ New Year's Scholastic", when: "1:00 PM CT",
      where: "DMV Chess · Online on Lichess · 25+5 Swiss · K-5 and K-12",
      badge: "Not entered — Papa registers via DMV", kind: "wait", registration: "DMV",
      description: "K-5 fits my grade. Papa registers and pays through DMV Chess."
    },
    {
      date: "2027-01-03", title: "♟️ January Action Swiss", when: "1:00 PM CT",
      where: "DMV Chess · Online on Lichess · 30+5 Swiss · U1300 and OPEN",
      badge: "Not entered — Papa registers via DMV", kind: "wait", registration: "DMV",
      description: "U1300 and OPEN are rating sections. Papa checks which fits and registers and pays through DMV Chess."
    },
    arena("2027-01-08", "♟️ Classical Shield Arena", "10:00 AM–8:00 PM CT (10 hours)", "https://lichess.org/tournament/LzVIxteq", 20),
    {
      date: "2027-01-16", end: "2027-01-17",
      title: "🌍 OKC Winter FIDE Open",
      when: "Jan 16–17 · Time to come",
      where: "In person · Oklahoma City, OK",
      badge: "Not entered",
      kind: "wait",
      description: "A real international chess tournament — my first chance to earn a FIDE rating!"
    },
    {
      date: "2027-01-23",
      title: "♟️ Deer Creek K-12 Open",
      when: "Time to come",
      where: "In person · Edmond, OK",
      badge: "Not entered",
      kind: "wait",
      description: "A chess tournament just for school kids in Oklahoma."
    },
    arena("2027-01-29", "♟️ Monthly Classical Arena", "11:00 AM–5:00 PM CT (6 hours)", "https://lichess.org/tournament", 17),
    {
      weekdays: [4], month: "2027-01",
      title: "🧱 LEGO League Explore Team",
      when: "5:00–7:00 PM CT",
      where: "TechnoBotics",
      badge: "Not confirmed yet",
      kind: "wait",
      description: "Build and code LEGO creations with a team. We are waiting for TechnoBotics to reply — fingers crossed!"
    },
    {
      date: "2027-02-27",
      title: "♟️ Jenks K-12 Open",
      when: "Time to come",
      where: "In person · Tulsa, OK",
      badge: "Planned",
      kind: "plan",
      description: "Another school-kids chess tournament — more games, more trophies to chase!"
    },
    {
      date: "2027-03-18", contest: "math",
      title: "🦘 Math Kangaroo",
      when: "5:00–6:15 PM CT",
      where: "APLUS NWA, 106 SE Executive Dr, Bentonville",
      badge: "Registered",
      kind: "reg",
      description: "A famous maths contest: 24 fun puzzle questions in 75 minutes. Train with my practice tests first!",
      url: "../math-kangaroo/",
      action: "🦘 Practice here"
    },
    arena("2027-05-14", "♟️ Yearly Classical Arena", "12:00 PM–10:00 PM CT (10 hours)", "https://lichess.org/tournament/lOMMi3oc", 22),
  ];

  function add(parent, tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    if (text) node.textContent = text;
    parent.appendChild(node);
    return node;
  }

  // Use CT to choose today, then UTC arithmetic for date-only values across DST.
  const central = new Intl.DateTimeFormat('sv-SE', {timeZone: 'America/Chicago'});
  const today = () => central.format(new Date());
  const label = (date, options) => date.toLocaleDateString('en-US', {timeZone: 'UTC', ...options});
  const dateKey = date => date.toISOString().slice(0, 10);
  function itemsFor(date) {
    const key = dateKey(date);
    // A named DMV tournament replaces its weekly slot on that date.
    const namedDMV = events.some(e => e.date === key && e.registration === 'DMV');
    return events.filter(event => event.weekdays
      ? !(namedDMV && event.registration === 'DMV') &&
        event.weekdays.includes(date.getUTCDay()) && (!event.month || key.startsWith(event.month))
      : event.date <= key && key <= (event.end || event.date));
  }

  // Harry uses the same entries even on pages without a month grid.
  const teams = [
    { name: 'DMV Chess', aliases: ['DMV'], note: 'Ask Papa to register and pay for DMV events.' },
    { name: 'Lichess Swiss', url: 'https://lichess.org/team/lichess-swiss', note: 'It’s open. No approval needed.' }
  ];
  window.vihaanCalendar = { events, teams, today, label, itemsFor, dateKey };
  const chapters = [
    ['Piece Checkmates I', 'checkmates/practicestnampiececheckmatesi/BJy6fEDf'],
    ['Checkmate Patterns I', 'checkmates/practicestnamcheckmatepatternsi/fE4k21MW'],
    ['Checkmate Patterns II', 'checkmates/practicestnamcheckmatepatternsii/8yadFPpU'],
    ['Checkmate Patterns III', 'checkmates/practicestnamcheckmatepatternsiii/PDkQDt6u'],
    ['Checkmate Patterns IV', 'checkmates/practicestnamcheckmatepatternsiv/96Lij7wH'],
    ['Piece Checkmates II', 'checkmates/practicestnampiececheckmatesii/Rg2cMBZ6'],
    ['Knight & Bishop Mate', 'checkmates/practicestnamknightandbishopmate/ByhlXnmM'],
    ['The Pin', 'fundamental-tactics/practicestnamthepin/9ogFv8Ac'],
    ['The Skewer', 'fundamental-tactics/practicestnamtheskewer/tuoBxVE5'],
    ['The Fork', 'fundamental-tactics/practicestnamthefork/Qj281y1p'],
    ['Discovered Attacks', 'fundamental-tactics/practicestnamdiscoveredattacks/MnsJEWnI'],
    ['Double Check', 'fundamental-tactics/practicestnamdoublecheck/RUQASaZm'],
    ['Overloaded Pieces', 'fundamental-tactics/practicestnamoverloadedpieces/o734CNqp'],
    ['Zwischenzug', 'fundamental-tactics/practicestnamzwischenzug/ITWY4GN2'],
    ['X-Ray', 'fundamental-tactics/practicestnamxray/lyVYjhPG'],
    ['Zugzwang', 'advanced-tactics/practicestnamzugzwang/9cKgYrHb'],
    ['Interference', 'advanced-tactics/practicestnaminterference/g1fxVZu9'],
    ['Greek Gift', 'advanced-tactics/practicestnamgreekgift/s5pLU7Of'],
    ['Deflection', 'advanced-tactics/practicestnamdeflection/kdKpaYLW'],
    ['Attraction', 'advanced-tactics/practicestnamattraction/jOZejFWk'],
    ['Underpromotion', 'advanced-tactics/practicestnamunderpromotion/49fDW0wP'],
    ['Desperado', 'advanced-tactics/practicestnamdesperado/0YcGiH4Y'],
    ['Counter Check', 'advanced-tactics/practicestnamcountercheck/CgjKPvxQ'],
    ['Undermining', 'advanced-tactics/practicestnamundermining/udx042D6'],
    ['Clearance', 'advanced-tactics/practicestnamclearance/Grmtwuft'],
    ['Key Squares', 'pawn-endgames/practicestnamkeysquares/xebrDvFe'],
    ['Opposition', 'pawn-endgames/practicestnamopposition/A4ujYOer'],
    ['7th-Rank Rook Pawn', 'pawn-endgames/practicestnam7thrankrookpawn/pt20yRkT'],
    ['7th-Rank Rook Pawn', 'rook-endgames/practicestnam7thrankrookpawn/MkDViieT'],
    ['Basic Rook Endgames', 'rook-endgames/practicestnambasicrookendgames/pqUSUw8Y'],
    ['Intermediate Rook Endings', 'rook-endgames/practicestnamintermediaterookendings/heQDnvq7'],
    ['Practical Rook Endings', 'rook-endgames/practicestnampracticalrookendings/wS23j5Tm'],
  ].map(([title, path]) => ({
    title, section: path.split('/')[0], url: 'https://lichess.org/practice/' + path
  }));
  const themeNames = {
    mateIn1: 'Mate in 1',
    mateIn2: 'Mate in 2',
    backRankMate: 'Back rank mate',
    fork: 'Fork',
    attackingF2F7: 'Attacking f2 or f7',
    trappedPiece: 'Trapped piece',
    discoveredAttack: 'Discovered attack',
    discoveredCheck: 'Discovered check',
    pin: 'Pin',
    skewer: 'Skewer',
    xRayAttack: 'X-Ray attack',
    doubleCheck: 'Double check',
    intermezzo: 'Intermezzo',
    deflection: 'Deflection',
    capturingDefender: 'Capture the defender',
    hangingPiece: 'Hanging piece',
    long: 'Long',
    veryLong: 'Very long',
    defensiveMove: 'Defensive move',
    exposedKing: 'Exposed king',
    sacrifice: 'Sacrifice',
    advancedPawn: 'Advanced pawn',
    mateIn3: 'Mate in 3',
    smotheredMate: 'Smothered mate',
    hookMate: 'Hook mate',
    rookEndgame: 'Rook endgame',
    pawnEndgame: 'Pawn endgame',
    endgame: 'Endgame',
  };
  // Append post-tournament cards at the END of this array. Keep IDs stable across edits and reordering.
  const takeaways = [
    {
      id: 'mate', title: "See the mate coming",
      lesson: "Two games tonight ended with you getting checkmated. Learn to SEE the mate before it lands.",
      themes: ["mateIn1","mateIn2","backRankMate"], chapters: ["Checkmate Patterns I"]
    },
    {
      id: 'knight', title: "Knight tricks + don't grab",
      lesson: "Knight tricks like the Fried Liver live here. Spot them before they bite.",
      themes: ["fork","attackingF2F7","trappedPiece"], chapters: ["The Fork"]
    },
    {
      id: 'discovery', title: "Discovered attacks",
      lesson: "The shot you don't see coming is the one that gets you.",
      themes: ["discoveredAttack","discoveredCheck"], chapters: ["Discovered Attacks"]
    },
    {
      id: 'lines', title: "Line tactics",
      lesson: "A pinned piece cannot protect you. See pins both ways.",
      themes: ["pin","skewer","xRayAttack"], chapters: ["The Pin","The Skewer","X-Ray"]
    },
    {
      id: 'double', title: "Double check",
      lesson: "The strongest check of all. When it comes, your king MUST move.",
      themes: ["doubleCheck"], chapters: ["Double Check"]
    },
    {
      id: 'between', title: "The in-between move",
      lesson: "The sneaky in-between move — the reply that surprises you after your move.",
      themes: ["intermezzo"], chapters: ["Zwischenzug"]
    },
    {
      id: 'overload', title: "Overloaded defenders",
      lesson: "Tonight you grabbed a rook and your pieces could not cover everything. This chapter shows why.",
      themes: ["deflection","capturingDefender","hangingPiece"], chapters: ["Overloaded Pieces"]
    },
    {
      id: 'slow', title: "Slow down",
      lesson: "Checks–Captures–Threats before every move. Don’t move until you see the whole line — this is your clock training.",
      themes: ["long","veryLong"], chapters: []
    },
    {
      id: 'defend', title: "Defend first / guard the centre",
      lesson: "Papa’s rule — spot their threat and guard the centre before you attack.",
      themes: ["defensiveMove","exposedKing"], chapters: []
    },
    {
      id: 'fight', title: "When down, fight — don't trade everything",
      lesson: "Papa’s rule — keep your pieces working and look for a way back.",
      themes: ["sacrifice","advancedPawn"], chapters: ["Desperado"]
    },
    {
      id: 'finish', title: "Finish it — deliver mate",
      lesson: "You checkmated your opponent in Game 3 tonight. Make finishing a habit.",
      themes: ["mateIn2","mateIn3","smotheredMate","hookMate"], chapters: ["Piece Checkmates I"]
    },
    {
      id: 'endgame', title: "Endgames win long games",
      lesson: "Long games end with kings and pawns. This is how those points are won.",
      themes: ["rookEndgame","pawnEndgame","endgame"], chapters: ["Opposition","Key Squares","Basic Rook Endgames"]
    },
  ].map(card => ({
    ...card,
    puzzles: card.themes.map(key => ({title: themeNames[key], url: 'https://lichess.org/training/' + key})),
    chapters: card.chapters.map(name => chapters.find(ch => ch.title === name))
  }));

  const storageKey = 'vihaan-takeaways-v1';
  function readProgress() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (saved && saved.ticks && saved.history) return saved;
    } catch { /* No saved evidence. */ }
    return {ticks: {}, history: {}};
  }
  function requirements(card) {
    return card.chapters.length ? ['lesson', 'puzzles'] : ['puzzles'];
  }
  function done(card, state) {
    const ticks = state.ticks[card.id];
    if (!ticks) return null;
    return requirements(card).every(key => ticks[key] === true);
  }
  // Only a contiguous completed prefix counts. Keep prior work saved when
  // an earlier tick is corrected, but gate it until the gap is closed.
  function ladder(state) {
    let blocked = false;
    return takeaways.map(card => {
      const locked = blocked;
      const complete = locked ? null : done(card, state);
      const puzzlesOpen = !locked && (!card.chapters.length || state.ticks[card.id]?.lesson === true);
      if (complete !== true) blocked = true;
      return {card, locked, complete, puzzlesOpen};
    });
  }
  // Harry loads this file without the calendar or Hub DOM. Read fresh on every query.
  window.vihaanTakeaways = {
    read() {
      const state = readProgress();
      return ladder(state).map(({card, complete, puzzlesOpen}) => ({
        title: card.title, done: complete,
        puzzles: puzzlesOpen ? card.puzzles.map(({url}) => ({url})) : []
      }));
    }
  };

  if (document.getElementById('takeaway-list')) {
    window.vihaanCalendar.practice = {takeaways, chapters, storageKey, readProgress, requirements, ladder};
  }
  if (!root) return;

  const board = add(root, 'div', 'card calendar-board');
  const bar = add(board, 'div', 'calendar-bar');
  const previous = add(bar, 'button', 'step', '‹');
  previous.setAttribute('aria-label', 'Previous month');
  const heading = add(bar, 'h2', 'month');
  const next = add(bar, 'button', 'step', '›');
  next.setAttribute('aria-label', 'Next month');
  const grid = add(board, 'div', 'dates');
  const keyRow = add(board, 'div', 'calendar-key');
  add(keyRow, 'span', 'class-key', 'Class');
  add(keyRow, 'span', 'event-key', 'Event');
  const home = add(keyRow, 'button', 'today', 'Today');
  const swiss = add(board, 'p', 'ev-where', 'Lichess Swiss runs classical Swiss tournaments with no fixed weekly time. ');
  add(swiss, 'a', 'backlink', 'Check the Swiss page ↗').href = 'https://lichess.org/swiss';
  const details = add(root, 'div', 'day-details');
  details.setAttribute('aria-live', 'polite');

  function select(day, date, items) {
    grid.querySelector('[aria-pressed="true"]')?.setAttribute('aria-pressed', 'false');
    day.setAttribute('aria-pressed', 'true');
    details.replaceChildren();
    add(details, 'h3', 'day-title', label(date, {weekday:'long', month:'long', day:'numeric'}));
    if (!items.length) add(details, 'p', 'ev-where', 'Nothing planned for this day.');
    for (const event of items) {
      const card = add(details, 'div', 'card ev');
      card.dataset.date = dateKey(date);
      const header = add(card, 'div', 'ev-head');
      const info = add(header, 'div', '');
      add(info, 'p', 'ev-title', event.title);
      add(info, 'div', 'ev-when', event.when);
      add(info, 'div', 'ev-where', event.where);
      add(header, 'span', 'badge ' + event.kind, event.badge);
      add(card, 'p', 'ev-line', event.description);
      if (event.url) add(card, 'a', 'btn-practice', event.action).href = event.url;
    }
  }

  let month;
  function render(target) {
    const year = target.getUTCFullYear(), index = target.getUTCMonth();
    month = new Date(Date.UTC(year, index, 1));
    heading.textContent = label(month, {month:'long', year:'numeric'});
    grid.replaceChildren();
    for (const name of ['Su','Mo','Tu','We','Th','Fr','Sa']) add(grid, 'span', 'weekday', name);
    const current = today();
    const count = new Date(Date.UTC(year, index + 1, 0)).getUTCDate();
    for (let n = 1; n <= count; n++) {
      const date = new Date(Date.UTC(year, index, n));
      const items = itemsFor(date);
      const day = add(grid, 'button', 'day', String(n));
      day.dataset.date = dateKey(date);
      if (n === 1) day.style.gridColumnStart = month.getUTCDay() + 1;
      day.setAttribute('aria-pressed', 'false');
      if (day.dataset.date === current) day.setAttribute('aria-current', 'date');
      day.setAttribute('aria-label', [label(date, {dateStyle:'full'}), ...items.map(i => i.title)].join(', '));
      const dots = add(day, 'span', 'dots');
      for (const item of items) add(dots, 'i', item.weekdays && !item.registration ? 'class-dot' : 'event-dot');
      day.onclick = () => select(day, date, items);
      if (n === target.getUTCDate()) select(day, date, items);
    }
  }
  function move(delta) {
    const first = new Date(Date.UTC(month.getUTCFullYear(), month.getUTCMonth() + delta, 1));
    const prefix = dateKey(first).slice(0, 7);
    const event = events.find(e => e.date?.startsWith(prefix));
    render(new Date(today().startsWith(prefix) ? today() : event?.date || dateKey(first)));
  }
  previous.onclick = () => move(-1);
  next.onclick = () => move(1);
  home.onclick = () => render(new Date(today()));
  home.onclick();
})();
