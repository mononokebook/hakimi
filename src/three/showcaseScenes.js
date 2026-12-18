import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CatModel } from './catModel.js';
import { CAT_IDS } from '../../shared/gameConfig.js';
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

const damp = THREE.MathUtils.damp;

function configureRenderer(renderer, alpha = true) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  if (alpha) renderer.setClearColor(0x000000, 0);
  return renderer;
}

function drawWetStage(ctx, w, h) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1a2c30');
  grad.addColorStop(0.5, '#18272a');
  grad.addColorStop(1, '#0d1b1f');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = 'rgba(3,9,12,0.55)';
  ctx.lineWidth = 3;
  for (let y = 0; y < h; y += 64) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let x = 0; x < w; x += 92) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, h);
    ctx.stroke();
  }
  for (let i = 0; i < 320; i++) {
    ctx.fillStyle = Math.random() > 0.55 ? 'rgba(190,222,215,0.06)' : 'rgba(0,4,6,0.18)';
    ctx.fillRect(Math.random() * w, Math.random() * h, 1 + Math.random() * 2, 1 + Math.random() * 2);
  }
  const gl = ctx.createRadialGradient(w * 0.25, h * 0.25, 0, w * 0.25, h * 0.25, w * 0.34);
  gl.addColorStop(0, 'rgba(255,171,87,0.1)');
  gl.addColorStop(1, 'rgba(255,171,87,0)');
  ctx.fillStyle = gl;
  ctx.fillRect(0, 0, w, h);
  const gl2 = ctx.createRadialGradient(w * 0.74, h * 0.62, 0, w * 0.74, h * 0.62, w * 0.27);
  gl2.addColorStop(0, 'rgba(93,216,209,0.1)');
  gl2.addColorStop(1, 'rgba(93,216,209,0)');
  ctx.fillStyle = gl2;
  ctx.fillRect(0, 0, w, h);
}

