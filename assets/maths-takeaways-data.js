// Append future attempts here as data only. Each attempt records stable id, paper,
// date (ISO), score, max, correct, total, wrong question numbers and skill tags.
// Cards are grouped from each question's existing site skill tag. Internal links
// use the current Math Kangaroo practice page and its in-page practice sections.
window.MATHS_TAKEAWAYS_DATA = {
  attempts: [
    {
      id: "mk-test1-2025",
      paper: "Test 1 · 2025 Paper",
      date: "2026-12-29",
      score: 61,
      max: 96,
      correct: 16,
      total: 24,
      wrongQuestions: [5, 6, 12, 17, 18, 19, 21, 22],
      skills: ["topology", "rotation", "comparison", "counting", "numberwall", "tiles", "removal", "calendar"]
    }
  ],
  groups: [
    {
      id: "visual-patterns",
      title: "I can look closely at shapes and patterns",
      lesson: "I’ll follow one part at a time, turn it in my head, and check how the pattern fits.",
      skills: ["topology", "rotation", "tiles", "removal"],
      questions: [5, 6, 19, 21],
      practice: [
        { title: "Try my tricky questions", url: "../math-kangaroo/#fix-it-test" },
        { title: "Open Math Kangaroo practice", url: "../math-kangaroo/" }
      ]
    },
    {
      id: "careful-counting",
      title: "I can count carefully",
      lesson: "I’ll point as I count, group what repeats, and check that I counted each thing once.",
      skills: ["counting"],
      questions: [17],
      practice: [
        { title: "Try my tricky questions", url: "../math-kangaroo/#fix-it-test" },
        { title: "Open Math Kangaroo practice", url: "../math-kangaroo/" }
      ]
    },
    {
      id: "number-steps",
      title: "I can find the missing number step",
      lesson: "I’ll write what I know, work one step at a time, then check my answer.",
      skills: ["numberwall", "calendar"],
      questions: [18, 22],
      practice: [
        { title: "Try my tricky questions", url: "../math-kangaroo/#fix-it-test" },
        { title: "Open Math Kangaroo practice", url: "../math-kangaroo/" }
      ]
    },
    {
      id: "compare-and-pair",
      title: "I can compare and make pairs",
      lesson: "I’ll match what belongs together and check what is left.",
      skills: ["comparison"],
      questions: [12],
      practice: [
        { title: "Try my tricky questions", url: "../math-kangaroo/#fix-it-test" },
        { title: "Open Math Kangaroo practice", url: "../math-kangaroo/" }
      ]
    }
  ]
};
