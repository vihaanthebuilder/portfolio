# UX Plan — Animation Pass (Sally, Dec 29, 2026)

Source: @maxinspo's X post listing 9 React UI animation libraries. This site is
**static HTML/CSS/JS — no React, no libraries get installed.** We steal the
techniques, not the packages. Total added weight target: under 4 KB per page,
CSS `transform`/`opacity` only, zero new external scripts. The page was just
slimmed from 1.1 MB to 72 KB; this pass does not give that back.

## The inventory — what exists today

- `chess.html` — cards already lift 2px on hover (`.15s ease`). No entrance
  motion, numbers are static text, theme toggle swaps instantly.
- `index.html` — hero title appears in one block. Top nav (`.pillbar`)
  **already has real liquid glass**: `rgba(17,17,18,.74)` +
  `backdrop-filter: blur(20px) saturate(120%)`. It only lacks the glass edge.
- `gameroom.html` — the 810/1000 goal bar is a native `<progress>` sitting at
  its final value. Nothing moves.
- Every page already honours `prefers-reduced-motion` somewhere. This pass
  plugs into that rule, it does not invent a second one.

## Motion foundation — three curves, used everywhere, no others

| Token | Curve | Job |
|---|---|---|
| `--ease-spring` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | playful pops: card entrance, toggle bounce |
| `--ease-spring-soft` | `cubic-bezier(0.34, 1.30, 0.64, 1)` | hover settle, press return |
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | smooth entrances, count-ups, bar fill |

Durations: entrance 550ms · stagger 60ms per card · hover 220ms · press-down
120ms / spring-back 350ms · count-up 900ms · goal bar 1000ms. Nothing on this
site animates longer than 1 second. A kid should never wait for a decoration.

## Technique → page map

1. **NumberFlow (rolling digits) → chess Overview + Game Room goal.**
   Count-ups on first reveal only (IntersectionObserver), 900ms ease-out,
   final frame writes the exact value. Targets: Overview `810 / 817 / 782`
   and Lichess Classical `1611`; Game Room goal number `810` beside its bar.
   The count reads its target from the live DOM at trigger time — if Sync
   already wrote a fresher number, we count to that. If anything else writes
   the element mid-count, the count aborts. It never runs twice.
2. **Motion / spring physics → card hovers and presses.** Existing 2px lift
   keeps its distance but swaps `ease` for `--ease-spring-soft` so cards
   settle instead of stopping. Press-down: `scale(.97)` on `:active` for
   home cards, overview cards, Sync, theme toggle, week-filter buttons,
   back pill (chess) and `.btn` / `.gr-button` (index / Game Room).
3. **Bézier easing → the foundation above.** No animation ships without one
   of the three tokens. `ease` and `linear` are banned in this pass.
4. **Magic UI micro-interactions → buttons.** The press-down in (2), plus
   the Sync button gets a one-shot pulse ring while it is the page's primary
   action — no, cut that. Press-down only. One micro-interaction, done well.
5. **Liquid Glass → index top nav.** Glass already exists (see inventory).
   Add only the missing piece: a 1px top sheen
   (`inset 0 1px 0 rgba(255,255,255,.14)`) so the bar reads as a pane of
   glass, not a dark strip. Nothing else changes; readability is untouched.
6. **React Bits letter reveal → index hero title.** "Welcome to Vihaan's
   World." splits into per-letter spans at runtime (markup untouched),
   each letter rises 0.3em and fades in, 30ms stagger, 450ms spring —
   whole title done in ~1.2s, once, on load. Spaces stay real spaces so
   the line still wraps and reads correctly to screen readers via the
   original text (spans are `aria-hidden` clones are overkill here — the
   split spans keep the text itself, no duplication).
7. **Animate UI bouncy toggles → chess theme pill.** On click, the ☀️/🌙
   pill pops: scale 1 → 1.22 → 0.94 → 1 over 450ms on `--ease-spring`.
   The theme itself still swaps instantly; only the pill celebrates.
8. **affectUI → reference only.** Its lesson is restraint: one accent,
   consistent radii, nothing decorative that isn't also informative.
   Already this site's premium-card rule. No code.
9. **dnd kit → NOT this pass.** Drag-and-drop on a touch-first kid site
   with click-to-page cards is a navigation risk, not a delight. Parked
   as a future idea for the Game Lab only, with its own plan.

## Page-by-page build list

- **chess.html** — motion tokens + card entrance (`.home-cards.go`,
  60ms stagger, plays once, `animationend` retires it so view-switching
  never replays it) + hover/press upgrade + theme-pill pop + count-ups
  (`data-countup` on the three Overview stats and `#li-classical`).
- **index.html / assets/index.css** — hero letter reveal + nav glass
  sheen + `.btn:active` press. Letter splitter is ~20 lines inline at the
  end of `<body>`; if JS or reduced-motion says no, the title is simply
  the title — it is never hidden waiting for permission to appear.
- **gameroom.html / gameroom.css / gameroom.js** — goal `<progress>` gets
  `id="goal-progress"`, the `810` in its sentence gets `id="goal-count"`.
  On first reveal the bar fills 0 → 810 over 1000ms with a soft spring
  overshoot (~+2%) and the number counts in sync; both land exactly on
  810. Reduced motion: bar and number stay at their authored final values.

## Hard rules for this pass

- `prefers-reduced-motion: reduce` kills every new animation, transition
  and count-up (CSS media query + JS `matchMedia` check). Final states
  are the authored states.
- Sync is sacred: `chess-loop.js` writes `#li-classical` and
  `#rank-lichess` directly. Count-ups run once, read live values, abort
  on foreign writes, and never touch `#rank-lichess`.
- No text, number, link or layout changes. Light theme stays default on
  chess pages; every new rule must read correctly in both themes.
- Phone check: `scrollWidth == clientWidth` at 390px on chess home.
- Verify with real screenshots, both themes, final numbers read off the
  rendered page: 810 / 817 / 782 / 1611, goal bar at 810/1000.
