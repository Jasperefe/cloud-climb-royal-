# Cloud Climb Royale

A 3D sky-climbing platformer built with Three.js for Pillowfort.

## Modes
- **Mission Mode** – 160 stages across 8 arenas
- **Daily Sky** – a new seeded challenge every day, with streaks

## Arenas
| Stages | Arena | Signature |
|---|---|---|
| 1–20 | ☁️ Golden Cloudlands | Classic climb |
| 21–40 | 🏰 Sunset Citadel | |
| 41–60 | 🌋 Neon Lava Spire | |
| 61–80 | 🔭 Starlight Observatory | |
| 81–100 | 👑 Cosmic Crown Peak | |
| 101–120 | ❄️ Frostbite Glacier | Every tile is slick ice, ice slides and tilting floes, no lava |
| 121–140 | ⚡ Thunderstorm Skyway | Almost every platform moves, permanent storm, updraft geysers |
| 141–160 | 🍭 Candy Bounce Kingdom | Trampolines every few steps, pop-up pads, bumpers |

## Abilities
Each climber has one ability, unlocked by reaching a stage. Unlocks land right before the arena they're built for.

| Stage | Climber | Ability | Best in |
|---|---|---|---|
| 8 | Star Mage | 🧲 Star Magnet – pulls stars, faster run | Star-collector stages |
| 20 | Coral Cozy | 🚀 Turbo Dash – longer, stronger dash | Time trials |
| 30 | Sunny Spin | 🌀 Spring Boots – higher jump + landing shock | Sunset Citadel (21–40) |
| 40 | Royal Peak | 🔥 Lava Bounce – one lava rescue | Neon Lava Spire (41–60) |
| 50 | Mint Halo | ☁️ Cloud Glide – hold jump to glide | Crumbling/moving tiles, Frostbite Glacier |
| 60 | Sky Runner | 🪽 Sky Hop – double jump | Starlight Observatory & Cosmic Crown (61–100) |
| 100 | Storm Anchor | ⚓ Steady Anchor – shrugs off knockback & stuns | Thunderstorm Skyway & Candy Bounce Kingdom |

## Controls
Move: WASD / arrows · Jump: Space · Dash: Shift / E · Emote: C · Restart: R · Pause: Esc / P / gamepad Start.
Menus work with arrow keys + Enter, or a gamepad (D-pad, A, B). Tap ❓ on the title screen (or 📖 Guide in the pause menu) for the in-game How to Play guide.

## Build
```
npm install
npm run typecheck
npm run build   # writes dist/bundle.js
```
