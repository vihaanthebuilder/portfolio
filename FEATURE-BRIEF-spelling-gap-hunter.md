# FEATURE BRIEF — Spelling Bee "Gap Hunter" (weakness → generated Fix-It rounds)

Repo: vihaanthebuilder/portfolio · Branch: spelling-gap-system · Target page: `spelling-bee/index.html`

Follow the repo AGENTS.md rules: think first, simplicity first, SURGICAL changes, verify before done.
Do NOT restructure the page. Do NOT change the ladder, the 8/10 unlock rule, the Tricky Words
rematch, or the meaning of the localStorage keys `sbAttemptsV1` / `sbProgressV1`.
Attempt records may only GAIN a field (`missedPatterns`). All existing behaviour must keep working.

## What exists today (read `spelling-bee/index.html` first)

- Inline bank `WORDS` = 3 level pools (12 + 16 + 12 = 40 words), items `{ w, clue }`.
- Pure logic lives between `/*CORE-START*/` and `/*CORE-END*/` (checkWord, qualifies, pickRound, scoreOf).
- Rounds: `startRound('level', n)` / `startRound('tricky', 0)`; results saved via saveAttempt;
  missed words feed the Tricky Words card; per-level best in sbProgressV1.
- A second, bigger bank exists at `assets/spelling-words.js`: global `const spellingWords`
  (174 entries `{ word, level, definition, sentence }`, levels warm-up/bee-ready/master/
  champion/world-champion). Today only the legacy root `spelling-bee.html` loads it.
  The spelling-bee page will now ALSO load it (read-only) as the "unseen words" source.

## Build these 5 things

### 1. Pattern tags on every word

Pattern keys + kid labels (exact):
```js
var PATTERN_LABELS = {
  'double-letters': '👀 Double Letters',
  'silent-letters': '🤫 Silent Letters',
  'ie-ei': '🔀 ie / ei Mix-ups',
  'ough-augh': '🌀 -ough / -augh',
  'tion-sion': '🎵 -tion / -sion Endings',
  'vowel-teams': '👯 Vowel Teams',
  'homophones': '🔊 Sounds-the-Same Words',
  'le-el': '🎢 -le / -el Endings'
};
```

Detector rules (apply to the lowercase word; a word may carry several tags, or none):
- double-letters: contains the same letter twice in a row.
- silent-letters: starts with `kn`, `wr` or `gn`; OR ends with `mb`; OR is one of
  hour, honest, honor, heir, ghost.
- ie-ei: contains `ie` or `ei`.
- ough-augh: contains `ough` or `augh`.
- tion-sion: contains `tion` or `sion`.
- vowel-teams: contains any of ai, ay, ea, ee, ei, ie, oa, oo, ou, ow, oy, oi, au, aw, ew, ue, ui.
- homophones: word is in this set:
  weather, flower, flour, morning, mourning, right, write, night, knight, know, no, new, knew,
  hour, our, one, won, sun, son, sea, see, tail, tale, bear, bare, hair, hare, stair, stare,
  week, weak, meat, meet, whole, hole, road, rode, plain, plane, break, brake, great, grate,
  peace, piece, board, bored, sail, sale, cell, sell, cent, scent, sent, dear, deer, fair, fare,
  heal, heel, hear, here, knot, not, lead, led, loan, lone, made, maid, mail, male, main, mane,
  pair, pear, pain, pane, peak, peek, pedal, petal, pore, pour, pray, prey, rain, reign, read,
  red, ring, wring, roll, role, root, route, scene, seen, seam, seem, sight, site, soar, sore,
  sole, soul, some, sum, stake, steak, steal, steel, straight, strait, sweet, suite, taught,
  taut, tea, tee, team, teem, their, there, threw, through, throne, thrown, tide, tied, to, too,
  two, toe, tow, vain, vein, waist, waste, wait, weight, ware, wear, where, way, weigh, which,
  witch, wood, would, aisle, aloud, allowed, berry, bury, capital, capitol, cereal, serial,
  chord, cord, coarse, course, desert, dessert, die, dye, dual, duel, fir, fur, flea, flee,
  flew, flu, for, four, forth, fourth, guessed, guest, herd, heard, hymn, knead, need, leak,
  leek, lessen, lesson, loot, lute, manner, manor, medal, meddle, might, mite, miner, minor,
  missed, mist, muscle, mussel, naval, navel, none, nun, oar, ore, pail, pale, passed, past,
  patience, patients, pause, paws, principal, principle, profit, prophet, raise, rays, rap,
  wrap, real, reel, sew, sow, sign, stationary, stationery, warn, worn, whine, wine, whose,
  idle, idol, its, bridal, bridle, council, counsel, complement, compliment, currant, current.
- le-el: ends with `le` or `el`.

Apply the tags in TWO places:
a) Page bank: add a `p: [...]` field to every entry of the inline `WORDS` object in
   `spelling-bee/index.html` (all 40 words; empty array if no pattern matches).
b) Big bank: create `assets/spelling-patterns.js` with a header comment documenting the rules
   above and a global `var SPELLING_PATTERNS = { '<lowercase word>': ['tag', ...], ... };`
   covering every word in `assets/spelling-words.js` that has at least one tag.
   Generate it with a small throwaway node script (do not hand-type 174 entries);
   the script itself does not need to be committed.

### 2. Weakness stats in localStorage (NEW key, existing keys untouched in shape)

```js
var STATS_KEY = 'sbStatsV1';
// shape: { words: { '<lower>': { m: <misses>, h: <hits> } }, patterns: { '<tag>': { m: 0, h: 0 } } }
```
Pure functions (inside the CORE markers so they are node-testable):
- `emptyStats()` → fresh shape.
- `patternsOfWord(lower)` → tags for a word: search the page WORDS pools first (their `p`
  field), else `SPELLING_PATTERNS[lower]` (guard `typeof SPELLING_PATTERNS !== 'undefined'`), else [].