function setupLights(scene, opts = {}) {
  const hemi = new THREE.HemisphereLight(opts.sky || '#fff8ea', opts.ground || '#e4cfbb', opts.hemi ?? 2.2);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(opts.key || '#fff3dd', opts.keyIntensity ?? 2.7);
  key.position.set(4.5, 8.5, 6.0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.camera.left = -6;
  key.shadow.camera.right = 6;
  key.shadow.camera.top = 8;
  key.shadow.camera.bottom = -3;
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 28;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.025;
  scene.add(key);
  const rim = new THREE.DirectionalLight(opts.rim || '#c8e6ff', opts.rimIntensity ?? 1.1);
  rim.position.set(-5, 4, -4);
  scene.add(rim);
  return { hemi, key, rim };
}

function makeStarShape(outer = 1, inner = 0.45, points = 5) {
  const shape = new THREE.Shape();
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
    const x = Math.cos(a) * r;
    const y = Math.sin(a) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();
  return shape;
}

function starMesh(outer, inner, depth, material) {
  const geo = new THREE.ExtrudeGeometry(makeStarShape(outer, inner), {
    depth,
    bevelEnabled: true,
    bevelSize: outer * 0.04,
    bevelThickness: depth * 0.5,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.center();
  return new THREE.Mesh(geo, material);
}

/* --------------------------------------------------------------------- */
/*                                主菜单                                   */
/* --------------------------------------------------------------------- */

export class MenuScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = configureRenderer(new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
    this.active = false;
    this.raf = 0;
    this.last = 0;
    this.time = 0;
    this.cats = [];
    this.setup();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this._boundFrame = this.frame.bind(this);
  }

  setup() {
    setupLights(this.scene, {
      sky: '#7caebf',
      ground: '#0c1316',
      hemi: 0.95,
      key: '#a6d4e5',
      keyIntensity: 1.85,
      rim: '#ffb56b',
      rimIntensity: 1.9,
    });

    // 雨夜屋顶/街心地台：湿混凝土，边缘一圈青色霓虹。
    const topMat = new THREE.MeshStandardMaterial({
      map: canvasTex(512, 512, drawWetStage, [1.6, 1.6]),
      roughness: 0.3,
      metalness: 0.2,
      color: '#b9c8c6',
    });
    const sideMat = new THREE.MeshStandardMaterial({ color: '#172225', roughness: 0.72, metalness: 0.25 });
    const bottomMat = new THREE.MeshStandardMaterial({ color: '#0a1417', roughness: 0.9 });
    const island = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.72, 0.48, 64), [sideMat, topMat, bottomMat]);
    island.position.y = -0.24;
    island.receiveShadow = true;
    this.scene.add(island);
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(2.66, 2.8, 64),
      new THREE.MeshBasicMaterial({ color: '#78e7d8', transparent: true, opacity: 0.54, toneMapped: false }),
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.014;
    this.scene.add(rim);
    const neonEdge = new THREE.Mesh(
      new THREE.TorusGeometry(2.73, 0.025, 7, 96),
      new THREE.MeshBasicMaterial({ color: NIGHT.teal, transparent: true, opacity: 0.76, toneMapped: false }),
    );
    neonEdge.rotation.x = Math.PI / 2;
    neonEdge.position.y = 0.02;
    this.scene.add(neonEdge);
    addGlow(this.scene, NIGHT.teal, 6.8, 1.2, 0.16, [0, 0.08, 0]);

    // 地台上的雨洼与光。
    this.scene.add(makePuddle(1.15, -0.8, 1.1, 0.38, 0.62, 0.013));
    this.scene.add(makePuddle(-1.5, 0.65, 0.85, 0.3, 0.58, 0.013));
    this.scene.add(makePuddle(0.2, 1.5, 0.6, 0.25, 0.5, 0.013));

    // 霓虹小招牌、空调外机、自动售卖机和灯串——把猫猫的小岛变成雨夜街角。
    const sign = makeNeonSign({
      text: 'HAKIMI',
      sub: 'NIGHT ALLEY · SECTOR 04',
      color: NIGHT.teal,
      width: 2.15,
      fontSize: 112,
      position: [0.1, 1.95, -2.18],
      light: 15,
      lightDistance: 10,
      glow: 0.5,
    });
    this.scene.add(sign);
    const sideSign = makeNeonSign({
      text: '猫街',
      vertical: true,
      color: NIGHT.pink,
      width: 0.56,
      fontSize: 120,
      position: [2.35, 1.46, -1.34],
      rotationY: -0.45,
      light: 8,
      lightDistance: 8,
    });
    this.scene.add(sideSign);
    const warmSign = makeNeonSign({
      text: '面',
      color: NIGHT.amber,
      width: 0.6,
      fontSize: 150,
      position: [-2.42, 1.25, -1.34],
      rotationY: 0.45,
      light: 8,
      lightDistance: 8,
    });
    this.scene.add(warmSign);

    const ac = makeACUnit(1.05, 0.7, 0.42);
    ac.position.set(-1.72, 0.36, -1.9);
    ac.rotation.y = 0.25;
    ac.scale.setScalar(0.9);
    this.scene.add(ac);
    const vend = makeVendingMachine({ color: NIGHT.teal, label: '猫' });
    vend.position.set(1.58, 0, -1.68);
    vend.rotation.y = -0.42;
    vend.scale.setScalar(0.55);
    this.scene.add(vend);
    const box = makeJunctionBox(0.48, 0.66, 0.24, '#26383b');
    box.position.set(-2.44, 0.58, -1.2);
    box.rotation.y = 0.5;
    this.scene.add(box);
    this.scene.add(makeHangingCable([-2.55, 2.35, -1.9], [2.5, 2.2, -1.9], { sag: 0.55, bulbs: true, bulbCount: 13, bulbColor: NIGHT.amber }));
    this.scene.add(makeHangingCable([-2.58, 2.15, -1.4], [-2.6, 1.3, 0.8], { sag: 0.25, radius: 0.012 }));
    this.scene.add(makeHangingCable([2.55, 2.02, -1.35], [2.58, 1.15, 0.9], { sag: 0.25, radius: 0.012 }));

    // 五只猫猫在椭圆跑道上追逐一只毛线球
    this.path = { rx: 2.05, rz: 1.02, z0: 0.01 };
    CAT_IDS.forEach((id, i) => {
      const model = new CatModel(id, 'none', { scale: 0.63 });
      this.scene.add(model.root);
      this.cats.push({ id, model, offset: 0.25 + i * 1.26 });
    });

    // 毛线球
    this.ball = new THREE.Group();
    const ballMat = new THREE.MeshStandardMaterial({ color: '#ff9a52', roughness: 0.8 });
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), ballMat);
    ball.castShadow = true;
    this.ball.add(ball);
    for (let i = 0; i < 3; i++) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.011, 5, 16), new THREE.MeshStandardMaterial({ color: '#ffcf6f', roughness: 0.8 }));
      ring.rotation.set(i * 0.9, i * 1.1, i * 0.5);
      this.ball.add(ring);
    }
    this.scene.add(this.ball);
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || 500));
    const h = Math.max(1, Math.round(rect.height || 600));
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    const fov = 32;
    this.camera.fov = fov;
    const hFov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov / 2)) * aspect);
    const dist = Math.min(20, Math.max(8.2, 3.55 / Math.tan(hFov / 2)));
    this.camera.position.set(0, 0.65 + dist * 0.25, dist * 0.94);
    this.camera.lookAt(0, 0.45, 0);
    this.camera.updateProjectionMatrix();
  }

  setActive(active) {
    this.active = active;
    if (active) {
      this.last = performance.now();
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(this._boundFrame);
      this.resize();
    } else cancelAnimationFrame(this.raf);
  }

  frame(now) {
    if (!this.active) return;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    const t = this.time;
    this.camera.position.x = Math.sin(t * 0.17) * 0.16;
    this.camera.lookAt(0, 0.45, 0);

    for (const c of this.cats) {
      const a = t * 0.46 + c.offset;
      const x = Math.cos(a) * this.path.rx;
      const z = Math.sin(a) * this.path.rz + this.path.z0;
      const dx = -Math.sin(a) * this.path.rx;
      const dz = Math.cos(a) * this.path.rz;
      c.model.root.position.set(x, Math.abs(Math.sin(t * 5 + c.offset)) * 0.035, z);
      c.model.root.rotation.y = Math.atan2(dx, dz);
      c.model.animate(t, dt, {
        state: 'idle',
        stateAgeMs: 0,
        speed: 4.5,
        sprinting: false,
        chargeRatio: 0,
      });
    }
    const ba = t * 0.46 + 0.25 + 5 * 1.26 + 0.36;
    this.ball.position.set(
      Math.cos(ba) * this.path.rx,
      0.16 + Math.abs(Math.sin(t * 3.5)) * 0.16,
      Math.sin(ba) * this.path.rz + 0.01,
    );
    this.ball.rotation.y = t * 1.7;
    this.ball.rotation.z = t * 0.9;

    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this._boundFrame);
  }
}

