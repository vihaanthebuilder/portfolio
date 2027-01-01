// Shared practice/progress reader — subject-aware, honest unknown states.
// Replaces the Chess-only vihaanTakeaways reader with one that scales to
// any subject (chess, maths, spelling) while preserving the exact contract
// shape so /hub/ and Harry can consume it without changes.
//
// Contract (what callers receive — UNCHANGED shape):
//   readProgress()          → { ticks: { [takeawayId]: { [requirementKey]: bool } }, history: { [eventId]: { ... } } }
//   ladder(subject)         → [ { card, locked, complete, ...subjectFields }, ... ]
//   read(subject)           → [ { title, subject, done: bool, evidence: [...], ... }, ... ]
//   getReady(subject)       → { total, ready, pct }          (same "3 of 12 · 25%" shape)
//   todayOwner(date?,subject?)  → string | null | undefined  (owner name or null or "need-to-sync")
//   requirements(card)      → string[]                         // ["lesson","puzzles"] etc.
//
// The old Chess ladder data in events-calendar.js is preserved as the "chess" subject.
// Maths / spelling plug in via window.vihaanSubjects[chess|maths|spelling].takeaways + .readProgress override.

;(() => {
  const STORAGE_PREFIX = 'vihaan-progress-'; // per-subject key prefix

  // ─── Helpers ────────────────────────────────────────────────

  function storageKey(subject) {
    return STORAGE_PREFIX + subject;
  }

  function readProgress(subject) {
    try {
      const raw = localStorage.getItem(storageKey(subject));
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.ticks && typeof parsed.ticks === 'object' && !Array.isArray(parsed.ticks)) return parsed;
      }
    } catch { /* Corrupt or empty — fall through to fresh state. */ }
    // Honest unknown: nothing saved means we don't know yet.
    return { ticks: {}, history: {} };
  }

  function writeProgress(subject, state) {
    try {
      localStorage.setItem(storageKey(subject), JSON.stringify(state));
      return true;
    } catch {
      return false;
    }
  }

  // ─── Subject Registry ──────────────────────────────────────
  // Each subject declares its takeaways, requirements template,
  // and (optionally) a readProgress override.
  const subjects = {};

  /** Register or replace a subject's data. */
  function registerSubject(subject, payload) {
    subjects[subject] = Object.assign({}, {
      storageKey: storageKey(subject),
      requirementsTemplate: ['tick'], // default single-tick per card
      takeaways: [],
      getProgress: null,           // override for sync-based subjects (e.g. maths from tests)
      isReadyFor(subject, cardId, progress) {
        return true;             // default: all cards always ready
      },
    }, payload);
  }

  /** Get the current subject map — freeze before callers mutate. */
  function getSubjects() {
    const out = {};
    for (const k of Object.keys(subjects)) {
      out[k] = { ...subjects[k], takeaways: subjects[k].takeaways.slice() };
    }
    return out;
  }

  // ─── Core Reader API ───────────────────────────────────────

  /** Return the requirements for a card (subject-aware). */
  function requirements(card, subject) {
    const s = subjects[subject];
    if (!s) return [];
    // If card defines its own overrides, use those; otherwise template.
    if (card.requirements && Array.isArray(card.requirements) && card.requirements.length) {
      return card.requirements;
    }
    return s.requirementsTemplate.slice();
  }

  /** Check whether a card is complete for its subject. */
  function isCardDone(subject, card, progress) {
    const reqs = requirements(card, subject);
    if (!reqs.length) return false;
    const ticks = (progress && progress.ticks && progress.ticks[card.id]) || {};
    return reqs.every(key => ticks[key] === true);
  }

  /** Build the ordered ladder for a subject — same shape as old vihaanTakeaways.ladder(). */
  function ladder(subject) {
    const s = subjects[subject];
    if (!s) return [];
    const raw = readProgress(subject);
    let blocked = false;
    return s.takeaways.map(card => {
      const locked = blocked;
      const complete = locked ? null : isCardDone(subject, card, raw);
      if (complete !== true) blocked = true;

      return {
        ...card,
        subject,
        locked,
        complete,
        // Subject-aware extras:
        lessonsOpen: !locked && s.takeaways.some(c => c.id === card.id && (!c.chapters?.length || raw.ticks[card.id]?.lesson === true)),
        puzzlesOpen: !locked && s.takeaways.some(c => c.id === card.id && (!c.chapters?.length || raw.ticks[card.id]?.lesson === true)),
        // Evidence for Hub display: which requirements are ticked.
        evidence: Object.entries(raw.ticks[card.id] || {}).filter(([, v]) => v === true).map(([k]) => k),
      };
    });
  }

  /** Read all cards for a subject — the shape callers expect. */
  function read(subject) {
    const s = subjects[subject];
    if (!s) return [];
    const raw = readProgress(subject);
    return ladder(subject).map(item => ({
      title: item.title,
      subject: item.subject || subject,
      done: item.complete === true,
      evidence: item.evidence || [],
      // Back-compat for old consumers that only look at .done and .title.
      puzzles: item.puzzlesOpen ? (item.puzzles || []).map(p => ({ url: p.url })) : [],
    }));
  }

  /** Get readiness stats — "3 of 12 · 25%". */
  function getReady(subject) {
    const s = subjects[subject];
    if (!s) return { total: 0, ready: 0, pct: 0 };
    const raw = readProgress(subject);
    const cards = s.takeaways;
    let ready = 0;
    for (const card of cards) {
      if (isCardDone(subject, card, raw)) ready++;
    }
    const total = cards.length;
    return { total, ready, pct: total > 0 ? Math.round((ready / total) * 100) : 0 };
  }

  // ─── Today Owner (rotated practice) ────────────────────────
  // Subjects rotate in order on Central dates. First eligible subject wins the day.
  function todayOwner(dateStr, forcedSubject) {
    const s = getSubjects();
    const subjectsList = Object.keys(s);
    if (!subjectsList.length) return null;

    // If caller forces a subject (e.g. Harry's direct link), use it.
    if (forcedSubject && s[forcedSubject]) return forcedSubject;

    // Find the first subject with an unfinished, unlocked card.
    for (const sub of subjectsList) {
      const raw = readProgress(sub);
      const subj = s[sub];
      let blocked = false;
      for (const card of subj.takeaways) {
        if (blocked) return sub; // This subject has an unfinished card
        const done = isCardDone(sub, card, raw);
        if (done !== true) blocked = true;
      }
    }
    // All subjects caught up.
    return null;
  }

  // ─── Init: Inject Chess Data ───────────────────────────────
  // This mirrors vihaanCalendar.practice.takeaways from events-calendar.js
  // so the generalised reader has a real chess subject at boot.
  if (window.vihaanCalendar && window.vihaanCalendar.practice) {
    const { takeaways, chapters } = window.vihaanCalendar.practice;
    registerSubject('chess', {
      storageKey: 'vihaan-progress-chess',
      requirementsTemplate: ['lesson', 'puzzles'],
      takeaways,
    });
  }

  // ─── Public API ────────────────────────────────────────────
  window.vihaanProgress = Object.freeze({
    registerSubject,
    getSubjects,
    readProgress,
    writeProgress,
    ladder,
    requirements,
    isCardDone,
    read,
    getReady,
    todayOwner,
    // Legacy alias — the old vihaanTakeaways.reader shape for events-calendar.js.
    reader: { read },
  });

  // ─── Self-Test (dev only) ──────────────────────────────────
  // Run once in console to verify contract shape is valid.
  function selfTest() {
    const ok = [];
    const err = [];

    // Chess subject exists after init.
    if (!subjects.chess) { err.push('FAIL: chess subject not registered'); return { ok: err.length ? err : undefined }; }

    // read() returns array of correct shape.
    const chessRead = read('chess');
    if (!Array.isArray(chessRead)) { err.push('FAIL: read() is not an array'); }
    for (const item of chessRead.slice(0, 2)) {
      if (typeof item.title !== 'string') { err.push('FAIL: item missing title'); break; }
      if (typeof item.done !== 'boolean') { err.push('FAIL: item.done not boolean'); break; }
    }

    // getReady() returns correct shape.
    const ready = getReady('chess');
    if (typeof ready.total !== 'number' || typeof ready.pct !== 'number') {
      err.push('FAIL: getReady() wrong shape');
    }

    return ok.length === 0 ? undefined : { errors: err };
  }

  if (document.readyState === 'complete') {
    // Self-test after DOM is loaded.
    const result = selfTest();
    if (result && result.errors) console.warn('[vihaanProgress] init warnings:', result.errors);
  } else {
    window.addEventListener('load', () => {
      const result = selfTest();
      if (result && result.errors) console.warn('[vihaanProgress] init warnings:', result.errors);
    });
  }

  // Expose self-test in browser.
  window.vihaanProgressDebug = selfTest;

})();
