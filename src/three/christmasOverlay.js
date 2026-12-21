import * as THREE from 'three';

/**
 * 5% 概率出现的「雪地圣诞节」彩蛋叠层：
 * 雪地覆盖 + 飘雪 + 雪人 + 发光南瓜头 + 圣诞树 + 礼物盒 + 彩灯串 + 雪坡。
 * 纯装饰，不影响战斗判定；所有贴图都通过 kit.tex 登记，随场景一起释放。
 */

const FONT = '"Microsoft YaHei UI", "Microsoft YaHei", sans-serif';

function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...extra });
}

function makeSnowman() {
  const g = new THREE.Group();
  const snow = std('#f7fbff', { roughness: 0.92 });
  const ballGeo = new THREE.SphereGeometry(1, 20, 14);
  const b1 = new THREE.Mesh(ballGeo, snow);
  b1.scale.setScalar(0.62);
  b1.position.y = 0.56;
  b1.castShadow = true;
  const b2 = new THREE.Mesh(ballGeo, snow);
  b2.scale.setScalar(0.46);
  b2.position.y = 1.32;
  b2.castShadow = true;
  const b3 = new THREE.Mesh(ballGeo, snow);
  b3.scale.setScalar(0.34);
  b3.position.y = 1.93;
  b3.castShadow = true;
  g.add(b1, b2, b3);

  // 煤球眼睛 + 嘴 + 纽扣
  const coal = new THREE.MeshBasicMaterial({ color: '#241712' });
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), coal);
    eye.position.set(sx * 0.115, 2.02, 0.3);
    g.add(eye);
  }
  for (let i = 0; i < 4; i++) {
    const dot = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 5), coal);
    dot.position.set((i - 1.5) * 0.075, 1.83 - Math.abs(i - 1.5) * 0.025, 0.31);
    g.add(dot);
  }
  for (let i = 0; i < 3; i++) {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 6), coal);
    btn.position.set(0, 1.42 - i * 0.3, 0.45 - i * 0.085);
    g.add(btn);
  }

  // 胡萝卜鼻子
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.42, 8), std('#f28b2c'));
  nose.rotation.x = Math.PI / 2;
  nose.position.set(0, 1.95, 0.52);
  g.add(nose);

  // 红围巾
  const scarf = new THREE.Mesh(
    new THREE.TorusGeometry(0.38, 0.085, 8, 22),
    std('#d64032', { roughness: 0.72 }),
  );
  scarf.rotation.x = Math.PI / 2;
  scarf.position.set(0, 1.63, 0);
  g.add(scarf);
  const scarfTail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.52, 0.08), std('#d64032', { roughness: 0.72 }));
  scarfTail.position.set(0.28, 1.38, 0.3);
  scarfTail.rotation.z = -0.2;
  g.add(scarfTail);

  // 树枝手臂
  const twig = std('#6f4528', { roughness: 0.95 });
  for (const sx of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.04, 0.95, 6), twig);
    arm.position.set(sx * 0.82, 1.56, 0);
    arm.rotation.z = sx * -1.02;
    g.add(arm);
    const finger = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.25, 0.34, 6), twig);
    finger.scale.setScalar(0.032);
    finger.position.set(sx * 1.14, 1.86, 0);
    finger.rotation.z = sx * -0.5;
    g.add(finger);
  }

  // 黑色礼帽 + 红帽带
  const hat = new THREE.Group();
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 18), coal);
  brim.position.y = 0.02;
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.42, 16), coal);
  crown.position.y = 0.25;
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.255, 0.262, 0.1, 16), std('#e04a36'));
  band.position.y = 0.1;
  hat.add(brim, crown, band);
  hat.position.set(0, 2.21, 0);
  hat.rotation.z = 0.08;
  g.add(hat);

  return g;
}

