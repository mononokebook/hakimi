/**
 * 手机触屏界面流程：竖屏/横屏下的选猫、训练对战、摇杆移动、触屏技能、视角拖动。
 * 用法：node scripts/e2e-mobile.mjs portrait|landscape
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const orientation = process.argv[2] === 'landscape' ? 'landscape' : 'portrait';
const viewport = orientation === 'landscape' ? { width: 844, height: 390 } : { width: 390, height: 844 };
const port = 9300 + Math.floor(Math.random() * 600);
const profileDir = path.resolve('test-artifacts', `edge-mobile-${orientation}-${process.pid}`);
fs.mkdirSync(profileDir, { recursive: true });
fs.mkdirSync('test-artifacts', { recursive: true });
const errors = [];
const issues = [];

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

async function shot(page, name) {
  await page.screenshot({ path: `test-artifacts/mobile-${orientation}-${name}.png` });
  console.log('shot', `mobile-${orientation}-${name}`);
}

let browser;
try {
  await waitForPort();
  browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`);
  const ctx = browser.contexts()[0] || (await browser.newContext());
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`[console.error] ${m.text()}`);
  });
  await page.setViewportSize(viewport);
  await page.goto('http://127.0.0.1:3000/?touch=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__HAKIMI__?.net?.ready === true);
  console.log('isTouch:', await page.evaluate(() => ({ touch: __HAKIMI__.isTouch, cls: document.body.className, size: [innerWidth, innerHeight] })));

  await page.evaluate(() => document.querySelector('#btn-training').click());
  await page.waitForFunction(() => __HAKIMI__.getScreen() === 'select' && __HAKIMI__.getState()?.mode === 'training');
  await page.waitForTimeout(700);
  await shot(page, '01-select');
  const selOverflow = await page.evaluate(() => {
    const el = document.querySelector('.select-layout');
    const screen = document.querySelector('#screen-select');
    return { scrollH: screen.scrollHeight, innerH: innerHeight, overflowY: getComputedStyle(screen).overflowY };
  });
  console.log('select layout:', selOverflow);
  await page.locator('.cat-tab[data-cat="ragdoll"]').click();
  await page.locator('.skin-btn[data-skin="clown"]').click();
  await page.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    const me = s.players.find((p) => p.slot === s.you);
    return me?.cat === 'ragdoll' && me?.skin === 'clown';
  });
  await page.waitForTimeout(300);
  await shot(page, '02-select-clown');
  await page.locator('#btn-select-lock').click();
  await page.waitForFunction(() => __HAKIMI__.getState().phase === 'prep');
  await page.waitForTimeout(250);
  await shot(page, '03-prep');
  await page.locator('#btn-enter-battle').click();
  await page.waitForFunction(() => __HAKIMI__.getState().phase === 'playing', null, { timeout: 12000 });
  await page.waitForTimeout(500);
  await shot(page, '04-battle-start');
  console.log(
    'battle layout:',
    await page.evaluate(() => {
      const j = document.getElementById('joystick-zone').getBoundingClientRect();
      const a = document.querySelector('.touch-actions').getBoundingClientRect();
      const h = document.querySelector('.hud-top').getBoundingClientRect();
      return { joy: j.toJSON(), actions: a.toJSON(), hud: h.toJSON(), hover: matchMedia('(hover: none)').matches };
    }),
  );

  // 摇杆向前（屏幕上方）推
  const joyBox = await page.locator('#joystick-zone').boundingBox();
  if (!joyBox) throw new Error('joystick not visible');
  const jcx = joyBox.x + joyBox.width / 2;
  const jcy = joyBox.y + joyBox.height / 2;
  const before = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    const me = s.players.find((p) => p.slot === s.you);
    return { x: me.x, z: me.z, yaw: __HAKIMI__.scenes.battleScene.getAimYaw() };
  });
  await page.mouse.move(jcx, jcy);
  await page.mouse.down();
  await page.mouse.move(jcx, jcy - 45, { steps: 4 });
  await page.waitForTimeout(800);
  await page.mouse.up();
  await page.waitForTimeout(250);
  const moved = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    const me = s.players.find((p) => p.slot === s.you);
    return { x: me.x, z: me.z, qi: me.qi };
  });
  console.log('joystick move:', before, '->', moved);
  if (Math.abs(moved.z - before.z) < 0.8) issues.push(`Joystick did not move enough: ${before.z} -> ${moved.z}`);
  await shot(page, '05-after-joystick');

  // 拖动视角（触屏 look）
  const lookX = viewport.width * 0.5;
  const lookY = viewport.height * 0.38;
  await page.mouse.move(lookX, lookY);
  await page.mouse.down();
  await page.mouse.move(lookX + 45, lookY + 5, { steps: 4 });
  await page.mouse.up();
  const yawAfter = await page.evaluate(() => __HAKIMI__.scenes.battleScene.getAimYaw());
  console.log('look yaw:', before.yaw, '->', yawAfter);
  if (Math.abs(yawAfter - before.yaw) < 0.02) issues.push('Touch camera drag did not change yaw');

  // 触屏攻击
  const dummyBefore = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot !== s.you).hp;
  });
  await page.locator('#touch-attack').click();
  await page.waitForFunction(
    (hp) => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp < hp,
    dummyBefore,
    { timeout: 2500 },
  );
  await page.waitForTimeout(150);
  await shot(page, '06-after-attack');
  const dummyAfter = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot !== s.you).hp;
  });
  console.log('touch attack damage:', dummyBefore - dummyAfter);

  // 触屏蓄力，再点“释放”（攻击键）
  await page.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).state === 'idle';
  }, null, { timeout: 2500 });
  const hpBeforeCharge = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot !== s.you).hp;
  });
  await page.locator('#touch-charge').click();
  await page.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).state === 'fcharge';
  }, null, { timeout: 1500 });
  await page.waitForTimeout(550);
  await shot(page, '07-charge');
  console.log('attack label while charging:', await page.locator('#touch-attack span').textContent());
  await page.locator('#touch-attack').click();
  await page.waitForFunction(
    (hp) => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp < hp,
    hpBeforeCharge,
    { timeout: 2500 },
  );
  await page.waitForTimeout(250);
  await shot(page, '08-charge-hit');
  console.log('charge damage:', hpBeforeCharge, '->', await page.evaluate(() => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp));

  // 重置木偶
  await page.locator('#touch-reset').click();
  await page.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).x === 0 && s.players.find((p) => p.slot === s.you).z === -2.6;
  }, null, { timeout: 2500 });
  console.log('reset ok');
  await page.waitForTimeout(350);
  await shot(page, '09-reset');
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  if (errors.length) console.log('ERRORS:\n' + errors.join('\n'));
  if (issues.length) console.log('ISSUES:\n' + issues.join('\n'));
  if (browser) {
    try {
      await browser.close();
    } catch {}
  }
  try {
    edge.kill();
  } catch {}
}
