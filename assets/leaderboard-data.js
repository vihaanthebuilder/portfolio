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

  // ── Maths (seeded from Gap Hunter / Math Kangaroo) ───────────────
  maths: [
    { date: "2026-12-30", label: "Test 1 · 2025 Paper", score: 61, max: 96 }
    // Append future attempts as data entries:
    // { date: "YYYY-MM-DD", label: "Test N", score: NN, max: 96 }
  ],

  // ── Spelling Bee (no attempts yet — honest empty state) ──────────
  spelling: []
  // Append future attempts as data entries:
  // { date: "YYYY-MM-DD", label: "Level N", score: NN, total: 10 }
};
