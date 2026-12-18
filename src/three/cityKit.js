import * as THREE from 'three';

/** 霓虹雨夜街区共用的程序化材质与道具。 */

export const NIGHT = {
  ink: '#061016',
  deep: '#09161b',
  panel: '#0c1b20',
  teal: '#67e3d5',
  amber: '#ffb457',
  ember: '#ff7b45',
  pink: '#ff6b9f',
  acid: '#b8e779',
  steel: '#18262a',
  rust: '#6b3b2a',
  text: '#f1e7d3',
};

export function canvasTex(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  if (repeat) {
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeat[0], repeat[1]);
  }
  return tex;
}

let glowTexture = null;
function getGlowTexture() {
  if (glowTexture) return glowTexture;
  glowTexture = canvasTex(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.95)');
    g.addColorStop(0.18, 'rgba(255,255,255,0.55)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.16)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  return glowTexture;
}

/** 加色光晕 sprite —— 霓虹灯、路灯、招牌背后的柔光。 */
export function addGlow(parent, color, width, height = width, opacity = 0.5, pos = [0, 0, 0]) {
  const mat = new THREE.SpriteMaterial({
    map: getGlowTexture(),
    color,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
    fog: false,
  });
  const s = new THREE.Sprite(mat);
  s.scale.set(width, height, 1);
  s.position.set(pos[0], pos[1], pos[2]);
  parent.add(s);
  return s;
}

const FONT = '"Microsoft YaHei UI", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';

/**
 * 程序化文字霓虹灯。平面朝局部 +Z；用 position / rotationY 放到墙上。
 * 返回的 Group.userData.mat 可用于更新闪烁。
 */
export function makeNeonSign(opts = {}) {
  const {
    text = 'HAKIMI',
    sub = '',
    color = NIGHT.amber,
    width = 2.5,
    vertical = false,
    fontSize = 96,
    border = true,
    backing = true,
    glow = 0.36,
    light = 0,
    lightDistance = 14,
    position = [0, 0, 0],
    rotationY = 0,
    opacity = 1,
  } = opts;
  const cw = vertical ? 256 : 768;
  const ch = vertical ? 512 : 320;
  const height = width * (ch / cw);
  const tex = canvasTex(cw, ch, (ctx, w, h) => {
    ctx.clearRect(0, 0, w, h);
    if (backing) {
      ctx.fillStyle = 'rgba(5,11,14,0.9)';
      ctx.beginPath();
      ctx.roundRect(8, 8, w - 16, h - 16, 26);
      ctx.fill();
    }
    if (border) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.74;
      ctx.lineWidth = 5;
      ctx.shadowColor = color;
      ctx.shadowBlur = 18;
      ctx.beginPath();
      ctx.roundRect(15, 15, w - 30, h - 30, 22);
      ctx.stroke();
      ctx.restore();
    }
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    if (vertical) {
      const letters = [...text];
      const step = Math.min(120, (h - 90) / letters.length);
      const start = h / 2 - ((letters.length - 1) * step) / 2 - (sub ? 16 : 0);
      letters.forEach((letter, i) => {
        const y = start + i * step;
        ctx.font = `900 ${Math.min(fontSize, step * 0.82)}px ${FONT}`;
        drawGlowingText(ctx, letter, w / 2, y, color);
      });
    } else {
      const size = Math.min(fontSize, (w - 92) / Math.max(1, [...text].length), h * (sub ? 0.54 : 0.62));
      ctx.font = `900 ${size}px ${FONT}`;
      drawGlowingText(ctx, text, w / 2, sub ? h * 0.4 : h * 0.5, color);
      if (sub) {
        ctx.font = `700 ${Math.round(h * 0.112)}px ${FONT}`;
        ctx.shadowBlur = 8;
        ctx.fillStyle = 'rgba(240,235,215,0.78)';
        ctx.fillText(sub, w / 2, h * 0.84);
      }
    }
  });
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
    fog: false,
    opacity,
  });
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), mat);
  const group = new THREE.Group();
  group.add(plane);
  if (glow > 0) addGlow(group, color, width * 1.8, height * 1.9, glow, [0, 0, -0.02]);
  if (light > 0) {
    const pl = new THREE.PointLight(color, light, lightDistance, 2);
    pl.position.set(0, 0, 0.55);
    group.add(pl);
    group.userData.light = pl;
    group.userData.lightBase = light;
  }
  group.position.set(position[0], position[1], position[2]);
  group.rotation.y = rotationY;
  group.userData.mat = mat;
  group.userData.opacity = opacity;
  return group;
}

