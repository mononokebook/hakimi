import * as THREE from 'three';

/** 每只猫猫的毛色、五官配色。 */
export const CAT_LOOKS = {
  cow: {
    base: '#faf7f1',
    dark: '#34333d',
    belly: '#fffdf8',
    muzzle: '#fffaf5',
    earOuter: '#3a3943',
    earInner: '#ffc0cc',
    paw: '#fffaf5',
    tailTip: '#34333d',
    eyeIris: '#eeb44e',
    nose: '#ff93a7',
    whisker: '#75655e',
    blush: '#ffc1cd',
  },
  orange: {
    base: '#f3a147',
    dark: '#d27f2e',
    belly: '#ffe5b8',
    muzzle: '#fff0d6',
    earOuter: '#f1a045',
    earInner: '#ffc1cc',
    paw: '#ffe5b8',
    tailTip: '#cf7c2d',
    eyeIris: '#91bd4b',
    nose: '#ff9298',
    whisker: '#80694f',
    blush: '#ffb7a8',
  },
  siamese: {
    base: '#f0e4d0',
    dark: '#5d4232',
    belly: '#f9eedc',
    muzzle: '#72533f',
    earOuter: '#5d4234',
    earInner: '#c8a59e',
    paw: '#6b4a39',
    tailTip: '#5d4232',
    eyeIris: '#66bfff',
    nose: '#8b5b59',
    whisker: '#6b4a39',
    blush: '#d7a2a6',
  },
  tabby: {
    base: '#a58662',
    dark: '#594633',
    belly: '#ead7ba',
    muzzle: '#f0dfcb',
    earOuter: '#a58662',
    earInner: '#e5b7b8',
    paw: '#e9d4b6',
    tailTip: '#594633',
    eyeIris: '#a1cf61',
    nose: '#ea8c98',
    whisker: '#5b4638',
    blush: '#d9a696',
  },
  ragdoll: {
    base: '#f8f4ed',
    dark: '#a597b0',
    belly: '#ffffff',
    muzzle: '#ffffff',
    earOuter: '#b09eb8',
    earInner: '#ffd0dc',
    paw: '#ffffff',
    tailTip: '#a597b0',
    eyeIris: '#69c5ff',
    nose: '#ff9db0',
    whisker: '#96848e',
    blush: '#ffc5d3',
  },
};

export const COSTUME_LOOKS = {
  croc: {
    main: '#69b871',
    belly: '#d4edb1',
    trim: '#b3de91',
    dark: '#2f7744',
    paw: '#95d08e',
  },
  dino: {
    main: '#8868df',
    belly: '#e2d4ff',
    trim: '#ffd25d',
    dark: '#5938a8',
    paw: '#bca5f5',
  },
  clown: {
    main: '#f3b6cf',
    belly: '#fff3f8',
    trim: '#ffd45f',
    dark: '#cc5f88',
    paw: '#ffe1ee',
  },
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return {
    r: Math.round(c.r * 255),
    g: Math.round(c.g * 255),
    b: Math.round(c.b * 255),
  };
}

function css(hex, alpha = 1) {
  const { r, g, b } = hexToRgb(hex);
  return alpha >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${alpha})`;
}

function mixHex(a, b, t) {
  return `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;
}

function canvasTexture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  return tex;
}

function fillBase(ctx, base) {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 512, 512);
}

function furNoise(ctx, base, seed) {
  const rnd = mulberry32(seed);
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < 1700; i++) {
    const x = rnd() * 512;
    const y = rnd() * 512;
    const light = rnd() > 0.5;
    ctx.strokeStyle = light ? 'rgba(255,255,255,0.08)' : 'rgba(35,25,20,0.06)';
    ctx.lineWidth = 0.8 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rnd() - 0.5) * 7, y + (rnd() - 0.5) * 7);
    ctx.stroke();
  }
  ctx.restore();
}

function softBlob(ctx, cx, cy, rx, ry, color, alpha = 1, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function organicSpot(ctx, cx, cy, rx, ry, color, rot = 0) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rot);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  // 小鼓包让斑块不那么像完美的椭圆
  ctx.beginPath();
  ctx.ellipse(rx * 0.52, -ry * 0.25, rx * 0.57, ry * 0.68, 0.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-rx * 0.42, ry * 0.35, rx * 0.45, ry * 0.46, -0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function radialTint(ctx, cx, cy, rx, ry, color, inner = 0.8) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const grad = ctx.createRadialGradient(0, 0, rx * 0.1, 0, 0, rx);
  grad.addColorStop(0, css(color, inner));
  grad.addColorStop(0.6, css(color, inner * 0.62));
  grad.addColorStop(1, css(color, 0));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, rx, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function strokeCurve(ctx, points, color, width) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0][0], points[0][1]);
  ctx.quadraticCurveTo(points[1][0], points[1][1], points[2][0], points[2][1]);
  ctx.stroke();
  ctx.restore();
}

