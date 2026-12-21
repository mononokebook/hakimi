import * as THREE from 'three';
import { RULES, clamp, normalizeAngle } from '../../shared/gameConfig.js';
import { buildWarmArena, WARM_ARENA_IDS, WARM_TIME_IDS } from './warmArena.js';
import { CatModel, DummyModel } from './catModel.js';

const damp = THREE.MathUtils.damp;
const lerp = THREE.MathUtils.lerp;

const UNIT_RING = new THREE.RingGeometry(0.935, 1.0, 96);
const UNIT_TORUS = new THREE.TorusGeometry(1, 0.05, 5, 44);
let SPARK_TEX = null;
let PLUS_TEX = null;
let SECTOR_GEO = null;

function plusTexture() {
  if (PLUS_TEX) return PLUS_TEX;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  ctx.clearRect(0, 0, 64, 64);
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = 'rgba(255,255,255,0.9)';
  ctx.shadowBlur = 8;
  const r = 9;
  ctx.beginPath();
  ctx.roundRect(27, 10, 10, 44, r);
  ctx.roundRect(10, 27, 44, 10, r);
  ctx.fill();
  PLUS_TEX = new THREE.CanvasTexture(c);
  return PLUS_TEX;
}

function shieldMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uOpacity: { value: 0 },
      uColor: { value: new THREE.Color('#9fe3ff') },
    },
    vertexShader: [
      'varying vec3 vN; varying vec3 vV;',
      'void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    ].join('\n'),
    fragmentShader: [
      'uniform float uOpacity; uniform vec3 uColor; varying vec3 vN; varying vec3 vV;',
      'void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0); float grid = 0.5 + 0.5 * sin(vN.y * 22.0); float a = uOpacity * (0.08 + f * 1.05 + grid * 0.08); gl_FragColor = vec4(uColor * (0.85 + f * 0.9), a); }',
    ].join('\n'),
  });
}

function sparkTexture() {
  if (SPARK_TEX) return SPARK_TEX;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  SPARK_TEX = new THREE.CanvasTexture(c);
  return SPARK_TEX;
}

function sectorGeometry() {
  if (SECTOR_GEO) return SECTOR_GEO;
  const R = RULES.charged.radius;
  const half = RULES.charged.halfAngleRad;
  const seg = 40;
  const pos = [0, 0, 0];
  const idx = [];
  for (let i = 0; i <= seg; i++) {
    const a = -half + (i / seg) * half * 2;
    pos.push(Math.sin(a) * R, 0, Math.cos(a) * R);
    if (i < seg) idx.push(0, i + 1, i + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(idx);
  SECTOR_GEO = geo;
  return geo;
}

let SECTOR_OUTLINE_GEO = null;
function sectorOutlineGeometry() {
  if (SECTOR_OUTLINE_GEO) return SECTOR_OUTLINE_GEO;
  const R = RULES.charged.radius;
  const half = RULES.charged.halfAngleRad;
  const seg = 40;
  const pts = [new THREE.Vector3(0, 0, 0)];
  for (let i = 0; i <= seg; i++) {
    const a = -half + (i / seg) * half * 2;
    pts.push(new THREE.Vector3(Math.sin(a) * R, 0, Math.cos(a) * R));
  }
  pts.push(new THREE.Vector3(0, 0, 0));
  SECTOR_OUTLINE_GEO = new THREE.BufferGeometry().setFromPoints(pts);
  return SECTOR_OUTLINE_GEO;
}

function sectorMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uOpacity: { value: 0 },
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uRadius: { value: RULES.charged.radius },
      uColorA: { value: new THREE.Color('#ffd773') },
      uColorB: { value: new THREE.Color('#ff8d4c') },
    },
    vertexShader: [
      'varying vec2 vXZ;',
      'void main(){ vXZ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    ].join('\n'),
    fragmentShader: [
      'uniform float uOpacity; uniform float uTime; uniform float uProgress; uniform float uRadius; uniform vec3 uColorA; uniform vec3 uColorB;',
      'varying vec2 vXZ;',
      'void main(){',
      '  float d = length(vXZ) / uRadius;',
      '  float ang = atan(vXZ.x, vXZ.y);',
      '  float rays = 0.5 + 0.5 * sin(ang * 22.0 + uTime * 2.5 - d * 13.0);',
      '  float edge = smoothstep(0.93, 0.995, d);',
      '  float outer = edge * (1.0 - smoothstep(0.995, 1.0, d));',
      '  vec3 col = mix(uColorA, uColorB, d);',
      '  float alpha = uOpacity * (0.13 + 0.14 * d + 0.1 * rays * (0.4 + 0.6 * uProgress) + 0.82 * outer);',
      '  gl_FragColor = vec4(col, alpha);',
      '}',
    ].join('\n'),
  });
}

