# BUILD BRIEF — Chess Section Redesign (Dec 28, 2026)

Design authority: `UX-PLAN-CHESS-REDESIGN.md` in this repo root. Read it first.
Repo: vihaan-portfolio (this working tree). Files you may change:
`chess.html`, `assets/chess-loop.js`, `chess-lab/index.html`, `fresh-drops.html`
(plus adding `images/fresh-drops/chess-days-timeline.png` later — NOT in this
pass; the Fresh Drops entry is a separate follow-up commit, skip it).
Do NOT change: `sublevel-os.css`, `sublevel-os.js`, `sub-navs.js`, any other
page, the Game Lab's interior (rooms, tests, quests, grade), the per-game
loop renderer, or any existing content/data not named below.

There are 5 jobs. Do them in order. Keep every change surgical.

---

## JOB 1 — Door deck (chess.html)

The view switcher (`.os-subtabs` pill bar near the top of chess.html) becomes
a deck of six big door cards. HARD CONSTRAINTS — the page's other scripts
depend on these exact hooks, do not break them:
- The container keeps class `os-subtabs` (add `door-deck`).
- Every button keeps class `os-subtab` and its exact `data-target`
  (add `door-card`). The Lab scripts click
  `.os-subtab[data-target="view-overview"]` and
  `.os-subtab[data-target="view-gamelab"]` programmatically — they must
  still find real, clickable buttons.
- View ids do not change: view-overview, view-loop, view-tournaments,
  view-gamelab, view-qa. Hash routing (`#view-loop` etc.) must keep working.
- `body:has(#view-gamelab.active) .os-subtabs{display:none}` must still hide
  the deck while the Lab is open — that's why the container keeps its class.

Button content (icon span, name span, one-line desc span), in this order:
1. `view-overview` — 🏠 **Chess Home** — "My ratings & records"
2. `view-days` — 📅 **My Chess Days** + NEW pill — "Every day I played"  ← NEW button
3. `view-loop` — 🔁 **My Loop** — "Lessons I am fixing"
   (preserve the existing hidden `#loop-new-badge` span inside this button)
4. `view-gamelab` — 🧪 **The Lab** — "Quests, grades & tests"
   (preserve the existing NEW span inside this button)
5. `view-tournaments` — 🏆 **Tournaments** — "Results & my trophy"
6. `view-qa` — 🧩 **My Story** — "Milestones & Q&A"

