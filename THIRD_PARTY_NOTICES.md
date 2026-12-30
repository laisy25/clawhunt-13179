# Third-party notices

This project contains no third-party imagery, fonts, audio, music, models, textures or data. The third-party components below are code libraries used to build, test or render the reference. Exact resolved versions are pinned in `reference/package-lock.json`.

## Runtime, shipped inside `reference/dist/`

### three.js 0.188.0 — MIT

Copyright © 2010-2026 three.js authors

```text
The MIT License

Copyright © 2010-2026 three.js authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in
all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN
THE SOFTWARE.
```

## Build, test and render only (not shipped in `dist/`)

| Package | Version | License | Copyright / notice | Project |
|---|---:|---|---|---|
| Vite | 8.4.5 | MIT | Copyright (c) 2019-present, VoidZero Inc. and Vite contributors | <https://vite.dev/> |
| Playwright-core | 1.66.1 | Apache-2.0 | Microsoft Corporation | <https://playwright.dev/> |
| pngjs | 7.0.0 | MIT | Copyright (c) 2015 Luke Page & Original Contributors; derived work Copyright (c) 2012 Kuba Niegowski | <https://github.com/pngjs/pngjs> |
| pixelmatch | 8.0.0 | ISC | Copyright (c) 2025, Mapbox | <https://github.com/mapbox/pixelmatch> |

Full license texts for these packages are included in their npm distributions and are recoverable from the pinned `node_modules/` after `npm ci`. They are used only for bundling, browser automation and image-diff checks; none is required by the deployed page at runtime.

## Original work

- Reference code under `reference/src/` and `reference/scripts/`: MIT, see `LICENSE`.
- Authored assets (brief, inputs, design board, data, reference frames, rubric, documentation): CC0 1.0, see `LICENSE-ASSETS.md`.
- The item is AI-authored and fictional; see `docs/provenance.md`. No real client, human designer/engineer, brand or product is represented.
