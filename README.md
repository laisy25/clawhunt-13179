# MARGIN 03 · 镜间试衣间

A complete *Visual Coding · 3D scene · clothing try-on · medium* item in one directory: a fictional studio commission, authored inputs, a runnable Three.js/WebGL2 reference, and a binary acceptance rubric.

**One-line premise:** a stylised atelier mannequin in a warm studio wears a five-piece capsule; switch top, bottom and an open-front trench, change size and body preset, and read the exact ease for every garment from one JSON data source. A canvas-only 1200×1500 look can be exported as a PNG.

> Fictional commission for this item. “岸线工作室 / SHORELINE ATELIER”, “日常建筑 / EVERYDAY ARCHITECTURE” and the collection are not a real client, brand or product. The work was made by an AI coding agent; no human designer/engineer or real client is claimed. See [`docs/provenance.md`](docs/provenance.md).

![Default desktop look](inputs/reference/look-05-desktop-1280x720.png)

## The four parts

| Part | Path | Contents |
|---|---|---|
| 1. Original request | [`brief/original-request.md`](brief/original-request.md) | Three rounds: 3D fitting room, art direction and fit, then the packaging / QA / provenance contract; scope and exclusions |
| 2. Inputs | [`inputs/`](inputs/README.md) | Design board (SVG + 1600×1100 PNG), `fitting-data.json` (single source of truth), interaction/QA spec, and seven target frames |
| 3. Reference deliverable | [`reference/`](reference/README.md) | Complete source, `dist/`, lockfile, build instructions, QA API, 12 unit tests and 69 browser checks |
| 4. Rubric | [`rubric/acceptance.md`](rubric/acceptance.md) | 26 binary criteria: visual 6, functional 11, quantitative 5, provenance 4; machine-readable copy in `rubric/rubric.json` |

Supporting records: [`docs/provenance.md`](docs/provenance.md), [`docs/verification.md`](docs/verification.md), [`docs/evidence/`](docs/evidence/), [`THIRD_PARTY_NOTICES.md`](THIRD_PARTY_NOTICES.md), [`LICENSE`](LICENSE), [`LICENSE-ASSETS.md`](LICENSE-ASSETS.md).

## What the reference does

- **Five procedural garments, 15 colourways.** Shirt, knit, trousers, skirt and open-front trench. Every shell is generated from `inputs/fitting-data.json` and the current body profile; no model files or image textures.
- **Three body presets × three sizes.** Shirt, knit, trousers, skirt and trench are rebuilt on every change; the fit panel shows the exact signed ease for each targeted dimension and labels it 偏紧 / 合身 / 宽松 against its target interval.
- **Layering that reads.** The trench opens over the current top and bottom; belt, buckle, buttons, lapels, flap pockets and edge piping are part of the mesh. Removing it restores the base look.
- **A real studio scene.** Elliptical torso lathe, head, neck, hands, feet, tapered legs, arch backdrop, circular plinth, brass inlay, pendant lamp, three-light setup, PMREM `RoomEnvironment`, 2048 shadow map and ACES tone mapping.
- **Four procedural fabric types.** Poplin, rib knit, twill and crepe each have a seeded CanvasTexture and a normal map derived from a height field. No external image, font, model, HDRI or audio at runtime.
- **Interaction.** Orbit, wheel zoom, front/side/back/reset presets, auto-rotate, garment/size/body/colour controls, keyboard shortcuts, a help dialog and a mobile bottom sheet. `window.__MARGIN__` exposes state and actions.
- **Look export.** A dedicated portrait camera renders 1200×1500 to the WebGL canvas, downloads a PNG with no UI, then restores camera, viewport and auto-rotate state.
- **No runtime network.** The built page requests only its same-origin HTML, JS and CSS; no cookies, localStorage, sessionStorage, backend or analytics. WebGL 2 failure and `prefers-reduced-motion` are handled.

## Run it

```bash
cd reference

# A) View the already-built dist with no install (Node only):
node scripts/static-server.mjs 4173 ./dist       # http://127.0.0.1:4173

# B) Reproduce from source:
npm ci
npm run build
npm run serve
```

`npm test` runs the 12 pure fit/data tests. `npm run test:e2e` runs the 69 browser checks (it needs Chrome/Chromium/Edge; set `CHROME_PATH` if it is not in a standard location; it includes a 30 s soak). `npm run verify` runs build + unit + browser. `npm run render:stills` regenerates the seven frames in `inputs/reference/`; `npm run render:board` rasterises the design board.

## Verification at a glance

Final run on Windows 11, Node 24.14.0, npm 11.9.0, Chrome 159.0.8154.113, WebGL2 / ANGLE D3D11, NVIDIA GeForce RTX 5060 Laptop GPU:

- **12/12** unit tests; **69/69** browser checks; **0** console errors, **0** failed/external requests, **0** cookies/storage.
- Ready in **955 ms**; default **46** draw calls / **37,904** triangles; worst look **63** / **50,492**; average **4.18 ms** frame time.
- Drag **0.7 rad** with **39.1%** pixel change; top switch 1.3%, skirt 8.0%, trench 3.0%, size S→L 2.5%.
- Knit S→L outer width **0.526 → 0.536 m**; S→L hem **0.90 → 0.84 m**.
- Look export **1200×1500, 516,327 bytes**; defaults +12 合身 / +16 宽松 / +6 合身 / +8 合身; 30 s soak stays ready (≈240.0 fps in this environment).
- Reduced motion, forced WebGL 2 fallback and 390×844 mobile sheet were exercised by the same suite.

Detailed numbers, commands and the unverified list: [`docs/verification.md`](docs/verification.md). Evidence files: [`docs/evidence/`](docs/evidence/).

## Rights

- Reference code: **MIT** (`LICENSE`). Third-party components: three.js 0.188.0 MIT (bundled), Vite 8.4.5 MIT, Playwright-core 1.66.1 Apache-2.0, pngjs 7 MIT, pixelmatch 8 ISC — see `THIRD_PARTY_NOTICES.md`.
- Authored content (brief, inputs, design board, data, frames, rubric, documentation): **CC0 1.0** (`LICENSE-ASSETS.md`).
- Both licenses permit AI training, evaluation, modification, redistribution and derivatives. No NC/ND/NoAI clause is present on original material.
- No real client material, production data, personal data, credentials, stock assets or third-party imagery/fonts/models are included.

## Known boundaries

- Verified in Chrome 159 on Windows only; mobile was emulated, not a physical phone. Firefox, Safari, screen readers and low-end GPUs were not verified.
- The mannequin is a stylised, faceless atelier figure; it is not a photoreal human or a body scan. Sleeves cover the arms in every look; cloth is not physically simulated.
- The fit readout is a transparent rule-based calculation from authored tables, not a commercial size recommendation or pattern-grading system.
- Independent visual review is still required; the author's self-check is not an independent review.
- The source clause is disclosed honestly in `docs/provenance.md`; this item does not claim to be a de-identified real commission or to have been made by named human practitioners from a real project.
