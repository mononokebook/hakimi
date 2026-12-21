/**
 * 手机横屏触屏界面流程：选猫、训练对战、摇杆移动、触屏技能、自动锁定视角与设置面板。
 * 最后会把视口切到竖屏，验证“请横屏”遮罩。
 * 用法：node scripts/e2e-mobile.mjs landscape
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const orientation = 'landscape';
const viewport = { width: 844, height: 390 };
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

  const landscapeGate = await page.evaluate(() => ({
    rotateDisplay: getComputedStyle(document.getElementById('rotate-device')).display,
    triggerDisplay: getComputedStyle(document.getElementById('btn-settings')).display,
  }));
  console.log('landscape orientation gate:', landscapeGate);
  if (landscapeGate.rotateDisplay !== 'none') issues.push('Landscape play should not show the rotate-device gate');
  if (landscapeGate.triggerDisplay === 'none') issues.push('Settings button is hidden in touch mode');

  // 设置面板：系统音量、打击音效音量、鼠标灵敏度三个滑杆都可用并持久化。
  await page.locator('#btn-settings').click();
  await page.waitForSelector('#settings-modal:not([hidden])');
  await page.waitForTimeout(250);
  await shot(page, '00-settings');
  const settingLabels = await page.evaluate(() =>
    [...document.querySelectorAll('.setting-head label')].map((node) => node.textContent),
  );
  console.log('setting labels:', settingLabels);
  for (const label of ['系统音量', '打击音效音量', '鼠标灵敏度']) {
    if (!settingLabels.includes(label)) issues.push(`Missing settings row: ${label}`);
  }
  await page.evaluate(() => {
    for (const [id, value] of [['volume-slider', 60], ['hit-volume-slider', 40], ['mouse-sensitivity', 150]]) {
      const el = document.getElementById(id);
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  const adjusted = await page.evaluate(() => ({
    volume: __HAKIMI__.audio.volume,
    hitVolume: __HAKIMI__.audio.hitVolume,
    storedHitVolume: localStorage.getItem('hakimi.hitVolume'),
    storedSensitivity: localStorage.getItem('hakimi.mouseSensitivity'),
    outputs: [...document.querySelectorAll('.setting-value output')].map((node) => node.textContent),
  }));
  console.log('settings adjusted:', adjusted);
  if (Math.abs(adjusted.volume - 0.6) > 0.01 || Math.abs(adjusted.hitVolume - 0.4) > 0.01) {
    issues.push(`Settings sliders did not update audio volumes: ${JSON.stringify(adjusted)}`);
  }
  if (adjusted.storedSensitivity !== '150' || adjusted.storedHitVolume !== '0.4') {
    issues.push(`Settings were not persisted: ${JSON.stringify(adjusted)}`);
  }
  if (adjusted.outputs.join(',') !== '60,40,150') issues.push(`Settings outputs wrong: ${adjusted.outputs}`);
  await page.locator('#settings-done').click();
  await page.waitForFunction(() => document.getElementById('settings-modal').hidden);
  // 刷新页面后设置应从 localStorage 恢复。
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__HAKIMI__?.net?.ready === true);
  const persisted = await page.evaluate(() => ({
    settings: __HAKIMI__.getSettings(),
    sliders: ['volume-slider', 'hit-volume-slider', 'mouse-sensitivity'].map((id) => document.getElementById(id).value),
  }));
  console.log('settings persisted after reload:', persisted);
  if (
    Math.abs(persisted.settings.volume - 0.6) > 0.01 ||
    Math.abs(persisted.settings.hitVolume - 0.4) > 0.01 ||
    Math.abs(persisted.settings.mouseSensitivity - 150) > 0.01 ||
    persisted.sliders.join(',') !== '60,40,150'
  ) {
    issues.push(`Settings did not survive reload: ${JSON.stringify(persisted)}`);
  }
  // 还原默认值后继续触屏流程。
  await page.locator('#btn-settings').click();
  await page.waitForSelector('#settings-modal:not([hidden])');
  await page.evaluate(() => {
    for (const [id, value] of [['volume-slider', 70], ['hit-volume-slider', 100], ['mouse-sensitivity', 100]]) {
      const el = document.getElementById(id);
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await page.locator('#settings-done').click();
  await page.waitForFunction(() => document.getElementById('settings-modal').hidden);
  await page.waitForTimeout(180);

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
  const battleLayout = await page.evaluate(() => {
    const j = document.getElementById('joystick-zone').getBoundingClientRect();
    const a = document.querySelector('.touch-actions').getBoundingClientRect();
    const h = document.querySelector('.hud-top').getBoundingClientRect();
    return { joy: j.toJSON(), actions: a.toJSON(), hud: h.toJSON(), half: innerWidth / 2, hover: matchMedia('(hover: none)').matches };
  });
  console.log('battle layout:', battleLayout);
  if (!(battleLayout.joy.right < battleLayout.half)) issues.push('Joystick is not on the left side');
  if (!(battleLayout.actions.left > battleLayout.half)) issues.push('Attack/guard/skill buttons are not on the right side');
  const lockAtStart = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    const enemy = s.players.find((p) => p.slot !== s.you);
    const scene = __HAKIMI__.scenes.battleScene;
    const target = scene.projectPoint(enemy.x, enemy.isDummy ? 1.16 : 0.58, enemy.z);
    const center = { x: innerWidth / 2, y: innerHeight / 2 };
    return {
      target,
      center,
      centerLock: Math.abs(target.x - center.x) < 1.5 && Math.abs(target.y - center.y) < 1.5,
      pointerLock: document.pointerLockElement?.id || null,
    };
  });
  console.log('enemy center lock:', lockAtStart);
  if (!lockAtStart.centerLock) issues.push(`Enemy is not at screen center on mobile: ${JSON.stringify(lockAtStart)}`);
  if (lockAtStart.pointerLock) issues.push('Mobile should not use pointer lock');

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

  // 触屏拖动不再转动视角；自动锁定仍把木偶放在屏幕中心。
  await page.waitForTimeout(500);
  const lockBeforeDrag = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    const enemy = s.players.find((p) => p.slot !== s.you);
    const scene = __HAKIMI__.scenes.battleScene;
    return { aim: scene.getAimYaw(), cameraYaw: scene.cameraYaw, enemyY: enemy.isDummy ? 1.16 : 0.58, enemyX: enemy.x, enemyZ: enemy.z };
  });
  const lookX = viewport.width * 0.5;
  const lookY = viewport.height * 0.38;
  await page.mouse.move(lookX, lookY);
  await page.mouse.down();
  await page.mouse.move(lookX + 45, lookY + 5, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(250);
  const lockAfterDrag = await page.evaluate((point) => {
    const scene = __HAKIMI__.scenes.battleScene;
    const target = scene.projectPoint(point.enemyX, point.enemyY, point.enemyZ);
    return {
      aim: scene.getAimYaw(),
      cameraYaw: scene.cameraYaw,
      centerLock: Math.abs(target.x - innerWidth / 2) < 1.5 && Math.abs(target.y - innerHeight / 2) < 1.5,
      target,
    };
  }, lockBeforeDrag);
  console.log('touch drag lock check:', { before: lockBeforeDrag, after: lockAfterDrag });
  if (!lockAfterDrag.centerLock) issues.push(`Enemy is not centered after touch drag: ${JSON.stringify(lockAfterDrag)}`);
  if (Math.abs(lockAfterDrag.aim - lockBeforeDrag.aim) > 0.01 || Math.abs(lockAfterDrag.cameraYaw - lockBeforeDrag.cameraYaw) > 0.01) {
    issues.push('Touch drag changed the locked camera');
  }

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

  // 竖屏时显示“请把手机横过来”，遮罩压在整个游戏界面之上。
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(350);
  const portraitGate = await page.evaluate(() => {
    const gate = document.getElementById('rotate-device');
    const top = document.elementFromPoint(innerWidth / 2, innerHeight / 2);
    return {
      display: getComputedStyle(gate).display,
      topInGate: Boolean(top?.closest('#rotate-device')),
      title: gate.querySelector('h2')?.textContent,
    };
  });
  console.log('portrait gate:', portraitGate);
  if (portraitGate.display === 'none' || !portraitGate.topInGate) issues.push('Portrait rotate-device gate is not covering the game');
  await page.screenshot({ path: 'test-artifacts/mobile-portrait-gate.png' });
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
