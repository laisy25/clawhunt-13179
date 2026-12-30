#!/usr/bin/env node
// Regenerate the reference frames under ../inputs/reference from the built page.
// Run after `npm run build`: npm run render:stills
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outDir = path.resolve(root, '../inputs/reference');
fs.mkdirSync(outDir, { recursive: true });

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const freePort = () =>
  new Promise((resolve, reject) => {
    const server = net.createServer();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port;
      server.close(() => resolve(port));
    });
  });

const candidates = [
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);
const executablePath = candidates.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  console.error('No Chromium/Chrome/Edge executable found. Set CHROME_PATH.');
  process.exit(1);
}

const port = await freePort();
const server = spawn(process.execPath, ['scripts/static-server.mjs', String(port), './dist'], {
  cwd: root,
  stdio: 'ignore',
});
const waitForServer = async () => {
  for (let attempt = 0; attempt < 80; attempt += 1) {
    try {
      if ((await fetch(`http://127.0.0.1:${port}/`)).ok) return;
    } catch {
      // booting
    }
    await wait(100);
  }
  throw new Error('static server did not start');
};

let browser;
try {
  await waitForServer();
  browser = await chromium.launch({ executablePath, headless: true, args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11'] });
  const context = await browser.newContext({ viewport: { width: 1600, height: 1000 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await context.newPage();
  const logs = [];
  page.on('console', (message) => {
    if (message.type() === 'error') logs.push(message.text());
  });
  page.on('pageerror', (error) => logs.push(error.message));
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__MARGIN__?.getState?.().ready === true, null, { timeout: 20000 });
  await wait(500);

  const reset = async () => {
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
    await wait(350);
  };

  await reset();
  await page.screenshot({ path: path.join(outDir, 'look-01-default-1600x1000.png'), type: 'png' });

  await page.evaluate(() => {
    const api = window.__MARGIN__;
    api.setColor('top', 2);
    api.setColor('bottom', 1);
    api.setOuter(true);
    api.setSize('L');
  });
  await wait(500);
  await page.screenshot({ path: path.join(outDir, 'look-02-trench-1600x1000.png'), type: 'png' });

  await reset();
  await page.evaluate(() => {
    const api = window.__MARGIN__;
    api.setTop('knit');
    api.setBottom('skirt');
    api.setColor('top', 2);
    api.setColor('bottom', 0);
    api.setBody('curvy');
    api.setSize('L');
  });
  await wait(500);
  await page.screenshot({ path: path.join(outDir, 'look-03-knit-skirt-1600x1000.png'), type: 'png' });

  await reset();
  const [download] = await Promise.all([
    page.waitForEvent('download', { timeout: 20000 }),
    page.click('#saveLookButton'),
  ]);
  await download.saveAs(path.join(outDir, 'look-04-export-1200x1500.png'));
  await wait(300);

  await page.setViewportSize({ width: 1280, height: 720 });
  await reset();
  await page.screenshot({ path: path.join(outDir, 'look-05-desktop-1280x720.png'), type: 'png' });

  // Mobile frames use a fresh context so pointer/touch media queries are active.
  const mobileContext = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mobile = await mobileContext.newPage();
  await mobile.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'load' });
  await mobile.waitForFunction(() => window.__MARGIN__?.getState?.().ready === true, null, { timeout: 20000 });
  await wait(500);
  await mobile.screenshot({ path: path.join(outDir, 'look-06-mobile-390x844.png'), type: 'png' });
  await mobile.click('#openSheet');
  await wait(450);
  await mobile.screenshot({ path: path.join(outDir, 'look-07-mobile-sheet-390x844.png'), type: 'png' });
  await mobileContext.close();

  if (logs.length) {
    console.error('Console issues while rendering stills:', logs);
    process.exitCode = 1;
  } else {
    console.log(`Wrote 7 frames to ${outDir}`);
  }
} finally {
  if (browser) await browser.close();
  server.kill();
}
