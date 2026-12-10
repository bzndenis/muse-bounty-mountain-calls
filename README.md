# When the Mountain Calls: The ASCII Roguelike

[![make.fun](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/bzndenis/muse-bounty-mountain-calls/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/bzndenis/muse-bounty-mountain-calls/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

An original desktop browser roguelike drawn in ASCII, built for the
[make.fun bounty "When the Mountain Calls: The ASCII Roguelike"](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890).

One adventurer, `@`, crosses a seeded mountain pass of nine connected regions,
one keyboard turn at a time. Each seed sets a single quest — recover a relic,
break a curse, or drive out a beast. A true clue from the hermit points the
way, the gear found in the pass gets you past the danger (rope over chasms,
ward-charm through curse-fog, lantern in the dark, crampons on snow), and the
pass changes behind you on the way home: rockfall blocks the old way, a new
cut opens, fog rolls in. Death ends the run, and the run reports its outcome.

## The tactical choice in an ordinary encounter

Every foe asks something different of you:

- **Cave bat** — weak, but it crowds you. Light a torch (`t`) and it flees.
- **Mountain goat** — charges in a straight line. Sidestep so it slams into
  rock and is stunned, then strike.
- **Stone wight** — slow and strong. Fight it head-on, or lure it onto a
  crumbling ledge (`:`): the ledge holds your weight, not a wight's.
- **Snow wolf** — hunts in pairs. Kill it fast, or retreat; more will come.

Attacks cost stamina; waiting (`.`) recovers it. Herbs (`e`) heal. Ice (`=`)
slides you a tile further — use it, or be carried by it.

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

Move: arrows / WASD / `hjkl` — one key, one turn. `.` wait, `e` eat herbs,
`t` light torch, `?` help. `?seed=N` fixes the pass; `?shot=start|encounter|
return|end&seed=N` stages a scene for a screenshot.

No network, no build step, no borrowed art or code: pure ASCII, all original,
in `game/`. The hand-in program is `main.ts` (Node 22), which copies `game/`
and `screenshots/` to `/output` and writes `dossier.json` with the kit's
`vendor/makefun-game.ts` library.

## Layout

- `game/src/config.js` — constants: tiles, colours, map size, balance
- `game/src/random.js` — the seeded RNG
- `game/src/quest.js` — the seed's one quest and its true clue
- `game/src/world.js` — the pass: nine regions, entities, turn rules, combat
- `game/src/render.js` — the ASCII canvas renderer and HUD
- `game/src/input.js` — keyboard input
- `game/src/shots.js` — the autopilot that stages the screenshot scenes
- `game/src/main.js` — boot and the one game loop
