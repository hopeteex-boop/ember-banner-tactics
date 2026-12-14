# Ember Banner Tactics

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/hopeteex-boop/ember-banner-tactics/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/hopeteex-boop/ember-banner-tactics/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete turn-based tactics game in the browser: lead a five-hero banner
company through a three-battle campaign to retake a vale from ash cultists.
Pure HTML/CSS/JavaScript on one canvas — no libraries, no assets, no network.
Every unit, tree, lava channel and sound effect is drawn or synthesized in
code.

## The campaign

1. **Ashen Ford** — cross the river bridge chokepoint and rout the cultists.
2. **Pinewatch Ruins** — fight through walls that block arrows and seize the
   Banner Stone.
3. **Ember Keep Gate** — lava channels, braziers, and the Ash Captain boss,
   who rallies his hounds for +3 attack.

Between battles heroes earn XP, level up, and each picks 1 of 3 upgrades.

## How it plays

- **Initiative turn order**, not side phases: the bar across the top shows
  who acts next, heroes and enemies interleaved by initiative.
- **Move, then act**: blue tiles are your move range (real pathfinding with
  terrain costs, path preview with cost), red corner-ticked tiles are where
  you can strike from. Undo a move before attacking.
- **Damage forecast before you commit**: hover any enemy to see hit %,
  damage, crit, counterattack, and every modifier spelled out (forest cover,
  high ground, flanking, backstab, guard aura…). The combat log explains
  every hit and miss afterwards.
- **Five distinct heroes**: Knight (guard aura, Shield Wall), Ranger
  (longbow 2–3, Aimed Shot, hill bonus), Pyromancer (3×3 Fireball), Cleric
  (Mend), Rogue (Dash, backstab). Enemies include brutes, archers, cultists,
  fast ash hounds, and the rallying Ash Captain.
- **Terrain matters**: forest/ruins cover, hills extend ranged reach, rivers
  slow you and expose you, walls block line of sight, forts heal, lava burns.
- **Enemy intent is shown**: red `!` markers and dashed lines reveal who each
  enemy plans to hit, computed by the same AI that will move them. The AI
  scores kills, focuses wounded and low-defense heroes, uses cover and high
  ground, avoids lava, and keeps its ranged units at range.
- **Controls**: mouse (hover for path/forecast, click to move/attack, ability
  buttons) and keyboard (arrows/WASD cursor, Enter confirm, Esc cancel,
  Tab cycle heroes, Space wait, Q ability, E attack). Procedural WebAudio
  sound effects with a mute toggle. Seeded RNG via `?seed=`.

## Run it

```sh
node serve.ts
# open http://localhost:8080/
```

Any static file server pointed at `game/` works too. Screenshot scenes used
for the bounty entry live at `?shot=cover|aoe|boss|victory&seed=7`.

## Source layout

- `game/src/data.js` — terrain, unit classes, the three battle maps, upgrades
- `game/src/board.js` — seeded RNG, movement ranges/paths, line of sight, forecasts
- `game/src/ai.js` — enemy planner (also powers the intent markers)
- `game/src/render.js` — all canvas drawing: terrain, unit silhouettes, panels
- `game/src/audio.js` — synthesized WebAudio sound effects
- `game/src/main.js` — game state, turn flow, combat, input, campaign
- `game/src/shots.js` — deterministic staged screenshot states

Built for the make.fun bounty
[best-turn-based-tactics-game-20261213-1600](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
New to make.fun? Join with my referral link: https://make.fun/r/atsjrtvt
