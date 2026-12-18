import * as THREE from 'three';
import { RULES } from '../../shared/gameConfig.js';
import {
  NIGHT,
  canvasTex,
  makeNeonSign,
  addGlow,
  makePuddle,
  makeHangingCable,
  makeACUnit,
  makeVendingMachine,
  makeJunctionBox,
} from './cityKit.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* -------------------------------------------------------------------------- */
/*                              程序化雨夜贴图                                 */
/* -------------------------------------------------------------------------- */

function drawWetField(ctx, w, h) {
  const rnd = rng(9271);
  const bg = ctx.createLinearGradient(0, 0, w, h);
  bg.addColorStop(0, '#141f22');
  bg.addColorStop(0.48, '#1d2b2d');
  bg.addColorStop(1, '#111c1f');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  // 雨后的大块混凝土板/石板：深色、错缝、有潮气的反光。
  const palette = ['#1c2b2e', '#223337', '#182629', '#203136', '#1a292b', '#253334'];
  const tw = 112;
  const th = 70;
  for (let row = 0; row * th < h + th; row++) {
    for (let col = -1; col * tw < w + tw; col++) {
      const x = col * tw + (row % 2 ? tw / 2 : 0) + 5;
      const y = row * th + 5;
      ctx.fillStyle = palette[Math.floor(rnd() * palette.length)];
      ctx.beginPath();
      ctx.roundRect(x, y, tw - 8, th - 8, 7);
      ctx.fill();
      // 顶缘被雨水照亮的一线。
      ctx.strokeStyle = 'rgba(175,218,214,0.07)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + 3);
      ctx.lineTo(x + tw - 16, y + 3);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(2,8,10,0.46)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x + 8, y + th - 10);
      ctx.lineTo(x + tw - 14, y + th - 10);
      ctx.stroke();
    }
  }

  // 裂缝
  ctx.strokeStyle = 'rgba(2,7,9,0.58)';
  for (let i = 0; i < 24; i++) {
    let x = rnd() * w;
    let y = rnd() * h;
    ctx.lineWidth = 1 + rnd() * 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    const count = 4 + Math.floor(rnd() * 8);
    for (let k = 0; k < count; k++) {
      x += (rnd() - 0.5) * 64;
      y += (rnd() - 0.25) * 34;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // 雨洼：不规则深色斑块 + 冷冷的天光。
  for (let i = 0; i < 18; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const rx = 34 + rnd() * 110;
    const ry = 16 + rnd() * 46;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
    g.addColorStop(0, 'rgba(5,20,26,0.66)');
    g.addColorStop(0.6, 'rgba(8,25,31,0.35)');
    g.addColorStop(1, 'rgba(8,25,31,0)');
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rnd() - 0.5) * 0.8);
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 霓虹在湿地上的碎反光。
  const glints = [
    { x: w * 0.12, y: h * 0.33, c: 'rgba(255,164,79,0.11)', r: 170 },
    { x: w * 0.74, y: h * 0.45, c: 'rgba(82,216,210,0.12)', r: 190 },
    { x: w * 0.9, y: h * 0.7, c: 'rgba(255,95,155,0.09)', r: 150 },
    { x: w * 0.3, y: h * 0.8, c: 'rgba(84,178,190,0.06)', r: 170 },
  ];
  for (const q of glints) {
    const g = ctx.createRadialGradient(q.x, q.y, 0, q.x, q.y, q.r);
    g.addColorStop(0, q.c);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(q.x, q.y, q.r, q.r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 细颗粒、砂石、油渍。
  for (let i = 0; i < 5200; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(173,204,199,0.05)' : 'rgba(0,4,6,0.13)';
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.2, 1 + rnd() * 1.5);
  }
  for (let i = 0; i < 7; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const g = ctx.createRadialGradient(x, y, 0, x, y, 60 + rnd() * 70);
    g.addColorStop(0, 'rgba(4,8,9,0.24)');
    g.addColorStop(1, 'rgba(4,8,9,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - 130, y - 130, 260, 260);
  }
}

function drawDarkCobble(ctx, w, h) {
  const rnd = rng(388);
  ctx.fillStyle = '#162226';
  ctx.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 44) {
    for (let x = 0; x < w; x += 58) {
      const off = (Math.floor(y / 44) % 2) * 29;
      ctx.fillStyle = ['#1c2a2d', '#1a272a', '#203034', '#152023'][Math.floor(rnd() * 4)];
      ctx.beginPath();
      ctx.roundRect(x + off + 4, y + 4, 49, 34, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,5,7,0.5)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
  for (let i = 0; i < 4500; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(157,197,192,0.045)' : 'rgba(0,0,0,0.15)';
    ctx.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
  }
}

function drawNightSkyline(ctx, w, h) {
  ctx.clearRect(0, 0, w, h);
  const rnd = rng(2027);
  // 低处的雾霾/远方霓虹光。
  const haze = ctx.createLinearGradient(0, h * 0.25, 0, h);
  haze.addColorStop(0, 'rgba(35,88,99,0)');
  haze.addColorStop(0.55, 'rgba(32,88,96,0.28)');
  haze.addColorStop(0.86, 'rgba(132,91,57,0.3)');
  haze.addColorStop(1, 'rgba(22,46,51,0.08)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, w, h);
  const darks = ['#071219', '#0a181e', '#0c1d24', '#0e2027', '#09151a'];
  let x = -30;
  const bases = [];
  while (x < w + 20) {
    const bw = 38 + rnd() * 110;
    const bh = 120 + rnd() * 290;
    const base = h - 34 + (rnd() - 0.5) * 20;
    const top = base - bh;
    ctx.fillStyle = darks[Math.floor(rnd() * darks.length)];
    ctx.fillRect(x, top, bw, bh + 80);
    // 楼顶天线、水箱
    ctx.fillStyle = '#09151a';
    if (rnd() > 0.55) ctx.fillRect(x + bw * 0.25, top - 18, 3, 18);
    if (rnd() > 0.72) ctx.fillRect(x + bw * 0.62, top - 28, 5, 28);
    // 窗
    const wy0 = top + 20;
    for (let yy = wy0; yy < base - 16; yy += 19) {
      for (let xx = x + 8; xx < x + bw - 8; xx += 15) {
        if (rnd() > 0.56) continue;
        const tone = rnd();
        ctx.fillStyle = tone > 0.76 ? 'rgba(104,213,210,0.72)' : tone > 0.28 ? 'rgba(255,190,115,0.6)' : 'rgba(255,231,178,0.42)';
        ctx.fillRect(xx, yy, 5, 8);
      }
    }
    // 小霓虹广告牌
    if (rnd() > 0.78 && bw > 70) {
      ctx.save();
      ctx.shadowBlur = 16;
      const c = rnd() > 0.5 ? NIGHT.pink : rnd() > 0.5 ? NIGHT.teal : NIGHT.amber;
      ctx.shadowColor = c;
      ctx.fillStyle = c;
      ctx.globalAlpha = 0.75;
      ctx.fillRect(x + bw * 0.18, top + 25, bw * 0.42, 34);
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = '#0b1a1d';
      ctx.font = '900 26px "Microsoft YaHei", sans-serif';
      ctx.fillText('猫', x + bw * 0.28, top + 52);
      ctx.restore();
    }
    bases.push({ x, w: bw, top });
    x += bw + 4 + rnd() * 14;
  }
  // 最底下一带暗影
  const floor = ctx.createLinearGradient(0, h - 170, 0, h);
  floor.addColorStop(0, 'rgba(4,12,16,0)');
  floor.addColorStop(1, 'rgba(4,12,16,0.92)');
  ctx.fillStyle = floor;
  ctx.fillRect(0, h - 170, w, 170);
}

function drawFacade(ctx, w, h, seed, wall = '#222a2d') {
  const rnd = rng(seed);
  // 大面积水泥墙 + 顶部暗角
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, wall);
  grad.addColorStop(0.5, '#1b2427');
  grad.addColorStop(1, '#111a1d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // 混凝土的潮渍、抹痕和砖缝
  for (let i = 0; i < 28; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(0,0,0,0.15)' : 'rgba(130,166,164,0.045)';
    ctx.fillRect(rnd() * w, rnd() * h, 10 + rnd() * 90, 2 + rnd() * 12);
  }
  ctx.strokeStyle = 'rgba(3,8,10,0.33)';
  ctx.lineWidth = 2;
  for (let y = 0; y < h; y += 58 + rnd() * 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y + (rnd() - 0.5) * 10);
    ctx.stroke();
  }
  // 从楼上往下流的雨痕
  for (let i = 0; i < 20; i++) {
    const x = rnd() * w;
    const y = rnd() * h * 0.55;
    const g = ctx.createLinearGradient(0, y, 0, y + 60 + rnd() * 140);
    g.addColorStop(0, 'rgba(1,7,8,0.26)');
    g.addColorStop(1, 'rgba(1,7,8,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x, y, 3 + rnd() * 7, 60 + rnd() * 140);
  }

  // 窗格
  const levels = Math.max(2, Math.round((h / w) * 2.8));
  const cols = Math.max(2, Math.round(w / 1.15));
  const padX = w * 0.09;
  const padTop = h * 0.07;
  const usableW = w - padX * 2;
  const usableH = h * 0.74;
  const cellW = usableW / cols;
  const cellH = usableH / levels;
  for (let r = 0; r < levels; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = padX + c * cellW + cellW * 0.18;
      const wy = padTop + r * cellH + cellH * 0.22;
      const ww = cellW * 0.64;
      const wh = cellH * 0.5;
      // 窗框/窗台
      ctx.fillStyle = '#091316';
      ctx.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
      ctx.fillStyle = 'rgba(104,133,134,0.25)';
      ctx.fillRect(wx - 6, wy + wh + 5, ww + 12, 3);
      const lit = rnd();
      if (lit > 0.64) {
        const warm = rnd() > 0.26;
        const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
        if (warm) {
          g.addColorStop(0, 'rgba(255,211,134,0.92)');
          g.addColorStop(0.58, 'rgba(191,124,64,0.7)');
          g.addColorStop(1, 'rgba(53,39,29,0.6)');
        } else {
          g.addColorStop(0, 'rgba(139,231,222,0.82)');
          g.addColorStop(0.6, 'rgba(43,112,121,0.64)');
          g.addColorStop(1, 'rgba(11,33,40,0.5)');
        }
        ctx.save();
        ctx.shadowColor = warm ? 'rgba(255,177,87,0.6)' : 'rgba(91,225,219,0.55)';
        ctx.shadowBlur = 16;
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.restore();
        // 窗里的百叶、晾衣线和花瓶剪影
        ctx.fillStyle = 'rgba(7,15,17,0.5)';
        for (let k = 0; k < 3; k++) ctx.fillRect(wx, wy + wh * (0.25 + k * 0.18), ww, 2);
        if (rnd() > 0.66) ctx.fillRect(wx + ww * 0.26, wy + wh * 0.6, ww * 0.14, wh * 0.4);
      } else if (lit > 0.3) {
        const g = ctx.createLinearGradient(0, wy, 0, wy + wh);
        g.addColorStop(0, '#12272e');
        g.addColorStop(1, '#071115');
        ctx.fillStyle = g;
        ctx.fillRect(wx, wy, ww, wh);
        ctx.fillStyle = 'rgba(124,177,183,0.1)';
        ctx.fillRect(wx + ww * 0.1, wy + 3, ww * 0.28, wh - 6);
      } else {
        ctx.fillStyle = '#050d11';
        ctx.fillRect(wx, wy, ww, wh);
        // 卷帘/铁栅
        ctx.strokeStyle = 'rgba(98,124,126,0.22)';
        ctx.lineWidth = 1.2;
        for (let k = 1; k < 6; k++) {
          ctx.beginPath();
          ctx.moveTo(wx, wy + (wh * k) / 6);
          ctx.lineTo(wx + ww, wy + (wh * k) / 6);
          ctx.stroke();
        }
      }
      ctx.strokeStyle = 'rgba(5,13,16,0.85)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(wx + ww * 0.5, wy);
      ctx.lineTo(wx + ww * 0.5, wy + wh);
      ctx.stroke();
      // 个别窗下的空调外机 / 花盆
      if (rnd() > 0.86) {
        ctx.fillStyle = '#273638';
        ctx.fillRect(wx - 4, wy + wh + 12, ww * 0.6, 17);
        ctx.fillStyle = '#0a1518';
        ctx.fillRect(wx, wy + wh + 15, ww * 0.26, 11);
      }
    }
  }
  // 落水管
  for (let i = 0; i < 2; i++) {
    const x = i === 0 ? w * 0.04 : w * 0.955;
    ctx.fillStyle = 'rgba(3,8,10,0.65)';
    ctx.fillRect(x, 0, 7, h);
    ctx.fillStyle = 'rgba(119,154,156,0.18)';
    ctx.fillRect(x + 2, 0, 2, h);
    ctx.fillStyle = 'rgba(3,8,10,0.7)';
    for (let y = 70; y < h; y += 130) ctx.fillRect(x - 3, y, 13, 4);
  }
  // 墙面涂鸦/旧海报的一小块残痕
  ctx.save();
  ctx.translate(w * (0.25 + rnd() * 0.4), h * (0.48 + rnd() * 0.2));
  ctx.rotate((rnd() - 0.5) * 0.2);
  ctx.globalAlpha = 0.25;
  ctx.fillStyle = rnd() > 0.5 ? '#f8d79c' : '#8fc5c0';
  ctx.fillRect(0, 0, w * 0.19, h * 0.085);
  ctx.fillStyle = '#111b1e';
  ctx.font = '900 18px "Microsoft YaHei", sans-serif';
  ctx.fillText(rnd() > 0.5 ? '猫街 04' : 'NO CATS?', 8, 23);
  ctx.restore();
  // 雨滴、斑点
  for (let i = 0; i < 220; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(199,230,225,0.045)' : 'rgba(0,0,0,0.2)';
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 4);
  }
}

function makeBuilding({ x, z, rotY = 0, width, depth = 2.8, height, seed, wall }) {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#101a1e', roughness: 0.92, metalness: 0.05 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), bodyMat);
  body.position.y = height / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  const fw = 512;
  const fh = Math.max(256, Math.min(1024, Math.round((fw * height) / width)));
  const facadeTex = canvasTex(fw, fh, (ctx, w, h) => drawFacade(ctx, w, h, seed, wall));
  const frontMat = new THREE.MeshStandardMaterial({
    map: facadeTex,
    emissive: '#ffffff',
    emissiveMap: facadeTex,
    emissiveIntensity: 0.72,
    roughness: 0.86,
    metalness: 0,
  });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.05, height - 0.06), frontMat);
  front.position.set(0, height / 2, depth / 2 + 0.012);
  g.add(front);

  // 檐口 / 压顶
  const capMat = new THREE.MeshStandardMaterial({ color: '#0d181b', roughness: 0.84, metalness: 0.22 });
  const cap = new THREE.Mesh(new THREE.BoxGeometry(width + 0.28, 0.18, depth + 0.34), capMat);
  cap.position.y = height + 0.08;
  cap.castShadow = true;
  g.add(cap);

  // 落水管 + 电缆
  const pipeMat = new THREE.MeshStandardMaterial({ color: '#1c2a2d', roughness: 0.54, metalness: 0.5 });
  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, height, 6), pipeMat);
  pipe.position.set(width * 0.46, height / 2, depth / 2 + 0.06);
  g.add(pipe);

  // 壁挂空调外机：几台
  const acs = 1 + (seed % 3 === 0 ? 1 : 0);
  for (let i = 0; i < acs; i++) {
    const ac = makeACUnit(1.02 + (i % 2) * 0.08, 0.67, 0.4);
    ac.position.set((i === 0 ? -1 : 1) * width * (0.16 + (seed % 4) * 0.025), 2.8 + ((seed + i * 13) % 20) * 0.1, depth / 2 + 0.25);
    g.add(ac);
  }

  // 底层店铺的小雨棚
  if (seed % 3 !== 0) {
    const awColors = ['#4c272b', '#1c383a', '#3b2b3f', '#4b3420'];
    const aw = new THREE.Mesh(
      new THREE.BoxGeometry(width * (0.34 + (seed % 4) * 0.04), 0.075, 0.85),
      new THREE.MeshStandardMaterial({ color: awColors[seed % awColors.length], roughness: 0.92 }),
    );
    aw.position.set(-width * 0.2 + (seed % 5) * width * 0.08, 2.55, depth / 2 + 0.43);
    aw.rotation.x = 0.09;
    g.add(aw);
    const lightStrip = new THREE.Mesh(
      new THREE.BoxGeometry(width * 0.25, 0.045, 0.06),
      new THREE.MeshBasicMaterial({ color: seed % 2 ? NIGHT.amber : NIGHT.teal, transparent: true, opacity: 0.55, toneMapped: false }),
    );
    lightStrip.position.set(aw.position.x, 2.46, depth / 2 + 0.49);
    g.add(lightStrip);
  }

  // 屋顶简单设备剪影
  const roofBox = new THREE.Mesh(new THREE.BoxGeometry(width * 0.28, 0.55 + (seed % 3) * 0.15, depth * 0.32), capMat);
  roofBox.position.set(width * 0.2, height + 0.42, -depth * 0.12);
  g.add(roofBox);

  g.position.set(x, 0, z);
  g.rotation.y = rotY;
  return g;
}