function drawHeadPattern(ctx, catId, look) {
  if (catId === 'cow') {
    organicSpot(ctx, 88, 225, 44, 56, look.dark, -0.28);
    organicSpot(ctx, 165, 125, 24, 18, look.dark, 0.55);
    organicSpot(ctx, 345, 158, 44, 54, look.dark, 0.35);
    organicSpot(ctx, 466, 273, 40, 46, look.dark, -0.15);
    organicSpot(ctx, 270, 28, 39, 21, look.dark, 0.15);
    organicSpot(ctx, 22, 315, 28, 38, look.dark, 0.2);
  } else if (catId === 'orange' || catId === 'tabby') {
    const stripe = catId === 'orange' ? '#cf7c2d' : '#594535';
    // 额头经典的“M”纹
    strokeCurve(ctx, [[80, 112], [94, 70], [110, 34]], stripe, 15);
    strokeCurve(ctx, [[120, 155], [128, 94], [128, 30]], stripe, 16);
    strokeCurve(ctx, [[168, 155], [170, 90], [170, 37]], stripe, 15);
    // 太阳穴和侧面的虎斑
    strokeCurve(ctx, [[8, 185], [55, 225], [35, 292]], stripe, 18);
    strokeCurve(ctx, [[37, 330], [88, 364], [50, 422]], stripe, 16);
    strokeCurve(ctx, [[255, 190], [300, 224], [280, 288]], stripe, 18);
    strokeCurve(ctx, [[480, 183], [442, 226], [465, 290]], stripe, 18);
    strokeCurve(ctx, [[458, 329], [432, 371], [470, 424]], stripe, 16);
    strokeCurve(ctx, [[243, 365], [295, 393], [275, 446]], stripe, 16);
  } else if (catId === 'siamese') {
    radialTint(ctx, 128, 236, 108, 122, '#5b4031', 0.95);
    radialTint(ctx, 128, 42, 100, 46, '#8b6c55', 0.32);
  } else if (catId === 'ragdoll') {
    radialTint(ctx, 74, 145, 115, 102, '#b5a6bd', 0.34);
    radialTint(ctx, 198, 144, 115, 102, '#b5a6bd', 0.25);
    radialTint(ctx, 128, 36, 84, 38, '#b5a6bd', 0.32);
    radialTint(ctx, 380, 300, 140, 110, '#b5a6bd', 0.24);
  }
}

function drawBodyPattern(ctx, catId, look) {
  if (catId === 'cow') {
    organicSpot(ctx, 62, 282, 50, 64, look.dark, 0.25);
    organicSpot(ctx, 384, 242, 44, 55, look.dark, -0.25);
    organicSpot(ctx, 454, 408, 48, 56, look.dark, 0.28);
    organicSpot(ctx, 246, 86, 40, 26, look.dark, 0.2);
    organicSpot(ctx, 176, 466, 29, 38, look.dark, -0.1);
  } else if (catId === 'orange' || catId === 'tabby') {
    const stripe = catId === 'orange' ? '#cd7b2d' : '#574333';
    for (const y of [106, 190, 275, 360, 445]) {
      ctx.save();
      ctx.strokeStyle = stripe;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-10, y + 18);
      ctx.quadraticCurveTo(48, y - 12, 95, y + 12);
      ctx.quadraticCurveTo(128, y + 28, 162, y + 10);
      ctx.quadraticCurveTo(214, y - 15, 270, y + 14);
      ctx.stroke();
      ctx.restore();
    }
    // 背部的纵向脊纹
    strokeCurve(ctx, [[296, 40], [330, 68], [310, 116]], stripe, 15);
    strokeCurve(ctx, [[352, 124], [394, 152], [369, 205]], stripe, 15);
  } else if (catId === 'siamese') {
    radialTint(ctx, 128, 480, 160, 70, '#6c4d3c', 0.24);
    radialTint(ctx, 0, 220, 70, 100, '#8a6a53', 0.18);
  } else if (catId === 'ragdoll') {
    radialTint(ctx, 400, 200, 130, 150, '#b4a5bd', 0.28);
    radialTint(ctx, 52, 390, 130, 100, '#b4a5bd', 0.22);
  }
}

const coatCache = new Map();

