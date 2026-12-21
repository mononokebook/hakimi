import * as THREE from 'three';
import { RULES } from '../../shared/gameConfig.js';
import {
  getLook,
  getCostumeLook,
  getCoatTexture,
  getCostumeTexture,
  getFurBumpTexture,
  makePlushMaterial,
  mixHex,
} from './catLooks.js';
import { attachFurShells, setFurShellLayers, isSoftwareGL, FUR_MAX_LAYERS } from './furShells.js';

const damp = THREE.MathUtils.damp;
const clamp = THREE.MathUtils.clamp;
const lerp = THREE.MathUtils.lerp;
const smooth = (x) => {
  const t = clamp(x, 0, 1);
  return t * t * (3 - 2 * t);
};

const SHARED = {};

function shared() {
  if (SHARED.sphere) return SHARED;
  SHARED.sphere = new THREE.SphereGeometry(1, 32, 24);
  SHARED.sphereLo = new THREE.SphereGeometry(1, 16, 12);
  SHARED.cone = new THREE.ConeGeometry(1, 1, 5);
  SHARED.cone4 = new THREE.ConeGeometry(1, 1, 4);
  SHARED.tooth = new THREE.ConeGeometry(0.03, 0.075, 5);
  SHARED.ear = makeEarGeometry();
  SHARED.earInner = makeEarGeometry();
  SHARED.mouthCurve = makeMouthGeometry();
  SHARED.tailSeg = new THREE.CapsuleGeometry(0.06, 0.13, 5, 10);
  // 两节式猫腿：肩/髋 + 膝（肘），脚掌另加。
  SHARED.frontUpper = new THREE.CapsuleGeometry(0.075, 0.10, 4, 8);
  SHARED.frontLower = new THREE.CapsuleGeometry(0.055, 0.14, 4, 8);
  SHARED.hindUpper = new THREE.CapsuleGeometry(0.095, 0.08, 4, 8);
  SHARED.hindLower = new THREE.CapsuleGeometry(0.065, 0.14, 4, 8);
  SHARED.lineMat = new THREE.LineBasicMaterial({
    color: 0x5a473f,
    transparent: true,
    opacity: 0.42,
  });
  return SHARED;
}

function makeEarGeometry() {
  const shape = new THREE.Shape();
  shape.moveTo(-0.18, -0.08);
  shape.quadraticCurveTo(-0.12, 0.19, 0, 0.37);
  shape.quadraticCurveTo(0.12, 0.19, 0.18, -0.08);
  shape.quadraticCurveTo(0, -0.13, -0.18, -0.08);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.095,
    bevelEnabled: true,
    bevelSize: 0.035,
    bevelThickness: 0.04,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.center();
  return geo;
}

function makeMouthGeometry() {
  const pts = [
    new THREE.Vector3(-0.09, -0.055, 0.452),
    new THREE.Vector3(-0.048, -0.085, 0.47),
    new THREE.Vector3(0, -0.06, 0.478),
    new THREE.Vector3(0.048, -0.085, 0.47),
    new THREE.Vector3(0.09, -0.055, 0.452),
  ];
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 20, 0.006, 5, false);
}

function addMesh(parent, geometry, material, pos = [0, 0, 0], scale = [1, 1, 1], rot = [0, 0, 0]) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (typeof scale === 'number') mesh.scale.setScalar(scale);
  else mesh.scale.set(scale[0], scale[1], scale[2]);
  mesh.rotation.set(rot[0], rot[1], rot[2]);
  mesh.castShadow = true;
  mesh.receiveShadow = false;
  parent.add(mesh);
  return mesh;
}

/**
 * 接近现实比例的四足猫猫。
 *
 * 模型正面朝 +Z；root 放在地面上，由游戏逻辑移动/转向。可动部件包括：
 * 头颈（headPivot / headGroup）、四只两节式腿（legs）、六节尾巴（tailJoints）、
 * 两只耳朵与可张开的嘴。动画全部由程序生成，没有使用人类式“站立/出拳”。
 *
 * 参考的现实猫行为：
 * - 战斗待机低伏、前爪撑地、耳朵略后压，偶尔甩尾/抖耳；
 * - 蓄力时压低身体、后腿微踏、臀部左右晃动（常见于扑击前）；
 * - 普攻为趴姿下的一记前爪拍击；蓄力释放为身体前伸的扑击；
 * - 展示场景里会趴下（农民揣/狮身人面像姿势）、舔毛、嗅地、打哈欠、慢眨眼；
 * - 失败时侧躺在地上，尾巴自然松开。
 */
export class CatModel {
  constructor(cat = 'cow', skin = 'none', options = {}) {
    this.cat = cat;
    this.skin = skin;
    this.look = getLook(cat);
    this.costume = skin !== 'none' ? getCostumeLook(skin) : null;
    this.baseScale = options.scale ?? 0.82;
    this.phase = Math.random() * Math.PI * 2;
    this.blinkPhase = Math.random() * 4;
    this.runPhase = Math.random() * Math.PI * 2;
    this.flinch = 0;
    this.furJolt = 0;
    this.hissTime = 0;
    this.puffFactor = 0;
    this.time = 0;
    this._idleClock = 0;
    this._idleLoaf = 0;
    this._idleGroom = 0;
    this._idleSniff = 0;
    this.root = new THREE.Group();
    this.root.name = `cat-${cat}-${skin}`;
    this.visual = new THREE.Group();
    this.root.add(this.visual);
    this.root.scale.setScalar(this.baseScale);
    this.eyes = [];
    this.earGroups = [];
    this.extraSpinners = [];
    this._build();
  }

  _mat(color, opts = {}) {
    return makePlushMaterial(color, {
      sheen: 0.48,
      sheenRoughness: 0.68,
      roughness: 0.88,
      ...opts,
    });
  }

