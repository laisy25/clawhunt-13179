# MARGIN 03 — interaction & QA specification

This file is the implementation contract for the reference and the evidence map for `rubric/acceptance.md`. All measurements are centimetres; all 3D coordinates are metres.

## 1. Data model

Single source of truth: [`fitting-data.json`](fitting-data.json).

- `sizes`: `S`, `M`, `L`.
- `body.presets`: `slim` / `standard` / `curvy` with chest, waist and hip circumference; height fixed at 172 cm.
- `garments.<id>`: name, slot (`top` / `bottom` / `outer`), fabric, per-size measurements, per-size hem height, fit targets and three colours.
- `fitRules`: ease is always `garmentMeasurement − bodyMeasurement` (circumference in cm); **偏紧** below `targetMin`, **合身** from `targetMin` to `targetMax` inclusive, **宽松** above `targetMax`.
- Targets: shirt chest [8,14], waist [8,14]; knit chest [2,7], waist [2,7]; trench chest [10,18], waist [12,20]; trousers waist [0,6], hip [4,10]; skirt waist [0,6], hip [4,10].
- Defaults: size M, standard body, top shirt, bottom trousers, no outer layer, each slot's first colour.

The page, the still exporter and `tests/fit.test.mjs` read the same JSON. Fit values are rounded to 0.1 cm for display; comparisons use the unrounded difference.

## 2. Look and geometry

- Mannequin: stylised atelier figure built from an elliptical torso lathe, neck, oval head, tapered legs, hands and feet. Arms are inside sleeves in every look and are not modelled below the sleeve; hands, head, neck and feet remain visible.
- Top: shirt (stand collar, placket, five buttons, chest pocket) or knit (ribbed collar, hem band and cuffs). Both have set-in sleeves and a tapered torso derived from the current body.
- Bottom: trousers (waistband, fly, belt loops, hip shell, two tapered legs, cuffs) or skirt (A-line waistband shell, soft hem folds).
- Outer: open-front trench with edge piping, collar, notch lapels, belt and buckle, buttons, flap pockets and sleeves. Trench is rendered over the current top and bottom. It is never shown under them.
- Geometry is regenerated from the body profile and the selected size when the body preset, size, garment or colour changes. Each garment carries its own material; the colour is applied to the shared cloth material for all parts of that garment.
- Fabrics: poplin (shirt), rib knit (knit), twill (trousers and trench), crepe (skirt). Each has a seeded procedural albedo map and a normal map derived from a height field. No image, font, model, HDRI or audio file is loaded at runtime.
- Studio: ochre/sage arch, circular plinth, brass floor inlay, pendant lamp, shadow-receiving floor and wall, `RoomEnvironment` PMREM and three directional/hemisphere lights. Shadows use a 2048 shadow map and are refreshed after geometry changes.

## 3. Controls and camera

- Drag on the canvas orbits; wheel zooms; pan is disabled. Distance is clamped to 2.35–6.4 m, polar angle to 0.86–1.72 rad.
- Camera presets (position in metres, target `[0, 0.98, 0]`): `front` `[0, 1.18, 4.18]`, `side` `[4.18, 1.18, 0.02]`, `back` `[0, 1.18, -4.18]`, `reset` `[0.76, 1.27, 4.1]`. Buttons tween for 620 ms; reduced motion jumps instantly. Any pointer interaction marks the camera as `custom` and cancels the tween.
- `autoRotate` is off by default. OrbitControls uses `autoRotateSpeed = 0.9`, about 5.4°/s (a full orbit takes roughly 67 s). It is turned off by a camera preset. `prefers-reduced-motion` starts with it off and skips the tween.
- Keyboard: `1` shirt, `2` knit, `3` trousers, `4` skirt, `O` toggle trench, `V` cycle body preset, `F` front, `X` side, `B` back, `R` reset, `A` toggle auto-rotate, `P` save look, `?` help, `Escape` close the mobile sheet/help. Shortcuts are ignored while a text input is focused or the help dialog is open.
- Help is a native `<dialog>`; its text contains the fictional/AI disclosure. Escape and a backdrop click close it.

## 4. Fit panel

For each active garment (top, bottom, and outer if present) the panel lists each targeted dimension as:

`<dimension> <garment cm> / <body cm> <signed ease> <偏紧|合身|宽松>`

Example default: `胸围 98 / 86 +12 合身`, `腰围 84 / 68 +16 宽松`. The summary counts dimensions by status. The panel also shows the selected top's fabric, the current body measurement and height, the camera mode and the save button.

## 5. Look export

- `saveLook()` renders the same scene through a dedicated portrait camera (`fov 28`, `[0.9, 1.26, 4.55]` → `[0, 0.98, 0]`) at **1200 × 1500**, reads a PNG from the WebGL canvas, then restores pixel ratio, renderer size, camera aspect/fov/position, controls target and auto-rotate.
- The downloaded file name starts with `MARGIN03_` and ends in `.png`. The image contains no DOM UI. `getState().lastLook` records `{width, height, bytes, filename, at}`.
- The save action must not change the look, the camera framing, the viewport or the canvas CSS size. A toast confirms the export.

