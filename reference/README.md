# MARGIN 03 reference implementation

Three.js 0.188 + Vite 8.4.5. A procedural fitting-room scene; no external image, font, model, HDRI or audio files. The runtime bundle is in `dist/`.

## Run

```bash
npm ci                       # installs three, vite, playwright-core, pngjs, pixelmatch
npm run build                # writes dist/
npm run serve                # node scripts/static-server.mjs 4173 ./dist
npm run preview              # vite preview on 4173
```

The prebuilt `dist/` can be served with any static file server, or with `node scripts/static-server.mjs 4173 ./dist` when only Node is available. Node `^20.19.0 || >=22.12.0` is required for the build and tests. Chrome/Chromium/Edge with WebGL 2 is required to view the scene.

## Test

```bash
npm test                     # 12 pure data/fit tests, no browser
npm run test:e2e             # 69 browser checks, includes a 30 s soak
npm run verify               # build + unit + browser
```

`test:e2e` finds Chrome in the standard locations; set `CHROME_PATH` (or `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`) to override. It starts its own server on a free local port and writes evidence to `tests/out/` (`results.json` + screenshots, including the exported 1200×1500 look). `npm ci` needs npm network access; the built page does not.

Regenerate target frames after a build with `npm run render:stills` (server + Chrome), and the design board with `npm run render:board`.

## Architecture

| File | Responsibility |
|---|---|
| `src/main.js` | state, DOM/UI, garment and body rebuilds, camera tween, look export, keyboard, mobile sheet, `window.__MARGIN__` |
| `src/fit.js` | pure fit math, body presets, body profile, arm/leg helpers; also imported by Node tests |
| `src/geometry.js` | elliptical torso/skirt shells, tapered tubes, sleeve tubes, front strips, surface points |
| `src/garments.js` | five garment builders from measurement data; layered outer, plackets, buttons, pockets, belt, collars |
| `src/mannequin.js` | head, neck, torso lathe, tapered legs, hands, feet |
| `src/fabrics.js` | seeded 256×256 albedo + normal maps, cloth materials; no external images |
| `src/scene.js` | studio architecture, lighting, PMREM environment, orbit controls, camera presets, look camera |
| `src/style.css` | editorial desktop layout and mobile bottom sheet; reduced-motion rules |
| `scripts/static-server.mjs` | zero-dependency static server for `dist/` |
| `scripts/render-svg.mjs`, `scripts/render-stills.mjs` | deterministic design-board and reference-frame rendering |
| `tests/fit.test.mjs` | 12 unit tests: data shape, 45 combinations, boundaries, monotonicity, profile geometry |
| `tests/e2e.mjs` | 69 browser checks: load, default, orbit, presets, layers, sizes, colours, bodies, keyboard, export, mobile, reduced motion, fallback, soak, budget |

The single data source is `../inputs/fitting-data.json`; Vite imports it from outside the `reference/` root (allowed in `vite.config.js` and bundled at build time). The page never fetches it at runtime.

## QA interface

`window.__MARGIN__` is always present. The contract (state shape, actions, keyboard, camera, export, responsive rules) is in [`../inputs/interaction-spec.md`](../inputs/interaction-spec.md). Quick check in DevTools:

```js
const s = window.__MARGIN__.getState();
s.look;                 // { top: 'shirt', bottom: 'trousers', outer: null }
s.fit;                  // rows with exact ease/status
s.renderer;             // calls, triangles, textures, ...
window.__MARGIN__.setTop('knit');
window.__MARGIN__.setOuter(true);
window.__MARGIN__.setSize('L');
window.__MARGIN__.saveLook();   // returns lastLook; downloads MARGIN03_*.png
```

## What is generated, not imported

- `ellipseShell`/`legTube`/`sleeveTube` from `src/geometry.js`: all mannequin, garment, cuff, collar, skirt, belt and pocket geometry.
- Fabric height fields and normal maps from `src/fabrics.js` (seeded, fixed); palette comes from JSON.
- Studio: arch shapes, plinth, floor/wall, brass inlay and pendant in `src/scene.js`.
- Help copy, UI labels, and the favicon data URI in `index.html`.

The three.js geometry API (`Curve`, `TubeGeometry`, `BufferGeometry`, `MeshPhysicalMaterial`, `PMREMGenerator`, `RoomEnvironment`, `OrbitControls`) is MIT; the item's own source is MIT. No demo/example file was copied.

## Boundaries

- Chrome 159 / Windows 11 / RTX 5060 Laptop was measured; Firefox, Safari, physical touch hardware, screen readers and low-end GPUs are unverified.
- The mannequin is stylised and faceless; there are no bare arms modelled under the sleeves. This is a deliberate scope choice for a medium-difficulty item, not a claim of anatomical or garment-engineering fidelity.
- The fit model is a rule from authored tables; it is not a size-recommendation or pattern-grading system.
- The source clause is disclosed; see [`../docs/provenance.md`](../docs/provenance.md).

## Evidence

- `tests/out/results.json` — final 69-check run with environment and metrics.
- `tests/out/look-export.png` — 1200×1500 canvas-only export captured by the test.
- `docs/evidence/` — archived result, build/unit logs and run summary.
- `../docs/verification.md` — commands, environment, measurements, limitations.
