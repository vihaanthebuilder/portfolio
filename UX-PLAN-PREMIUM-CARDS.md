# UX Plan — Bigger Premium Cards: One Card System for Chess
*Sally review notes, Dec 28, 2026 (late). Blunt version.*

## The ask
Dad looked at the live Chess Home and said two things: "all things
consolidate into cards" and "bigger premium cards." He is right on both.
Here is what those words mean in numbers, because "premium" without
measurements is just a mood.

## The inventory (counted, not vibes)
- The six doors are **84px tall** with 1.9rem icons. That was specced as
  the *floor* for a tappable tab. A floor is not a presence — the doors
  read as buttons, not destinations.
- The four home cards (Game Room / Winning Move / Road to State /
  Rankings) are **118px tall**, 2.3rem icons, 16px radius, one flat
  shadow (`0 4px 12px #0002`). Polite. Forgettable.
- The Overview view is **three different furniture styles in one room**:
  a profile strip, a row of six mini stat tiles, and two wide panels
  (Rating Progress, Live Telemetry) sharing a grid. The most important
  numbers on the page — his ratings — are set in the same size type as
  the footnotes around them.
- Every rating fact does exist on that view. It is the *hierarchy* that
  is missing: nothing on the page is allowed to be the big thing.

## The verdict
Premium for an 8-year-old's site is not gold leaf. It is **size, depth,
and one loud number per card**. A card earns "premium" when a kid across
the room can tell what it is and a parent can read its number without
leaning in. Everything else is restraint.

## The spec

### Scale (the "bigger" half)
- **Doors:** min-height **120px** (was 84), icon **2.6rem** (was 1.9),
  name **1.2rem**, description stays one short line.
- **Home cards:** min-height **190px** (was 118), icon **3.2rem**
  (was 2.3), title **1.35rem**, padding 26px.
- **Overview cards:** padding **26px**, radius **22px** (was 16),
  card titles 1.3rem, and **stat numbers at 2.6–2.9rem** — ratings are
  the product; they get display type, labels small underneath.
- Grid gaps go 12px → **16px**; section spacing 24px. Air is part of
  the premium feel. Nothing touches anything else.

### Depth (the "premium" half)
- **Two-layer shadow** on every card: a tight contact shadow plus a
  soft ambient one. One shadow is a sticker; two is an object.
- **1.5px borders**, and **one accent per card, maximum**: a gold
  gradient strip along the top edge, or a hero wash behind the icon —
  never both, never five colours competing.
- The active door and the hero card may carry a soft gold edge glow in
  dark theme. In light theme there is **no glow** — see below.

### Both themes, honestly
- **Dark:** deep card (`--ch-card`), gold accent strip, oversized
  numbers in near-white with the key number in gold. Depth does the
  work.
- **Light (the default now):** the What's New cleanliness Dad loves
  stays in charge — paper card, warm hairline, ink text. Premium in
  light theme comes from **size, shadow, and type only**: the warm
  two-layer shadow, the amber accent strip, big ink numbers. No colour
  noise, no dark-mode tricks pasted onto paper.

### Restraint rules (what premium is NOT)
- No new fonts. No new icon set — the emoji are the kid's wayfinding;
  they just get bigger.
- No animation beyond a **gentle hover lift** (translateY −2px,
  ~150ms) and the existing Lichess refresh flash. **No flashing, no
  strobe, nothing pulsing for attention** — this is a kid's site.
  `prefers-reduced-motion` kills even the lift.
- One gradient per card. If everything is premium, nothing is.

## The consolidation (Overview & Ratings)
The three furniture styles become **one grid of six cards**, same card
language as the doors and home cards:

1. **♟️ Player Profile** (wide) — who he is: 8 years old, Grade 3,
   Willowbrook Elementary, Bentonville AR; US Chess member; Lichess
   *vihaan_67*; the climb (+264 in 2026); the dream (2027 target 1400,
   GM by 12).
2. **🏛️ US Chess Score** — Regular **810**, Quick **817**,
   Online-Regular **782**, Arkansas Rank **#281**, plus Peak 810 and
   Biggest Gain +130 as quiet sub-stats, and the US Chess profile link.
