# Chaos Cards Party

A browser-based 3D local-multiplayer party game built with **TypeScript**, **Vite**, **Three.js**, and **Rapier3D** (`@dimforge/rapier3d-compat`).

## Features
- **20 Game Modes** (Sumo Knockout, Hot Potato, Crown Hoarder, One-Shot, Dodgeball, Zombie Tag, Vampire Arena, King of the Ring, Boss Raid, Laser Commander, Laser Disco, Meteor Shower, Floor is Lava, Red Light Green Light, Crumble Chaos, Falling Blocks, Gold Rush, Hill King, Paint War, Color Drop)
- **12 Interactive 3D Arena Maps** with pushable crates, moving platforms, bounce pads, and pinball bumpers
- **40 Stackable Chaos Cards** with tag conflict rules (`BLOCK` / `REPLACE`) and balanced bag-shuffle drafting
- **Chaos Codex** with live spinning 3D diorama map previews, 60 custom monochrome SVG icons, and per-player (`P1–P4`) liked pools persisted in `localStorage`
- **Local Multiplayer (2–4 Players)** supporting Keyboard P1, Keyboard P2, Web Gamepad API 1–4, and AI Bots
- **Procedural Web Audio SFX** (zero external audio assets) + **Dev Sandbox (`F1`)**

## Controls
- **Player 1 (Keyboard):** `W A S D` Move · `Space` Jump · `E` or `Left Shift` Action
- **Player 2 (Keyboard):** `Arrow Keys` Move · `/` or `Right Ctrl` Jump · `Right Shift` or `Enter` Action
- **Players 1–4 (Gamepad):** Left Stick / D-Pad Move · `A / Cross` Jump · `X / B / RB` Action
- **Chaos Draft:** `[1]–[5]` Pick Card · `Space` or `Enter` Skip Draft Animations
- **Dev Sandbox:** `F1` Toggle Dev Panel

## Getting Started
```bash
npm install
npm run dev
```

## Testing & Production Build
```bash
npm run test
npm run build
```

## Open Source Credits & Licenses
This project uses the following open-source libraries (see [THIRD_PARTY_LICENSES.md](./THIRD_PARTY_LICENSES.md) for full notices):

- **Rapier3D (`@dimforge/rapier3d-compat`)** by Dimforge — licensed under the [Apache License 2.0](https://www.apache.org/licenses/LICENSE-2.0)
- **Three.js** by the Three.js Authors — licensed under the [MIT License](https://opensource.org/licenses/MIT)
- **Vite** by Evan You & Vite Contributors — licensed under the [MIT License](https://opensource.org/licenses/MIT)
