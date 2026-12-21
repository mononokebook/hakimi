import * as THREE from 'three';
import { RULES, clamp, normalizeAngle } from '../../shared/gameConfig.js';
import { buildWarmArena, WARM_ARENA_IDS } from './warmArena.js';
import { CatModel, DummyModel } from './catModel.js';

const damp = THREE.MathUtils.damp;
const lerp = THREE.MathUtils.lerp;

const UNIT_RING = new THREE.RingGeometry(0.935, 1.0, 96);
let SPARK_TEX = null;
let SECTOR_GEO = null;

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
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.touch ? 1.5 : 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.03;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(56, 1, 0.1, 260);
    this.camera.position.set(0, 8.5, 16);
    this.camera.lookAt(0, 1, 0);
    this.arena = null;
    this.arenaId = null;
    this.setArena(options.arenaId || WARM_ARENA_IDS[0]);

    this.cameraYaw = 0;
    this.cameraPitch = 0.22;
    this.lockSnapPending = true;
    this.localSlot = 0;
    this.phase = 'prep';
    this.snapshot = null;
    this.entities = new Map();
    this.effects = [];
    this.particles = [];
    this.floatQueue = [];
    this.active = false;
    this.raf = 0;
    this.lastFrame = 0;
    this.time = 0;
    this.shake = 0;
    this.overviewAngle = 0;
    this._overheadVec = new THREE.Vector3();
    this._boundFrame = this._frame.bind(this);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  setActive(active) {
    this.active = active;
    if (active) {
      this.lastFrame = performance.now();
      cancelAnimationFrame(this.raf);
      this.raf = requestAnimationFrame(this._boundFrame);
      this.resize();
    } else {
      cancelAnimationFrame(this.raf);
    }
  }

  /** 切换战斗背景（足球场 / 篮球场 / 草地 / 擂台），会释放旧场景资源。 */
  setArena(id) {
    const next = WARM_ARENA_IDS.includes(id) ? id : WARM_ARENA_IDS[0];
    if (this.arena && this.arenaId === next) return next;
    if (this.arena) {
      this.arena.dispose();
      this.arena = null;
    }
    this.arena = buildWarmArena(this.scene, next);
    this.arenaId = next;
    return next;
  }

  getArena() {
    return this.arenaId;
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(1, Math.round(rect.width || window.innerWidth));
    const h = Math.max(1, Math.round(rect.height || window.innerHeight));
    this.renderer.setSize(w, h, false);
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

  clearEntities() {
    for (const ent of this.entities.values()) {
      this.scene.remove(ent.model.root);
      if (ent.ring) this.scene.remove(ent.ring);
      if (ent.brokenRing) this.scene.remove(ent.brokenRing);
      if (ent.sectorGroup) this.scene.remove(ent.sectorGroup);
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
    }
    this.entities.set(ent.slot, ent);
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
          if (ent) {
            this.scene.remove(ent.model.root);
            if (ent.ring) this.scene.remove(ent.ring);
            if (ent.brokenRing) this.scene.remove(ent.brokenRing);
            if (ent.sectorGroup) this.scene.remove(ent.sectorGroup);
          }
          this._createEntity(f);
          ent = this.entities.get(f.slot);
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
    switch (ev.type) {
      case 'hit': {
        const ent = targetEnt;
        if (ent) {
          ent.model.playHit?.(ev.boosted ? 1.2 : 1);
          const y = ent.isDummy ? 1.7 : 1.1;
          this._float(ent.x, y, ent.z, `-${ev.damage}`, ev.boosted ? 'boost' : 'damage');
          this._spawnSparks(ent.x, ent.isDummy ? 1.3 : 0.78, ent.z, ev.boosted ? '#ffb24b' : '#fff5d0', ev.boosted ? 16 : 9, ev.kind === 'charged' ? 1.4 : 1);
          this._spawnGroundRing(ent.x, ent.z, ev.kind === 'charged' ? 1.4 : 1.0, ev.boosted ? '#ffbf5d' : '#fff5da', 0.3, 0.5, 0.45);
          if (ev.target === this.localSlot) {
            this.shake = Math.min(0.36, this.shake + (ev.kind === 'charged' ? 0.28 : 0.16));
          }
        }
        break;
      }
      case 'perfectDefense': {
        const ent = this.entities.get(ev.defender);
        if (ent) {
          this._spawnGroundRing(ent.x, ent.z, RULES.normal.radius * 1.1, '#ffe390', 0.55, 0.8, 0.3);
          this._spawnSparks(ent.x, 0.82, ent.z, '#ffe59a', 18, 1.25);
          this._float(ent.x, 1.2, ent.z, '完美防御!', 'perfect');
        }
        break;
      }
      case 'evaded': {
        const ent = targetEnt;
        if (ent) this._float(ent.x, 1.13, ent.z, '闪避!', 'evade');
        break;
      }
      case 'hiss': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          ent.model.playHiss?.();
          this._spawnGroundRing(ent.x, ent.z, ev.radius, '#d5a1ff', 0.46, 0.58, 0.28);
        }
        if (ev.hit && ev.target !== null) {
          const t = this.entities.get(ev.target);
          if (t) this._float(t.x, 1.22, t.z, '破防!', 'broken');
        }
        break;
      }
      case 'dodge': {
        this.ghostEntity(ev.slot, ev.toX, ev.toZ);
        this._spawnGroundRing(ev.fromX, ev.fromZ, 1.0, '#b9f0ff', 0.3, 0.4, 0.5);
        break;
      }
      case 'chargeRelease': {
        const ent = this.entities.get(ev.slot);
        if (ent) {
          this._spawnGroundRing(ent.x, ent.z, RULES.charged.radius, '#ffd26e', 0.34, 0.38, 0.35);
        }
        break;
      }
      case 'healStart': {
        const ent = this.entities.get(ev.slot);
        if (ent) this._spawnGroundRing(ent.x, ent.z, 1.2, '#9ee9b5', 0.65, 0.45, 0.3);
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
  }

  _updateEntity(ent, dt, time) {
    const lambda = ent.slot === this.localSlot ? 25 : 17;
    const oldX = ent.x;
    const oldZ = ent.z;
    ent.x = damp(ent.x, ent.targetX, lambda, dt);
    ent.z = damp(ent.z, ent.targetZ, lambda, dt);
    const diff = normalizeAngle(ent.targetYaw - ent.yaw);
    ent.yaw = normalizeAngle(ent.yaw + diff * (1 - Math.exp(-18 * dt)));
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
        state: ent.state,
        stateAgeMs: ent.stateAgeMs,
        speed: ent.speed,
        sprinting: ent.sprinting,
        chargeRatio: clamp(ent.stateAgeMs / RULES.charged.maxChargeMs, 0, 1),
        broken: ent.brokenRemainingMs > 0,
        battle: true,
      });
    }
    if (!ent.isDummy) {
      this._updateEntityRings(ent, time);
    }
  }

  _updateEntityRings(ent, time) {
    const ring = ent.ring;
    const mat = ring.material;
    let showRing = false;
    let color = '#fff5c8';
    let opacity = 0.12;
    let ringScale = RULES.normal.radius;
    if (ent.state === 'attack' && ent.stateAgeMs < RULES.normal.startupMs + RULES.normal.recoveryMs) {
      showRing = true;
      color = '#fff3ca';
      opacity = 0.16 * (1 - ent.stateAgeMs / (RULES.normal.startupMs + RULES.normal.recoveryMs) * 0.55);
      ringScale = RULES.normal.radius;
    } else if (ent.state === 'guard') {
      showRing = true;
      color = '#b6e7ff';
      opacity = 0.17;
      ringScale = RULES.normal.radius + 0.1;
    } else if (ent.state === 'heal') {
      showRing = true;
      color = '#a8edbe';
      opacity = 0.13 + 0.04 * Math.sin(time * 7);
      ringScale = 1.25;
    } else if (ent.state === 'dodge') {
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

    const broken = ent.brokenRemainingMs > 0 && ent.state !== 'dead';
    ent.brokenRing.visible = broken;
    if (broken) {
      ent.brokenRing.position.set(ent.x, 0.046, ent.z);
      ent.brokenRing.rotation.z = time * 0.6;
      ent.brokenRing.material.opacity = 0.22 + 0.1 * Math.sin(time * 7);
      ent.brokenRing.scale.setScalar(1.06 + 0.04 * Math.sin(time * 5));
    }

    const charging = ent.state === 'fcharge';
    const releasing = ent.state === 'frelease';
    ent.sectorGroup.visible = charging || releasing;
    if (charging || releasing) {
      ent.sectorGroup.position.set(ent.x, 0, ent.z);
      ent.sectorGroup.rotation.y = ent.yaw;
      let op;
      let lineOp;
      if (charging) {
        const p = clamp(ent.stateAgeMs / RULES.charged.maxChargeMs, 0, 1);
        op = 0.3 + 0.42 * p + 0.08 * Math.sin(time * 9);
        lineOp = 0.38 + 0.4 * p;
      } else {
        const rem = Math.max(0, ent.stateRemainingMs - 0) / (RULES.charged.startupMs + RULES.charged.recoveryMs);
        op = 0.62 * clamp(rem, 0, 1);
        lineOp = 0.55 * clamp(rem, 0, 1);
      }
      ent.sectorMat.uniforms.uOpacity.value = op;
      ent.sectorMat.uniforms.uTime.value = time;
      ent.sectorMat.uniforms.uProgress.value = clamp(ent.stateAgeMs / RULES.charged.maxChargeMs, 0, 1);
      ent.sectorLineMat.opacity = lineOp;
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
            const follow = 1 - Math.exp(-13 * dt);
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
      const s = this.shake;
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
      this.overviewAngle += dt * 0.08;
      const a = this.overviewAngle;
      this.camera.position.set(Math.sin(a) * 14, 8.5, 13.5);
      this.camera.lookAt(0, 0.7, 0);
    }
    this.shake = Math.max(0, this.shake - dt * 1.8);
  }

  _frame(now) {
    if (!this.active) return;
    const dt = Math.max(0, Math.min(0.05, (now - this.lastFrame) / 1000));
    this.lastFrame = now;
    this.time = now / 1000;
    for (const ent of this.entities.values()) {
      this._updateEntity(ent, dt, this.time);
    }
    this._updateEffects(dt);
    this._updateCamera(dt);
    this.scene.userData.arenaUpdate?.(dt, this.time);
    this.renderer.render(this.scene, this.camera);
    this.raf = requestAnimationFrame(this._boundFrame);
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
