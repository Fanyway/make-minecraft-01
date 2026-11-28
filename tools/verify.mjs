// Headless check for Sunspend: serve game/, open each screenshot scene in Chromium,
// collect console errors and paint the three 1280x720 JPEGs into screenshots/.
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';

const PORT = 8123;
const BASE = `http://127.0.0.1:${PORT}`;
const shots = [
  { name: '1-valley.jpg', query: '?shot=terrain&seed=7' },
  { name: '2-mining.jpg', query: '?shot=mining&seed=7' },
  { name: '3-dusk.jpg', query: '?shot=dusk&seed=7' },
];

mkdirSync('screenshots', { recursive: true });
const server = spawn(process.execPath, ['serve.ts', '--port', String(PORT)], { stdio: ['ignore', 'pipe', 'pipe'] });
await new Promise((resolve, reject) => {
  const timer = setTimeout(() => reject(new Error('server start timeout')), 15000);
  server.stdout.on('data', (chunk) => {
    if (String(chunk).includes('http://localhost')) {
      clearTimeout(timer);
      resolve();
    }
  });
});

const browser = await chromium.launch({
  executablePath: `${process.env.HOME}/.cache/ms-playwright/chromium-1148/chrome-linux/chrome`,
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--no-sandbox', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
const problems = [];
page.on('console', (message) => {
  if (message.type() === 'error') problems.push(`console: ${message.text()}`);
});
page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`));
page.on('requestfailed', (request) => problems.push(`requestfailed: ${request.url()}`));

let failed = false;
for (const shot of shots) {
  problems.length = 0;
  await page.goto(`${BASE}/${shot.query}`, { waitUntil: 'load' });
  try {
    await page.waitForFunction(() => window.__shotReady === true, null, { timeout: 30000 });
  } catch {
    problems.push('scene never signalled __shotReady');
  }
  await page.waitForTimeout(500);
  await page.screenshot({ path: `screenshots/${shot.name}`, type: 'jpeg', quality: 84 });
  const size = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, renderer: document.querySelector('canvas')?.toDataURL ? 'ok' : 'none' }));
  console.log(`${shot.name}: ${size.w}x${size.h}, ${problems.length} problem(s)`);
  for (const problem of problems) {
    failed = true;
    console.log(`  ! ${problem}`);
  }
}

await browser.close();
server.kill('SIGTERM');
if (failed) process.exitCode = 1;
