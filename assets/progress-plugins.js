// Example: how maths plugs into vihaanProgress (Step 1).
// Demonstrates the plug-in contract for new subjects.
// NOT a real maths player — just data to prove the reader works across subjects.

;(() => {
  const pr = window.vihaanProgress;
  if (!pr) return; // Will load after progress-reader.js

  // ─── Maths Data ────────────────────────────────────────────
  // In a real implementation, this comes from math-kangaroo/index.html
  // merging RECORDED_ATTEMPTS with mkAttemptsV1. For now, seeded to prove the reader.
  const mathsTakeaways = [
    {
      id: 'shapes-patterns',
      title: 'Shapes and patterns',
      lesson: "I'll turn the shape in my head, then check the corners.",
      chapters: [
        { title: 'Worked Rotation Example', url: '../math-shapes/rotation-example/' },
      ],
      puzzles: [
        { title: 'Rotation #1', url: '../math-shapes/rotation-1/' },
        { title: 'Rotation #2', url: '../math-shapes/rotation-2/' },
        { title: 'Rotation #3', url: '../math-shapes/rotation-3/' },
      ],
    },
    {
      id: 'multi-step',
      title: 'More than one step',
      lesson: "I'll write what I know, then find the missing step.",
      chapters: [
        { title: 'Worked Number Wall Example', url: '../math-numbers/number-wall-example/' },
      ],
      puzzles: [
        { title: 'Number Wall #1', url: '../math-numbers/number-wall-1/' },
        { title: 'Number Wall #2', url: '../math-numbers/number-wall-2/' },
        { title: 'Number Wall #3', url: '../math-numbers/number-wall-3/' },
      ],
    },
  ];

  // Register maths subject. Note: same API, different data.
  pr.registerSubject('maths', {
    storageKey: 'vihaan-progress-maths',
    requirementsTemplate: ['example', 'set'], // different from chess's ["lesson","puzzles"]
    takeaways: mathsTakeaways,
  });

  // ─── Spelling Data ────────────────────────────────────────
  // In a real implementation, this extends assets/spelling-words.js.
  // With no word list, the reader says "I'm waiting for my word list."
  const spellingTakeaways = [
    {
      id: 'word-a1',
      title: 'Word A1',
      lesson: "I'll hear it again, then type it.",
      clues: ['A _ _ _ _ — a big animal with horns'],
      // No chapters or puzzles — just the word.
    },
    {
      id: 'word-a2',
      title: 'Word A2',
      lesson: "I'll hear it again, then type it.",
      clues: ['A _ _ _ — a place where you live'],
    },
  ];

  pr.registerSubject('spelling', {
    storageKey: 'vihaan-progress-spelling',
    requirementsTemplate: ['correct1', 'correct2'], // two correct recalls
    takeaways: spellingTakeaways,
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
