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
