# Claude Review — Emberwild (best-survival-game-20261130-2200)

Reviewer: Claude Opus 5.5 via Sub2API (custom.sub2api). Every round re-reads the code and
re-scores out of 100 (Completeness /25, Visuals /25, Playability /25, Code quality /25).
The gate is ≥ 90/100.

## Round 1 — 2026-12-01 ~01:35 UTC — 77/100

- Completeness 21/25, Visuals 19/25, Playability 20/25, Code quality 17/25.
- Findings: no win condition (score-runner, README is honest about it); no low-hunger
  warning; `Date.now()` in rock shake; a fresh 1280×720 lighting canvas allocated every
  frame at night; wolves linger ~1.8s into the new day; dead conditional in the click
  handler (both branches attack); `FIRE.wolfKeepOut` unused (110 hardcoded in entities.js);
  `Math.random()` in wolf walkPhase and particle bursts; dead `fakeInputless()` in shots.js;
  `game.js`/`render.js` oversized for "one job per file".
- Fixes applied (all 9 MUST FIX items):
  1. Click handler simplified: click on a resource in reach gathers, anything else swings.
  2. `entities.js` now uses `FIRE.wolfKeepOut` (+50 for the retreat offset).
  3. `drawRock` takes `time`; `Date.now()` gone from render.
  4. Seeded RNG threaded through: `createWolf(..., rng)`, `spawnBurst(..., rng)`,
     spike spark roll; `Math.random()` remains only as a fallback in `spawnBurst` and in
     `audio.js` noise (sound garnish, not simulation).
  5. Lighting canvas cached at module scope, cleared per frame.
  6. Wolves cleared the moment the day rolls over; the `dayT > 0.02` straggler check removed.
  7. `fakeInputless()` deleted.
  8. Low-hunger toast added (fires once below 20 hunger, re-arms above 30).
  9. HUD/title/game-over (+ `roundRect`/`bar`/`panel`) extracted from `render.js` into
     `ui.js` (249 lines); `render.js` keeps world drawing (530 lines).
- While fixing, a real bug surfaced and was fixed before round 2: `createWolf` never set
  `radius`, so `30 + w.radius` was `NaN` — wolves could never bite, spikes could never
  trigger, and the spear hit at any distance. Verified by a Node simulation: after the
  fix, a 6-wolf pack kills a 26-HP survivor in ~1.4s, and a night-1 survivor by a fire
  survives 40s at full HP. (Also added a wolf post-bite retreat so bites stagger.)
- Re-verified after the fixes: 4 screenshots re-rendered (no JS errors), interactive
  keyboard+mouse smoke test passes (gathered wood 3 + stone 3, ate a berry).

## Round 2 — 2026-12-01 ~02:00 UTC — 82/100

- Completeness 22/25, Visuals 21/25, Playability 20/25, Code quality 19/25.
- All 9 round-1 fixes verified in code; the wolf-`radius` bug fix verified (bites, spear
  range, spikes all work). Remaining MUST FIX (3 items):
  - Bug A (medium): double-splice in the spike-trap loop — a trap kill kept iterating
    over the remaining spikes with a stale wolf reference and could splice a second wolf.
  - Bug B (low): `spawnBurst` kept a `Math.random` fallback when `rng` was omitted.
  - Bug C (cosmetic): stale `render.js` module comment still claimed the title/game-over
    screens.
- Fixes applied:
  1. `break` after a trap kill in the spike loop (`game.js`).
  2. `spawnBurst` now requires `rng` (`const rnd = () => rng.next()`); zero `Math.random`
     left in `entities.js`. `rng` threaded through `gatherHit`/`attack`/`tryBuild`
     signatures and all their call sites in `stepGame`.
  3. `render.js` module comment corrected.
  4. Extras from the round-2 notes: P pause added (`userPaused`, separate from the
     shot-mode freeze; verified by a Playwright test — game time froze at 1.07s while
     paused and resumed after), and the game-over screen now shows a score breakdown
     (`Days 200 · Wolves 100 · Gathered 62 · Built 0` = 362, arithmetic checked).
- Caught while wiring pause: `render.js` used `SCREEN_PLAY` without importing it — fixed
  the import; the pause test then passed and all 4 screenshots re-rendered clean.
- Re-verified after the fixes: 4 screenshots re-rendered (no JS errors), pause test
  PASS, interactive smoke test passes.

## Round 3 — 2026-12-01 ~02:30 UTC — 87/100

- Completeness 23/25, Visuals 22/25, Playability 21/25, Code quality 21/25.
- All 3 round-2 fixes verified; pause logic and score-breakdown arithmetic verified.
  Remaining MUST FIX (4 items):
  1. `createWolf` still had an `rng ?` fallback guard.
  2. Dead post-splice guard `if (i >= game.wolves.length) continue;` in the wolf loop.
  3. README controls table missing P.
  4. `game.time` freeze if `SCREEN_OVER` were ever reached with `userPaused = true`.
- Fixes applied, with two corrections to the reviewer's suggestions (verified, not blindly
  applied):
  1. `createWolf` now requires `rng` (`walkPhase: rng.range(0, 6)`).
  2. The post-splice guard was NOT dead — removing it outright would have let a
     trap-killed wolf bite posthumously in the same step (the `break` exits only the
     inner spike loop). Replaced with the precise `if (w.hp <= 0) continue;` after the
     spike loop.
  3. README controls table now lists P.
  4. The reviewer's literal fix (`else game.time += STEP`) was WRONG: it made time
     advance while paused on PLAY (pause test failed, screenshots shifted). Correct fix:
     `else if (game.screen === SCREEN_OVER) game.time += STEP;` — pause test passes
     again and screenshots are back to their verified frames.
  5. Extra from the playability notes: first wolf of a night now waits 6s after dark
     (`spawnTimer: 6`), a small grace period for night 1.
- Re-verified after the fixes: 4 screenshots re-rendered (no JS errors), pause test
  PASS, interactive smoke test passes, night shot re-inspected visually.

## Round 4 — 2026-12-01 ~02:55 UTC — 90/100 ✅ GATE PASSED

- Completeness 24/25, Visuals 22/25, Playability 22/25, Code quality 22/25.
- All 4 round-3 fixes verified; pause/time chain and trap-kill guard verified correct.
  Remaining MUST FIX (3 small items, all applied below — no further round run, the
  gate is already met and each fix is covered by the re-verification suite):
  1. `spawnTimer` not reset at dawn (night 2+ grace was a leftover value).
  2. `stepWolf` returned distance-to-target, not distance-to-player (bite check could
     miss a retreating/fire-avoiding wolf standing next to the player).
  3. HUD hint bar omitted P.
- Fixes applied:
  1. `game.spawnTimer = 6` in the dawn block (`game.js`).
  2. `stepWolf` now returns post-step distance to the player (`entities.js`).
  3. HUD hint now reads `… · Q Eat · P Pause · M Mute` (`ui.js`).
- Re-verified after the fixes: 4 screenshots re-rendered (no JS errors), pause test
  PASS, interactive smoke test passes, end-scenario simulation still dies to wolves
  at ~1.3s (score 362), night shot re-inspected visually (HP 86 — a bite landed,
  proving the new bite-distance logic works).
