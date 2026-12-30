# Verification record — MARGIN 03

This file records what was actually run, on which environment, and what was not verified. The author is an AI agent; these are author self-checks, not an independent review.

## Environment

- OS: Windows 11 家庭版 中文版, version 10.0.26300
- CPU: AMD Ryzen 9 8945HX
- WebGL renderer reported by Chrome: `ANGLE (NVIDIA, NVIDIA GeForce RTX 5060 Laptop GPU (0x00002D59) Direct3D11 vs_5_0 ps_5_0, D3D11)`
- Node: v24.14.0; npm 11.9.0
- Browser: Google Chrome 159.0.8154.113 (headless; flags `--enable-webgl --ignore-gpu-blocklist --use-angle=d3d11`)
- Test viewport: 1280×720, DPR 1; mobile context 390×844, DPR 2, touch; reduced-motion and WebGL-failure contexts as noted
- Repo state: working tree on `main`; the published commit is reported with the delivery/submission, not in this file (it cannot contain its own commit hash).

## Commands and results

| Command | Result | Evidence |
|---|---|---|
| `cd reference && npm ci` | clean install of 20 packages from the lockfile | `docs/evidence/clean-install.log` |
| `npm run build` | Vite 8.4.5 production build; `dist/` generated | `docs/evidence/build.log` |
| `npm test` | **12/12** pass (node:test, no browser) | `docs/evidence/unit-tests.log` |
| `npm run test:e2e` | **69/69** pass in 52.9 s; includes 30 s soak | `docs/evidence/browser-tests.log`, `reference/tests/out/results.json` |
| `npm run render:stills` | 7 frames written from the built page | `inputs/reference/` |
| `npm run render:board` | board PNG 1600×1100 | `inputs/design-board.png` |

`npm run verify` is the same path as build + unit + browser; the final clean run is recorded in `docs/evidence/`. The e2e suite starts its own server on a free port, uses a temporary Chrome profile, and writes `tests/out/results.json` plus screenshots.

## Measured results (last 69-check run)

| Measurement | Value |
|---|---|
| Ready time (goto → ready) | **955 ms** (limit 5,000) |
| Default frame | dark pixels 6.99%, bright 81.89%, 357 quantised colours; non-blank |
| Default render | 46 draw calls, 37,904 triangles |
| Worst look (knit + skirt + trench, L, curvy) | 63 draw calls, 50,492 triangles |
| Average frame interval | **4.18 ms** (≈240.0 fps) on the stated environment |
| Orbit drag (130 px) | azimuth 0.7 rad; 39.1% of clipped model pixels changed |
| Camera presets | front 0.000, side 1.571, back 3.142, reset 0.183 rad |
| Auto-rotate stop | < 0.005 rad drift over the checked 700 ms window after stopping |
| Top switch shirt→knit | 1.3% model-area pixel change; row +6 合身 / +12 宽松 |
| Bottom switch trousers→skirt | 8.0% model-area change; row +6 合身 / +12 宽松 |
| Trench layer | 3.0% model change; 3 fit rows; +20 宽松 / +26 宽松 |
| Size S→L (knit, with trench) | 2.5% model change; outer width 0.526 → 0.536 m; S/L hem 0.90 / 0.84 m (data) |
| Default fit | shirt +12 合身, +16 宽松; trousers +6 合身, +8 合身 |
| Fit matrix | 12 unit tests including 3×5×3 = 45 combinations, 90 displayed dimensions, inclusive boundaries |
| Look export | **1200×1500**, 516,327 bytes; dark 4.23%, bright 74.97%, 347 colours; top-left corner dark < 5% (no dark UI) |
| After export | camera azimuth, viewport 1280×720, look and auto-rotate restored |
| 30 s soak | ready after 30 s; 7,203 frames rendered (≈240.0 fps); no console errors; 0 failed requests |
| Network | 3 same-origin requests (HTML/JS/CSS); 0 external; 0 failed |
| Storage | 0 cookies, 0 localStorage, 0 sessionStorage |
| Mobile | 390×844, no horizontal overflow, hidden sheet by default, open/close, touch top→knit, 0 errors |
| Reduced motion | auto-rotate starts off; side camera jumps immediately |
| WebGL 2 failure | `#fatal` visible with Chinese explanation; loader dismissed; `ready:false` |
| Reduced-motion / fallback / mobile | separate contexts, each 0 console errors / 0 failed requests (fallback logs the expected creation error in its own context, not counted as a product error) |

The e2e file writes the authoritative copy of these numbers to `reference/tests/out/results.json`; `docs/evidence/results.json` is the archived copy of the final run. Numbers may change slightly with GPU/browser/load, but the thresholds in the rubric are binary.

## Reproducibility

- `reference/package-lock.json` pins the resolved dependency graph; `npm ci` installs exactly it.
- `inputs/fitting-data.json` is the only source of sizes, bodies, colours, targets and hems. The page, the exporter and the unit tests read it. No second copy is embedded in the app.
- Fabric textures use fixed seeds; no `Math.random()` in geometry. Camera and export use fixed positions. The only time-dependent text is the export filename timestamp; frame-time numbers are measurements, not scene state.
- `scripts/render-stills.mjs` regenerates target frames from `dist/`; `scripts/render-svg.mjs` rasterises the authored SVG design board.
- `reference/tests/out/` is git-ignored, while the archived final evidence is in `docs/evidence/`.

## Not verified / limits

- Firefox, Safari, Microsoft Edge (beyond Chrome), physical touch devices, screen readers, high-DPI displays beyond the 2× mobile emulation, and low-end/software GPUs were not verified.
- Frame-time results are specific to the stated RTX laptop; no 30 fps minimum is claimed for other hardware. The reference has no adaptive quality mode; the scene is deliberately modest (≈38k–50k triangles).
- The 30 s soak is an idle/auto-rotate check, not a multi-hour memory-leak or tab-switch test.
- No independent human visual review has been completed. Visual rubric items V1–V6 are author self-assessed and still require the independent reviewer described in `rubric/acceptance.md`.
- The fit model is rule-based and synthetic; it is not validated against real garments, real people, ASTM/ISO size tables or a commercial sizing engine.
- The source clause is disclosed as original synthesis by an AI agent, not a real de-identified commission or human-practitioner project. No acceptance of that position is claimed.
- The package includes no backend, login, payment, analytics, photo upload, body scan or real e-commerce functions; these are out of scope, not untested features.

## Source and rights checks

- `LICENSE` (MIT), `LICENSE-ASSETS.md` (CC0 1.0), `THIRD_PARTY_NOTICES.md` (three.js MIT; Vite/Playwright/pngjs/pixelmatch dev-only) and `reference/package-lock.json` are present.
- `docs/checksums.sha256` covers the shipped package files (except `node_modules`, `tests/out`, and itself); `inputs/asset-manifest.csv` lists the authored assets with origin and license.
- A runtime scan by the e2e suite sees only the three same-origin requests and no storage; source inspection finds no remote image/font/model/HDR load.
- The page help dialog, brief, README and provenance all state the fictional studio, AI authorship and the absence of a human client/practitioner.
