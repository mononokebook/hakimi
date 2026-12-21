import * as THREE from 'three';
import { RULES } from '../../shared/gameConfig.js';
import { canvasTex, addGlow } from './cityKit.js';
import { createAmbientLife } from './ambientLife.js';
import { createChristmasOverlay } from './christmasOverlay.js';

/**
 * 暖色调战斗场景：足球场 / 篮球场 / 草地 / 擂台。
 * 全部使用程序化 canvas 贴图 + 基础几何体搭建，风格统一为落日金橙色调。
 */

export const WARM_ARENAS = [
  { id: 'football', name: '足球场', en: 'SUNSET PITCH' },
  { id: 'basketball', name: '篮球场', en: 'SUNSET COURT' },
  { id: 'grass', name: '草地', en: 'GOLDEN MEADOW' },
  { id: 'ring', name: '擂台', en: 'GOLDEN RING' },
];

export const WARM_ARENA_IDS = WARM_ARENAS.map((a) => a.id);

export function getArenaMeta(id) {
  return WARM_ARENAS.find((a) => a.id === id) || WARM_ARENAS[0];
}

/** 背景随机时段：日出 / 正午 / 落日。 */
export const WARM_TIMES = [
  { id: 'morning', name: '日出', en: 'SUNRISE' },
  { id: 'noon', name: '正午', en: 'HIGH NOON' },
  { id: 'sunset', name: '落日', en: 'SUNSET' },
];
export const WARM_TIME_IDS = WARM_TIMES.map((t) => t.id);

export function getTimeMeta(id) {
  return WARM_TIMES.find((t) => t.id === id) || WARM_TIMES[WARM_TIMES.length - 1];
}

/**
 * 日出与正午的主题配色；落日沿用各场景原本的暖橙落日配色。
 * 每个时段都有独立的天空、太阳位置、云色、远山、雾和灯光参数。
 */
const TIME_THEMES = {
  morning: {
    sky: { top: '#8cb6dc', mid: '#ffd2a8', bottom: '#fff0dc' },
    sun: { pos: [-27, 6.4, 54], size: 7.2, color: '#fff7da', halo: '#ffb07c', strength: 0.72 },
    clouds: ['#fff1e4', '#ffe1ce', '#fff6ee', '#ffd9c6'],
    hills: ['#b79d82', '#a5896f', '#c9ad8e', '#967b62', '#bd9f82'],
    fog: { color: '#f2deca', near: 34, far: 116 },
    lights: {
      sky: '#ffe1ca',
      ground: '#604334',
      hemi: 1.32,
      key: '#ffe6c8',
      keyI: 2.0,
      rim: '#ffae80',
      rimI: 0.58,
      fill: '#ffd8bc',
      fillI: 0.86,
      point: '#ffe9d2',
      pointI: 44,
    },
    keyPos: [-13, 8.0, 9],
    moteColors: ['#fff1d8', '#ffd7a6'],
    moteOpacity: 0.52,
  },
  noon: {
    sky: { top: '#4a9ce0', mid: '#98d2f6', bottom: '#e6f6ef' },
    sun: { pos: [2, 30, 44], size: 5.4, color: '#fffdf0', halo: '#fff0b8', strength: 0.62 },
    clouds: ['#ffffff', '#f5fbff', '#edf6ff', '#fffdf8'],
    hills: ['#86a962', '#779e5b', '#9cb975', '#6c9354', '#90ae6b'],
    fog: { color: '#d7edf6', near: 44, far: 138 },
    lights: {
      sky: '#e7f4ff',
      ground: '#6f6548',
      hemi: 1.42,
      key: '#fff9e9',
      keyI: 2.62,
      rim: '#ffe8c2',
      rimI: 0.5,
      fill: '#ddefff',
      fillI: 0.88,
      point: '#fffaf0',
      pointI: 40,
    },
    keyPos: [2, 19, 4],
    moteColors: ['#ffffff', '#fff4c8'],
    moteOpacity: 0.42,
  },
};

const CHRISTMAS_CHANCE = 0.05;

function resolveTimeTheme(arenaTime) {
  return TIME_THEMES[arenaTime] || null;
}

const FONT = '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function roundRect(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function fitText(ctx, text, maxWidth, startPx, weight = 900) {
  let size = Math.max(8, startPx);
  ctx.font = `${weight} ${size}px ${FONT}`;
  while (ctx.measureText(text).width > maxWidth && size > 8) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${FONT}`;
  }
  return size;
}

/* -------------------------------------------------------------------------- */
/*                              共用纹理（懒加载）                             */
/* -------------------------------------------------------------------------- */

let _moteTex = null;
function getMoteTex() {
  if (_moteTex) return _moteTex;
  _moteTex = canvasTex(64, 64, (ctx) => {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.75)');
    g.addColorStop(0.72, 'rgba(255,255,255,0.18)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  });
  return _moteTex;
}

let _netTex = null;
function getNetTex() {
  if (_netTex) return _netTex;
  _netTex = canvasTex(128, 128, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(255,244,220,0.9)';
    ctx.lineWidth = 2.6;
    const step = 18;
    ctx.beginPath();
    for (let i = -h; i < w + h; i += step) {
      ctx.moveTo(i, 0);
      ctx.lineTo(i + h, h);
      ctx.moveTo(i + h, 0);
      ctx.lineTo(i, h);
    }
    ctx.stroke();
  });
  _netTex.wrapS = _netTex.wrapT = THREE.RepeatWrapping;
  return _netTex;
}

/* -------------------------------------------------------------------------- */
/*                               地面程序化贴图                                */
/* -------------------------------------------------------------------------- */

function drawSoccerField(ctx, w, h) {
  const rnd = rng(9107);
  const base = ctx.createLinearGradient(0, 0, 0, h);
  base.addColorStop(0, '#866f35');
  base.addColorStop(0.5, '#979640');
  base.addColorStop(1, '#8a8a3a');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);

  // 割草条纹：暖橄榄绿与金色交替。
  const bands = 12;
  for (let i = 0; i < bands; i++) {
    const bh = h / bands;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,224,146,0.085)' : 'rgba(50,42,14,0.085)';
    ctx.fillRect(0, i * bh, w, bh + 1);
  }
  // 草皮细纹与暖色光斑。
  for (let i = 0; i < 6200; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    ctx.fillStyle = rnd() > 0.48 ? 'rgba(244,226,150,0.10)' : 'rgba(52,52,22,0.12)';
    ctx.fillRect(x, y, 1 + rnd() * 2, 2 + rnd() * 4);
  }
  for (const [px, py, pr, c] of [
    [w * 0.22, h * 0.24, 260, 'rgba(255,205,118,0.16)'],
    [w * 0.78, h * 0.7, 300, 'rgba(255,183,96,0.12)'],
    [w * 0.48, h * 0.52, 210, 'rgba(255,236,178,0.08)'],
  ]) {
    const g = ctx.createRadialGradient(px, py, 0, px, py, pr);
    g.addColorStop(0, c);
    g.addColorStop(1, 'rgba(255,200,120,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  // 禁区前被踩踏的浅土。
  for (const cy of [h * 0.1, h * 0.9]) {
    const g = ctx.createRadialGradient(w / 2, cy, 0, w / 2, cy, 160);
    g.addColorStop(0, 'rgba(190,146,84,0.28)');
    g.addColorStop(1, 'rgba(190,146,84,0)');
    ctx.fillStyle = g;
    ctx.fillRect(w / 2 - 170, cy - 130, 340, 260);
  }

  // 奶白色球场线。
  const sx = w / (RULES.arenaHalfW * 2);
  const sz = h / (RULES.arenaHalfD * 2);
  const mx = 13;
  const my = 13;
  const lineColor = 'rgba(255,247,224,0.94)';
  ctx.strokeStyle = lineColor;
  ctx.fillStyle = lineColor;
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeRect(mx, my, w - mx * 2, h - my * 2);
  // 中线
  ctx.beginPath();
  ctx.moveTo(w / 2, my);
  ctx.lineTo(w / 2, h - my);
  ctx.stroke();
  // 中圈与中点
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 2.25 * sx, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 7, 0, Math.PI * 2);
  ctx.fill();

  for (const top of [true, false]) {
    const sign = top ? 1 : -1;
    const edgeY = top ? my : h - my;
    // 大禁区
    const boxW = 8.6 * sx;
    const boxD = 2.7 * sz;
    ctx.strokeRect(w / 2 - boxW / 2, top ? edgeY : edgeY - boxD, boxW, boxD);
    // 小禁区
    const goalW = 4.4 * sx;
    const goalD = 1.05 * sz;
    ctx.strokeRect(w / 2 - goalW / 2, top ? edgeY : edgeY - goalD, goalW, goalD);
    // 点球点与禁区弧
    const spotY = edgeY + sign * 1.9 * sz;
    ctx.beginPath();
    ctx.arc(w / 2, spotY, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    if (top) ctx.arc(w / 2, spotY, 1.9 * sx, Math.PI * 0.22, Math.PI * 0.78);
    else ctx.arc(w / 2, spotY, 1.9 * sx, Math.PI * 1.22, Math.PI * 1.78);
    ctx.stroke();
  }
  // 角球弧
  const cornerR = 0.55 * sx;
  const corners = [
    [mx, my, 0, Math.PI / 2],
    [w - mx, my, Math.PI / 2, Math.PI],
    [w - mx, h - my, Math.PI, Math.PI * 1.5],
    [mx, h - my, Math.PI * 1.5, Math.PI * 2],
  ];
  for (const [cx, cy, a0, a1] of corners) {
    ctx.beginPath();
    ctx.arc(cx, cy, cornerR, a0, a1);
    ctx.stroke();
  }
}

function drawSoccerSurround(ctx, w, h) {
  const rnd = rng(4412);
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, '#ad5736');
  g.addColorStop(0.5, '#bd643f');
  g.addColorStop(1, '#a45032');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,196,136,0.08)' : 'rgba(72,30,16,0.14)';
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.4, 1 + rnd() * 2);
  }
  const px = w / 60;
  const py = h / 44;
  ctx.strokeStyle = 'rgba(255,232,198,0.34)';
  ctx.lineWidth = 2.6;
  for (let i = 0; i < 6; i++) {
    const off = 1.35 + i * 0.62;
    const rw = (RULES.arenaHalfW * 2 + off * 2) * px;
    const rh = (RULES.arenaHalfD * 2 + off * 2) * py;
    roundRect(ctx, (w - rw) / 2, (h - rh) / 2, rw, rh, 2.8 * px);
    ctx.stroke();
  }
}

function drawBasketballCourt(ctx, w, h) {
  const rnd = rng(5521);
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#b95a37');
  base.addColorStop(0.5, '#c96b42');
  base.addColorStop(1, '#b45534');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // 户外球场颗粒与磨痕。
  for (let i = 0; i < 7200; i++) {
    ctx.fillStyle = rnd() > 0.52 ? 'rgba(255,203,148,0.08)' : 'rgba(70,26,14,0.13)';
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.2, 1 + rnd() * 1.8);
  }
  for (const [px, py, pr, c] of [
    [w * 0.28, h * 0.36, 330, 'rgba(255,205,126,0.16)'],
    [w * 0.76, h * 0.64, 300, 'rgba(255,176,94,0.12)'],
  ]) {
    const g = ctx.createRadialGradient(px, py, 0, px, py, pr);
    g.addColorStop(0, c);
    g.addColorStop(1, 'rgba(255,190,110,0)');
    ctx.fillStyle = g;
    ctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
  }
  // 几道细裂纹。
  ctx.strokeStyle = 'rgba(86,36,20,0.3)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    let x = rnd() * w;
    let y = rnd() * h;
    ctx.beginPath();
    ctx.moveTo(x, y);
    for (let k = 0; k < 5; k++) {
      x += (rnd() - 0.5) * 90;
      y += (rnd() - 0.35) * 60;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const sx = w / (RULES.arenaHalfW * 2);
  const sz = h / (RULES.arenaHalfD * 2);
  const mx = 13;
  const my = 13;
  const cream = 'rgba(255,239,206,0.94)';
  ctx.strokeStyle = cream;
  ctx.fillStyle = cream;
  ctx.lineWidth = 5.5;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.strokeRect(mx, my, w - mx * 2, h - my * 2);
  // 中线与中圈
  ctx.beginPath();
  ctx.moveTo(w / 2, my);
  ctx.lineTo(w / 2, h - my);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 2.05 * sx, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(255,188,96,0.22)';
  ctx.fill();
  ctx.fillStyle = cream;
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 2.05 * sx, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(w / 2, h / 2, 1.45 * sx, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255,239,206,0.55)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.strokeStyle = cream;
  ctx.lineWidth = 5.5;

  // 中圈字样（旋转 180°，保证默认比赛镜头看是正的）。
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(Math.PI);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const fs = fitText(ctx, 'HAKIMI', 2.7 * sx, 92, 900);
  ctx.fillStyle = 'rgba(255,242,216,0.82)';
  ctx.fillText('HAKIMI', 0, -14);
  ctx.font = `800 ${Math.max(18, fs * 0.27)}px ${FONT}`;
  ctx.fillStyle = 'rgba(255,214,142,0.82)';
  ctx.fillText('SUNSET COURT', 0, 58);
  ctx.restore();

  // 左右两端的禁区、罚球圈与三分线。
  for (const left of [true, false]) {
    const edgeX = left ? mx : w - mx;
    const dir = left ? 1 : -1;
    const keyW = 4.9 * sx;
    const keyH = 5.0 * sz;
    ctx.fillStyle = 'rgba(255,185,92,0.2)';
    ctx.fillRect(left ? edgeX : edgeX - keyW, h / 2 - keyH / 2, keyW, keyH);
    ctx.fillStyle = cream;
    ctx.strokeRect(left ? edgeX : edgeX - keyW, h / 2 - keyH / 2, keyW, keyH);
    const ftX = edgeX + dir * keyW;
    ctx.beginPath();
    ctx.arc(ftX, h / 2, 1.8 * sx, 0, Math.PI * 2);
    ctx.stroke();
    // 篮筐投影点大约在底线外一点。
    const hoopX = edgeX - dir * 0.2 * sx;
    ctx.save();
    ctx.beginPath();
    ctx.rect(mx, my, w - mx * 2, h - my * 2);
    ctx.clip();
    ctx.beginPath();
    ctx.arc(hoopX, h / 2, 6.15 * sx, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    // 合理冲撞区小弧
    ctx.beginPath();
    if (left) ctx.arc(hoopX, h / 2, 1.25 * sx, -Math.PI / 2, Math.PI / 2);
    else ctx.arc(hoopX, h / 2, 1.25 * sx, Math.PI / 2, Math.PI * 1.5);
    ctx.strokeStyle = 'rgba(255,239,206,0.6)';
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.strokeStyle = cream;
    ctx.lineWidth = 5.5;
  }
}

function drawMeadow(ctx, w, h) {
  const rnd = rng(6633);
  const base = ctx.createLinearGradient(0, 0, w, h);
  base.addColorStop(0, '#8c8d3f');
  base.addColorStop(0.5, '#9b9645');
  base.addColorStop(1, '#8b893d');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  // 大块暖色草斑
  const blotches = ['#a7a24d', '#828738', '#b6a14e', '#7f8436', '#c0a152', '#959a42'];
  for (let i = 0; i < 46; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 45 + rnd() * 150;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = blotches[Math.floor(rnd() * blotches.length)];
    g.addColorStop(0, c);
    g.addColorStop(0.55, c);
    g.addColorStop(1, c + '00');
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  ctx.globalAlpha = 1;
  // 草叶细纹
  const blade = ['rgba(242,225,146,0.16)', 'rgba(70,76,28,0.22)', 'rgba(208,188,100,0.16)', 'rgba(104,102,40,0.18)'];
  for (let i = 0; i < 11000; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    ctx.fillStyle = blade[Math.floor(rnd() * blade.length)];
    ctx.fillRect(x, y, 1 + rnd() * 1.6, 2.5 + rnd() * 5.5);
  }
  // 中央柔光，提高战斗区可读性。
  const centerGlow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.52);
  centerGlow.addColorStop(0, 'rgba(255,224,150,0.2)');
  centerGlow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = centerGlow;
  ctx.fillRect(0, 0, w, h);
  // 野餐或踩踏留下的浅金色草痕
  for (const [px, py, rx, ry] of [[w * 0.18, h * 0.72, 180, 90], [w * 0.82, h * 0.3, 200, 100], [w * 0.5, h * 0.14, 150, 70]]) {
    const g = ctx.createRadialGradient(px, py, 0, px, py, rx);
    g.addColorStop(0, 'rgba(203,168,96,0.22)');
    g.addColorStop(1, 'rgba(203,168,96,0)');
    ctx.save();
    ctx.translate(px, py);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  // 小野花：边缘更密，中心留出干净的战斗区。
  const petals = ['#fff1cf', '#ffe08a', '#ff9d6a', '#fff7e6', '#ffc56b'];
  for (let i = 0; i < 190; i++) {
    const edge = rnd() > 0.45;
    let x = rnd() * w;
    let y = rnd() * h;
    if (edge) {
      const side = Math.floor(rnd() * 4);
      const d = rnd() * 95;
      if (side === 0) y = d;
      else if (side === 1) y = h - d;
      else if (side === 2) x = d;
      else x = w - d;
    } else {
      x = w * 0.2 + rnd() * w * 0.6;
      y = h * 0.2 + rnd() * h * 0.6;
    }
    const r = 1.6 + rnd() * 2.6;
    ctx.fillStyle = petals[Math.floor(rnd() * petals.length)];
    ctx.globalAlpha = 0.8;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(190,124,52,0.85)';
    ctx.beginPath();
    ctx.arc(x, y, r * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMeadowSurround(ctx, w, h) {
  const rnd = rng(6711);
  ctx.fillStyle = '#9d9148';
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 70; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 24 + rnd() * 70;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const c = rnd() > 0.5 ? 'rgba(184,164,86,0.55)' : 'rgba(128,128,58,0.5)';
    g.addColorStop(0, c);
    g.addColorStop(1, c.replace(/[\d.]+\)$/, '0)'));
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  for (let i = 0; i < 2600; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(242,224,152,0.12)' : 'rgba(62,66,26,0.16)';
    ctx.fillRect(rnd() * w, rnd() * h, 1.4, 2 + rnd() * 4);
  }
  for (let i = 0; i < 55; i++) {
    ctx.fillStyle = ['#fff0cd', '#ffd884', '#ffa172'][i % 3];
    ctx.globalAlpha = 0.7;
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * h, 1.5 + rnd() * 2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawRingFloor(ctx, w, h) {
  const rnd = rng(7722);
  const palette = ['#b5713c', '#c07d45', '#aa6936', '#c9884e', '#b9753f', '#bc7942'];
  const rows = 15;
  const rh = h / rows;
  for (let r = 0; r < rows; r++) {
    const y0 = r * rh;
    ctx.fillStyle = palette[r % palette.length];
    ctx.fillRect(0, y0, w, rh + 1);
    // 木纹
    for (let i = 0; i < 16; i++) {
      const gy = y0 + 4 + rnd() * (rh - 8);
      ctx.strokeStyle = rnd() > 0.5 ? 'rgba(78,40,18,0.17)' : 'rgba(255,214,150,0.12)';
      ctx.lineWidth = 1 + rnd() * 1.6;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      const segs = 4;
      for (let s = 1; s <= segs; s++) {
        ctx.lineTo((w / segs) * s, gy + (rnd() - 0.5) * 5);
      }
      ctx.stroke();
    }
    // 木板接缝
    const joints = 2 + Math.floor(rnd() * 2);
    for (let j = 0; j < joints; j++) {
      const jx = ((j + 0.25 + rnd() * 0.5 + r * 0.17) / joints) * w;
      ctx.strokeStyle = 'rgba(66,32,14,0.5)';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(jx, y0);
      ctx.lineTo(jx, y0 + rh);
      ctx.stroke();
      ctx.fillStyle = 'rgba(65,31,14,0.55)';
      for (const dy of [8, rh - 8]) {
        ctx.beginPath();
        ctx.arc(jx + 8, y0 + dy, 2.2, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // 板缝
    ctx.fillStyle = 'rgba(62,29,13,0.48)';
    ctx.fillRect(0, y0, w, 2.4);
    ctx.fillStyle = 'rgba(255,215,150,0.1)';
    ctx.fillRect(0, y0 + 2.6, w, 2);
  }
  // 中心柔光
  const glow = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.48);
  glow.addColorStop(0, 'rgba(255,214,136,0.22)');
  glow.addColorStop(1, 'rgba(255,196,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);

  const sx = w / (RULES.arenaHalfW * 2);
  const cx = w / 2;
  const cy = h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(Math.PI);
  // 中央擂台徽记
  ctx.strokeStyle = 'rgba(255,232,190,0.58)';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.arc(0, 0, 2.85 * sx, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(226,98,66,0.65)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(0, 0, 2.42 * sx, 0, Math.PI * 2);
  ctx.stroke();
  // 猫爪印
  ctx.fillStyle = 'rgba(255,234,198,0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 22, 0.62 * sx, 0.5 * sx, 0, 0, Math.PI * 2);
  ctx.fill();
  for (const [px, py, rot] of [[-0.62, -0.28, -0.45], [-0.22, -0.66, -0.15], [0.22, -0.66, 0.15], [0.62, -0.28, 0.45]]) {
    ctx.save();
    ctx.translate(px * sx, py * sx);
    ctx.rotate(rot);
    ctx.beginPath();
    ctx.ellipse(0, 0, 0.2 * sx, 0.28 * sx, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = 'rgba(255,227,184,0.5)';
  ctx.font = `800 ${Math.round(0.3 * sx)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('HAKIMI  RING', 0, 1.82 * sx);
  ctx.restore();
  // 边框压线
  ctx.strokeStyle = 'rgba(255,226,180,0.55)';
  ctx.lineWidth = 5;
  ctx.strokeRect(12, 12, w - 24, h - 24);
}

