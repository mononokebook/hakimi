/**
 * 完整联机对战流程：真实键鼠攻击、E 破防、结算界面、再来一局。
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const port = 9300 + Math.floor(Math.random() * 600);
const profileDir = path.resolve('test-artifacts', `edge-gameplay-profile-${process.pid}`);
fs.mkdirSync(profileDir, { recursive: true });
fs.mkdirSync('test-artifacts', { recursive: true });
const roomCode = String(1000 + Math.floor(Math.random() * 9000));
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
    p.on('pageerror', (e) => errors.push(`[${name} pageerror] ${e.message}`));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(`[${name} console.error] ${m.text()}`);
    });
    await p.setViewportSize({ width: 1440, height: 900 });
    await p.goto('http://127.0.0.1:3000/?desktop=1', { waitUntil: 'networkidle' });
    await p.waitForFunction(() => window.__HAKIMI__?.net?.ready === true, null, { timeout: 15000 });
  }
  // 进入同一房间
  await p1.evaluate(() => document.querySelector('#btn-start').click());
  await p1.waitForSelector('#room-modal:not([hidden])');
  await p1.fill('#room-input', roomCode);
  await p1.click('#room-submit');
  await p1.waitForFunction(() => __HAKIMI__.getState()?.phase === 'waiting');
  await p2.evaluate(() => document.querySelector('#btn-start').click());
  await p2.waitForSelector('#room-modal:not([hidden])');
  await p2.fill('#room-input', roomCode);
  await p2.click('#room-submit');
  await p1.waitForFunction(() => __HAKIMI__.getState()?.phase === 'selecting');
  await p2.waitForFunction(() => __HAKIMI__.getState()?.phase === 'selecting');

  // 选猫：p1 用狸花猫（攻击 +18%），p2 用布偶猫（测试嘲讽被动）
  await p1.evaluate(() => document.querySelector('.cat-tab[data-cat="tabby"]').click());
  await p1.evaluate(() => document.querySelector('.skin-btn[data-skin="clown"]').click());
  await p2.evaluate(() => document.querySelector('.cat-tab[data-cat="ragdoll"]').click());
  await p1.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    const me = s.players.find((p) => p.slot === s.you);
    return me?.cat === 'tabby' && me?.skin === 'clown';
  });
  await p1.waitForTimeout(300);
  await shot(p1, 'gameplay-01-select-clown');
  await p1.evaluate(() => document.querySelector('#btn-select-lock').click());
  await p2.evaluate(() => document.querySelector('#btn-select-lock').click());
  await p1.waitForFunction(() => __HAKIMI__.getState().phase === 'prep');
  await p2.waitForFunction(() => __HAKIMI__.getState().phase === 'prep');
  await p1.evaluate(() => document.querySelector('#btn-enter-battle').click());
  await p2.evaluate(() => document.querySelector('#btn-enter-battle').click());
  await p1.waitForFunction(() => __HAKIMI__.getState().phase === 'playing', null, { timeout: 10000 });
  await p2.waitForFunction(() => __HAKIMI__.getState().phase === 'playing', null, { timeout: 10000 });
  await p1.waitForTimeout(600);
  await shot(p1, 'gameplay-02-battle-start');

  // 让 p1 走到 p2 身边
  await p1.bringToFront();
  await p1.keyboard.down('w');
  await p1.waitForTimeout(1050);
  await p1.keyboard.up('w');
  await p1.waitForTimeout(250);
  const dist = await p1.evaluate(() => {
    const s = __HAKIMI__.getState();
    const me = s.players.find((p) => p.slot === s.you);
    const enemy = s.players.find((p) => p.slot !== s.you);
    return { distance: Math.hypot(me.x - enemy.x, me.z - enemy.z), me: [me.x, me.z], enemy: [enemy.x, enemy.z], pointerLock: document.pointerLockElement?.id || null };
  });
  console.log('after walk:', JSON.stringify(dist));
  if (dist.distance > 2.55) issues.push(`Walk did not get in range (${dist.distance})`);
  if (dist.pointerLock) issues.push('Pointer lock should be disabled in lock-on mode');
  const lockOn = await p1.evaluate(() => {
    const s = __HAKIMI__.getState();
    const enemy = s.players.find((p) => p.slot !== s.you);
    const scene = __HAKIMI__.scenes.battleScene;
    const target = scene.projectPoint(enemy.x, enemy.isDummy ? 1.16 : 0.58, enemy.z);
    return {
      target,
      centerLock: Math.abs(target.x - innerWidth / 2) < 1.5 && Math.abs(target.y - innerHeight / 2) < 1.5,
    };
  });
  console.log('lock-on after walk:', lockOn);
  if (!lockOn.centerLock) issues.push(`Enemy is not centered after moving: ${JSON.stringify(lockOn)}`);

  const hpBeforeClick = await p1.evaluate(() => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp);
  await p1.mouse.click(720, 450);
  await p1.waitForFunction(
    (hp) => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp < hp,
    hpBeforeClick,
    { timeout: 4000 },
  );
  const hpAfterClick = await p1.evaluate(() => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp);
  console.log('mouse attack:', { hpBeforeClick, hpAfterClick });
  if (Math.abs(hpAfterClick - (hpBeforeClick - 12 * 1.18)) > 0.2) issues.push(`Mouse click did not produce expected damage: ${hpAfterClick}`);
  await shot(p1, 'gameplay-03-battle-close');

  // E 嘲讽：键盘事件
  await p1.waitForFunction(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot === s.you).state === 'idle';
  }, null, { timeout: 3000 });
  await p1.keyboard.press('e');
  await p1.waitForTimeout(150);
  const broken = await p1.evaluate(() => {
    const s = __HAKIMI__.getState();
    const enemy = s.players.find((p) => p.slot !== s.you);
    return { brokenRemainingMs: enemy.brokenRemainingMs, qi: s.players.find((p) => p.slot === s.you).qi };
  });
  console.log('hiss:', broken);
  if (!(broken.brokenRemainingMs > 0)) issues.push('Keyboard E did not break enemy');
  await shot(p1, 'gameplay-04-hiss-broken');

  // 无头软渲染下截图可能耗时数秒，破防窗口（3s）会过期；必要时等 E 冷却后再补一次。
  // 这次补招和随后的普攻之间不再插入截图，保证验证的是“破防后的下一击”。
  const brokenAfterShot = await p1.evaluate(() => {
    const s = __HAKIMI__.getState();
    return s.players.find((p) => p.slot !== s.you).brokenRemainingMs;
  });
  if (brokenAfterShot < 800) {
    await p1.waitForFunction(() => {
      const s = __HAKIMI__.getState();
      const me = s.players.find((p) => p.slot === s.you);
      return me.state === 'idle' && me.cooldowns.hiss <= 0 && me.qi >= 24;
    }, null, { timeout: 10000 });
    await p1.keyboard.press('e');
    await p1.waitForFunction(() => {
      const s = __HAKIMI__.getState();
      return s.players.find((p) => p.slot !== s.you).brokenRemainingMs > 0;
    }, null, { timeout: 3000 });
    console.log('re-hiss for boost, brokenRemainingMs:', await p1.evaluate(() => {
      const s = __HAKIMI__.getState();
      return s.players.find((p) => p.slot !== s.you).brokenRemainingMs;
    }));
  }

  // 破防后的下一次普攻增伤
  const hpBeforeBoost = await p1.evaluate(() => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp);
  await p1.mouse.click(720, 450);
  await p1.waitForFunction(
    (hp) => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp < hp,
    hpBeforeBoost,
    { timeout: 4000 },
  );
  const hpAfterBoost = await p1.evaluate(() => __HAKIMI__.getState().players.find((p) => p.slot !== __HAKIMI__.getState().you).hp);
  console.log('boosted attack:', { hpBeforeBoost, hpAfterBoost, dealt: hpBeforeBoost - hpAfterBoost });
  const expectedBoosted = 12 * 1.18 * 1.55;
  if (Math.abs((hpBeforeBoost - hpAfterBoost) - expectedBoosted) > 0.25) issues.push(`Break boost not as expected: ${hpBeforeBoost - hpAfterBoost} vs ${expectedBoosted}`);
  await shot(p1, 'gameplay-04b-boost-hit');

  // 用普通攻击打完剩下血量（这里为了快速推进，直接走网络动作）
  for (let i = 0; i < 20; i++) {
    const phase = await p1.evaluate(() => __HAKIMI__.getState().phase);
    if (phase === 'ended') break;
    await p1.waitForFunction(() => {
      const s = __HAKIMI__.getState();
      const me = s.players.find((p) => p.slot === s.you);
      return s.phase === 'ended' || me.state === 'idle';
    }, null, { timeout: 3000 }).catch(() => {});
    await p1.evaluate(() => __HAKIMI__.net.send({ type: 'action', action: 'attack' }));
    await p1.waitForTimeout(640);
  }
  await p1.waitForFunction(() => __HAKIMI__.getState().phase === 'ended', null, { timeout: 5000 });
  console.log('ended state:', await p1.evaluate(() => ({ phase: __HAKIMI__.getState().phase, winnerSlot: __HAKIMI__.getState().winnerSlot, you: __HAKIMI__.getState().you })));
  await p1.waitForTimeout(450);
  await shot(p1, 'gameplay-05-battle-end');
  await p1.waitForFunction(() => __HAKIMI__.getScreen() === 'result', null, { timeout: 5000 });
  await p2.waitForFunction(() => __HAKIMI__.getScreen() === 'result', null, { timeout: 5000 });
  await p1.waitForTimeout(500);
  await p1.bringToFront();
  await shot(p1, 'gameplay-06-result-win');
  console.log('result DOM p1:', await p1.evaluate(() => ({ title: document.getElementById('result-title').textContent, eyebrow: document.getElementById('result-eyebrow').textContent, cls: document.getElementById('screen-result').className })));
  await p2.bringToFront();
  await p2.waitForTimeout(350);
  await shot(p2, 'gameplay-07-result-lose');
  console.log('result DOM p2:', await p2.evaluate(() => ({ title: document.getElementById('result-title').textContent, eyebrow: document.getElementById('result-eyebrow').textContent, cls: document.getElementById('screen-result').className })));

  // 再来一局：双方点击后应回到选猫界面
  await p2.evaluate(() => document.getElementById('btn-rematch').click());
  await p2.waitForTimeout(200);
  await p1.bringToFront();
  await p1.evaluate(() => document.getElementById('btn-rematch').click());
  await p1.waitForFunction(() => __HAKIMI__.getState().phase === 'selecting', null, { timeout: 6000 });
  await p2.waitForFunction(() => __HAKIMI__.getState().phase === 'selecting', null, { timeout: 6000 });
  await p1.waitForFunction(() => __HAKIMI__.getScreen() === 'select', null, { timeout: 6000 });
  await p1.waitForTimeout(500);
  await shot(p1, 'gameplay-08-rematch-select');
  console.log('rematch state:', await p1.evaluate(() => ({ phase: __HAKIMI__.getState().phase, screen: __HAKIMI__.getScreen(), code: __HAKIMI__.getState().room })));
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