/* --------------------------------------------------------------------- */
/*                               选猫预览                                   */
/* --------------------------------------------------------------------- */

export class SelectScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = configureRenderer(new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(29, 1, 0.1, 80);
    this.active = false;
    this.raf = 0;
    this.last = 0;
    this.time = 0;
    this.cat = null;
    this.skin = null;
    this.model = null;
    this.pop = 0;
    this.lookAt = new THREE.Vector3(0, 0.95, 0);
    this.setup();
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this._boundFrame = this.frame.bind(this);
  }

  setup() {
    setupLights(this.scene, {
      sky: '#79a6b8',
      ground: '#0d1315',
      hemi: 0.92,
      key: '#ffd6aa',
      keyIntensity: 1.9,
      rim: '#63d9d0',
      rimIntensity: 1.8,
    });
    // 雨夜屋顶上的圆形水泥舞台：一只猫站在霓虹灯下。
    const sideMat = new THREE.MeshStandardMaterial({ color: '#131e21', roughness: 0.7, metalness: 0.3 });
    const topMat = new THREE.MeshStandardMaterial({
      map: canvasTex(512, 512, drawWetStage, [1.2, 1.2]),
      color: '#c0cfcb',
      roughness: 0.28,
      metalness: 0.22,
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.3, 0.24, 48), [sideMat, topMat, sideMat]);
    pedestal.position.y = 0.0;
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    this.scene.add(pedestal);
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(0.98, 1.16, 48),
      new THREE.MeshBasicMaterial({ color: '#6cded2', transparent: true, opacity: 0.46, depthWrite: false, toneMapped: false }),
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.125;
    this.scene.add(rim);
    const baseNeon = new THREE.Mesh(
      new THREE.TorusGeometry(1.225, 0.024, 7, 88),
      new THREE.MeshBasicMaterial({ color: NIGHT.teal, transparent: true, opacity: 0.78, toneMapped: false }),
    );
    baseNeon.rotation.x = Math.PI / 2;
    baseNeon.position.y = 0.09;
    this.scene.add(baseNeon);
    addGlow(this.scene, NIGHT.teal, 3.0, 0.7, 0.2, [0, 0.14, 0]);
    this.scene.add(makePuddle(0.4, 0.37, 0.62, 0.2, 0.62, 0.128));
    this.scene.add(makePuddle(-0.42, -0.35, 0.38, 0.13, 0.46, 0.128));

    // 霓虹圆环 + 暖色星星灯——原来的展示元素换成夜景里的有源灯饰。
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.025, 12, 80),
      new THREE.MeshBasicMaterial({ color: NIGHT.teal, transparent: true, opacity: 0.5, depthWrite: false, toneMapped: false }),
    );
    halo.position.set(0, 1.2, -0.8);
    halo.rotation.x = 0.12;
    this.scene.add(halo);
    addGlow(this.scene, NIGHT.teal, 4.2, 4.2, 0.13, [0, 1.2, -0.82]);
    this.halo = halo;
    const starMat = new THREE.MeshBasicMaterial({ color: NIGHT.amber, transparent: true, opacity: 0.92, toneMapped: false });
    this.stars = [];
    for (const [x, y, z, s, c] of [[-1.45, 2.25, -0.5, 0.14, NIGHT.amber], [1.5, 1.85, -0.3, 0.1, NIGHT.pink], [1.1, 2.6, -0.8, 0.08, NIGHT.amber], [-1.1, 0.65, 0.2, 0.07, NIGHT.teal]]) {
      const star = starMesh(1, 0.45, 0.25, starMat.clone());
      star.material.color.set(c);
      star.position.set(x, y, z);
      star.scale.setScalar(s * 2.2);
      this.scene.add(star);
      addGlow(this.scene, c, 0.55, 0.55, 0.32, [x, y, z]);
      this.stars.push({ mesh: star, baseY: y, phase: x * 2.1 });
    }
    // 背后墙上的小招牌与大号灯串。
    this.scene.add(
      makeNeonSign({
        text: '猫街霓虹',
        sub: 'NEKO ALLEY · 04',
        color: NIGHT.amber,
        width: 1.75,
        fontSize: 76,
        position: [0, 2.35, -1.55],
        rotationY: 0.0,
        glow: 0.24,
        light: 7,
        lightDistance: 7,
      }),
    );
    this.scene.add(makeHangingCable([-2.3, 2.7, -1.1], [2.3, 2.64, -1.1], { sag: 0.46, bulbs: true, bulbCount: 12, bulbColor: NIGHT.amber, radius: 0.012 }));
    const warm = new THREE.PointLight('#ffbd86', 18, 9, 2);
    warm.position.set(2.0, 2.4, 2.2);
    this.scene.add(warm);
    const cyan = new THREE.PointLight(NIGHT.teal, 15, 8, 2);
    cyan.position.set(-2.0, 1.6, -0.6);
    this.scene.add(cyan);
  }

  setCat(cat, skin) {
    if (this.cat === cat && this.skin === skin && this.model) return;
    this.cat = cat;
    this.skin = skin;
    if (this.model) this.scene.remove(this.model.root);
    this.model = new CatModel(cat, skin, { scale: 1.18 });
    this.model.root.position.set(0, 0.13, 0);
    this.scene.add(this.model.root);
    this.pop = 1;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || 500));
    const h = Math.max(1, Math.round(rect.height || 480));
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.fov = 29;
    const fovRad = THREE.MathUtils.degToRad(this.camera.fov);
    const needH = 2.75;
    const needW = 3.25;
    const dist = Math.max(needH / (2 * Math.tan(fovRad / 2)), needW / (2 * Math.tan(fovRad / 2) * aspect), 4.9);
    this.camera.position.set(0, 1.08, dist);
    this.camera.lookAt(0, 0.95, 0);
    this.camera.updateProjectionMatrix();
  }

  setActive(active) {
    this.active = active;
    if (active) {
      this.last = performance.now();
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(this._boundFrame);
      this.resize();
    } else cancelAnimationFrame(this.raf);
  }

  frame(now) {
    if (!this.active) return;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    const t = this.time;
    this.pop = Math.max(0, this.pop - dt * 3.6);
    if (this.model) {
      // 三分之二侧脸：能同时看清四足轮廓、尾巴和脸，不再是正对镜头的“大头照”。
      this.model.root.rotation.y = 0.58 + Math.sin(t * 0.42) * 0.26;
      const popScale = 1 + 0.055 * Math.sin(Math.min(1, this.pop) * Math.PI);
      this.model.root.scale.setScalar(1.18 * popScale);
      this.model.animate(t, dt, { state: 'idle', stateAgeMs: 0, speed: 0, sprinting: false, chargeRatio: 0 });
    }
    this.halo.rotation.z = t * 0.08;
    for (const s of this.stars) {
      s.mesh.position.y = s.baseY + Math.sin(t * 1.4 + s.phase) * 0.08;
      s.mesh.rotation.z = Math.sin(t * 0.8 + s.phase) * 0.25;
    }
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this._boundFrame);
  }
}