function drawCourtyard(ctx, w, h) {
  const rnd = rng(7811);
  const palette = ['#8a4f37', '#94573c', '#824a34', '#9d5e40', '#77432f'];
  const cell = 86;
  for (let row = 0; row * cell < h + cell; row++) {
    for (let col = -1; col * cell < w + cell; col++) {
      const x = col * cell + (row % 2 ? cell / 2 : 0);
      const y = row * cell;
      ctx.fillStyle = palette[Math.floor(rnd() * palette.length)];
      ctx.fillRect(x + 3, y + 3, cell - 6, cell - 6);
      ctx.strokeStyle = 'rgba(58,26,15,0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(x + 3, y + 3, cell - 6, cell - 6);
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,205,144,0.06)' : 'rgba(40,16,8,0.12)';
      for (let k = 0; k < 8; k++) {
        ctx.fillRect(x + 8 + rnd() * (cell - 24), y + 8 + rnd() * (cell - 24), 2 + rnd() * 3, 1.5 + rnd() * 2);
      }
    }
  }
  // 场地外围一圈柔和的金色落日光
  const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w * 0.6);
  g.addColorStop(0, 'rgba(255,178,102,0.14)');
  g.addColorStop(1, 'rgba(255,160,90,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

function drawMural(ctx, w, h) {
  const grad = ctx.createLinearGradient(0, 0, w, 0);
  grad.addColorStop(0, '#cf7048');
  grad.addColorStop(0.5, '#dd8855');
  grad.addColorStop(1, '#c46543');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // 大色块与落日圆
  ctx.fillStyle = 'rgba(255,214,150,0.75)';
  ctx.beginPath();
  ctx.arc(w * 0.84, h * 0.34, h * 0.42, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,175,96,0.7)';
  ctx.beginPath();
  ctx.arc(w * 0.84, h * 0.34, h * 0.29, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#7d8739';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.76);
  ctx.quadraticCurveTo(w * 0.25, h * 0.6, w * 0.52, h * 0.8);
  ctx.quadraticCurveTo(w * 0.78, h * 0.96, w, h * 0.72);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(111,44,28,0.55)';
  ctx.beginPath();
  ctx.moveTo(0, h);
  ctx.lineTo(0, h * 0.88);
  ctx.quadraticCurveTo(w * 0.3, h * 0.72, w * 0.58, h * 0.9);
  ctx.quadraticCurveTo(w * 0.82, h * 1.02, w, h * 0.84);
  ctx.lineTo(w, h);
  ctx.closePath();
  ctx.fill();
  // 斜向装饰条
  ctx.save();
  ctx.translate(w * 0.56, 0);
  ctx.rotate(-0.32);
  ctx.fillStyle = 'rgba(255,236,204,0.25)';
  ctx.fillRect(-14, -20, 28, h * 1.6);
  ctx.fillStyle = 'rgba(188,72,44,0.5)';
  ctx.fillRect(30, -20, 16, h * 1.6);
  ctx.restore();
  // 猫猫剪影（右侧）
  ctx.save();
  ctx.translate(w * 0.85, h * 0.54);
  ctx.fillStyle = '#4b2417';
  ctx.beginPath();
  ctx.moveTo(-52, 14);
  ctx.lineTo(-58, -38);
  ctx.lineTo(-26, -18);
  ctx.quadraticCurveTo(0, -28, 26, -18);
  ctx.lineTo(58, -38);
  ctx.lineTo(52, 14);
  ctx.quadraticCurveTo(44, 64, 0, 66);
  ctx.quadraticCurveTo(-44, 64, -52, 14);
  ctx.closePath();
  ctx.fill();
  // 眼睛与胡须
  ctx.fillStyle = '#ffe2ae';
  ctx.beginPath();
  ctx.ellipse(-20, 12, 12, 8, 0.1, 0, Math.PI * 2);
  ctx.ellipse(20, 12, 12, 8, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#4b2417';
  ctx.beginPath();
  ctx.ellipse(-20, 12, 3.5, 7, 0, 0, Math.PI * 2);
  ctx.ellipse(20, 12, 3.5, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffb06b';
  ctx.beginPath();
  ctx.moveTo(-6, 30);
  ctx.lineTo(6, 30);
  ctx.lineTo(0, 38);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,226,174,0.75)';
  ctx.lineWidth = 3;
  for (const s of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(s * 26, 34);
    ctx.lineTo(s * 62, 26);
    ctx.moveTo(s * 26, 40);
    ctx.lineTo(s * 62, 42);
    ctx.stroke();
  }
  ctx.restore();
  // 标题文字
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.fillStyle = 'rgba(79,32,19,0.5)';
  ctx.font = `900 ${Math.round(h * 0.4)}px ${FONT}`;
  ctx.fillText('猫街球场', 56 + 5, h * 0.4 + 5);
  ctx.fillStyle = '#fff2d6';
  ctx.strokeStyle = '#5c2617';
  ctx.lineWidth = 8;
  ctx.strokeText('猫街球场', 56, h * 0.4);
  ctx.fillText('猫街球场', 56, h * 0.4);
  ctx.font = `800 ${Math.round(h * 0.125)}px ${FONT}`;
  ctx.fillStyle = '#ffe0a8';
  ctx.fillText('SUNSET COURT · 1V1', 62, h * 0.72);
  // 篮球文字涂鸦
  ctx.strokeStyle = 'rgba(95,37,22,0.65)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(w * 0.62, h * 0.68, h * 0.16, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(w * 0.62 - h * 0.16, h * 0.68);
  ctx.lineTo(w * 0.62 + h * 0.16, h * 0.68);
  ctx.moveTo(w * 0.62, h * 0.68 - h * 0.16);
  ctx.lineTo(w * 0.62, h * 0.68 + h * 0.16);
  ctx.stroke();
}

function drawSouthWall(ctx, w, h) {
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#bd6846');
  grad.addColorStop(1, '#a55539');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(255,222,170,0.22)';
  ctx.fillRect(0, h * 0.16, w, 14);
  ctx.fillRect(0, h * 0.82, w, 14);
  // 抽象猫爪与圆环涂鸦
  const rnd = rng(991);
  for (let i = 0; i < 8; i++) {
    const x = w * (0.08 + i * 0.12);
    ctx.strokeStyle = i % 2 ? 'rgba(255,220,160,0.35)' : 'rgba(110,52,30,0.35)';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(x, h * 0.5, 34 + (i % 3) * 12, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,230,180,0.28)';
    ctx.beginPath();
    ctx.arc(x + (rnd() - 0.5) * 12, h * 0.5 + (rnd() - 0.5) * 8, 10, 0, Math.PI * 2);
    ctx.fill();
  }
}

/* -------------------------------------------------------------------------- */
/*                                天空 / 远景                                  */
/* -------------------------------------------------------------------------- */

function buildSky(root, { top, mid, bottom, sun }) {
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color(top) },
      midColor: { value: new THREE.Color(mid) },
      bottomColor: { value: new THREE.Color(bottom) },
      sunDir: { value: new THREE.Vector3(...(sun?.pos || [0, 12, 60])).normalize() },
      sunTint: { value: new THREE.Color(sun?.halo || '#ffb070') },
      sunStrength: { value: sun?.strength ?? 0.5 },
    },
    vertexShader: [
      'varying vec3 vWorld;',
      'void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 topColor; uniform vec3 midColor; uniform vec3 bottomColor; uniform vec3 sunDir; uniform vec3 sunTint; uniform float sunStrength;',
      'varying vec3 vWorld;',
      'void main(){',
      '  vec3 dir = normalize(vWorld);',
      '  float h = dir.y;',
      '  vec3 c = mix(bottomColor, midColor, smoothstep(-0.02, 0.16, h));',
      '  c = mix(c, topColor, smoothstep(0.12, 0.68, h));',
      '  float sd = max(dot(dir, normalize(sunDir)), 0.0);',
      '  c += sunTint * (pow(sd, 6.0) * sunStrength + pow(sd, 36.0) * sunStrength * 0.9);',
      '  gl_FragColor = vec4(c, 1.0);',
      '}',
    ].join('\n'),
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), skyMat);
  sky.renderOrder = -100;
  sky.frustumCulled = false;
  root.add(sky);

  if (sun) {
    const [sx, sy, sz] = sun.pos;
    const size = sun.size || 5.2;
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(size, 48),
      new THREE.MeshBasicMaterial({ color: sun.color || '#fff0c2', fog: false, toneMapped: false }),
    );
    disc.position.set(sx, sy, sz);
    disc.lookAt(0, 2.4, 0);
    root.add(disc);
    const halo1 = addGlow(root, sun.halo || '#ffb070', size * 4.6, size * 4.6, 0.42, [sx, sy, sz]);
    halo1.material.fog = false;
    const halo2 = addGlow(root, sun.halo || '#ff9a5c', size * 8.4, size * 8.4, 0.2, [sx, sy, sz]);
    halo2.material.fog = false;
  }
  return sky;
}

function addClouds(root, fx, rnd, colors, count = 7, radius = 54, heightRange = [13, 23]) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.5;
    const r = radius + (rnd() - 0.5) * 14;
    const y = heightRange[0] + rnd() * (heightRange[1] - heightRange[0]);
    const w = 5.5 + rnd() * 6.5;
    const h = 1.6 + rnd() * 1.8;
    const g = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({
      color: colors[i % colors.length],
      transparent: true,
      opacity: 0.68,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const puffGeo = new THREE.SphereGeometry(1, 9, 7);
    const puffs = [
      [0, 0, 0, 1],
      [-0.72, -0.12, 0.05, 0.68],
      [0.7, -0.08, -0.05, 0.74],
      [0.28, 0.32, 0.02, 0.62],
      [-0.28, 0.22, -0.02, 0.56],
    ];
    for (const [px, py, pz, s] of puffs) {
      const m = new THREE.Mesh(puffGeo, mat);
      m.position.set(px * w * 0.55, py * h, pz * 2);
      m.scale.set(s * w * 0.5, s * h, s * w * 0.28);
      g.add(m);
    }
    g.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    g.rotation.y = -a + Math.PI / 2;
    root.add(g);
    fx.clouds.push({ group: g, baseX: g.position.x, baseZ: g.position.z, phase: rnd() * 6.28, speed: 0.06 + rnd() * 0.05, amp: 1.4 + rnd() * 1.8 });
  }
}

function addHills(root, rnd, palette, { count = 14, radius = [34, 46], minH = 5, maxH = 11 } = {}) {
  const geo = new THREE.SphereGeometry(1, 11, 7);
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + (rnd() - 0.5) * 0.35;
    const r = radius[0] + rnd() * (radius[1] - radius[0]);
    const h = minH + rnd() * (maxH - minH);
    const w = h * (3.0 + rnd() * 1.6);
    const mat = new THREE.MeshStandardMaterial({
      color: palette[i % palette.length],
      roughness: 1,
      flatShading: true,
    });
    const m = new THREE.Mesh(geo, mat);
    m.scale.set(w * 0.5, h, w * 0.34);
    m.position.set(Math.cos(a) * r, h * 0.08 - 0.8, Math.sin(a) * r);
    m.rotation.y = rnd() * Math.PI;
    m.receiveShadow = false;
    root.add(m);
  }
}

function addWarmLights(root, opts = {}) {
  const hemi = new THREE.HemisphereLight(opts.sky || '#ffd7a4', opts.ground || '#6a3822', opts.hemi ?? 1.12);
  root.add(hemi);

  const sun = new THREE.DirectionalLight(opts.key || '#ffe0ae', opts.keyI ?? 2.25);
  sun.position.set(...(opts.keyPos || [-8, 12.5, 7]));
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -18;
  sun.shadow.camera.right = 18;
  sun.shadow.camera.top = 15;
  sun.shadow.camera.bottom = -15;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 60;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  root.add(sun);
  root.add(sun.target);
  sun.target.position.set(0, 0, 0.5);

  const rim = new THREE.DirectionalLight(opts.rim || '#ff9457', opts.rimI ?? 0.72);
  rim.position.set(...(opts.rimPos || [9, 7, -10]));
  root.add(rim);

  const fill = new THREE.DirectionalLight(opts.fill || '#ffbf88', opts.fillI ?? 0.72);
  fill.position.set(...(opts.fillPos || [7, 6, 12]));
  root.add(fill);

  const key = new THREE.PointLight(opts.point || '#ffe1b2', opts.pointI ?? 60, 28, 2);
  key.position.set(...(opts.pointPos || [0.4, 7.6, -1.0]));
  root.add(key);
  return { hemi, sun, rim, fill, key };
}

/* -------------------------------------------------------------------------- */
/*                                 通用道具                                    */
/* -------------------------------------------------------------------------- */

function cylinderBetween(a, b, radius, material, radialSegments = 8) {
  const va = new THREE.Vector3(...a);
  const vb = new THREE.Vector3(...b);
  const dir = new THREE.Vector3().subVectors(vb, va);
  const len = dir.length();
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, radialSegments), material);
  mesh.position.copy(va).addScaledVector(dir, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

export function makeStylizedTree(scale = 1, opts = {}) {
  const palette = opts.palette || ['#d38c36', '#e0a345', '#bf722e', '#d9993e', '#c47d35'];
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: opts.trunk || '#7a4a2c', roughness: 0.95 });
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.3, 1.95, 7), trunkMat);
  trunk.position.y = 0.975;
  trunk.castShadow = true;
  g.add(trunk);
  const branchMat = trunkMat;
  for (const [x, y, z, rz, rx] of [[0.42, 1.72, 0.08, -0.85, 0.2], [-0.4, 1.6, -0.12, 0.9, -0.25]]) {
    const br = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, 0.95, 6), branchMat);
    br.position.set(x, y, z);
    br.rotation.set(rx, 0, rz);
    br.castShadow = true;
    g.add(br);
  }
  const leafMats = palette.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, flatShading: true }));
  const blobGeo = new THREE.IcosahedronGeometry(1, 1);
  const blobs = [
    [0, 2.42, 0, 1.08],
    [-0.78, 2.12, 0.12, 0.78],
    [0.78, 2.16, -0.06, 0.82],
    [0.08, 2.1, 0.7, 0.72],
    [-0.16, 2.14, -0.7, 0.72],
    [0.1, 3.0, 0.05, 0.74],
    [-0.45, 2.72, 0.35, 0.6],
    [0.48, 2.7, -0.28, 0.62],
  ];
  blobs.forEach(([x, y, z, r], i) => {
    const m = new THREE.Mesh(blobGeo, leafMats[i % leafMats.length]);
    m.position.set(x, y, z);
    m.scale.setScalar(r);
    m.rotation.set(i * 1.27, i * 0.73, i * 0.41);
    m.castShadow = true;
    g.add(m);
  });
  g.scale.setScalar(scale);
  return g;
}