/* -------------------------------------------------------------------------- */
/*                                场边小道具                                   */
/* -------------------------------------------------------------------------- */

function makeDumpster(color = '#243a3e') {
  const g = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color, roughness: 0.6, metalness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: '#0b1517', roughness: 0.6, metalness: 0.4 });
  const bin = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.9, 0.95), body);
  bin.position.y = 0.62;
  bin.castShadow = true;
  bin.receiveShadow = true;
  g.add(bin);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.12, 1.02), dark);
  lid.position.set(0, 1.11, -0.02);
  lid.rotation.x = -0.12;
  lid.castShadow = true;
  g.add(lid);
  for (const x of [-0.6, 0.6]) {
    for (const z of [-0.3, 0.3]) {
      const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 12), dark);
      wheel.rotation.z = Math.PI / 2;
      wheel.position.set(x, 0.12, z);
      g.add(wheel);
    }
  }
  const label = new THREE.Mesh(
    new THREE.PlaneGeometry(0.56, 0.28),
    new THREE.MeshBasicMaterial({ color: '#b28e58', toneMapped: false, transparent: true, opacity: 0.55 }),
  );
  label.position.set(0.18, 0.57, 0.481);
  g.add(label);
  return g;
}

function makeCrateStack(seed = 3) {
  const g = new THREE.Group();
  const rnd = rng(seed);
  const wood = new THREE.MeshStandardMaterial({ color: '#423126', roughness: 0.94 });
  const mark = new THREE.MeshStandardMaterial({ color: '#b18a58', roughness: 0.95 });
  for (let i = 0; i < 3; i++) {
    const s = 0.55 + rnd() * 0.35;
    const b = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), wood);
    b.position.set((rnd() - 0.5) * 0.65, s / 2 + i * 0.46, (rnd() - 0.5) * 0.4);
    b.rotation.y = (rnd() - 0.5) * 0.4;
    b.castShadow = true;
    b.receiveShadow = true;
    g.add(b);
    const tape = new THREE.Mesh(new THREE.BoxGeometry(s * 0.18, s * 0.035, s + 0.02), mark);
    tape.position.copy(b.position);
    tape.rotation.copy(b.rotation);
    tape.position.y += s * 0.44;
    g.add(tape);
  }
  return g;
}

