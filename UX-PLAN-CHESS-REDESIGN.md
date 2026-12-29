# UX Plan — Chess Section Redesign: One Chess Home, Big Doors, and My Chess Days
*Sally review notes, Dec 28, 2026 (evening). Blunt version.*

## The problem
Chess on this site grew like a junk drawer. Everything good is in there —
and an 8-year-old has to dig through all of it to find any of it.

The inventory, counted, not vibes:

- **Two different things are called a Lab.** The Practice Hub door opens
  **Chess Lab** (`chess-lab/`) — the routine page. Inside `chess.html` sits a
  **Game Lab** tab with its own animated door and five more rooms. Same word,
  two places. A kid cannot hold that map.
- **Ten destinations deep.** `chess.html` has 5 pill tabs (Overview,
  Tournaments, Game Lab, Loop, Q&A — the pills are ~29px tall, half the size
  this site already knows is right), and the Game Lab hides 5 more rooms
  behind them (Lab Home, Quests, Lab Grade, Lab Tests, Tournaments). Ten
  places to be lost in, on one page.
- **Two different "3 Questions."** The Chess Lab page teaches
  *Check? Break? Worst piece?* The Game Lab home teaches an older set
  (*What is he threatening? / My checks, captures, threats? / After my move —
  what are HIS checks and captures back?*). Two routines is worse than a
  duplicate: he can't practise both, so he practises neither.
- **Tournament history lives in three places** — the Tournaments tab list,
  the Lab Grade room's scoreboard, and the Two Labs archive. (Ruling below:
  the results *record* gets one home; the Lab keeps its *grade* scoreboard,
  which answers a different question.)
- **The daily numbers are walled off.** The Thinking-Time Graph (added
  tonight) sits inside the Loop tab, under a per-game timeline, so the
  simplest story on the page — "how long did I think today, and what grade
  did I earn?" — is the hardest one to reach. Dad asked for that story as a
  day-by-day timeline with a week view. It deserves its own room.

Nothing here is broken. It is *unfindable*. Those are different problems and
this pass only fixes the second one.

## The fix: doors, not pills
`chess.html` stays one page, one home. The pill bar becomes a **door deck**:
six big cards (icon + two-word name + one short line), each at least 84px
tall, in a grid that fits a phone two-across with no sideways scrolling.
Same view-switching machinery underneath — the doors are the tabs, dressed
so a kid can hit them.

1. **🏠 Chess Home** — profile, stat cards, rating chart, ratings. (Was
   "Overview & Ratings". Unchanged inside.)
2. **📅 My Chess Days** — NEW. The timeline below. The Thinking-Time Graph
   moves here from the Loop: one data set, one home, picture on top and the
   day cards under it.
3. **🔁 My Loop** — Course Correct, the per-game timeline, lesson bubbles.
   (The graph leaves; everything else stays exactly as built Dec 24–25.)
4. **🧪 The Lab** — the Game Lab, untouched inside: door theatre, five
   rooms, tests, quests, grades. One change only — see the 3 Questions
   ruling.
5. **🏆 Tournaments** — the results record + the trophy spotlight.
   Unchanged inside.
6. **🧩 My Story** — milestones, Q&A, the quote. Unchanged inside.

Every door also answers to its hash (`#view-days`, `#view-loop`, …) so Fresh
Drops and the Chess Lab page can link straight into a room.

## The new room: 📅 My Chess Days
Dad's reference picture is the design: a **vertical timeline** — a line down
the left, a dot on the line for each day, a friendly card next to each dot.
Newest day first.

- **One card per day.** Date in big type ("Mon, Dec 28"), a grade chip in
  the grade's colour (A green, B amber, C red — the dot on the line wears
  the same colour and carries the letter), then two short lines:
  "♟️ 5 games · 3 won · 0 drew · 2 lost" and
  "⏱️ Thinking time: about 26 seconds a move · my usual move: 21 seconds".
  Average gets the headline; the median is "my usual move" — the middle
  move, in words an 8-year-old owns. Grab % rides along small:
  "⚡ Grab moves (under 5 sec): 1%".
- **Rest days are quiet, not missing.** Dec 10, 15 and 26 get a small grey
  dot and a muted card: "💤 Rest day — no games. Recharging!" No invented
  numbers, ever.