export function makeSunflower(scale = 1) {
  const g = new THREE.Group();
  const stemMat = new THREE.MeshStandardMaterial({ color: '#7c7b36', roughness: 0.9 });
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 1.55, 6), stemMat);
  stem.position.y = 0.775;
  g.add(stem);
  for (const s of [-1, 1]) {
    const leaf = new THREE.Mesh(
      new THREE.SphereGeometry(1, 8, 6),
      new THREE.MeshStandardMaterial({ color: '#8b8a3c', roughness: 0.9 }),
    );
    leaf.position.set(s * 0.18, 0.55 + (s > 0 ? 0.16 : 0), 0.02);
    leaf.scale.set(0.19, 0.035, 0.11);
    leaf.rotation.z = s * 0.5;
    g.add(leaf);
  }
  const head = new THREE.Group();
  head.position.set(0, 1.62, 0.02);
  head.rotation.x = -0.22;
  const center = new THREE.Mesh(
    new THREE.SphereGeometry(1, 12, 10),
    new THREE.MeshStandardMaterial({ color: '#5f331f', roughness: 0.9 }),
  );
  center.scale.set(0.2, 0.2, 0.09);
  head.add(center);
  const petalMatA = new THREE.MeshStandardMaterial({ color: '#ffc64c', roughness: 0.85 });
  const petalMatB = new THREE.MeshStandardMaterial({ color: '#ffb23a', roughness: 0.85 });
  const petalGeo = new THREE.SphereGeometry(1, 8, 6);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const p = new THREE.Mesh(petalGeo, i % 2 ? petalMatA : petalMatB);
    p.position.set(Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0);
    p.scale.set(0.085, 0.185, 0.035);
    p.rotation.z = a + Math.PI / 2;
    head.add(p);
  }
  g.add(head);
  g.scale.setScalar(scale);
  return g;
}

export function makeBunting({ a, b, colors, count = 12, sag = 0.8, flagW = 0.42, flagH = 0.58, facingY = 0, ropeColor = '#7a4a2c' }) {
  const group = new THREE.Group();
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const pts = [];
  const samples = 28;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    pts.push(new THREE.Vector3(
      THREE.MathUtils.lerp(start.x, end.x, t),
      THREE.MathUtils.lerp(start.y, end.y, t) - Math.sin(Math.PI * t) * sag,
      THREE.MathUtils.lerp(start.z, end.z, t),
    ));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const rope = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 28, 0.017, 5, false),
    new THREE.MeshStandardMaterial({ color: ropeColor, roughness: 0.85 }),
  );
  group.add(rope);
  const shape = new THREE.Shape();
  shape.moveTo(-flagW / 2, 0);
  shape.lineTo(flagW / 2, 0);
  shape.lineTo(0, -flagH);
  shape.closePath();
  const geo = new THREE.ShapeGeometry(shape);
  const mats = colors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.88, side: THREE.DoubleSide }));
  const flags = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const p = curve.getPoint(t);
    const pivot = new THREE.Group();
    pivot.position.copy(p);
    pivot.rotation.y = facingY;
    const flag = new THREE.Mesh(geo, mats[i % mats.length]);
    flag.position.y = -0.015;
    flag.castShadow = false;
    pivot.add(flag);
    group.add(pivot);
    flags.push({ pivot, phase: i * 0.9 + t * 3.1 });
  }
  let kickBoost = 0;
  return {
    group,
    /** 受到技能气浪 / 互动冲击时彩带抖得更欢。 */
    kick(strength = 1) {
      kickBoost = Math.min(2.2, kickBoost + strength);
    },
    update(time) {
      const boost = kickBoost;
      kickBoost = Math.max(0, kickBoost - 0.045);
      const amp = 0.085 + boost * 0.2;
      for (const f of flags) {
        const flutter = Math.sin(time * (1.7 + boost * 6.5) + f.phase);
        f.pivot.rotation.z = flutter * amp + Math.sin(time * 12 + f.phase * 2) * 0.09 * boost;
        f.pivot.rotation.x = Math.cos(time * 1.3 + f.phase * 1.3) * 0.05 + boost * 0.16 * Math.cos(time * 9 + f.phase);
      }
    },
  };
}

/** 带木框的标牌。texFn 与 arena kit 的 tex(w,h,draw,repeat) 同签名。 */
export function makeSignBoard(texFn, opts = {}) {
  const {
    text = '',
    sub = '',
    width = 3,
    height = 1.1,
    bg = '#5b2c1b',
    fg = '#ffe7bb',
    accent = '#ffc56b',
    border = '#c88a4a',
    mainFrac = 0.5,
    subFrac = 0.19,
    emit = 0,
    wood = '#6b3d26',
    radius = 0.1,
    backing = true,
    lines = null,
  } = opts;
  const cw = 768;
  const ch = Math.max(170, Math.min(560, Math.round((cw * height) / width)));
  const tex = texFn(cw, ch, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    roundRect(ctx, 0, 0, w, h, h * radius);
    ctx.fillStyle = bg;
    ctx.fill();
    const lw = Math.max(5, h * 0.038);
    roundRect(ctx, lw / 2, lw / 2, w - lw, h - lw, h * radius * 0.8);
    ctx.strokeStyle = border;
    ctx.lineWidth = lw;
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pad = w * 0.07;
    const mainLines = lines || (text ? [text] : []);
    if (mainLines.length === 1) {
      fitText(ctx, mainLines[0], w - pad * 2, h * mainFrac, 900);
      ctx.fillStyle = fg;
      ctx.fillText(mainLines[0], w / 2, h * (sub ? 0.42 : 0.52));
    } else if (mainLines.length > 1) {
      const step = h * mainFrac * 0.98;
      const y0 = h * (sub ? 0.35 : 0.5) - ((mainLines.length - 1) * step) / 2;
      mainLines.forEach((line, i) => {
        fitText(ctx, line, w - pad * 2, h * (mainFrac * 0.72), 900);
        ctx.fillStyle = fg;
        ctx.fillText(line, w / 2, y0 + i * step);
      });
    }
    if (sub) {
      fitText(ctx, sub, w - pad * 2, h * subFrac, 800);
      ctx.fillStyle = accent;
      ctx.fillText(sub, w / 2, h * 0.78);
    }
  });
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.02 });
  if (emit > 0) {
    mat.emissive = new THREE.Color('#ffffff');
    mat.emissiveMap = tex;
    mat.emissiveIntensity = emit;
  }
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  const g = new THREE.Group();
  g.add(plane);
  if (backing) {
    const back = new THREE.Mesh(
      new THREE.BoxGeometry(width + 0.16, height + 0.16, 0.1),
      new THREE.MeshStandardMaterial({ color: wood, roughness: 0.86 }),
    );
    back.position.z = -0.065;
    back.castShadow = true;
    g.add(back);
  }
  return g;
}

function makeNobori(texFn, { text, width = 0.86, height = 3.1, bg = '#fff0d2', fg = '#a53825', border = '#c75236' }) {
  const tex = texFn(256, 1024, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = border;
    ctx.lineWidth = 16;
    ctx.strokeRect(10, 10, w - 20, h - 20);
    ctx.fillStyle = border;
    ctx.fillRect(22, 26, w - 44, 10);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const chars = [...text];
    const step = (h - 220) / chars.length;
    chars.forEach((ch, i) => {
      ctx.font = `900 138px ${FONT}`;
      ctx.fillText(ch, w / 2, 170 + i * step);
    });
    ctx.fillStyle = border;
    ctx.beginPath();
    ctx.arc(w / 2, h - 92, 24, 0, Math.PI * 2);
    ctx.fill();
  });
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.88, side: THREE.DoubleSide });
  const pivot = new THREE.Group();
  const cloth = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  cloth.position.set(width * 0.5 + 0.09, -height / 2 - 0.12, 0);
  cloth.castShadow = false;
  pivot.add(cloth);
  return { pivot, cloth };
}

function makeSoccerGoal(kit) {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#fff4de', roughness: 0.5, metalness: 0.12 });
  const postGeo = new THREE.CylinderGeometry(0.065, 0.065, 1.78, 10);
  for (const x of [-2.9, 2.9]) {
    const post = new THREE.Mesh(postGeo, frameMat);
    post.position.set(x, 0.89, 0);
    post.castShadow = true;
    g.add(post);
    // 后支撑
    const support = cylinderBetween([x, 1.74, 0], [x, 0.05, 1.12], 0.045, frameMat, 8);
    support.castShadow = true;
    g.add(support);
    const bottomSide = cylinderBetween([x, 0.05, 0], [x, 0.05, 1.12], 0.045, frameMat, 8);
    g.add(bottomSide);
  }
  const crossbar = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 5.92, 10), frameMat);
  crossbar.rotation.z = Math.PI / 2;
  crossbar.position.set(0, 1.78, 0);
  crossbar.castShadow = true;
  g.add(crossbar);
  const backBar = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 5.92, 8), frameMat);
  backBar.rotation.z = Math.PI / 2;
  backBar.position.set(0, 0.06, 1.12);
  g.add(backBar);

  const netTex = getNetTex().clone();
  netTex.needsUpdate = true;
  netTex.repeat.set(4, 2);
  const netMat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.85,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: true,
  });
  const backNet = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.78), netMat);
  backNet.position.set(0, 0.9, 1.1);
  g.add(backNet);
  const topMat = new THREE.MeshBasicMaterial({
    map: netTex,
    transparent: true,
    opacity: 0.7,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const topNet = new THREE.Mesh(new THREE.PlaneGeometry(5.8, 1.12), topMat);
  topNet.rotation.x = -Math.PI / 2;
  topNet.position.set(0, 1.74, 0.56);
  g.add(topNet);
  for (const x of [-2.9, 2.9]) {
    const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.72), topMat);
    sideNet.rotation.y = Math.PI / 2;
    sideNet.position.set(x, 0.88, 0.56);
    g.add(sideNet);
  }
  return g;
}

function makeSoccerBall(texFn) {
  const tex = texFn(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fff3d8';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#5f3324';
    const cols = 6;
    const rows = 3;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = (c + (r % 2 ? 0.5 : 0)) * (w / cols) + 10;
        const y = (r + 0.45) * (h / rows);
        ctx.beginPath();
        for (let k = 0; k < 5; k++) {
          const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
          const px = x + Math.cos(a) * 13;
          const py = y + Math.sin(a) * 12;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  return new THREE.Mesh(new THREE.SphereGeometry(0.27, 20, 14), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.62 }));
}

function makeBasketballHoop(kit) {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#5c3424', roughness: 0.52, metalness: 0.35 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#ffe8c2', roughness: 0.62 });
  const orangeMat = new THREE.MeshStandardMaterial({ color: '#ff7238', roughness: 0.5, metalness: 0.2 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.52, 0.16, 16), poleMat);
  base.position.y = 0.08;
  base.castShadow = true;
  g.add(base);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 3.05, 10), poleMat);
  pole.position.y = 1.6;
  pole.castShadow = true;
  g.add(pole);
  const arm = cylinderBetween([0, 2.95, 0], [1.32, 2.98, 0], 0.065, poleMat, 8);
  arm.castShadow = true;
  g.add(arm);
  const brace = cylinderBetween([0, 2.3, 0], [1.05, 2.9, 0], 0.04, poleMat, 8);
  g.add(brace);
  // 篮板贴图
  const boardTex = kit.tex(256, 168, (ctx, w, h) => {
    ctx.fillStyle = '#ffebc6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#d7663e';
    ctx.lineWidth = 14;
    ctx.strokeRect(8, 8, w - 16, h - 16);
    ctx.lineWidth = 9;
    ctx.strokeRect(w * 0.34, h * 0.42, w * 0.32, h * 0.4);
  });
  const board = new THREE.Mesh(
    new THREE.PlaneGeometry(1.75, 1.12),
    new THREE.MeshStandardMaterial({ map: boardTex, roughness: 0.62, side: THREE.DoubleSide }),
  );
  board.position.set(1.36, 2.86, 0);
  board.rotation.y = Math.PI / 2;
  board.castShadow = true;
  g.add(board);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.028, 8, 28), orangeMat);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(1.74, 2.58, 0);
  rim.castShadow = true;
  g.add(rim);
  // 篮网
  const netTex = getNetTex().clone();
  netTex.needsUpdate = true;
  netTex.repeat.set(3, 1);
  const netMat = new THREE.MeshBasicMaterial({ map: netTex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  const net = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.17, 0.5, 16, 1, true), netMat);
  net.position.set(1.74, 2.32, 0);
  g.add(net);
  return g;
}

function makeBasketball() {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color: '#ee7b3c', roughness: 0.8 });
  const seam = new THREE.MeshStandardMaterial({ color: '#6b3018', roughness: 0.8 });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14), mat);
  ball.castShadow = true;
  g.add(ball);
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.243, 0.012, 5, 28), seam);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.243, 0.012, 5, 28), seam);
  ringB.rotation.y = Math.PI / 2;
  g.add(ringA, ringB);
  return g;
}

function makeLantern(glowScale = 1.5, opacity = 0.42) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: '#ff7a3e',
    emissive: '#ff5a24',
    emissiveIntensity: 1.15,
    roughness: 0.55,
  });
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.21, 14, 10), bodyMat);
  body.scale.set(1, 1.16, 1);
  g.add(body);
  const capMat = new THREE.MeshStandardMaterial({ color: '#f2c46a', roughness: 0.45, metalness: 0.35 });
  const capT = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.095, 0.06, 10), capMat);
  capT.position.y = 0.255;
  const capB = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, 0.055, 10), capMat);
  capB.position.y = -0.25;
  g.add(capT, capB);
  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.24, 6), new THREE.MeshStandardMaterial({ color: '#e7653c', roughness: 0.85 }));
  tassel.position.y = -0.4;
  g.add(tassel);
  const glow = addGlow(g, '#ff9a54', 0.21 * 7 * glowScale, 0.21 * 7 * glowScale, opacity, [0, 0, 0]);
  glow.material.fog = false;
  return { group: g, glow, bodyMat };
}

function addLanternString(root, fx, { a, b, count = 9, sag = 1.0, ropeColor = '#54281a', lights = 0, glowScale = 1.4, opacity = 0.4 }) {
  const start = new THREE.Vector3(...a);
  const end = new THREE.Vector3(...b);
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    pts.push(new THREE.Vector3(
      THREE.MathUtils.lerp(start.x, end.x, t),
      THREE.MathUtils.lerp(start.y, end.y, t) - Math.sin(Math.PI * t) * sag,
      THREE.MathUtils.lerp(start.z, end.z, t),
    ));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const rope = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 26, 0.016, 5, false),
    new THREE.MeshStandardMaterial({ color: ropeColor, roughness: 0.85 }),
  );
  root.add(rope);
  const items = [];
  for (let i = 0; i < count; i++) {
    const t = (i + 0.5) / count;
    const p = curve.getPoint(t);
    const pivot = new THREE.Group();
    pivot.position.copy(p);
    const drop = 0.3;
    const lan = makeLantern(glowScale, opacity);
    lan.group.position.y = -drop;
    pivot.add(lan.group);
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.01, 0.01, drop, 5),
      new THREE.MeshStandardMaterial({ color: ropeColor, roughness: 0.9 }),
    );
    cord.position.y = -drop / 2;
    pivot.add(cord);
    root.add(pivot);
    items.push({ pivot, lan, phase: i * 1.3 + t * 2.1 });
    if (lights > 0 && (i === Math.floor(count / 3) || i === Math.floor((count * 2) / 3))) {
      const pl = new THREE.PointLight('#ff9f5c', 20, 17, 2);
      pl.position.set(p.x, p.y - 0.7, p.z);
      root.add(pl);
    }
  }
  fx.updaters.push((time) => {
    for (const it of items) {
      it.pivot.rotation.z = Math.sin(time * 0.9 + it.phase) * 0.055;
      const flick = 0.88 + 0.12 * Math.sin(time * 2.1 + it.phase * 1.7);
      it.lan.glow.material.opacity = opacity * flick;
      it.lan.bodyMat.emissiveIntensity = 0.95 + 0.3 * flick;
    }
  });
}

