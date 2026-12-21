import * as THREE from 'three';
import { CatModel } from './catModel.js';

/**
 * 赛场环境互动层：蝴蝶、小鸟、玩耍的小猫、毛线球。
 * 它们平时在赛场边自娱自乐，玩家靠近或在附近释放技能时会受惊躲开 / 蹦起来。
 */

const TAU = Math.PI * 2;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function stdMat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0, ...extra });
}

function basicMat(color, extra = {}) {
  return new THREE.MeshBasicMaterial({ color, ...extra });
}

/* ------------------------------- 蝴蝶 ------------------------------- */

function makeButterfly(color, accent) {
  const group = new THREE.Group();
  const wingGeo = new THREE.CircleGeometry(0.16, 9);
  const wingMat = stdMat(color, {
    side: THREE.DoubleSide,
    roughness: 0.6,
    emissive: new THREE.Color(color),
    emissiveIntensity: 0.28,
  });
  const accentMat = stdMat(accent, {
    side: THREE.DoubleSide,
    roughness: 0.55,
    emissive: new THREE.Color(accent),
    emissiveIntensity: 0.32,
  });
  const body = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 0.2, 6), stdMat('#3a2619'));
  body.rotation.x = Math.PI / 2;
  group.add(body);

  const wings = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.02, 0.02, 0);
    const upper = new THREE.Mesh(wingGeo, wingMat);
    upper.rotation.x = -Math.PI / 2;
    upper.position.set(side * 0.13, 0, 0.03);
    upper.scale.set(1.15, 0.95, 1);
    pivot.add(upper);
    const lower = new THREE.Mesh(wingGeo, accentMat);
    lower.rotation.x = -Math.PI / 2;
    lower.position.set(side * 0.085, 0, -0.1);
    lower.scale.set(0.72, 0.62, 1);
    pivot.add(lower);
    group.add(pivot);
    wings.push({ pivot, side });
  }
  group.scale.setScalar(1.25);
  return { group, wings };
}

const BUTTERFLY_SPECS = [
  ['#ffb347', '#fff0c2', -10.2, 7.5, 1.15],
  ['#ff8d6b', '#ffe0b8', 10.3, 7.3, 1.0],
  ['#ffe27a', '#ff9e57', -8.2, 10.2, 0.95],
  ['#f7a8c4', '#fff0e0', 8.6, 10.3, 1.1],
  ['#ffd36b', '#ff8f5c', -2.6, 9.8, 1.2],
  ['#ff9e7a', '#ffe9cc', 2.8, 9.7, 0.9],
  ['#fff1a8', '#ffb85c', -11.4, 1.6, 1.0],
  ['#ffbe6b', '#ff9070', 11.5, -1.4, 1.05],
];

/* ------------------------------- 小鸟 ------------------------------- */

function makeBird(color, belly) {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), stdMat(color));
  body.scale.set(0.95, 0.9, 1.25);
  body.position.y = 0.3;
  body.castShadow = true;
  group.add(body);

  const bellyMesh = new THREE.Mesh(new THREE.SphereGeometry(0.115, 9, 7), stdMat(belly));
  bellyMesh.scale.set(0.9, 0.82, 0.9);
  bellyMesh.position.set(0, 0.27, 0.075);
  group.add(bellyMesh);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), stdMat(color));
  head.position.set(0, 0.45, 0.13);
  head.castShadow = true;
  group.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.11, 6), stdMat('#f2a33c'));
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.44, 0.26);
  group.add(beak);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 5), basicMat('#23150e'));
    eye.position.set(sx * 0.062, 0.485, 0.2);
    group.add(eye);
  }

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.24, 5), stdMat(color));
  tail.rotation.x = -Math.PI / 2 - 0.28;
  tail.position.set(0, 0.34, -0.24);
  tail.scale.set(1, 1, 0.45);
  group.add(tail);

  const wingGeo = new THREE.CircleGeometry(0.14, 7);
  const wingMat = stdMat(color, { side: THREE.DoubleSide });
  const wings = [];
  for (const side of [-1, 1]) {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.1, 0.34, 0);
    const wing = new THREE.Mesh(wingGeo, wingMat);
    wing.scale.set(1.25, 0.72, 1);
    wing.position.set(side * 0.11, 0, -0.02);
    pivot.add(wing);
    group.add(pivot);
    wings.push({ pivot, side });
  }
  // 细脚
  for (const sx of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.14, 5), stdMat('#c77a2a'));
    leg.position.set(sx * 0.05, 0.14, 0.02);
    group.add(leg);
  }
  return { group, wings, body };
}

