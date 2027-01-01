// Example: how maths plugs into vihaanProgress (Step 1).
// Demonstrates the plug-in contract for new subjects.
// NOT a real maths player — just data to prove the reader works across subjects.

;(() => {
  const pr = window.vihaanProgress;
  if (!pr) return; // Will load after progress-reader.js

  // ─── Maths Data ────────────────────────────────────────────
  const source = window.MATHS_TAKEAWAYS_DATA;
  const byId = new Map((source?.attempts || []).map(a => [a.id, a]));
  const mathsTakeaways = (source?.groups || []).filter(card =>
    card.questions.some(q => (source.attempts || []).some(a => a.wrongQuestions.includes(q)))
  ).map(card => ({
    id: card.id,
    title: card.title,
    lesson: card.lesson,
    chapters: [{ title: 'I tried my lesson', url: card.practice[0].url }],
    puzzles: card.practice,
    sourceAttempts: (source.attempts || []).filter(a => card.questions.some(q => a.wrongQuestions.includes(q))).map(a => a.id)
  }));

  pr.registerSubject('maths', {
    storageKey: 'vihaan-progress-maths',
    requirementsTemplate: ['lesson', 'puzzles'],
    takeaways: mathsTakeaways,
  });

  // ─── Spelling words from editable data ───────────────────
  const words = window.SPELLING_WORDS || [];
  const spellingTakeaways = words.map(item => ({
    id: 'word-' + item.word.toLowerCase(),
    sourceId: 'starter-spelling-list',
    title: item.word,
    lesson: item.definition,
    definition: item.definition,
    sentence: item.sentence,
    requirements: ['correct1', 'correct2'],
    chapters: [],
    puzzles: []
  }));
  pr.registerSubject('spelling', {
    storageKey: 'vihaan-progress-spelling',
    requirementsTemplate: ['correct1', 'correct2'],
    takeaways: spellingTakeaways
  });

  // ─── Verification: both subjects registered ────────────────
  if (typeof window.vihaanProgressDebug !== 'undefined') {
    // Chess was auto-registered from events-calendar.js.
    // Maths and spelling were just explicitly registered above.
    console.log('[vihaanProgress-maths-spelling] Loaded. Subjects:',
      Object.keys(pr.getSubjects()));

    // Quick smoke test: read all three subjects.
    for (const sub of ['chess', 'maths', 'spelling']) {
      const ready = pr.getReady(sub);
      console.log(`[vihaanProgress-maths-spelling] ${sub}:`, ready, 'read()', pr.read(sub).length, 'cards');
    }
  }
})();