function addMotes(root, fx, opts = {}) {
  const {
    color = '#ffe6b0',
    count = 42,
    halfX = 16,
    halfZ = 11,
    yMin = 0.4,
    yMax = 5.2,
    size = 0.15,
    rise = 0.12,
    drift = 0.5,
    opacity = 0.72,
    additive = false,
    seed = 1,
  } = opts;
  const rnd = rng(seed);
  const pos = new Float32Array(count * 3);
  const items = [];
  for (let i = 0; i < count; i++) {
    const x0 = (rnd() - 0.5) * halfX * 2;
    const z0 = (rnd() - 0.5) * halfZ * 2;
    const y0 = yMin + rnd() * (yMax - yMin);
    items.push({
      x0, z0, y0,
      phase: rnd() * 6.28,
      speed: 0.4 + rnd() * 0.9,
      swayX: drift * (0.4 + rnd() * 0.9),
      swayZ: drift * (0.4 + rnd() * 0.9),
      rise: rise * (0.5 + rnd()),
    });
    pos[i * 3] = x0;
    pos[i * 3 + 1] = y0;
    pos[i * 3 + 2] = z0;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.PointsMaterial({
    color,
    size,
    map: getMoteTex(),
    transparent: true,
    opacity,
    depthWrite: false,
    sizeAttenuation: true,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    toneMapped: false,
    fog: false,
    alphaTest: 0.02,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.renderOrder = 4;
  root.add(points);
  fx.motes.push((time, dt) => {
    const arr = geo.attributes.position.array;
    for (let i = 0; i < count; i++) {
      const it = items[i];
      it.y0 += it.rise * dt;
      if (it.y0 > yMax) it.y0 = yMin;
      arr[i * 3] = it.x0 + Math.sin(time * it.speed + it.phase) * it.swayX;
      arr[i * 3 + 1] = it.y0 + Math.sin(time * it.speed * 1.7 + it.phase) * 0.16;
      arr[i * 3 + 2] = it.z0 + Math.cos(time * it.speed * 0.8 + it.phase) * it.swayZ;
    }
    geo.attributes.position.needsUpdate = true;
  });
}

function addButterflies(root, fx, spec = []) {
  const wingGeo = new THREE.SphereGeometry(1, 8, 6);
  const items = [];
  const rnd = rng(8821);
  spec.forEach((cfg, idx) => {
    const g = new THREE.Group();
    const color = cfg.color || '#ffd27a';
    const mat = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, toneMapped: true });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.018, 0.16, 5), new THREE.MeshBasicMaterial({ color: '#5a2e1b' }));
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const wings = [];
    for (const s of [-1, 1]) {
      const pivot = new THREE.Group();
      const wing = new THREE.Mesh(wingGeo, mat);
      wing.scale.set(0.13, 0.015, 0.09);
      wing.position.x = s * 0.12;
      pivot.add(wing);
      g.add(pivot);
      wings.push({ pivot, side: s });
    }
    g.scale.setScalar(cfg.scale || 1.4);
    root.add(g);
    items.push({
      g, wings,
      cx: cfg.x, cz: cfg.z, y: cfg.y,
      rx: cfg.rx || 2.2, rz: cfg.rz || 1.4,
      speed: cfg.speed || 0.5, phase: rnd() * 6.28 + idx,
      flap: 9 + rnd() * 4,
    });
  });
  if (!items.length) return;
  fx.updaters.push((time) => {
    for (const it of items) {
      const a = time * it.speed + it.phase;
      it.g.position.set(
        it.cx + Math.sin(a) * it.rx,
        it.y + Math.sin(a * 2.1 + 0.7) * 0.42,
        it.cz + Math.cos(a * 0.8) * it.rz,
      );
      it.g.rotation.y = Math.sin(a) * 0.5;
      const flap = Math.sin(time * it.flap + it.phase) * 0.75 + 0.2;
      for (const w of it.wings) w.pivot.rotation.z = w.side * flap;
    }
  });
}

function makeWarmBuilding(texFn, { width = 3.2, height = 6.5, depth = 3.2, color = '#b96a4d', seed = 1, roof = '#8a4734' }) {
  const rnd = rng(seed * 97 + 13);
  const tex = texFn(256, 512, (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(60,26,15,0.14)';
    for (let i = 0; i < 50; i++) ctx.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 5, 2 + rnd() * 4);
    const cols = 2 + Math.floor(rnd() * 2);
    const rows = 4 + Math.floor(rnd() * 2);
    const cw = (w - 36) / cols;
    const rh = (h - 54) / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = 18 + c * cw + cw * 0.16;
        const y = 26 + r * rh + rh * 0.18;
        const lit = rnd() > 0.42;
        ctx.fillStyle = lit ? (rnd() > 0.5 ? '#ffe2a0' : '#ffc37a') : '#6e3a2e';
        ctx.fillRect(x, y, cw * 0.68, rh * 0.55);
        ctx.strokeStyle = 'rgba(95,44,28,0.6)';
        ctx.lineWidth = 3;
        ctx.strokeRect(x, y, cw * 0.68, rh * 0.55);
        ctx.beginPath();
        ctx.moveTo(x + cw * 0.34, y);
        ctx.lineTo(x + cw * 0.34, y + rh * 0.55);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255,222,170,0.22)';
    ctx.fillRect(0, 0, w, 12);
    ctx.fillStyle = roof;
    ctx.fillRect(0, 0, w, 8);
  });
  const sideMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.92 });
  const roofMat = new THREE.MeshStandardMaterial({ color: roof, roughness: 0.95 });
  const geo = new THREE.BoxGeometry(width, height, depth);
  const mesh = new THREE.Mesh(geo, [sideMat, sideMat, roofMat, roofMat, sideMat, sideMat]);
  mesh.position.y = height / 2;
  return mesh;
}

function addWarmCity(root, kit, rnd, opts = {}) {
  const palette = ['#b7684b', '#c47a55', '#a95d43', '#d18a5d', '#b97556', '#c98258'];
  const configs = opts.configs || [];
  configs.forEach(([x, z, w, h, d, seed, rot = 0]) => {
    const b = makeWarmBuilding(kit.tex, {
      width: w, height: h, depth: d,
      color: palette[seed % palette.length],
      seed,
      roof: seed % 2 ? '#7e4231' : '#8d4c36',
    });
    b.position.set(x, 0, z);
    b.rotation.y = rot;
    root.add(b);
  });
}

function makeFlagPole(color = '#ff9c5a') {
  const g = new THREE.Group();
  const poleMat = new THREE.MeshStandardMaterial({ color: '#f4e2c0', roughness: 0.65 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 1.38, 6), poleMat);
  pole.position.y = 0.69;
  pole.castShadow = true;
  g.add(pole);
  const pivot = new THREE.Group();
  pivot.position.y = 1.32;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.05);
  shape.lineTo(0.52, -0.16);
  shape.lineTo(0, -0.5);
  shape.closePath();
  const flag = new THREE.Mesh(
    new THREE.ShapeGeometry(shape),
    new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide }),
  );
  flag.position.x = 0.02;
  pivot.add(flag);
  g.add(pivot);
  return { group: g, pivot };
}

function makeBrazier(glow = true) {
  const g = new THREE.Group();
  const stone = new THREE.MeshStandardMaterial({ color: '#6f4634', roughness: 0.95 });
  const bronze = new THREE.MeshStandardMaterial({ color: '#4c2d20', roughness: 0.55, metalness: 0.45 });
  const gold = new THREE.MeshStandardMaterial({ color: '#e2ae56', roughness: 0.45, metalness: 0.5 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.44, 1.05, 8), stone);
  base.position.y = 0.525;
  base.castShadow = true;
  g.add(base);
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.04, 6, 14), gold);
  band.rotation.x = Math.PI / 2;
  band.position.y = 0.92;
  g.add(band);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.3, 0.38, 12), bronze);
  bowl.position.y = 1.22;
  bowl.castShadow = true;
  g.add(bowl);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.57, 0.045, 6, 18), gold);
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 1.41;
  g.add(rim);
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: '#ff8536', transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false });
  const flameInnerMat = new THREE.MeshBasicMaterial({ color: '#ffe27a', transparent: true, opacity: 0.95, toneMapped: false, depthWrite: false });
  const f1 = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.85, 7), flameOuterMat);
  f1.position.y = 1.82;
  const f2 = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.52, 6), flameInnerMat);
  f2.position.y = 1.76;
  g.add(f1, f2);
  const glowSprite = glow ? addGlow(g, '#ff9a4e', 3.2, 3.2, 0.5, [0, 1.72, 0]) : null;
  if (glowSprite) glowSprite.material.fog = false;
  return { group: g, flames: [f1, f2], glow: glowSprite };
}

function makeTaiko() {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: '#5f3322', roughness: 0.85 });
  const lacquer = new THREE.MeshStandardMaterial({ color: '#8c3a26', roughness: 0.55 });
  const cream = new THREE.MeshStandardMaterial({ color: '#f0d8b0', roughness: 0.8 });
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.02, 1.12, 24, 1, false), lacquer);
  drum.rotation.x = Math.PI / 2;
  drum.position.y = 1.58;
  drum.castShadow = true;
  g.add(drum);
  // 鼓面（朝向镜头 -z，用带纹样的贴图）
  const skinTex = canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f2ddb8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(126,68,40,0.55)';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.28, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, w * 0.12, 0, Math.PI * 2);
    ctx.stroke();
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(w / 2 + Math.cos(a) * w * 0.2, h / 2 + Math.sin(a) * w * 0.2, w * 0.09, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(126,68,40,0.35)';
      ctx.fill();
    }
  });
  skinTex.needsUpdate = true;
  const headGeo = new THREE.CircleGeometry(0.97, 28);
  const headTexMat = new THREE.MeshStandardMaterial({ map: skinTex, roughness: 0.82 });
  for (const side of [-1, 1]) {
    const head = new THREE.Mesh(headGeo, side > 0 ? cream : headTexMat);
    head.position.set(0, 1.58, side * 0.565);
    head.rotation.y = side > 0 ? 0 : Math.PI;
    g.add(head);
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.045, 6, 26), wood);
    hoop.position.set(0, 1.58, side * 0.56);
    g.add(hoop);
  }
  // 木架
  for (const s of [-1, 1]) {
    const legF = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.16), wood);
    legF.position.set(s * 0.85, 0.55, 0.55);
    legF.rotation.x = 0.16;
    legF.rotation.z = s * 0.12;
    legF.castShadow = true;
    g.add(legF);
    const legB = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.1, 0.16), wood);
    legB.position.set(s * 0.85, 0.55, -0.55);
    legB.rotation.x = -0.16;
    legB.rotation.z = s * 0.12;
    legB.castShadow = true;
    g.add(legB);
  }
  const cross = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.13, 0.18), wood);
  cross.position.y = 0.42;
  g.add(cross);
  return g;
}

/* -------------------------------------------------------------------------- */
/*                                  场景搭建                                   */
/* -------------------------------------------------------------------------- */

function buildFootball(root, kit, fx) {
  const rngLocal = rng(4101);
  const halfW = RULES.arenaHalfW;
  const halfD = RULES.arenaHalfD;
  const th = fx.timeTheme;
  const sun = th ? { ...th.sun, pos: th.sun.pos.slice() } : { pos: [-14, 14, 58], size: 5.4, color: '#fff0c2', halo: '#ffab63' };
  const sky = th
    ? buildSky(root, { ...th.sky, sun })
    : buildSky(root, { top: '#e3844f', mid: '#ffbc76', bottom: '#ffe5b4', sun });
  addClouds(root, fx, rngLocal, th ? th.clouds : ['#ffe2bd', '#ffd2a6', '#ffc795', '#ffe9cd'], 8, 54, [14, 24]);
  addHills(root, rngLocal, th ? th.hills : ['#c8875c', '#b97a54', '#d09c67', '#aa7250', '#c58c5a'], { count: 15, radius: [36, 48], minH: 5, maxH: 10 });

  // 远处暖土 + 塑胶跑道外圈
  const outer = new THREE.Mesh(
    new THREE.PlaneGeometry(190, 190),
    new THREE.MeshStandardMaterial({ color: '#ac5e3c', roughness: 1 }),
  );
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.09;
  outer.receiveShadow = true;
  root.add(outer);

  const surroundTex = kit.tex(1024, 760, drawSoccerSurround);
  const surround = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 44),
    new THREE.MeshStandardMaterial({ map: surroundTex, roughness: 0.96 }),
  );
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -0.045;
  surround.receiveShadow = true;
  root.add(surround);

  const fieldTex = kit.tex(1024, 694, drawSoccerField);
  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(halfW * 2, halfD * 2),
    new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.92, metalness: 0 }),
  );
  field.rotation.x = -Math.PI / 2;
  field.position.y = 0;
  field.receiveShadow = true;
  root.add(field);

  // 球门 x2（北侧面向赛场，南侧供俯视与回头视角）
  const goalN = makeSoccerGoal(kit);
  goalN.position.set(0, 0, halfD + 0.03);
  root.add(goalN);
  const goalS = makeSoccerGoal(kit);
  goalS.position.set(0, 0, -halfD - 0.03);
  goalS.rotation.y = Math.PI;
  root.add(goalS);

  // 角旗
  const flagColors = ['#ffb057', '#ff7c52', '#ffd27a', '#ff9a4e'];
  let fi = 0;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const { group, pivot } = makeFlagPole(flagColors[fi % flagColors.length]);
      group.position.set(sx * (halfW - 0.05), 0, sz * (halfD - 0.05));
      group.rotation.y = sx > 0 ? Math.PI : 0;
      root.add(group);
      const phase = fi * 1.4;
      fx.updaters.push((time) => {
        pivot.rotation.y = Math.sin(time * 2.2 + phase) * 0.22;
      });
      fi++;
    }
  }

  // 北侧看台
  const standMatA = new THREE.MeshStandardMaterial({ color: '#c8764b', roughness: 0.94 });
  const standMatB = new THREE.MeshStandardMaterial({ color: '#b7663f', roughness: 0.94 });
  for (let i = 0; i < 4; i++) {
    const h = 0.55 + i * 0.52;
    const tier = new THREE.Mesh(new THREE.BoxGeometry(31, h, 0.86), i % 2 ? standMatA : standMatB);
    tier.position.set(0, h / 2, 15.0 + i * 0.86);
    tier.castShadow = true;
    tier.receiveShadow = true;
    root.add(tier);
  }
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(32.5, 3.2, 0.7), new THREE.MeshStandardMaterial({ color: '#a85b3d', roughness: 0.94 }));
  backWall.position.set(0, 1.6, 18.6);
  backWall.castShadow = true;
  root.add(backWall);
  // 看台顶棚
  const canopy = new THREE.Mesh(
    new THREE.BoxGeometry(34, 0.16, 4.9),
    new THREE.MeshStandardMaterial({ color: '#f4d7a8', roughness: 0.85 }),
  );
  canopy.position.set(0, 5.05, 16.55);
  canopy.rotation.x = 0.1;
  canopy.castShadow = true;
  root.add(canopy);
  const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(34.2, 0.2, 0.26), new THREE.MeshStandardMaterial({ color: '#d35f3c', roughness: 0.8 }));
  canopyTrim.position.set(0, 4.76, 14.15);
  root.add(canopyTrim);
  const canopyPostMat = new THREE.MeshStandardMaterial({ color: '#6c4029', roughness: 0.8 });
  for (const x of [-16.2, -8.2, 8.2, 16.2]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 4.9, 8), canopyPostMat);
    post.position.set(x, 2.45, 14.3);
    post.castShadow = true;
    root.add(post);
  }
  // 看台上的观众小猫（暖色剪影）
  const crowdColors = ['#ffe0b0', '#ff8f5e', '#f2b45d', '#d05a3d', '#b8a04b', '#fff0d4'];
  const crowdGeo = new THREE.SphereGeometry(0.15, 6, 5);
  const crowdMats = crowdColors.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 }));
  for (let i = 0; i < 52; i++) {
    const tier = Math.floor(rngLocal() * 4);
    const x = (rngLocal() - 0.5) * 28.5;
    const y = 0.55 + tier * 0.52 + 0.16;
    const z = 15.0 + tier * 0.86 + (rngLocal() - 0.5) * 0.2;
    const m = new THREE.Mesh(crowdGeo, crowdMats[i % crowdMats.length]);
    m.position.set(x, y, z);
    m.scale.set(1, 1.25, 0.8);
    root.add(m);
    if (i % 3 === 0) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.11, 4), crowdMats[(i + 1) % crowdMats.length]);
      ear.position.set(x - 0.09, y + 0.18, z);
      root.add(ear);
      const ear2 = ear.clone();
      ear2.position.x = x + 0.09;
      root.add(ear2);
    }
  }
  // 记分牌
  const scoreboard = makeSignBoard(kit.tex, {
    text: 'HAKIMI CUP',
    sub: '暖阳杯 · 1V1 猫猫联赛',
    width: 5.8,
    height: 2.1,
    bg: '#4e2617',
    fg: '#ffe7b8',
    accent: '#ffc168',
    border: '#d6934d',
    emit: 0.16,
    wood: '#5a3220',
  });
  scoreboard.position.set(0, 7.05, 17.95);
  scoreboard.rotation.y = Math.PI;
  root.add(scoreboard);
  for (const x of [-2.3, 2.3]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.1, 0.14), canopyPostMat);
    bar.position.set(x, 6.2, 18.05);
    root.add(bar);
  }

  // 泛光灯塔
  const floodMat = new THREE.MeshStandardMaterial({ color: '#59615f', roughness: 0.55, metalness: 0.4 });
  const lampMat = new THREE.MeshBasicMaterial({ color: '#ffefc6', toneMapped: false });
  for (const sx of [-1, 1]) {
    const g = new THREE.Group();
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.17, 7.4, 8), floodMat);
    pole.position.y = 3.7;
    pole.castShadow = true;
    g.add(pole);
    const bank = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.24), new THREE.MeshStandardMaterial({ color: '#3f3a33', roughness: 0.7 }));
    bank.position.set(0, 7.45, 0.06);
    bank.rotation.x = 0.3;
    g.add(bank);
    for (const lx of [-0.56, 0, 0.56]) {
      for (const ly of [-0.2, 0.2]) {
        const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.16, 12), lampMat);
        lamp.position.set(lx, 7.45 + ly, 0.2);
        lamp.rotation.x = -0.3;
        g.add(lamp);
      }
    }
    const gl = addGlow(g, '#ffe6b0', 2.8, 2.8, 0.34, [0, 7.45, 0.3]);
    gl.material.fog = false;
    g.position.set(sx * 18.4, 0, 14.4);
    root.add(g);
  }

  // 场边广告牌
  const adOpts = [
    { text: '暖阳杯', sub: 'HAKIMI CUP', bg: '#ffe4b5', fg: '#8a3c24', accent: '#c95a38', border: '#c95a38' },
    { text: 'NEKO FC', sub: '猫猫足球俱乐部', bg: '#7d3a26', fg: '#ffe8bf', accent: '#ffc06b', border: '#e0a05a' },
    { text: '喵喵加油', sub: 'GO GO GO', bg: '#e27148', fg: '#fff2d8', accent: '#ffe0a8', border: '#ffe0a8' },
    { text: 'HAKIMI', sub: 'SUNSET PITCH', bg: '#f2c982', fg: '#5d2a19', accent: '#9c4a2c', border: '#8f4529' },
  ];
  let ai = 0;
  for (const x of [-9.6, 9.6]) {
    const ad = makeSignBoard(kit.tex, { ...adOpts[ai++ % adOpts.length], width: 6.2, height: 0.72, mainFrac: 0.55, subFrac: 0.24, radius: 0.16, backing: true, wood: '#7c4a2e' });
    ad.position.set(x, 0.42, halfD + 2.25);
    ad.rotation.y = Math.PI;
    root.add(ad);
  }
  for (const sx of [-1, 1]) {
    for (const z of [-4.4, 4.4]) {
      const ad = makeSignBoard(kit.tex, { ...adOpts[ai++ % adOpts.length], width: 7.6, height: 0.72, mainFrac: 0.55, subFrac: 0.24, radius: 0.16, backing: true, wood: '#7c4a2e' });
      ad.position.set(sx * 15.35, 0.42, z);
      ad.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      root.add(ad);
    }
  }

  // 替补席 / 长椅
  function makeBench() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#b47243', roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: '#5a3524', roughness: 0.75 });
    for (let i = 0; i < 3; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.07, 0.15), wood);
      slat.position.set(0, 0.46, -0.18 + i * 0.18);
      slat.castShadow = true;
      g.add(slat);
    }
    for (let i = 0; i < 2; i++) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.14, 0.06), wood);
      rail.position.set(0, 0.72 + i * 0.2, -0.3);
      rail.rotation.x = -0.12;
      rail.castShadow = true;
      g.add(rail);
    }
    for (const sx of [-0.76, 0.76]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.48, 0.42), dark);
      leg.position.set(sx, 0.24, -0.04);
      leg.castShadow = true;
      g.add(leg);
    }
    return g;
  }
  const benchE = makeBench();
  benchE.position.set(16.5, 0, -1.8);
  benchE.rotation.y = -Math.PI / 2;
  root.add(benchE);
  const benchW = makeBench();
  benchW.position.set(-16.5, 0, 1.8);
  benchW.rotation.y = Math.PI / 2;
  root.add(benchW);

  // 足球道具
  const ballTexFn = (w2, h2, draw) => kit.tex(w2, h2, draw);
  for (const [x, z, rot] of [[-15.0, 5.4, 0.4], [15.2, -5.6, 1.4], [-14.6, -5.2, 2.2]]) {
    const ball = makeSoccerBall(ballTexFn);
    ball.position.set(x, 0.27, z);
    ball.rotation.y = rot;
    ball.castShadow = true;
    root.add(ball);
  }
  // 训练锥桶
  const coneMat = new THREE.MeshStandardMaterial({ color: '#ff8a45', roughness: 0.7 });
  for (const [x, z] of [[-13.35, 9.15], [13.35, 9.15], [-13.35, -9.15], [13.35, -9.15], [-13.3, 0.2], [13.3, 0.2]]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 10), coneMat);
    cone.position.set(x, 0.21, z);
    cone.castShadow = true;
    root.add(cone);
  }

  // 南侧围挡与绿树（回头视角 & 准备镜头）
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(32, 1.5, 0.45), new THREE.MeshStandardMaterial({ color: '#a9583b', roughness: 0.92 }));
  southWall.position.set(0, 0.75, -14.8);
  southWall.castShadow = true;
  root.add(southWall);
  const southCap = new THREE.Mesh(new THREE.BoxGeometry(32.4, 0.14, 0.62), new THREE.MeshStandardMaterial({ color: '#f0cf9f', roughness: 0.85 }));
  southCap.position.set(0, 1.55, -14.8);
  root.add(southCap);
  const southBanner = makeSignBoard(kit.tex, { text: '暖阳球场', sub: 'SUNSET PITCH · 1V1', width: 6.6, height: 1.1, bg: '#6b3422', fg: '#ffe6b6', accent: '#ffc166', border: '#d89b57', wood: '#5a2d1c' });
  southBanner.position.set(0, 2.55, -14.65);
  root.add(southBanner);
  for (const x of [-3.6, 3.6]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.6, 0.14), canopyPostMat);
    p.position.set(x, 1.75, -14.75);
    root.add(p);
  }

  // 四周的暖色树木
  const treePalette = ['#d7a23f', '#c48632', '#e0b24e', '#b9762e', '#cf9139'];
  const treeSpots = [
    [-21.5, 10.5, 2.2, 0], [21.5, 10.5, 2.1, 1], [-22.2, -8.5, 2.4, 2], [22.0, -8.2, 2.3, 3],
    [-17.5, 13.5, 1.9, 4], [17.5, 13.8, 1.8, 5], [-9.0, -17.4, 2.4, 6], [9.5, -17.2, 2.5, 7],
    [-16.2, -15.0, 2.1, 8], [16.4, -15.2, 2.0, 9], [-24.5, 1.2, 2.6, 10], [24.5, -0.5, 2.5, 11],
  ];
  treeSpots.forEach(([x, z, s, seed]) => {
    const t = makeStylizedTree(s, { palette: treePalette, trunk: '#74462b' });
    t.position.set(x, 0, z);
    t.rotation.y = seed * 1.3;
    root.add(t);
  });

  // 彩旗
  const bunting1 = makeBunting({ a: [-15.6, 4.75, 13.9], b: [15.6, 4.75, 13.9], colors: ['#ffe6b8', '#ff9c5c', '#ffc56b', '#d95c3e'], count: 20, sag: 1.05 });
  root.add(bunting1.group);
  fx.buntings.push(bunting1);
  const bunting2 = makeBunting({ a: [-14.6, 4.4, -12.6], b: [14.6, 4.4, -12.6], colors: ['#ffc56b', '#ffe6b8', '#ff8e57', '#e86a45'], count: 18, sag: 0.95 });
  root.add(bunting2.group);
  fx.buntings.push(bunting2);
  for (const sx of [-1, 1]) {
    const bp = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 4.7, 8), canopyPostMat);
    bp.position.set(sx * 14.7, 2.35, -12.6);
    bp.castShadow = true;
    root.add(bp);
  }

  const footballLights = {
    sky: '#ffd8a6',
    ground: '#683923',
    hemi: 1.08,
    key: '#ffe1b0',
    keyI: 2.2,
    keyPos: [-8, 12.5, 7],
    rim: '#ff9a5e',
    rimI: 0.7,
    fill: '#ffc088',
    fillI: 0.72,
    point: '#ffe2b4',
    pointI: 58,
    pointPos: [0.4, 7.6, -1.0],
  };
  fx.lights = addWarmLights(root, th ? { ...footballLights, ...th.lights, keyPos: th.keyPos } : footballLights);
  addMotes(root, fx, { color: '#ffe7b6', count: 44, halfX: 16, halfZ: 11, yMin: 0.5, yMax: 5.4, size: 0.15, rise: 0.09, drift: 0.55, opacity: 0.62, seed: 121 });
  addMotes(root, fx, { color: '#ffc87a', count: 26, halfX: 15, halfZ: 10, yMin: 0.8, yMax: 4.5, size: 0.12, rise: 0.06, drift: 0.4, opacity: 0.5, seed: 122 });

  return { field, sky, fog: th ? { ...th.fog } : { color: '#f2bd82', near: 32, far: 96 } };
}

