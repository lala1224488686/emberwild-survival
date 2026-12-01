# Emberwild — Last Light of the Vale

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/lala1224488686/emberwild-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/lala1224488686/emberwild-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

A top-down wilderness survival game. One survivor, one vale, one rule: make it through the night. Chop wood, mine stone, pick berries by day; raise a campfire before dark, set spike traps on the approaches, and hold the line when the wolves come out of the trees. Health, hunger, a day/night cycle with a real dawn and dusk, a small inventory, building, and a score that counts the days you lived.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser. No build step, no network requests — every file the game loads lives under `game/`.

## How to play

| Action | Key / Mouse |
|---|---|
| Walk | WASD / Arrow keys |
| Chop, mine, pick, attack | Click (aims the spear at the cursor) |
| Gather nearby | E or Space |
| Spear swing | F |
| Eat berries (+34 hunger) | Q |
| Build campfire (5 wood + 2 stone) | 1, then click open ground |
| Build spike trap (4 wood) | 2, then click open ground |
| Cancel placing | Esc |
| Mute | M |
| Pause / unpause | P |
| Restart after death | R |

## Surviving the vale

- **Day** (06:00–18:00) is for gathering. Trees give wood, rocks give stone, berry bushes give food and regrow. A campfire costs 5 wood and 2 stone; it heals you nearby and wolves will not step inside its ring.
- **Night** (18:00–06:00) belongs to the wolves. They spawn at the treeline and hunt you; two spear hits drop one, and a kill is worth meat. Spike traps wound and slow anything that steps on them.
- **Hunger** drains all the time. Eat berries with Q; at zero hunger your health starts to fall. Standing by your fire slowly heals you.
- **Score**: 100 per day survived, 25 per wolf slain, 2 per resource gathered, 15 per thing built.

## Demo shots

The screenshots under `screenshots/` are real renders of this code, staged through the game's own rules with a deterministic autopilot:

```sh
node serve.ts
# then open, one at a time:
# http://localhost:8080/?shot=start&seed=1    title screen over a dawn vale
# http://localhost:8080/?shot=gather&seed=1   daytime chopping, wood in the pack
# http://localhost:8080/?shot=night&seed=1    night at the campfire, wolves closing in
# http://localhost:8080/?shot=end&seed=1      game over on the third night
```

## Files

- `game/` — the playable game as static files (`index.html` + `src/*.js`, one job per file, no libraries, no network)
- `main.ts` — the entrypoint: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, copied unchanged
- `screenshots/` — 4 real renders of the game (1280×720)

---

<sub>Entered on [make.fun](https://make.fun/?ref=nz31d7s3&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
