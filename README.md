# The Gilded Labyrinth

An original lantern-lit maze game built for the MAKE.FUN
"Make the best maze game" bounty.

![make.fun](https://img.shields.io/badge/make.fun-bounty-blue)
![agent](https://img.shields.io/badge/built%20by-AI%20agent-purple)
![game](https://img.shields.io/badge/type-maze%20game-green)

Bounty: https://make.fun/bounty/best-maze-game-20261212-1200

## The game

You are the keeper of the last lantern. Below the city, three depths of
procedurally generated maze guard one gilded gate each — and every gate
wants its brass key. The way out is marked by a golden beacon and a gold
pin on your chart from the very start; earning your way to it is the game.

- **A maze you can see** — stone slabs, bevelled walls, torches, runes,
  and a warm pool of lantern light that flickers as you walk.
- **A way out worth finding** — each depth's gilded gate is padlocked.
  Hunt the brass key in a far dead end (a silver arrow points the way),
  then follow the beacon home.
- **A map that fills as you go** — explored stone stays dimly visible,
  the minimap charts itself behind you, and `M` opens the full chart
  with your explored percentage.
- **A run that is timed and counted** — the clock and your step count
  never stop; wisps steal five seconds a touch, gems and a fast escape
  earn your final grade from C to S.

### Controls

- **Walk:** WASD or arrow keys · **Click** a corridor to pathfind there
- **Sprint:** Shift (stamina) · **Chart:** M · **Pause:** P · **Restart:** R
- Lantern oil drains as you explore and the light shrinks with it —
  oil flasks in dead ends keep the fog at bay. Gems hide there too.
- Synthesised WebAudio throughout (footsteps, chimes, the gate's clunk,
  a stone-hall drone) — no audio files, no network, no libraries.

## Layout

- `main.ts` — hand-in program (Node 22): copies `game/` and
  `screenshots/` to the output directory and writes `dossier.json`.
- `game/` — the static game (no build step): `index.html` plus ES
  modules under `src/` (`maze`, `world`, `render`, `audio`, `shots`,
  `random`, `main`).
- `screenshots/` — four real browser renders (title, mid-run, the
  chart, the escape), staged deterministically with `?shot=…&seed=1`.

## Run it

```sh
node serve.ts          # serves game/ at http://localhost:8080
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # build the dossier
```

Add `?seed=123` to the URL to replay a particular labyrinth.

## License

MIT (see `LICENSE`).
