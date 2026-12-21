/**
 * 手机版触屏界面流程：横屏外壳、强制横屏（竖持整体旋转）、选猫、训练对战、摇杆移动、
 * 触屏技能、自动锁定视角与设置面板。
 * 用法：node scripts/e2e-mobile.mjs landscape
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const orientation = 'landscape';
const viewport = { width: 844, height: 390 };
const portraitViewport = { width: 390, height: 844 };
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

/** 触屏版游戏运行在横屏外壳 iframe 中，等它连上服务器后返回 frame。 */
async function waitGameFrame(page) {
  for (let i = 0; i < 200; i++) {
    const frame = page.frames().find((f) => f !== page.mainFrame() && /[?&]frame=1(&|$)/.test(f.url())) || null;
    if (frame) {
      const ready = await frame.evaluate(() => Boolean(window.__HAKIMI__?.net?.ready)).catch(() => false);
      if (ready) return frame;
    }
    await page.waitForTimeout(100);
  }
  throw new Error('game did not become ready in landscape shell iframe');
}

async function shellState(page) {
  return page.evaluate(() => {
    const frame = document.getElementById('landscape-frame');
    const rect = frame?.getBoundingClientRect();
    return {
      inner: [innerWidth, innerHeight],
      shellClass: document.documentElement.classList.contains('landscape-shell'),
      shellOrientation: document.documentElement.dataset.shellOrientation || null,
      hasRotateGate: Boolean(document.getElementById('rotate-device')),
      frame: frame
        ? {
            layoutWidth: frame.offsetWidth,
            layoutHeight: frame.offsetHeight,
            transform: getComputedStyle(frame).transform,
            rect: rect ? { x: rect.x, y: rect.y, width: rect.width, height: rect.height } : null,
          }
        : null,
    };
  });
}

/**
 * 竖持（外壳旋转 90°）时，iframe 内舞台坐标 (sx, sy) 映射到物理屏幕 (innerWidth - sy, sx)。
 * 这里把舞台元素中心换算成物理坐标后点击，验证旋转状态的触控命中。
 */
async function clickStagePoint(page, frame, selector) {
  const point = await frame.locator(selector).evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  });
  const size = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, rotated: innerHeight > innerWidth }));
  if (size.rotated) await page.mouse.click(size.w - point.y, point.x);
  else await page.mouse.click(point.x, point.y);
}