  _build() {
    const s = shared();
    const look = this.look;
    const costume = this.costume;
    const hasCostume = Boolean(costume);
    const main = hasCostume ? costume.main : look.base;
    const bellyColor = hasCostume ? costume.belly : look.belly;
    const pawColor = hasCostume ? costume.paw : look.paw;
    const trim = hasCostume ? costume.trim : look.muzzle;

    this.mainColor = main;
    this.trimColor = trim;

    const furOpts = { sheen: 0.42, sheenRoughness: 0.72, roughness: 0.88 };
    const furBodyMat = hasCostume
      ? makePlushMaterial('#ffffff', { map: getCostumeTexture(this.skin, 'body'), ...furOpts })
      : makePlushMaterial('#ffffff', { map: getCoatTexture(this.cat, 'body'), ...furOpts });
    const headMat = makePlushMaterial('#ffffff', { map: getCoatTexture(this.cat, 'head'), ...furOpts });
    const bellyMat = this._mat(bellyColor, { sheen: 0.3 });
    const pawMat = this._mat(pawColor, { sheen: 0.36 });
    const trimMat = this._mat(trim, { sheen: 0.32 });
    const noseMat = new THREE.MeshPhysicalMaterial({
      color: look.nose,
      roughness: 0.38,
      clearcoat: 0.45,
      clearcoatRoughness: 0.25,
    });
    this.furBodyMat = furBodyMat;
    this.trimMat = trimMat;
    this.pawMat = pawMat;

    // 毛发材质升级：细绒凹凸贴图 + 物理 sheen，侧光下能看到毛纤维起伏。
    const furBump = getFurBumpTexture();
    for (const m of [furBodyMat, headMat, trimMat, bellyMat, pawMat]) {
      m.bumpMap = furBump;
      m.bumpScale = 0.016;
      m.roughness = Math.min(1, m.roughness + 0.02);
      m.envMapIntensity = 0.75;
    }

    // ---------- 躯干：肩胸 — 腰 — 后胯 ----------
    this.bodyGroup = new THREE.Group();
    this.visual.add(this.bodyGroup);
    addMesh(this.bodyGroup, s.sphere, furBodyMat, [0, 0.59, -0.02], [0.345, 0.30, 0.56]);
    addMesh(this.bodyGroup, s.sphere, furBodyMat, [0, 0.58, 0.29], [0.33, 0.31, 0.30]);
    addMesh(this.bodyGroup, s.sphere, furBodyMat, [0, 0.59, -0.31], [0.35, 0.30, 0.31]);
    // 较浅色的肚皮只露在腹下
    this.belly = addMesh(this.bodyGroup, s.sphere, bellyMat, [0, 0.43, 0.03], [0.22, 0.16, 0.44]);
    // 颈胸的浅色毛领
    this.chest = new THREE.Group();
    this.visual.add(this.chest);
    addMesh(this.chest, s.sphere, trimMat, [0, 0.57, 0.52], [0.17, 0.16, 0.15]);
    addMesh(this.chest, s.sphere, trimMat, [-0.12, 0.55, 0.49], [0.11, 0.13, 0.11]);
    addMesh(this.chest, s.sphere, trimMat, [0.12, 0.55, 0.49], [0.11, 0.13, 0.11]);
    // 肩胛和大腿的毛肉
    for (const side of [-1, 1]) {
      addMesh(this.visual, s.sphere, furBodyMat, [side * 0.21, 0.54, 0.32], [0.12, 0.21, 0.18]);
      addMesh(this.visual, s.sphere, furBodyMat, [side * 0.23, 0.57, -0.28], [0.17, 0.24, 0.25]);
    }
    // 脖子
    addMesh(this.visual, s.sphere, furBodyMat, [0, 0.69, 0.42], [0.24, 0.25, 0.24]);

    // ---------- 头（沿用原来毛绒头部的比例，但缩小到真实四足猫的头身比） ----------
    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.77, 0.5);
    this.visual.add(this.headPivot);
    this.headScale = 0.64;
    this.headGroup = new THREE.Group();
    this.headGroup.scale.setScalar(this.headScale);
    this.headPivot.add(this.headGroup);
    this._buildHead(s, look, headMat, noseMat);

    // ---------- 四只两节腿 ----------
    this._buildLegs(s, furBodyMat, pawMat);

    // ---------- 多节尾巴 ----------
    this._buildTail(s, furBodyMat, this._mat(hasCostume ? costume.trim : look.tailTip, { sheen: 0.38 }));

    // ---------- Q 炸毛/哈气时的竖毛束 ----------
    this.puffGroup = this._buildPuff(s, trim);
    this.visual.add(this.puffGroup);

    // ---------- 皮肤装饰 ----------
    if (hasCostume) this._buildSkinExtras(s, costume);

    this.root.traverse((o) => {
      if (o.isMesh && !o.userData?.isFurShell) o.castShadow = true;
    });

