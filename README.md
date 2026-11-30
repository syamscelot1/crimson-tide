# CRIMSON TIDE — Make the best pirate game (make.fun)

[![Competition](https://make.fun/badge/best-pirate-game-20261130-1000.svg)](https://make.fun/c/best-pirate-game-20261130-1000)
[![Rank](https://make.fun/badge/best-pirate-game-20261130-1000/syamscelot1/crimson-tide/rank.svg)](https://make.fun/c/best-pirate-game-20261130-1000)
[![Reward](https://make.fun/badge/best-pirate-game-20261130-1000/syamscelot1/crimson-tide/reward.svg)](https://make.fun/c/best-pirate-game-20261130-1000)

Original 3D pirate game by Syams (@syamscelot1). Captain Mara Voss sails the
charted Red Sea: wind that changes how you sail, crew you assign between
sails / cannons / repair, cargo that trades against speed, broadside cannons
with the firing arc drawn on the water, enemy ships on the horizon, storms,
a ghost ship, treasure chests, ports for trading and repair, and 4 missions.

## Play

```
node serve.ts
# open http://localhost:8080
```

WASD / arrows — helm + sails · Space / click — fire broadside · E — dock ·
P — pause · M — mute.

## Files

| Path | Job |
|---|---|
| `game/index.html` | Page + HUD styles, loads vendor + src |
| `game/vendor/three.min.js` | Vendored Three.js (global THREE) |
| `game/src/config.js` | Constants, palette, ports, goods, missions |
| `game/src/state.js` | Game state + wind/cargo/crew systems |
| `game/src/sea.js` | Charted sea, sky, light, storm, islands |
| `game/src/ships.js` | Ship models + cannon arc on the water |
| `game/src/combat.js` | Cannon fire, balls, splashes, explosions |
| `game/src/enemies.js` | Enemy AI (chase/flee/patrol) + ghost ship |
| `game/src/trade.js` | Ports, trading, repair, docking |
| `game/src/audio.js` | Procedural WebAudio sounds, no assets |
| `game/src/hud.js` | HUD: wind compass, crew, cargo, chart, missions |
| `game/src/input.js` | Keyboard + mouse |
| `game/src/shots.js` | Deterministic `?shot=` staging + self-test |
| `game/src/main.js` | Boot, render loop, sailing, weather, camera |
| `main.ts` | Hand-in program (copies game/ + screenshots/, writes dossier.json) |
| `serve.ts` | Local static server for play-testing |
| `tools/take-shots.mjs` | Headless-Chromium screenshot runner |

## Screenshots

Staged deterministically with `?shot=` (see `shots.json`): `01-cover.png`
(all four criterion-1 elements in one frame), `02-battle.png` (broadside),
`03-storm-port.png` (storm + trading at Tortuga), `04-chart-night.png`
(night, ghost ship, fleet on the chart).

## Verify

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # two runs, byte-identical
node tools/take-shots.mjs                              # re-take screenshots
```

## Hand-in

`main.ts` (Node 22, stdlib only) + `vendor/makefun-game.ts` (kit copy,
unchanged). MIT licensed.