export function getCoatTexture(catId, part = 'head') {
  const key = `${catId}:${part}`;
  if (coatCache.has(key)) return coatCache.get(key);
  const look = CAT_LOOKS[catId] || CAT_LOOKS.cow;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  fillBase(ctx, look.base);
  if (part === 'head') drawHeadPattern(ctx, catId, look);
  else drawBodyPattern(ctx, catId, look);
  // 轻微的毛流明暗，让大色块不至于太平
  const grad = ctx.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, 'rgba(255,255,255,0.025)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(70,40,25,0.05)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 512);
  furNoise(ctx, look.base, catId.length * 91 + (part === 'head' ? 17 : 53));
  const tex = canvasTexture(canvas);
  coatCache.set(key, tex);
  return tex;
}

const costumeCache = new Map();

export function getCostumeTexture(skinId, part = 'body') {
  const key = `${skinId}:${part}`;
  if (costumeCache.has(key)) return costumeCache.get(key);
  const look = COSTUME_LOOKS[skinId] || COSTUME_LOOKS.croc;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  fillBase(ctx, look.main);
  const rnd = mulberry32(skinId.length * 423 + (part === 'head' ? 11 : 29));

  if (skinId === 'croc') {
    // 小鳄鱼鳞片：错位的弧形小鳞
    ctx.strokeStyle = 'rgba(40,112,65,0.48)';
    ctx.lineWidth = 3;
    for (let row = 0; row < 18; row++) {
      const y = 16 + row * 29;
      const off = row % 2 ? 17 : 0;
      for (let col = -1; col < 17; col++) {
        const x = off + col * 34;
        ctx.beginPath();
        ctx.arc(x, y, 14, 0.15, Math.PI - 0.15);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(210,242,190,0.2)';
        ctx.beginPath();
        ctx.arc(x, y - 3, 10, 0.3, Math.PI - 0.3);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(40,112,65,0.48)';
      }
    }
  } else if (skinId === 'dino') {
    // 小恐龙的大圆点
    for (let i = 0; i < 20; i++) {
      const x = rnd() * 512;
      const y = rnd() * 512;
      softBlob(ctx, x, y, 22 + rnd() * 22, 18 + rnd() * 22, '#b99df5', 0.45, rnd() * 3);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.arc(rnd() * 512, rnd() * 512, 22 + rnd() * 18, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (skinId === 'clown') {
    // 小丑服的彩色波点
    const colors = ['#ff6d86', '#62d3c6', '#ffd45f', '#a28bf4'];
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const x = 30 + col * 68 + (row % 2 ? 34 : 0);
        const y = 30 + row * 68;
        softBlob(ctx, x, y, 22, 22, colors[(row + col) % colors.length], 0.9);
        softBlob(ctx, x - 6, y - 7, 7, 5, '#ffffff', 0.28, -0.4);
      }
    }
  }
  furNoise(ctx, look.main, 999 + skinId.length);
  const tex = canvasTexture(canvas);
  costumeCache.set(key, tex);
  return tex;
}

export function getLook(catId) {
  return CAT_LOOKS[catId] || CAT_LOOKS.cow;
}

export function getCostumeLook(skinId) {
  return COSTUME_LOOKS[skinId] || null;
}

let furBumpTex = null;

/** 细密的程序化绒毛凹凸贴图，让猫毛在侧光下有真实纤维起伏。 */
export function getFurBumpTexture() {
  if (furBumpTex) return furBumpTex;
  const size = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, size, size);
  let s = 987654321;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < 5200; i++) {
    const x = rnd() * size;
    const y = rnd() * size;
    const len = 3 + rnd() * 9;
    const ang = Math.PI * 0.5 + (rnd() - 0.5) * 1.1;
    const tone = Math.round(70 + rnd() * 130);
    ctx.strokeStyle = `rgb(${tone},${tone},${tone})`;
    ctx.lineWidth = 0.6 + rnd() * 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }
  furBumpTex = new THREE.CanvasTexture(cv);
  furBumpTex.wrapS = furBumpTex.wrapT = THREE.RepeatWrapping;
  furBumpTex.repeat.set(3, 3);
  furBumpTex.name = 'fur-bump';
  return furBumpTex;
}

export function makePlushMaterial(color, opts = {}) {
  const c = new THREE.Color(color);
  const sheen = opts.sheenColor || c.clone().lerp(new THREE.Color('#fffaf0'), 0.45);
  return new THREE.MeshPhysicalMaterial({
    color: opts.map ? '#ffffff' : c,
    map: opts.map || null,
    roughness: opts.roughness ?? 0.92,
    metalness: 0,
    sheen: opts.sheen ?? 0.9,
    sheenColor: sheen,
    sheenRoughness: opts.sheenRoughness ?? 0.55,
    clearcoat: 0,
    envMapIntensity: 0.6,
  });
}

export function makeBasicPlush(color) {
  return makePlushMaterial(color, { sheen: 0.7 });
}

export { mixHex };