/* --------------------------------------------------------------------- */
/*                               胜负结算                                   */
/* --------------------------------------------------------------------- */

function makeTrophy() {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: '#f3bf4f', metalness: 0.62, roughness: 0.28 });
  const goldDark = new THREE.MeshStandardMaterial({ color: '#bb7d22', metalness: 0.55, roughness: 0.34 });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.085, 24), goldDark);
  base.position.y = 0.042;
  g.add(base);
  const base2 = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.13, 0.07, 20), gold);
  base2.position.y = 0.115;
  g.add(base2);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.055, 0.16, 16), gold);
  stem.position.y = 0.225;
  g.add(stem);
  const pts = [
    new THREE.Vector2(0.055, 0.3),
    new THREE.Vector2(0.1, 0.31),
    new THREE.Vector2(0.17, 0.38),
    new THREE.Vector2(0.19, 0.47),
    new THREE.Vector2(0.2, 0.57),
    new THREE.Vector2(0.17, 0.57),
    new THREE.Vector2(0.155, 0.45),
    new THREE.Vector2(0.11, 0.37),
    new THREE.Vector2(0.05, 0.34),
  ];
  const cup = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), gold);
  cup.material.side = THREE.DoubleSide;
  g.add(cup);
  const topRim = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.025, 10, 32), gold);
  topRim.rotation.x = Math.PI / 2;
  topRim.position.y = 0.57;
  g.add(topRim);
  for (const sign of [-1, 1]) {
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.021, 8, 20, Math.PI * 1.05), gold);
    handle.position.set(sign * 0.21, 0.45, 0);
    handle.rotation.set(0, sign > 0 ? 0 : Math.PI, -Math.PI / 2);
    g.add(handle);
  }
  const star = starMesh(0.075, 0.034, 0.02, new THREE.MeshStandardMaterial({ color: '#fff2a3', metalness: 0.4, roughness: 0.3, emissive: '#ffc44a', emissiveIntensity: 0.2 }));
  star.position.set(0, 0.42, 0.16);
  g.add(star);
  g.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = true;
    }
  });
  return g;
}