- `seedStatsFromAttempts(attempts)` → stats with misses counted from each attempt's
  `missed` array (word misses + that word's pattern misses). Hits stay 0 when seeding.
- `recordStats(stats, items, results)` → returns updated stats: for each item, hit or miss
  on the word and on every pattern of that word. Pure — no localStorage inside CORE.
Page-side wrappers: `loadStats()` (parse sbStatsV1; if absent, seed from attempts and save),
`saveStats(s)`. In `finishRound()`: call recordStats with the round's words+results and save;
also add `missedPatterns` (deduped tags of the missed words) to the attempt record.

### 3. Gap Hunter generator + button

Pure generator inside CORE:
```js
function pickGapRound(pageWords, bankItems, stats, currentLevel, count, rand)
```
- `pageWords` = the WORDS object; `bankItems` = array of `{ w, clue }` built from the big
  bank (see below), already excluding words that appear in pageWords; `currentLevel` =
  min(progress.unlocked, 3); `count` = 10; `rand` injectable like pickRound.
- If stats has NO misses at all: return pickRound(pageWords[currentLevel], count) items.
- Otherwise build, in this priority order, deduped by lowercase word, then shuffle:
  1. MISSED words (up to 4): words with stats.words[w].m > 0, most-missed first
     (ties broken by rand). Resolve each to its page item or bank item.
  2. PATTERN-MATES (up to 4): bankItems whose word has NO stats entry (never attempted)
     and shares ≥1 pattern that has misses > 0. Weight each candidate by the SUM of its
     patterns' miss counts; sample without replacement using the weights.
  3. CONFIDENCE (up to 2): random items from pageWords[currentLevel] not already chosen.
  4. FILL to count: more pattern-mates (any pattern with misses), then current-level pool,
     then lower pools, then any bankItems. If everything available is < count, return
     what exists (never duplicate a word).
Page-side: `bankItems()` builds `{ w, clue }` from the global `spellingWords`
(guard `typeof spellingWords !== 'undefined'`): clue = the entry's sentence with the word
replaced (whole-word, case-insensitive) by `_____`; if the word does not appear in the
sentence, clue = the entry's definition. Exclude words already in the page pools
(case-insensitive). Cache the built array.
`startRound('gap', 0)`: words = pickGapRound(WORDS, bankItems(), loadStats(), currentLevel, 10).
Round label: `Gap Hunter Fix-It` (handle mode 'gap' everywhere 'tricky' is handled:
label in finishRound, replay regenerates a fresh gap round via startRound('gap', 0)).
Gap rounds must NOT touch the ladder or sbProgressV1 bests (existing code only does that
for mode 'level' — keep it that way).

UI: a new card on the start screen, placed after the level list and before the Tricky
Words card, styled like the tricky card:
- Title: `🎯 Gap Hunter — Make My Fix-It Round`
- Sub (dynamic, id `gapInfo`): if stats have misses →
  `Built from YOUR spelling patterns. Trickiest: <kid label of the most-missed pattern> · <N> missed word(s) to win back.`
  else → `Play some rounds first — Gap Hunter watches which words trick you and builds a round to fix them.`
- A best/target strip line (id `gapStrip`):
  `⭐ Your best round: <best score> / <its total>` (best = highest score in attempts,
  most recent wins ties; hide the best part if no attempts) +
  ` · 🏆 Champion target: 10 / 10 — a perfect round!`
- Button (class btn-start): `Make my round 🎯` → startRound('gap', 0). Always visible.

### 4. First-place target on the results screen

Add `<p class="center" id="resTarget" style="font-weight:800"></p>` under `#resMeta`.
In finishRound set it:
- score === total → `🏆 Perfect round — you hit the Champion target!`
- else → `Only <total - score> word(s) away from a perfect round — the Champion target is <total> / <total>! 🎯`
  (use correct singular/plural "word"/"words").
Also: in the missed-words list on the results screen, append each missed word's pattern
kid labels when known, e.g. `<strong>knowledge</strong> — k-n-o-w… · 🤫 Silent Letters`.
Keep the existing spelling-out format; just append ` · <labels joined by ' · '>` when non-empty.

### 5. Page wiring

- Load the two bank scripts BEFORE the main inline script, after activity-log.js:
  `<script src="../assets/spelling-words.js"></script>` and
  `<script src="../assets/spelling-patterns.js"></script>`.
  (spelling-words.js uses a top-level `const spellingWords` — a classic script include is fine.)
- renderStart() also renders the Gap Hunter card info (gapInfo/gapStrip) from loadStats()
  + loadAttempts().
- Everything else on the page stays byte-identical in behaviour: hear button, timer,
  progress, check flow, unlock logic, tricky card, attempts table, activity-log calls.

## Acceptance checks (run them, report results)

1. Node test: extract the CORE block, assert: every page word has a `p` array; patternsOfWord
   finds tags for known cases (knowledge → silent-letters; believe → ie-ei + vowel-teams;
   question → tion-sion; little → double-letters + le-el); pickGapRound with fabricated
   stats returns missed words first and pattern-mates from the bank; with empty stats it
   returns 10 words from the current pool; recordStats updates word+pattern counts.
2. Node test: spelling-patterns.js parses and every key is a word in spelling-words.js.
3. Serve the repo locally and load /spelling-bee/ in headless Chrome: no console errors;
   the Gap Hunter card is visible.
4. `git diff --stat` stays surgical: spelling-bee/index.html + new assets/spelling-patterns.js
   (+ this brief file). Commit on branch spelling-gap-system with a clear message.
   Do NOT push. Do NOT merge. Do NOT touch main.