3. **🌐 Lichess — Live** — Classical / Rapid / Blitz / Bullet /
   Puzzles chips with the **existing live refresh untouched**
   (same button, same status stamp, same IDs), plus the profile link.
4. **📈 Rating Progress** (wide) — the climb chart keeps its own card:
   546 → 585 → 715 → 737 → 810, "up 264 points in 2026," the NEXT
   GOAL: 900 line, Online-Regular 599 → 782.
5. **🗓️ 2026 Season** — 43 games · Regular 36 (19 wins, 2 draws,
   15 losses) · 14 tournaments played · 2027 target 1400.
6. **🏁 The Great Race** — Sanjay +469 (the rocket ahead), Vihaan
   +264, Kanishk +131, Ishaan +101.

Every fact on the old view survives inside a card — that was the deal.
The mini stat tiles are absorbed (Peak → Score, Next Goal → Progress,
Tournaments → Season, Arkansas Rank → Score), not deleted. The Chess
Lab door stays where it is: it is a door, not a panel, and doors are
allowed to be doors.

## Apply order
1. This plan.
2. The premium card CSS (theme variables: `--ch-shadow-lg`,
   `--ch-accent`), applied to the door deck and the home cards.
3. The Overview consolidation into the six cards above, on the same
   CSS. Same data, same destinations, same working Sync and Lichess
   refresh — only the presentation level goes up.

---

## Addendum — Dec 28, 2026, 11:57 PM: NO DOORS. CARDS ONLY.
*Dad's word, same night, after seeing the premium build live: "no need
for door — everything under the door also — add as card format only."*

This overrides the door parts of the plan above. The governing layout
for `chess.html` is now:

- **The six-door deck is deleted.** There is no navigation layer of
  doors/rooms on the chess page at all.
- **One scrolling page of cards.** Every section that lived behind a
  door — Chess Home, My Chess Days, My Loop, Tournaments, The Lab,
  My Story — sits in the open, in card format, top to bottom. Scrolling
  is the navigation.
- The premium card spec above (scale, two-layer depth, one accent,
  restraint, both themes) is unchanged — it is now the *only*
  presentation language on the page, which is what "consolidate"
  meant all along.
- Section anchors keep their ids (`#view-days`, `#view-gamelab`, …) so
  links from the Hub and Fresh Drops still land on the right section —
  as a scroll position now, not a room.
- The Lab starts **open** in the flow (its own close-the-door button
  still works — that theatre is the Lab's toy, not the page's
  navigation). The separate Chess Lab page (`chess-lab/`) is untouched.

Ruling for future work: do not reintroduce doors, tabs, or any
"pick a room first" layer on this page. If a section grows, it grows
as more cards.

## Addendum 2 — Dec 29, 2026, 12:00 AM: EVERY CARD EXPLAINS ITSELF; OVERLAPS MERGED
*Dad's word: "explain what each contains in more details so Vihaan can
understand — if anything needs consolidation, do it for cards."*

Two rules now govern every card on the chess page:

