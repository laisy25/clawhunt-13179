#!/usr/bin/env node
// Rasterise an authored SVG input with Chromium.
// Usage: node scripts/render-svg.mjs <input.svg> <output.png> [width] [height]
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';

const [inputArg, outputArg, widthArg = '1600', heightArg = '900'] = process.argv.slice(2);
if (!inputArg || !outputArg) {
  console.error('Usage: node scripts/render-svg.mjs <input.svg> <output.png> [width] [height]');
  process.exit(1);
}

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

const input = path.resolve(inputArg);
const output = path.resolve(outputArg);
const width = Number(widthArg);
const height = Number(heightArg);
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(input).href, { waitUntil: 'load' });
  await page.waitForTimeout(300);
  await page.screenshot({ path: output, type: 'png' });
  console.log(`Rendered ${input} -> ${output} (${width}x${height})`);
} finally {
  await browser.close();
}