For the NEW pill on the Days door, reuse the same inline style as the
existing Game Lab NEW span (orange #FF4D00 pill).

Styling (new CSS in chess.html's existing end-of-body <style> block, or a new
one right after it — page-local only):
- `.door-deck` = grid, `repeat(auto-fit,minmax(160px,1fr))`, gap 12px;
  on ≤560px screens: 2 columns. The page must never scroll sideways.
- `.door-card` = big tappable card: min-height 84px, column layout, icon
  ~1.9rem, name ~1.05rem weight 800, desc ~0.78rem in muted colour,
  radius 16px, 1px border, card background (What's New discipline: clear
  card, generous padding, soft shadow). Neutralise the shared pill styling
  (uppercase mono etc.) for these buttons via your page-local selectors.
- `.door-card.active` = clearly ON: gold (#FFD500) 2px border + slightly
  lifted/brighter background. Focus-visible outline on every door.

## JOB 2 — New room: My Chess Days (chess.html + assets/chess-loop.js)

Add `<div class="os-subview" id="view-days">` right after the view-overview
div closes and before view-loop. The generic switcher will pick it up.

Inside it, one panel:
- `<h2>📅 My Chess Days</h2>`
- intro line: "Every day I played chess in December — and how long I
  thought before each move. Grade = thinking, not winning."
- week chip row: `<div class="week-filter" id="week-filter" role="group"
  aria-label="Choose a week"></div>` (JS fills it)
- week summary mount: `<div id="week-summary"></div>`
- THE MOVED GRAPH PANEL (Job 3)
- timeline mount: `<div id="day-timeline" class="day-timeline"></div>`

In `assets/chess-loop.js`, add (do not alter `dailyGrades`, the graph data,
or the per-game `games`/`lessons` renderers):

```js
const weekStats=[
 { id:'w-dec22', label:'This Week', range:'Dec 22–28', games:28, W:12, D:3, L:13, moves:837, avg_s:23.0, median_s:17.0, grab_pct:8, grade:'B−',
   note:'Two too-fast days (Dec 22 & 23) pulled my grade down a notch. I finished the week strong! 💪',
   days:['2026-12-22','2026-12-23','2026-12-24','2026-12-25','2026-12-26','2026-12-27','2026-12-28'] },
 { id:'w-dec15', label:'Dec 15–21', range:'Dec 15–21', games:31, W:21, D:2, L:8, moves:1061, avg_s:22.4, median_s:16.0, grab_pct:12, grade:'B',
   note:'My busiest week — 31 games! My thinking time is climbing. 📈',
   days:['2026-12-15','2026-12-16','2026-12-17','2026-12-18','2026-12-19','2026-12-20','2026-12-21'] },
 { id:'w-dec08', label:'Dec 8–14', range:'Dec 8–14', games:18, W:7, D:1, L:10, moves:504, avg_s:22.2, median_s:19.0, grab_pct:3, grade:'B',
   note:'A careful week — almost no grab moves (3%)! 🐢',
   days:['2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13','2026-12-14'] },
 { id:'w-dec05', label:'First Days', range:'Dec 5–7', games:21, W:12, D:3, L:6, moves:630, avg_s:20.3, median_s:17.0, grab_pct:8, grade:'B',
   note:'Where it all started — my first Lab days. 🌱',
   days:['2026-12-05','2026-12-06','2026-12-07'] },
];
const REST_DAYS={ '2026-12-10':1, '2026-12-15':1, '2026-12-26':1 };
```
(Week numbers are pooled from raw move clocks and verified — use exactly.
Week grade rule, for the code comment: pooled median+grab give the letter —
A needs median ≥25s and grab ≤10%, C is median <15s or grab >25% — and two
or more C days in the week pull a B down to B−.)

`renderDayTimeline()` behaviour:
- Chips: one per weekStats entry ("<label> · <range>") + a final
  "🗓️ All Days" chip. Buttons, `aria-pressed`, active chip highlighted.
  DEFAULT active week on load: `w-dec22` (This Week).
- Week mode: `#week-summary` shows the Week Card (below); the timeline
  shows only that week's days, NEWEST FIRST, rest days included.
  All Days mode: summary empty; timeline shows Dec 28 → Dec 5, all game
  days + the 3 rest days in date order.
- Day card (a `.tl-row` with a dot on a vertical line + a `.tl-card`):
  - dot: filled with the grade colour, letter inside (A/B/C), white/dark
    text per theme contrast; rest day dot is grey with 💤.
  - header: `<strong>Mon, Dec 28</strong>` + grade chip "Grade B".
  - line 1: `♟️ 5 games · 🏆 3 won · 🤝 0 drew · 2 lost`
    (use the row's games/W/D/L; singular "1 game", "1 won" when 1).
  - line 2: `⏱️ Thinking time: about <b>26 seconds</b> a move · my usual
    move: <b>21 seconds</b>` — average = Math.round(avg_s), usual =
    median_s shown as-is (21.0 → "21", 19.5 → "19.5").
  - mini progress bar: fill width = min(100, median_s/30*100)%, coloured
    with the grade colour, with a tiny caption "thinking time vs the 30s
    A+ line".
  - line 3 (small, muted): `⚡ Grab moves (under 5 sec): 1%`
  - Rest day card: muted, `💤 Rest day — no games. Recharging! 🔋`, no stats.
- Week Card (`#week-summary` content): a What's-New-style card with the
  AI-Lab big-number treatment:
  - header: `🗓️ My Week · Dec 22–28` + a big grade block: the letter at
    ~2.6rem in the grade colour with "WEEK GRADE" under it.
  - big-number row (each: huge number, small label): games (28),
    thinking time avg ("23s"), my usual move ("17s"), grab moves ("8%").
  - a second line: `🏆 12 won · 🤝 3 drew · 13 lost · ♟️ 837 moves`
  - progress bar: pooled median vs the 30s A+ line (same component as the
    day mini-bar, taller).
  - the week's `note` as the closing line.
- Vertical line: `.day-timeline` has a line down the left (a ::before at a
  fixed left offset, dots centred on it, cards to the right). Gentle
  motion only; honour prefers-reduced-motion (no animation is fine).
- Everything must render at phone width (~380px) with NO horizontal page
  scroll. Big tap targets: chips min-height 48px.

## JOB 3 — Move the graph panel (chess.html)

Cut the entire `<section class="grade-graph-panel">…</section>` block out of
`#view-loop` and paste it into `#view-days` between `#week-summary` and
`#day-timeline`. Do not change its inner markup or ids (`#chess-grade-graph`,
`.grade-detail`, `.grade-strip` all stay). `#view-loop` keeps: its title,
intro line, `#course-correct`, and `#chess-loop-timeline` — nothing else is
removed from it.

## JOB 4 — One routine (chess.html, Game Lab home)

In `#labview-home`, find the panel whose heading is
"🔬 Before EVERY Move — My 3 Questions" (the `<ol class="lab-q3list">`
panel, including its `.lab-ifthen` strip and Practice Mission line).
Replace that whole panel with this slimmer strip (keep the panel/lab-glass
shell classes so the Lab's styling still wraps it):

```html
<div class="panel lab-glass" style="margin-bottom:22px">
  <h3>🔬 My 3 Questions — Before EVERY Move</h3>
  <div class="routine-chips">
    <span class="routine-chip">1 · Check?</span>
    <span class="routine-chip">2 · Break?</span>
    <span class="routine-chip">3 · Worst piece?</span>
  </div>
  <p class="chart-note" style="margin-top:12px">🎯 <b>Practice Mission:</b> sit on hands ✋ count to 10 🔢 spend the clock bank! ⏰</p>
  <p style="margin-top:10px"><a class="btn btn-blue" href="chess-lab/">🧠 Practise my routine in the Chess Lab →</a></p>
</div>
```
Add small page-local CSS for `.routine-chips`/`.routine-chip` (row of three
big chips, ≥48px tall, wraps on phones). The two "Also Spotted" panels after
it stay untouched. Nothing else in the Game Lab changes.

## JOB 5 — Light / dark theme (chess.html + chess-lab/index.html)

One theme system for the two chess homes.

Mechanics (both pages):
- Tiny inline script in `<head>`, before the page CSS where feasible:
  read `?theme=` (preview only, never saved), else
  `localStorage.getItem('vihaan-theme')`, else the page default
  (chess.html: 'dark'; chess-lab: 'light'). Set
  `document.documentElement.dataset.theme` to the result. Wrap in try/catch
  (localStorage can throw in odd contexts).
- Toggle button, same place on both pages: chess.html — inside the page
  header next to the H1; chess-lab — in its header area near the H1.
  A pill button ≥48px tall, label "☀️ Light" when dark is active
  (tap = go light), "🌙 Dark" when light is active. Clicking flips
  `data-theme`, saves `localStorage.setItem('vihaan-theme', …)`, updates
  its own label, and — on chess.html — re-renders the grade graph in the
  new palette (call the graph renderer again; it must read the current
  theme when choosing colours).
- Also expose the same resolution on load for the `?theme=` preview.

Palettes:
- chess.html dark = today's look (do not repaint it; the theme CSS only
  needs to make dark explicit where light overrides would leak).
- chess.html LIGHT = the What's New family: page bg `#f7f1e7`, card
  `#fffdf8`, ink `#172237`, muted `#667184`, line `#d9d1c5`. Apply via
  `html[data-theme="light"]` overrides in chess.html's page-local CSS for
  the surfaces a visitor actually sees on this page: body/page background,
  `.panel`, stat cards, door deck, day timeline + week card, grade graph
  panel, loop panels, tournament rows, Q&A panels, headings/body text.
  The Game Lab's clay interior is a themed room of its own — its panels
  may stay as they are EXCEPT body text must never become unreadable;
  if a lab surface clashes badly in light mode, give it a light override
  too. The shared top chrome (sublevel-os) is out of scope — do not edit
  shared files; override from page-local CSS only if the chess page's own
  background shows through wrongly.
- Grade colours: dark `{A:'#3ad17a',B:'#ffb020',C:'#ff5252'}` (unchanged);
  light `{A:'#14743f',B:'#9a6206',C:'#c22f24'}`. In light mode grade chips
  use the deep colour as background with white text; in dark mode keep
  today's chip treatment. Day dots, week grade block, progress bars and
  graph points all take the active palette.
- Graph in light mode: panel bg = card, grid line `#ddd3c2`, axis text =
  muted ink, target lines + labels `#14743f`, path stroke `#214ca6`,
  detail box bg `#fff8e1`-ish with ink text, rest-day chips muted.
  Implement by making `renderGradeGraph()` choose colours from
  `document.documentElement.dataset.theme` (a small palette object) —
  including the chip `--grade` values it emits.
- chess-lab/index.html DARK = a dark voice matching the site: page bg
  `#0c0e13`, card `#151a24`, ink `#e6e6e6`, muted `#9aa3b2`, line
  `rgba(230,230,230,.14)`, steps/buttons keep their accent colours but
  text must stay readable; its light look (current CSS) stays the light
  theme untouched. Implement with `html[data-theme="dark"]` overrides in
  that page's own <style>.

Acceptance (the builder verifies before commit; the reviewer will re-check
live): chess.html renders correctly in dark (unchanged look) and light
(every card readable, no white-on-white or dark-on-dark), the Days room
works in both, chess-lab renders in both, toggle persists across the two
pages (same localStorage key), and `#view-days` + all old hashes still
route. No console errors from chess-loop.js.

## House rules
- Vanilla JS/CSS only, no new dependencies, no build step.
- Kid rules: short plain words, big targets, gentle motion, reduced-motion
  respected.
- Commit message style follows the repo's recent history.