function makeFlatRing(color, opacity = 0.2) {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(UNIT_RING, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.042;
  mesh.visible = false;
  mesh.renderOrder = 2;
  return mesh;
}

const QUALITY_PRESETS = {
  ultra: {
    name: '画质优先',
    dprCap: 2,
    minScale: 0.85,
    shadow: 4096,
    fur: 3,
    ambientFur: 2,
    exposure: 1.06,
    filter: 'saturate(1.1) contrast(1.06) brightness(1.025)',
  },
  balanced: {
    name: '均衡 144fps',
    dprCap: 1.5,
    minScale: 0.7,
    shadow: 2048,
    fur: 2,
    ambientFur: 1,
    exposure: 1.035,
    filter: 'saturate(1.07) contrast(1.045) brightness(1.015)',
  },
  performance: {
    name: '性能优先',
    dprCap: 1,
    minScale: 0.55,
    shadow: 1024,
    fur: 0,
    ambientFur: 0,
    exposure: 1.0,
    filter: 'saturate(1.04) contrast(1.03)',
  },
};

export const QUALITY_LABELS = Object.fromEntries(
  Object.entries(QUALITY_PRESETS).map(([k, v]) => [k, v.name]),
);

const PREDICT_MAP = {
  attack: 'attackStart',
  guard: 'guardStart',
  hiss: 'hiss',
  charge: 'chargeStart',
  heal: 'healStart',
};

export class BattleScene {
  constructor(canvas, options = {}) {
    this.canvas = canvas;
    this.touch = Boolean(options.touch);
    this.callbacks = options.callbacks || {};
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: false,
      powerPreference: 'high-performance',
      desynchronized: true,
      preserveDrawingBuffer: false,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.touch ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    // 识别软件渲染（无头测试环境的 SwiftShader）：自动关闭高成本毛壳/自适应降分辨率，避免测试环境卡死。
    let gpuName = 'unknown';
    try {
      const gl = this.renderer.getContext();
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      gpuName = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || 'unknown');
    } catch {
      gpuName = 'unknown';
    }
    this.gpuName = gpuName;
    this.softwareGL = /swiftshader|llvmpipe|software|basic render/i.test(gpuName);
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, 1, 0.1, 260);
    this.camera.position.set(0, 8.5, 16);
    this.camera.lookAt(0, 1, 0);
    this.arena = null;
    this.arenaId = null;
    this.arenaTime = WARM_TIME_IDS.includes(options.arenaTime) ? options.arenaTime : 'sunset';
    this.arenaFestive = Boolean(options.arenaFestive);
    this.timedFx = [];
    this.effects = [];
    this.particles = [];
    this.floatQueue = [];
    this.setArena(options.arenaId || WARM_ARENA_IDS[0], {
      time: this.arenaTime,
      festive: this.arenaFestive,
    });

    this.cameraYaw = 0;
    this.cameraPitch = 0.22;
    this.lockSnapPending = true;
    this.localSlot = 0;
    this.phase = 'prep';
    this.snapshot = null;
    this.entities = new Map();
    this.active = false;
    this.raf = 0;
    this.lastFrame = 0;
    this.time = 0;
    this.shake = 0;
    this.overviewAngle = 0;
    this._overheadVec = new THREE.Vector3();

    // 画质、帧率与响应性能状态
    this.quality = QUALITY_PRESETS[options.quality] ? options.quality : 'balanced';
    this.comfort = options.comfort !== false; // 默认防晕 3D 开启
    this.targetFps = options.targetFps || 144;
    this._preset = QUALITY_PRESETS[this.quality];
    this.resolutionScale = 1;
    this.width = 1;
    this.height = 1;
    this.adaptive = options.adaptive !== false;
    this.displayMaxFps = 0;
    this._adaptUpStreak = 0;
    this._perfFrames = 0;
    this._perfSince = 0;
    this._frameTimeEma = 16.7;
    this._perf = {
      fps: 0,
      frameMs: 0,
      quality: this.quality,
      comfort: this.comfort,
      resolutionScale: 1,
      pixelRatio: 1,
      renderWidth: 0,
      renderHeight: 0,
      cssWidth: 0,
      cssHeight: 0,
      gpu: this.gpuName,
      softwareGL: this.softwareGL,
      targetFps: this.targetFps,
      displayMaxFps: 0,
      drawCalls: 0,
      triangles: 0,
      inputVisualMs: null,
      inputConfirmMs: null,
      lastAction: null,
      predictions: 0,
    };
    this._predFx = new Map();
    this._lastInput = null;
    this._pendingConfirmAt = 0;
    this._boundFrame = this._frame.bind(this);
    this.resize();
    this.applyQuality(this.quality, { silent: true });
    window.addEventListener('resize', () => this.resize());
  }

  _qualityPreset() {
    return QUALITY_PRESETS[this.quality] || QUALITY_PRESETS.balanced;
  }

  /** 应用画质档位：色调/锐度滤镜、曝光、像素比上限、阴影分辨率、猫毛壳层层数与草丛密度。 */
  applyQuality(name = this.quality, opts = {}) {
    const next = QUALITY_PRESETS[name] ? name : 'balanced';
    this.quality = next;
    const p = this._qualityPreset();
    this._preset = p;
    if (!opts.keepScale) {
      this.resolutionScale = 1;
      this._adaptUpStreak = 0;
      this.displayMaxFps = 0;
    }
    this.renderer.toneMappingExposure = p.exposure;
    this.canvas.style.filter = p.filter;
    this._applyPixelRatio();
    this._applyShadows(this.softwareGL ? 1024 : p.shadow);
    this._applyFurLayers();
    this._applyComfort();
    if (this.arena?.setQuality) this.arena.setQuality(this.quality);
    this._perf.quality = this.quality;
    return this.quality;
  }

  _applyPixelRatio() {
    const p = this._preset || this._qualityPreset();
    const cap = this.touch ? Math.min(p.dprCap, 1.5) : p.dprCap;
    const base = Math.max(0.4, Math.min(window.devicePixelRatio || 1, cap) * this.resolutionScale);
    // 软件渲染（无头 SwiftShader）只用于自动化测试：限制低分辨率避免单帧数秒拖慢测试；真实显卡不受影响
    const dpr = this.softwareGL ? Math.min(base, 0.3) : base;
    this.renderer.setPixelRatio(dpr);
    this.renderer.setSize(this.width || 1, this.height || 1, false);
    this._currentDpr = dpr;
    if (this._perf) {
      this._perf.pixelRatio = dpr;
      this._perf.renderWidth = this.renderer.domElement.width;
      this._perf.renderHeight = this.renderer.domElement.height;
      this._perf.resolutionScale = this.resolutionScale;
    }
  }

  _applyShadows(size) {
    this._shadowSize = size;
    this.scene?.traverse((obj) => {
      if (!obj.isLight || !obj.shadow) return;
      const ms = obj.shadow.mapSize;
      if (ms.x !== size) {
        ms.set(size, size);
        if (obj.shadow.map) {
          obj.shadow.map.dispose();
          obj.shadow.map = null;
        }
      }
      obj.shadow.bias = -0.00035;
      obj.shadow.normalBias = 0.028;
      if ('radius' in obj.shadow) obj.shadow.radius = 2;
    });
  }

  _applyFurLayers() {
    const p = this._preset || this._qualityPreset();
    const mainLayers = this.softwareGL ? 0 : p.fur;
    const ambientLayers = this.softwareGL ? 0 : p.ambientFur;
    for (const ent of this.entities.values()) {
      if (ent.isDummy || !ent.model?.setFurLayers) continue;
      ent.model.setFurLayers(ent.slot === this.localSlot ? mainLayers : Math.max(0, mainLayers - 1));
    }
    const amb = this.arena?.ambient;
    if (amb) {
      for (const k of amb.kittens || []) k.model?.setFurLayers?.(ambientLayers);
      amb.sitter?.model?.setFurLayers?.(ambientLayers);
    }
  }

  _applyComfort() {
    this._perf.comfort = this.comfort;
    this.canvas.classList.toggle('is-comfort', this.comfort);
  }

  setComfort(on) {
    this.comfort = Boolean(on);
    if (this.comfort) this.shake = Math.min(this.shake, 0.06);
    this._applyComfort();
    return this.comfort;
  }

  /** 标记一次本地输入：用于统计输入→画面与输入→服务端确认的耗时。 */
  _noteLocalInput(action, predicted, t0) {
    const dtVisual = Number((performance.now() - t0).toFixed(2));
    this._perf.inputVisualMs = dtVisual;
    this._perf.lastAction = action;
    this._perf.predictions++;
    this._lastInput = { action, predicted, t0 };
    if (predicted) this._pendingConfirmAt = t0;
    return dtVisual;
  }

  getPerf() {
    return {
      ...this._perf,
      fps: Math.round(this._perf.fps * 10) / 10,
      frameMs: Math.round(this._perf.frameMs * 100) / 100,
      resolutionScale: Math.round(this.resolutionScale * 100) / 100,
      pixelRatio: Math.round((this._currentDpr || 1) * 100) / 100,
      renderWidth: this.renderer.domElement.width,
      renderHeight: this.renderer.domElement.height,
      quality: this.quality,
      comfort: this.comfort,
      targetFps: this.targetFps,
      displayMaxFps: Math.round(this.displayMaxFps),
    };
  }

  setActive(active) {
    this.active = active;
    if (active) {
      this.lastFrame = performance.now();
      this._perfSince = 0;
      this._perfFrames = 0;
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(this._boundFrame);
      this.resize();
    } else {
      cancelAnimationFrame(this.raf);
    }
  }

  /** 切换战斗背景（足球场 / 篮球场 / 草地 / 擂台），可同时指定随机时段与圣诞彩蛋。 */
  setArena(id, opts = {}) {
    const next = WARM_ARENA_IDS.includes(id) ? id : WARM_ARENA_IDS[0];
    const time = WARM_TIME_IDS.includes(opts.time) ? opts.time : (this.arenaTime || 'sunset');
    const festive = typeof opts.festive === 'boolean' ? opts.festive : false;
    if (this.arena && this.arenaId === next && this.arenaTime === time && this.arenaFestive === festive) {
      return next;
    }
    if (this.arena) {
      this.arena.dispose();
      this.arena = null;
    }
    this.arena = buildWarmArena(this.scene, next, { time, festive });
    this.arenaId = next;
    this.arenaTime = time;
    this.arenaFestive = festive;
    if (this._preset) {
      this.arena.setQuality?.(this.quality);
      this._applyShadows(this.softwareGL ? 1024 : this._preset.shadow);
      this._applyFurLayers();
    }
    return next;
  }

  getArena() {
    return this.arenaId;
  }

  getArenaState() {
    return {
      id: this.arenaId,
      time: this.arenaTime,
      festive: this.arenaFestive,
      meta: this.arena?.meta || null,
    };
  }

  /** 把技能事件传给背景环境，让彩带、蝴蝶、小鸟和小猫做出反应。 */
  _pulseArena(kind, x = 0, z = 0, power = 1) {
    if (this.arena && typeof this.arena.pulse === 'function') {
      this.arena.pulse(kind, x, z, power);
    }
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.width = w;
    this.height = h;
    if (this._perf) {
      this._perf.cssWidth = w;
      this._perf.cssHeight = h;
    }
    this._applyPixelRatio();
    this.camera.aspect = w / h;
    this.camera.fov = this.touch && w > h ? 63 : 56;
    this.camera.updateProjectionMatrix();
  }

  setCameraAngle(yaw, pitch = 0.22) {
    this.cameraYaw = normalizeAngle(yaw);
    this.cameraPitch = pitch;
  }

  snapCameraLock() {
    this.lockSnapPending = true;
  }

  getAimYaw() {
    const local = this.entities.get(this.localSlot);
    const enemy = this._getLockEnemy(local);
    if (local && enemy) {
      const dx = enemy.x - local.x;
      const dz = enemy.z - local.z;
      if (Math.hypot(dx, dz) > 0.02) return normalizeAngle(Math.atan2(dx, dz));
    }
    return this.cameraYaw;
  }

  /** 返回当前锁定的敌方实体（练习模式下为木偶）。 */
  _getLockEnemy(local = this.entities.get(this.localSlot)) {
    if (!local) return null;
    for (const ent of this.entities.values()) {
      if (ent.slot !== this.localSlot && ent.hasSnapshot) return ent;
    }
    return null;
  }

  _disposeNode(node) {
    node.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      const mats = Array.isArray(obj.material) ? obj.material : obj.material ? [obj.material] : [];
      for (const m of mats) m.dispose?.();
    });
  }

  _removeEntityVisual(ent) {
    this.scene.remove(ent.model.root);
    if (ent.ring) {
      this.scene.remove(ent.ring);
      ent.ring.material.dispose();
    }
    if (ent.brokenRing) {
      this.scene.remove(ent.brokenRing);
      ent.brokenRing.material.dispose();
    }
    if (ent.sectorGroup) {
      this.scene.remove(ent.sectorGroup);
      ent.sectorMat?.dispose?.();
      ent.sectorLineMat?.dispose?.();
    }
    if (ent.aura) {
      this.scene.remove(ent.aura.group);
      this._disposeNode(ent.aura.group);
    }
  }

  clearEntities() {
    for (const ent of this.entities.values()) {
      this._removeEntityVisual(ent);
    }
    this.entities.clear();
    this.lockSnapPending = true;
    for (const e of this.effects) {
      this.scene.remove(e.mesh);
      if (e.mesh.material?.dispose) e.mesh.material.dispose();
    }
    this.effects = [];
    for (const p of this.particles) {
      this.scene.remove(p.points);
      p.points.geometry.dispose();
      p.mat.dispose();
    }
    this.particles = [];
    for (const fx of this.timedFx) {
      this.scene.remove(fx.obj);
      this._disposeNode(fx.obj);
    }
    this.timedFx = [];
  }

  _createEntity(f) {
    let model;
    if (f.isDummy) model = new DummyModel({ scale: 0.82 });
    else model = new CatModel(f.cat, f.skin, { scale: 0.82 });
    model.root.position.set(f.x ?? 0, 0, f.z ?? 0);
    model.root.rotation.y = f.yaw ?? 0;
    this.scene.add(model.root);

    const ent = {
      slot: f.slot,
      isDummy: Boolean(f.isDummy),
      cat: f.cat,
      skin: f.skin,
      model,
      x: f.x ?? 0,
      z: f.z ?? 0,
      yaw: f.yaw ?? 0,
      targetX: f.x ?? 0,
      targetZ: f.z ?? 0,
      targetYaw: f.yaw ?? 0,
      fromX: f.x ?? 0,
      fromZ: f.z ?? 0,
      state: f.state || 'idle',
      stateAgeMs: f.stateAgeMs || 0,
      stateRemainingMs: f.stateRemainingMs || 0,
      brokenRemainingMs: f.brokenRemainingMs || 0,
      invulnRemainingMs: f.invulnRemainingMs || 0,
      chargeRatio: f.chargeRatio || 0,
      sprinting: Boolean(f.sprinting),
      speed: 0,
      heightY: 0.8,
    };

    if (!f.isDummy) {
      ent.ring = makeFlatRing('#fff5c8', 0.12);
      this.scene.add(ent.ring);
      ent.brokenRing = makeFlatRing('#c28cff', 0.25);
      ent.brokenRing.scale.setScalar(1.05);
      this.scene.add(ent.brokenRing);

      ent.sectorGroup = new THREE.Group();
      ent.sectorMat = sectorMaterial();
      const mesh = new THREE.Mesh(sectorGeometry(), ent.sectorMat);
      mesh.position.y = 0.047;
      mesh.renderOrder = 1;
      ent.sectorGroup.add(mesh);
      const lineMat = new THREE.LineBasicMaterial({
        color: '#ffe6a4',
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
        toneMapped: false,
      });
      const outline = new THREE.Line(sectorOutlineGeometry(), lineMat);
      outline.position.y = 0.05;
      ent.sectorGroup.add(outline);
      ent.sectorLineMat = lineMat;
      ent.sectorGroup.visible = false;
      this.scene.add(ent.sectorGroup);
      this._createEntityAura(ent);
    }
    this.entities.set(ent.slot, ent);
  }

  /** 每个战斗单位常驻的特效容器：护盾、回血光环、蓄力气环，按状态淡入淡出。 */
  _createEntityAura(ent) {
    const group = new THREE.Group();
    group.visible = false;
    this.scene.add(group);
    const aura = { group, guardW: 0, healW: 0, chargeW: 0, flash: 0 };

    aura.shieldMat = shieldMaterial();
    aura.shield = new THREE.Mesh(new THREE.SphereGeometry(0.98, 24, 16), aura.shieldMat);
    aura.shield.position.y = 0.58;
    aura.shield.scale.set(1, 0.96, 1);
    aura.shield.renderOrder = 4;
    group.add(aura.shield);

    aura.guardRings = [];
    const guardRingGeo = new THREE.TorusGeometry(0.88, 0.024, 5, 36);
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: '#b6ecff',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const ring = new THREE.Mesh(guardRingGeo, mat);
      ring.rotation.x = Math.PI / 2 + (i ? 0.65 : 0.25);
      ring.position.y = 0.62 + i * 0.12;
      ring.renderOrder = 4;
      group.add(ring);
      aura.guardRings.push({ mesh: ring, mat, phase: i * 2.1 });
    }

    aura.healRingMat = new THREE.MeshBasicMaterial({
      color: '#9ef0b4',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    aura.healRing = new THREE.Mesh(new THREE.TorusGeometry(0.8, 0.05, 6, 36), aura.healRingMat);
    aura.healRing.rotation.x = Math.PI / 2;
    aura.healRing.position.y = 0.09;
    group.add(aura.healRing);

    aura.healGlowMat = new THREE.MeshBasicMaterial({
      color: '#8fe8a8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    aura.healGlow = new THREE.Mesh(new THREE.SphereGeometry(0.62, 14, 10), aura.healGlowMat);
    aura.healGlow.position.y = 0.62;
    aura.healGlow.scale.set(0.85, 1.05, 0.85);
    group.add(aura.healGlow);

    aura.plusSprites = [];
    for (let i = 0; i < 6; i++) {
      const mat = new THREE.SpriteMaterial({
        map: plusTexture(),
        color: '#aef5c2',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(0.26, 0.26, 1);
      group.add(sp);
      aura.plusSprites.push({ sp, mat, phase: i / 6, side: (i % 2 ? 1 : -1) * (0.6 + (i % 3) * 0.35) });
    }

    aura.chargeRings = [];
    for (let i = 0; i < 2; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i ? '#ffefb0' : '#ffc24a',
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const ring = new THREE.Mesh(new THREE.TorusGeometry(i ? 0.92 : 0.64, i ? 0.024 : 0.04, 5, 36), mat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = 0.085 + i * 0.02;
      ring.renderOrder = 3;
      group.add(ring);
      aura.chargeRings.push({ mesh: ring, mat, dir: i ? -1 : 1, base: i ? 0.92 : 0.64 });
    }

    aura.chargeSprites = [];
    for (let i = 0; i < 8; i++) {
      const mat = new THREE.SpriteMaterial({
        map: sparkTexture(),
        color: '#ffd77a',
        transparent: true,
        opacity: 0,
        depthWrite: false,
        toneMapped: false,
        blending: THREE.AdditiveBlending,
      });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(0.22, 0.22, 1);
      group.add(sp);
      aura.chargeSprites.push({ sp, mat, phase: i / 8 });
    }

    ent.aura = aura;
  }

  applySnapshot(snap) {
    this.snapshot = snap;
    this.phase = snap.phase;
    this.localSlot = snap.you;
    const live = snap.players?.filter((p) => p.x !== undefined) || [];
    if (live.length) {
      for (const f of live) {
        let ent = this.entities.get(f.slot);
        if (!ent || ent.cat !== f.cat || ent.skin !== f.skin || ent.isDummy !== f.isDummy) {
          if (ent) this._removeEntityVisual(ent);
          this._createEntity(f);
          ent = this.entities.get(f.slot);
          this._applyFurLayers();
        }
        // 如果上一步不在战斗场景，先把可视位置对齐，避免从远处的滑入
        if (!ent.hasSnapshot) {
          ent.x = f.x;
          ent.z = f.z;
          ent.yaw = f.yaw;
          ent.targetX = f.x;
          ent.targetZ = f.z;
          ent.targetYaw = f.yaw;
          ent.hasSnapshot = true;
        }
        const prevState = ent.state;
        ent.targetX = f.x;
        ent.targetZ = f.z;
        ent.targetYaw = f.yaw;
        ent.state = f.state || 'idle';
        ent.stateAgeMs = f.stateAgeMs || 0;
        ent.stateRemainingMs = f.stateRemainingMs || 0;
        ent.brokenRemainingMs = f.brokenRemainingMs || 0;
        ent.invulnRemainingMs = f.invulnRemainingMs || 0;
        ent.chargeRatio = f.chargeRatio || 0;
        ent.sprinting = Boolean(f.sprinting);

        // 服务端确认了本地预测的状态：清除预测；若对手/服务端状态不同则立即回滚到权威状态。
        if (ent.predicted && f.slot === this.localSlot) {
          if (ent.state === ent.predicted.state) {
            if (this._pendingConfirmAt) {
              this._perf.inputConfirmMs = Number((performance.now() - this._pendingConfirmAt).toFixed(1));
              this._pendingConfirmAt = 0;
            }
            ent.predicted = null;
          } else if (ent.state !== prevState && ent.state !== 'idle') {
            ent.predicted = null;
          }
        }
      }
    }
  }

  ghostEntity(slot, toX, toZ) {
    const ent = this.entities.get(slot);
    if (!ent) return;
    ent.x = toX;
    ent.z = toZ;
    ent.targetX = toX;
    ent.targetZ = toZ;
  }

  _spawnGroundRing(x, z, radius, color, duration = 0.4, opacity = 0.55, fromScale = 0.35) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(UNIT_RING, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(x, 0.05, z);
    mesh.scale.setScalar(radius * fromScale);
    mesh.renderOrder = 3;
    this.scene.add(mesh);
    this.effects.push({
      mesh,
      mat,
      start: performance.now() / 1000,
      duration,
      fromScale,
      toScale: 1,
      baseOpacity: opacity,
      radius,
    });
  }

  _spawnSparks(x, y, z, color, count = 10, power = 1) {
    const positions = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const up = 0.4 + Math.random() * 1.6;
      const h = 0.6 + Math.random() * 2.0;
      vel[i * 3] = Math.cos(a) * h * power;
      vel[i * 3 + 1] = up * power;
      vel[i * 3 + 2] = Math.sin(a) * h * power;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.34,
      map: sparkTexture(),
      transparent: true,
      opacity: 1,
      depthWrite: false,
      color: new THREE.Color(color),
      blending: THREE.AdditiveBlending,
      sizeAttenuation: true,
      toneMapped: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
    this.particles.push({
      points,
      geo,
      mat,
      pos: positions,
      vel,
      start: performance.now() / 1000,
      life: 0.42,
      count,
    });
  }

  _spawnTimedFx(obj, duration, onUpdate) {
    this.scene.add(obj);
    this.timedFx.push({
      obj,
      start: performance.now() / 1000,
      duration,
      onUpdate,
    });
  }

  /** 弧形斩击光刃：普通攻击 / 蓄力重击。 */
  _spawnSlash(x, z, yaw, opts = {}) {
    const charged = Boolean(opts.charged);
    const radius = opts.radius ?? (charged ? 1.35 : 1.02);
    const arcs = opts.arcs ?? (charged ? 4 : 3);
    const palette = charged
      ? ['#fff6c8', '#ffcf58', '#ff8536', '#ffe38f']
      : ['#fff8e2', '#ffd27a', '#ff9e5a'];
    const group = new THREE.Group();
    group.position.set(x, 0.74, z);
    group.rotation.y = yaw;
    const arcLen = Math.PI * 1.04;
    const items = [];
    for (let i = 0; i < arcs; i++) {
      const pivot = new THREE.Group();
      pivot.rotation.z = (i - (arcs - 1) / 2) * (charged ? 0.12 : 0.15);
      const mat = new THREE.MeshBasicMaterial({
        color: palette[i % palette.length],
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const tube = Math.max(0.028, (charged ? 0.085 : 0.06) - i * 0.012);
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius + i * 0.13, tube, 5, 26, arcLen), mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.position.y = i * 0.035;
      mesh.renderOrder = 4;
      pivot.add(mesh);
      group.add(pivot);
      items.push({ pivot, mat, baseOp: 0.95 - i * 0.14, phase: i * 0.15 });
    }
    group.scale.setScalar(0.8);
    this._spawnTimedFx(group, charged ? 0.48 : 0.3, (p) => {
      const ease = 1 - Math.pow(1 - p, 2.3);
      group.scale.setScalar(0.82 + ease * (charged ? 0.56 : 0.36));
      for (const it of items) {
        it.pivot.rotation.y = -0.55 + ease * 1.3 + it.phase;
        const fadeIn = p < 0.12 ? p / 0.12 : 1;
        it.mat.opacity = it.baseOp * fadeIn * Math.pow(1 - p, 1.25);
      }
    });
  }

  /** 以角色为中心向外扩散的地面冲击波。 */
  _spawnShockwave(x, z, radius, color, duration = 0.55, count = 2, y = 0.09) {
    const group = new THREE.Group();
    group.position.set(x, y, z);
    const rings = [];
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.05 - i * 0.012, 5, 46), mat);
      mesh.rotation.x = Math.PI / 2;
      mesh.renderOrder = 3;
      group.add(mesh);
      rings.push({ mesh, mat, delay: i * 0.14 });
    }
    this._spawnTimedFx(group, duration, (p) => {
      for (const r of rings) {
        const lp = clamp((p - r.delay) / (1 - r.delay || 1), 0, 1);
        const ease = 1 - Math.pow(1 - lp, 2.2);
        r.mesh.scale.setScalar(Math.max(0.001, radius * (0.18 + 0.82 * ease)));
        r.mat.opacity = lp <= 0 ? 0 : 0.78 * Math.pow(1 - lp, 1.5);
      }
    });
  }

  /** 向前方冲出的声波环（哈气）。 */
  _spawnSonicBurst(x, z, yaw, radius, color) {
    const group = new THREE.Group();
    group.position.set(x, 0.74, z);
    group.rotation.y = yaw;
    const rings = [];
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: i === 1 ? '#f1d6ff' : color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      const mesh = new THREE.Mesh(new THREE.TorusGeometry(1, 0.06 - i * 0.014, 5, 34), mat);
      mesh.renderOrder = 4;
      group.add(mesh);
      rings.push({ mesh, mat, delay: i * 0.13 });
    }
    this._spawnTimedFx(group, 0.58, (p) => {
      for (const r of rings) {
        const lp = clamp((p - r.delay) / (1 - r.delay || 1), 0, 1);
        r.mesh.position.z = 0.2 + lp * radius * 0.92;
        r.mesh.scale.setScalar(0.42 + (1 - Math.pow(1 - lp, 2)) * 1.25);
        r.mat.opacity = lp <= 0 ? 0 : 0.72 * Math.pow(1 - lp, 1.3);
      }
    });
  }

  /** 命中瞬间的高光爆闪。 */
  _spawnImpact(x, y, z, color, size = 1, duration = 0.24) {
    const mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 9), mat);
    mesh.position.set(x, y, z);
    mesh.renderOrder = 4;
    this._spawnTimedFx(mesh, duration, (p) => {
      const ease = 1 - Math.pow(1 - p, 2.6);
      mesh.scale.setScalar(size * (0.45 + ease * 1.45));
      mat.opacity = 0.9 * Math.pow(1 - p, 1.7);
    });
  }

  _spawnHealBurst(x, z, big = false) {
    const color = '#9ef0b4';
    this._spawnGroundRing(x, z, big ? 1.5 : 1.2, color, big ? 0.65 : 0.55, 0.58, 0.3);
    this._spawnSparks(x, 0.7, z, '#b6f6c8', big ? 16 : 10, big ? 0.9 : 0.7);
  }

  _spawnChargeReleaseBurst(x, z, yaw) {
    const radius = RULES.charged.radius;
    this._spawnSlash(x, z, yaw, { charged: true, radius: 1.4, arcs: 4 });
    this._spawnGroundRing(x, z, radius, '#ffd26e', 0.42, 0.55, 0.28);
    this._spawnShockwave(x, z, radius * 0.82, '#ffcf63', 0.55, 2);
    this._spawnImpact(x + Math.sin(yaw) * 0.7, 0.78, z + Math.cos(yaw) * 0.7, '#ffe7a6', 1.5, 0.34);
    this._spawnSparks(x + Math.sin(yaw) * 0.5, 0.82, z + Math.cos(yaw) * 0.5, '#ffd77a', 26, 1.5);
    this._pulseArena('chargeRelease', x, z, 1.4);
  }

  _float(x, y, z, text, type = 'info') {
    if (typeof this.callbacks.onFloatText === 'function') {
      this.callbacks.onFloatText({ x, y, z, text, type });
    }
  }

  handleEvent(ev) {
    if (!ev) return;
    const targetEnt =
      ev.target !== undefined
        ? this.entities.get(ev.target)
        : ev.defender !== undefined
          ? this.entities.get(ev.defender)
          : ev.slot !== undefined
            ? this.entities.get(ev.slot)
            : null;

    // 本地已即时预测播放过的同类型特效：服务端事件到达后去重，避免同一招放两次。
    const isLocalSelf = ev.slot === this.localSlot && PREDICT_MAP[this._lastInput?.action] === ev.type;
    if (isLocalSelf && this._pendingConfirmAt) {
      this._perf.inputConfirmMs = Number((performance.now() - this._pendingConfirmAt).toFixed(1));
      this._pendingConfirmAt = 0;
    }
    if (ev.slot === this.localSlot) {
      const until = this._predFx.get(ev.type);
      if (until && performance.now() <= until) {
        this._predFx.delete(ev.type);
        if (ev.type === 'hiss') {
          // 预预测已经播放了自身声波；服务端事件只补充命中目标的地环与「破防!」飘字。
          if (ev.target !== null && ev.target !== undefined) {
            const t = this.entities.get(ev.target);
            if (t) this._spawnGroundRing(t.x, t.z, 1.1, '#b98cff', 0.42, 0.55, 0.35);
            if (ev.hit && t) this._float(t.x, 1.22, t.z, '破防!', 'broken');
          }
        }
        return;
      }
    }
    switch (ev.type) {
      case 'attackStart': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          this._spawnSlash(ent.x, ent.z, ent.yaw, { charged: ev.kind === 'charged' });
          this._spawnSparks(ent.x + Math.sin(ent.yaw) * 0.7, 0.82, ent.z + Math.cos(ent.yaw) * 0.7, '#ffe0a0', 7, 0.85);
          this._spawnImpact(ent.x + Math.sin(ent.yaw) * 0.85, 0.76, ent.z + Math.cos(ent.yaw) * 0.85, '#fff0c4', 0.75, 0.22);
          this._pulseArena('attack', ent.x, ent.z, 0.85);
        }
        break;
      }
      case 'guardStart': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          this._spawnGroundRing(ent.x, ent.z, 1.18, '#b6ecff', 0.42, 0.55, 0.45);
          this._spawnShockwave(ent.x, ent.z, 1.45, '#b6ecff', 0.38, 1, 0.12);
          this._spawnSparks(ent.x, 0.72, ent.z, '#cdefff', 8, 0.55);
          if (ent.aura) ent.aura.flash = 1;
          this._pulseArena('guard', ent.x, ent.z, 0.8);
        }
        break;
      }
      case 'hit': {
        const ent = targetEnt;
        if (ent) {
          ent.model.playHit?.(ev.boosted ? 1.2 : 1);
          const y = ent.isDummy ? 1.7 : 1.1;
          this._float(ent.x, y, ent.z, `-${ev.damage}`, ev.boosted ? 'boost' : 'damage');
          const guarding = ent.state === 'guard';
          const hitColor = guarding ? '#c2edff' : ev.boosted ? '#ffb24b' : ev.kind === 'charged' ? '#ffe08a' : '#fff5d0';
          const power = ev.kind === 'charged' ? 1.45 : ev.boosted ? 1.15 : 1;
          this._spawnSparks(ent.x, ent.isDummy ? 1.3 : 0.78, ent.z, hitColor, ev.boosted || ev.kind === 'charged' ? 18 : 10, power);
          this._spawnImpact(ent.x, ent.isDummy ? 1.25 : 0.8, ent.z, hitColor, ev.kind === 'charged' ? 1.5 : ev.boosted ? 1.2 : 0.9, ev.kind === 'charged' ? 0.3 : 0.22);
          this._spawnGroundRing(ent.x, ent.z, ev.kind === 'charged' ? 1.55 : 1.0, hitColor, 0.34, 0.58, 0.4);
          if (ev.kind === 'charged' || ev.boosted) {
            this._spawnShockwave(ent.x, ent.z, ev.kind === 'charged' ? 2.2 : 1.7, hitColor, 0.42, 1, 0.11);
          }
          this._pulseArena('hit', ent.x, ent.z, power);
          if (ev.target === this.localSlot) {
            this.shake = Math.min(0.4, this.shake + (ev.kind === 'charged' ? 0.3 : ev.boosted ? 0.2 : 0.16));
          }
        }
        break;
      }
      case 'perfectDefense': {
        const ent = this.entities.get(ev.defender);
        if (ent) {
          const r = RULES.normal.radius * 1.1;
          this._spawnGroundRing(ent.x, ent.z, r, '#ffe390', 0.58, 0.85, 0.28);
          this._spawnGroundRing(ent.x, ent.z, r * 0.82, '#bdeeff', 0.45, 0.65, 0.4);
          this._spawnShockwave(ent.x, ent.z, 2.15, '#ffe8a3', 0.5, 2);
          this._spawnSparks(ent.x, 0.82, ent.z, '#ffe59a', 22, 1.3);
          this._spawnImpact(ent.x, 0.76, ent.z, '#fff2c4', 1.25, 0.3);
          this._float(ent.x, 1.2, ent.z, '完美防御!', 'perfect');
          if (ent.aura) ent.aura.flash = 1.35;
          this.shake = Math.min(0.32, this.shake + 0.1);
          this._pulseArena('guard', ent.x, ent.z, 1.25);
        }
        break;
      }
      case 'evaded': {
        const ent = targetEnt;
        if (ent) {
          this._float(ent.x, 1.13, ent.z, '闪避!', 'evade');
          this._spawnGroundRing(ent.x, ent.z, 0.9, '#c7f2ff', 0.28, 0.35, 0.6);
        }
        break;
      }
      case 'hiss': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          ent.model.playHiss?.();
          this._spawnGroundRing(ent.x, ent.z, ev.radius, '#d5a1ff', 0.55, 0.62, 0.22);
          this._spawnSonicBurst(ent.x, ent.z, ent.yaw, ev.radius, '#d5a1ff');
          this._spawnShockwave(ent.x, ent.z, ev.radius * 0.9, '#c592ff', 0.56, 2, 0.1);
          this._spawnSparks(ent.x + Math.sin(ent.yaw) * 0.55, 0.76, ent.z + Math.cos(ent.yaw) * 0.55, '#e4bdff', 16, 1.15);
          this._pulseArena('hiss', ent.x, ent.z, 1.3);
          if (ev.target !== null && ev.target !== undefined) {
            const t = this.entities.get(ev.target);
            if (t) {
              this._spawnGroundRing(t.x, t.z, 1.1, '#b98cff', 0.42, 0.55, 0.35);
            }
            if (ev.hit) {
              if (t) this._float(t.x, 1.22, t.z, '破防!', 'broken');
            }
          }
        }
        break;
      }
      case 'dodge': {
        this.ghostEntity(ev.slot, ev.toX, ev.toZ);
        this._spawnGroundRing(ev.fromX, ev.fromZ, 1.0, '#b9f0ff', 0.32, 0.45, 0.5);
        this._spawnSparks(ev.toX, 0.5, ev.toZ, '#c9f3ff', 7, 0.7);
        this._pulseArena('dodge', ev.toX, ev.toZ, 0.7);
        break;
      }
      case 'chargeStart': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          this._spawnGroundRing(ent.x, ent.z, 1.05, '#ffd26e', 0.45, 0.6, 0.3);
          this._spawnSparks(ent.x, 0.55, ent.z, '#ffe08f', 9, 0.55);
          this._pulseArena('chargeStart', ent.x, ent.z, 0.9);
        }
        break;
      }
      case 'chargeRelease': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          this._spawnChargeReleaseBurst(ent.x, ent.z, ent.yaw);
          this.shake = Math.min(0.38, this.shake + 0.2);
        }
        break;
      }
      case 'chargeInterrupted': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          this._spawnGroundRing(ent.x, ent.z, 0.95, '#ffb86b', 0.32, 0.5, 0.5);
          this._spawnSparks(ent.x, 0.6, ent.z, '#ffc27a', 8, 0.7);
        }
        break;
      }
      case 'healStart': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          this._spawnHealBurst(ent.x, ent.z, false);
          this._pulseArena('heal', ent.x, ent.z, 0.85);
        }
        break;
      }
      case 'healEnd': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          this._spawnHealBurst(ent.x, ent.z, true);
          this._spawnShockwave(ent.x, ent.z, 1.75, '#a6f2bd', 0.5, 1, 0.1);
          this._pulseArena('heal', ent.x, ent.z, 1.15);
        }
        break;
      }
      case 'healInterrupted': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          this._spawnGroundRing(ent.x, ent.z, 0.95, '#b9c9b8', 0.32, 0.45, 0.5);
          this._spawnSparks(ent.x, 0.6, ent.z, '#c1d2c0', 6, 0.6);
        }
        break;
      }
      case 'trainingReset': {
        for (const ent of this.entities.values()) {
          ent.hasSnapshot = false;
        }
        break;
      }
      default:
        break;
    }
  }

  _updateEffects(dt) {
    const now = performance.now() / 1000;
    for (let i = this.effects.length - 1; i >= 0; i--) {
      const e = this.effects[i];
      const p = (now - e.start) / e.duration;
      if (p >= 1) {
        this.scene.remove(e.mesh);
        e.mat.dispose();
        this.effects.splice(i, 1);
      } else {
        const s = lerp(e.fromScale, e.toScale, 1 - Math.pow(1 - p, 3));
        e.mesh.scale.setScalar(e.radius * s);
        e.mat.opacity = e.baseOpacity * Math.pow(1 - p, 1.5);
      }
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      const t = now - p.start;
      if (t >= p.life) {
        this.scene.remove(p.points);
        p.geo.dispose();
        p.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      for (let j = 0; j < p.count; j++) {
        p.vel[j * 3 + 1] -= 5.5 * dt;
        p.pos[j * 3] += p.vel[j * 3] * dt;
        p.pos[j * 3 + 1] += p.vel[j * 3 + 1] * dt;
        p.pos[j * 3 + 2] += p.vel[j * 3 + 2] * dt;
      }
      p.geo.attributes.position.needsUpdate = true;
      p.mat.opacity = Math.pow(1 - t / p.life, 1.1);
      p.mat.size = 0.34 * (1 - 0.45 * (t / p.life));
    }
    for (let i = this.timedFx.length - 1; i >= 0; i--) {
      const f = this.timedFx[i];
      const p = (now - f.start) / f.duration;
      if (p >= 1) {
        this.scene.remove(f.obj);
        this._disposeNode(f.obj);
        this.timedFx.splice(i, 1);
      } else {
        f.onUpdate?.(Math.max(0, p), dt);
      }
    }
  }

  _updateEntity(ent, dt, time) {
    const lambda = ent.slot === this.localSlot ? 25 : 17;
    const oldX = ent.x;
    const oldZ = ent.z;
    ent.x = damp(ent.x, ent.targetX, lambda, dt);
    ent.z = damp(ent.z, ent.targetZ, lambda, dt);
    const diff = normalizeAngle(ent.targetYaw - ent.yaw);
    ent.yaw = normalizeAngle(ent.yaw + diff * (1 - Math.exp(-18 * dt)));
    const nowMs = performance.now();
    if (ent.predicted && nowMs >= ent.predicted.expires) ent.predicted = null;
    const effState = ent.predicted ? ent.predicted.state : ent.state;
    const effAgeMs = ent.predicted ? Math.max(0, nowMs - ent.predicted.at) : ent.stateAgeMs;
    ent.effState = effState;
    ent.effStateAgeMs = effAgeMs;
    ent.stateAgeMs += dt * 1000;
    ent.brokenRemainingMs = Math.max(0, ent.brokenRemainingMs - dt * 1000);
    ent.invulnRemainingMs = Math.max(0, ent.invulnRemainingMs - dt * 1000);
    const instSpeed = Math.hypot(ent.x - oldX, ent.z - oldZ) / Math.max(dt, 0.001);
    ent.speed = damp(ent.speed, instSpeed, 10, dt);

    ent.model.root.position.set(ent.x, 0, ent.z);
    ent.model.root.rotation.y = ent.yaw;
    if (ent.isDummy) {
      ent.model.animate(time, dt);
    } else {
      ent.model.animate(time, dt, {
        state: effState,
        stateAgeMs: effAgeMs,
        speed: ent.speed,
        sprinting: ent.sprinting,
        chargeRatio: clamp(effAgeMs / RULES.charged.maxChargeMs, 0, 1),
        broken: ent.brokenRemainingMs > 0,
        battle: true,
      });
    }
    if (!ent.isDummy) {
      this._updateEntityRings(ent, time, dt);
    }
  }

  /** 本地动作预测：按下技能的这一帧就播放动画/特效，服务端确认后去重，失配则回滚。 */
  predictAction(action) {
    const t0 = performance.now();
    const ent = this.entities.get(this.localSlot);
    let predicted = false;
    if (ent && !ent.isDummy && this.phase === 'playing' && !['dead', 'defeat'].includes(ent.state)) {
      const state = ent.state;
      const idle = state === 'idle';
      const arm = (predState, ttl, fxKey, fxTtl = 320) => {
        if (predState) {
          ent.predicted = { state: predState, at: t0, expires: t0 + ttl };
          ent.effState = predState;
          ent.effStateAgeMs = 0;
        }
        if (fxKey) this._predFx.set(fxKey, t0 + fxTtl);
        predicted = true;
      };
      if (action === 'attack') {
        if (state === 'fcharge') {
          arm('frelease', 280, 'chargeRelease');
          this._spawnChargeReleaseBurst(ent.x, ent.z, ent.yaw);
          this.shake = Math.min(0.38, this.shake + (this.comfort ? 0.05 : 0.2));
          this._pulseArena('chargeRelease', ent.x, ent.z, 1.15);
        } else if (idle) {
          arm('attack', 280, 'attackStart');
          this._spawnSlash(ent.x, ent.z, ent.yaw, {});
          this._spawnSparks(ent.x + Math.sin(ent.yaw) * 0.7, 0.82, ent.z + Math.cos(ent.yaw) * 0.7, '#ffe0a0', 7, 0.85);
          this._spawnImpact(ent.x + Math.sin(ent.yaw) * 0.85, 0.76, ent.z + Math.cos(ent.yaw) * 0.85, '#fff0c4', 0.75, 0.22);
          this._pulseArena('attack', ent.x, ent.z, 0.85);
        }
      } else if (action === 'guard' && idle) {
        arm('guard', 240, 'guardStart');
        this._spawnGroundRing(ent.x, ent.z, 1.18, '#b6ecff', 0.42, 0.55, 0.45);
        this._spawnShockwave(ent.x, ent.z, 1.45, '#b6ecff', 0.38, 1, 0.12);
        this._spawnSparks(ent.x, 0.72, ent.z, '#cdefff', 8, 0.55);
        if (ent.aura) ent.aura.flash = 1;
        this._pulseArena('guard', ent.x, ent.z, 0.8);
      } else if (action === 'hiss' && idle) {
        arm(null, 150, 'hiss');
        ent.model.playHiss?.();
        this._spawnGroundRing(ent.x, ent.z, 2.6, '#d5a1ff', 0.55, 0.62, 0.22);
        this._spawnSonicBurst(ent.x, ent.z, ent.yaw, 2.6, '#d5a1ff');
        this._spawnShockwave(ent.x, ent.z, 2.35, '#c592ff', 0.56, 2, 0.1);
        this._spawnSparks(ent.x + Math.sin(ent.yaw) * 0.55, 0.76, ent.z + Math.cos(ent.yaw) * 0.55, '#e4bdff', 16, 1.15);
        this._pulseArena('hiss', ent.x, ent.z, 1.3);
      } else if (action === 'charge' && idle) {
        arm('fcharge', 260, 'chargeStart');
        this._spawnGroundRing(ent.x, ent.z, 1.05, '#ffd26e', 0.45, 0.6, 0.3);
        this._spawnSparks(ent.x, 0.55, ent.z, '#ffe08f', 9, 0.55);
        this._pulseArena('chargeStart', ent.x, ent.z, 0.9);
      } else if (action === 'heal' && idle) {
        arm('heal', 260, 'healStart');
        this._spawnHealBurst(ent.x, ent.z, false);
        this._pulseArena('heal', ent.x, ent.z, 0.85);
      } else if (action === 'dodge' && idle) {
        arm('dodge', 200, null);
        this._spawnGroundRing(ent.x, ent.z, 1.0, '#b9f0ff', 0.32, 0.45, 0.5);
        this._spawnSparks(ent.x, 0.5, ent.z, '#c9f3ff', 7, 0.7);
        this._pulseArena('dodge', ent.x, ent.z, 0.7);
      }
    }
    this._noteLocalInput(action, predicted, t0);
    return predicted;
  }

  _updateEntityRings(ent, time, dt = 0.016) {
    const ring = ent.ring;
    const mat = ring.material;
    const state = ent.effState || ent.state;
    const age = ent.effStateAgeMs ?? ent.stateAgeMs;
    let showRing = false;
    let color = '#fff5c8';
    let opacity = 0.12;
    let ringScale = RULES.normal.radius;
    if (state === 'attack' && age < RULES.normal.startupMs + RULES.normal.recoveryMs) {
      showRing = true;
      color = '#fff3ca';
      opacity = 0.16 * (1 - age / (RULES.normal.startupMs + RULES.normal.recoveryMs) * 0.55);
      ringScale = RULES.normal.radius;
    } else if (state === 'guard') {
      showRing = true;
      color = '#b6e7ff';
      opacity = 0.17;
      ringScale = RULES.normal.radius + 0.1;
    } else if (state === 'heal') {
      showRing = true;
      color = '#a8edbe';
      opacity = 0.13 + 0.04 * Math.sin(time * 7);
      ringScale = 1.25;
    } else if (state === 'dodge') {
      showRing = true;
      color = '#c7f2ff';
      opacity = 0.2;
      ringScale = 1.1;
    } else if (ent.invulnRemainingMs > 0) {
      showRing = true;
      color = '#c7f2ff';
      opacity = 0.16;
      ringScale = 1.15;
    }
    ring.visible = showRing;
    if (showRing) {
      ring.position.set(ent.x, 0.043, ent.z);
      ring.scale.setScalar(ringScale);
      mat.color.set(color);
      mat.opacity = opacity;
    }

    const broken = ent.brokenRemainingMs > 0 && state !== 'dead';
    ent.brokenRing.visible = broken;
    if (broken) {
      ent.brokenRing.position.set(ent.x, 0.046, ent.z);
      ent.brokenRing.rotation.z = time * 0.6;
      ent.brokenRing.material.opacity = 0.22 + 0.1 * Math.sin(time * 7);
      ent.brokenRing.scale.setScalar(1.06 + 0.04 * Math.sin(time * 5));
    }

    const charging = state === 'fcharge';
    const releasing = state === 'frelease';
    ent.sectorGroup.visible = charging || releasing;
    if (charging || releasing) {
      ent.sectorGroup.position.set(ent.x, 0, ent.z);
      ent.sectorGroup.rotation.y = ent.yaw;
      let op;
      let lineOp;
      if (charging) {
        const p = clamp(age / RULES.charged.maxChargeMs, 0, 1);
        op = 0.3 + 0.42 * p + 0.08 * Math.sin(time * 9);
        lineOp = 0.38 + 0.4 * p;
      } else {
        const rem = Math.max(0, ent.stateRemainingMs - 0) / (RULES.charged.startupMs + RULES.charged.recoveryMs);
        op = 0.62 * clamp(rem, 0, 1);
        lineOp = 0.55 * clamp(rem, 0, 1);
      }
      ent.sectorMat.uniforms.uOpacity.value = op;
      ent.sectorMat.uniforms.uTime.value = time;
      ent.sectorMat.uniforms.uProgress.value = clamp(age / RULES.charged.maxChargeMs, 0, 1);
      ent.sectorLineMat.opacity = lineOp;
    }
    this._updateEntityAura(ent, time, dt);
  }

  /** 护盾、回血与蓄力的持续状态特效（挂在每个战斗单位身上，随状态平滑淡入淡出）。 */
  _updateEntityAura(ent, time, dt) {
    const aura = ent.aura;
    if (!aura) return;
    const effState = ent.effState || ent.state;
    const effAge = ent.effStateAgeMs ?? ent.stateAgeMs;
    const isGuard = effState === 'guard';
    const isHeal = effState === 'heal';
    const isCharge = effState === 'fcharge';
    aura.guardW = damp(aura.guardW, isGuard ? 1 : 0, isGuard ? 16 : 7, dt);
    aura.healW = damp(aura.healW, isHeal ? 1 : 0, isHeal ? 10 : 6, dt);
    aura.chargeW = damp(aura.chargeW, isCharge ? 1 : 0, isCharge ? 14 : 8, dt);
    aura.flash = Math.max(0, aura.flash - dt * 2.6);
    const visible = aura.guardW > 0.015 || aura.healW > 0.015 || aura.chargeW > 0.015;
    aura.group.visible = visible;
    if (!visible) return;
    aura.group.position.set(ent.x, 0, ent.z);

    // ---- 护盾 ----
    const gw = clamp(aura.guardW + aura.flash * 0.35, 0, 1.6);
    aura.shield.visible = gw > 0.01;
    if (aura.shield.visible) {
      const pulse = 1 + Math.sin(time * 6.2) * 0.025 + aura.flash * 0.1;
      aura.shield.scale.set(pulse, 0.96 * pulse, pulse);
      aura.shield.rotation.y = time * 0.5;
      aura.shieldMat.uniforms.uOpacity.value = gw * (0.32 + 0.06 * Math.sin(time * 5.2));
    }
    for (const r of aura.guardRings) {
      r.mesh.visible = gw > 0.01;
      if (!r.mesh.visible) continue;
      r.mesh.scale.setScalar(0.92 + 0.07 * Math.sin(time * 5 + r.phase) + aura.flash * 0.16);
      r.mesh.rotation.z = time * (r.phase ? -1.1 : 1.3) + r.phase;
      r.mesh.rotation.y = Math.sin(time * 1.6 + r.phase) * 0.4;
      r.mat.opacity = gw * (0.55 + 0.2 * Math.sin(time * 6 + r.phase));
    }

    // ---- 回血 ----
    const hw = aura.healW;
    aura.healRing.visible = hw > 0.015;
    if (aura.healRing.visible) {
      aura.healRing.scale.setScalar(0.9 + 0.12 * Math.sin(time * 4.4));
      aura.healRing.rotation.z = time * 0.8;
      aura.healRingMat.opacity = hw * (0.55 + 0.15 * Math.sin(time * 6));
      aura.healGlowMat.opacity = hw * (0.08 + 0.04 * Math.sin(time * 4.6));
    }
    for (let i = 0; i < aura.plusSprites.length; i++) {
      const item = aura.plusSprites[i];
      const loop = (time * 0.75 + item.phase) % 1;
      const opacity = hw * Math.sin(loop * Math.PI);
      item.mat.opacity = opacity * 0.92;
      const rad = 0.35 + 0.22 * Math.sin(time * 1.7 + i * 1.3);
      const ang = i * 1.05 + time * 0.65;
      item.sp.position.set(
        Math.cos(ang) * rad * item.side,
        0.25 + loop * 1.25,
        Math.sin(ang) * rad,
      );
      const sc = 0.18 + 0.12 * Math.sin(loop * Math.PI);
      item.sp.scale.set(sc, sc, 1);
    }

    // ---- 蓄力 ----
    const cw = aura.chargeW;
    const ratio = clamp(effAge / RULES.charged.maxChargeMs, 0, 1);
    for (const r of aura.chargeRings) {
      r.mesh.visible = cw > 0.015;
      if (!r.mesh.visible) continue;
      const targetScale = r.base + ratio * 0.32 + Math.sin(time * 9 * r.dir) * 0.05;
      r.mesh.scale.setScalar(lerp(r.mesh.scale.x || r.base, targetScale, Math.min(1, dt * 10)));
      r.mesh.rotation.z = time * (r.dir > 0 ? 2.8 : -2.2);
      r.mat.opacity = cw * (0.36 + ratio * 0.46 + 0.1 * Math.sin(time * 11));
    }
    for (const item of aura.chargeSprites) {
      const loop = (time * (0.8 + ratio * 0.7) + item.phase) % 1;
      const ang = item.phase * Math.PI * 2 + time * 2.2;
      const rad = 0.98 - loop * 0.62;
      item.sp.position.set(Math.cos(ang) * rad, 0.12 + loop * 1.12, Math.sin(ang) * rad);
      item.mat.opacity = cw * Math.sin(loop * Math.PI) * (0.55 + ratio * 0.45);
      const sc = 0.16 + ratio * 0.14;
      item.sp.scale.set(sc, sc, 1);
    }
  }

  _updateCamera(dt) {
    const local = this.entities.get(this.localSlot);
    const enemy = this._getLockEnemy(local);
    const hasFighter = local && local.hasSnapshot && !local.isDummy;
    if (hasFighter && this.phase !== 'prep') {
      this.overviewAngle = 0;
      if (enemy) {
        const dx = enemy.x - local.x;
        const dz = enemy.z - local.z;
        if (Math.hypot(dx, dz) > 0.02) {
          const targetYaw = normalizeAngle(Math.atan2(dx, dz));
          if (this.lockSnapPending) {
            this.cameraYaw = targetYaw;
            this.lockSnapPending = false;
          } else {
            const follow = 1 - Math.exp(-(this.comfort ? 8.5 : 13) * dt);
            this.cameraYaw = normalizeAngle(
              this.cameraYaw + normalizeAngle(targetYaw - this.cameraYaw) * follow,
            );
          }
        }
      }
      const fx = Math.sin(this.cameraYaw);
      const fz = Math.cos(this.cameraYaw);
      const cosP = Math.cos(this.cameraPitch);
      const dist = 5.1;
      const hDist = dist * cosP;
      const camY = 0.56 + dist * Math.sin(this.cameraPitch);
      // 低机位贴近猫背，稍微偏向肩后：既能看清前方对手，也保留真实猫咪贴地潜行的视角。
      const shoulder = 0.5;
      // 相机朝向 forward=(sin yaw, 0, cos yaw) 时的屏幕右方向是 forward × up
      const rx = -Math.cos(this.cameraYaw);
      const rz = Math.sin(this.cameraYaw);
      let cx = local.x - fx * hDist + rx * shoulder;
      let cz = local.z - fz * hDist + rz * shoulder;
      const maxX = RULES.arenaHalfW + 2.4;
      const maxZ = RULES.arenaHalfD + 2.35;
      cx = clamp(cx, -maxX, maxX);
      cz = clamp(cz, -maxZ, maxZ);
      const s = this.shake * (this.comfort ? 0.2 : 1);
      this.camera.position.set(
        cx + (Math.random() - 0.5) * s,
        Math.max(0.38, camY) + (Math.random() - 0.5) * s,
        cz + (Math.random() - 0.5) * s,
      );
      if (enemy) {
        // 视角锁定：镜头中心点始终落在敌方身上；相机站位仍平滑绕到己方猫身后。
        this.camera.lookAt(enemy.x, enemy.isDummy ? 1.16 : 0.58, enemy.z);
      } else {
        this.camera.lookAt(
          local.x + fx * 0.95 + rx * shoulder,
          0.56,
          local.z + fz * 0.95 + rz * shoulder,
        );
      }
    } else {
      // 准备阶段 / 等待阶段的俯视草地镜头
      this.overviewAngle += dt * (this.comfort ? 0.04 : 0.08);
      const a = this.overviewAngle;
      this.camera.position.set(Math.sin(a) * 14, 8.5, 13.5);
      this.camera.lookAt(0, 0.7, 0);
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
  }

  _frame(now) {
    if (!this.active) return;
    const rawDt = now - this.lastFrame;
    const dt = Math.max(0, Math.min(0.05, rawDt / 1000));
    this.lastFrame = now;
    this.time = now / 1000;
    const t0 = performance.now();
    for (const ent of this.entities.values()) {
      this._updateEntity(ent, dt, this.time);
    }
    this._updateEffects(dt);
    this._updateCamera(dt);
    if (this.arena && typeof this.arena.update === 'function') {
      this.arena.update(dt, this.time, this.entities);
    } else {
      this.scene.userData.arenaUpdate?.(dt, this.time);
    }
    this.renderer.render(this.scene, this.camera);

    // ---------- 帧率统计与自适应分辨率（目标 144fps，帧率不足时降渲染分辨率，富余时回升） ----------
    const renderMs = performance.now() - t0;
    this._frameTimeEma = this._frameTimeEma * 0.9 + (renderMs || 1) * 0.1;
    if (rawDt > 0 && rawDt < 500) {
      if (!this._perfSince) this._perfSince = now;
      this._perfFrames++;
      const span = now - this._perfSince;
      if (span >= 450) {
        const fps = (this._perfFrames * 1000) / span;
        this._perf.frames = (this._perf.frames || 0) + this._perfFrames;
        this._perfFrames = 0;
        this._perfSince = now;
        this._perf.fps = fps;
        this._perf.frameMs = 1000 / Math.max(1, fps);
        this._perf.renderMs = renderMs;
        this._perf.drawCalls = this.renderer.info.render.calls;
        this._perf.triangles = this.renderer.info.render.triangles;
        this.displayMaxFps = Math.max(this.displayMaxFps, fps);
        this._adaptResolution(fps);
      }
    }
    this.raf = requestAnimationFrame(this._boundFrame);
  }

  _adaptResolution(fps) {
    const p = this._preset || this._qualityPreset();
    if (!this.adaptive || this.softwareGL || this.displayMaxFps < 50) return;
    const refreshCap = Math.min(this.targetFps, this.displayMaxFps);
    const low = refreshCap * 0.93;
    const high = refreshCap * 0.985;
    if (fps < low && this.resolutionScale > p.minScale) {
      this.resolutionScale = Math.max(p.minScale, Number((this.resolutionScale - 0.06).toFixed(2)));
      this._adaptUpStreak = 0;
      this._applyPixelRatio();
      this._perf.resolutionScale = this.resolutionScale;
    } else if (fps >= high && this.resolutionScale < 1) {
      this._adaptUpStreak++;
      if (this._adaptUpStreak >= 3) {
        this._adaptUpStreak = 0;
        this.resolutionScale = Math.min(1, Number((this.resolutionScale + 0.04).toFixed(2)));
        this._applyPixelRatio();
        this._perf.resolutionScale = this.resolutionScale;
      }
    } else {
      this._adaptUpStreak = 0;
    }
    this._perf.displayMaxFps = Math.round(this.displayMaxFps);
  }

  projectPoint(x, y, z) {
    const v = new THREE.Vector3(x, y, z);
    v.project(this.camera);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    return {
      x: (v.x * 0.5 + 0.5) * w,
      y: (-v.y * 0.5 + 0.5) * h,
      behind: v.z > 1,
    };
  }

  /** 给屏幕空间 HUD 用的猫头顶锚点（跟随 3D 猫头 / 木偶头顶）。 */
  getOverheadAnchor(slot) {
    const ent = this.entities.get(slot);
    if (!ent || !ent.hasSnapshot) return null;
    let x = ent.x;
    let z = ent.z;
    let y = 1.15;
    if (ent.isDummy) {
      y = 2.04;
    } else if (ent.model?.headPivot) {
      ent.model.headPivot.getWorldPosition(this._overheadVec);
      x = this._overheadVec.x;
      z = this._overheadVec.z;
      y = this._overheadVec.y + 0.34;
    }
    const screen = this.projectPoint(x, y, z);
    return { x: screen.x, y: screen.y, behind: screen.behind };
  }
}