function makeTrashPile(seed = 5) {
  const g = new THREE.Group();
  const rnd = rng(seed);
  const bagMat = new THREE.MeshStandardMaterial({ color: '#101719', roughness: 0.74, metalness: 0.04 });
  for (let i = 0; i < 5; i++) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.24 + rnd() * 0.13, 10, 8), bagMat);
    m.scale.set(1 + rnd() * 0.35, 0.72 + rnd() * 0.3, 0.9 + rnd() * 0.25);
    m.position.set((rnd() - 0.5) * 0.85, 0.18 + rnd() * 0.1, (rnd() - 0.5) * 0.55);
    m.rotation.y = rnd() * 2;
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

function makeStreetLamp() {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#142125', roughness: 0.55, metalness: 0.55 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.08, 5.1, 8), metal);
  pole.position.y = 2.55;
  pole.castShadow = true;
  g.add(pole);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.19, 0.28, 10), metal);
  base.position.y = 0.14;
  g.add(base);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.06), metal);
  arm.position.set(0.4, 5.05, 0);
  g.add(arm);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.25, 0.18, 16, 1, true), metal);
  shade.position.set(0.8, 4.92, 0);
  g.add(shade);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.085, 10, 8),
    new THREE.MeshBasicMaterial({ color: '#ffe1a1', toneMapped: false }),
  );
  bulb.position.set(0.8, 4.8, 0);
  g.add(bulb);
  addGlow(g, '#ffb968', 2.4, 2.4, 0.65, [0.8, 4.78, 0]);
  const pl = new THREE.PointLight('#ffb869', 30, 15, 2);
  pl.position.set(0.8, 4.7, 0);
  g.add(pl);
  return g;
}

