# Evidence — final clean run

Files in this directory are copied from the final verification run on 2026-12-30. They are part of the package and covered by `docs/checksums.sha256` (except this README list itself, which is also covered).

| File | What it is |
|---|---|
| `clean-install.log` | `npm ci` output in a clean `reference/` after deleting `node_modules`, `dist` and `tests/out` |
| `build.log` | `npm run build` output (Vite 8.4.5; JS 646.12 kB / gzip 165.20 kB; CSS 14.68 kB) |
| `unit-tests.log` | `npm test` output: 12/12 |
| `browser-tests.log` | `npm run test:e2e` console output: 69/69 in 52.9 s, including 30 s soak |
| `results.json` | The machine-readable test record (environment, checks, metrics, screenshots, timings) |
| `look-export-1200x1500.png` | Canvas-only export captured during the e2e run (516,327 bytes) |

Reproduce with:

```powershell
cd reference
Remove-Item node_modules,dist,tests\out -Recurse -Force -ErrorAction SilentlyContinue
npm ci
npm run build
npm test
npm run test:e2e
```

`CHROME_PATH` can point at Chrome/Chromium/Edge. The e2e server uses a free loopback port and a temporary browser profile. The run above is author self-verification, not an independent review; visual items V1–V6 still require the independent reviewer described in `rubric/acceptance.md`.
