# Lumen Wings — 6 modes · 12 campaign missions · 6 biomes · 5 aircraft · 15 achievements

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/AstraNex325/lumen-wings-flight-game/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/AstraNex325/lumen-wings-flight-game/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

Lumen Wings is a complete flight game in one static page: **6 modes**,
a **12-mission campaign** with 3-star grading and unlock progression,
**6 biomes**, **5 aircraft** with distinct handling and liveries, and
**15 achievements** with a persistent logbook. Fly a bright stylised
low-poly world — the harbour town of Port Lumen with its lighthouse,
piers and sailboats, patchwork fields, a golden river canyon, snowline
alpine ridges — with the aircraft large in chase view, round analog
gauges lit (airspeed, attitude, altimeter, heading, VSI, RPM),
speed/altitude tapes, a compass strip with objective bug, a minimap,
and altitude, speed and heading always on the HUD. Every flight starts
airborne, aimed at its first objective. No build step, no network, no
external assets: open `game/index.html` in desktop Chrome and fly.

![Ring Race over Port Lumen](screenshots/1-coast-ring-race.jpg)
![Canyon Slalom in Ember Canyon](screenshots/2-canyon-slalom.jpg)
![Dusk final approach to the harbour runway](screenshots/3-dusk-harbor-landing.jpg)
![Sky orbs over the Alpine Crown](screenshots/4-alpine-orbs.jpg)

## Modes (6) + campaign (12 missions)

| Mode | Objective | Sky / aircraft |
| --- | --- | --- |
| Ring Race | 12 glowing rings, centre hits build combo | Emerald Coast · Vandal Sport Jet |
| Mail Courier | 6 crate drops on village pads, wind bends the fall | Sunmeadow Vale · Mule Cargo Twin |
| Canyon Slalom | 10 gates down Redwall Gorge at golden hour | Ember Canyon · Firefly Biplane |
| Harbor Landing | dusk final approach scored /1000 with grade + notes | Lantern Harbor · Kestrel Trainer |
| Storm Run | 8 beacon gates in rain, lightning, crosswind | Storm Isles · Mule Cargo Twin |
| Free Flight | 14 sky orbs, no fail state, any biome/aircraft | your pick · Albatross Glider |

The campaign tours every biome and aircraft: harbour rings, mail
rounds, gorge runs, a lantern-lit landing, alpine orbs, a storm
crossing and a dusk finale over the harbour.

## Biomes (6)

Emerald Coast (harbour town, lighthouse, patchwork fields), Ember
Canyon (mesa bands, winding river gorge), Lantern Harbor (dusk runway
lights, lit windows, moon), Alpine Crown (snowline ridges, pine
valleys), Storm Isles (rain, lightning, black isles), Sunmeadow Vale
(rolling hills, sunflower fields). Each biome has its own sky, light,
analytic terrain heightfield, palette, landmarks and weather.

## Aircraft (5)

Kestrel Trainer (forgiving white-and-orange prop), Vandal Sport Jet
(fast, slippery, red-striped), Albatross Glider (long teal wing, sips
fuel), Mule Cargo Twin (twin props, tough hull), Firefly Biplane
(golden double wing, turns on a coin). Cruise and stall speeds, climb
power, agility, drag, fuel burn and hull all differ and feed the flight
model directly; each model is drawn with its own wings, canopy,
cheatlines, nav lights and prop/jet details.

## Flight model and HUD

Throttle, drag, flaps, gear and brake; climbing bleeds speed, diving
gains it; stall warning with nose drop; bank and G load; fuel burn and
dead-stick gliding; hull damage; wind on courier and storm sorties.
Scoring covers ring centre/rim/miss with combo multipliers, cargo drop
accuracy bands, orb collection, and landing sink/centreline/speed/zone
with PAPI-style glide lights. The HUD shows an objective banner with
live progress (RING 4/12, GATE 5/10), compass tape with objective bug,
speed/altitude tapes, six lit round gauges, minimap, objective marker
with distance, score and combo, fuel/hull/throttle bars, gear/flap/
brake chips, stall and pull-up warnings, and a wind readout.
Procedural WebAudio provides engine, wind, chimes and thunder.

## Controls

| Keys | Action |
| --- | --- |
| Arrow keys / WASD | bank, turn, pitch (down = climb, flight-stick style) |
| Shift / Ctrl | throttle up / down |
| G / F / B | landing gear / flaps / brake |
| Space | drop mail crate |
| C | chase / cockpit camera |
| R / P / H / M | restart / pause / help / mute |
| Mouse drag | optional steering |

## Run it

```sh
node serve.ts          # serves game/ on http://localhost:8080
```

Or open `game/index.html` through any static file server. Progress
(campaign stars, achievements, logbook stats) persists in
`localStorage`.

## Layout

- `game/index.html` — page shell, menu, campaign list, help/pause/results
- `game/src/data.js` — 6 biomes, 5 aircraft, 6 modes, 12 missions, 15 achievements
- `game/src/sim.js` — pure simulation: heightfields, flight model, scoring, courses
- `game/src/render.js` — software 3D renderer: terrain, town, aircraft, gauges, HUD
- `game/src/main.js` — game shell, sortie logic, persistence, screenshot staging
- `game/src/audio.js` — procedural WebAudio engine/wind/chimes/thunder
- `main.ts`, `vendor/makefun-game.ts` — make.fun entry point and vendored dossier builder
- `screenshots/` — four real in-game renders (coast, canyon, dusk landing, alpine)

Screenshot scenes are staged deterministically with `?shot=coast`,
`?shot=canyon`, `?shot=dusk` and `?shot=alpine` (see `shots.json`);
they are honest renders of the shipped game, mid-action with the HUD lit.

## License

MIT — see [LICENSE](LICENSE).