## 6. Responsive and accessibility

- ≥ 861 px: the left control panel and right fit panel are positioned over the canvas. The model stays between the panels.
- ≤ 860 px: both panels live in a bottom sheet hidden by default; a fixed bottom bar exposes `调整造型` and `保存造型`. The sheet has a sticky header and `完成` button, is scrollable, and cannot produce horizontal overflow. While closed it is hidden and inert.
- All pressable controls expose `aria-pressed` (or are disabled when the outer layer is off). The swatch group, option group, size group, body group and camera group have group labels. Focus uses a visible 2 px outline. The help, loader, fatal and toast messages use appropriate roles/live regions.
- `prefers-reduced-motion: reduce` disables CSS transitions/animations and the camera tween.
- A WebGL 2 failure shows a readable Chinese fallback (`#fatal`) with the error reason; the loader is dismissed and `getState().ready` is false.

## 7. Network, storage and failure behaviour

- Runtime requests: one HTML document and one JS + one CSS asset from the same origin (the built page has three requests). No remote fonts, images, analytics, backend, WebSocket or beacons.
- No cookies, `localStorage` or `sessionStorage`. State lives in memory for the life of the page.
- No random or time-dependent geometry. The fabric maps use fixed seeds; the only time-dependent UI values are the export filename timestamp and frame-time measurement.
- If `window.WebGL2RenderingContext` is unavailable or the renderer throws, the page shows the fallback and still exposes `window.__MARGIN__.getState()` with `ready: false` and the error string.

## 8. QA interface

`window.__MARGIN__` is available without a debug flag.

### `getState()`

A plain JSON snapshot with at least:

- `name: "MARGIN 03"`, `build`, `ready`, `error`, `readyMs`;
- `look: { top, bottom, outer }` (`outer` is `null` or `"trench"`), `size`, `bodyPreset`, `body`;
- `sizes`, `fit` (rows with garment id, slot, name, size and dimensions), `fitSummary`;
- `colors` (active slots: index, id, name, en, hex), `garments` (id, slot, colorHex, meshCount, vertexCount, triangleCount, bbox), `garmentIds`;
- `camera: { azimuth, polar, distance, position, target }`, `cameraPreset`, `autoRotate`;
- `viewport: { width, height, dpr }`, `renderer: { calls, triangles, geometries, textures, pixelRatio, webgl2, shadows }`, `quality`, `fps`, `avgFrameMs`, `frame`;
- `lastLook`, `reducedMotion`, `mobile`, `sheetOpen`.

### Actions

| Method | Behaviour |
|---|---|
| `setTop(id)` | `shirt` or `knit`; rebuilds the look |
| `setBottom(id)` | `trousers` or `skirt` |
| `setOuter(bool)` | add/remove trench |
| `setSize("S"\|"M"\|"L")` | rebuilds every active garment and all fit rows |
| `setColor(slot, index)` | slot `top` / `bottom` / `outer`; 0–2 |
| `setBody(preset)` | `slim` / `standard` / `curvy`; rebuilds body + garments |
| `setCameraPreset(name, animate = true)` | `front` / `side` / `back` / `reset` |
| `resetCamera()` | immediate reset |
| `setAutoRotate(bool)` | OrbitControls auto-rotate |
| `saveLook()` | exports PNG and returns the `lastLook` record |
| `getFitRows()` | clone of `fit` |
| `getCamera()` | current camera snapshot |

Invalid field values are ignored (the page keeps the previous valid value).

## 9. File layout, build and verification

```
brief/original-request.md
inputs/{design-board.svg,design-board.png,fitting-data.json,interaction-spec.md,asset-manifest.csv,reference/*}
reference/{index.html,src/,scripts/,public/,tests/,package.json,package-lock.json,dist/}
rubric/{acceptance.md,rubric.json}
docs/{provenance.md,verification.md,evidence/,checksums.sha256}
README.md, LICENSE, LICENSE-ASSETS.md, THIRD_PARTY_NOTICES.md
```

```
cd reference
npm ci
npm run build
npm test            # pure data / fit tests
node scripts/static-server.mjs 4173 ./dist   # or npm run preview
npm run test:e2e    # Chrome/Chromium/Edge; 30 s soak included
```

Environment used for the reported numbers: Windows 11, Node 24.14.0, npm 11.9.0, Chrome 159.0.8154.113, WebGL2 / ANGLE D3D11. No Firefox, Safari, physical phone, screen reader or low-end GPU is claimed. `npm ci` needs network access; the built page does not.

## 10. Acceptance mapping

The 26 rubric items in `rubric/acceptance.md` are the normative acceptance list. `tests/e2e.mjs` covers the functional, visual-diff, responsive, export, keyboard, reduced-motion, fallback and stability statements; `tests/fit.test.mjs` covers the 45-combination fit math. Items marked “visual reviewer” in the rubric still require an independent reviewer; author self-checks are labelled as such.
