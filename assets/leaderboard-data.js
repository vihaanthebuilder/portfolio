// Shared Leaderboard Data — single source of truth for all three tabs.
// Future results append as data entries, no code changes needed.
window.LEADERBOARD_DATA = {
  // ── Tournaments (seeded from events-calendar.js) ────────────────
  tournaments: [
    { date: "2026-12-30", name: "Year-End Action", performance: 1463, score: "1/3" },
    { date: "2026-12-23", name: "December Action Showdown", performance: 1459, score: "1/3" }
    // Add more tournaments here as data entries:
    // { date: "YYYY-MM-DD", name: "...", performance: NNNN, score: "X/Y" }
  ],

  // ── Maths: sourced from maths-takeaways-data.js ───────────────
  maths: (window.MATHS_TAKEAWAYS_DATA?.attempts || []).map(function (a) {
    return { date: a.date, label: a.paper, score: a.score, max: a.max };
  }),

  // ── Spelling Bee (no attempts yet — honest empty state) ──────────
  spelling: []
  // Append future attempts as data entries:
  // { date: "YYYY-MM-DD", label: "Level N", score: NN, total: 10 }
};
