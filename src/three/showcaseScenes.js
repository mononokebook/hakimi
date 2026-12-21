import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { CatModel } from './catModel.js';
import { CAT_IDS } from '../../shared/gameConfig.js';
import { canvasTex, addGlow } from './cityKit.js';
import { makeStylizedTree, makeSunflower, makeBunting, makeSignBoard } from './warmArena.js';

const damp = THREE.MathUtils.damp;
const rawTex = (w, h, draw, repeat) => canvasTex(w, h, draw, repeat);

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

function drawSunsetStage(ctx, w, h) {
  const rnd = (() => {
    let a = 4107;
    return () => {
      a = (a * 1664525 + 1013904223) >>> 0;
      return a / 4294967296;
    };
  })();
  const grad = ctx.createRadialGradient(w * 0.5, h * 0.45, 20, w * 0.5, h * 0.5, w * 0.72);
  grad.addColorStop(0, '#a39a48');
  grad.addColorStop(0.55, '#8d8c3f');
  grad.addColorStop(1, '#7b7d35');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  // 草斑与暖光
  for (let i = 0; i < 34; i++) {
    const x = rnd() * w;
    const y = rnd() * h;
    const r = 30 + rnd() * 110;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, rnd() > 0.5 ? 'rgba(196,174,88,0.34)' : 'rgba(114,120,52,0.3)');
    g.addColorStop(1, 'rgba(140,140,60,0)');
    ctx.fillStyle = g;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const blade = ['rgba(245,226,146,0.18)', 'rgba(66,70,26,0.22)', 'rgba(212,190,100,0.16)'];
  for (let i = 0; i < 3600; i++) {
    ctx.fillStyle = blade[Math.floor(rnd() * blade.length)];
    ctx.fillRect(rnd() * w, rnd() * h, 1.5, 2.5 + rnd() * 5);
  }
  // 小野花
  ctx.globalAlpha = 0.85;
  for (let i = 0; i < 60; i++) {
    ctx.fillStyle = ['#fff1cf', '#ffd684', '#ffa06a'][i % 3];
    ctx.beginPath();
    ctx.arc(rnd() * w, rnd() * h, 1.5 + rnd() * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 暖色柔光
  const glow = ctx.createRadialGradient(w * 0.3, h * 0.24, 0, w * 0.3, h * 0.24, w * 0.55);
  glow.addColorStop(0, 'rgba(255,206,130,0.24)');
  glow.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, w, h);
}

function drawWarmPedestal(ctx, w, h) {
  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#c4874e');
  grad.addColorStop(0.5, '#b67843');
  grad.addColorStop(1, '#a56839');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  const rnd = (() => {
    let a = 5523;
    return () => {
      a = (a * 1664525 + 1013904223) >>> 0;
      return a / 4294967296;
    };
  })();
  ctx.strokeStyle = 'rgba(84,44,20,0.34)';
  ctx.lineWidth = 4;
  for (let y = 0; y < h; y += 62) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(w, y);
    ctx.stroke();
  }
  for (let i = 0; i < 26; i++) {
    const x = rnd() * w;
    const y = Math.floor(rnd() * (h / 62)) * 62;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + 62);
    ctx.stroke();
  }
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = rnd() > 0.5 ? 'rgba(255,218,158,0.1)' : 'rgba(74,36,16,0.12)';
    ctx.fillRect(rnd() * w, rnd() * h, 1.5 + rnd() * 2, 1.5 + rnd() * 3);
  }
  const glow = ctx.createRadialGradient(w * 0.5, h * 0.45, 0, w * 0.5, h * 0.5, w * 0.55);
  glow.addColorStop(0, 'rgba(255,220,156,0.28)');
  glow.addColorStop(1, 'rgba(255,190,110,0)');
  ctx.fillStyle = glow;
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
      sky: '#ffd4a2',
      ground: '#6b3b22',
      hemi: 1.25,
      key: '#ffe2b0',
      keyIntensity: 2.35,
      rim: '#ff8c58',
      rimIntensity: 1.25,
    });

    // 落日暖阳下的草甸小岛：金色草坪，边缘一圈暖光。
    const topMat = new THREE.MeshStandardMaterial({
      map: canvasTex(512, 512, drawSunsetStage, [1.5, 1.5]),
      roughness: 0.94,
      metalness: 0,
    });
    const sideMat = new THREE.MeshStandardMaterial({ color: '#7d4a2b', roughness: 0.88 });
    const bottomMat = new THREE.MeshStandardMaterial({ color: '#4f2c19', roughness: 0.95 });
    const island = new THREE.Mesh(new THREE.CylinderGeometry(2.8, 2.72, 0.48, 64), [sideMat, topMat, bottomMat]);
    island.position.y = -0.24;
    island.receiveShadow = true;
    this.scene.add(island);
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(2.64, 2.8, 64),
      new THREE.MeshBasicMaterial({ color: '#ffcf7c', transparent: true, opacity: 0.55, toneMapped: false }),
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.014;
    this.scene.add(rim);
    const warmEdge = new THREE.Mesh(
      new THREE.TorusGeometry(2.73, 0.028, 7, 96),
      new THREE.MeshBasicMaterial({ color: '#ffb45c', transparent: true, opacity: 0.82, toneMapped: false }),
    );
    warmEdge.rotation.x = Math.PI / 2;
    warmEdge.position.y = 0.02;
    this.scene.add(warmEdge);
    const edgeGlow = addGlow(this.scene, '#ffae5e', 6.8, 1.3, 0.22, [0, 0.08, 0]);
    edgeGlow.material.fog = false;

    // 木质招牌、彩旗、暖色小树和向日葵，把猫猫的小岛变成落日赛场。
    const sign = makeSignBoard(rawTex, {
      text: 'HAKIMI',
      sub: 'SUNSET ARENA · 暖阳赛场',
      width: 2.25,
      height: 1.18,
      bg: '#572919',
      fg: '#ffe8bd',
      accent: '#ffc46a',
      border: '#d99a52',
      mainFrac: 0.52,
      subFrac: 0.16,
      emit: 0.16,
      wood: '#6b3c24',
    });
    sign.position.set(0.05, 1.95, -2.18);
    this.scene.add(sign);
    for (const x of [-0.82, 0.92]) {
      const p = new THREE.Mesh(
        new THREE.BoxGeometry(0.1, 1.45, 0.1),
        new THREE.MeshStandardMaterial({ color: '#653923', roughness: 0.86 }),
      );
      p.position.set(x, 1.02, -2.25);
      p.castShadow = true;
      this.scene.add(p);
    }

    const treeL = makeStylizedTree(0.52, { palette: ['#d38c36', '#e0a345', '#bf722e', '#d9993e'], trunk: '#74462b' });
    treeL.position.set(-2.38, 0.0, -1.62);
    treeL.rotation.y = 0.4;
    this.scene.add(treeL);
    const treeR = makeStylizedTree(0.48, { palette: ['#c87f34', '#dda143', '#b86b2c', '#d4933b'], trunk: '#74462b' });
    treeR.position.set(2.36, 0.0, -1.52);
    treeR.rotation.y = 2.4;
    this.scene.add(treeR);

    for (const [x, z, s, ry] of [[-2.15, 0.32, 0.46, Math.PI], [2.08, 0.52, 0.42, Math.PI + 0.3], [1.7, -1.38, 0.4, Math.PI - 0.2], [-1.62, -1.42, 0.42, Math.PI + 0.2]]) {
      const sf = makeSunflower(s);
      sf.position.set(x, 0.01, z);
      sf.rotation.y = ry;
      this.scene.add(sf);
    }

    this.buntings = [
      makeBunting({
        a: [-2.58, 2.56, -1.9],
        b: [-1.3, 2.42, -2.14],
        colors: ['#ffe6b8', '#ff9c5c', '#ffc56b', '#d95c3e', '#f4d7a8'],
        count: 6,
        sag: 0.2,
        flagW: 0.3,
        flagH: 0.4,
      }),
      makeBunting({
        a: [1.3, 2.42, -2.14],
        b: [2.56, 2.5, -1.9],
        colors: ['#ffc56b', '#ffe6b8', '#d95c3e', '#ff9c5c', '#ffe6b8'],
        count: 6,
        sag: 0.2,
        flagW: 0.3,
        flagH: 0.4,
      }),
    ];
    for (const bunting of this.buntings) this.scene.add(bunting.group);
    for (const x of [-2.58, 2.56]) {
      const p = new THREE.Mesh(
        new THREE.CylinderGeometry(0.035, 0.045, 2.6, 6),
        new THREE.MeshStandardMaterial({ color: '#6b3f27', roughness: 0.85 }),
      );
      p.position.set(x, 1.3, -1.9);
      this.scene.add(p);
    }

    const warm = new THREE.PointLight('#ffb36b', 20, 11, 2);
    warm.position.set(1.6, 2.3, 2.4);
    this.scene.add(warm);
    const warm2 = new THREE.PointLight('#ff9a5c', 12, 9, 2);
    warm2.position.set(-1.8, 1.6, 1.2);
    this.scene.add(warm2);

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
    for (const bunting of this.buntings || []) bunting.update(t);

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
      sky: '#ffd4a2',
      ground: '#6a3a22',
      hemi: 1.22,
      key: '#ffe2b0',
      keyIntensity: 2.3,
      rim: '#ff8d59',
      rimIntensity: 1.3,
    });
    // 落日军场上的圆形木质舞台：一只猫站在暖阳下。
    const sideMat = new THREE.MeshStandardMaterial({ color: '#6f3d25', roughness: 0.82 });
    const topMat = new THREE.MeshStandardMaterial({
      map: canvasTex(512, 512, drawWarmPedestal, [1.2, 1.2]),
      roughness: 0.62,
      metalness: 0.04,
    });
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.3, 0.24, 48), [sideMat, topMat, sideMat]);
    pedestal.position.y = 0.0;
    pedestal.receiveShadow = true;
    pedestal.castShadow = true;
    this.scene.add(pedestal);
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(0.98, 1.16, 48),
      new THREE.MeshBasicMaterial({ color: '#ffd187', transparent: true, opacity: 0.46, depthWrite: false, toneMapped: false }),
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.125;
    this.scene.add(rim);
    const baseEdge = new THREE.Mesh(
      new THREE.TorusGeometry(1.225, 0.026, 7, 88),
      new THREE.MeshBasicMaterial({ color: '#ffb65f', transparent: true, opacity: 0.82, toneMapped: false }),
    );
    baseEdge.rotation.x = Math.PI / 2;
    baseEdge.position.y = 0.09;
    this.scene.add(baseEdge);
    const baseGlow = addGlow(this.scene, '#ffab5c', 3.2, 0.8, 0.24, [0, 0.14, 0]);
    baseGlow.material.fog = false;

    // 暖金色光环与星星灯。
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.027, 12, 80),
      new THREE.MeshBasicMaterial({ color: '#ffcb78', transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }),
    );
    halo.position.set(0, 1.2, -0.8);
    halo.rotation.x = 0.12;
    this.scene.add(halo);
    const haloGlow = addGlow(this.scene, '#ffb866', 4.2, 4.2, 0.16, [0, 1.2, -0.82]);
    haloGlow.material.fog = false;
    this.halo = halo;
    const starMat = new THREE.MeshBasicMaterial({ color: '#ffcf72', transparent: true, opacity: 0.92, toneMapped: false });
    this.stars = [];
    for (const [x, y, z, s, c] of [[-1.45, 2.25, -0.5, 0.14, '#ffcf72'], [1.5, 1.85, -0.3, 0.1, '#ff9160'], [1.1, 2.6, -0.8, 0.08, '#ffe4a8'], [-1.1, 0.65, 0.2, 0.07, '#ffb85e']]) {
      const star = starMesh(1, 0.45, 0.25, starMat.clone());
      star.material.color.set(c);
      star.position.set(x, y, z);
      star.scale.setScalar(s * 2.2);
      this.scene.add(star);
      addGlow(this.scene, c, 0.55, 0.55, 0.32, [x, y, z]);
      this.stars.push({ mesh: star, baseY: y, phase: x * 2.1 });
    }
    // 背后墙上的木质招牌与彩旗。
    const sign = makeSignBoard(rawTex, {
      text: '暖阳猫场',
      sub: 'SUNSET MEADOW · HAKIMI',
      width: 1.95,
      height: 0.92,
      bg: '#572919',
      fg: '#ffe8bd',
      accent: '#ffc46a',
      border: '#d99a52',
      mainFrac: 0.5,
      subFrac: 0.17,
      emit: 0.14,
      wood: '#6b3c24',
    });
    sign.position.set(0, 2.35, -1.6);
    this.scene.add(sign);
    this.buntings = [
      makeBunting({
        a: [-2.3, 2.72, -1.1],
        b: [-1.06, 2.52, -1.5],
        colors: ['#ffe6b8', '#ff9c5c', '#ffc56b', '#d95c3e', '#f4d7a8'],
        count: 5,
        sag: 0.18,
        flagW: 0.3,
        flagH: 0.4,
      }),
      makeBunting({
        a: [1.06, 2.52, -1.5],
        b: [2.3, 2.66, -1.1],
        colors: ['#ffc56b', '#ffe6b8', '#d95c3e', '#ff9c5c', '#ffe6b8'],
        count: 5,
        sag: 0.18,
        flagW: 0.3,
        flagH: 0.4,
      }),
    ];
    for (const bunting of this.buntings) this.scene.add(bunting.group);
    for (const [x, z, s] of [[-1.92, -0.5, 0.55], [1.95, -0.35, 0.5]]) {
      const sf = makeSunflower(s);
      sf.position.set(x, 0.02, z);
      sf.rotation.y = Math.PI + (x > 0 ? 0.3 : -0.3);
      this.scene.add(sf);
    }
    const warm = new THREE.PointLight('#ffb36b', 18, 9, 2);
    warm.position.set(2.0, 2.4, 2.2);
    this.scene.add(warm);
    const warm2 = new THREE.PointLight('#ff995c', 12, 8, 2);
    warm2.position.set(-2.0, 1.6, -0.4);
    this.scene.add(warm2);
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
    for (const bunting of this.buntings || []) bunting.update(t);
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
      sky: '#ffd4a2',
      ground: '#5d2e1a',
      hemi: 1.15,
      key: '#ffe0ae',
      keyIntensity: 2.25,
      rim: '#ff8f5b',
      rimIntensity: 1.35,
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
    this.lights.hemi.color.set('#ffd4a0');
    this.lights.hemi.groundColor.set('#64351e');
    this.lights.hemi.intensity = 1.1;
    this.lights.key.color.set('#ffe0ae');
    this.lights.key.intensity = 2.35;
    this.lights.rim.color.set('#ff8d5a');
    this.lights.rim.intensity = 1.4;
    this.scene.fog = null;
    const stage = this.stage;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.65, 0.28, 56), new THREE.MeshStandardMaterial({ color: '#6c4024', roughness: 0.72, metalness: 0.06 }));
    base.position.y = -0.14;
    base.receiveShadow = true;
    stage.add(base);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(2.35, 56), new THREE.MeshStandardMaterial({ color: '#7b2d1f', roughness: 0.88 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = 0.006;
    rug.receiveShadow = true;
    stage.add(rug);
    const rim = new THREE.Mesh(new THREE.RingGeometry(2.25, 2.38, 56), new THREE.MeshBasicMaterial({ color: '#f4b65c', toneMapped: false }));
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.013;
    stage.add(rim);

    const throne = createThrone();
    stage.add(throne);
    const warmLamp = new THREE.PointLight('#ffb36b', 34, 16, 2);
    warmLamp.position.set(-2.3, 2.7, 2.6);
    stage.add(warmLamp);
    const emberLamp = new THREE.PointLight('#ff8d58', 18, 13, 2);
    emberLamp.position.set(2.4, 2.2, 1.5);
    stage.add(emberLamp);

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
    const colors = ['#ffc266', '#ff8d5a', '#ffe7b8', '#f2a04a', '#e2694a'];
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
    this.lights.hemi.color.set('#e6b48c');
    this.lights.hemi.groundColor.set('#4d2a1a');
    this.lights.hemi.intensity = 1.0;
    this.lights.key.color.set('#ffd09a');
    this.lights.key.intensity = 2.0;
    this.lights.rim.color.set('#ff875f');
    this.lights.rim.intensity = 1.15;
    const stage = this.stage;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(2.05, 2.17, 0.24, 48), new THREE.MeshStandardMaterial({ color: '#5c3420', roughness: 0.72, metalness: 0.06 }));
    base.position.y = -0.12;
    base.receiveShadow = true;
    stage.add(base);
    const rug = new THREE.Mesh(new THREE.CircleGeometry(1.88, 48), new THREE.MeshStandardMaterial({ color: '#4a2a1c', roughness: 0.78 }));
    rug.rotation.x = -Math.PI / 2;
    rug.position.y = 0.005;
    rug.receiveShadow = true;
    stage.add(rug);
    const puddleMat = new THREE.MeshBasicMaterial({ color: '#a8633f', transparent: true, opacity: 0.22, depthWrite: false });
    const puddle = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.scale.set(1.25, 0.7, 1);
    puddle.position.set(0.15, 0.012, 0.18);
    stage.add(puddle);

    this.model = new CatModel(cat, skin, { scale: 0.95 });
    this.model.root.position.set(0, 0, 0);
    stage.add(this.model.root);
    this.model.root.rotation.y = 0.1;
    const duskLamp = new THREE.PointLight('#ff9c62', 24, 14, 2);
    duskLamp.position.set(-2.3, 1.9, 2.2);
    stage.add(duskLamp);
    const softWarm = new THREE.PointLight('#ffc07e', 15, 11, 2);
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
    const cloudMat = new THREE.MeshBasicMaterial({ color: '#c49372', transparent: true, opacity: 0.3 });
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