function makePumpkin(kit, radius, withSantaHat = false) {
  const g = new THREE.Group();
  const tex = kit.tex(256, 256, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#ffb24a');
    grad.addColorStop(0.55, '#f07c22');
    grad.addColorStop(1, '#c75616');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 8; i++) {
      const x = (i + 0.5) / 8 * w;
      const rg = ctx.createLinearGradient(x - 16, 0, x + 16, 0);
      rg.addColorStop(0, 'rgba(120,46,8,0)');
      rg.addColorStop(0.5, 'rgba(110,40,6,0.42)');
      rg.addColorStop(1, 'rgba(120,46,8,0)');
      ctx.fillStyle = rg;
      ctx.fillRect(x - 16, 0, 32, h);
    }
  });
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(radius, 18, 12),
    std('#ffffff', { map: tex, roughness: 0.72, emissive: new THREE.Color('#7a2c08'), emissiveIntensity: 0.18 }),
  );
  body.scale.set(1.05, 0.82, 0.95);
  body.position.y = radius * 0.78;
  body.castShadow = true;
  g.add(body);

  // 南瓜柄
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.1, radius * 0.16, radius * 0.36, 7), std('#5d6a2c'));
  stem.position.y = radius * 1.52;
  stem.rotation.z = 0.16;
  g.add(stem);

  // 发光南瓜灯脸（朝 +z，摆放时转向镜头）
  const glow = new THREE.MeshBasicMaterial({ color: '#ffd65e', toneMapped: false });
  const eyeGeo = new THREE.CircleGeometry(radius * 0.15, 3);
  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, glow);
    eye.position.set(sx * radius * 0.32, radius * 0.9, radius * 0.87);
    eye.rotation.z = sx * -0.18;
    g.add(eye);
  }
  const mouth = new THREE.Mesh(new THREE.PlaneGeometry(radius * 0.62, radius * 0.24), glow);
  mouth.position.set(0, radius * 0.55, radius * 0.9);
  g.add(mouth);
  for (let i = 0; i < 3; i++) {
    const tooth = new THREE.Mesh(new THREE.PlaneGeometry(radius * 0.1, radius * 0.14), std('#e57a20'));
    tooth.material.color.set('#e57a20');
    tooth.position.set((i - 1) * radius * 0.18, radius * 0.62, radius * 0.905);
    g.add(tooth);
  }
  const nose = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.08, 3), glow);
  nose.position.set(0, radius * 0.78, radius * 0.93);
  g.add(nose);

  if (withSantaHat) {
    const hat = new THREE.Group();
    const red = std('#d83a32', { roughness: 0.7 });
    const white = std('#fff8ee', { roughness: 0.85 });
    const brim = new THREE.Mesh(new THREE.TorusGeometry(radius * 0.3, radius * 0.09, 7, 18), white);
    brim.rotation.x = Math.PI / 2;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(radius * 0.28, radius * 0.65, 14), red);
    cone.position.y = radius * 0.32;
    cone.rotation.z = 0.22;
    const pom = new THREE.Mesh(new THREE.SphereGeometry(radius * 0.12, 8, 6), white);
    pom.position.set(radius * 0.16, radius * 0.66, 0);
    hat.add(brim, cone, pom);
    hat.position.y = radius * 1.32;
    hat.rotation.z = -0.12;
    g.add(hat);
  }
  return g;
}

function makeGift(w, h, d, boxColor, ribbonColor) {
  const g = new THREE.Group();
  const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(boxColor, { roughness: 0.7 }));
  box.position.y = h / 2;
  box.castShadow = true;
  g.add(box);
  const ribbon = std(ribbonColor, { roughness: 0.55, metalness: 0.2 });
  const r1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.16, h + 0.02, d + 0.02), ribbon);
  r1.position.y = h / 2;
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, h + 0.02, d * 0.16), ribbon);
  r2.position.y = h / 2;
  const lid = new THREE.Mesh(new THREE.BoxGeometry(w * 1.06, 0.06, d * 1.06), ribbon);
  lid.position.y = h + 0.015;
  g.add(r1, r2, lid);
  for (const sx of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(Math.min(w, d) * 0.2, 0.035, 6, 12), ribbon);
    loop.position.set(sx * Math.min(w, d) * 0.17, h + 0.16, 0);
    loop.rotation.y = Math.PI / 2;
    loop.rotation.x = sx * 0.5;
    g.add(loop);
  }
  return g;
}