function buildBasketball(root, kit, fx) {
  const rngLocal = rng(5202);
  const halfW = RULES.arenaHalfW;
  const halfD = RULES.arenaHalfD;
  const th = fx.timeTheme;
  const sun = th ? { ...th.sun, pos: th.sun.pos.slice() } : { pos: [15, 12.5, 57], size: 5.8, color: '#fff0c4', halo: '#ffa662' };
  const sky = th
    ? buildSky(root, { ...th.sky, sun })
    : buildSky(root, { top: '#dd7653', mid: '#ffaf6c', bottom: '#ffe1ad', sun });
  addClouds(root, fx, rngLocal, th ? th.clouds : ['#ffd9b4', '#ffc9a2', '#ffe7ca', '#ffbf96'], 8, 54, [14, 24]);
  addHills(root, rngLocal, th ? th.hills : ['#c5845b', '#b5754f', '#d29968', '#a86a4a', '#c48a5c'], { count: 14, radius: [38, 48], minH: 4, maxH: 8 });

  // 远景暖色街区
  addWarmCity(root, kit, rngLocal, {
    configs: [
      [-20.5, 22.5, 4.6, 7.4, 4.0, 1], [-14.8, 23.5, 3.8, 5.8, 3.6, 2], [-9.5, 24.5, 4.4, 8.6, 4.0, 3],
      [9.8, 24.2, 4.2, 6.8, 3.8, 4], [15.6, 23.2, 4.5, 8.8, 4.0, 5], [21.2, 22.2, 3.8, 6.4, 3.8, 6],
      [-21.5, -20.5, 4.8, 7.0, 4.0, 7], [-14.5, -22.0, 4.0, 5.4, 3.6, 8], [14.5, -21.5, 4.2, 6.6, 3.8, 9],
      [21.0, -20.0, 4.4, 8.2, 4.0, 10], [-25.5, 2.5, 4.0, 5.2, 6.0, 11, Math.PI / 2], [25.5, -2.0, 4.0, 6.0, 6.0, 12, -Math.PI / 2],
    ],
  });
  // 屋顶水塔
  {
    const wt = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#8a5136', roughness: 0.9 });
    const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 2.0, 14), wood);
    tank.position.y = 9.6;
    tank.castShadow = false;
    wt.add(tank);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.3, 0.9, 14), new THREE.MeshStandardMaterial({ color: '#6d3a28', roughness: 0.9 }));
    roof.position.y = 11.05;
    wt.add(roof);
    for (const [lx, lz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.8, 0.1), wood);
      leg.position.set(lx, 7.8, lz);
      wt.add(leg);
    }
    wt.position.set(11.8, 0, 25.0);
    root.add(wt);
  }

  const outer = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), new THREE.MeshStandardMaterial({ color: '#8a4d35', roughness: 1 }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.09;
  outer.receiveShadow = true;
  root.add(outer);

  // 外围水泥地
  const surroundTex = kit.tex(512, 512, (ctx, w, h) => {
    const rnd = rng(5591);
    ctx.fillStyle = '#9c5b3e';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,202,140,0.08)' : 'rgba(66,28,16,0.14)';
      ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.4, 1 + rnd() * 2);
    }
    for (let i = 0; i < 6; i++) {
      ctx.strokeStyle = 'rgba(72,32,18,0.28)';
      ctx.lineWidth = 2;
      let x = rnd() * w;
      let y = rnd() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let k = 0; k < 5; k++) {
        x += (rnd() - 0.5) * 80;
        y += (rnd() - 0.5) * 70;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }, [4, 3]);
  const surround = new THREE.Mesh(new THREE.PlaneGeometry(64, 48), new THREE.MeshStandardMaterial({ map: surroundTex, roughness: 0.95 }));
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -0.045;
  surround.receiveShadow = true;
  root.add(surround);

  const fieldTex = kit.tex(1024, 694, drawBasketballCourt);
  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(halfW * 2, halfD * 2),
    new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.86, metalness: 0.02 }),
  );
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  root.add(field);

  // 场地压边
  const trimMat = new THREE.MeshStandardMaterial({ color: '#703823', roughness: 0.85 });
  for (const z of [-halfD - 0.07, halfD + 0.07]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.35, 0.12, 0.18), trimMat);
    b.position.set(0, 0.045, z);
    b.receiveShadow = true;
    root.add(b);
  }
  for (const x of [-halfW - 0.07, halfW + 0.07]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, halfD * 2 + 0.35), trimMat);
    b.position.set(x, 0.045, 0);
    b.receiveShadow = true;
    root.add(b);
  }

  // 左右两个篮球架
  const hoopR = makeBasketballHoop(kit);
  hoopR.position.set(14.45, 0, 0);
  hoopR.rotation.y = Math.PI;
  root.add(hoopR);
  const hoopL = makeBasketballHoop(kit);
  hoopL.position.set(-14.45, 0, 0);
  root.add(hoopL);

  // 北侧涂鸦墙
  const wall = new THREE.Mesh(new THREE.BoxGeometry(30.5, 3.35, 0.6), new THREE.MeshStandardMaterial({ color: '#c4724f', roughness: 0.93 }));
  wall.position.set(0, 1.675, 15.25);
  wall.castShadow = true;
  wall.receiveShadow = true;
  root.add(wall);
  const wallCap = new THREE.Mesh(new THREE.BoxGeometry(31.1, 0.22, 0.86), new THREE.MeshStandardMaterial({ color: '#f2d2a4', roughness: 0.86 }));
  wallCap.position.set(0, 3.44, 15.25);
  wallCap.castShadow = true;
  root.add(wallCap);
  const wallBase = new THREE.Mesh(new THREE.BoxGeometry(30.6, 0.42, 0.68), new THREE.MeshStandardMaterial({ color: '#8a4a33', roughness: 0.92 }));
  wallBase.position.set(0, 0.21, 15.24);
  root.add(wallBase);
  const muralTex = kit.tex(1024, 256, drawMural);
  const mural = new THREE.Mesh(new THREE.PlaneGeometry(26.5, 2.65), new THREE.MeshStandardMaterial({ map: muralTex, roughness: 0.9 }));
  mural.position.set(0, 1.86, 14.93);
  mural.rotation.y = Math.PI;
  root.add(mural);

  // 墙上的暖光壁灯
  for (const x of [-9.4, 0, 9.4]) {
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffe9b8', toneMapped: false }));
    bulb.position.set(x, 3.15, 14.82);
    root.add(bulb);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 10), new THREE.MeshStandardMaterial({ color: '#7a412b', roughness: 0.7 }));
    shade.position.set(x, 3.32, 14.82);
    root.add(shade);
    const gl = addGlow(root, '#ffc47a', 1.9, 1.9, 0.42, [x, 3.12, 14.78]);
    gl.material.fog = false;
  }

  // 记分牌
  const poleMat = new THREE.MeshStandardMaterial({ color: '#5b3424', roughness: 0.65, metalness: 0.25 });
  const sbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 5.2, 8), poleMat);
  sbPole.position.set(7.8, 2.6, 13.85);
  sbPole.castShadow = true;
  root.add(sbPole);
  const sb = makeSignBoard(kit.tex, { text: 'HOME 21 : 18 AWAY', sub: 'SUNSET COURT', width: 3.5, height: 1.5, bg: '#51281b', fg: '#ffe8b8', accent: '#ffc266', border: '#d89650', emit: 0.18, wood: '#4e2a1c' });
  sb.position.set(7.8, 4.55, 13.95);
  sb.rotation.y = Math.PI;
  root.add(sb);

  // 暖色长椅和盆栽
  function makeParkBench() {
    const g = new THREE.Group();
    const wood = new THREE.MeshStandardMaterial({ color: '#c1814d', roughness: 0.85 });
    const iron = new THREE.MeshStandardMaterial({ color: '#543327', roughness: 0.65, metalness: 0.35 });
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.065, 0.12), wood);
      slat.position.set(0, 0.46, -0.17 + i * 0.115);
      slat.castShadow = true;
      g.add(slat);
    }
    for (let i = 0; i < 2; i++) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.13, 0.055), wood);
      rail.position.set(0, 0.68 + i * 0.2, -0.3);
      rail.rotation.x = -0.15;
      rail.castShadow = true;
      g.add(rail);
    }
    for (const sx of [-0.85, 0.85]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.46, 0.45), iron);
      frame.position.set(sx, 0.23, -0.02);
      frame.castShadow = true;
      g.add(frame);
      const backPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.08), iron);
      backPost.position.set(sx, 0.72, -0.3);
      backPost.rotation.x = -0.12;
      g.add(backPost);
    }
    return g;
  }
  const bench1 = makeParkBench();
  bench1.position.set(-9.2, 0, 13.35);
  root.add(bench1);
  const bench2 = makeParkBench();
  bench2.position.set(-10.5, 0, -13.8);
  bench2.rotation.y = Math.PI;
  root.add(bench2);
  const bench3 = makeParkBench();
  bench3.position.set(11.5, 0, -13.8);
  bench3.rotation.y = Math.PI;
  root.add(bench3);

  // 陶盆植物
  function makePlanter(scale = 1) {
    const g = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.5, 9), new THREE.MeshStandardMaterial({ color: '#c26a44', roughness: 0.9 }));
    pot.position.y = 0.25;
    pot.castShadow = true;
    g.add(pot);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.045, 6, 14), new THREE.MeshStandardMaterial({ color: '#d98357', roughness: 0.9 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.5;
    g.add(rim);
    const leafGeo = new THREE.IcosahedronGeometry(1, 1);
    const leafMats = ['#8c8c3f', '#a59d48', '#7f8136'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.92, flatShading: true }));
    for (let i = 0; i < 5; i++) {
      const leaf = new THREE.Mesh(leafGeo, leafMats[i % 3]);
      const a = (i / 5) * Math.PI * 2;
      leaf.position.set(Math.cos(a) * 0.17, 0.68 + (i % 2) * 0.16, Math.sin(a) * 0.15);
      leaf.scale.set(0.22, 0.3, 0.22);
      leaf.castShadow = true;
      g.add(leaf);
    }
    g.scale.setScalar(scale);
    return g;
  }
  const plant1 = makePlanter(1.05);
  plant1.position.set(-12.8, 0, 13.35);
  root.add(plant1);
  const plant2 = makePlanter(1.2);
  plant2.position.set(12.9, 0, 13.3);
  root.add(plant2);
  const plant3 = makePlanter(1.0);
  plant3.position.set(4.9, 0, 13.45);
  root.add(plant3);

  // 彩旗
  const bunting1 = makeBunting({ a: [-14.6, 4.85, 12.4], b: [14.6, 4.85, 12.4], colors: ['#ffe5b4', '#ff9c5a', '#ffc266', '#d95b3e', '#b3a44c'], count: 21, sag: 1.15 });
  root.add(bunting1.group);
  fx.buntings.push(bunting1);
  const bunting2 = makeBunting({ a: [-14.2, 4.4, 10.6], b: [14.2, 4.4, 10.6], colors: ['#ffc266', '#ffe5b4', '#ee7045', '#ffd797'], count: 18, sag: 0.95 });
  root.add(bunting2.group);
  fx.buntings.push(bunting2);
  const bunting3 = makeBunting({ a: [-13.6, 4.3, -12.2], b: [13.6, 4.3, -12.2], colors: ['#ffe5b4', '#ff9c5a', '#ffc266', '#d95b3e'], count: 18, sag: 1.0 });
  root.add(bunting3.group);
  fx.buntings.push(bunting3);
  for (const [x, z, h] of [[-14.9, 12.4, 5.0], [14.9, 12.4, 5.0], [-14.0, -12.2, 4.6], [14.0, -12.2, 4.6]]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.1, h, 8), poleMat);
    p.position.set(x, h / 2, z);
    p.castShadow = true;
    root.add(p);
  }

  // 街角路灯
  function makeStreetLampWarm() {
    const g = new THREE.Group();
    const dark = new THREE.MeshStandardMaterial({ color: '#4c3024', roughness: 0.6, metalness: 0.35 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.095, 3.7, 8), dark);
    pole.position.y = 1.85;
    pole.castShadow = true;
    g.add(pole);
    const arm = cylinderBetween([0, 3.62, 0], [0.62, 3.86, 0], 0.045, dark, 8);
    g.add(arm);
    const shade = new THREE.Mesh(new THREE.ConeGeometry(0.26, 0.24, 10, 1, true), new THREE.MeshStandardMaterial({ color: '#8a4a31', roughness: 0.7, side: THREE.DoubleSide }));
    shade.position.set(0.66, 3.78, 0);
    g.add(shade);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 10), new THREE.MeshBasicMaterial({ color: '#ffe8b4', toneMapped: false }));
    bulb.position.set(0.66, 3.66, 0);
    g.add(bulb);
    const gl = addGlow(g, '#ffc47c', 2.4, 2.4, 0.4, [0.66, 3.62, 0]);
    gl.material.fog = false;
    return g;
  }
  const lamp1 = makeStreetLampWarm();
  lamp1.position.set(-13.6, 0, 10.2);
  lamp1.rotation.y = -0.65;
  root.add(lamp1);
  const lamp2 = makeStreetLampWarm();
  lamp2.position.set(13.6, 0, 10.2);
  lamp2.rotation.y = Math.PI + 0.65;
  root.add(lamp2);

  // 篮球道具
  for (const [x, z, ry] of [[-15.3, 5.2, 0.3], [15.6, -4.8, 1.2], [-14.1, 9.8, 2.0], [14.4, 8.9, 0.8]]) {
    const ball = makeBasketball();
    ball.position.set(x, 0.24, z);
    ball.rotation.y = ry;
    root.add(ball);
  }
  // 锥桶
  const coneMat = new THREE.MeshStandardMaterial({ color: '#ff8442', roughness: 0.75 });
  const coneStripeMat = new THREE.MeshStandardMaterial({ color: '#ffe7bd', roughness: 0.75 });
  for (const [x, z] of [[-13.45, 9.25], [13.45, 9.25], [-13.45, -9.25], [13.45, -9.25]]) {
    const cone = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.5, 10), coneMat);
    cone.position.set(x, 0.25, z);
    cone.castShadow = true;
    root.add(cone);
    const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.115, 0.14, 0.09, 10), coneStripeMat);
    stripe.position.set(x, 0.26, z);
    root.add(stripe);
  }

  // 南侧围挡
  const southWall = new THREE.Mesh(new THREE.BoxGeometry(31, 2.35, 0.55), new THREE.MeshStandardMaterial({ color: '#b26244', roughness: 0.93 }));
  southWall.position.set(0, 1.175, -15.2);
  southWall.castShadow = true;
  root.add(southWall);
  const southCap = new THREE.Mesh(new THREE.BoxGeometry(31.4, 0.18, 0.78), new THREE.MeshStandardMaterial({ color: '#f0cd9c', roughness: 0.86 }));
  southCap.position.set(0, 2.44, -15.2);
  root.add(southCap);
  const southTex = kit.tex(1024, 160, drawSouthWall);
  const southMural = new THREE.Mesh(new THREE.PlaneGeometry(26, 1.95), new THREE.MeshStandardMaterial({ map: southTex, roughness: 0.92 }));
  southMural.position.set(0, 1.25, -14.91);
  root.add(southMural);
  const southSign = makeSignBoard(kit.tex, { text: '猫街球场', sub: 'SUNSET COURT', width: 5.2, height: 1.2, bg: '#58291a', fg: '#ffe6b5', accent: '#ffc069', border: '#d79854', wood: '#4d281b' });
  southSign.position.set(0, 3.55, -14.85);
  root.add(southSign);
  for (const x of [-2.8, 2.8]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.7, 0.13), poleMat);
    p.position.set(x, 2.75, -14.95);
    root.add(p);
  }

  // 东西两侧矮墙
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.6, 23), new THREE.MeshStandardMaterial({ color: '#aa5f43', roughness: 0.94 }));
    side.position.set(sx * 17.4, 0.8, 0);
    side.castShadow = true;
    root.add(side);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 23.2), new THREE.MeshStandardMaterial({ color: '#efcf9f', roughness: 0.86 }));
    cap.position.set(sx * 17.4, 1.68, 0);
    root.add(cap);
  }

  // 树木
  const treePalette = ['#a7a147', '#bfa64e', '#d19540', '#8f9440', '#c99e4a'];
  const treeSpots = [
    [-20.8, 11.5, 2.3, 0], [20.8, 11.0, 2.4, 1], [-20.5, -10.5, 2.2, 2], [20.7, -10.8, 2.3, 3],
    [-16.4, 13.4, 1.8, 4], [16.4, 13.2, 1.8, 5], [-10.5, 17.2, 2.1, 6], [10.5, 17.0, 2.2, 7],
    [-12.8, -17.6, 2.2, 8], [12.6, -17.4, 2.3, 9], [-23.2, 1.0, 2.5, 10], [23.0, 0.2, 2.6, 11],
  ];
  treeSpots.forEach(([x, z, s, seed]) => {
    const t = makeStylizedTree(s, { palette: treePalette, trunk: '#75492d' });
    t.position.set(x, 0, z);
    t.rotation.y = seed * 1.4;
    root.add(t);
  });
  // 盆栽向日葵
  for (const [x, z, s, ry] of [[-11.5, 13.75, 1.0, Math.PI], [13.7, 13.6, 1.05, Math.PI], [10.2, 14.0, 0.95, Math.PI + 0.3], [-5.8, 13.6, 0.9, Math.PI - 0.2]]) {
    const sf = makeSunflower(s);
    sf.position.set(x, 0, z);
    sf.rotation.y = ry;
    root.add(sf);
    // 向日葵会随风轻摆，技能冲击时摆动幅度加大。
    fx.swayers.push({ obj: sf, phase: x * 0.61 + z * 0.43, rotX: 0, rotZ: 0 });
  }

  const basketballLights = {
    sky: '#ffd4a0',
    ground: '#683820',
    hemi: 1.08,
    key: '#ffe0ac',
    keyI: 2.2,
    keyPos: [9, 12.5, 7],
    rim: '#ff955a',
    rimI: 0.72,
    fill: '#ffbd88',
    fillI: 0.74,
    point: '#ffe2b6',
    pointI: 58,
    pointPos: [-0.3, 7.6, -1.0],
  };
  fx.lights = addWarmLights(root, th ? { ...basketballLights, ...th.lights, keyPos: th.keyPos } : basketballLights);
  addMotes(root, fx, { color: '#ffe8bb', count: 42, halfX: 16, halfZ: 11, yMin: 0.5, yMax: 5.0, size: 0.14, rise: 0.08, drift: 0.5, opacity: 0.58, seed: 221 });
  addMotes(root, fx, { color: '#ffc77a', count: 24, halfX: 15, halfZ: 10, yMin: 0.8, yMax: 4.2, size: 0.11, rise: 0.06, drift: 0.4, opacity: 0.48, seed: 222 });

  return { field, sky, fog: th ? { ...th.fog } : { color: '#f0ba8b', near: 33, far: 96 } };
}

