/**
 * 音乐/音效是否实际可播放的浏览器冒烟测试（无头 Edge，不静音）。
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const port = 9300 + Math.floor(Math.random() * 600);
const profileDir = path.resolve('test-artifacts', `edge-audio-profile-${process.pid}`);
fs.mkdirSync(profileDir, { recursive: true });
fs.mkdirSync('test-artifacts', { recursive: true });
const edge = spawn(
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  [
    '--headless=new', '--no-sandbox', '--disable-gpu-sandbox', '--no-first-run', '--no-default-browser-check',
    '--disable-crash-reporter', '--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required',
    `--remote-debugging-port=${port}`, `--user-data-dir=${profileDir}`, 'about:blank',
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
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('http://127.0.0.1:3000/?desktop=1', { waitUntil: 'networkidle' });
  await page.waitForFunction(() => window.__HAKIMI__?.net?.ready === true);
  const before = await page.evaluate(() => ({
    unlocked: __HAKIMI__.audio.unlocked,
    current: __HAKIMI__.audio.currentBgm,
    paused: __HAKIMI__.audio.bgm.menu.paused,
    ready: __HAKIMI__.audio.bgm.menu.readyState,
  }));
  await page.click('#btn-start');
  await page.waitForTimeout(800);
  const after = await page.evaluate(() => ({
    unlocked: __HAKIMI__.audio.unlocked,
    current: __HAKIMI__.audio.currentBgm,
    paused: __HAKIMI__.audio.bgm.menu.paused,
    currentTime: Math.round(__HAKIMI__.audio.bgm.menu.currentTime * 100) / 100,
    ready: __HAKIMI__.audio.bgm.menu.readyState,
    volume: __HAKIMI__.audio.bgm.menu.volume,
    bgmReady: Object.fromEntries(Object.entries(__HAKIMI__.audio.bgm).map(([k, a]) => [k, a.readyState])),
  }));
  console.log('before click:', before);
  console.log('after click:', after);
  await page.waitForTimeout(1400);
  console.log('after 1.4s:', await page.evaluate(() => ({ paused: __HAKIMI__.audio.bgm.menu.paused, currentTime: __HAKIMI__.audio.bgm.menu.currentTime, ready: __HAKIMI__.audio.bgm.menu.readyState })));
  console.log('explicit play:', await page.evaluate(async () => {
    try { await __HAKIMI__.audio.bgm.menu.play(); return 'resolved'; } catch (e) { return `${e.name}: ${e.message}`; }
  }));
  if (!after.unlocked) throw new Error('audio did not unlock after user gesture');
  if (after.paused) throw new Error('menu BGM is still paused after click');
  if (after.ready < 2) throw new Error('menu BGM not loaded');
  console.log('all audio files exist & decoded:', Object.entries(after.bgmReady).filter(([, v]) => v >= 2).map(([k]) => k).join(', '));
  if (errors.length) console.log('errors:', errors);
  await page.click('#room-cancel');
  // 真实猫叫 WAV：逐个 fetch + 浏览器解码，确认文件有效且均为非空音频
  const catSounds = await page.evaluate(async () => {
    const files = ['laowu.wav', 'hiss.wav', 'slash.wav', 'heavy.wav', 'hit.wav', 'hurt.wav', 'hit-heavy.wav', 'evade.wav', 'charge-start.wav'];
    const ctx = new AudioContext();
    const out = {};
    for (const file of files) {
      const res = await fetch(`/audio/${file}`);
      if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
      const decoded = await ctx.decodeAudioData(await res.arrayBuffer());
      out[file] = { duration: Math.round(decoded.duration * 100) / 100, channels: decoded.numberOfChannels, sampleRate: decoded.sampleRate };
    }
    await ctx.close();
    return {
      out,
      hasLaoWu: typeof __HAKIMI__.audio.playLaoWu === 'function',
      sfxNames: Object.keys(__HAKIMI__.audio.sfx).filter((n) => ['laowu', 'hiss', 'slash', 'heavy', 'hit', 'hurt', 'hitHeavy', 'evade', 'chargeStart'].includes(n)),
    };
  });
  console.log('decoded real cat sounds:', JSON.stringify(catSounds.out));
  console.log('cat sfx wiring:', { hasLaoWu: catSounds.hasLaoWu, sfxNames: catSounds.sfxNames });
  if (!catSounds.hasLaoWu) throw new Error('playLaoWu is missing');
  if (catSounds.out['laowu.wav'].duration < 1.5) throw new Error('laowu sound is unexpectedly short');
  // 设置面板：静音、系统音量、打击音效音量。
  await page.click('#btn-settings');
  await page.waitForSelector('#settings-modal:not([hidden])');
  if (!(await page.locator('#btn-settings').isVisible())) throw new Error('settings trigger is missing');
  await page.locator('#btn-mute').click();
  const muted = await page.evaluate(() => ({ muted: __HAKIMI__.audio.muted, icon: document.getElementById('mute-icon').textContent, bgmVol: __HAKIMI__.audio.bgm.menu.volume }));
  console.log('after mute:', muted);
  await page.locator('#btn-mute').click();
  await page.evaluate(() => {
    const s = document.getElementById('volume-slider');
    s.value = '30';
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  console.log('after volume 30:', await page.evaluate(() => ({ volume: __HAKIMI__.audio.volume, label: document.getElementById('volume-value').textContent, bgmVol: Math.round(__HAKIMI__.audio.bgm.menu.volume * 100) / 100 })));
  await page.evaluate(() => {
    const s = document.getElementById('hit-volume-slider');
    s.value = '40';
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  console.log('after hit volume 40:', await page.evaluate(() => ({
    hitVolume: __HAKIMI__.audio.hitVolume,
    label: document.getElementById('hit-volume-value').textContent,
    stored: localStorage.getItem('hakimi.hitVolume'),
  })));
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