function makeChristmasTree() {
  const g = new THREE.Group();
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.26, 0.95, 10), std('#6b3f26'));
  trunk.position.y = 0.48;
  trunk.castShadow = true;
  g.add(trunk);

  const greens = ['#2c6b40', '#34794a', '#3d8752', '#47935a'];
  const tiers = [
    { y: 1.5, r: 1.45, h: 1.55 },
    { y: 2.35, r: 1.18, h: 1.4 },
    { y: 3.12, r: 0.92, h: 1.25 },
    { y: 3.85, r: 0.64, h: 1.1 },
  ];
  for (let i = 0; i < tiers.length; i++) {
    const t = tiers[i];
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(t.r, t.h, 12, 1, false),
      std(greens[i % greens.length], { roughness: 0.78, flatShading: true }),
    );
    cone.position.y = t.y;
    cone.castShadow = true;
    g.add(cone);
  }

  // 金色彩带
  const gold = new THREE.MeshBasicMaterial({ color: '#ffd46a', toneMapped: false });
  for (const [y, r] of [[1.35, 1.08], [2.25, 0.92], [3.05, 0.68], [3.78, 0.44]]) {
    const garland = new THREE.Mesh(new THREE.TorusGeometry(r, 0.035, 6, 26), gold);
    garland.rotation.x = Math.PI / 2;
    garland.rotation.z = 0.08;
    garland.position.y = y;
    g.add(garland);
  }

  // 彩球装饰
  const ballColors = ['#e84b3c', '#ffd15c', '#fff3d6', '#7fc8e8', '#ff8c5a'];
  let bi = 0;
  for (let tier = 0; tier < tiers.length; tier++) {
    const t = tiers[tier];
    const count = 7 - tier;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + tier * 0.7;
      const rr = t.r * (0.62 + (i % 2) * 0.1);
      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.095, 8, 6),
        new THREE.MeshStandardMaterial({
          color: ballColors[bi % ballColors.length],
          roughness: 0.28,
          metalness: 0.25,
          emissive: new THREE.Color(ballColors[bi % ballColors.length]),
          emissiveIntensity: 0.16,
        }),
      );
      ball.position.set(Math.cos(a) * rr, t.y - t.h * 0.18 + (i % 2) * 0.22, Math.sin(a) * rr);
      g.add(ball);
      bi++;
    }
  }

  // 树顶星星
  const star = new THREE.Group();
  const starMat = new THREE.MeshBasicMaterial({ color: '#ffe07a', side: THREE.DoubleSide, toneMapped: false });
  const shape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const r = i % 2 === 0 ? 0.42 : 0.18;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  const starGeo = new THREE.ShapeGeometry(shape);
  const s1 = new THREE.Mesh(starGeo, starMat);
  const s2 = new THREE.Mesh(starGeo, starMat);
  s2.rotation.y = Math.PI / 2;
  star.add(s1, s2);
  star.position.y = 4.72;
  g.add(star);

  // 树下礼物
  const gifts = [
    [-1.25, 0.0, 0.86, 0.55, 0.62, '#d94436', '#ffd76a', 0.3],
    [1.05, 0.16, 0.95, 0.72, 0.7, '#3f7f57', '#ffe6b0', -0.35],
    [0.25, 1.05, 0.6, 0.4, 0.56, '#f4e2bd', '#d94436', 0.15],
    [-0.35, 0.88, 0.5, 0.34, 0.44, '#e88a3c', '#fff0cc', 2.6],
    [1.55, 0.86, 0.52, 0.46, 0.5, '#c53d55', '#ffd76a', 0.5],
  ];
  for (const [x, z, w, h, d, c1, c2, rot] of gifts) {
    const gift = makeGift(w, h, d, c1, c2);
    gift.position.set(x, 0, z);
    gift.rotation.y = rot;
    g.add(gift);
  }
  return g;
}

