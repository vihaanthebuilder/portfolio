# UX Plan — Practice Hub, Locked Levels & the Self-Improvement Loop
*Sally review notes, Dec 28, 2026. Blunt version.*

## The problem
The site is a playground with the practice buried in it. A kid lands on the home
page and gets games, rooms and comics — all fun, none of it makes him better at
anything. Spelling had an old trainer page in a different style, chess was one
giant page, and the Math Kangaroo tests sat in a folder nothing pointed to.
If practice isn't the front door, it doesn't happen.

## The fix: one front door, three missions
New page: **`/hub/` — the Practice Hub.** Three big doors, nothing else competing:

1. **🐝 Spelling Bee** (`/spelling-bee/`)
2. **♟️ Chess Lab** (`/chess-lab/`)
3. **🦘 Math Tests** (`/math-kangaroo/`, already existed — now wired into the ladder)

Each door shows his live status (last score, best score, minutes practiced), so
the hub is also his progress board. The hub links the calendar too, because
"what's my next tournament" is part of the loop.

## The loop (every section, no exceptions)
**Do the thing → score + time are saved on this device → he sees his progress →
the page tells him the next challenge.** A section that doesn't end with a
visible next step is broken. That's the whole design.

- Spelling round ends with: score, time, best-for-level, the words he missed
  (spelled correctly, kindly), and either "You unlocked Level N!" or exactly
  what score unlocks it. Missed words feed a "Tricky Words" practice round.
- Math test ends with the existing score/review, and now also updates his
  ladder position and unlock state.
- Chess Lab is the thinking page: his "Check? Break? Worst piece?" routine,
  links out to his Lichess profile and his events calendar. (The "Analyze
  today's games" chat tile is marked *coming soon* — the Goku chat box isn't
  built yet, and we don't fake buttons that do nothing.)

## Locked progression — no level picking
Kids pick the easy level forever if you let them. So there is no picking:

- **Everyone starts at Level 1.** Levels above are visibly locked (🔒) — the
  lock *is* the motivation.
- **Spelling:** score **8 out of 10 or more** in a round to unlock the next
  level. Level 1 Beginner → Level 2 Climber → Level 3 Word Star. Levels 4–5
  are shown on the ladder as future rungs (word lists not written yet).
- **Math:** the two Kangaroo papers are now Levels 1 and 2, in order. Score
  **half the marks or more (48/96)** on a test to unlock the next one. Future
  papers slot in as Levels 3, 4, 5.
- He can replay any unlocked level to beat his best. Unlocks and bests are
  saved on the device (`sbProgressV1`, `mathProgressV1`).

## Benchmark markers on the ladder
Each ladder (spelling + math) has friendly reference rungs so he can see where
he stands:

- 🌱 **Just starting** — the bottom, where every champion began.
- ⭐ **You are here** — pinned to his current level.
- 📍 **Arkansas Grade 3 level** — rung 3.
- 🇺🇸 **USA Grade 3 level** — rung 5.

These are motivational reference rungs for his grade band, not official
statistics — nobody is telling an 8-year-old he's "behind." The point is the
gap is visible and climbable, one unlock at a time.

## Time tracking — website time only
Per Nishant's rule: we track **only time spent on this website**, split by
section. No Lichess time, no offline practice, no guessing.

- Shared tracker: `assets/activity-log.js`, loaded by the hub, spelling,
  chess lab and math pages.
- One localStorage key: **`vihaan-activity-log`** — entries are either
  `{kind:"session", section, secs, date}` (visible time on a section page,
  flushed every ~60s and when the page closes; under 5s doesn't count) or
  `{kind:"attempt", section, label, score, max, secs, date}` (a finished
  scored round/test).
- Sections keep their own attempt history too: spelling `sbAttemptsV1`,
  math `mkAttemptsV1` (already existed).
- This per-section split is what feeds the stats card in Dad's tracker and,
  later, Vihaan's Wrapped. All of it is on-device localStorage — it only
  exists in the browser he practices in. That's a known limit, stated plainly.

## What changed in this pass
- `hub/index.html` — new Practice Hub (doors, streak, practice-time split,
  both ladders, next-challenge card).
- `spelling-bee/index.html` — new loop-based Spelling Bee (levels, locks,
  hear-the-word button, clue sentence, gentle feedback, tricky-words round).
  The old root `spelling-bee.html` trainer still exists — see trim list;
  the hub points at the new one.
- `chess-lab/index.html` — new Chess Lab landing (routine card, Lichess +
  calendar links, honest coming-soon chat tile).
- `math-kangaroo/index.html` — small surgical edits only: test cards now
  respect the ladder lock, finishing a test updates `mathProgressV1`, and
  the start screen shows his Math Climb ladder. The tests themselves are
  untouched.
- `assets/activity-log.js` — the shared time/attempt tracker.
- `UX-PLAN.md` — this file.

## Not done / needs Nishant
- **Home page untouched** (standing rule). Recommendation: point the Studio
  account's auto-open page at `/hub/` instead of the site root, so practice
  is literally the first thing he sees. That's a change on the Mac, Dad's call.
- The Goku chat box is not built yet; the Chess Lab tile says so.
- Levels 4–5 word lists and Math Levels 3–5 papers don't exist yet — the
  ladder shows the rungs so the goal is visible before the content lands.
