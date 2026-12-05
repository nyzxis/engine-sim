# APEX DYNO 3D — Engine Builder & Physics Simulator

Real-time 3D internal combustion engine builder, dyno test cell, and thermodynamic/mechanical failure simulator built with **Vite + React + TypeScript + Three.js + Tailwind CSS v4 + Web Audio (`AudioWorklet`)**.

## Features

- **17 Engine Architectures**:
  - **Inline**: `I1`, `I2` (270° cross-plane & 180° flat-plane), `I3`, `I4`, `I5`, `I6`
  - **V & W**: `V6`, `V8` (90° cross-plane & 180° flat-plane), `V10`, `V12`, `V16`, `W16` (4 staggered cylinder banks)
  - **Boxer**: `F4`, `F6`
  - **Wankel Rotary**: `R2`, `R3`, `R4` with true epitrochoid housings, planetary triangular rotors, porting (`Stock`, `Street`, `Bridge`, `Peripheral`), and apex seals
- **Forced Induction & Twincharging**: Naturally Aspirated, Single / Twin / Quad Turbochargers, Roots / Twin-Screw / Centrifugal Superchargers, and **Twincharged (Supercharger + Turbocharger combined)**, plus intercoolers, BOV / compressor surge flutter, external wastegate screamer pipes, and anti-lag.
- **Complete Exhaust Builder**: Headers (`Cast Log`, `Shorty`, `Long-Tube Equal`, `Unequal Length`), pipe diameter (`1.75"`–`4.5"`), catalytic converter / catless test pipe, Helmholtz resonator, mufflers, and exit layouts (`Single`, `Dual`, `Quad`, `Hood Dump`) with live EGT blackbody thermal glow and flames.
- **240 Hz Physics & Realistic Failures**:
  - Progressive throttle & intake plenum fill dynamics + realistic rotational inertia
  - Over-rev valve float, piston-to-valve contact, rotary apex seal blowout, rod knock, and thrown connecting rods
  - Complete crankshaft seizure from oil starvation, overheating, or mechanical jam (stalls starter cranking until rebuilt)
  - Automated Dyno Pulls with baseline curve pinning + 6-Speed Gearbox mode with clutch & mechanical downshift over-rev
- **48 kHz Procedural `AudioWorklet` Sound**: Per-cylinder combustion impulses, per-bank header delay interference, 1D exhaust pipe waveguide, rotary bridge-port brap, stereo concrete dyno-room reverb, turbo spool/flutter, supercharger whine, rod knock, and seizure crunch.
- **10 Iconic Starter Presets** + `localStorage` & JSON build import/export.

## Keyboard Controls

| Key | Action |
| --- | --- |
| `W` / `Space` | Progressive Foot Throttle |
| `Q` / `E` | Shift Down / Up (Gearbox mode) |
| `C` | Hold Clutch Pedal |
| `1`–`6`, `N`/`0` | Select Gear |
| `S` | Toggle Ignition / Start |
| `X` | Cycle 3D View (`Solid`, `X-Ray`, `Cutaway`, `Internals`) |
| `R` | Rebuild Engine (Clear Damage & Seizure) |

## Setup & Commands

```bash
npm install
npm run dev      # Start development server
npm test         # Run Vitest physics & failure suite
npm run build    # Type-check and build production bundle
```