export function createChristmasOverlay(root, opts = {}) {
  const kit = opts.kit;
  const halfW = opts.halfW ?? 12.4;
  const halfD = opts.halfD ?? 8.4;
  const group = new THREE.Group();
  group.name = 'christmas-overlay';
  root.add(group);

  /* ---- 雪地覆盖 ---- */
  const snowTex = kit.tex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#eef4ff';
    ctx.fillRect(0, 0, w, h);
    let seed = 7;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 1600; i++) {
      const a = rnd();
      ctx.fillStyle = a > 0.5 ? 'rgba(255,255,255,0.85)' : 'rgba(196,216,242,0.45)';
      ctx.beginPath();
      ctx.arc(rnd() * w, rnd() * h, 0.6 + rnd() * 2.0, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [3, 3]);
  const snowPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(88, 68),
    new THREE.MeshStandardMaterial({ map: snowTex, color: '#f4f8ff', roughness: 0.95 }),
  );
  snowPlane.rotation.x = -Math.PI / 2;
  snowPlane.position.y = -0.028;
  snowPlane.receiveShadow = true;
  group.add(snowPlane);

  // 赛场边缘的薄霜（中心透明，不挡场地纹理）
  const frostTex = kit.tex(512, 512, (ctx, w, h) => {
    const img = ctx.createImageData(w, h);
    let seed = 23;
    const rnd = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x / w - 0.5) * 2;
        const dy = (y / h - 0.5) * 2;
        const d = Math.max(Math.abs(dx), Math.abs(dy) * 0.92);
        const edge = Math.min(1, Math.max(0, (d - 0.55) / 0.42));
        const n = 0.72 + rnd() * 0.28;
        const alpha = Math.floor(edge * edge * 205 * n);
        const i = (y * w + x) * 4;
        img.data[i] = 246;
        img.data[i + 1] = 250;
        img.data[i + 2] = 255;
        img.data[i + 3] = alpha;
      }
    }
    ctx.putImageData(img, 0, 0);
  });
  const frost = new THREE.Mesh(
    new THREE.PlaneGeometry(halfW * 2 + 5.5, halfD * 2 + 4.6),
    new THREE.MeshBasicMaterial({ map: frostTex, transparent: true, depthWrite: false }),
  );
  frost.rotation.x = -Math.PI / 2;
  frost.position.y = 0.012;
  frost.renderOrder = 1;
  group.add(frost);

  // 雪坡 / 雪堆
  const snowMat = std('#f6faff', { roughness: 0.94 });
  const moundGeo = new THREE.SphereGeometry(1, 12, 8);
  let seed = 41;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const mounds = [];
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(moundGeo, snowMat);
    const alongX = -16 + i * 1.9 + rnd() * 1.2;
    const z = halfD + 0.75 + rnd() * 0.7;
    m.position.set(alongX, 0.04, z);
    m.scale.set(1.3 + rnd() * 1.0, 0.3 + rnd() * 0.25, 0.7 + rnd() * 0.4);
    m.receiveShadow = true;
    group.add(m);
    mounds.push(m);
  }
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(moundGeo, snowMat);
      m.position.set(sx * (halfW + 0.85 + rnd() * 0.4), 0.04, -8 + i * 2.5 + rnd() * 1.2);
      m.scale.set(0.7 + rnd() * 0.4, 0.28 + rnd() * 0.2, 1.2 + rnd() * 0.9);
      m.receiveShadow = true;
      group.add(m);
      mounds.push(m);
    }
  }

  /* ---- 圣诞树 ---- */
  const tree = makeChristmasTree();
  tree.position.set(6.3, 0, halfD + 2.05);
  group.add(tree);

  /* ---- 雪人 ---- */
  const snowman = makeSnowman();
  snowman.position.set(-4.9, 0, halfD + 1.85);
  snowman.rotation.y = Math.PI + 0.16;
  snowman.scale.setScalar(1.05);
  group.add(snowman);

  /* ---- 发光南瓜头 ---- */
  const pumpkinSpots = [
    [-8.9, halfD + 2.2, 0.5, true],
    [9.4, halfD + 2.35, 0.46, false],
    [-10.6, halfD + 0.9, 0.36, false],
    [10.7, halfD + 1.05, 0.38, true],
    [1.7, halfD + 1.45, 0.34, false],
  ];
  for (const [x, z, r, hat] of pumpkinSpots) {
    const p = makePumpkin(kit, r, hat);
    p.position.set(x, 0, z);
    p.rotation.y = Math.PI + (x > 0 ? -0.2 : 0.2);
    group.add(p);
  }

  /* ---- 圣诞彩灯串 ---- */
  const bulbColors = ['#ff5b4d', '#ffd35c', '#74d68f', '#7fc8f0', '#fff4dd'];
  const bulbs = [];
  const curveStart = new THREE.Vector3(-13.2, 5.05, halfD + 2.8);
  const curveEnd = new THREE.Vector3(13.2, 5.05, halfD + 2.8);
  const pts = [];
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    pts.push(new THREE.Vector3(
      THREE.MathUtils.lerp(curveStart.x, curveEnd.x, t),
      THREE.MathUtils.lerp(curveStart.y, curveEnd.y, t) - Math.sin(Math.PI * t) * 0.85,
      curveStart.z,
    ));
  }
  const curve = new THREE.CatmullRomCurve3(pts);
  const wire = new THREE.Mesh(
    new THREE.TubeGeometry(curve, 30, 0.022, 5, false),
    std('#2e5c3c', { roughness: 0.8 }),
  );
  group.add(wire);
  for (let i = 0; i < 21; i++) {
    const p = curve.getPoint((i + 0.5) / 21);
    const color = bulbColors[i % bulbColors.length];
    const mat = new THREE.MeshBasicMaterial({ color, toneMapped: false, transparent: true, opacity: 1 });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.115, 9, 7), mat);
    bulb.position.copy(p);
    bulb.position.y -= 0.08;
    group.add(bulb);
    bulbs.push({ mesh: bulb, mat, phase: i * 0.85, color: new THREE.Color(color) });
  }

  /* ---- 飘雪粒子 ---- */
  const FLAKE_COUNT = 260;
  const flakePos = new Float32Array(FLAKE_COUNT * 3);
  const flakeMeta = [];
  for (let i = 0; i < FLAKE_COUNT; i++) {
    const x = (Math.random() - 0.5) * 38;
    const y = Math.random() * 12;
    const z = -14 + Math.random() * 30;
    flakePos[i * 3] = x;
    flakePos[i * 3 + 1] = y;
    flakePos[i * 3 + 2] = z;
    flakeMeta.push({
      speed: 0.55 + Math.random() * 0.9,
      drift: 0.25 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
      x0: x,
      z0: z,
    });
  }
  const flakeGeo = new THREE.BufferGeometry();
  flakeGeo.setAttribute('position', new THREE.BufferAttribute(flakePos, 3));
  const flakeTex = kit.tex(32, 32, (ctx) => {
    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.45, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 32);
  });
  const flakeMat = new THREE.PointsMaterial({
    size: 0.23,
    map: flakeTex,
    transparent: true,
    opacity: 0.92,
    depthWrite: false,
    color: '#ffffff',
    sizeAttenuation: true,
    fog: false,
  });
  const flakes = new THREE.Points(flakeGeo, flakeMat);
  flakes.frustumCulled = false;
  group.add(flakes);

  function update(dt, time) {
    for (const b of bulbs) {
      const tw = 0.62 + 0.38 * Math.sin(time * 3.1 + b.phase);
      b.mat.opacity = tw;
      b.mesh.scale.setScalar(0.86 + tw * 0.26);
    }
    const arr = flakeGeo.attributes.position.array;
    for (let i = 0; i < FLAKE_COUNT; i++) {
      const m = flakeMeta[i];
      let y = arr[i * 3 + 1] - m.speed * dt;
      if (y < 0.03) y += 12;
      arr[i * 3 + 1] = y;
      arr[i * 3] = m.x0 + Math.sin(time * m.drift + m.phase) * 0.85;
      arr[i * 3 + 2] = m.z0 + Math.cos(time * m.drift * 0.7 + m.phase) * 0.6;
    }
    flakeGeo.attributes.position.needsUpdate = true;
  }

  return { group, update };
}