function buildGrass(root, kit, fx) {
  const rngLocal = rng(6303);
  const halfW = RULES.arenaHalfW;
  const halfD = RULES.arenaHalfD;
  const th = fx.timeTheme;
  const sun = th ? { ...th.sun, pos: th.sun.pos.slice() } : { pos: [-7, 10.5, 54], size: 6.4, color: '#fff0c2', halo: '#ffb078' };
  const sky = th
    ? buildSky(root, { ...th.sky, sun })
    : buildSky(root, { top: '#eb9a72', mid: '#ffc692', bottom: '#ffeac5', sun });
  addClouds(root, fx, rngLocal, th ? th.clouds : ['#ffe7cc', '#ffd4b0', '#ffc49e', '#fff0dc'], 10, 52, [12, 24]);
  addHills(root, rngLocal, th ? th.hills : ['#bca155', '#cda85f', '#ab8f4c', '#d59e6b', '#bc825b', '#c89661'], { count: 16, radius: [31, 47], minH: 5, maxH: 12 });

  const outer = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: '#9a8b45', roughness: 1 }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.09;
  outer.receiveShadow = true;
  root.add(outer);

  const surroundTex = kit.tex(512, 512, drawMeadowSurround, [5, 4]);
  const surround = new THREE.Mesh(new THREE.PlaneGeometry(70, 56), new THREE.MeshStandardMaterial({ map: surroundTex, roughness: 1 }));
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -0.045;
  surround.receiveShadow = true;
  root.add(surround);

  const fieldTex = kit.tex(1024, 694, drawMeadow);
  const field = new THREE.Mesh(new THREE.PlaneGeometry(halfW * 2, halfD * 2), new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.98 }));
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  root.add(field);

  // 远山上的小树剪影
  for (const [x, z, s] of [[-22, 25, 1.6], [19, 27, 1.8], [-27, -14, 1.8], [25, -19, 1.7], [0, 30, 1.5]]) {
    const t = makeStylizedTree(s, { palette: ['#b88a43', '#c99a4d', '#ad7a3a'] });
    t.position.set(x, 0.4, z);
    root.add(t);
  }

  // 木栅栏（四周围合）
  const woodMat = new THREE.MeshStandardMaterial({ color: '#95603a', roughness: 0.92 });
  const woodLight = new THREE.MeshStandardMaterial({ color: '#ad7448', roughness: 0.92 });
  const fenceX = halfW + 3.4;
  const fenceZ = halfD + 4.4;
  const railHeights = [0.52, 0.94];
  for (const z of [-fenceZ, fenceZ]) {
    for (let x = -fenceX; x <= fenceX + 0.01; x += 2.35) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.17, 1.28 + rngLocal() * 0.08, 0.17), woodMat);
      post.position.set(x, 0.64, z);
      post.rotation.z = (rngLocal() - 0.5) * 0.05;
      post.castShadow = true;
      root.add(post);
    }
    for (const y of railHeights) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(fenceX * 2 + 0.4, 0.14, 0.09), woodLight);
      rail.position.set(0, y, z + 0.06);
      rail.castShadow = true;
      root.add(rail);
    }
  }
  for (const x of [-fenceX, fenceX]) {
    for (let z = -fenceZ + 2.2; z < fenceZ - 1; z += 2.35) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.17, 1.28 + rngLocal() * 0.08, 0.17), woodMat);
      post.position.set(x, 0.64, z);
      post.castShadow = true;
      root.add(post);
    }
    for (const y of railHeights) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.14, fenceZ * 2 + 0.3), woodLight);
      rail.position.set(x + (x > 0 ? 0.06 : -0.06), y, 0);
      rail.castShadow = true;
      root.add(rail);
    }
  }

  // 大金橡树与秋千
  const oak = makeStylizedTree(3.25, {
    palette: ['#d78e37', '#c9742d', '#e3a647', '#b96529', '#d9983f', '#e6b156'],
    trunk: '#6f4429',
  });
  oak.position.set(8.8, 0, 15.0);
  oak.rotation.y = 0.5;
  root.add(oak);
  // 伸出的枝干与秋千
  const branchMat = new THREE.MeshStandardMaterial({ color: '#6f4429', roughness: 0.95 });
  const branch = cylinderBetween([8.4, 4.4, 14.4], [6.9, 3.55, 12.0], 0.13, branchMat, 7);
  branch.castShadow = true;
  root.add(branch);
  const swingPivot = new THREE.Group();
  swingPivot.position.set(6.85, 3.5, 12.0);
  const ropeMat = new THREE.MeshStandardMaterial({ color: '#e7cda0', roughness: 0.9 });
  for (const s of [-0.42, 0.42]) {
    const rope = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 2.8, 5), ropeMat);
    rope.position.set(s, -1.4, 0);
    swingPivot.add(rope);
  }
  const seat = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 0.28), new THREE.MeshStandardMaterial({ color: '#b77945', roughness: 0.86 }));
  seat.position.set(0, -2.8, 0);
  seat.castShadow = true;
  swingPivot.add(seat);
  root.add(swingPivot);

  const tree2 = makeStylizedTree(2.5, { palette: ['#b3a146', '#c9ae4f', '#d0953f', '#9d9440'], trunk: '#725038' });
  tree2.position.set(-10.4, 0, 15.8);
  tree2.rotation.y = 2.1;
  root.add(tree2);
  const tree3 = makeStylizedTree(2.7, { palette: ['#c98d3a', '#deaa4c', '#b4742f', '#d29b41'], trunk: '#6d4830' });
  tree3.position.set(-12.6, 0, -14.6);
  tree3.rotation.y = 4.2;
  root.add(tree3);
  const tree4 = makeStylizedTree(2.45, { palette: ['#a79c44', '#bfa94c', '#d19b41', '#929440'], trunk: '#6f4b32' });
  tree4.position.set(11.6, 0, -14.4);
  tree4.rotation.y = 1.2;
  root.add(tree4);

  // 北侧远处的谷仓
  function makeBarn() {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#b65239', roughness: 0.94 });
    const roofMat = new THREE.MeshStandardMaterial({ color: '#7c3829', roughness: 0.94 });
    const cream = new THREE.MeshStandardMaterial({ color: '#f2d8ae', roughness: 0.9 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(5.6, 3.2, 4.2), bodyMat);
    body.position.y = 1.6;
    body.castShadow = true;
    g.add(body);
    const shape = new THREE.Shape();
    shape.moveTo(-3.1, 0);
    shape.lineTo(3.1, 0);
    shape.lineTo(3.1, 0.3);
    shape.lineTo(0, 2.1);
    shape.lineTo(-3.1, 0.3);
    shape.closePath();
    const roofGeo = new THREE.ExtrudeGeometry(shape, { depth: 4.8, bevelEnabled: false });
    roofGeo.translate(0, 0, -2.4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.position.y = 3.15;
    roof.castShadow = true;
    g.add(roof);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 2.1), new THREE.MeshStandardMaterial({ color: '#e8c79a', roughness: 0.9 }));
    door.position.set(0, 1.06, 2.11);
    g.add(door);
    for (const s of [-1, 1]) {
      const trim = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.1, 0.06), roofMat);
      trim.position.set(s * 0.82, 1.06, 2.14);
      g.add(trim);
      const cross = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.6, 0.06), roofMat);
      cross.position.set(s * 0.82, 1.06, 2.15);
      cross.rotation.z = s * 0.68;
      g.add(cross);
    }
    const band = new THREE.Mesh(new THREE.BoxGeometry(5.68, 0.18, 4.28), cream);
    band.position.y = 2.95;
    g.add(band);
    // 筒仓
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.75, 4.4, 12), new THREE.MeshStandardMaterial({ color: '#ead0a5', roughness: 0.9 }));
    silo.position.set(3.7, 2.2, -0.3);
    g.add(silo);
    const siloRoof = new THREE.Mesh(new THREE.ConeGeometry(0.85, 0.85, 12), roofMat);
    siloRoof.position.set(3.7, 4.8, -0.3);
    g.add(siloRoof);
    return g;
  }
  const barn = makeBarn();
  barn.position.set(-18.2, 0, 26.5);
  barn.rotation.y = 0.12;
  root.add(barn);

  // 南侧风车
  const windmill = new THREE.Group();
  {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.5, 5.6, 8), new THREE.MeshStandardMaterial({ color: '#eccfa4', roughness: 0.92 }));
    tower.position.y = 2.8;
    tower.castShadow = true;
    windmill.add(tower);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.5, 8), new THREE.MeshStandardMaterial({ color: '#a64e37', roughness: 0.92 }));
    roof.position.y = 6.3;
    windmill.add(roof);
    const door = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 1.25), new THREE.MeshStandardMaterial({ color: '#73452b', roughness: 0.9 }));
    door.position.set(0, 0.72, 1.46);
    door.rotation.x = -0.14;
    windmill.add(door);
    for (const [y, wz] of [[2.8, 1.25], [4.3, 1.02]]) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.48), new THREE.MeshStandardMaterial({ color: '#6d3d26', roughness: 0.85 }));
      win.position.set(0, y, wz);
      windmill.add(win);
    }
    const hub = new THREE.Group();
    hub.position.set(0, 4.85, 1.3);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.5, 8), new THREE.MeshStandardMaterial({ color: '#67412b', roughness: 0.85 }));
    axle.rotation.x = Math.PI / 2;
    hub.add(axle);
    const bladeMat = new THREE.MeshStandardMaterial({ color: '#f2dcb2', roughness: 0.88 });
    const sparMat = new THREE.MeshStandardMaterial({ color: '#7d4d30', roughness: 0.88 });
    for (let i = 0; i < 4; i++) {
      const b = new THREE.Group();
      b.rotation.z = (i / 4) * Math.PI * 2;
      const spar = new THREE.Mesh(new THREE.BoxGeometry(0.13, 3.9, 0.1), sparMat);
      spar.position.y = 1.95;
      b.add(spar);
      const sail = new THREE.Mesh(new THREE.BoxGeometry(0.52, 2.6, 0.055), bladeMat);
      sail.position.set(0.3, 2.45, 0.02);
      b.add(sail);
      for (let k = 0; k < 4; k++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.045, 0.09), sparMat);
        slat.position.set(0.27, 1.35 + k * 0.72, 0.04);
        b.add(slat);
      }
      hub.add(b);
    }
    windmill.add(hub);
    fx.updaters.push((time) => {
      hub.rotation.z = time * 0.55;
    });
  }
  windmill.position.set(-12.6, 0, -20.4);
  root.add(windmill);

  // 干草垛
  function makeHayBale(radius = 0.62, length = 1.0) {
    const g = new THREE.Group();
    const hay = new THREE.MeshStandardMaterial({ color: '#d6a84d', roughness: 1 });
    const band = new THREE.MeshStandardMaterial({ color: '#aa7c36', roughness: 1 });
    const body = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, length, 14), hay);
    body.rotation.z = Math.PI / 2;
    body.castShadow = true;
    g.add(body);
    for (const x of [-length * 0.3, length * 0.3]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(radius + 0.008, 0.022, 5, 16), band);
      ring.rotation.y = Math.PI / 2;
      ring.position.x = x;
      g.add(ring);
    }
    return g;
  }
  for (const [x, z, ry, r] of [[-12.6, 12.1, 0.35, 1], [12.8, 11.8, -0.4, 1], [-12.3, -11.2, 0.7, 1], [-25.5, 19.0, 0.2, 2.1], [20.5, 21.0, -0.3, 1.8]]) {
    const bale = makeHayBale(r > 1 ? 0.8 : 0.62, r > 1 ? 1.3 : 1.0);
    bale.position.set(x, r > 1 ? 0.8 : 0.62, z);
    bale.rotation.y = ry;
    root.add(bale);
  }

  // 野餐垫
  {
    const p = new THREE.Group();
    const checkTex = kit.tex(256, 256, (ctx, w, h) => {
      const n = 8;
      const cw = w / n;
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          ctx.fillStyle = (r + c) % 2 ? '#f5dfba' : '#e27b56';
          ctx.fillRect(c * cw, r * cw, cw, cw);
        }
      }
      ctx.fillStyle = 'rgba(255,236,196,0.22)';
      ctx.fillRect(0, 0, w, h);
    });
    const blanket = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7), new THREE.MeshStandardMaterial({ map: checkTex, roughness: 0.95, side: THREE.DoubleSide }));
    blanket.rotation.x = -Math.PI / 2;
    blanket.position.y = 0.02;
    blanket.receiveShadow = true;
    p.add(blanket);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.34, 0.42), new THREE.MeshStandardMaterial({ color: '#b67a44', roughness: 0.88 }));
    basket.position.set(0.45, 0.17, 0.05);
    basket.castShadow = true;
    p.add(basket);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.03, 6, 14, Math.PI), new THREE.MeshStandardMaterial({ color: '#8d5a31', roughness: 0.86 }));
    handle.position.set(0.45, 0.34, 0.05);
    p.add(handle);
    const pillow = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#ffc56b', roughness: 0.9 }));
    pillow.scale.set(0.32, 0.12, 0.26);
    pillow.position.set(-0.65, 0.12, -0.15);
    pillow.castShadow = true;
    p.add(pillow);
    p.position.set(4.35, 0, 11.65);
    p.rotation.y = -0.18;
    root.add(p);
  }

  // 向日葵花丛
  for (const [x, z, s, ry] of [
    [11.8, 10.9, 1.4, Math.PI], [12.5, 11.5, 1.2, Math.PI - 0.3], [11.2, 11.7, 1.1, Math.PI + 0.25],
    [4.9, 12.3, 1.25, Math.PI + 0.1], [5.5, 11.8, 1.05, Math.PI - 0.2],
    [-11.6, 11.1, 1.35, Math.PI], [-12.3, 11.6, 1.15, Math.PI + 0.3], [-10.9, 11.8, 1.0, Math.PI - 0.2],
    [-14.6, -10.8, 1.25, Math.PI + 0.2], [14.6, -10.6, 1.3, Math.PI - 0.2],
  ]) {
    const sf = makeSunflower(s);
    sf.position.set(x, 0, z);
    sf.rotation.y = ry;
    root.add(sf);
    // 向日葵会随风轻摆，技能冲击时摆动幅度加大。
    fx.swayers.push({ obj: sf, phase: x * 0.61 + z * 0.43, rotX: 0, rotZ: 0 });
  }

  // 草丛（InstancedMesh）
  {
    const count = 210;
    const tuftGeo = new THREE.ConeGeometry(0.065, 0.46, 4);
    tuftGeo.translate(0, 0.23, 0);
    const tuftMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.95, flatShading: true });
    fx.windUniforms = { time: { value: 0 }, wind: { value: 0.26 } };
    tuftMat.onBeforeCompile = (shader) => {
      shader.uniforms.uGrassTime = fx.windUniforms.time;
      shader.uniforms.uGrassWind = fx.windUniforms.wind;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uGrassTime;\nuniform float uGrassWind;')
        .replace(
          '#include <begin_vertex>',
          `#include <begin_vertex>
          #ifdef USE_INSTANCING
            float gH = max(position.y, 0.0);
            float gPhase = instanceMatrix[3].x * 0.55 + instanceMatrix[3].z * 0.4;
            float gGust = uGrassWind * (0.6 + 0.4 * sin(uGrassTime * 3.1 + gPhase * 2.0));
            transformed.x += sin(uGrassTime * 1.9 + gPhase) * (0.032 + gGust * 0.14) * gH;
            transformed.z += cos(uGrassTime * 1.5 + gPhase * 1.3) * (0.022 + gGust * 0.10) * gH;
          #endif`,
        );
    };
    tuftMat.customProgramCacheKey = () => 'hakimi-grass-wind-v1';
    const inst = new THREE.InstancedMesh(tuftGeo, tuftMat, count);
    fx.grassInst = inst;
    fx.grassBaseCount = count;
    const dummy = new THREE.Object3D();
    const colors = ['#a99a46', '#c0ab52', '#8f8a3e', '#c9a255', '#9f9a46', '#b6a04a'];
    const color = new THREE.Color();
    for (let i = 0; i < count; i++) {
      let x;
      let z;
      const side = Math.floor(rngLocal() * 4);
      if (side === 0) { x = (rngLocal() - 0.5) * 34; z = halfD + 0.7 + rngLocal() * 5.2; }
      else if (side === 1) { x = (rngLocal() - 0.5) * 34; z = -halfD - 0.7 - rngLocal() * 5.2; }
      else if (side === 2) { x = -halfW - 0.7 - rngLocal() * 5.6; z = (rngLocal() - 0.5) * 24; }
      else { x = halfW + 0.7 + rngLocal() * 5.6; z = (rngLocal() - 0.5) * 24; }
      dummy.position.set(x, 0, z);
      dummy.rotation.set((rngLocal() - 0.5) * 0.24, rngLocal() * 6.28, (rngLocal() - 0.5) * 0.24);
      const s = 0.6 + rngLocal() * 1.15;
      dummy.scale.set(s, s * (0.8 + rngLocal() * 0.7), s);
      dummy.updateMatrix();
      inst.setMatrixAt(i, dummy.matrix);
      color.set(colors[i % colors.length]);
      inst.setColorAt(i, color);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    root.add(inst);
  }

  // 蝴蝶与飘浮的花粉 / 蒲公英
  addButterflies(root, fx, [
    { x: 5.2, z: 6.9, y: 1.15, rx: 2.8, rz: 1.7, color: '#ffd27a', speed: 0.55, scale: 1.25 },
    { x: -6.2, z: 6.5, y: 1.0, rx: 2.4, rz: 1.5, color: '#ff9b62', speed: 0.48, scale: 1.2 },
    { x: 7.6, z: -2.5, y: 1.3, rx: 2.6, rz: 2.0, color: '#fff0c4', speed: 0.6, scale: 1.15 },
    { x: -7.2, z: -4.8, y: 1.1, rx: 2.2, rz: 1.8, color: '#ffb86b', speed: 0.52, scale: 1.2 },
    { x: 0.5, z: 9.8, y: 1.45, rx: 4.0, rz: 1.2, color: '#ffe09a', speed: 0.42, scale: 1.1 },
  ]);

  fx.updaters.push((time) => {
    swingPivot.rotation.x = Math.sin(time * 1.35) * 0.1;
  });

  const grassLights = {
    sky: '#ffd6a4',
    ground: '#61452a',
    hemi: 1.1,
    key: '#ffe0ae',
    keyI: 2.2,
    keyPos: [-7, 12.5, 7],
    rim: '#ff9b60',
    rimI: 0.7,
    fill: '#ffc28c',
    fillI: 0.74,
    point: '#ffe2b6',
    pointI: 58,
    pointPos: [0.2, 7.6, -1.0],
  };
  fx.lights = addWarmLights(root, th ? { ...grassLights, ...th.lights, keyPos: th.keyPos } : grassLights);
  addMotes(root, fx, { color: '#fff1cf', count: 48, halfX: 16, halfZ: 11, yMin: 0.4, yMax: 5.6, size: 0.13, rise: 0.1, drift: 0.75, opacity: 0.64, seed: 321 });
  addMotes(root, fx, { color: '#ffd27a', count: 34, halfX: 16, halfZ: 11, yMin: 0.3, yMax: 4.8, size: 0.12, rise: 0.08, drift: 0.65, opacity: 0.56, seed: 322 });

  return { field, sky, fog: th ? { ...th.fog } : { color: '#f2c79b', near: 30, far: 94 } };
}

