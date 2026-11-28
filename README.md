# Sunspend

[![Make Minecraft bounty](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/badge/make-minecraft-01.svg)
[![Sunspend rank](https://make.fun/badge/make-minecraft-01/Fanyway/make-minecraft-01/rank.svg)](https://make.fun/c/make-minecraft-01)
[![Sunspend reward](https://make.fun/badge/make-minecraft-01/Fanyway/make-minecraft-01/reward.svg)](https://make.fun/c/make-minecraft-01)

**Sunspend** is a first-person voxel sandbox in the browser. The valley is entirely procedural —
terrain, textures, sky, sounds and all — built with a locally vendored three.js and no runtime
network requests.

## The twist: mining spends the sun

Every block you break costs **7 minutes of daylight**. The sun moves, the sky turns, trees put on
a growth ring and buried sunstone crystallises into the stone behind you. The HUD shows the clock
and the price of the pick. Gather sunstone, raise a nine-block beacon before nightfall, and get
inside before the valley goes dark.

## Play

```bash
node serve.ts          # http://localhost:8080
```

- **WASD** move, **Space** jump, **Shift** sprint
- **Mouse** look (click to capture), **left click** mine, **right click** place
- **1–7** or **mouse wheel** choose a hotbar slot, **Esc** pause, **R** restart
- Touch: drag to look, on-screen stick to move, buttons to mine, place and jump

## Hand-in

```bash
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into `out/` and writes `out/dossier.json`.