    // 绒毛壳层：躯干、头、腮帮、耳朵、尾巴、腿外侧叠加 3 层纤维壳，画质档位决定显示层数。
    this.furShells = attachFurShells(this.visual, { layers: FUR_MAX_LAYERS, minSize: 0.26 });
    this.furLayers = isSoftwareGL() ? 0 : FUR_MAX_LAYERS;
  }

  /** 按画质档位设置绒毛壳层数量（0 关闭，3 最高）。 */
  setFurLayers(layers) {
    const n = Math.max(0, Math.min(FUR_MAX_LAYERS, layers | 0));
    this.furLayers = n;
    setFurShellLayers(this.furShells, n);
  }

  _buildHead(s, look, headMat, noseMat) {
    const hg = this.headGroup;
    addMesh(hg, s.sphere, headMat, [0, 0, 0], [0.5, 0.46, 0.44]);

    // 耳朵
    const earMat = this._mat(look.earOuter);
    const earInnerMat = this._mat(look.earInner, { sheen: 0.25 });
    const earL = new THREE.Group();
    const earR = new THREE.Group();
    earL.position.set(-0.27, 0.32, -0.015);
    earR.position.set(0.27, 0.32, -0.015);
    earL.rotation.z = 0.18;
    earR.rotation.z = -0.18;
    this.headGroup.add(earL, earR);
    for (const ear of [earL, earR]) {
      addMesh(ear, s.ear, earMat);
      addMesh(ear, s.earInner, earInnerMat, [0, 0, 0.058], [0.63, 0.63, 0.7]);
    }
    this.earL = earL;
    this.earR = earR;
    this.earGroups = [earL, earR];

    // 蓬松的腮帮子
    const cheekMat = this._mat(mixHex(look.base, look.muzzle, 0.55), { sheen: 0.36 });
    addMesh(hg, s.sphere, cheekMat, [-0.325, -0.07, 0.105], [0.17, 0.16, 0.15]);
    addMesh(hg, s.sphere, cheekMat, [0.325, -0.07, 0.105], [0.17, 0.16, 0.15]);
    addMesh(hg, s.sphere, cheekMat, [-0.295, -0.185, 0.135], [0.135, 0.11, 0.125]);
    addMesh(hg, s.sphere, cheekMat, [0.295, -0.185, 0.135], [0.135, 0.11, 0.125]);

    // 口鼻
    const muzzleMat = this._mat(look.muzzle, { sheen: 0.32 });
    addMesh(hg, s.sphere, muzzleMat, [-0.073, -0.07, 0.405], [0.09, 0.068, 0.055]);
    addMesh(hg, s.sphere, muzzleMat, [0.073, -0.07, 0.405], [0.09, 0.068, 0.055]);
    addMesh(hg, s.sphere, muzzleMat, [0, -0.115, 0.4], [0.105, 0.058, 0.06]);
    addMesh(hg, s.sphere, noseMat, [0, -0.028, 0.457], [0.037, 0.028, 0.023]);
    const mouthLineMat = this._mat(look.dark, { sheen: 0.1 });
    addMesh(hg, s.mouthCurve, mouthLineMat, [0, 0, 0], 1, [0, 0, 0]);

    // 张嘴（哈气、打哈欠）时露出的深色口腔
    const mouthMat = new THREE.MeshStandardMaterial({ color: '#3a1e25', roughness: 0.9 });
    this.mouthOpen = addMesh(hg, s.sphere, mouthMat, [0, -0.14, 0.422], [0.066, 0.001, 0.032]);
    this.mouthOpen.castShadow = false;

    // 眼睛（缩小一点，杏仁形竖瞳）
    this.eyeL = this._buildEye(-1);
    this.eyeR = this._buildEye(1);
    this.headGroup.add(this.eyeL, this.eyeR);
    this.eyes = [this.eyeL, this.eyeR];
    this.eyeRestY = [this.eyeL.scale.y, this.eyeR.scale.y];

    // 胡须
    const whisker = this._whiskers(look.whisker);
    this.headGroup.add(whisker);

    if (this.costume) this._buildHood(s, look, this.costume);
  }

  _buildEye(side) {
    const s = shared();
    const look = this.look;
    const g = new THREE.Group();
    const irisMat = new THREE.MeshPhysicalMaterial({
      color: look.eyeIris,
      roughness: 0.32,
      sheen: 0.25,
      sheenColor: look.eyeIris,
      clearcoat: 0.45,
    });
    const pupilMat = new THREE.MeshPhysicalMaterial({
      color: '#1a151c',
      roughness: 0.16,
      clearcoat: 0.85,
      clearcoatRoughness: 0.12,
    });
    const iris = new THREE.Mesh(s.sphere, irisMat);
    iris.scale.set(0.063, 0.079, 0.026);
    iris.castShadow = false;
    g.add(iris);
    const pupil = new THREE.Mesh(s.sphere, pupilMat);
    pupil.position.set(0, 0, 0.016);
    pupil.scale.set(0.046, 0.064, 0.019);
    g.add(pupil);
    const hiMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
    const hi = new THREE.Mesh(s.sphereLo, hiMat);
    hi.position.set(-0.017, 0.029, 0.034);
    hi.scale.set(0.015, 0.018, 0.01);
    g.add(hi);
    const hi2 = new THREE.Mesh(s.sphereLo, hiMat);
    hi2.position.set(0.014, -0.018, 0.032);
    hi2.scale.set(0.007, 0.008, 0.005);
    g.add(hi2);
    g.position.set(side * 0.17, 0.062, 0.392);
    g.rotation.y = side * 0.09;
    return g;
  }

  _whiskers(color) {
    const pts = [];
    for (const side of [-1, 1]) {
      const sx = side;
      const starts = [
        [0.205, -0.07, 0.39],
        [0.21, -0.1, 0.39],
        [0.195, -0.13, 0.385],
      ];
      const ends = [
        [0.485, -0.02, 0.309],
        [0.5, -0.085, 0.275],
        [0.46, -0.19, 0.27],
      ];
      for (let i = 0; i < 3; i++) {
        pts.push(new THREE.Vector3(sx * starts[i][0], starts[i][1], starts[i][2]));
        pts.push(new THREE.Vector3(sx * ends[i][0], ends[i][1], ends[i][2]));
      }
    }
    const geo = new THREE.BufferGeometry().setFromPoints(pts);
    const mat = shared().lineMat.clone();
    mat.color.set(color);
    return new THREE.LineSegments(geo, mat);
  }

  _buildHood(s, look, costume) {
    const hg = this.headGroup;
    const hoodTex = getCostumeTexture(this.skin, 'head');
    const hoodMat = makePlushMaterial('#ffffff', { map: hoodTex, sheen: 0.4, roughness: 0.88 });
    this.hood = addMesh(hg, s.sphere, hoodMat, [0, 0.02, -0.13], [0.575, 0.53, 0.55]);
    const trimMat = this._mat(costume.trim);
    const ring = new THREE.TorusGeometry(0.34, 0.06, 12, 56);
    this.hoodRim = new THREE.Mesh(ring, trimMat);
    this.hoodRim.position.set(0, 0.0, 0.315);
    this.hoodRim.scale.set(1.14, 1.0, 0.95);
    this.hoodRim.castShadow = false;
    hg.add(this.hoodRim);
    const tuftMat = this._mat(costume.trim);
    addMesh(hg, s.sphere, tuftMat, [0.0, 0.55, -0.03], [0.09, 0.065, 0.08]);
  }

  _buildTail(s, bodyMat, tipMat) {
    this.tailGroup = new THREE.Group();
    this.tailGroup.position.set(0, 0.68, -0.5);
    this.visual.add(this.tailGroup);
    this.tailJoints = [];
    const jointCount = 6;
    const stepLen = 0.17;
    let parent = this.tailGroup;
    for (let i = 0; i < jointCount; i++) {
      const joint = new THREE.Group();
      if (i > 0) joint.position.set(0, 0, -stepLen);
      parent.add(joint);
      parent = joint;
      this.tailJoints.push(joint);
      const rad = 1 - i * 0.055;
      const mesh = addMesh(joint, s.tailSeg, i >= 4 ? tipMat : bodyMat, [0, 0, -0.11], [rad, 1, rad]);
      mesh.rotation.x = Math.PI / 2;
    }
  }

  _buildLegs(s, bodyMat, pawMat) {
    // 顺序：左前、右前、左后、右后；对脚相位的排列适合小跑。
    const defs = [
      { front: true, side: -1, x: 0.21, y: 0.54, z: 0.31, L1: 0.25, L2: 0.25, phase: 0 },
      { front: true, side: 1, x: 0.21, y: 0.54, z: 0.31, L1: 0.25, L2: 0.25, phase: Math.PI },
      { front: false, side: -1, x: 0.22, y: 0.58, z: -0.31, L1: 0.27, L2: 0.27, phase: Math.PI },
      { front: false, side: 1, x: 0.22, y: 0.58, z: -0.31, L1: 0.27, L2: 0.27, phase: 0 },
    ];
    this.legs = [];
    for (const d of defs) {
      const shoulder = new THREE.Group();
      shoulder.position.set(d.side * d.x, d.y, d.z);
      this.visual.add(shoulder);
      addMesh(shoulder, d.front ? s.frontUpper : s.hindUpper, bodyMat, [0, -d.L1 / 2, 0]);
      const knee = new THREE.Group();
      knee.position.set(0, -d.L1, 0);
      shoulder.add(knee);
      addMesh(knee, d.front ? s.frontLower : s.hindLower, bodyMat, [0, -d.L2 / 2, 0]);
      const pawScale = d.front ? [0.105, 0.058, 0.155] : [0.11, 0.06, 0.175];
      addMesh(knee, s.sphere, pawMat, [0, -d.L2 + 0.045, 0.04], pawScale);
      this.legs.push({ ...d, shoulder, knee });
    }
    this.legFL = this.legs[0].shoulder;
    this.legFR = this.legs[1].shoulder;
    this.legHL = this.legs[2].shoulder;
    this.legHR = this.legs[3].shoulder;
  }

  _buildPuff(s, trim) {
    const g = new THREE.Group();
    const mat = this._mat(mixHex(trim, '#fff5dc', 0.25), { sheen: 0.22, roughness: 0.95 });
    // 沿背脊竖起的毛束（不是骨骼/尖刺，而是炸毛时竖起的毛）
    const spikes = [
      [0, 0.875, 0.36, 0.09, 0.22, -0.25, 0],
      [0, 0.89, 0.18, 0.105, 0.25, -0.36, 0],
      [0, 0.90, -0.02, 0.115, 0.28, -0.5, 0],
      [0, 0.885, -0.22, 0.11, 0.27, -0.66, 0],
      [0, 0.845, -0.42, 0.1, 0.24, -0.86, 0],
      [-0.16, 0.82, 0.18, 0.07, 0.18, -0.36, -0.5],
      [0.16, 0.82, 0.18, 0.07, 0.18, -0.36, 0.5],
      [-0.17, 0.81, -0.08, 0.07, 0.19, -0.55, -0.5],
      [0.17, 0.81, -0.08, 0.07, 0.19, -0.55, 0.5],
    ];
    for (const [x, y, z, sx, sy, rx, rz] of spikes) {
      addMesh(g, s.cone, mat, [x, y, z], [sx, sy, sx], [rx, 0, rz]);
    }
    g.visible = false;
    g.scale.setScalar(0.001);
    return g;
  }

  _buildSkinExtras(s, costume) {
    if (this.skin === 'croc') {
      const hg = this.headGroup;
      const snoutMat = this._mat(mixHex(costume.main, '#3f8d4a', 0.15));
      addMesh(hg, s.sphere, snoutMat, [0, 0.325, 0.265], [0.33, 0.165, 0.29]);
      addMesh(hg, s.sphere, snoutMat, [0, 0.3, 0.42], [0.24, 0.12, 0.18]);
      const darkMat = this._mat(costume.dark);
      addMesh(hg, s.sphereLo, darkMat, [-0.095, 0.38, 0.545], [0.026, 0.02, 0.022]);
      addMesh(hg, s.sphereLo, darkMat, [0.095, 0.38, 0.545], [0.026, 0.02, 0.022]);
      const toothMat = this._mat('#fffdf4');
      for (const x of [-0.2, -0.09, 0.03, 0.14, 0.23]) {
        addMesh(hg, s.tooth, toothMat, [x, 0.19, 0.48], [1, 1, 1], [Math.PI, 0, 0]);
      }
      const scuteMat = this._mat(costume.dark, { sheen: 0.25 });
      const scutes = [
        [0, 0.86, 0.3, 0.075, 0.2, -0.32],
        [0, 0.865, 0.08, 0.085, 0.22, -0.44],
        [0, 0.845, -0.15, 0.08, 0.22, -0.62],
        [0, 0.79, -0.37, 0.07, 0.2, -0.8],
        [-0.15, 0.79, 0.12, 0.055, 0.17, -0.42, -0.48],
        [0.15, 0.79, 0.12, 0.055, 0.17, -0.42, 0.48],
        [-0.14, 0.76, -0.13, 0.05, 0.17, -0.6, -0.5],
        [0.14, 0.76, -0.13, 0.05, 0.17, -0.6, 0.5],
      ];
      for (const sc of scutes) {
        addMesh(this.visual, s.cone, scuteMat, [sc[0], sc[1], sc[2]], [sc[3], sc[4], sc[3]], [sc[5], 0, sc[6] || 0]);
      }
      for (const i of [1, 2, 3, 4]) {
        addMesh(this.tailJoints[i], s.cone, scuteMat, [0, 0.04, -0.085], [0.05, 0.14, 0.05], [-0.25, 0, 0]);
      }
    } else if (this.skin === 'dino') {
      const spikeMat = this._mat(costume.trim, { sheen: 0.3 });
      const spikes = [
        [0, 0.91, 0.3, 0.095, 0.24, -0.28],
        [0, 0.93, 0.08, 0.11, 0.27, -0.42],
        [0, 0.945, -0.15, 0.115, 0.29, -0.58],
        [0, 0.9, -0.38, 0.105, 0.26, -0.78],
        [0, 0.81, -0.53, 0.085, 0.22, -0.94],
        [-0.15, 0.83, 0.16, 0.07, 0.18, -0.42, -0.45],
        [0.15, 0.83, 0.16, 0.07, 0.18, -0.42, 0.45],
      ];
      for (const [x, y, z, sx, sy, rx, rz] of spikes) {
        addMesh(this.visual, s.cone4, spikeMat, [x, y, z], [sx, sy, sx], [rx, 0, rz || 0]);
      }
      for (const i of [1, 2, 3, 4, 5]) {
        addMesh(this.tailJoints[i], s.cone4, spikeMat, [0, 0.04, -0.085], [0.055, 0.17, 0.055], [-0.3, 0, 0]);
      }
    } else if (this.skin === 'clown') {
      const hg = this.headGroup;
      const noseMat = new THREE.MeshPhysicalMaterial({ color: '#ef3f58', roughness: 0.25, clearcoat: 0.7 });
      addMesh(hg, s.sphere, noseMat, [0, 0.0, 0.488], [0.06, 0.054, 0.046]);
      const hatMat = this._mat('#5ac9c2');
      const hatPink = this._mat('#ff6b8c');
      const hat = new THREE.Group();
      hat.position.set(0, 0.5, -0.02);
      hg.add(hat);
      addMesh(hat, s.cone, hatMat, [0, 0.16, 0], [0.17, 0.34, 0.17]);
      addMesh(hat, s.sphere, hatPink, [0, 0.34, 0], [0.07, 0.07, 0.07]);
      addMesh(hat, new THREE.TorusGeometry(0.17, 0.025, 8, 30), this._mat('#ffd45f'), [0, -0.005, 0], 1, [Math.PI / 2, 0, 0]);
      // 脖子一圈软乎乎的小丑领
      const ruffColors = ['#ff6b8a', '#5accc5', '#ffd45f', '#9a8af1', '#ffa055'];
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        const mat = this._mat(ruffColors[i % ruffColors.length]);
        addMesh(this.visual, s.sphere, mat, [Math.sin(a) * 0.28, 0.67, 0.32 + Math.cos(a) * 0.27], [0.065, 0.055, 0.065], [0, a, 0]);
      }
    }
  }

  /** 更新程序化动画。params 字段：state, stateAgeMs, speed, sprinting, chargeRatio, broken, battle */
  animate(time, dt, params = {}) {
    this.time = time;
    const state = params.state || 'idle';
    const age = params.stateAgeMs ?? 0;
    const speed = params.speed ?? 0;
    const sprinting = Boolean(params.sprinting);
    const chargeRatio = clamp(params.chargeRatio ?? 0, 0, 1);
    const broken = Boolean(params.broken);
    const battle = Boolean(params.battle);
    const step = Math.max(0, Math.min(0.05, dt));
    const ds = step || 1 / 60;

    const moving = speed > 0.16;
    const stride = moving ? clamp(speed / (RULES.moveSpeed * 0.9), 0, 1.45) : 0;
    if (moving) this.runPhase += step * (sprinting ? 15 : 10.6) * (0.6 + 0.4 * Math.min(1, stride));

    // ---------- 展示场景里的自然待机循环：站立张望 → 趴伏 → 舔毛 → 嗅地 → 打哈欠 ----------
    const naturalIdle = !battle && !moving && state === 'idle';
    const idleTarget = { loaf: 0, groom: 0, sniff: 0 };
    if (naturalIdle) {
      this._idleClock = (this._idleClock + step) % 19;
      const c = this._idleClock;
      if (c >= 3.8 && c < 8.2) idleTarget.loaf = 1;
      else if (c >= 8.2 && c < 10.7) {
        idleTarget.loaf = 1;
        idleTarget.groom = 1;
      } else if (c >= 10.7 && c < 12.7) {
        idleTarget.loaf = 1;
        idleTarget.sniff = 1;
      }
    } else {
      this._idleClock = 0;
    }
    this._idleLoaf = damp(this._idleLoaf, idleTarget.loaf, 2.2, ds);
    this._idleGroom = damp(this._idleGroom, idleTarget.groom, 4, ds);
    this._idleSniff = damp(this._idleSniff, idleTarget.sniff, 4, ds);
    const loafW = this._idleLoaf;
    const groomW = this._idleGroom;
    const sniffW = this._idleSniff;

    let yawn = 0;
    if (naturalIdle) {
      const yc = (this._idleClock - 13.4) / 1.8;
      if (yc > 0 && yc < 1) yawn = Math.pow(Math.sin(yc * Math.PI), 0.65);
    }

    // ---------- 姿态变量 ----------
    let crouch = 0.155 * loafW; // 表示腿要弯多少（单位与模型本地坐标一致）
    let bodyLift = 0; // 用于侧躺时把身体抬回地面以上
    let pitch = 0;
    let bodyYaw = 0;
    let roll = 0;
    let bob = 0;
    let lunge = 0;
    let xJitter = 0;
    let headX = 0;
    let headY = 0;
    let headZ = 0;
    let earFlat = 0;
    let tailLash = 0;
    let tailCurl = 0;
    let puffTarget = 0;
    let mouthOpen = yawn;
    let eyeSquint = 1;
    let sx = 1;
    let sy = 1;
    let sz = 1;

    let attackLift = 0;
    let attackSwipe = 0;
    let pounceExt = 0;
    let pouncePrep = 0;

    // ---------- 自然待机姿态 ----------
    bob += Math.sin(time * 1.75 + this.phase) * 0.006;
    sy += Math.sin(time * 1.75 + this.phase) * 0.004;
    if (naturalIdle) {
      headY += Math.sin(time * 0.42 + this.phase * 1.7) * 0.17 * (1 - 0.8 * loafW) * (1 - 0.7 * groomW) * (1 - 0.8 * sniffW);
      headX += Math.sin(time * 0.95 + this.phase) * 0.012;
    }
    if (loafW > 0.01) {
      headX -= 0.04 * loafW;
      pitch += 0.012 * loafW;
      tailCurl = Math.max(tailCurl, 0.86 * loafW);
      earFlat = Math.max(earFlat, 0.12 * loafW);
    }
    if (groomW > 0.01) {
      headX += 0.4 * groomW;
      headY += 0.11 * groomW;
      headZ += Math.sin(time * 6.5 + this.phase) * 0.04 * groomW;
      mouthOpen = Math.max(mouthOpen, groomW * (0.32 + 0.28 * Math.sin(time * 8 + this.phase)));
      tailLash = Math.max(tailLash, 0.22 * groomW);
    }
    if (sniffW > 0.01) {
      headX += 0.34 * sniffW + Math.sin(time * 11 + this.phase) * 0.018 * sniffW;
      headY += Math.sin(time * 1.7 + this.phase) * 0.11 * sniffW;
      mouthOpen = Math.max(mouthOpen, 0.12 * sniffW);
    }
    if (yawn > 0) {
      headX -= 0.06 * yawn;
      eyeSquint *= 1 - 0.38 * yawn;
      earFlat = Math.max(earFlat, 0.2 * yawn);
    }

    // ---------- 战斗状态 ----------
    if (state === 'attack') {
      const pre = clamp(age / RULES.normal.startupMs, 0, 1);
      const post = clamp((age - RULES.normal.startupMs) / RULES.normal.recoveryMs, 0, 1);
      attackLift = smooth(pre) * (1 - smooth(clamp((post - 0.52) / 0.45, 0, 1)));
      attackSwipe = Math.sin(Math.min(1, post * 2) * Math.PI);
      crouch += 0.025 + 0.02 * smooth(pre);
      pitch += 0.02 + 0.035 * attackSwipe;
      bodyYaw += 0.12 * attackSwipe;
      lunge += 0.06 * attackSwipe;
      headX += 0.015 * smooth(pre);
      headY -= 0.08 * attackSwipe;
      earFlat = Math.max(earFlat, 0.35 * smooth(pre));
      tailLash = Math.max(tailLash, 0.65);
      eyeSquint *= 1 - 0.15 * smooth(pre);
    } else if (state === 'frelease') {
      const pre = clamp(age / RULES.charged.startupMs, 0, 1);
      const post = clamp((age - RULES.charged.startupMs) / RULES.charged.recoveryMs, 0, 1);
      pouncePrep = smooth(pre) * (1 - smooth(post * 3));
      pounceExt = Math.sin(Math.min(1, post * 2.1) * Math.PI);
      crouch += 0.06 - 0.045 * pounceExt;
      pitch += 0.055 + 0.1 * pounceExt;
      lunge += 0.32 * pounceExt;
      headX += 0.05 + 0.04 * pounceExt;
      earFlat = Math.max(earFlat, 0.65);
      tailLash = Math.max(tailLash, 0.85);
      eyeSquint *= 0.82;
    } else if (state === 'fcharge') {
      crouch += 0.055 + 0.03 * chargeRatio;
      pitch += 0.025 + 0.02 * chargeRatio;
      bodyYaw += Math.sin(time * 24 + this.phase * 1.3) * 0.05 * chargeRatio;
      xJitter += Math.sin(time * 31 + this.phase) * 0.012 * chargeRatio;
      headX += 0.05;
      headY += Math.sin(time * 4 + this.phase) * 0.018 * chargeRatio;
      earFlat = Math.max(earFlat, 0.45 + 0.25 * chargeRatio);
      tailLash = Math.max(tailLash, 0.35 + 0.65 * chargeRatio);
      eyeSquint *= 1 - 0.2 * chargeRatio;
    } else if (state === 'guard') {
      crouch += 0.03;
      pitch += 0.015;
      roll += 0.035;
      headX += 0.04;
      earFlat = Math.max(earFlat, 0.6);
      tailLash = Math.max(tailLash, 0.35);
      eyeSquint *= 0.8;
    } else if (state === 'heal') {
      crouch += 0.035;
      puffTarget = 1;
      eyeSquint *= 0.72;
      earFlat = Math.max(earFlat, 0.15);
      tailCurl = Math.max(tailCurl, 0.2);
      headX -= 0.035;
      sy += 0.015;
    } else if (state === 'dodge') {
      const p = clamp(age / RULES.dodge.lockMs, 0, 1);
      const k = Math.sin(Math.min(1, p) * Math.PI);
      crouch += 0.04 * k;
      pitch += 0.05 * k;
      sx += 0.09 * k;
      sz += 0.07 * k;
      sy -= 0.04 * k;
      earFlat = Math.max(earFlat, 0.55 * k);
      eyeSquint *= 1 - 0.25 * k;
      tailLash = Math.max(tailLash, 0.5 * k);
    } else if (state === 'victory') {
      crouch += 0.155;
      headX -= 0.12;
      pitch += 0.008;
      tailCurl = Math.max(tailCurl, 0.95);
      eyeSquint *= 0.78;
      sy += 0.006 * Math.sin(time * 1.5 + this.phase);
      headY += Math.sin(time * 0.45 + this.phase) * 0.1;
    } else if (state === 'defeat' || state === 'dead') {
      // 侧躺倒下：整体绕 Z 轴翻过去，身体抬高到地面以上，四肢自然松开。
      roll = 1.36 + Math.sin(time * 0.9 + this.phase) * 0.012;
      pitch = 0;
      bodyYaw = -0.12;
      crouch = 0;
      bodyLift = 0.26;
      xJitter = 0.26;
      headX = 0.12;
      headY = 0.22;
      headZ = 0.06;
      earFlat = 0.82;
      eyeSquint = 0.14;
      mouthOpen = 0;
      bob = 0;
      tailLash = 0;
      tailCurl = 0;
      puffTarget = 0;
    }

    // ---------- 破防、哈气、受击 ----------
    if (broken && state !== 'dead' && state !== 'defeat') {
      headZ += 0.05;
      earFlat = Math.max(earFlat, 0.68);
      eyeSquint *= 0.78;
      roll += Math.sin(time * 2.3 + this.phase) * 0.018;
    }

    if (this.hissTime > 0 && state !== 'dead' && state !== 'defeat') {
      const k = Math.min(1, (0.55 - this.hissTime) / 0.05) * Math.min(1, this.hissTime / 0.14);
      mouthOpen = Math.max(mouthOpen, 0.95 * k);
      earFlat = Math.max(earFlat, 0.95 * k);
      puffTarget = Math.max(puffTarget, k);
      tailLash = Math.max(tailLash, k);
      tailCurl = Math.min(tailCurl, 1 - k);
      headX += 0.07 * k;
      sy += 0.012 * k;
      xJitter += Math.sin(time * 55) * 0.008 * k;
    }
    this.hissTime = Math.max(0, this.hissTime - step);

    this.flinch = Math.max(0, this.flinch - step * 3.8);
    if (this.flinch > 0 && state !== 'dead' && state !== 'defeat') {
      pitch -= 0.07 * this.flinch;
      roll += Math.sin(time * 35 + this.phase) * 0.045 * this.flinch;
      headX += 0.045 * this.flinch;
      earFlat = Math.max(earFlat, 0.25 * this.flinch);
    }

    // 战斗姿态：全程压低重心贴地；待机时再多一点点观察和尾巴的小动作
    if (battle && state !== 'dead' && state !== 'defeat') {
      crouch += 0.085;
      pitch += 0.012;
      if (state === 'idle') {
        crouch += 0.03;
        pitch += 0.01;
        headX += 0.025;
        headY += Math.sin(time * 0.7 + this.phase) * 0.04;
        earFlat = Math.max(earFlat, 0.14);
        tailLash = Math.max(tailLash, 0.16);
      }
    }

    if (moving) {
      bob += Math.abs(Math.sin(this.runPhase * 2)) * 0.018 * Math.min(1, stride);
    }

    // ---------- 尾巴：多关节自然摆动 ----------
    const tailCount = this.tailJoints.length;
    const tailLift = [0.72, 0.12, 0.1, 0.08, 0.06, 0.05];
    for (let i = 0; i < tailCount; i++) {
      const wave = Math.sin(time * 1.25 - i * 0.62 + this.phase * 1.4);
      let rx = tailLift[Math.min(i, tailLift.length - 1)] + wave * 0.018;
      let ry = wave * (0.12 + 0.025 * i) * (1 - 0.65 * tailCurl);
      if (battle && state !== 'dead' && state !== 'defeat') rx -= 0.22;
      if (state === 'fcharge' || state === 'attack' || state === 'frelease') rx += 0.04;
      if (tailCurl > 0.01) {
        rx = lerp(rx, i === 0 ? 0.24 : 0.07, tailCurl);
        ry = lerp(ry, -(0.58 + i * 0.22), tailCurl);
      }
      if (tailLash > 0.01) {
        const lw = Math.sin(time * 9.5 - i * 0.55 + this.phase);
        ry += lw * (0.1 + 0.035 * i) * tailLash;
        rx += Math.sin(time * 12 - i * 0.42) * 0.03 * tailLash;
      }
      this.tailJoints[i].rotation.x = damp(this.tailJoints[i].rotation.x, rx, 10, ds);
      this.tailJoints[i].rotation.y = damp(this.tailJoints[i].rotation.y, ry, 10, ds);
    }
    const tailScale = 1 + 0.14 * this.puffFactor;
    this.tailGroup.scale.x = damp(this.tailGroup.scale.x, tailScale, 8, ds);
    this.tailGroup.scale.y = damp(this.tailGroup.scale.y, 1 + 0.06 * this.puffFactor, 8, ds);
    this.tailGroup.scale.z = damp(this.tailGroup.scale.z, tailScale, 8, ds);

    // ---------- 吸气/炸毛 ----------
    this.puffFactor = damp(this.puffFactor, puffTarget, 14, ds);
    const puff = this.puffFactor;
    if (puff > 0.01) {
      sx += 0.055 * puff;
      sy += 0.018 * puff;
      sz += 0.02 * puff;
    }
    this.puffGroup.visible = puff > 0.015;
    this.puffGroup.scale.setScalar(Math.max(0.001, puff));

    // ---------- 四只腿：由身体下沉量推导弯膝，再叠加小跑/攻击 ----------
    const legS = [0, 0, 0, 0];
    const legK = [0, 0, 0, 0];
    const legZ = [0, 0, 0, 0];
    const c = clamp(crouch, -0.025, 0.2);
    for (let i = 0; i < 4; i++) {
      const leg = this.legs[i];
      const total = leg.L1 + leg.L2;
      const angle = Math.acos(clamp(1 - c / total, -1, 1));
      legS[i] = angle;
      legK[i] = -2 * angle;
      legZ[i] = leg.side * (leg.front ? 0.06 : 0.035);
    }
    if (moving && state !== 'defeat' && state !== 'dead') {
      const gaitMul = state === 'fcharge' ? 0.45 : state === 'dodge' ? 0.2 : 1;
      for (let i = 0; i < 4; i++) {
        const ph = this.runPhase + this.legs[i].phase;
        const sw = Math.sin(ph) * stride * gaitMul * (sprinting ? 0.95 : 0.62);
        legS[i] += -sw;
        legK[i] -= Math.max(0, Math.sin(ph + 0.85)) * stride * gaitMul * (sprinting ? 0.66 : 0.44);
      }
    }

    if (attackLift > 0.001) {
      const w = attackLift;
      legS[1] = lerp(legS[1], -0.92, w) - 0.28 * attackSwipe * w;
      legK[1] = lerp(legK[1], -1.42, w) + 0.72 * attackSwipe * w;
      legZ[1] += 0.33 * w - 0.95 * attackSwipe * w;
      legS[0] -= 0.08 * attackSwipe;
    }

    if (pounceExt > 0.001 || pouncePrep > 0.001) {
      const w = pounceExt;
      for (const i of [0, 1]) {
        legS[i] = lerp(legS[i], -0.95, w);
        legK[i] = lerp(legK[i], -0.35, w);
        legZ[i] += (i === 0 ? -1 : 1) * 0.1 * w;
        legS[i] -= 0.07 * pouncePrep;
      }
      for (const i of [2, 3]) {
        legK[i] -= 0.28 * pounceExt;
        legS[i] += 0.12 * pounceExt;
      }
    }

    if (groomW > 0.01) {
      const w = 0.58 * groomW;
      legS[1] = lerp(legS[1], -0.65, w);
      legK[1] = lerp(legK[1], -1.15, w);
      legZ[1] += 0.05 * w;
    }

    if (state === 'dodge') {
      const k = Math.sin(Math.min(1, clamp(age / RULES.dodge.lockMs, 0, 1)) * Math.PI);
      for (let i = 0; i < 4; i++) {
        legS[i] += 0.16 * k;
        legK[i] -= 0.32 * k;
      }
    }

    const lam = 17;
    for (let i = 0; i < 4; i++) {
      const leg = this.legs[i];
      leg.shoulder.rotation.x = damp(leg.shoulder.rotation.x, legS[i], lam, ds);
      leg.knee.rotation.x = damp(leg.knee.rotation.x, legK[i], lam, ds);
      leg.shoulder.rotation.z = damp(leg.shoulder.rotation.z, legZ[i], lam, ds);
    }

    // ---------- 头、耳、眼、嘴 ----------
    const lookScan = battle ? 0 : naturalIdle ? 1 : 0;
    if (lookScan) headY += Math.sin(time * 0.3 + this.phase * 1.3) * 0.035;
    headX += Math.sin(time * 1.75 + this.phase) * 0.006 * (1 - loafW);
    this.headPivot.rotation.x = damp(this.headPivot.rotation.x, headX, 14, ds);
    this.headPivot.rotation.y = damp(this.headPivot.rotation.y, headY, 14, ds);
    this.headPivot.rotation.z = damp(this.headPivot.rotation.z, headZ, 14, ds);

    const twitch = Math.sin(time * 4.7 + this.phase * 3.2) * 0.018 + Math.sin(time * 1.1 + this.phase) * 0.008;
    const earZ = 0.18 + 0.5 * earFlat + twitch * (1 - earFlat);
    const earX = -0.42 * earFlat;
    this.earL.rotation.z = damp(this.earL.rotation.z, earZ, 11, ds);
    this.earR.rotation.z = damp(this.earR.rotation.z, -earZ, 11, ds);
    this.earL.rotation.x = damp(this.earL.rotation.x, earX, 11, ds);
    this.earR.rotation.x = damp(this.earR.rotation.x, earX, 11, ds);

    const blinkWave = Math.pow(Math.max(0, Math.sin(time * 0.95 + this.blinkPhase)), 110);
    const eyeTargetY = Math.max(0.04, (1 - 0.93 * blinkWave) * eyeSquint);
    for (let i = 0; i < this.eyes.length; i++) {
      const eye = this.eyes[i];
      eye.scale.y = damp(eye.scale.y, eyeTargetY * this.eyeRestY[i], 30, ds);
    }
    this.mouthOpen.scale.y = damp(this.mouthOpen.scale.y, Math.max(0.001, mouthOpen * 0.13), 18, ds);
    this.mouthOpen.scale.x = damp(this.mouthOpen.scale.x, 0.066 + mouthOpen * 0.015, 18, ds);

    // ---------- 把目标值平滑地贴到全身 ----------
    this.visual.position.x = damp(this.visual.position.x, xJitter, 20, ds);
    this.visual.position.y = damp(this.visual.position.y, bob - crouch + bodyLift, 18, ds);
    this.visual.position.z = damp(this.visual.position.z, lunge, 18, ds);
    this.visual.rotation.x = damp(this.visual.rotation.x, pitch, 16, ds);
    this.visual.rotation.y = damp(this.visual.rotation.y, bodyYaw, 16, ds);
    this.visual.rotation.z = damp(this.visual.rotation.z, roll, 16, ds);
    this.visual.scale.x = damp(this.visual.scale.x, sx, 16, ds);
    this.visual.scale.y = damp(this.visual.scale.y, sy, 16, ds);
    this.visual.scale.z = damp(this.visual.scale.z, sz, 16, ds);

    // ---------- 绒毛壳层物理：呼吸、奔跑风阻、炸毛/治疗膨胀、受击抖毛 ----------
    this.furJolt = Math.max(0, this.furJolt - step * 4.2);
    if (this.furShells && this.furShells.length) {
      const speedK = clamp((moving ? stride : 0) + Math.abs(lunge) * 0.25, 0, 1);
      const puff = this.puffFactor;
      const jolt = this.furJolt;
      for (const s of this.furShells) {
        if (!s.mesh.visible) continue;
        const layerK = (s.layer + 1) / FUR_MAX_LAYERS;
        const breathe = Math.sin(time * 2.1 + this.phase + s.phase + s.layer * 0.8) * 0.0035;
        const wind = Math.sin(time * 11.5 + s.phase * 2 + s.layer * 0.7) * 0.012 * speedK * layerK;
        const fluff = puff * 0.03 * layerK + jolt * 0.045 * layerK;
        s.mesh.scale.setScalar(s.baseScale + breathe + wind + fluff);
      }
    }
  }

  playHit(strength = 1) {
    this.flinch = Math.min(1.3, this.flinch + 0.8 * strength);
    this.furJolt = Math.min(1.2, this.furJolt + 0.75 * strength);
  }

  playHiss() {
    this.hissTime = 0.55;
    this.furJolt = Math.min(1.1, this.furJolt + 0.4);
  }
}