- **Week chips on top.** `This Week · Dec 22–28` · `Dec 15–21` ·
  `Dec 8–14` · `First Days · Dec 5–7` · `All Days`. Picking a week pins a
  **Week Card** at the top: total games, W/D/L, total moves, thinking time
  (average + usual), grab %, and the **week grade**, with one honest kid
  sentence under it. The timeline below then shows only that week's days.
  The page opens on This Week — his current week, summary first, seven
  cards, done. All Days is one tap away.
- **Week numbers are pooled, never averaged-of-averages.** They were
  recomputed from the raw Lichess clocks for this build and cross-checked
  against the daily table — they agree to the decimal:
  Dec 22–28: 28 games · W12 D3 L13 · 837 moves · avg 23.0s · usual 17.0s ·
  grab 8% · **grade B−** (two C days — Dec 22 and 23 — pull a B week down a
  notch; that rule is written in the code where the next builder will see
  it). Dec 15–21: 31 · W21 D2 L8 · 1061 · 22.4s · 16.0s · 12% · B.
  Dec 8–14: 18 · W7 D1 L10 · 504 · 22.2s · 19.0s · 3% · B.
  Dec 5–7: 21 · W12 D3 L6 · 630 · 20.3s · 17.0s · 8% · B.
- **The graph folds in, it does not duplicate.** The Thinking-Time Graph
  panel moves from the Loop into this room, above the timeline — the
  picture of the same days, driven by the same `dailyGrades` array. The
  daily numbers now exist in exactly one room. The Loop keeps its
  per-game timeline, which is a different thing (games, not days).

## Dedupe rulings (reorganise — nothing is deleted)
- **One routine.** *Check? Break? Worst piece?* is the routine — it lives
  on the Chess Lab page, where the Practice Hub sends him. The Game Lab
  home's older question set is replaced by a slim strip carrying the real
  routine as three chips plus "Practise my routine in the Chess Lab →".
  The old wording is preserved in this plan (above) and in git history;
  the Dec 5 experiment reports that grew out of it stay untouched in Lab
  Tests. The Practice Mission line ("sit on hands, count to 10, spend the
  clock bank") stays in the strip — it belongs to Clock Bank, which lives
  in the Lab's Quests room too.
- **One results record.** The Tournaments door holds the results list and
  the trophy. The Lab Grade room keeps its Tournament-vs-Tournament
  scoreboard — that table grades lessons and clock, it is not the results
  record — and the Two Labs archive stays in the Lab, where it is
  experiment history. Same events, different questions, each in its home.
- **Two Labs, two jobs, said out loud.** Chess Lab (`chess-lab/`) is the
  *doing* page — routine, next event, play links; the Hub door keeps going
  there. Chess Journey (`chess.html`) is the *seeing* page — records,
  grades, story. The redesign doesn't merge them; it stops them stepping
  on each other.

## One look, two themes (added at Dad's word, Dec 28, 10:00 PM)
Dad named the look himself: **the What's New page** — "very clean and
readable" — with the **AI Lab Console's** panel discipline borrowed where
it fits. And the chess section gets a **light mode** next to the dark.
Reconciled, it is one sentence: *What's New's cleanliness, in both of the
site's own voices.*

- **The lead aesthetic is What's New** (`fresh-drops.html`): clear cards
  with a 1px line, generous padding, one idea per card, plain hierarchy —
  big readable heading, quiet supporting line, nothing shouting. The door
  deck, the Day cards and the Week Card are built to that discipline: the
  redesign's new surfaces drop their competing gradients and glow effects
  and behave like What's New cards.
- **Dark (default on `chess.html`)** stays the site's dark voice, cleaned
  to the same card discipline.
- **Light is not an inversion — it is the site's own light voice.** What's
  New already speaks it (paper `#f7f1e7`, card `#fffdf8`, ink `#172237`,
  muted `#667184`, line `#d9d1c5`), and the Chess Lab page already lives in
  a warm paper world (`#fffdf7`). Light mode on `chess.html` uses that
  family, so the two chess homes finally look like relatives. The Chess
  Lab page gains the matching dark voice, so the toggle means the same
  thing on both pages.
- **From the AI Lab Console, borrow two things, no more:** the TODAY
  panel's big-number stat treatment (the Week Card's grade and seconds get
  console-size numbers, not chart-note text) and its progress visual — a
  slim progress bar showing thinking time against the 30-second A+ line,
  on the Week Card and as a mini-bar on each Day card. No orb, no console
  cosplay; it's a kids' chess page.
