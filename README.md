# Flotilla: Sector Delta

2.5D naval tactics game for the browser. Vite, TypeScript and Three.js. No downloaded assets: every model, texture and sound is generated in code.

```
npm install
npm run dev      # play at localhost:5173
npm test         # simulation tests
npm run build    # static site in dist/, runs from any host or folder
```

## How it is organised

| Folder | Responsibility |
|---|---|
| `config/` | Balance, rules and map as JSON. Tune the game here without touching code |
| `src/sim/` | Deterministic simulation at 30 Hz. No Three.js, no DOM, so it can be tested and replayed |
| `src/models/` | `kit.ts` is the hard-surface modelling kit, `heroes.ts` the carrier, railgun corvette and destroyer, `ships.ts` the rest |
| `src/render/` | GPU layers and frame order (`stage.ts`) |
| `src/hud/` | DOM panels, vector overlay and sensor map |
| `src/input/`, `src/audio.ts`, `src/game.ts` | Controls, synthesised sound, the player's session |

The simulation emits events (`SimEvent`). Rendering, HUD and sound react to them and never change the battle.

## Frame

1. `surface.ts`: top-down foam map, wakes from hull velocity, plus a residue texture that spreads and fades.
2. Mirror pass (hulls above water) and refraction pass (hulls below water).
3. Main HDR pass with two shadow cascades: sky, ocean, instanced hulls, instanced particles.
4. `post.ts`: SSAO and ray-marched haze at half resolution, screen-space reflections, bloom, then lens (depth of field, motion blur, heat haze, tone mapping).
5. `overlay.ts`: vector markers on a separate 2D canvas.

Quality has four tiers in `stage.ts` (`TIERS`). Auto steps down when the frame time is above 24 ms. Force one with `?q=ultra|high|medium|low` or the G key.

## Add a ship

1. Add its entry to `config/units.json`.
2. Add its name to `UnitType` in `src/sim/types.ts` and to `BUILDABLE` in `src/sim/world.ts`.
3. Write a builder in `src/models/ships.ts` and register it in `BUILDERS`.
4. Add its symbol to `UNIT_GLYPH` in `src/hud/glyphs.ts`, and its place in formation to `VAN` in `src/sim/formation.ts`.

The compiler reports any step you miss, except the `BUILDABLE` list.

## Campaign, upgrades and languages

| File | What it holds |
|---|---|
| `config/campaign.json` | Missions: goal, terrain, fleets, timed waves, sky and star limits. Whatever a mission leaves out comes from `map.json` |
| `config/upgrades.json` | Permanent upgrade tracks, bought with stars |
| `config/rules.json` | Economy, support calls and veteran grades |
| `config/es.json` | Spanish, keyed by the English text in the code |

**Add a mission:** append an entry to `campaign.json` and its name and brief to `es.json`. Goals: `sink`, `rigs`, `escort`, `survive`, `sector`, `raze` (`src/sim/goals.ts`). A battlefield may have up to 6 shoals, 6 islands and 6 fog banks. Reefs, islands and sea bed all come from one function, `elevation()` in `src/sim/terrain.ts`. `npm test` plays every mission to the end and fails if a Spanish text is missing.

Progress is kept on the device (`src/progress.ts`, one `localStorage` key).

## Licences

Three.js (MIT), Barlow typeface (SIL OFL 1.1, bundled from `@fontsource/barlow`).

## Android app

Portrait only. `android/` is one activity that shows the web build from the APK's own assets, with no network permission and no extra libraries.

```
npm run build
cd android && ./gradlew assembleRelease   # app/build/outputs/apk/release/app-release.apk
```

Needs JDK 17+ and the Android SDK (`ANDROID_HOME`). The build is signed with the machine's debug key, which is fine for testing. For Google Play, create your own key, set it in `signingConfigs` and raise `versionCode` on every release. Android refuses to update an app signed with a different key: uninstall the old one first.

On upright screens the battlefield turns a quarter (`CameraRig.right` / `down`), so your base is at the bottom. The simulation does not know about it.
