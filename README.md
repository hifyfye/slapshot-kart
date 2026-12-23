[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/hifyfye/slapshot-kart/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/hifyfye/slapshot-kart/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

# SLAPSHOT KART — Drift. Charge. Shoot.

An original ice-rink kart racer in static HTML and JavaScript. There is no
network access, no CDN and no external art or audio: the 3D track, karts,
effects and sounds are generated in code.

**The hook:** drifting through a corner banks a hockey puck. Pucks are
ammunition — press SPACE to slapshot one at a rival and spin them out on
the ice. Drift well, shoot straight, cross the red line first.

## Play

Open `game/index.html` in a desktop browser. Or serve the folder locally:

```bash
cd game
python3 -m http.server 8080
# open http://localhost:8080
```

| Action | Keys |
|---|---|
| Drive / brake-reverse | `W`/`↑`, `S`/`↓` |
| Steer | `A`/`D` or `←`/`→`, or hold the mouse and steer by pointer |
| Toggle chase / top-down camera | `C` |
| Drift-charge (hold in a corner) | `SHIFT` |
| Slapshot a puck | `SPACE` |
| Reset kart to track | `R` |
| Start race from the menu | `ENTER` or the start button |

Touch controls appear automatically on coarse-pointer devices while racing:
auto-gas, drag steering, hold-turn drift, and SHOOT / DRIFT / BRAKE / GAS
badges. Portrait and landscape layouts use a compact HUD and responsive
camera.

## What's in the game

- **3 circuits × 2 directions = 6 layouts** — Rink Royale, Frozen Lake GP
  and Midnight Arena; the menu's DIRECTION toggle runs each in reverse.
- **8 racers, 3 laps**, live standings, lap counter, race clock, best lap,
  minimap, speedometer and podium results.
- **Drift system** — grip drops while drifting; a full charge pays a boost
  and a puck, a half charge pays a small boost.
- **Slapshot combat** — pucks ricochet off the boards and spin out whoever
  they hit. AI rivals collect pucks and shoot when a target is ahead.
- **Track furniture** — puck pickups, boost pads, cracked ice, deep snow,
  board scrapes and kart-to-kart contact.
- **Low-poly 3D chase camera** — a canvas polygon pipeline with a 3D ribbon
  track, board walls, grandstands, pines, signs and modelled karts, plus an
  opening overview/dive/countdown cinematic.
- **Conditions** — clear, heavy snowfall and dusk, each with gameplay
  effects. Midnight Arena adds floodlight pools and headlights.
- **Championship and medals** — 10-8-6-5-4-3-2-1 points across races,
  results table, and persistent gold/silver/bronze medals.
- **Presentation** — snow spray, boost flames, screen shake, final-lap
  callouts, WebAudio synth sounds and a blue-white puck trail.

## Entry layout

- `game/` — the complete offline game: `index.html` and modules under
  `game/js/` (`tracks`, `input`, `physics`, `ai`, `scenery`, `camera3d`,
  `hud`, `main`).
- `screenshots/` — four real render captures: cover race, opening
  overview, countdown close-up and night race.
- `main.ts` — Node 22 entrypoint. It copies `game/` and `screenshots/` to
  `/output` and writes `/output/dossier.json` with the vendored
  `buildDossier`.
- `vendor/makefun-game.ts` — the kit's copy, unchanged.
- `LICENSE` — MIT.

Local hand-in:

```bash
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts
```