function makeFatFish() {
  const g = new THREE.Group();
  const blue = new THREE.MeshPhysicalMaterial({ color: '#72b9e5', roughness: 0.62, sheen: 0.7, sheenColor: '#c6ebff' });
  const belly = new THREE.MeshPhysicalMaterial({ color: '#eef9ff', roughness: 0.7, sheen: 0.6, sheenColor: '#ffffff' });
  const fin = new THREE.MeshStandardMaterial({ color: '#4f97c9', roughness: 0.55 });
  const dark = new THREE.MeshBasicMaterial({ color: '#253447' });
  const body = new THREE.Mesh(new THREE.SphereGeometry(1, 24, 18), blue);
  body.scale.set(0.3, 0.24, 0.2);
  body.castShadow = true;
  g.add(body);
  const bel = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), belly);
  bel.position.set(0, -0.06, 0.08);
  bel.scale.set(0.24, 0.16, 0.16);
  g.add(bel);
  // 尾巴
  for (const s of [-1, 1]) {
    const t = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.22, 4), fin);
    t.rotation.z = (-Math.PI / 2) + s * 0.5;
    t.position.set(0.3, s * 0.085, 0);
    g.add(t);
  }
  // 背鳍
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.18, 4), fin);
  dorsal.position.set(0.02, 0.24, -0.01);
  dorsal.rotation.z = -0.25;
  g.add(dorsal);
  // 侧鳍
  for (const zs of [-1, 1]) {
    const f = new THREE.Mesh(new THREE.ConeGeometry(0.065, 0.15, 4), fin);
    f.position.set(-0.04, -0.03, zs * 0.18);
    f.rotation.x = zs * 1.1;
    g.add(f);
  }
  // 眼睛、嘴
  for (const zs of [-1, 1]) {
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.045, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
    white.position.set(-0.14, 0.05, zs * 0.145);
    g.add(white);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 6), dark);
    pupil.position.set(-0.16, 0.055, zs * 0.173);
    g.add(pupil);
  }
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.038, 0.012, 6, 14, Math.PI), dark);
  mouth.position.set(-0.26, -0.04, 0.075);
  mouth.rotation.set(0, -0.5, Math.PI);
  g.add(mouth);
  g.rotation.z = -0.12;
  return g;
}

