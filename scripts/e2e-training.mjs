/**
 * 人机训练流程冒烟测试 + 倒计时横幅状态检查。
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const port = 9300 + Math.floor(Math.random() * 600);
const profileDir = path.resolve('test-artifacts', `edge-training-profile-${process.pid}`);
fs.mkdirSync(profileDir, { recursive: true });
fs.mkdirSync('test-artifacts', { recursive: true });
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
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://127.0.0.1:3000/?desktop=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__HAKIMI__?.net?.ready === true);
  await page.evaluate(() => document.querySelector('#btn-training').click());
  await page.waitForFunction(() => window.__HAKIMI__?.getScreen() === 'select' && __HAKIMI__.getState()?.mode === 'training');
  console.log('training select:', await page.evaluate(() => ({ phase: __HAKIMI__.getState().phase, mode: __HAKIMI__.getState().mode })));
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-artifacts/training-01-select.png' });
  await page.evaluate(() => document.querySelector('.cat-tab[data-cat="tabby"]').click());
  await page.evaluate(() => document.querySelector('.skin-btn[data-skin="dino"]').click());
  await page.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    const me = s.players.find((p) => p.slot === s.you);
    return me?.cat === 'tabby' && me?.skin === 'dino';
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: 'test-artifacts/training-02-select-dino.png' });
  await page.evaluate(() => document.querySelector('#btn-select-lock').click());
  await page.waitForFunction(() => __HAKIMI__.getState().phase === 'prep');
  await page.waitForTimeout(250);
  await page.evaluate(() => document.querySelector('#btn-enter-battle').click());
  await page.waitForFunction(() => __HAKIMI__.getState().phase === 'countdown');
  for (let i = 0; i < 24; i++) {
    const info = await page.evaluate(() => {
      const b = document.getElementById('battle-banner');
      return {
        phase: __HAKIMI__.getState().phase,
        text: b.textContent,
        cls: b.className,
        opacity: getComputedStyle(b).opacity,
        display: getComputedStyle(b).display,
        bannerRect: b.getBoundingClientRect().toJSON(),
        hidden: document.getElementById('battle-wait-overlay').hidden,
      };
    });
    console.log('tick', i, JSON.stringify({ phase: info.phase, text: info.text, opacity: info.opacity, hidden: info.hidden, cls: info.cls }));
    if (info.text && info.opacity !== '0' && i === 3) {
      await page.screenshot({ path: 'test-artifacts/training-03-countdown.png' });
    }
    if (info.phase === 'playing') break;
    await page.waitForTimeout(140);
  }
  await page.waitForFunction(() => __HAKIMI__.getState().phase === 'playing');
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'test-artifacts/training-04-battle.png' });
  console.log('playing state:', await page.evaluate(() => __HAKIMI__.getState().players.map((p) => ({ slot: p.slot, cat: p.cat, hp: p.hp, x: p.x, z: p.z, state: p.state }))));
  console.log('tip:', await page.evaluate(() => ({ text: document.getElementById('battle-tip').textContent, cls: document.getElementById('battle-tip').className })));
  // 记录音效触发，确认真实猫叫音效确实由战斗事件播放
  await page.evaluate(() => {
    window.__sfxLog = [];
    const a = __HAKIMI__.audio;
    if (!a.__origPlaySfx) {
      a.__origPlaySfx = a.playSfx.bind(a);
      a.playSfx = (name, gain) => {
        window.__sfxLog.push(name);
        return a.__origPlaySfx(name, gain);
      };
    }
  });
  // Q 回血：炸毛形态、期间不能移动、3 秒后结束
  await page.keyboard.press('q');
  await page.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).state === 'heal';
  }, null, { timeout: 2000 });
  const zBeforeHeal = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).z;
  });
  await page.keyboard.down('w');
  await page.waitForTimeout(380);
  const zDuringHeal = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).z;
  });
  await page.screenshot({ path: 'test-artifacts/training-05-heal-puff.png' });
  await page.keyboard.up('w');
  console.log('heal movement lock:', { zBeforeHeal, zDuringHeal });
  if (Math.abs(zDuringHeal - zBeforeHeal) > 0.05) errors.push(`Heal state allowed movement: ${zBeforeHeal} -> ${zDuringHeal}`);
  await page.waitForTimeout(250);
  const healSfx = await page.evaluate(() => window.__sfxLog.slice());
  console.log('heal sfx:', healSfx);
  if (!healSfx.includes('laowu')) errors.push('Q did not trigger the real-cat laowu sound');
  if (healSfx.includes('healStart')) errors.push('Q still plays the old generic healStart chime');
  await page.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).state === 'idle';
  }, null, { timeout: 7000 });
  // 方向验证：面向 +Z 时，屏幕右是 -X，按 D 应向 -X 移动。
  // 视角自动锁定木偶，鼠标移动不再改变镜头。
  await page.keyboard.down('d');
  await page.waitForTimeout(420);
  await page.keyboard.up('d');
  await page.waitForTimeout(160);
  const strafeX = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).x;
  });
  console.log('strafe right (D) x:', strafeX);
  await page.waitForFunction(() => {
    const scene = __HAKIMI__.scenes.battleScene;
    return Math.abs(scene.cameraYaw - scene.getAimYaw()) < 0.002;
  }, null, { timeout: 5000 });
  const lockBefore = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    const enemy = s.players.find((p) => p.slot !== s.you);
    const scene = __HAKIMI__.scenes.battleScene;
    const target = scene.projectPoint(enemy.x, enemy.isDummy ? 1.16 : 0.58, enemy.z);
    return {
      aim: scene.getAimYaw(),
      cameraYaw: scene.cameraYaw,
      target,
      center: { x: innerWidth / 2, y: innerHeight / 2 },
    };
  });
  await page.mouse.move(520, 300);
  await page.mouse.move(1080, 610, { steps: 8 });
  await page.waitForTimeout(350);
  const lockAfter = await page.evaluate(() => {
    const s = __HAKIMI__.getState();
    const enemy = s.players.find((p) => p.slot !== s.you);
    const scene = __HAKIMI__.scenes.battleScene;
    const target = scene.projectPoint(enemy.x, enemy.isDummy ? 1.16 : 0.58, enemy.z);
    const centerLock = Math.abs(target.x - innerWidth / 2) < 1.5 && Math.abs(target.y - innerHeight / 2) < 1.5;
    return {
      aim: scene.getAimYaw(),
      cameraYaw: scene.cameraYaw,
      target,
      centerLock,
      pointerLock: document.pointerLockElement?.id || null,
    };
  });
  console.log('lock-on:', { before: lockBefore, after: lockAfter });
  if (!(strafeX < -0.4)) errors.push(`Strafe D moved to wrong direction: x=${strafeX}`);
  if (!lockAfter.centerLock) errors.push(`Enemy is not centered by the lock-on camera: ${JSON.stringify(lockAfter.target)}`);
  if (Math.abs(lockAfter.aim - lockBefore.aim) > 0.01 || Math.abs(lockAfter.cameraYaw - lockBefore.cameraYaw) > 0.01) {
    errors.push(`Mouse movement changed the locked camera: ${JSON.stringify({ before: lockBefore, after: lockAfter })}`);
  }
  if (lockAfter.pointerLock) errors.push(`Pointer lock should be disabled: ${lockAfter.pointerLock}`);
  // E 哈气应触发真实哈气录音；普通攻击起手应触发猫叫
  await page.keyboard.press('e');
  await page.waitForTimeout(350);
  const hissSfx = await page.evaluate(() => window.__sfxLog.slice());
  console.log('after E sfx:', hissSfx);
  if (!hissSfx.includes('hiss')) errors.push('E did not trigger the real cat hiss sound');
  await page.mouse.click(720, 450);
  await page.waitForTimeout(450);
  const attackSfx = await page.evaluate(() => window.__sfxLog.slice());
  console.log('after mouse attack sfx:', attackSfx);
  if (!attackSfx.includes('slash')) errors.push('Normal attack did not trigger the cat meow attack sound');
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