function drawGlowingText(ctx, text, x, y, color) {
  ctx.save();
  ctx.shadowColor = color;
  ctx.shadowBlur = 26;
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 9;
  ctx.fillStyle = '#fff3dd';
  ctx.globalAlpha = 0.7;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function makePuddle(x, z, rx = 1, rz = 0.6, opacity = 0.62, y = 0.014) {
  const geo = new THREE.CircleGeometry(1, 40);
  const mat = new THREE.MeshStandardMaterial({
    color: '#0a2026',
    roughness: 0.14,
    metalness: 0.28,
    transparent: true,
    opacity: Math.min(0.28, opacity * 0.42),
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.rotation.z = Math.random() * Math.PI;
  mesh.scale.set(rx, rz, 1);
  mesh.position.set(x, y, z);
  mesh.receiveShadow = true;
  return mesh;
}

/** 两点之间的下垂电线。可带一串暖色小灯泡。 */
export function makeHangingCable(from, to, opts = {}) {
  const { sag = 0.9, radius = 0.016, color = '#0d1417', bulbs = false, bulbColor = NIGHT.amber, bulbCount = 12 } = opts;
  const a = new THREE.Vector3(...from);
  const b = new THREE.Vector3(...to);
  const mid = a.clone().lerp(b, 0.5);
  mid.y -= sag;
  const q1 = a.clone().lerp(b, 0.25);
  q1.y -= sag * 0.72;
  const q2 = a.clone().lerp(b, 0.75);
  q2.y -= sag * 0.72;
  const curve = new THREE.CatmullRomCurve3([a, q1, mid, q2, b]);
  const g = new THREE.Group();
  const wire = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 40, radius, 5, false),
    new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0.2 }),
  );
  wire.castShadow = false;
  g.add(wire);
  if (bulbs) {
    for (let i = 1; i < bulbCount; i++) {
      const p = curve.getPoint(i / bulbCount);
      const bulb = new THREE.Mesh(
        new THREE.SphereGeometry(0.043, 8, 6),
        new THREE.MeshBasicMaterial({ color: bulbColor, toneMapped: false }),
      );
      bulb.position.copy(p);
      bulb.position.y -= 0.065;
      g.add(bulb);
      addGlow(g, bulbColor, 0.38, 0.38, 0.36, [p.x, p.y - 0.065, p.z]);
    }
  }
  return g;
}

export function makeACUnit(w = 1.05, h = 0.7, d = 0.42) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#3a484b', roughness: 0.72, metalness: 0.4 });
  const darkMat = new THREE.MeshStandardMaterial({ color: '#0c1417', roughness: 0.65, metalness: 0.35 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bodyMat);
  box.castShadow = true;
  box.receiveShadow = true;
  g.add(box);
  const grille = new THREE.Mesh(new THREE.CircleGeometry(h * 0.35, 24), darkMat);
  grille.position.set(-w * 0.14, 0, d / 2 + 0.008);
  g.add(grille);
  const fan = new THREE.Mesh(new THREE.TorusGeometry(h * 0.35, 0.027, 7, 24), bodyMat);
  fan.position.copy(grille.position);
  g.add(fan);
  for (let i = 0; i < 3; i++) {
    const blade = new THREE.Mesh(new THREE.BoxGeometry(h * 0.52, 0.026, 0.022), darkMat);
    blade.position.copy(grille.position);
    blade.position.z += 0.012;
    blade.rotation.z = 0.2 + (i * Math.PI * 2) / 3;
    g.add(blade);
  }
  for (let i = 0; i < 5; i++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.33, 0.022, 0.025), darkMat);
    bar.position.set(w * 0.26, -h * 0.27 + i * (h * 0.135), d / 2 + 0.012);
    g.add(bar);
  }
  const drip = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, h + 0.35, 6), darkMat);
  drip.position.set(w * 0.46, -0.16, -d * 0.35);
  g.add(drip);
  return g;
}