function createThrone() {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: '#c2913f', metalness: 0.7, roughness: 0.36 });
  const goldLight = new THREE.MeshStandardMaterial({ color: '#e4b966', metalness: 0.62, roughness: 0.32 });
  const goldDark = new THREE.MeshStandardMaterial({ color: '#6f4d21', metalness: 0.55, roughness: 0.44 });
  const velvet = new THREE.MeshPhysicalMaterial({ color: '#7f2a43', roughness: 0.9, sheen: 0.8, sheenColor: '#ff91a4', sheenRoughness: 0.5 });
  const velvetDark = new THREE.MeshStandardMaterial({ color: '#421426', roughness: 0.88 });

  const add = (geo, mat, x, y, z, rot) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  add(new RoundedBoxGeometry(2.7, 0.24, 1.95, 5, 0.08), goldDark, 0, 0.12, 0.05);
  add(new RoundedBoxGeometry(2.3, 0.38, 1.55, 6, 0.12), gold, 0, 0.43, 0.04);
  add(new RoundedBoxGeometry(2.0, 0.12, 1.3, 4, 0.06), goldLight, 0, 0.65, 0.05);
  add(new RoundedBoxGeometry(1.58, 0.35, 1.22, 7, 0.11), velvet, 0, 0.84, 0.05);

  // 靠背
  add(new RoundedBoxGeometry(2.03, 2.9, 0.32, 8, 0.14), gold, 0, 2.35, -0.53);
  add(new RoundedBoxGeometry(1.56, 2.35, 0.15, 6, 0.1), velvet, 0, 2.36, -0.35);
  // 软包纽扣
  const buttonMat = goldLight;
  for (const y of [1.45, 2.1, 2.75, 3.4]) {
    for (const x of [-0.45, 0, 0.45]) {
      add(new THREE.SphereGeometry(0.045, 10, 8), buttonMat, x, y, -0.263);
    }
  }
  // 顶部王冠装饰
  const crest = add(new THREE.CylinderGeometry(0.34, 0.4, 0.14, 24), goldLight, 0, 3.86, -0.45);
  crest.rotation.x = Math.PI / 2;
  for (const [x, h] of [[-0.24, 0.36], [0, 0.54], [0.24, 0.36]]) {
    add(new THREE.ConeGeometry(0.1, h, 5), gold, x, 4.03 + h * 0.22, -0.45);
  }
  add(new THREE.SphereGeometry(0.08, 12, 10), velvet, 0, 4.34, -0.45);
  // 扶手
  for (const s of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.105, 0.12, 1.2, 16), gold, s * 1.02, 1.24, 0.12);
    add(new RoundedBoxGeometry(0.27, 0.22, 1.45, 5, 0.08), gold, s * 1.04, 1.76, 0.04);
    add(new RoundedBoxGeometry(0.24, 0.1, 1.0, 4, 0.045), velvet, s * 1.04, 1.9, 0.05);
    add(new THREE.SphereGeometry(0.15, 14, 10), goldLight, s * 1.04, 1.78, 0.78);
    add(new THREE.SphereGeometry(0.08, 12, 8), velvetDark, s * 1.04, 1.78, 0.94);
  }
  // 底座上的红毯
  add(new RoundedBoxGeometry(1.5, 0.035, 1.18, 3, 0.02), velvetDark, 0, 0.665, 0.05);
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true;
  });
  return g;
}