/**
 * 人机训练里的木偶：一只绑在木桩上的稻草练习靶。
 */
export class DummyModel {
  constructor(options = {}) {
    this.baseScale = options.scale ?? 0.82;
    this.root = new THREE.Group();
    this.root.name = 'training-dummy';
    this.visual = new THREE.Group();
    this.root.add(this.visual);
    this.root.scale.setScalar(this.baseScale);
    this.wobble = 0;
    this.phase = Math.random() * 6;
    this._build();
  }

  _build() {
    const wood = makePlushMaterial('#a77950', { sheen: 0.2, roughness: 0.95 });
    const woodDark = makePlushMaterial('#765237', { sheen: 0.15, roughness: 0.95 });
    const sack = makePlushMaterial('#dfc393', { roughness: 0.98 });
    const straw = makePlushMaterial('#f3d37d', { roughness: 0.95 });
    const rope = makePlushMaterial('#b58e55', { roughness: 1 });
    const faceMat = new THREE.MeshBasicMaterial({ color: '#5c402c' });
    const red = makePlushMaterial('#e35b63', { sheen: 0.4 });
    const s = shared();

    // 底座
    addMesh(this.visual, new THREE.CylinderGeometry(0.42, 0.52, 0.15, 20), woodDark, [0, 0.075, 0]);
    addMesh(this.visual, new THREE.CylinderGeometry(0.34, 0.42, 0.1, 20), wood, [0, 0.2, 0]);
    // 木桩
    addMesh(this.visual, new THREE.CylinderGeometry(0.095, 0.12, 1.38, 14), wood, [0, 0.92, 0]);
    // 横杆手臂
    addMesh(this.visual, new THREE.CylinderGeometry(0.07, 0.07, 1.25, 12), wood, [0, 1.13, 0], 1, [0, 0, Math.PI / 2]);
    addMesh(this.visual, s.sphere, woodDark, [-0.64, 1.13, 0], [0.1, 0.1, 0.1]);
    addMesh(this.visual, s.sphere, woodDark, [0.64, 1.13, 0], [0.1, 0.1, 0.1]);
    // 稻草手臂
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        addMesh(this.visual, s.cone, straw, [sign * 0.66, 1.06 + i * 0.03, 0.03 * i], [0.055, 0.2, 0.055], [0, 0, sign * (0.75 + i * 0.15)]);
      }
    }
    // 麻袋身体
    addMesh(this.visual, s.sphere, sack, [0, 1.38, 0], [0.37, 0.38, 0.29]);
    addMesh(this.visual, s.sphere, sack, [0, 1.72, 0.0], [0.29, 0.3, 0.26]);
    // 靶心
    addMesh(this.visual, new THREE.CircleGeometry(0.17, 32), new THREE.MeshBasicMaterial({ color: '#fff5df' }), [0, 1.4, 0.295]);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.105, 0.145, 32), new THREE.MeshBasicMaterial({ color: '#d94c55' }));
    ring.position.set(0, 1.4, 0.302);
    this.visual.add(ring);
    addMesh(this.visual, new THREE.CircleGeometry(0.048, 24), new THREE.MeshBasicMaterial({ color: '#d94c55' }), [0, 1.4, 0.304]);
    // 绳结
    for (const y of [1.12, 1.2]) {
      const tor = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.035, 8, 32), rope);
      tor.position.set(0, y, 0);
      tor.rotation.x = Math.PI / 2;
      tor.scale.z = 0.8;
      this.visual.add(tor);
    }
    // 铆钉纽扣眼
    for (const sign of [-1, 1]) {
      addMesh(this.visual, s.sphereLo, faceMat, [sign * 0.105, 1.77, 0.24], [0.04, 0.048, 0.025]);
      addMesh(this.visual, s.sphereLo, new THREE.MeshBasicMaterial({ color: '#fff2d8' }), [sign * 0.105 - 0.012, 1.79, 0.263], [0.011, 0.011, 0.006]);
    }
    addMesh(this.visual, s.sphereLo, faceMat, [0, 1.67, 0.25], [0.09, 0.018, 0.014]);
    // 缝线嘴
    const lineMat = new THREE.LineBasicMaterial({ color: '#5c402c', transparent: true, opacity: 0.7 });
    const pts = [];
    for (let i = 0; i < 4; i++) {
      const x = -0.15 + i * 0.1;
      pts.push(new THREE.Vector3(x, 1.68, 0.255), new THREE.Vector3(x + 0.05, 1.63, 0.255));
    }
    this.visual.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
    // 头顶稻草
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      addMesh(this.visual, s.cone, straw, [Math.sin(a) * 0.1, 2.01 + (i % 2) * 0.02, Math.cos(a) * 0.1], [0.055, 0.2, 0.055], [Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55]);
    }
    // 小蝴蝶结
    addMesh(this.visual, s.sphere, red, [-0.09, 1.96, 0.18], [0.08, 0.05, 0.05], [0, 0, 0.4]);
    addMesh(this.visual, s.sphere, red, [0.09, 1.96, 0.18], [0.08, 0.05, 0.05], [0, 0, -0.4]);
    addMesh(this.visual, s.sphere, red, [0, 1.96, 0.2], [0.04, 0.04, 0.04]);
  }

  animate(time, dt) {
    this.wobble = Math.max(0, this.wobble - dt * 2.8);
    this.visual.rotation.z = Math.sin(time * 2.1) * 0.012 + Math.sin(time * 25) * 0.085 * this.wobble;
    this.visual.rotation.x = Math.cos(time * 1.7) * 0.01 + Math.sin(time * 21) * 0.04 * this.wobble;
    this.visual.position.y = Math.sin(time * 1.6 + this.phase) * 0.005;
  }

  playHit(strength = 1) {
    this.wobble = Math.min(1.2, this.wobble + 0.75 * strength);
  }
}