const BIRD_SPECS = [
  ['#f3b35a', '#fff0cf', -11.2, 7.2],
  ['#f0e1bd', '#ffd27c', 11.0, 7.0],
  ['#7fb3d9', '#eef7ff', -9.6, -7.0],
  ['#c58b57', '#fff0d0', 10.2, -6.9],
];

/* ------------------------------- 毛线球 ------------------------------- */

function makeYarnBall() {
  const g = new THREE.Group();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.16, 14, 10), stdMat('#ee6b56', { roughness: 0.7 }));
  ball.castShadow = true;
  g.add(ball);
  const stripeMat = stdMat('#ffe6b8', { roughness: 0.65 });
  const ringA = new THREE.Mesh(new THREE.TorusGeometry(0.161, 0.012, 5, 20), stripeMat);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(0.161, 0.012, 5, 20), stripeMat);
  ringB.rotation.y = Math.PI / 2;
  g.add(ringA, ringB);
  return g;
}

/* ------------------------------ 布局配置 ------------------------------ */

const LAYOUTS = {
  football: {
    pair: { x: -7.4, z: 10.1, rx: 2.05, rz: 0.9, a0: 0.4 },
    sit: { x: 7.3, z: 9.85 },
    pairCats: ['orange', 'tabby'],
    sitCat: 'ragdoll',
  },
  basketball: {
    pair: { x: -7.6, z: 10.0, rx: 2.0, rz: 0.9, a0: 1.2 },
    sit: { x: 7.4, z: 9.75 },
    pairCats: ['cow', 'siamese'],
    sitCat: 'orange',
  },
  grass: {
    pair: { x: -6.9, z: 10.25, rx: 1.95, rz: 0.9, a0: 2.0 },
    sit: { x: 6.8, z: 10.05 },
    pairCats: ['siamese', 'ragdoll'],
    sitCat: 'tabby',
  },
  ring: {
    pair: { x: -6.9, z: 10.0, rx: 1.85, rz: 0.85, a0: 0.9 },
    sit: { x: 6.9, z: 9.85 },
    pairCats: ['tabby', 'cow'],
    sitCat: 'siamese',
  },
};

