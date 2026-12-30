#!/usr/bin/env node
// Browser acceptance suite for the built MARGIN 03 reference.
// Run: npm run build && node tests/e2e.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { PNG } from 'pngjs';
import pixelmatch from 'pixelmatch';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outDir = path.join(here, 'out');
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });

const results = {
  startedAt: new Date().toISOString(),
  environment: {
    node: process.version,
    platform: process.platform,
    arch: process.arch,
    browser: null,
    viewport: '1280x720',
  },
  checks: [],
  metrics: {},
  screenshots: {},
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function check(condition, message) {
  if (!condition) throw new Error(message);
  results.checks.push(message);
  console.log(`  ok  ${message}`);
}

function info(message) {
  console.log(`  --  ${message}`);
}

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      server.close(() => resolve(port));
    });
  });
}

function findBrowser() {
  const candidates = [
    process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
    process.env.CHROME_PATH,
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ].filter(Boolean);
  return candidates.find((candidate) => fs.existsSync(candidate));
}

function decode(buffer) {
  return PNG.sync.read(buffer);
}

function comparePng(bufferA, bufferB) {
  const a = decode(bufferA);
  const b = decode(bufferB);
  if (a.width !== b.width || a.height !== b.height) {
    throw new Error(`Screenshot dimensions changed: ${a.width}x${a.height} vs ${b.width}x${b.height}`);
  }
  const count = pixelmatch(a.data, b.data, null, a.width, a.height, {
    threshold: 0.12,
    includeAA: false,
  });
  return { changed: count, ratio: count / (a.width * a.height), width: a.width, height: a.height };
}

function stats(png) {
  let dark = 0;
  let bright = 0;
  let sum = 0;
  const colors = new Set();
  for (let index = 0; index < png.data.length; index += 4) {
    const r = png.data[index];
    const g = png.data[index + 1];
    const b = png.data[index + 2];
    const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    sum += luma;
    if (luma < 80) dark += 1;
    if (luma > 200) bright += 1;
    if (colors.size < 4000) colors.add((r >> 3) << 10 | (g >> 3) << 5 | (b >> 3));
  }
  const total = png.width * png.height;
  return {
    width: png.width,
    height: png.height,
    meanLuma: sum / total,
    darkFraction: dark / total,
    brightFraction: bright / total,
    quantizedColors: colors.size,
  };
}

async function waitForServer(url) {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      const response = await fetch(url);
      if (response.ok) return;
    } catch {
      // keep polling
    }
    await wait(100);
  }
  throw new Error('Static server did not become ready.');
}

async function getState(page) {
  return page.evaluate(() => window.__MARGIN__?.getState?.() ?? null);
}

async function waitReady(page, timeout = 20000) {
  await page.waitForFunction(() => window.__MARGIN__?.getState?.().ready === true, null, { timeout });
}

async function shot(page, name, clip) {
  const buffer = await page.screenshot({ type: 'png', ...(clip ? { clip } : {}) });
  fs.writeFileSync(path.join(outDir, name), buffer);
  results.screenshots[name] = buffer.byteLength;
  return buffer;
}

const CLIP = { x: 360, y: 20, width: 560, height: 680 };

async function resetLook(page) {
  await page.evaluate(() => {
    const api = window.__MARGIN__;
    api.setAutoRotate(false);
    api.setOuter(false);
    api.setTop('shirt');
    api.setBottom('trousers');
    api.setSize('M');
    api.setBody('standard');
    api.setColor('top', 0);
    api.setColor('bottom', 0);
    api.resetCamera();
  });
  await wait(120);
}

function fitRow(state, garmentId) {
  return state.fit.find((row) => row.garmentId === garmentId);
}

function rowValues(row) {
  return row.dimensions.map((dimension) => [dimension.key, dimension.easeCm, dimension.status]);
}

function watchPage(page, issues, requests, failures) {
  page.on('console', (message) => {
    if (message.type() === 'error') issues.push(message.text());
  });
  page.on('pageerror', (error) => issues.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => {
    failures.push(`${request.url()} :: ${request.failure()?.errorText ?? 'failed'}`);
  });
  page.on('request', (request) => {
    if (request.url().startsWith('http')) requests.add(request.url());
  });
}