function checkForcedLandscape(shell, child, label) {
  const fail = (msg) => issues.push(`${label}: ${msg}`);
  if (shell.hasRotateGate) fail('rotate-device prompt element should be removed');
  if (!shell.shellClass) fail('landscape shell class missing');
  if (!shell.frame) {
    fail('landscape iframe missing');
    return;
  }
  if (shell.frame.layoutWidth !== 844 || shell.frame.layoutHeight !== 390) {
    fail(`iframe should always be laid out as 844x390, got ${shell.frame.layoutWidth}x${shell.frame.layoutHeight}`);
  }
  if (child.inner[0] !== 844 || child.inner[1] !== 390) {
    fail(`game viewport should stay 844x390, got ${child.inner.join('x')}`);
  }
  if (!child.landscape) fail('game viewport media query is not landscape');
  if (shell.inner[1] > shell.inner[0]) {
    const rotated = /matrix\(0,\s*1,\s*-1,\s*0/.test(shell.frame.transform);
    if (!rotated) fail(`portrait shell should rotate the iframe 90deg, transform=${shell.frame.transform}`);
    const r = shell.frame.rect;
    if (!r || Math.abs(r.x) > 1 || Math.abs(r.y) > 1 || Math.abs(r.width - shell.inner[0]) > 1 || Math.abs(r.height - shell.inner[1]) > 1) {
      fail(`rotated iframe should cover physical viewport, got ${JSON.stringify(r)}`);
    }
  } else if (!/matrix\(1,\s*0,\s*0,\s*1/.test(shell.frame.transform)) {
    fail(`landscape shell should not rotate, transform=${shell.frame.transform}`);
  }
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

  /* ---------- 1. 竖持手机直接打开：一打开就保持横屏（旋转铺满，不再显示提示） ---------- */
  await page.setViewportSize(portraitViewport);
  await page.goto('http://127.0.0.1:3000/?touch=1', { waitUntil: 'networkidle' });
  let frame = await waitGameFrame(page);
  const openShell = await shellState(page);
  const openChild = await frame.evaluate(() => ({
    inner: [innerWidth, innerHeight],
    landscape: matchMedia('(orientation: landscape)').matches,
    touch: __HAKIMI__.isTouch,
    screen: __HAKIMI__.getScreen(),
  }));
  console.log('portrait open shell:', openShell);
  console.log('portrait open game:', openChild);
  checkForcedLandscape(openShell, openChild, 'portrait open');
  if (!openChild.touch) issues.push('Touch mode should be active in shell iframe');
  await shot(page, '00-portrait-open');

  // 旋转状态下点击“设置”，再点“完成”：确认旋转后的触控坐标正确、没有“请横屏”提示。
  await clickStagePoint(page, frame, '#btn-settings');
  await frame.waitForSelector('#settings-modal:not([hidden])');
  await page.waitForTimeout(200);
  await shot(page, '00b-portrait-settings');
  await clickStagePoint(page, frame, '#settings-done');
  await frame.waitForFunction(() => document.getElementById('settings-modal').hidden);
  console.log('rotated tap on settings: ok');

  // 手机转成横屏：外壳自动取消旋转，同一个游戏会话继续（不刷新 iframe）。
  await frame.evaluate(() => { window.__shellSessionProbe = 4242; });
  await page.setViewportSize(viewport);
  await page.waitForTimeout(350);
  const rotatedShell = await shellState(page);
  const rotatedChild = await frame.evaluate(() => ({
    inner: [innerWidth, innerHeight],
    landscape: matchMedia('(orientation: landscape)').matches,
    session: window.__shellSessionProbe,
  }));
  console.log('after physical rotation:', rotatedShell, rotatedChild);
  checkForcedLandscape(rotatedShell, rotatedChild, 'landscape after rotation');
  if (rotatedShell.shellOrientation !== 'landscape') issues.push('Shell should mark landscape orientation after rotating');
  if (rotatedChild.session !== 4242) issues.push('Rotating the phone reloaded the game iframe');

  /* ---------- 2. 横屏触屏流程（iframe 内） ---------- */
  console.log('isTouch:', await frame.evaluate(() => ({ touch: __HAKIMI__.isTouch, cls: document.body.className, size: [innerWidth, innerHeight] })));
  const triggerDisplay = await frame.evaluate(() => getComputedStyle(document.getElementById('btn-settings')).display);
  if (triggerDisplay === 'none') issues.push('Settings button is hidden in touch mode');

  // 设置面板：系统音量、打击音效音量、鼠标灵敏度三个滑杆都可用并持久化。
  await frame.locator('#btn-settings').click();
  await frame.waitForSelector('#settings-modal:not([hidden])');
  await page.waitForTimeout(250);
  await shot(page, '01-settings');
  const settingLabels = await frame.evaluate(() =>
    [...document.querySelectorAll('.setting-head label')].map((node) => node.textContent),
  );
  console.log('setting labels:', settingLabels);
  for (const label of ['系统音量', '打击音效音量', '鼠标灵敏度']) {
    if (!settingLabels.includes(label)) issues.push(`Missing settings row: ${label}`);
  }
  await frame.evaluate(() => {
    for (const [id, value] of [['volume-slider', 60], ['hit-volume-slider', 40], ['mouse-sensitivity', 150]]) {
      const el = document.getElementById(id);
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  const adjusted = await frame.evaluate(() => ({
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
  await frame.locator('#settings-done').click();
  await frame.waitForFunction(() => document.getElementById('settings-modal').hidden);
  // 刷新页面后设置应从 localStorage 恢复。
  await page.reload({ waitUntil: 'domcontentloaded' });
  frame = await waitGameFrame(page);
  const persisted = await frame.evaluate(() => ({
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
  await frame.locator('#btn-settings').click();
  await frame.waitForSelector('#settings-modal:not([hidden])');
  await frame.evaluate(() => {
    for (const [id, value] of [['volume-slider', 70], ['hit-volume-slider', 100], ['mouse-sensitivity', 100]]) {
      const el = document.getElementById(id);
      el.value = String(value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  });
  await frame.locator('#settings-done').click();
  await frame.waitForFunction(() => document.getElementById('settings-modal').hidden);
  await page.waitForTimeout(180);

  await frame.evaluate(() => document.querySelector('#btn-training').click());
  await frame.waitForFunction(() => __HAKIMI__.getScreen() === 'select' && __HAKIMI__.getState()?.mode === 'training');
  await page.waitForTimeout(700);
  await shot(page, '02-select');
  const selOverflow = await frame.evaluate(() => {
    const el = document.querySelector('.select-layout');
    const screen = document.querySelector('#screen-select');
    return { scrollH: screen.scrollHeight, innerH: innerHeight, overflowY: getComputedStyle(screen).overflowY };
  });
  console.log('select layout:', selOverflow);
  await frame.locator('.cat-tab[data-cat="ragdoll"]').click();
  await frame.locator('.skin-btn[data-skin="clown"]').click();
  await frame.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    const me = s.players.find((p) => p.slot === s.you);
    return me?.cat === 'ragdoll' && me?.skin === 'clown';
  });
  await page.waitForTimeout(300);
  await shot(page, '03-select-clown');
  await frame.locator('#btn-select-lock').click();
  await frame.waitForFunction(() => __HAKIMI__.getState().phase === 'prep');
  await page.waitForTimeout(250);
  await shot(page, '04-prep');
  await frame.locator('#btn-enter-battle').click();
  await frame.waitForFunction(() => __HAKIMI__.getState().phase === 'playing', null, { timeout: 12000 });
  await page.waitForTimeout(500);
  await shot(page, '05-battle-start');
  const battleLayout = await frame.evaluate(() => {
    const j = document.getElementById('joystick-zone').getBoundingClientRect();
    const a = document.querySelector('.touch-actions').getBoundingClientRect();
    const h = document.querySelector('.hud-top').getBoundingClientRect();
    return { joy: j.toJSON(), actions: a.toJSON(), hud: h.toJSON(), half: innerWidth / 2, hover: matchMedia('(hover: none)').matches };
  });
  console.log('battle layout:', battleLayout);
  if (!(battleLayout.joy.right < battleLayout.half)) issues.push('Joystick is not on the left side');
  if (!(battleLayout.actions.left > battleLayout.half)) issues.push('Attack/guard/skill buttons are not on the right side');
  const lockAtStart = await frame.evaluate(() => {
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
  const joyBox = await frame.locator('#joystick-zone').boundingBox();
  if (!joyBox) throw new Error('joystick not visible');
  const jcx = joyBox.x + joyBox.width / 2;
  const jcy = joyBox.y + joyBox.height / 2;
  const before = await frame.evaluate(() => {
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
  const moved = await frame.evaluate(() => {
    const s = __HAKIMI__.getState();
    const me = s.players.find((p) => p.slot === s.you);
    return { x: me.x, z: me.z, qi: me.qi };
  });
  console.log('joystick move:', before, '->', moved);
  if (Math.abs(moved.z - before.z) < 0.8) issues.push(`Joystick did not move enough: ${before.z} -> ${moved.z}`);
  await shot(page, '06-after-joystick');

  // 触屏拖动不再转动视角；自动锁定仍把木偶放在屏幕中心。
  await page.waitForTimeout(500);
  const lockBeforeDrag = await frame.evaluate(() => {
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
  const lockAfterDrag = await frame.evaluate((point) => {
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
  const dummyBefore = await frame.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot !== s.you).hp;
  });
  await frame.locator('#touch-attack').click();
  await frame.waitForFunction(
    (hp) => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp < hp,
    dummyBefore,
    { timeout: 2500 },
  );
  await page.waitForTimeout(150);
  await shot(page, '07-after-attack');
  const dummyAfter = await frame.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot !== s.you).hp;
  });
  console.log('touch attack damage:', dummyBefore - dummyAfter);

  // 触屏蓄力，再点“释放”（攻击键）
  await frame.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).state === 'idle';
  }, null, { timeout: 2500 });
  const hpBeforeCharge = await frame.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot !== s.you).hp;
  });
  await frame.locator('#touch-charge').click();
  await frame.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).state === 'fcharge';
  }, null, { timeout: 1500 });
  await page.waitForTimeout(550);
  await shot(page, '08-charge');
  console.log('attack label while charging:', await frame.locator('#touch-attack span').textContent());
  await frame.locator('#touch-attack').click();
  await frame.waitForFunction(
    (hp) => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp < hp,
    hpBeforeCharge,
    { timeout: 2500 },
  );
  await page.waitForTimeout(250);
  await shot(page, '09-charge-hit');
  console.log('charge damage:', hpBeforeCharge, '->', await frame.evaluate(() => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp));

  // 重置木偶
  await frame.locator('#touch-reset').click();
  await frame.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).x === 0 && s.players.find((p) => p.slot === s.you).z === -2.6;
  }, null, { timeout: 2500 });
  console.log('reset ok');
  await page.waitForTimeout(350);
  await shot(page, '10-reset');

  /* ---------- 3. 对局中把手机竖过来：不再弹出“请横屏”提示，画面保持横屏（整体旋转），对局不中断 ---------- */
  await page.setViewportSize(portraitViewport);
  await page.waitForTimeout(450);
  const portraitShell = await shellState(page);
  const portraitChild = await frame.evaluate(() => ({
    inner: [innerWidth, innerHeight],
    landscape: matchMedia('(orientation: landscape)').matches,
    screen: __HAKIMI__.getScreen(),
    phase: __HAKIMI__.getState()?.phase,
  }));
  console.log('battle in portrait shell:', portraitShell, portraitChild);
  checkForcedLandscape(portraitShell, portraitChild, 'portrait during battle');
  if (portraitChild.screen !== 'battle' || portraitChild.phase !== 'playing') {
    issues.push(`Battle should continue after rotating to portrait: ${JSON.stringify(portraitChild)}`);
  }
  await page.screenshot({ path: 'test-artifacts/mobile-portrait-forced-landscape.png' });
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