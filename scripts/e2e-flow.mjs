/**
 * 双人联机流程冒烟测试：建房 → 同号加入 → 选猫 → 进入战斗。
 * 需要更宽的执行权限（用于启动无头 Edge）。
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const port = 9300 + Math.floor(Math.random() * 600);
const profileDir = path.resolve('test-artifacts', `edge-e2e-profile-${process.pid}`);
fs.mkdirSync(profileDir, { recursive: true });
fs.mkdirSync('test-artifacts', { recursive: true });
const roomCode = String(1000 + Math.floor(Math.random() * 9000));
const errors = [];

const edge = spawn(
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  [
    '--headless=new', '--no-sandbox', '--disable-gpu-sandbox', '--no-first-run', '--no-default-browser-check',
    '--disable-crash-reporter', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--mute-audio', `--remote-debugging-port=${port}`,
    `--user-data-dir=${profileDir}`, 'about:blank',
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

function attach(page, name) {
  page.on('pageerror', (e) => errors.push(`[${name} pageerror] ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[${name} console.error] ${m.text()}`);
  });
}

async function shot(page, name) {
  await page.screenshot({ path: `test-artifacts/${name}.png` });
  console.log('shot', name);
}

let browser;
try {
  await waitForPort();
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = browser.contexts()[0] || (await browser.newContext());
  const p1 = await ctx.newPage();
  const p2 = await ctx.newPage();
  for (const [p, name] of [[p1, 'p1'], [p2, 'p2']]) {
    attach(p, name);
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.goto('http://127.0.0.1:3000/?desktop=1', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.__HAKIMI__?.net?.ready === true, null, { timeout: 15000 });
  }
  await p1.bringToFront();
  await p1.evaluate(() => document.querySelector('#btn-start').click());
  await p1.waitForSelector('#room-modal:not([hidden])');
  await p1.fill('#room-input', roomCode);
  await shot(p1, 'e2e-01-room-modal');
  await p1.click('#room-submit');
  await p1.waitForFunction(() => window.__HAKIMI__?.getState()?.phase === 'waiting', null, { timeout: 10000 });
  await p1.waitForTimeout(500);
  const waitInfo = await p1.evaluate(() => ({ screen: __HAKIMI__.getScreen(), state: __HAKIMI__.getState().phase, room: __HAKIMI__.getState().room }));
  console.log('room created:', waitInfo);
  await shot(p1, 'e2e-02-waiting');

  await p2.bringToFront();
  await p2.evaluate(() => document.querySelector('#btn-start').click());
  await p2.waitForSelector('#room-modal:not([hidden])');
  await p2.fill('#room-input', roomCode);
  await p2.click('#room-submit');
  await p2.waitForFunction(() => window.__HAKIMI__?.getState()?.phase === 'selecting', null, { timeout: 10000 });
  await p1.waitForFunction(() => window.__HAKIMI__?.getState()?.phase === 'selecting', null, { timeout: 10000 });
  await p1.waitForTimeout(500);
  console.log('joined, room:', await p2.evaluate(() => __HAKIMI__.getState().room));
  await shot(p1, 'e2e-03-select-cow');

  await p1.evaluate(() => document.querySelector('.cat-tab[data-cat="cow"]').click());
  await p1.evaluate(() => document.querySelector('.skin-btn[data-skin="croc"]').click());
  await p2.evaluate(() => document.querySelector('.cat-tab[data-cat="orange"]').click());
  await p2.evaluate(() => document.querySelector('.skin-btn[data-skin="none"]').click());
  await p1.waitForFunction(() => __HAKIMI__.getState().players.find((p) => p.slot === __HAKIMI__.getState().you)?.skin === 'croc', null, { timeout: 5000 });
  await p1.waitForTimeout(450);
  await shot(p1, 'e2e-04-select-croc');
  await p2.bringToFront();
  await shot(p2, 'e2e-05-select-orange');

  await p2.evaluate(() => document.querySelector('#btn-select-lock').click());
  await p1.waitForTimeout(150);
  await p1.evaluate(() => document.querySelector('#btn-select-lock').click());
  await p1.waitForFunction(() => __HAKIMI__.getState().phase === 'prep', null, { timeout: 5000 });
  await p2.waitForFunction(() => __HAKIMI__.getState().phase === 'prep', null, { timeout: 5000 });
  await p1.waitForTimeout(350);
  await p1.bringToFront();
  await shot(p1, 'e2e-06-prep');
  console.log('prep state', await p1.evaluate(() => ({ phase: __HAKIMI__.getState().phase, me: __HAKIMI__.getState().players.find((p) => p.slot === __HAKIMI__.getState().you) })));

  await p1.evaluate(() => document.querySelector('#btn-enter-battle').click());
  await p2.evaluate(() => document.querySelector('#btn-enter-battle').click());
  await p1.waitForFunction(() => ['countdown', 'playing'].includes(__HAKIMI__.getState().phase), null, { timeout: 8000 });
  await p2.waitForFunction(() => ['countdown', 'playing'].includes(__HAKIMI__.getState().phase), null, { timeout: 8000 });
  await p1.waitForTimeout(500);
  await shot(p1, 'e2e-07-countdown');
  await p1.waitForFunction(() => __HAKIMI__.getState().phase === 'playing', null, { timeout: 8000 });
  await p2.waitForFunction(() => __HAKIMI__.getState().phase === 'playing', null, { timeout: 8000 });
  await p1.waitForTimeout(800);
  await shot(p1, 'e2e-08-battle');
  await p2.bringToFront();
  await shot(p2, 'e2e-09-battle-enemy-view');
  console.log(
    'battle state:',
    await p1.evaluate(() => {
      const s = __HAKIMI__.getState();
      return s.players.map((p) => ({ slot: p.slot, cat: p.cat, x: p.x, z: p.z, hp: p.hp, qi: p.qi, state: p.state }));
    }),
  );

  // 真实键盘输入：P1 向前走
  await p1.bringToFront();
  const before = await p1.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you);
  });
  await p1.keyboard.down('w');
  await p1.waitForTimeout(700);
  await p1.keyboard.up('w');
  const after = await p1.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you);
  });
  console.log('walk test:', { before: [before.x, before.z], after: [after.x, after.z] });
  await shot(p1, 'e2e-10-battle-after-walk');
  console.log('camera lock:', await p1.evaluate(() => ({
    pointerLock: document.pointerLockElement?.id || null,
    aimYaw: __HAKIMI__.scenes.battleScene.getAimYaw(),
  })));
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  if (errors.length) console.log('ERRORS:\n' + errors.join('\n'));
  if (browser) {
    try {
      await browser.close();
    } catch {}
  }
  try {
    edge.kill();
  } catch {}
}