function buildRing(root, kit, fx) {
  const rngLocal = rng(7404);
  const halfW = RULES.arenaHalfW;
  const halfD = RULES.arenaHalfD;
  const th = fx.timeTheme;
  const sun = th ? { ...th.sun, pos: th.sun.pos.slice() } : { pos: [0, 10.5, 56], size: 7.2, color: '#ffe6ac', halo: '#ff9a52', strength: 0.6 };
  const sky = th
    ? buildSky(root, { ...th.sky, sun })
    : buildSky(root, { top: '#c95943', mid: '#ff9e5c', bottom: '#ffd38d', sun });
  addClouds(root, fx, rngLocal, th ? th.clouds : ['#ffcfae', '#ffbf98', '#ffe0c2', '#ffb08a'], 7, 54, [13, 23]);
  addHills(root, rngLocal, th ? th.hills : ['#9c5946', '#aa644f', '#8c4d3f', '#b66e51'], { count: 14, radius: [36, 48], minH: 5, maxH: 11 });

  const outer = new THREE.Mesh(new THREE.PlaneGeometry(190, 190), new THREE.MeshStandardMaterial({ color: '#693a2b', roughness: 1 }));
  outer.rotation.x = -Math.PI / 2;
  outer.position.y = -0.09;
  outer.receiveShadow = true;
  root.add(outer);

  const surroundTex = kit.tex(512, 512, drawCourtyard, [5, 4]);
  const surround = new THREE.Mesh(new THREE.PlaneGeometry(64, 46), new THREE.MeshStandardMaterial({ map: surroundTex, roughness: 0.9, metalness: 0.04 }));
  surround.rotation.x = -Math.PI / 2;
  surround.position.y = -0.045;
  surround.receiveShadow = true;
  root.add(surround);

  const fieldTex = kit.tex(1024, 694, drawRingFloor);
  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(halfW * 2, halfD * 2),
    new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.62, metalness: 0.06 }),
  );
  field.rotation.x = -Math.PI / 2;
  field.receiveShadow = true;
  root.add(field);

  // 场地压边木梁
  const beamMat = new THREE.MeshStandardMaterial({ color: '#6b3823', roughness: 0.78 });
  for (const z of [-halfD - 0.06, halfD + 0.06]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.5, 0.13, 0.2), beamMat);
    b.position.set(0, 0.05, z);
    b.receiveShadow = true;
    root.add(b);
  }
  for (const x of [-halfW - 0.06, halfW + 0.06]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.13, halfD * 2 + 0.5), beamMat);
    b.position.set(x, 0.05, 0);
    b.receiveShadow = true;
    root.add(b);
  }

  // 擂台角柱与围绳
  const postX = halfW + 0.3;
  const postZ = halfD + 0.3;
  const postWood = new THREE.MeshStandardMaterial({ color: '#6a3924', roughness: 0.72 });
  const padMat = new THREE.MeshStandardMaterial({ color: '#cf4e37', roughness: 0.8 });
  const goldMat = new THREE.MeshStandardMaterial({ color: '#efb958', roughness: 0.4, metalness: 0.45 });
  const creamMat = new THREE.MeshStandardMaterial({ color: '#ffe9c9', roughness: 0.6 });
  const posts = [];
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const px = sx * postX;
      const pz = sz * postZ;
      const g = new THREE.Group();
      g.position.set(px, 0, pz);
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.26, 0.18, 12), postWood);
      plinth.position.y = 0.09;
      plinth.castShadow = true;
      g.add(plinth);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 2.34, 12), postWood);
      post.position.y = 1.17;
      post.castShadow = true;
      g.add(post);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 14, 10), goldMat);
      cap.position.y = 2.42;
      cap.castShadow = true;
      g.add(cap);
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.92, 12), padMat);
      pad.position.y = 1.02;
      pad.castShadow = true;
      g.add(pad);
      for (const y of [0.72, 1.32]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.152, 0.022, 6, 16), goldMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = y;
        g.add(ring);
      }
      // 小流苏
      const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.32, 6), padMat);
      tassel.position.set(sx * 0.15, 2.2, sz * 0.15);
      tassel.rotation.z = sx * 0.25;
      g.add(tassel);
      root.add(g);
      posts.push([px, pz]);
    }
  }
  // 围绳
  const ropeMatCream = new THREE.MeshStandardMaterial({ color: '#fff0d6', roughness: 0.58 });
  const ropeMatCoral = new THREE.MeshStandardMaterial({ color: '#e16a48', roughness: 0.58 });
  const ropeHeightsN = [0.5, 0.84, 1.18, 1.52];
  const ropeHeightsS = [0.34, 0.64, 0.94];
  function addRope(a, b, y, mat, radius = 0.034) {
    const rope = cylinderBetween([a[0], y, a[1]], [b[0], y, b[1]], radius, mat, 7);
    rope.castShadow = true;
    root.add(rope);
  }
  // 北侧
  for (let i = 0; i < ropeHeightsN.length; i++) {
    addRope([-postX, postZ], [postX, postZ], ropeHeightsN[i], i === 3 ? ropeMatCoral : ropeMatCream);
  }
  // 东西两侧
  for (const sx of [-1, 1]) {
    for (let i = 0; i < ropeHeightsN.length; i++) {
      addRope([sx * postX, -postZ], [sx * postX, postZ], ropeHeightsN[i], i === 3 ? ropeMatCoral : ropeMatCream);
    }
  }
  // 南侧（入口侧略低，避免贴地机位被围绳遮挡）
  for (let i = 0; i < ropeHeightsS.length; i++) {
    addRope([-postX, -postZ], [postX, -postZ], ropeHeightsS[i], i === ropeHeightsS.length - 1 ? ropeMatCoral : ropeMatCream);
  }

  // 北侧大鸟居式擂台门
  const vermilion = new THREE.MeshStandardMaterial({ color: '#b6462f', roughness: 0.72 });
  const vermilionDark = new THREE.MeshStandardMaterial({ color: '#8e3224', roughness: 0.76 });
  const roofDark = new THREE.MeshStandardMaterial({ color: '#5a281d', roughness: 0.85 });
  const gateZ = 14.9;
  for (const sx of [-1, 1]) {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.55, 1.12), new THREE.MeshStandardMaterial({ color: '#6d4130', roughness: 0.92 }));
    base.position.set(sx * 4.9, 0.275, gateZ);
    base.castShadow = true;
    root.add(base);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.4, 6.0, 14), vermilion);
    col.position.set(sx * 4.9, 3.55, gateZ);
    col.castShadow = true;
    root.add(col);
    for (const y of [1.05, 5.2]) {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.39, 0.055, 6, 16), goldMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(sx * 4.9, y, gateZ);
      root.add(band);
    }
  }
  const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(14.2, 0.5, 0.62), vermilionDark);
  mainBeam.position.set(0, 6.25, gateZ);
  mainBeam.castShadow = true;
  root.add(mainBeam);
  const beamCap = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.22, 1.02), roofDark);
  beamCap.position.set(0, 6.62, gateZ);
  beamCap.castShadow = true;
  root.add(beamCap);
  for (const sx of [-1, 1]) {
    const tip = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.36, 0.64), roofDark);
    tip.position.set(sx * 7.9, 6.82, gateZ);
    tip.rotation.z = sx * 0.2;
    root.add(tip);
  }
  const subBeam = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.36, 0.48), vermilion);
  subBeam.position.set(0, 5.42, gateZ);
  subBeam.castShadow = true;
  root.add(subBeam);
  for (const sx of [-3.2, -1.6, 1.6, 3.2]) {
    const strut = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.86, 0.3), vermilion);
    strut.position.set(sx, 5.84, gateZ);
    root.add(strut);
  }
  // 门楣金匾
  const plaque = makeSignBoard(kit.tex, {
    text: '哈基米擂台',
    width: 3.9,
    height: 1.15,
    bg: '#442116',
    fg: '#ffd98e',
    accent: '#ffb85c',
    border: '#d9a44f',
    mainFrac: 0.58,
    emit: 0.14,
    wood: '#3e2117',
    radius: 0.08,
  });
  plaque.position.set(0, 5.84, gateZ - 0.36);
  plaque.rotation.y = Math.PI;
  root.add(plaque);

  // 两侧暖色楼阁（留出中间落日与鸟居的轮廓）
  const pavilionConfigs = [
    [-16.2, 20.8, 10.6, 5.4, 6.2, 21], [16.2, 20.8, 10.6, 5.4, 6.2, 22],
    [-17.4, -20.0, 10.2, 4.6, 5.8, 23], [17.4, -20.0, 10.2, 4.6, 5.8, 24],
  ];
  for (const [x, z, w, h, d, seed] of pavilionConfigs) {
    const bodyMat = new THREE.MeshStandardMaterial({ color: seed % 2 ? '#7f4433' : '#8a4b37', roughness: 0.93 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
    body.position.set(x, h / 2, z);
    body.castShadow = true;
    root.add(body);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 1.4, 0.34, d + 1.4), roofDark);
    roof.position.set(x, h + 0.17, z);
    root.add(roof);
    const roof2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.72, 0.28, d * 0.72), roofDark);
    roof2.position.set(x, h + 0.62, z);
    root.add(roof2);
    // 发光的窗格
    const cols = 4;
    for (let i = 0; i < cols; i++) {
      const wx = x - w * 0.33 + (i / (cols - 1)) * w * 0.66;
      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.13, h * 0.34),
        new THREE.MeshBasicMaterial({ color: '#ffd48e', toneMapped: false }),
      );
      win.position.set(wx, h * 0.48, z + (z > 0 ? -d / 2 - 0.02 : d / 2 + 0.02));
      if (z > 0) win.rotation.y = Math.PI;
      root.add(win);
    }
  }

  // 大鼓
  const taikoL = makeTaiko();
  taikoL.position.set(-9.6, 0, 13.2);
  taikoL.rotation.y = 0;
  root.add(taikoL);
  const taikoR = makeTaiko();
  taikoR.position.set(9.6, 0, 13.2);
  taikoR.rotation.y = 0;
  root.add(taikoR);

  // 立式旗幡
  const bannerPoleMat = new THREE.MeshStandardMaterial({ color: '#5f3524', roughness: 0.8 });
  const bannerDefs = [
    { x: -7.5, z: 12.4, text: '猫战', ry: Math.PI, phase: 0.2 },
    { x: 7.5, z: 12.4, text: '暖阳', ry: Math.PI, phase: 1.7 },
    { x: -6.6, z: -12.6, text: '哈基米', ry: 0, phase: 3.1 },
    { x: 6.6, z: -12.6, text: '擂台', ry: 0, phase: 4.4 },
  ];
  for (const b of bannerDefs) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 5.7, 8), bannerPoleMat);
    pole.position.set(b.x, 2.85, b.z);
    pole.castShadow = true;
    root.add(pole);
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.2, 6), bannerPoleMat);
    topBar.rotation.z = Math.PI / 2;
    topBar.position.set(b.x + (b.ry === 0 ? 0.55 : -0.55), 5.5, b.z);
    root.add(topBar);
    const { pivot, cloth } = makeNobori(kit.tex, { text: b.text });
    pivot.position.set(b.x, 5.45, b.z);
    pivot.rotation.y = b.ry;
    root.add(pivot);
    fx.updaters.push((time) => {
      cloth.rotation.x = Math.sin(time * 1.6 + b.phase) * 0.08;
      cloth.rotation.y = Math.sin(time * 1.1 + b.phase) * 0.12;
    });
  }

  // 灯笼串
  addLanternString(root, fx, { a: [-17.0, 6.3, 11.0], b: [17.0, 6.3, 11.0], count: 11, sag: 1.55, lights: 2, glowScale: 1.5, opacity: 0.42 });
  addLanternString(root, fx, { a: [-15.6, 5.5, 13.0], b: [15.6, 5.5, 13.0], count: 9, sag: 1.15, glowScale: 1.3, opacity: 0.4 });
  addLanternString(root, fx, { a: [-13.8, 4.8, -12.4], b: [13.8, 4.8, -12.4], count: 9, sag: 1.0, glowScale: 1.3, opacity: 0.4 });
  for (const sx of [-1, 1]) {
    addLanternString(root, fx, { a: [sx * 16.4, 4.9, -8.5], b: [sx * 16.4, 4.9, 8.5], count: 6, sag: 0.7, glowScale: 1.25, opacity: 0.38 });
  }
  // 鸟居下挂两盏大灯笼
  for (const sx of [-1, 1]) {
    const p = new THREE.Group();
    p.position.set(sx * 2.6, 5.05, gateZ - 0.05);
    const lan = makeLantern(1.7, 0.46);
    lan.group.position.y = -0.58;
    p.add(lan.group);
    root.add(p);
    fx.updaters.push((time) => {
      p.rotation.z = Math.sin(time * 0.8 + sx) * 0.04;
      lan.glow.material.opacity = 0.4 + 0.08 * Math.sin(time * 2 + sx);
    });
  }

  // 火盆 x4
  const brazierPos = [[-15.5, 11.4, true], [15.5, 11.4, true], [-15.5, -11.4, false], [15.5, -11.4, false]];
  brazierPos.forEach(([x, z, lit], i) => {
    const bz = makeBrazier(lit);
    bz.group.position.set(x, 0, z);
    root.add(bz.group);
    if (lit) {
      const pl = new THREE.PointLight('#ff9b52', 22, 16, 2);
      pl.position.set(x * 0.85, 2.0, z * 0.78);
      root.add(pl);
      fx.updaters.push((time) => {
        const f = 0.88 + 0.12 * Math.sin(time * 9 + i * 2.3) + 0.05 * Math.sin(time * 17 + i);
        bz.flames[0].scale.set(1, 0.9 + 0.2 * f, 1);
        bz.flames[0].rotation.y = time * 1.4 + i;
        bz.flames[1].scale.set(1, 0.85 + 0.25 * f, 1);
        if (bz.glow) bz.glow.material.opacity = 0.42 * f;
        pl.intensity = 19 + 6 * f;
      });
    } else {
      fx.updaters.push((time) => {
        const f = 0.9 + 0.1 * Math.sin(time * 8 + i * 1.7);
        bz.flames[0].scale.set(1, 0.9 + 0.18 * f, 1);
        bz.flames[0].rotation.y = time * 1.2 + i;
      });
    }
  });

  // 南侧暖木围屏
  const southScreen = new THREE.Mesh(new THREE.BoxGeometry(32, 2.1, 0.4), new THREE.MeshStandardMaterial({ color: '#844634', roughness: 0.9 }));
  southScreen.position.set(0, 1.05, -15.8);
  southScreen.castShadow = true;
  root.add(southScreen);
  const southCap = new THREE.Mesh(new THREE.BoxGeometry(32.6, 0.22, 0.72), roofDark);
  southCap.position.set(0, 2.2, -15.8);
  root.add(southCap);
  for (const x of [-9.5, -4.8, 0, 4.8, 9.5]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.34, 2.1, 0.5), vermilionDark);
    pillar.position.set(x, 1.05, -15.55);
    root.add(pillar);
  }
  const southPlaque = makeSignBoard(kit.tex, {
    text: '哈基米擂台',
    sub: 'GOLDEN RING · 1V1',
    width: 5.2,
    height: 1.45,
    bg: '#4a2318',
    fg: '#ffd88c',
    accent: '#ffbe66',
    border: '#d8a04e',
    emit: 0.1,
    wood: '#3e2016',
  });
  southPlaque.position.set(0, 3.1, -15.6);
  root.add(southPlaque);
  for (const x of [-2.4, 2.4]) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.13, 1.9, 0.13), bannerPoleMat);
    p.position.set(x, 2.35, -15.65);
    root.add(p);
  }

  // 东西两侧木格屏风
  const latticeTex = kit.tex(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f5dfb8';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#7b4a2e';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.lineWidth = 10;
    for (let y = h / 4; y < h; y += h / 4) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = w / 3; x < w; x += w / 3) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(207,78,55,0.32)';
    ctx.fillRect(36, 42, w - 72, 40);
  });
  for (const sx of [-1, 1]) {
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.32, 2.5, 22), new THREE.MeshStandardMaterial({ color: '#7d4733', roughness: 0.9 }));
    screen.position.set(sx * 17.3, 1.25, 0);
    screen.castShadow = true;
    root.add(screen);
    for (const z of [-7.6, 0, 7.6]) {
      const panel = new THREE.Mesh(
        new THREE.PlaneGeometry(6.4, 2.2),
        new THREE.MeshStandardMaterial({ map: latticeTex, roughness: 0.88 }),
      );
      panel.position.set(sx * 17.12, 1.28, z);
      panel.rotation.y = sx > 0 ? -Math.PI / 2 : Math.PI / 2;
      root.add(panel);
    }
    // 侧墙挂灯
    for (const z of [-4.4, 4.4]) {
      const lan = makeLantern(1.25, 0.38);
      lan.group.position.set(sx * 16.85, 2.45, z);
      root.add(lan.group);
    }
    const top = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.2, 22.4), roofDark);
    top.position.set(sx * 17.3, 2.6, 0);
    root.add(top);
  }

  // 红枫暖树
  const maplePalette = ['#c85a3d', '#dc7843', '#b94a35', '#e08d4d', '#cf6740'];
  const treeSpots = [
    [-13.0, 14.8, 2.4, 0], [13.0, 14.8, 2.4, 1], [-12.8, -15.2, 2.2, 2], [12.8, -15.2, 2.2, 3],
    [-21.5, 8.8, 2.5, 4], [21.5, 8.8, 2.5, 5], [-21.5, -8.2, 2.4, 6], [21.5, -8.2, 2.4, 7],
  ];
  treeSpots.forEach(([x, z, s, seed]) => {
    const t = makeStylizedTree(s, { palette: maplePalette, trunk: '#633c29' });
    t.position.set(x, 0, z);
    t.rotation.y = seed * 1.2;
    root.add(t);
  });

  const ringLights = {
    sky: '#ffc18e',
    ground: '#4d261a',
    hemi: 1.06,
    key: '#ffd6a2',
    keyI: 2.25,
    keyPos: [-7, 12.5, 7],
    rim: '#ff8757',
    rimI: 0.85,
    fill: '#ffbd88',
    fillI: 0.74,
    point: '#ffe0b2',
    pointI: 62,
    pointPos: [0.2, 7.4, -1.2],
  };
  fx.lights = addWarmLights(root, th ? { ...ringLights, ...th.lights, keyPos: th.keyPos } : ringLights);
  addMotes(root, fx, { color: '#ffb45c', count: 38, halfX: 16, halfZ: 11, yMin: 0.2, yMax: 4.2, size: 0.1, rise: 0.32, drift: 0.45, opacity: 0.62, additive: true, seed: 421 });
  addMotes(root, fx, { color: '#ffe0a0', count: 26, halfX: 15, halfZ: 10, yMin: 0.4, yMax: 4.6, size: 0.09, rise: 0.22, drift: 0.4, opacity: 0.55, additive: true, seed: 422 });

  return { field, sky, fog: th ? { ...th.fog } : { color: '#e79b69', near: 29, far: 90 } };
}