/** 自动贩卖机：一块小而亮的冷光/暖光色块，用来补街角的光。 */
export function makeVendingMachine({ color = NIGHT.teal, label = '24H', width = 0.95, height = 1.9 } = {}) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#1b2b2f', roughness: 0.6, metalness: 0.5 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.55), bodyMat);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);
  const faceTex = canvasTex(256, 512, (ctx, w, h) => {
    ctx.fillStyle = '#071215';
    ctx.fillRect(0, 0, w, h);
    const gr = ctx.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, color);
    gr.addColorStop(1, '#17383d');
    ctx.fillStyle = gr;
    ctx.fillRect(16, 26, w - 32, h - 150);
    ctx.fillStyle = 'rgba(6,14,16,0.88)';
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 3; col++) ctx.fillRect(30 + col * 67, 46 + row * 92, 48, 62);
    }
    ctx.fillStyle = '#f4e5ca';
    ctx.font = `900 70px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(label, w / 2, h - 85);
    ctx.fillStyle = '#071215';
    ctx.fillRect(28, h - 62, w - 56, 26);
  });
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(width * 0.88, height * 0.88),
    new THREE.MeshBasicMaterial({ map: faceTex, toneMapped: false }),
  );
  face.position.set(0, height * 0.5, 0.282);
  g.add(face);
  addGlow(g, color, width * 2.6, height * 1.2, 0.27, [0, height * 0.6, 0.3]);
  return g;
}

/** 小金属箱/配电箱 */
export function makeJunctionBox(w = 0.55, h = 0.82, d = 0.28, color = '#2d3b3c') {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.66, metalness: 0.45 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  box.castShadow = true;
  g.add(box);
  for (let i = 0; i < 2; i++) {
    const led = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), new THREE.MeshBasicMaterial({ color: i === 0 ? NIGHT.amber : NIGHT.teal, toneMapped: false }));
    led.position.set(w * 0.28, h * 0.3 - i * 0.15, d / 2 + 0.015);
    g.add(led);
  }
  return g;
}

/** 沿 XZ 的细管护栏（不是碰撞体，纯装饰）。 */
export function makeHazardStripe(w = 2, d = 0.4) {
  const tex = canvasTex(512, 128, (ctx, sw, sh) => {
    ctx.fillStyle = '#11191b';
    ctx.fillRect(0, 0, sw, sh);
    ctx.fillStyle = '#d6a449';
    for (let x = -sh; x < sw + sh; x += 84) {
      ctx.beginPath();
      ctx.moveTo(x, sh);
      ctx.lineTo(x + 40, sh);
      ctx.lineTo(x + 40 + sh, 0);
      ctx.lineTo(x + sh, 0);
      ctx.closePath();
      ctx.fill();
    }
    ctx.fillStyle = 'rgba(0,0,0,0.28)';
    for (let i = 0; i < 36; i++) ctx.fillRect(Math.random() * sw, Math.random() * sh, 2, 2);
    ctx.fillStyle = 'rgba(0,0,0,0.36)';
    ctx.fillRect(0, 0, sw, 5);
    ctx.fillRect(0, sh - 5, sw, 5);
  });
  const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, metalness: 0.2 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
  mesh.rotation.x = -Math.PI / 2;
  return mesh;
}

export { drawGlowingText, FONT };
