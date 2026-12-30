# Input material — MARGIN 03

Everything here is authored for this task and licensed CC0 1.0 (see [`../LICENSE-ASSETS.md`](../LICENSE-ASSETS.md)). Nothing is sourced from a stock site, a brand, a real client or another order.

| File | Purpose |
|---|---|
| [`design-board.svg`](design-board.svg) / [`design-board.png`](design-board.png) | Editorial design board: the five pieces and 15 colourways, the 3 × 5 × 3 fit matrix, the one-screen wireframe, the material palette and the fictional-source note. Rendered at 1600 × 1100 with the project's SVG renderer. |
| [`fitting-data.json`](fitting-data.json) | Single source of truth for the 3 body presets, 5 garments, 3 sizes, 15 colours, per-size measurements, hems and fit-target ranges. The page, the exporter and the unit tests all read this file. |
| [`interaction-spec.md`](interaction-spec.md) | The behavioural contract: camera, controls, keyboard, export, responsive rules, accessibility, QA API, file layout and acceptance mapping. |
| [`reference/`](reference/) | Seven target frames generated from the reference build: three 1600 × 1000 studio views, a 1200 × 1500 look export, a 1280 × 720 desktop frame and two 390 × 844 mobile frames. They are the visual target, not external source material. |

## Fit matrix

- Body presets (chest / waist / hip in cm): 清瘦 82 / 62 / 88; 标准 86 / 68 / 94; 丰润 96 / 80 / 104. Height is fixed at 172 cm.
- Five garments × three sizes = 15 size rows; each row is measured against three bodies, giving 45 body × garment × size combinations and 90 displayed dimensions.
- Ease rule: `garment − body`; target intervals are inclusive. The default look already produces one deliberate “宽松” (shirt waist, +16) so the three states are visible without switching anything.
- The full size tables, target intervals and colour hex values are in `fitting-data.json`. Do not duplicate them in the page or tests.

## Reference frames

| Frame | Content |
|---|---|
| `reference/look-01-default-1600x1000.png` | Default shirt + trousers, M, standard body, 1600 × 1000 |
| `reference/look-02-trench-1600x1000.png` | Shirt clay + khaki trousers + open trench, L, standard body |
| `reference/look-03-knit-skirt-1600x1000.png` | Charcoal knit + caramel skirt, L, curvy body |
| `reference/look-04-export-1200x1500.png` | Default look exported from the WebGL canvas only (no UI) |
| `reference/look-05-desktop-1280x720.png` | Default look at the acceptance viewport |
| `reference/look-06-mobile-390x844.png` | Mobile, sheet closed |
| `reference/look-07-mobile-sheet-390x844.png` | Mobile, sheet open |

The frames are deterministic in scene, camera, palette and size, but exact pixels depend on the browser, GPU, font fallback and timestamp. They are regenerated with `npm run render:stills` from `reference/`.

## Provenance

- Fictional studio “岸线工作室 / SHORELINE ATELIER”, collection “日常建筑 / EVERYDAY ARCHITECTURE”, all copy, data, colours, drawings and frames: authored for this item, CC0 1.0.
- The page contains no real client data, personal data, credentials, stock assets or third-party assets. Its only runtime dependency is three.js (MIT); see [`../THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md).
- Actual maker: an AI coding agent. No human designer/engineer, real client or real-project commission is claimed. See [`../docs/provenance.md`](../docs/provenance.md).