- **The toggle is a toy-proof button**, not a settings secret: a big
  pill in the Chess Home header and on the Chess Lab page —
  "☀️ Light" / "🌙 Dark", ≥48px tall, always in the same place. The choice
  persists in `localStorage` under `vihaan-theme` (the site's own pattern:
  `vihaan-activity-log`, `sbProgressV1`), and is read before first paint
  so the page never flashes the wrong theme. A `?theme=light|dark` link
  may preview a theme without saving it. Defaults: Chess Journey dark,
  Chess Lab light (its current look) — a saved choice beats both,
  everywhere.
- **Grade colours are re-specced per theme, contrast first.** Dark keeps
  today's `#3ad17a / #ffb020 / #ff5252`. On paper those wash out, so light
  mode uses deeper grades — A `#14743f`, B `#9a6206`, C `#c22f24` — each
  ≥4.5:1 against the card. Chips carry white text on the deep colour in
  light mode; the graph re-draws in the active palette (paper grid, ink
  labels, What's New blue line `#214ca6`) when the theme flips. If a
  colour only works in one theme, it is wrong in both.

## Rules for the build
- **Do not break the machinery.** The view switcher, the Lab's top-menu
  swap, the door entry on Chess Home and the Lab exit chip all find their
  buttons by `.os-subtab[data-target="…"]`. The door cards keep those
  classes and targets; the deck keeps `.os-subtabs` (the Lab still hides
  it while he's inside). New room, same contract: `#view-days`.
- **Kid rules, same as always.** Tap targets ≥44px (doors ≥84px), few
  choices per screen, short plain words, pictures and colour before text,
  gentle motion only, no horizontal-scroll tricks on phone width — the
  graph keeps its own internal scroll on small screens, as it does today,
  because 24 day-labels need the room; the *page* never scrolls sideways.
- **Data is data.** The daily array already in `assets/chess-loop.js` is
  the single source. Do not retype numbers from anywhere else; the week
  table above is the only addition, and it was verified against the raw
  clocks before it was written here.
- **Fresh Drops gets an entry**, newest first, with a live screenshot and a
  Try-it link to `chess.html#view-days` — same pattern as the Dec 24 Loop
  entry.
- **Both themes or it didn't happen.** Every new or moved surface — door
  deck, Day cards, Week Card, graph, routine strip — is styled in dark
  AND light before it ships, and both are screenshotted live. The theme
  work is scoped to the two chess homes (`chess.html`, `chess-lab/`);
  tactics, road-to-state and the game room keep their own looks this pass
  and inherit the saved choice when their turn comes.

## Noticed, not in this pass
- The Lab home still banners "LATEST TOURNAMENT: DMV December Major ·
  Dec 5" — three tournaments stale. Content freshness, Dad's call, not
  navigation. Left untouched.
- Heading levels on `chess.html` still skip H1 → H3 (my Dec 7 finding #4).
  Still true, still a separate surgical pass. Left untouched.

## What changed in this pass
- `chess.html` — pill bar → door deck (6 doors, machinery untouched);
  new `#view-days` room; graph panel moved Loop → Days; Lab home's old
  3 Questions panel → routine strip linking to the Chess Lab page;
  light/dark theme (toggle in the header, `vihaan-theme`, What's New
  light palette, per-theme grade colours, graph re-draws on flip).
- `chess-lab/index.html` — the matching dark voice + the same toggle, so
  the saved choice follows him between the two chess homes.
- `assets/chess-loop.js` — week table + `renderDayTimeline()` driving the
  week chips, the pinned Week Card and the day-card timeline from the
  existing `dailyGrades` array; graph renderer takes the active theme's
  palette. Per-game loop renderer unchanged.
- `fresh-drops.html` — one new entry (Dec 28) with live screenshot.
- `UX-PLAN-CHESS-REDESIGN.md` — this file.