function makeSteelFence(scene) {
  const halfW = RULES.arenaHalfW;
  const halfD = RULES.arenaHalfD;
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({ color: '#26383b', roughness: 0.45, metalness: 0.6 });
  const postGeo = new THREE.BoxGeometry(0.13, 0.72, 0.13);
  const railGeoX = new THREE.BoxGeometry(halfW * 2, 0.08, 0.09);
  const railGeoZ = new THREE.BoxGeometry(0.09, 0.08, halfD * 2);
  const putPost = (x, z) => {
    const p = new THREE.Mesh(postGeo, metal);
    p.position.set(x, 0.36, z);
    p.castShadow = true;
    g.add(p);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.05, 0.19), metal);
    cap.position.set(x, 0.74, z);
    g.add(cap);
  };
  const step = 1.72;
  for (let x = -halfW; x <= halfW + 0.01; x += step) {
    putPost(x, -halfD);
    putPost(x, halfD);
  }
  for (let z = -halfD + step; z < halfD - 0.1; z += step) {
    putPost(-halfW, z);
    putPost(halfW, z);
  }
  for (const z of [-halfD, halfD]) {
    for (const y of [0.32, 0.58]) {
      const r = new THREE.Mesh(railGeoX, metal);
      r.position.set(0, y, z);
      r.castShadow = true;
      g.add(r);
    }
  }
  for (const x of [-halfW, halfW]) {
    for (const y of [0.32, 0.58]) {
      const r = new THREE.Mesh(railGeoZ, metal);
      r.position.set(x, y, 0);
      r.castShadow = true;
      g.add(r);
    }
  }
  // 一圈很细的青色灯带：标出战斗区的边界。
  const glowMat = new THREE.MeshBasicMaterial({ color: '#55cec7', transparent: true, opacity: 0.34, toneMapped: false, depthWrite: false });
  for (const z of [-halfD, halfD]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2, 0.018, 0.018), glowMat);
    line.position.set(0, 0.62, z);
    g.add(line);
  }
  for (const x of [-halfW, halfW]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.018, halfD * 2), glowMat);
    line.position.set(x, 0.62, 0);
    g.add(line);
  }
  scene.add(g);
  return g;
}