const serverLog = [];
const port = await freePort();
const baseUrl = `http://127.0.0.1:${port}`;
const server = spawn(process.execPath, ['scripts/static-server.mjs', String(port), './dist'], {
  cwd: root,
  stdio: ['ignore', 'pipe', 'pipe'],
});
server.stdout.on('data', (chunk) => serverLog.push(String(chunk)));
server.stderr.on('data', (chunk) => serverLog.push(String(chunk)));

let browser;
try {
  await waitForServer(baseUrl);
  const executablePath = findBrowser();
  if (!executablePath) throw new Error('Chrome/Chromium/Edge not found. Set CHROME_PATH.');
  results.environment.browserPath = executablePath;
  const args = ['--enable-webgl', '--ignore-gpu-blocklist'];
  if (process.platform === 'win32') args.push('--use-angle=d3d11');
  browser = await chromium.launch({ executablePath, headless: true, args });
  results.environment.browser = await browser.version();
  info(`browser ${browser.version()}`);

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  const issues = [];
  const requests = new Set();
  const failures = [];
  watchPage(page, issues, requests, failures);

  await page.goto(`${baseUrl}/`, { waitUntil: 'load' });
  await waitReady(page);
  await wait(250);

  // ---------------------------------------------------------------- load/default
  const started = Date.now();
  let state = await getState(page);
  results.metrics.readyMs = state.readyMs;
  check(state.ready === true && Number.isFinite(state.readyMs) && state.readyMs < 5000, `ready in ${state.readyMs} ms (< 5000 ms), loader dismissed`);
  check(
    state.look.top === 'shirt' && state.look.bottom === 'trousers' && state.look.outer === null,
    'default look is shirt + trousers, no outer layer',
  );
  check(state.size === 'M' && state.bodyPreset === 'standard', 'default size M and body preset standard');
  check(
    JSON.stringify(state.garmentIds) === JSON.stringify(['shirt', 'trousers']),
    'default scene contains exactly two garments: shirt and trousers',
  );
  check(
    JSON.stringify(rowValues(fitRow(state, 'shirt'))) ===
      JSON.stringify([['chest', 12, '合身'], ['waist', 16, '宽松']]) &&
      JSON.stringify(rowValues(fitRow(state, 'trousers'))) ===
        JSON.stringify([['waist', 6, '合身'], ['hip', 8, '合身']]),
    'default fit rows match data: +12 合身, +16 宽松, +6 合身, +8 合身',
  );
  check(
    state.renderer.webgl2 === true && state.renderer.shadows === true && state.renderer.calls > 20 && state.renderer.triangles > 15000,
    `WebGL2 scene with shadows rendered (${state.renderer.calls} calls, ${state.renderer.triangles} triangles)`,
  );
  check(state.viewport.width === 1280 && state.viewport.height === 720, 'viewport reported as 1280 x 720');
  const defaultShot = await shot(page, 'desktop-default-1280x720.png');
  const defaultStats = stats(decode(defaultShot));
  results.metrics.defaultPixels = defaultStats;
  check(
    defaultStats.darkFraction > 0.01 && defaultStats.brightFraction > 0.05 && defaultStats.quantizedColors > 50,
    'default frame is non-blank with dark garment and light studio pixels',
  );
  const options = await page.locator('.option').count();
  check(options === 4 && (await page.locator('.swatch').count()) >= 9, 'four garment choices and three swatches per slot are present');
  check(
    (await page.locator('#sizeOptions button').count()) === 3 &&
      (await page.locator('#bodyOptions button').count()) === 3 &&
      (await page.locator('#cameraOptions button').count()) === 4,
    'size, body and camera controls expose 3/3/4 choices',
  );
  await page.click('#helpButton');
  await wait(150);
  const dialogText = await page.locator('#helpDialog').innerText();
  check((await page.locator('#helpDialog').getAttribute('open')) !== null && dialogText.includes('虚构') && dialogText.includes('AI'), 'help dialog opens with fictional/AI disclosure');
  await page.keyboard.press('Escape');
  await wait(150);
  check((await page.locator('#helpDialog').getAttribute('open')) === null, 'Escape closes the help dialog');

  // ------------------------------------------------------------------ camera/orbit
  const beforeDrag = await getState(page);
  const beforeDragShot = await shot(page, 'orbit-before.png', CLIP);
  await page.mouse.move(640, 340);
  await page.mouse.down();
  await page.mouse.move(770, 340, { steps: 10 });
  await page.mouse.up();
  await wait(250);
  const afterDrag = await getState(page);
  const dragDiff = comparePng(beforeDragShot, await shot(page, 'orbit-after.png', CLIP));
  results.metrics.dragAzimuthDelta = Math.abs(afterDrag.camera.azimuth - beforeDrag.camera.azimuth);
  results.metrics.dragPixelRatio = dragDiff.ratio;
  check(
    Math.abs(afterDrag.camera.azimuth - beforeDrag.camera.azimuth) >= 0.2 && dragDiff.ratio >= 0.02,
    `drag orbits the camera by ${results.metrics.dragAzimuthDelta} rad with ${(dragDiff.ratio * 100).toFixed(1)}% pixel change`,
  );
  check(
    afterDrag.look.top === beforeDrag.look.top && afterDrag.look.bottom === beforeDrag.look.bottom && afterDrag.cameraPreset === 'custom',
    'drag does not change the look and marks the camera as custom',
  );

  const beforeWheel = await getState(page);
  await page.mouse.move(640, 340);
  await page.mouse.wheel(0, -320);
  await wait(250);
  const afterWheel = await getState(page);
  check(Math.abs(afterWheel.camera.distance - beforeWheel.camera.distance) > 0.1, 'wheel changes camera distance');

  await page.evaluate(() => window.__MARGIN__.setCameraPreset('front', false));
  const gotoCamera = async (name, expectedAzimuth) => {
    await page.click(`[data-camera="${name}"]`);
    await wait(820);
    const camera = (await getState(page)).camera;
    check(Math.abs(camera.azimuth - expectedAzimuth) < 0.06, `camera preset ${name} reaches ${expectedAzimuth.toFixed(3)} rad (got ${camera.azimuth})`);
  };
  await gotoCamera('side', Math.PI / 2);
  await gotoCamera('back', Math.PI);
  await gotoCamera('front', 0);
  await gotoCamera('reset', 0.1834);

  await page.evaluate(() => window.__MARGIN__.resetCamera());
  await page.click('#autoRotateButton');
  await wait(1450);
  const autoState = await getState(page);
  check(autoState.autoRotate === true && Math.abs(autoState.camera.azimuth - 0.1834) > 0.04, 'auto-rotate is on and advances the azimuth');
  await page.click('#autoRotateButton');
  await wait(350);
  const stopA = await getState(page);
  await wait(700);
  const stopB = await getState(page);
  check(stopA.autoRotate === false && Math.abs(stopB.camera.azimuth - stopA.camera.azimuth) < 0.005, 'auto-rotate off settles to a stable azimuth');
  await page.evaluate(() => window.__MARGIN__.resetCamera());

  // ------------------------------------------------------------------- look/state
  await resetLook(page);
  const beforeTop = await shot(page, 'look-before-knit.png', CLIP);
  await page.click('.option[data-slot="top"][data-garment="knit"]');
  await wait(250);
  state = await getState(page);
  const beforeKnitShot = await shot(page, 'look-knit.png', CLIP);
  const knitDiff = comparePng(beforeTop, beforeKnitShot);
  check(
    state.look.top === 'knit' && state.garmentIds.includes('knit') && !state.garmentIds.includes('shirt') && knitDiff.ratio > 0.01,
    `top switches to knit, shirt is removed and ${(knitDiff.ratio * 100).toFixed(1)}% of the model area changes`,
  );
  check(
    JSON.stringify(rowValues(fitRow(state, 'knit'))) === JSON.stringify([['chest', 6, '合身'], ['waist', 12, '宽松']]),
    'knit M fit rows recompute to +6 合身 / +12 宽松',
  );

  const beforeBottom = await shot(page, 'look-before-skirt.png', CLIP);
  await page.click('.option[data-slot="bottom"][data-garment="skirt"]');
  await wait(250);
  state = await getState(page);
  const skirtDiff = comparePng(beforeBottom, await shot(page, 'look-knit-skirt.png', CLIP));
  check(
    state.look.bottom === 'skirt' && !state.garmentIds.includes('trousers') && skirtDiff.ratio > 0.01,
    `bottom switches to skirt and ${(skirtDiff.ratio * 100).toFixed(1)}% of the model area changes`,
  );
  check(
    JSON.stringify(rowValues(fitRow(state, 'skirt'))) === JSON.stringify([['waist', 6, '合身'], ['hip', 12, '宽松']]),
    'skirt M fit rows recompute to +6 合身 / +12 宽松',
  );

  const beforeOuter = await shot(page, 'look-before-trench.png', CLIP);
  await page.click('#outerToggle');
  await wait(300);
  state = await getState(page);
  const trenchDiff = comparePng(beforeOuter, await shot(page, 'look-trench.png', CLIP));
  check(
    state.look.outer === 'trench' && state.garmentIds.length === 3 && state.fit.length === 3 && trenchDiff.ratio > 0.01,
    `outer toggle adds trench (${(trenchDiff.ratio * 100).toFixed(1)}% model change, 3 fit rows)`,
  );
  check(
    (await page.locator('#outerToggle').getAttribute('aria-pressed')) === 'true' &&
      (await page.locator('.fit-item').count()) === 3,
    'outer toggle reflects aria-pressed and the fit panel lists three garments',
  );
  check(
    JSON.stringify(rowValues(fitRow(state, 'trench'))) === JSON.stringify([['chest', 20, '宽松'], ['waist', 26, '宽松']]),
    'trench M fit rows are +20 宽松 / +26 宽松',
  );

  await resetLook(page);
  await page.click('.option[data-slot="top"][data-garment="knit"]');
  await page.click('#outerToggle');
  await wait(250);
  await page.click('[data-size="S"]');
  await wait(300);
  const sizeS = await getState(page);
  const sizeSShot = await shot(page, 'size-S.png', CLIP);
  check(
    sizeS.size === 'S' &&
      JSON.stringify(rowValues(fitRow(sizeS, 'knit'))) === JSON.stringify([['chest', 0, '偏紧'], ['waist', 6, '合身']]) &&
      fitRow(sizeS, 'trench').dimensions[0].status === '合身',
    'size S updates every fit row (knit +0 偏紧, trench +12 合身)',
  );
  await page.click('[data-size="L"]');
  await wait(300);
  const sizeL = await getState(page);
  const sizeLShot = await shot(page, 'size-L.png', CLIP);
  const sizeDiff = comparePng(sizeSShot, sizeLShot);
  const topS = sizeS.garments.find((garment) => garment.id === 'knit');
  const topL = sizeL.garments.find((garment) => garment.id === 'knit');
  check(
    sizeL.size === 'L' &&
      JSON.stringify(rowValues(fitRow(sizeL, 'knit'))) === JSON.stringify([['chest', 12, '宽松'], ['waist', 18, '宽松']]) &&
      sizeDiff.ratio > 0.01,
    `size L widens/lengthens the knit and changes ${(sizeDiff.ratio * 100).toFixed(1)}% of the model area`,
  );
  check(
    topL.bbox.size[0] > topS.bbox.size[0] + 0.004,
    `knit L outer width ${topL.bbox.size[0].toFixed(3)} m exceeds S ${topS.bbox.size[0].toFixed(3)} m by > 4 mm`,
  );

  await resetLook(page);
  const colorBefore = await shot(page, 'color-before.png', CLIP);
  await page.click('[data-slot="top"][data-color="2"]');
  await wait(250);
  state = await getState(page);
  const colorShot = await shot(page, 'color-clay.png', CLIP);
  check(
    state.colors.top.hex.toLowerCase() === '#b56349' && state.colors.top.name === '陶土' && state.look.top === 'shirt',
    'colour swatch changes the shirt to 陶土 #b56349',
  );
  check(
    (await page.locator('[data-slot="top"][data-color="2"]').getAttribute('aria-pressed')) === 'true' &&
      comparePng(colorBefore, colorShot).ratio > 0.005,
    'colour swatch exposes aria-pressed and visibly recolours the garment',
  );

  await resetLook(page);
  await page.click('[data-body="slim"]');
  await wait(350);
  const slim = await getState(page);
  check(
    slim.bodyPreset === 'slim' && slim.look.top === 'shirt' && fitRow(slim, 'shirt').dimensions[0].easeCm === 16 && fitRow(slim, 'shirt').dimensions[0].status === '宽松',
    'body preset slim recomputes shirt chest ease to +16 宽松',
  );
  await page.click('[data-body="curvy"]');
  await wait(350);
  const curvy = await getState(page);
  check(
    curvy.bodyPreset === 'curvy' && fitRow(curvy, 'shirt').dimensions[0].easeCm === 2 && fitRow(curvy, 'shirt').dimensions[0].status === '偏紧',
    'body preset curvy recomputes shirt chest ease to +2 偏紧',
  );
  check(curvy.fitSummary.偏紧 >= 1, 'fit summary reports at least one tight dimension for the curvy preset');

  // --------------------------------------------------------------- keyboard/UI
  await resetLook(page);
  await page.keyboard.press('2');
  await page.keyboard.press('4');
  await page.keyboard.press('o');
  await wait(300);
  state = await getState(page);
  check(
    state.look.top === 'knit' && state.look.bottom === 'skirt' && state.look.outer === 'trench',
    'keyboard 2/4/o selects knit, skirt and outer trench',
  );
  await page.keyboard.press('v');
  await wait(200);
  const afterV = await getState(page);
  check(afterV.bodyPreset !== 'standard', 'keyboard v cycles the body preset');
  await page.keyboard.press('f');
  await wait(820);
  check(Math.abs((await getState(page)).camera.azimuth) < 0.06, 'keyboard f reaches the front camera');
  const [keyboardDownload] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.keyboard.press('p'),
  ]);
  await wait(400);
  const keyboardLook = (await getState(page)).lastLook;
  results.metrics.keyboardSave = keyboardLook;
  check(
    Boolean(keyboardLook) && keyboardLook.width === 1200 && keyboardLook.height === 1500 && keyboardDownload.suggestedFilename() === keyboardLook.filename,
    'keyboard p exports a 1200 x 1500 look and records lastLook',
  );
  await page.keyboard.press('Escape');

  const fitText = await page.locator('#fitPanel').innerText();
  check(!/NaN|undefined|null/.test(fitText) && fitText.includes('松量'), 'fit panel contains readable values and no NaN/undefined');
  check(
    (await page.locator('#fitPanel').innerText()).includes('+'),
    'fit panel displays signed ease values with a + sign',
  );

  // ------------------------------------------------------------------- save PNG
  await resetLook(page);
  const beforeExport = await getState(page);
  const beforeExportShot = await shot(page, 'export-before.png', CLIP);
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.click('#saveLookButton'),
  ]);
  const exportPath = path.join(outDir, 'look-export.png');
  await download.saveAs(exportPath);
  const exportBuffer = fs.readFileSync(exportPath);
  const exportPng = decode(exportBuffer);
  const exportStats = stats(exportPng);
  results.metrics.export = {
    filename: download.suggestedFilename(),
    bytes: exportBuffer.byteLength,
    width: exportPng.width,
    height: exportPng.height,
    stats: exportStats,
  };
  check(
    exportPng.width === 1200 && exportPng.height === 1500 && exportBuffer.byteLength >= 80000,
    `look export is a 1200 x 1500 PNG (${(exportBuffer.byteLength / 1024).toFixed(1)} KB)`,
  );
  check(
    exportStats.darkFraction > 0.01 && exportStats.brightFraction > 0.05 && exportStats.quantizedColors > 50,
    'exported look is non-blank and contains garment/studio content',
  );
  let cornerDark = 0;
  let cornerTotal = 0;
  for (let y = 0; y < 150; y += 1) {
    for (let x = 0; x < 300; x += 1) {
      const index = (y * exportPng.width + x) * 4;
      const luma = 0.2126 * exportPng.data[index] + 0.7152 * exportPng.data[index + 1] + 0.0722 * exportPng.data[index + 2];
      if (luma < 80) cornerDark += 1;
      cornerTotal += 1;
    }
  }
  check(cornerDark / cornerTotal < 0.05, 'export is generated from the WebGL canvas without the dark UI panel (top-left corner)');
  check(download.suggestedFilename().startsWith('MARGIN03_') && download.suggestedFilename().endsWith('.png'), 'export uses the MARGIN03_*.png naming pattern');
  const afterExport = await getState(page);
  check(
    afterExport.lastLook?.width === 1200 &&
      afterExport.lastLook?.height === 1500 &&
      afterExport.lastLook?.bytes >= 80000,
    'lastLook metadata records dimensions and size',
  );
  check(
    Math.abs(afterExport.camera.azimuth - beforeExport.camera.azimuth) < 0.02 &&
      afterExport.viewport.width === 1280 &&
      afterExport.viewport.height === 720 &&
      afterExport.look.top === beforeExport.look.top,
    'look export restores camera, viewport and look',
  );
  const exportDiff = comparePng(beforeExportShot, await shot(page, 'export-after.png', CLIP));
  check(exportDiff.ratio < 0.03, 'canvas returns to the pre-export framing after saving');
  check(
    (await page.evaluate(() => typeof window.__MARGIN__.saveLook)) === 'function' &&
      (await page.evaluate(() => typeof window.__MARGIN__.getState)) === 'function' &&
      (await page.evaluate(() => typeof window.__MARGIN__.setColor)) === 'function',
    'window.__MARGIN__ exposes the documented QA methods',
  );

  // ------------------------------------------------------------------ local data
  const cookies = await context.cookies();
  const storage = await page.evaluate(() => ({ local: localStorage.length, session: sessionStorage.length }));
  check(cookies.length === 0 && storage.local === 0 && storage.session === 0, 'no cookies or web storage are written');
  const external = [...requests].filter((url) => new URL(url).origin !== baseUrl);
  check(external.length === 0 && failures.length === 0, `no external or failed requests (${requests.size} requests, ${external.length} external)`);

  // ---------------------------------------------------------------------- mobile
  const mobileContext = await browser.newContext({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  const mobileIssues = [];
  const mobileRequests = new Set();
  const mobileFailures = [];
  const mobilePage = await mobileContext.newPage();
  watchPage(mobilePage, mobileIssues, mobileRequests, mobileFailures);
  await mobilePage.goto(`${baseUrl}/`, { waitUntil: 'load' });
  await waitReady(mobilePage);
  await wait(250);
  const mobileState = await getState(mobilePage);
  const mobileBarVisible = await mobilePage.locator('.mobile-bar').isVisible();
  const sheetClosed = await mobilePage.evaluate(() => {
    const sheet = document.getElementById('sheet');
    return !sheet.classList.contains('is-open') && getComputedStyle(sheet).visibility === 'hidden';
  });
  check(
    mobileState.viewport.width === 390 && mobileState.viewport.height === 844 && mobileState.mobile === true,
    'mobile viewport reports 390 x 844 and mobile mode',
  );
  check(
    mobileBarVisible &&
      sheetClosed &&
      (await mobilePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)),
    'mobile layout has a bottom bar, a hidden sheet and no horizontal overflow',
  );
  await shot(mobilePage, 'mobile-390x844-closed.png');
  await mobilePage.click('#openSheet');
  await wait(400);
  const sheetOpen = await mobilePage.locator('#sheet').evaluate((element) => ({
    open: element.classList.contains('is-open'),
    visibility: getComputedStyle(element).visibility,
  }));
  check(sheetOpen.open && sheetOpen.visibility === 'visible', 'mobile sheet opens from the bottom bar');
  const mobileKnit = mobilePage.locator('.option[data-slot="top"][data-garment="knit"]');
  check(await mobileKnit.isVisible(), 'mobile sheet exposes the garment options');
  await mobileKnit.tap();
  await wait(300);
  check((await getState(mobilePage)).look.top === 'knit', 'touch tap inside the mobile sheet changes the top garment');
  check(
    await mobilePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
    'mobile sheet open still has no horizontal overflow',
  );
  await shot(mobilePage, 'mobile-390x844-sheet.png');
  await mobilePage.click('#closeSheet');
  await wait(350);
  check(
    !(await mobilePage.locator('#sheet').evaluate((element) => element.classList.contains('is-open'))),
    'mobile sheet closes via the 完成 button',
  );
  check(
    mobileIssues.length === 0 && mobileFailures.length === 0,
    `mobile run has no console errors or failed requests (${mobileRequests.size} requests)`,
  );
  await mobileContext.close();

  // -------------------------------------------------------------- reduced motion
  const reducedContext = await browser.newContext({
    viewport: { width: 1024, height: 700 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });
  const reducedIssues = [];
  const reducedRequests = new Set();
  const reducedFailures = [];
  const reducedPage = await reducedContext.newPage();
  watchPage(reducedPage, reducedIssues, reducedRequests, reducedFailures);
  await reducedPage.goto(`${baseUrl}/`, { waitUntil: 'load' });
  await waitReady(reducedPage);
  await wait(200);
  const reducedState = await getState(reducedPage);
  check(
    reducedState.reducedMotion === true && reducedState.autoRotate === false,
    'prefers-reduced-motion starts with auto-rotate off',
  );
  await reducedPage.click('[data-camera="side"]');
  await wait(120);
  const reducedCamera = (await getState(reducedPage)).camera;
  check(
    Math.abs(reducedCamera.azimuth - Math.PI / 2) < 0.06,
    'reduced motion jumps to the side camera without a tween',
  );
  check(
    reducedIssues.length === 0 && reducedFailures.length === 0,
    'reduced-motion run has no console errors or failed requests',
  );
  await reducedContext.close();

  // ---------------------------------------------------------------- WebGL fallback
  const fallbackContext = await browser.newContext({ viewport: { width: 1024, height: 700 } });
  const fallbackPage = await fallbackContext.newPage();
  await fallbackPage.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(type, ...rest) {
      if (String(type).startsWith('webgl')) return null;
      return original.call(this, type, ...rest);
    };
  });
  await fallbackPage.goto(`${baseUrl}/`, { waitUntil: 'load' });
  await wait(700);
  const fallback = await fallbackPage.evaluate(() => ({
    fatalHidden: document.getElementById('fatal').hidden,
    fatalText: document.getElementById('fatal').textContent,
    ready: window.__MARGIN__?.getState?.().ready,
    loaderHidden: document.getElementById('loader').hidden,
  }));
  check(
    fallback.fatalHidden === false &&
      fallback.ready === false &&
      fallback.loaderHidden === true &&
      /WebGL 2/.test(fallback.fatalText),
    'WebGL 2 failure shows a readable fallback instead of a blank canvas',
  );
  await fallbackContext.close();

  // ---------------------------------------------------------------- 30 s stability
  await resetLook(page);
  await page.evaluate(() => window.__MARGIN__.setAutoRotate(true));
  const soakStart = await getState(page);
  await wait(30000);
  const soakEnd = await getState(page);
  results.metrics.soak = {
    seconds: 30,
    frameDelta: soakEnd.frame - soakStart.frame,
    azimuthDelta: soakEnd.camera.azimuth - soakStart.camera.azimuth,
    fps: soakEnd.fps,
    avgFrameMs: soakEnd.avgFrameMs,
    calls: soakEnd.renderer.calls,
    triangles: soakEnd.renderer.triangles,
    geometries: soakEnd.renderer.geometries,
    textures: soakEnd.renderer.textures,
  };
  check(soakEnd.ready === true && soakEnd.frame > 0 && soakEnd.fps > 0, '30 s auto-rotate soak keeps the scene alive');
  check(issues.length === 0, `no console/page errors during the run (${issues.length})`);
  check(failures.length === 0, `no failed requests during the run (${failures.length})`);
  await page.evaluate(() => window.__MARGIN__.setAutoRotate(false));
  await shot(page, 'desktop-after-soak.png');

  // --------------------------------------------------------------- render budget
  await resetLook(page);
  await page.evaluate(() => {
    const api = window.__MARGIN__;
    api.setOuter(true);
    api.setSize('L');
    api.setTop('knit');
    api.setBottom('skirt');
    api.setBody('curvy');
  });
  await wait(500);
  const budget = await getState(page);
  results.metrics.budget = {
    calls: budget.renderer.calls,
    triangles: budget.renderer.triangles,
    geometries: budget.renderer.geometries,
    textures: budget.renderer.textures,
    avgFrameMs: budget.avgFrameMs,
  };
  check(
    budget.renderer.calls <= 160 && budget.renderer.triangles <= 200000,
    `worst-case look stays within 160 draw calls / 200k triangles (${budget.renderer.calls} / ${budget.renderer.triangles})`,
  );
  check(
    budget.avgFrameMs <= 33.4,
    `reference frame time stays below 33.4 ms on this machine (${budget.avgFrameMs} ms)`,
  );
  await shot(page, 'desktop-worst-look.png');
  await resetLook(page);

  results.finishedAt = new Date().toISOString();
  results.metrics.requestCount = requests.size;
  results.metrics.consoleIssues = issues;
  results.metrics.failures = failures;
  results.metrics.externalRequests = external;
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
  console.log(`\nPASS ${results.checks.length} checks in ${((Date.parse(results.finishedAt) - Date.parse(results.startedAt)) / 1000).toFixed(1)} s`);
} catch (error) {
  results.failedAt = new Date().toISOString();
  results.error = String(error?.stack ?? error);
  fs.writeFileSync(path.join(outDir, 'results.json'), JSON.stringify(results, null, 2));
  console.error(error);
  if (serverLog.length) console.error(serverLog.join(''));
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
  server.kill();
}