export function createAmbientLife(root, opts = {}) {
  const arenaId = LAYOUTS[opts.arenaId] ? opts.arenaId : 'football';
  const layout = LAYOUTS[arenaId];
  const group = new THREE.Group();
  group.name = 'ambient-life';
  root.add(group);

  /* ---- 蝴蝶 ---- */
  const butterflies = BUTTERFLY_SPECS.map(([color, accent, ax, az, radius], i) => {
    const b = makeButterfly(color, accent);
    b.group.position.set(ax, 1.0, az);
    group.add(b.group);
    return {
      ...b,
      ax,
      az,
      radius,
      phase: i * 1.37,
      speed: 0.55 + (i % 3) * 0.16,
      lift: 0.85 + (i % 4) * 0.24,
      scare: 0,
      fleeX: 0,
      fleeZ: 0,
    };
  });

  /* ---- 小鸟 ---- */
  const birds = BIRD_SPECS.map(([color, belly, x, z], i) => {
    const b = makeBird(color, belly);
    const yaw = (i % 2 ? -1 : 1) * 0.6 + i;
    b.group.position.set(x, 0, z);
    b.group.rotation.y = yaw;
    group.add(b.group);
    return {
      ...b,
      homeX: x,
      homeZ: z,
      baseYaw: yaw,
      phase: i * 1.9,
      flyT: -1,
      flyDur: 2.3,
      cooldown: 0,
      dirX: 0,
      dirZ: 0,
      lift: 2.4,
      x,
      z,
      yaw,
    };
  });

  /* ---- 玩耍的小猫 ---- */
  const kittenGroup = new THREE.Group();
  kittenGroup.name = 'ambient-kittens';
  group.add(kittenGroup);
  const pair = layout.pair;
  const kittens = layout.pairCats.map((cat, i) => {
    const model = new CatModel(cat, 'none', { scale: 0.46 });
    model.root.position.set(pair.x + Math.cos(pair.a0) * pair.rx, 0, pair.z + Math.sin(pair.a0) * pair.rz);
    kittenGroup.add(model.root);
    return {
      model,
      cat,
      mode: 'chase',
      phase: i === 0 ? 0 : 2.15,
      x: pair.x + Math.cos(pair.a0 + (i ? 2.15 : 0)) * pair.rx,
      z: pair.z + Math.sin(pair.a0 + (i ? 2.15 : 0)) * pair.rz,
      yaw: 0,
      speed: 0,
      scare: 0,
      cooldown: 0,
      fleeX: 0,
      fleeZ: 0,
      pounceSeed: i * 1.7,
    };
  });
  const sitPos = layout.sit;
  const sitModel = new CatModel(layout.sitCat, 'none', { scale: 0.43 });
  const yarn = makeYarnBall();
  const yarnStart = { x: sitPos.x + 0.95, z: sitPos.z - 0.25 };
  yarn.position.set(yarnStart.x, 0.16, yarnStart.z);
  kittenGroup.add(sitModel.root, yarn);
  const sitYaw = Math.atan2(yarnStart.x - sitPos.x, yarnStart.z - sitPos.z);
  sitModel.root.position.set(sitPos.x, 0, sitPos.z);
  sitModel.root.rotation.y = sitYaw;
  const sitter = {
    model: sitModel,
    x: sitPos.x,
    z: sitPos.z,
    yaw: sitYaw,
    hopT: -1,
    hopDur: 0.55,
    yarnX: yarnStart.x,
    yarnZ: yarnStart.z,
    cooldown: 0,
    phase: 0.6,
  };

  function startleCat(k, fromX, fromZ, duration = 1.25) {
    let dx = k.x - fromX;
    let dz = k.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    const side = k.mode === 'chase' && k.phase > 1 ? 1 : -1;
    k.fleeX = k.x + (dx * 1.9 - dz * 0.9 * side) * 1.0;
    k.fleeZ = k.z + (dz * 1.9 + dx * 0.9 * side) * 0.75;
    k.scare = duration;
    k.cooldown = 2.6;
  }

  function startleSitter(fromX, fromZ) {
    if (sitter.hopT >= 0 || sitter.cooldown > 0) return;
    sitter.hopT = 0;
    sitter.cooldown = 1.4;
    const dx = sitter.x - fromX;
    const dz = sitter.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    sitter.hopDirX = dx / len;
    sitter.hopDirZ = dz / len;
  }

  function startleBird(b, fromX, fromZ) {
    if (b.flyT >= 0 || b.cooldown > 0) return;
    let dx = b.x - fromX;
    let dz = b.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    // 大多朝场地外侧 / 天空飞去，再落回原地
    b.dirX = dx + (Math.random() - 0.5) * 0.5;
    b.dirZ = dz + (Math.random() - 0.5) * 0.5;
    const l2 = Math.hypot(b.dirX, b.dirZ) || 1;
    b.dirX /= l2;
    b.dirZ /= l2;
    b.flyT = 0;
    b.flyDur = 2.2 + Math.random() * 0.5;
    b.lift = 2.3 + Math.random() * 0.9;
    b.cooldown = 3.2;
  }

  function scareButterfly(bf, fromX, fromZ) {
    let dx = bf.group.position.x - fromX;
    let dz = bf.group.position.z - fromZ;
    const len = Math.hypot(dx, dz) || 1;
    bf.fleeX = (dx / len) * 1.35;
    bf.fleeZ = (dz / len) * 1.35;
    bf.scare = 1.15;
  }

  function pulse(kind, x, z, power = 1) {
    const radii = {
      attack: 4.2,
      guard: 2.6,
      heal: 3.2,
      hiss: 4.8,
      chargeStart: 3.0,
      chargeRelease: 6.5,
      hit: 3.8,
      dodge: 2.6,
    };
    const r = (radii[kind] || 3.4) * (0.85 + 0.2 * Math.min(1.5, power));
    for (const bf of butterflies) {
      if (Math.hypot(bf.group.position.x - x, bf.group.position.z - z) < r) scareButterfly(bf, x, z);
    }
    for (const b of birds) {
      if (Math.hypot(b.x - x, b.z - z) < r * 0.9) startleBird(b, x, z);
    }
    for (const k of kittens) {
      if (Math.hypot(k.x - x, k.z - z) < r * 0.85) startleCat(k, x, z, 1.05 + Math.random() * 0.4);
    }
    if (Math.hypot(sitter.x - x, sitter.z - z) < r * 0.85) startleSitter(x, z);
  }

  function update(dt, time, entities) {
    const players = [];
    if (entities && typeof entities.values === 'function') {
      for (const ent of entities.values()) {
        if (ent && ent.hasSnapshot && !ent.isDummy) players.push(ent);
      }
    }

    /* ---- 蝴蝶 ---- */
    for (const bf of butterflies) {
      bf.scare = Math.max(0, bf.scare - dt);
      const t = time * bf.speed + bf.phase;
      const baseX = bf.ax + Math.cos(t) * bf.radius + Math.sin(t * 2.3) * 0.22;
      const baseZ = bf.az + Math.sin(t * 0.82) * bf.radius * 0.72 + Math.cos(t * 1.8) * 0.18;
      const baseY = bf.lift + Math.sin(time * 2.2 + bf.phase) * 0.3;
      const prevX = bf.group.position.x;
      const prevZ = bf.group.position.z;
      const fleeW = Math.min(1, bf.scare * 1.4);
      bf.group.position.set(
        baseX + bf.fleeX * (1 - (1 - fleeW) * 0.55) * bf.scare * 0.55,
        baseY + bf.scare * 0.75,
        baseZ + bf.fleeZ * bf.scare * 0.55,
      );
      const vx = bf.group.position.x - prevX;
      const vz = bf.group.position.z - prevZ;
      if (Math.hypot(vx, vz) > 0.0008) {
        const targetYaw = Math.atan2(vx, vz);
        let diff = targetYaw - bf.group.rotation.y;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        bf.group.rotation.y += diff * Math.min(1, dt * 6);
      }
      const flap = Math.sin(time * (bf.scare > 0.1 ? 26 : 15) + bf.phase * 2);
      for (const w of bf.wings) {
        w.pivot.rotation.z = w.side * (0.25 + flap * 0.7);
      }
      // 玩家走近时惊飞
      if (bf.scare <= 0) {
        for (const p of players) {
          if (Math.hypot(p.x - bf.group.position.x, p.z - bf.group.position.z) < 1.9) {
            scareButterfly(bf, p.x, p.z);
            break;
          }
        }
      }
    }

    /* ---- 小鸟 ---- */
    for (const b of birds) {
      b.cooldown = Math.max(0, b.cooldown - dt);
      if (b.flyT >= 0) {
        b.flyT += dt;
        const p = b.flyT / b.flyDur;
        if (p >= 1) {
          b.flyT = -1;
          b.x = b.homeX;
          b.z = b.homeZ;
          b.yaw = b.baseYaw;
        } else {
          const arc = Math.sin(p * Math.PI);
          const travel = Math.sin(p * Math.PI) * 3.4 + p * 0.35;
          b.x = b.homeX + b.dirX * travel + Math.sin(p * 18 + b.phase) * 0.07 * arc;
          b.z = b.homeZ + b.dirZ * travel + Math.cos(p * 17 + b.phase) * 0.07 * arc;
          const y = arc * b.lift + Math.sin(p * 30) * 0.08 * arc;
          b.group.position.set(b.x, y, b.z);
          const targetYaw = Math.atan2(b.dirX, b.dirZ);
          let diff = targetYaw - b.yaw;
          while (diff > Math.PI) diff -= TAU;
          while (diff < -Math.PI) diff += TAU;
          b.yaw += diff * Math.min(1, dt * 9);
          b.group.rotation.y = b.yaw;
          const flap = Math.sin(p * 36) * 0.95;
          for (const w of b.wings) {
            w.pivot.rotation.z = w.side * (0.25 + flap);
          }
        }
      } else {
        const hopCycle = Math.sin(time * 2.6 + b.phase);
        const hop = hopCycle > 0.86 ? Math.sin((hopCycle - 0.86) / 0.14 * Math.PI) * 0.09 : 0;
        const peck = Math.pow(Math.max(0, Math.sin(time * 1.45 + b.phase * 1.7)), 10);
        b.x = b.homeX + Math.sin(time * 0.6 + b.phase) * 0.22;
        b.z = b.homeZ + Math.cos(time * 0.47 + b.phase) * 0.16;
        b.group.position.set(b.x, hop, b.z);
        b.yaw = b.baseYaw + Math.sin(time * 0.8 + b.phase) * 0.35;
        b.group.rotation.y = b.yaw;
        b.group.rotation.x = peck * 0.52;
        for (const w of b.wings) w.pivot.rotation.z = w.side * 0.12;
        if (b.cooldown <= 0) {
          for (const p of players) {
            if (Math.hypot(p.x - b.x, p.z - b.z) < 1.75) {
              startleBird(b, p.x, p.z);
              break;
            }
          }
        }
      }
    }

    /* ---- 追逐打闹的两只小猫 ---- */
    for (const k of kittens) {
      k.cooldown = Math.max(0, k.cooldown - dt);
      k.scare = Math.max(0, k.scare - dt);
      const a = pair.a0 + time * 0.58 + k.phase;
      let tx = pair.x + Math.cos(a) * pair.rx;
      let tz = pair.z + Math.sin(a) * pair.rz;
      if (k.scare > 0) {
        tx = k.fleeX;
        tz = k.fleeZ;
      }
      const dx = tx - k.x;
      const dz = tz - k.z;
      const dist = Math.hypot(dx, dz);
      const maxSpeed = k.scare > 0 ? 3.3 : 2.35;
      const speed = Math.min(maxSpeed, dist * 4.6 + (k.scare > 0 ? 0.9 : 0.25));
      const px = k.x;
      const pz = k.z;
      if (dist > 0.001) {
        const step = Math.min(dist, speed * dt);
        k.x += (dx / dist) * step;
        k.z += (dz / dist) * step;
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - k.yaw;
        while (diff > Math.PI) diff -= TAU;
        while (diff < -Math.PI) diff += TAU;
        k.yaw += diff * Math.min(1, dt * 9);
      }
      const instSpeed = Math.hypot(k.x - px, k.z - pz) / Math.max(dt, 0.001);
      k.speed += (instSpeed - k.speed) * Math.min(1, dt * 12);
      // 追逐时偶尔扑一下
      const pounceWave = Math.sin(time * 2.1 + k.pounceSeed);
      const pounce = k.scare > 0
        ? Math.pow(Math.max(0, Math.sin(time * 16 + k.pounceSeed)), 2) * 0.16
        : pounceWave > 0.78 ? Math.sin(((pounceWave - 0.78) / 0.22) * Math.PI) * 0.34 : 0;
      k.model.root.position.set(k.x, pounce, k.z);
      k.model.root.rotation.y = k.yaw;
      k.model.root.rotation.z = Math.sin(time * 9 + k.pounceSeed) * 0.035 * Math.min(1, k.speed);
      k.model.animate(time + k.pounceSeed * 3, dt, {
        state: 'idle',
        stateAgeMs: 0,
        speed: k.speed + 0.4,
        sprinting: k.scare > 0,
        chargeRatio: 0,
        broken: false,
        battle: false,
      });
      if (k.cooldown <= 0) {
        for (const p of players) {
          if (Math.hypot(p.x - k.x, p.z - k.z) < 1.95) {
            startleCat(k, p.x, p.z, 1.1);
            break;
          }
        }
      }
    }

    /* ---- 玩毛线球的小猫 ---- */
    sitter.cooldown = Math.max(0, sitter.cooldown - dt);
    const batting = Math.pow(Math.max(0, Math.sin(time * 2.5 + sitter.phase)), 6);
    const side = Math.sin(time * 1.28 + sitter.phase);
    const bx = Math.cos(sitYaw), bz = Math.sin(sitYaw);
    const sx = Math.cos(sitYaw + Math.PI / 2), sz = Math.sin(sitYaw + Math.PI / 2);
    sitter.yarnX = yarnStart.x + bx * batting * 0.35 + sx * side * 0.42;
    sitter.yarnZ = yarnStart.z + bz * batting * 0.35 + sz * side * 0.42;
    yarn.position.set(sitter.yarnX, 0.16 + batting * 0.06, sitter.yarnZ);
    yarn.rotation.x += dt * 1.6;
    yarn.rotation.y += dt * 0.9;

    let hopY = 0;
    let hopWiggle = 0;
    if (sitter.hopT >= 0) {
      sitter.hopT += dt;
      const p = sitter.hopT / sitter.hopDur;
      if (p >= 1) {
        sitter.hopT = -1;
        sitter.x = sitPos.x;
        sitter.z = sitPos.z;
      } else {
        hopY = Math.sin(p * Math.PI) * 0.42;
        hopWiggle = Math.sin(p * Math.PI * 4) * 0.22;
        sitter.x = sitPos.x + (sitter.hopDirX || 0) * Math.sin(p * Math.PI) * 0.45;
        sitter.z = sitPos.z + (sitter.hopDirZ || 0) * Math.sin(p * Math.PI) * 0.45;
      }
    }
    sitter.model.root.position.set(sitter.x, hopY, sitter.z);
    sitter.model.root.rotation.y = sitYaw + side * 0.16;
    sitter.model.root.rotation.z = batting * 0.1 + hopWiggle;
    sitter.model.animate(time + 2.2, dt, {
      state: 'idle',
      stateAgeMs: 0,
      speed: 0,
      sprinting: false,
      chargeRatio: 0,
      broken: false,
      battle: false,
    });
    if (sitter.cooldown <= 0) {
      for (const p of players) {
        if (Math.hypot(p.x - sitter.x, p.z - sitter.z) < 1.8) {
          startleSitter(p.x, p.z);
          break;
        }
      }
    }
  }

  return { group, update, pulse, kittens, butterflies, birds, sitter };
}