const BUILDERS = {
  football: buildFootball,
  basketball: buildBasketball,
  grass: buildGrass,
  ring: buildRing,
};

/* -------------------------------------------------------------------------- */
/*                                  入口 / 销毁                                */
/* -------------------------------------------------------------------------- */

function disposeObject(root, ownedTextures) {
  root.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
    for (const m of mats) {
      m.dispose?.();
    }
  });
  for (const t of ownedTextures) t.dispose();
  root.traverse((obj) => {
    if (obj.isSprite && obj.material) obj.material.dispose?.();
  });
}

function makeGroundBumpTexture() {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  let s = 778899;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const grain = Math.sin(x * 1.7 + y * 0.6) * 9 + Math.sin(y * 2.3 - x * 0.4) * 7 + (rnd() - 0.5) * 34;
      const v = Math.max(0, Math.min(255, 128 + grain));
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
  }
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(8, 8);
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  tex.name = 'ground-micro-bump';
  return tex;
}

export function buildWarmArena(scene, id, opts = {}) {
  const arenaId = WARM_ARENA_IDS.includes(id) ? id : WARM_ARENA_IDS[0];
  const timeId = WARM_TIME_IDS.includes(opts.time) ? opts.time : 'sunset';
  const festive = typeof opts.festive === 'boolean' ? opts.festive : false;
  const timeMeta = getTimeMeta(timeId);
  const root = new THREE.Group();
  root.name = `warm-arena-${arenaId}`;
  const ownedTextures = [];
  const kit = {
    tex(w, h, draw, repeat) {
      const t = canvasTex(w, h, draw, repeat);
      ownedTextures.push(t);
      return t;
    },
  };
  const fx = {
    buntings: [],
    clouds: [],
    motes: [],
    updaters: [],
    swayers: [],
    windKick: 0,
    windUniforms: null,
    grassInst: null,
    grassBaseCount: 0,
    timeId,
    timeTheme: resolveTimeTheme(timeId),
    festive,
    lights: null,
  };
  const builder = BUILDERS[arenaId] || buildFootball;
  const info = builder(root, kit, fx);

  // 地面微凹凸：让草地/木地板/球场在侧光下有细颗粒质感，阴影过渡更真实。
  const groundBump = makeGroundBumpTexture();
  ownedTextures.push(groundBump);
  if (info.field && info.field.material) {
    info.field.material.bumpMap = groundBump;
    info.field.material.bumpScale = 0.024;
    info.field.material.needsUpdate = true;
  }

  // 环境互动层：蝴蝶、小鸟、玩耍的小猫（受技能与靠近影响）
  const ambient = createAmbientLife(root, { arenaId, timeId, festive });
  // 5% 彩蛋：雪地圣诞装饰叠层
  let christmas = null;
  if (festive) {
    christmas = createChristmasOverlay(root, {
      kit,
      halfW: RULES.arenaHalfW,
      halfD: RULES.arenaHalfD,
    });
    fx.updaters.push((time, dt) => christmas.update(dt, time));
  }

  scene.add(root);
  scene.fog = new THREE.Fog(info.fog.color, info.fog.near, info.fog.far);

  const update = (dt, time, entities) => {
    fx.windKick = Math.max(0, fx.windKick - dt * 2.3);
    if (fx.windUniforms) {
      fx.windUniforms.time.value = time;
      fx.windUniforms.wind.value = 0.26 + fx.windKick;
    }
    for (const sw of fx.swayers) {
      sw.obj.rotation.z = (sw.rotZ || 0) + Math.sin(time * 1.6 + sw.phase) * (0.022 + fx.windKick * 0.085);
      sw.obj.rotation.x = (sw.rotX || 0) + Math.cos(time * 1.3 + sw.phase * 1.2) * (0.012 + fx.windKick * 0.045);
    }
    for (const b of fx.buntings) b.update(time);
    for (const c of fx.clouds) {
      c.group.position.x = c.baseX + Math.sin(time * c.speed + c.phase) * c.amp;
      c.group.position.z = c.baseZ + Math.cos(time * c.speed * 0.7 + c.phase) * c.amp * 0.35;
    }
    for (const m of fx.motes) m(time, dt);
    for (const u of fx.updaters) u(time, dt);
    ambient.update(dt, time, entities);
  };
  const pulse = (kind, x = 0, z = 0, power = 1) => {
    if (['attack', 'hiss', 'chargeRelease', 'hit', 'guard', 'heal'].includes(kind)) {
      const base = kind === 'chargeRelease' ? 0.95 : kind === 'hiss' ? 0.62 : 0.4;
      for (const b of fx.buntings) b.kick?.(base * Math.min(1.6, power));
      fx.windKick = Math.min(1.45, fx.windKick + base * 1.35 * Math.min(1.5, power));
    }
    ambient.pulse(kind, x, z, power);
  };
  scene.userData.arenaUpdate = update;

  /** 画质档位：调整草丛密度与风场细节（不重建场景）。 */
  const setQuality = (level = 'balanced') => {
    const ratio = level === 'ultra' ? 1 : level === 'performance' ? 0.62 : 0.86;
    if (fx.grassInst && fx.grassBaseCount) {
      fx.grassInst.count = Math.max(24, Math.round(fx.grassBaseCount * ratio));
    }
  };

  const baseMeta = getArenaMeta(arenaId);
  return {
    id: arenaId,
    meta: {
      ...baseMeta,
      time: timeId,
      timeName: timeMeta.name,
      timeEn: timeMeta.en,
      festive,
      label: `${baseMeta.name} · ${timeMeta.name}${festive ? ' · 圣诞雪地' : ''}`,
    },
    root,
    field: info.field,
    sky: info.sky,
    lights: fx.lights,
    ambient,
    update,
    pulse,
    setQuality,
    getPhysics: () => ({
      windKick: fx.windKick,
      grassCount: fx.grassInst?.count || 0,
      grassBaseCount: fx.grassBaseCount,
      swayers: fx.swayers.length,
      hasWindUniforms: Boolean(fx.windUniforms),
      groundBump: Boolean(info.field?.material?.bumpMap),
    }),
    dispose() {
      if (scene.userData.arenaUpdate === update) scene.userData.arenaUpdate = null;
      if (scene.fog) scene.fog = null;
      if (root.parent) root.parent.remove(root);
      disposeObject(root, ownedTextures);
    },
  };
}