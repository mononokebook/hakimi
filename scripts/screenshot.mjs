/**
 * 本地视觉/交互测试辅助脚本：用无头 Edge 打开 http://127.0.0.1:3000 并截图。
 * 用法：node scripts/screenshot.mjs [输出后缀] [宽] [高] [touch]
 * 注意：在 DSH 沙箱下启动浏览器需要更宽的权限，因此由外部用 danger-full-access 调用。
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const suffix = process.argv[2] || 'menu';
const width = Number(process.argv[3] || 1440);
const height = Number(process.argv[4] || 900);
const touch = process.argv[5] === 'touch';
const baseUrl = process.env.HAKIMI_BASE_URL || 'http://127.0.0.1:3000';
const port = 9300 + Math.floor(Math.random() * 600);
const profileDir = path.resolve('test-artifacts', `edge-profile-${process.pid}`);
fs.mkdirSync(profileDir, { recursive: true });
fs.mkdirSync('test-artifacts', { recursive: true });

const edge = spawn(
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  [
    '--headless=new',
    '--no-sandbox',
    '--disable-gpu-sandbox',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-crash-reporter',
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--mute-audio',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`,
    'about:blank',
  ],
  { stdio: 'ignore', windowsHide: true },
);

async function waitForPort() {
  for (let i = 0; i < 80; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/version`);
      if (res.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('Edge devtools port did not open');
}

let browser;
try {
  await waitForPort();
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = browser.contexts()[0] || (await browser.newContext());
  const page = await ctx.newPage();
  await page.setViewportSize({ width, height });
  if (touch) {
    await ctx.addInitScript(() => {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        value: (q) => ({ matches: q.includes('coarse'), media: q, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {} }),
      });
    });
  }
  const errors = [];
  page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(`[console.error] ${msg.text()}`);
    if (msg.type() === 'warning' && msg.text().includes('WebGL')) errors.push(`[console.warn] ${msg.text()}`);
  });
  await page.goto(`${baseUrl}/?touch=${touch ? '1' : '0'}`, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await page.waitForFunction(() => window.__HAKIMI__?.net?.ready === true, null, { timeout: 90000 });
  await page.waitForTimeout(2200);
  const stateInfo = await page.evaluate(() => ({
    screen: window.__HAKIMI__?.getScreen?.(),
    connected: window.__HAKIMI__?.net?.ready,
    canvas: document.getElementById('menu-canvas')?.getBoundingClientRect().toJSON(),
    title: document.title,
    bodyClass: document.body.className,
    bodyScreen: document.body.dataset.screen,
  }));
  console.log('state:', JSON.stringify(stateInfo));
  if (errors.length) console.log('errors:\n' + errors.join('\n'));
  await page.screenshot({ path: `test-artifacts/${suffix}.png` });
  console.log(`saved test-artifacts/${suffix}.png (${width}x${height})`);
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  if (browser) {
    try {
      await browser.close();
    } catch {}
  }
  try {
    edge.kill();
  } catch {}
}