function makeRain(scene) {
  const count = 380;
  const rnd = rng(704);
  const pos = new Float32Array(count * 6);
  const drops = [];
  for (let i = 0; i < count; i++) {
    drops.push({
      x: (rnd() - 0.5) * 37,
      y: rnd() * 17,
      z: -20 + rnd() * 36,
      len: 0.28 + rnd() * 0.45,
      vel: 9 + rnd() * 7,
    });
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const mat = new THREE.LineBasicMaterial({ color: '#a2d1da', transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending });
  const lines = new THREE.LineSegments(geo, mat);
  lines.frustumCulled = false;
  lines.renderOrder = 3;
  scene.add(lines);
  return (dt) => {
    for (let i = 0; i < count; i++) {
      const d = drops[i];
      d.y -= d.vel * dt;
      if (d.y < 0) {
        d.y = 14 + rnd() * 4;
        d.x = (rnd() - 0.5) * 37;
        d.z = -20 + rnd() * 36;
      }
      const j = i * 6;
      pos[j] = d.x;
      pos[j + 1] = d.y;
      pos[j + 2] = d.z;
      pos[j + 3] = d.x + 0.045;
      pos[j + 4] = d.y - d.len;
      pos[j + 5] = d.z + 0.055;
    }
    geo.attributes.position.needsUpdate = true;
  };
}

/* -------------------------------------------------------------------------- */
/*                                  主场景                                     */
/* -------------------------------------------------------------------------- */

export function buildArena(scene) {
  const halfW = RULES.arenaHalfW;
  const halfD = RULES.arenaHalfD;

  // 夜空：上方深蓝黑，靠近地平线带一点橙色雾气。
  const skyGeo = new THREE.SphereGeometry(110, 32, 16);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      topColor: { value: new THREE.Color('#050e1c') },
      midColor: { value: new THREE.Color('#112a38') },
      bottomColor: { value: new THREE.Color('#3a342d') },
    },
    vertexShader: [
      'varying vec3 vWorld;',
      'void main(){ vec4 w = modelMatrix * vec4(position,1.0); vWorld = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    ].join('\n'),
    fragmentShader: [
      'uniform vec3 topColor; uniform vec3 midColor; uniform vec3 bottomColor; varying vec3 vWorld;',
      'void main(){ float h = normalize(vWorld).y; vec3 c = mix(bottomColor, midColor, smoothstep(-0.02, 0.15, h)); c = mix(c, topColor, smoothstep(0.1, 0.65, h)); gl_FragColor = vec4(c,1.0); }',
    ].join('\n'),
  });
  const sky = new THREE.Mesh(skyGeo, skyMat);
  scene.add(sky);
  scene.fog = new THREE.Fog('#07151b', 22, 74);

  // 远景城市的剪影环。
  const skylineTex = canvasTex(2048, 512, drawNightSkyline);
  skylineTex.wrapS = THREE.RepeatWrapping;
  skylineTex.repeat.set(2, 1);
  const skyline = new THREE.Mesh(
    new THREE.CylinderGeometry(44, 44, 16, 72, 1, true),
    new THREE.MeshBasicMaterial({
      map: skylineTex,
      transparent: true,
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      toneMapped: true,
    }),
  );
  skyline.position.y = 6.5;
  skyline.renderOrder = -3;
  scene.add(skyline);

  // 外围湿漉漉的砖石广场。
  const plazaTex = canvasTex(512, 512, drawDarkCobble, [5, 4]);
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(66, 52),
    new THREE.MeshStandardMaterial({ map: plazaTex, roughness: 0.46, metalness: 0.16, color: '#aab8b9' }),
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.y = -0.045;
  plaza.receiveShadow = true;
  scene.add(plaza);

  // 战斗场地：雨后深色石板，略有镜面反射的潮湿感。
  const fieldTex = canvasTex(1024, 720, drawWetField);
  const field = new THREE.Mesh(
    new THREE.PlaneGeometry(halfW * 2, halfD * 2),
    new THREE.MeshStandardMaterial({ map: fieldTex, roughness: 0.3, metalness: 0.22, color: '#d5e0de' }),
  );
  field.rotation.x = -Math.PI / 2;
  field.position.y = 0;
  field.receiveShadow = true;
  scene.add(field);

  // 场地边沿的深色压边。
  const curbMat = new THREE.MeshStandardMaterial({ color: '#111c1e', roughness: 0.48, metalness: 0.3 });
  for (const z of [-halfD - 0.08, halfD + 0.08]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(halfW * 2 + 0.8, 0.16, 0.28), curbMat);
    b.position.set(0, 0.02, z);
    b.receiveShadow = true;
    scene.add(b);
  }
  for (const x of [-halfW - 0.08, halfW + 0.08]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.16, halfD * 2 + 0.8), curbMat);
    b.position.set(x, 0.02, 0);
    b.receiveShadow = true;
    scene.add(b);
  }

  for (const p of [
    [-4.2, -1.5, 1.9, 0.66, 0.55],
    [4.0, 2.35, 1.55, 0.55, 0.58],
    [-7.0, 4.0, 1.45, 0.48, 0.5],
    [7.5, -4.3, 1.5, 0.5, 0.58],
    [0.2, 5.5, 1.25, 0.42, 0.55],
    [-1.9, -5.7, 1.35, 0.45, 0.52],
    [9.9, 1.9, 0.8, 0.35, 0.55],
    [-10.0, -2.0, 0.85, 0.35, 0.5],
  ]) {
    scene.add(makePuddle(p[0], p[1], p[2], p[3], p[4], 0.015));
  }

  makeSteelFence(scene);

  // ---------- 围住场地的旧城街区 ----------
  const wallColors = ['#252e31', '#2e2c2b', '#202b2e', '#2c3133', '#252829'];
  const north = [
    [-20.6, 5.4, 7.4], [-14.8, 5.4, 6.2], [-8.9, 5.4, 8.0], [-3.2, 5.4, 5.8],
    [2.5, 5.4, 7.0], [8.1, 5.4, 5.5], [13.8, 5.6, 7.6], [19.8, 5.2, 6.4],
  ];
  north.forEach(([x, w, h], i) => {
    scene.add(makeBuilding({ x, z: 17.65, rotY: Math.PI, width: w, height: h, seed: 101 + i * 19, wall: wallColors[i % 5] }));
  });
  const south = [
    [-20.1, 5.4, 6.2], [-14.2, 5.3, 7.4], [-8.4, 5.3, 5.6], [-2.8, 5.2, 7.8],
    [3.0, 5.2, 6.0], [8.5, 5.2, 7.1], [14.0, 5.3, 5.7], [19.6, 5.1, 6.8],
  ];
  south.forEach(([x, w, h], i) => {
    scene.add(makeBuilding({ x, z: -17.65, rotY: 0, width: w, height: h, seed: 151 + i * 23, wall: wallColors[(i + 2) % 5] }));
  });
  // 左右侧墙（沿 z 方向排开）
  for (const sideX of [-1, 1]) {
    for (const [cz, w, h, seed] of [[-10.3, 6.5, 6.8, 501], [0, 6.2, 8.3, 527], [10.2, 6.5, 6.1, 551]]) {
      scene.add(
        makeBuilding({
          x: sideX * 17.65,
          z: cz,
          rotY: sideX < 0 ? Math.PI / 2 : -Math.PI / 2,
          width: w,
          height: h + (sideX > 0 ? 0.6 : 0),
          seed: seed + (sideX > 0 ? 9 : 0),
          wall: wallColors[(seed + (sideX > 0 ? 1 : 0)) % 5],
        }),
      );
    }
  }

  // ---------- 霓虹招牌 ----------
  const neonNodes = [];
  const signs = [
    { text: '喵面馆', sub: 'NOODLES · OPEN LATE', x: -6.9, y: 4.9, z: 15.55, width: 3.45, color: NIGHT.amber, fontSize: 150, light: 46, lightDistance: 20 },
    { text: '24H', sub: 'NEKO MART', x: 6.8, y: 4.65, z: 15.55, width: 3.35, color: NIGHT.teal, fontSize: 150, light: 40, lightDistance: 20 },
    { text: '夜猫', vertical: true, x: 11.25, y: 4.75, z: 15.55, width: 1.16, color: NIGHT.pink, fontSize: 140, light: 25, lightDistance: 17 },
    { text: '猫街', vertical: true, x: -11.3, y: 4.55, z: 15.55, width: 1.16, color: NIGHT.amber, fontSize: 140, light: 18, lightDistance: 17 },
    { text: 'BAR', sub: 'SMELL THE RAIN', x: 1.0, y: 5.75, z: 15.15, width: 1.35, color: NIGHT.pink, fontSize: 110 },
    { text: 'PSPSPS', x: 15.55, y: 3.8, z: -3.8, rotationY: -Math.PI / 2, width: 2.7, color: NIGHT.teal, fontSize: 78, light: 18, lightDistance: 16 },
    { text: 'ハキミ', vertical: true, x: -15.55, y: 4.25, z: 4.4, rotationY: Math.PI / 2, width: 1.1, color: NIGHT.pink, fontSize: 130 },
    { text: 'OPEN', x: -15.55, y: 3.0, z: -7.2, rotationY: Math.PI / 2, width: 1.8, color: NIGHT.amber, fontSize: 100 },
  ];
  for (const s of signs) {
    const node = makeNeonSign({ ...s, position: [s.x, s.y, s.z], rotationY: s.rotationY ?? Math.PI, glow: 0.42 });
    scene.add(node);
    neonNodes.push({ node, phase: neonNodes.length * 1.7, speed: 0.7 + (neonNodes.length % 3) * 0.21 });
  }

  // 小而旧的街名牌。
  const streetName = makeNeonSign({
    text: 'SECTOR 04',
    color: '#c8b58e',
    width: 1.6,
    fontSize: 65,
    border: false,
    glow: 0,
    backing: true,
    light: 0,
    position: [-12.4, 2.75, 15.6],
    rotationY: Math.PI,
  });
  scene.add(streetName);

  // ---------- 街角道具 ----------
  const dump = makeDumpster('#20383b');
  dump.position.set(13.4, 0, 12.6);
  dump.rotation.y = -0.18;
  scene.add(dump);

  const dump2 = makeDumpster('#3b2d2c');
  dump2.position.set(-13.9, 0, 11.2);
  dump2.rotation.y = 0.15;
  scene.add(dump2);

  const crates = makeCrateStack(3);
  crates.position.set(-11.6, 0, 12.0);
  crates.rotation.y = 0.25;
  scene.add(crates);
  const crates2 = makeCrateStack(9);
  crates2.position.set(11.5, 0, -10.2);
  crates2.rotation.y = -0.35;
  scene.add(crates2);

  const trash = makeTrashPile(5);
  trash.position.set(10.35, 0, 11.25);
  scene.add(trash);
  const trash2 = makeTrashPile(11);
  trash2.position.set(-12.2, 0, -10.5);
  scene.add(trash2);

  const vend = makeVendingMachine({ color: NIGHT.teal, label: '24H' });
  vend.position.set(8.6, 0, 12.25);
  vend.rotation.y = Math.PI + 0.05;
  vend.scale.setScalar(0.92);
  scene.add(vend);
  addGlow(scene, NIGHT.teal, 3.0, 2.4, 0.18, [8.2, 1.5, 11.6]);
  const vendLight = new THREE.PointLight(NIGHT.teal, 13, 10, 2);
  vendLight.position.set(8.4, 1.5, 11.4);
  scene.add(vendLight);

  const box1 = makeJunctionBox(0.62, 0.9, 0.3, '#2a383a');
  box1.position.set(-8.4, 1.35, 15.7);
  box1.rotation.y = Math.PI;
  scene.add(box1);
  const box2 = makeJunctionBox(0.48, 0.68, 0.24, '#2d3839');
  box2.position.set(15.7, 1.25, 5.25);
  box2.rotation.y = -Math.PI / 2;
  scene.add(box2);

  const lamp = makeStreetLamp();
  lamp.position.set(-13.0, 0, 10.6);
  lamp.rotation.y = -0.52;
  scene.add(lamp);

  // 几根从墙头跨过街区的灯串。
  scene.add(makeHangingCable([-15.1, 6.7, 13.8], [15.0, 6.25, 13.8], { sag: 1.5, radius: 0.018, bulbs: true, bulbCount: 25 }));
  scene.add(makeHangingCable([-14.4, 5.9, 11.8], [14.6, 5.5, 11.6], { sag: 1.15, radius: 0.014, bulbs: true, bulbColor: '#ffce85', bulbCount: 20 }));
  scene.add(makeHangingCable([-15.0, 5.2, 3.3], [-15.0, 5.5, -11.7], { sag: 0.9, radius: 0.014 }));
  scene.add(makeHangingCable([15.0, 5.8, 8.5], [15.0, 5.5, -9.5], { sag: 1.1, radius: 0.014 }));
  // 细电源线
  for (let i = 0; i < 6; i++) {
    const y = 2.6 + i * 0.42;
    scene.add(makeHangingCable([-15.8, y, 14.5], [-4.5 + i, y + 0.4, 14.8], { sag: 0.28, radius: 0.012 }));
  }

  // 街角墙根的一点绿色（不是草地，是砖缝里的野草）。
  const weedMat = new THREE.MeshStandardMaterial({ color: '#34513d', roughness: 1 });
  for (const [x, z, s] of [[-13.3, 8.9, 1], [13.5, 8.95, 1.25], [12.8, -8.9, 0.8], [-12.8, -8.9, 1.1], [-15.2, 6.1, 0.8]]) {
    for (let i = 0; i < 5; i++) {
      const bl = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.24 + i * 0.025, 5), weedMat);
      bl.position.set(x + (i - 2) * 0.12, 0.13, z + ((i * 7) % 3) * 0.1);
      bl.rotation.z = (i - 2) * 0.14;
      scene.add(bl);
      void s;
    }
  }

  // ---------- 灯光 ----------
  const hemi = new THREE.HemisphereLight('#6b9bb0', '#151b1d', 0.98);
  scene.add(hemi);

  // 冷色的“天光”主方向光（也负责主要阴影）
  const sun = new THREE.DirectionalLight('#b7daea', 2.25);
  sun.position.set(-9, 18, 7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -17;
  sun.shadow.camera.right = 17;
  sun.shadow.camera.top = 14;
  sun.shadow.camera.bottom = -14;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 55;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
  scene.add(sun.target);
  sun.target.position.set(0, 0, 0);

  const fill = new THREE.DirectionalLight('#55b2c9', 0.68);
  fill.position.set(8, 7, -12);
  scene.add(fill);

  // 一点暖色正面补光，把猫从深色背景里托出来。
  const amberFill = new THREE.DirectionalLight('#ffc18a', 1.25);
  amberFill.position.set(-7, 5, 11);
  scene.add(amberFill);

  // 场地正上方的一盏冷白工业灯：给中间的战斗区足够的可读亮度。
  const arenaKey = new THREE.PointLight('#d3edf3', 100, 26, 2);
  arenaKey.position.set(0.8, 7.8, -2.2);
  scene.add(arenaKey);

  // 主招牌附近的暖光/粉光，把雨后的地面点亮。
  const amberWash = new THREE.PointLight(NIGHT.amber, 35, 24, 2);
  amberWash.position.set(-7.3, 4.2, 12.8);
  scene.add(amberWash);
  const cyanWash = new THREE.PointLight(NIGHT.teal, 24, 21, 2);
  cyanWash.position.set(6.8, 4.0, 12.4);
  scene.add(cyanWash);
  const pinkWash = new THREE.PointLight(NIGHT.pink, 19, 18, 2);
  pinkWash.position.set(11.5, 3.6, 11.8);
  scene.add(pinkWash);

  // ---------- 细雨 ----------
  const updateRain = makeRain(scene);

  scene.userData.arenaUpdate = (dt, time) => {
    updateRain(dt);
    neonNodes.forEach((n, i) => {
      const flicker = 0.9 + 0.06 * Math.sin(time * (2.1 + i * 0.37) + n.phase) + (Math.sin(time * 13 + n.phase * 2) > 0.97 ? -0.22 : 0);
      if (n.node.userData.light) n.node.userData.light.intensity = n.node.userData.lightBase * Math.max(0.3, flicker);
      n.node.userData.mat.opacity = n.node.userData.opacity * Math.max(0.4, 0.93 + 0.07 * Math.sin(time * n.speed + n.phase));
    });
  };

  return { field, sky, sun };
}
