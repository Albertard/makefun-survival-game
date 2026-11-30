[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Albertard/makefun-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Albertard/makefun-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
# Ashenwood — Survive Three Nights

A complete, original survival game for the browser. You are **Wren**, a forager alone in the Ashenwood. Gather wood, stone, berries and mushrooms by day, build a campfire and thorn fences, and survive **three nights of wolves** until dawn of Day 4.

Pure static files — no build step, no network requests, no libraries. Vanilla Canvas 2D graphics and synthesised WebAudio sounds. Open `game/index.html` from any static server and play.

## How to play

| Control | Action |
|---|---|
| W A S D / Arrows | Move Wren |
| Mouse click | Gather · attack · place building |
| Space | Swing axe at a nearby wolf |
| 1 / 2 | Choose campfire / thorn fence to build |
| F (or right-click) | Eat a berry (or mushroom) |
| E | Feed wood to a nearby campfire |
| Esc | Pause |
| R | Restart after game over / victory |
| M | Mute / unmute |

## Features

- **Day/night cycle** — one day lasts 150 seconds (90 s of daylight, 60 s of night). The HUD shows the clock, a sun/moon icon, and the day number. At night the world darkens and only Wren's lantern-light and campfire glow remain.
- **Health & hunger** — hunger drains steadily; starving drains health. Resting near a lit campfire slowly heals. Berries restore 25 hunger, mushrooms 15.
- **Gathering** — chop trees for wood, mine rocks for stone, pick berries from bushes and mushrooms from the forest floor. Every hit shakes the resource, bursts particles, and plays a synthesised chop or rustle.
- **Building** — campfires (3 wood + 2 stone) give light, warmth, healing and keep wolves away; thorn fences (2 wood) block them. A ghost preview follows the mouse and turns red on invalid ground. Feed a fire with wood (E) to keep it burning.
- **Threat** — wolves spawn at dusk (2–4 per night, more on later nights), chase Wren, and bite for 8 damage. The axe deals 20 damage; a wolf has 40 HP. Wolves fear campfire light and will not enter it. At dawn the pack leaves.
- **Win / lose** — survive until dawn of Day 4 to win; reach 0 health and the wood claims you. Both end screens show your full statistics.
- **Deterministic world** — the forest is placed with a seeded RNG (`?seed=` in the URL), so every seed gives the same Ashenwood and the same screenshots.
- **Synthesised audio** — chops, pickups, eating, building, growls, a howl at nightfall, dawn chimes, and a quiet night drone. All WebAudio, no audio files. Mute with M.
- **Screenshots** — deterministic scenes via `?shot=start|play|end&seed=1`; the game sets `window.__shotReady = true` when a scene has rendered.

## Run it

```sh
node serve.ts        # serves on http://localhost:8080
# then open http://localhost:8080/game/
```

Or serve `game/` with any static server (`python3 -m http.server`, `npx serve`, …).

## File structure

```
game/
  index.html          page shell (canvas + HUD text)
  src/
    config.js         all tunable numbers + hotbar + controls
    random.js         seeded RNG (mulberry32), URL seed/shot parsing
    input.js          keyboard + mouse state
    world.js          seeded placement of trees, rocks, bushes, ponds
    entities.js       wolves, buildings, particles, floating text
    audio.js          synthesised WebAudio effects + night drone
    game.js           state machine: clock, hunger, combat, win/lose
    render.js         canvas drawing: world, night, HUD, screens
    shots.js          deterministic screenshot scenes
    main.js           entry point: game loop + __shotReady
main.ts               copies game/ + screenshots/ to the output dir and
                      writes dossier.json via vendor/makefun-game.ts
serve.ts              tiny static server (Node stdlib, port 8080)
shots.json            the three screenshot scenes
screenshots/         1-start.jpg, 2-play.jpg, 3-end.jpg
vendor/
  makefun-game.ts     kit copy, unchanged
```

## Entry

Built for the make.fun bounty **best-survival-game-20261130-2200** ($100, deadline 2 Dec 2026 05:00 WIB). Entry by [Albertard](https://github.com/Albertard) — original game, art, sounds and names; nothing copied from any commercial game.