1. **A card explains itself to an 8-year-old.** Big numbers first, then
   one or two warm, plain lines underneath saying what the card shows
   and what it means ("What is a rating? It's a number that shows how
   strong your chess is…"). No bare jargon survives: if a word needs an
   adult to explain it, the card explains it instead.
2. **Every fact lives exactly once**, in its most natural home.
   Snapshot vs history is not duplication (the Score card holds today's
   numbers; the Progress chart *pictures* the journey) — but a story
   told twice is.

Merges made in the Overview, and why:

- **2026 Season → merged into Rating Progress** ("Rating Progress —
  My 2026 Climb"). Season was a subset of the climb story: games,
  tournaments and the W/D/L record are the *evidence* under the chart,
  and the 2027 target (1400) now sits with the 900 goal line where a
  kid looks for "what's next." Six cards became five.
- **Player Profile → numbers removed.** It overlapped Score (810,
  +264, 1400 all repeated). Profile is now pure identity — who he is,
  where he plays, the GM-by-12 dream. Numbers live in the number cards.
- **Great Race** keeps all four standings rows (a race table without
  his own row is meaningless) — but the duplicate "rocket ahead"
  sentence under it was cut; the chase is explained once, at the top.

The final Overview set: Player Profile · US Chess Score · Lichess —
Live Ratings · Rating Progress — My 2026 Climb · The Great Race.
The Chess Days section also gained the one-line grade key in kid words
(A = slow, careful day · B = good, one fix · C = too fast).

## Addendum — Dec 29, 2026, 12:15 AM (Nishant): home grid + click-to-page

Governing layout changed again, superseding the one-scroll flow above:
the Chess HOME is a grid of cards and nothing else (one screen, no
scrolling); every card opens its topic as its own page (one active view
at a time, hash = view id, deep links preserved). Cards remain the only
presentation language — on the home grid and inside every topic page.

Root cause of the Dec 29 12:09 AM black/unstyled screenshot: ALL chess
card/theme CSS lived in two <style> blocks at the very END of <body>
(lines 1175 and 1366 of 1542). A render captured before the parser
reached them (progressive paint / stalled load) shows exactly that
screenshot — dark sublevel background, run-on unstyled content, default
buttons. Reproduced byte-for-byte by truncating the HTML before line
1175. Fix (commit 05b6635): both blocks moved into <head>, in force
before first paint. Layout restructure: commit 8f2a95b.

---

## Addendum 3 — Dec 29, 2026, 12:30 AM: PREMIUM GOES TO EVERY CHESS PAGE

*Dad's word: "also make more premium looking all chess pages — check
with sally." The card system grew up on Home and Overview and stopped
at the front door. The rest of the chess world is still living in the
old flat. Here is the audit, page by page, counted not vibes.*

### The audit (measured, per page)

- **My Chess Days / My Loop / Tournaments / Story (inside chess.html):**
  the views sit in `.panel` slabs from the old OS theme — small
  radius, 1px borders, the little shadow. Day cards and the week card:
  18px padding, 16px radius, one flat shadow (`0 4px 12px #0002`).
  Same house, cheaper furniture than the front rooms.
- **Chess Lab page (chess-lab/):** a different species — Comic Sans,
  3px cartoon borders, hard offset shadows (`0 4px 0`), orange-and-
  green accents. Charming. Not the same family as anything else here.
- **Game Room (gameroom.html):** 9px radii, 1px borders, **zero
  shadows** — the flattest page on the site; panels are graph paper.
  Dark only: no light theme exists at all.
- **Tactics, both packs:** 9px radii, 1px borders, one shadow on the
  board card and none anywhere else. Dark only.
- **Road to State:** the closest of the standalones — 18px radii and
  a real shadow — but 1px borders, and dark only.

### The ruling

1. The premium spec (22px radius, 1.5px borders, 26px padding,
   two-layer shadows, display-size numbers, ONE gold accent per card)
   applies to **every** chess surface, not just the front two rooms.
2. **Every chess page gets both themes.** Default light (Dad's
   standing word), a saved choice wins, the same `vihaan-theme` key
   everywhere, `?theme=` preview everywhere. A kid who picks dark on
   Chess gets dark on Tactics. One site, one memory.
3. The Lab page keeps its warmth — cream paper, rounded shapes —
   but loses the cartoon construction: Geist type, 1.5px borders,
   soft two-layer shadows, its orange pulled into the family's amber.
   The same house's playroom, not a different house.
4. The Game Lab *interior* inside chess.html (the clay room) stays
   exempt — a themed room by design, already ruled. Everything
   around it is not exempt.
5. Restraint rules unchanged: no new icon sets, no strobe, gentle
   hover lift only, reduced-motion kills it, one accent per card.
   If a page needs a second accent colour to look "premium," the
   layout is wrong, not the palette.

### Apply order

This addendum → chess.html views → chess-lab → gameroom →
tactics (both packs, one stylesheet) → road-to-state. Then
screenshots of every page in both themes, eyeballed, or it didn't
happen.