export class ResultScene {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = configureRenderer(new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true }));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(33, 1, 0.1, 80);
    this.active = false;
    this.raf = 0;
    this.last = 0;
    this.time = 0;
    this.won = true;
    this.cat = 'cow';
    this.skin = 'none';
    this.stage = new THREE.Group();
    this.scene.add(this.stage);
    this.model = null;
    this.stars = [];
    this.confetti = [];
    this.starGroup = null;
    this.confettiGroup = null;
    this.cloudGroup = null;
    this._headVec = new THREE.Vector3();
    this.lights = setupLights(this.scene, {
      sky: '#7da4b6',
      ground: '#0b1113',
      hemi: 0.85,
      key: '#a8d1e2',
      keyIntensity: 1.9,
      rim: '#ffb46d',
      rimIntensity: 1.7,
    });
    this.view = { centerY: 2.0, height: 4.8, width: 4.7 };
    this.resize();
    window.addEventListener('resize', () => this.resize());
    this._boundFrame = this.frame.bind(this);
  }

  _clearStage() {
    if (this.stage) {
      this.scene.remove(this.stage);
      // 注意：猫猫模型共用了一批几何体，不能在这里逐个 dispose，交给浏览器回收即可。
    }
    this.stage = new THREE.Group();
    this.scene.add(this.stage);
    this.model = null;
    this.stars = [];
    this.confetti = [];
    this.starGroup = null;
    this.confettiGroup = null;
    this.cloudGroup = null;
  }

  show(won, cat, skin) {
    this.won = won;
    this.cat = cat;
    this.skin = skin;
    this._clearStage();
    if (won) this.buildVictory(cat, skin);
    else this.buildDefeat(cat, skin);
    this.resize();
  }

  buildVictory(cat, skin) {
    this.view = { centerY: 2.0, height: 4.75, width: 4.6 };
    this.lights.hemi.color.set('#8497a5');
    this.lights.hemi.groundColor.set('#1c1713');
    this.lights.hemi.intensity = 0.82;
    this.lights.key.color.set('#ffc58a');
    this.lights.key.intensity = 2.25;
    this.lights.rim.color.set('#58d4cc');
    this.lights.rim.intensity = 1.6;
    this.scene.fog = null;
    const stage = this.stage;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.65, 0.28, 56), new THREE.MeshStandardMaterial({ color: '#3b2d23', roughness: 0.62, metalness: 0.35 }));
    base.position.y = -0.14;
    base.receiveShadow = true;
    stage.add(base);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(2.35, 56), new THREE.MeshStandardMaterial({ color: '#3b1b25', roughness: 0.88 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = 0.006;
    rug.receiveShadow = true;
    stage.add(rug);
    const rim = new THREE.Mesh(new THREE.RingGeometry(2.25, 2.38, 56), new THREE.MeshBasicMaterial({ color: '#dfa956', toneMapped: false }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.013;
    stage.add(rim);

    const throne = createThrone();
    stage.add(throne);
    const warmLamp = new THREE.PointLight('#ffb36b', 34, 16, 2);
    warmLamp.position.set(-2.3, 2.7, 2.6);
    stage.add(warmLamp);
    const cyanLamp = new THREE.PointLight(NIGHT.teal, 16, 13, 2);
    cyanLamp.position.set(2.4, 2.2, 1.5);
    stage.add(cyanLamp);

    this.model = new CatModel(cat, skin, { scale: 0.95 });
    this.model.root.position.set(0, 1.015, -0.04);
    stage.add(this.model.root);

    const trophy = makeTrophy();
    trophy.position.set(0.58, 1.015, 0.28);
    trophy.scale.setScalar(0.95);
    trophy.rotation.y = -0.12;
    stage.add(trophy);
    const fish = makeFatFish();
    fish.position.set(-0.55, 1.045, 0.36);
    fish.scale.setScalar(0.85);
    fish.rotation.y = 0.2;
    fish.rotation.z = -0.12;
    stage.add(fish);

    // 飘扬的彩纸
    this.confettiGroup = new THREE.Group();
    stage.add(this.confettiGroup);
    const colors = ['#ffbc62', '#ff7794', '#6ce0d1', '#b096ff', '#ece0c7'];
    const geo = new THREE.PlaneGeometry(0.1, 0.16);
    for (let i = 0; i < 48; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], side: THREE.DoubleSide });
      const m = new THREE.Mesh(geo, mat);
      m.position.set((Math.random() - 0.5) * 5.2, 0.7 + Math.random() * 4.5, -2.5 + Math.random() * 4.3);
      m.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      this.confettiGroup.add(m);
      this.confetti.push({ mesh: m, vy: 0.35 + Math.random() * 0.55, vr: 0.9 + Math.random() * 2, seed: Math.random() * 6 });
    }
    // 皇冠上的星星辉光
    const glowMat = new THREE.MeshBasicMaterial({ color: '#fff4b8', transparent: true, opacity: 0.84 });
    const glow = starMesh(0.23, 0.1, 0.06, glowMat);
    glow.position.set(0, 4.52, -0.43);
    stage.add(glow);
    this.starGroup = glow;
  }

  buildDefeat(cat, skin) {
    this.view = { centerY: 1.3, height: 3.55, width: 4.1 };
    this.lights.hemi.color.set('#638396');
    this.lights.hemi.groundColor.set('#0b1013');
    this.lights.hemi.intensity = 0.92;
    this.lights.key.color.set('#8fc3db');
    this.lights.key.intensity = 1.9;
    this.lights.rim.color.set('#ff8e9a');
    this.lights.rim.intensity = 1.25;
    const stage = this.stage;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.17, 0.24, 48), new THREE.MeshStandardMaterial({ color: '#1b272b', roughness: 0.48, metalness: 0.25 }));
    base.position.y = -0.12;
    base.receiveShadow = true;
    stage.add(base);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.88, 48), new THREE.MeshStandardMaterial({ color: '#0e1a1e', roughness: 0.4, metalness: 0.16 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = 0.005;
    rug.receiveShadow = true;
    stage.add(rug);
    const puddleMat = new THREE.MeshBasicMaterial({ color: '#4d7f8e', transparent: true, opacity: 0.3, depthWrite: false });
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(1.25, 0.7, 1);
    puddle.position.set(0.15, 0.012, 0.18);
    stage.add(puddle);

    this.model = new CatModel(cat, skin, { scale: 0.95 });
    this.model.root.position.set(0, 0, 0);
    stage.add(this.model.root);
    this.model.root.rotation.y = 0.1;
    const coldLamp = new THREE.PointLight('#6dbfd2', 20, 14, 2);
    coldLamp.position.set(-2.3, 1.9, 2.2);
    stage.add(coldLamp);
    const softWarm = new THREE.PointLight('#ffb470', 12, 11, 2);
    softWarm.position.set(2.2, 1.2, 1.8);
    stage.add(softWarm);

    // 满头包
    const bumpMat = new THREE.MeshPhysicalMaterial({ color: '#ff9c9f', roughness: 0.55, sheen: 0.5, sheenColor: '#ffe2df' });
    const bumpLight = new THREE.MeshPhysicalMaterial({ color: '#ffc0b8', roughness: 0.5, sheen: 0.4 });
    const bumps = [
      [-0.3, 0.27, 0.22, 0.13, 0.1, 0.12], [0.02, 0.42, 0.05, 0.13, 0.085, 0.12],
      [0.25, 0.32, 0.22, 0.1, 0.08, 0.1], [-0.08, 0.36, -0.2, 0.11, 0.085, 0.1],
      [0.27, 0.13, 0.31, 0.075, 0.065, 0.075], [-0.37, 0.12, 0.06, 0.09, 0.075, 0.085],
      [0.13, 0.45, -0.15, 0.085, 0.065, 0.09], [-0.17, 0.18, 0.39, 0.07, 0.055, 0.06],
    ];
    bumps.forEach(([x, y, z, sx, sy, sz], i) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), i % 3 === 0 ? bumpLight : bumpMat);
      m.position.set(x, y, z);
      m.scale.set(sx, sy, sz);
      m.castShadow = true;
      this.model.headGroup.add(m);
      const hi = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.35 }));
      hi.position.set(x - sx * 0.25, y + sy * 0.35, z + sz * 0.7);
      hi.scale.set(sx * 0.22, sy * 0.2, sz * 0.12);
      this.model.headGroup.add(hi);
    });

    // 绕头的星星
    this.starGroup = new THREE.Group();
    stage.add(this.starGroup);
    const starMat = new THREE.MeshBasicMaterial({ color: '#ffc466', toneMapped: false });
    for (let i = 0; i < 4; i++) {
      const star = starMesh(0.19, 0.085, 0.07, starMat);
      this.starGroup.add(star);
      this.stars.push({ mesh: star, angle: (i / 4) * Math.PI * 2, speed: 1.05 + i * 0.06, phase: i * 1.7 });
    }
    // 阴影下的小乌云 / 水汽
    const cloudMat = new THREE.MeshBasicMaterial({ color: '#7f98aa', transparent: true, opacity: 0.32 });
    this.cloudGroup = new THREE.Group();
    stage.add(this.cloudGroup);
    for (const [x, y, z, s] of [[-0.32, 0.06, -0.2, 0.22], [-0.06, 0.02, -0.2, 0.18], [-0.54, 0.03, -0.22, 0.16]]) {
      const c = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), cloudMat);
      c.position.set(x, y, z);
      c.scale.set(s * 1.3, s, s);
      this.cloudGroup.add(c);
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || 700));
    const h = Math.max(1, Math.round(rect.height || 800));
    this.renderer.setSize(w, h, false);
    const aspect = w / h;
    this.camera.aspect = aspect;
    const fov = 33;
    this.camera.fov = fov;
    const v = THREE.MathUtils.degToRad(fov);
    const distH = this.view.height / (2 * Math.tan(v / 2));
    const distW = this.view.width / (2 * Math.tan(v / 2) * aspect);
    const dist = Math.max(5.5, distH, distW);
    this.camera.position.set(0, this.view.centerY + dist * 0.08, dist);
    this.camera.lookAt(0, this.view.centerY, 0);
    this.camera.updateProjectionMatrix();
  }

  setActive(active) {
    this.active = active;
    if (active) {
      this.last = performance.now();
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(this._boundFrame);
      this.resize();
    } else cancelAnimationFrame(this.raf);
  }

  frame(now) {
    if (!this.active) return;
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    this.time += dt;
    const t = this.time;

    if (this.model) {
      this.model.time = t;
      this.model.animate(t, dt, {
        state: this.won ? 'victory' : 'defeat',
        stateAgeMs: 0,
        speed: 0,
        sprinting: false,
        chargeRatio: 0,
      });
    }

    if (this.won) {
      if (this.confettiGroup) {
        for (const c of this.confetti) {
          c.mesh.position.y -= c.vy * dt;
          if (c.mesh.position.y < -0.3) c.mesh.position.y = 4.6 + Math.random() * 0.8;
          c.mesh.rotation.x += c.vr * dt;
          c.mesh.rotation.y += c.vr * 0.7 * dt;
          c.mesh.position.x += Math.sin(t * 1.3 + c.seed) * 0.06 * dt;
        }
      }
      if (this.starGroup) {
        this.starGroup.rotation.z = Math.sin(t * 1.4) * 0.2;
        this.starGroup.scale.setScalar(1 + 0.08 * Math.sin(t * 2.6));
      }
      this.lights.hemi.intensity = 2.3 + 0.1 * Math.sin(t * 1.2);
    } else {
      if (this.starGroup) {
        for (const s of this.stars) {
          const a = s.angle + t * s.speed;
          s.mesh.position.set(Math.cos(a) * 0.95, Math.sin(t * 2 + s.phase) * 0.12, Math.sin(a) * 0.48);
          s.mesh.quaternion.copy(this.camera.quaternion);
          s.mesh.rotateZ(a * 1.6);
          const sc = 1 + 0.12 * Math.sin(t * 5 + s.phase);
          s.mesh.scale.setScalar(sc);
        }
      }
      if (this.model && this.starGroup) {
        this.model.headPivot.getWorldPosition(this._headVec);
        this.starGroup.position.set(this._headVec.x, this._headVec.y + 0.34, this._headVec.z);
        if (this.cloudGroup) {
          this.cloudGroup.position.set(this._headVec.x - 0.4, this._headVec.y + 0.68, this._headVec.z - 0.05);
        }
      }
    }
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this._boundFrame);
  }
}
