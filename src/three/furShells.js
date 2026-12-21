import * as THREE from 'three';

/**
 * 轻量级猫毛壳层（Fur Shells）：
 * 在毛绒网格外侧叠加 3 层带纤维 alpha 噪声的壳层，形成毛茸茸的轮廓与受光绒毛感。
 * 共享全局纤维纹理，按画质档位控制可见层数（3 / 2 / 0），不增加几何体数量。
 */

const SHELL_THICKNESS = 0.03;
export const FUR_MAX_LAYERS = 3;
let strandMaps = null;
let seed = 20261221;
let softwareEnv = null;

/** 检测当前 WebGL 是否软件渲染（无头 SwiftShader / llvmpipe），用于自动关闭高成本壳层。 */
export function isSoftwareGL() {
  if (softwareEnv !== null) return softwareEnv;
  try {
    const cv = document.createElement('canvas');
    const gl = cv.getContext('webgl2') || cv.getContext('webgl');
    if (!gl) {
      softwareEnv = true;
      return softwareEnv;
    }
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const name = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) || '');
    softwareEnv = /swiftshader|llvmpipe|software|basic render/i.test(name);
    gl.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    softwareEnv = false;
  }
  return softwareEnv;
}

function rand() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

function buildStrandMaps() {
  if (strandMaps) return strandMaps;
  strandMaps = [];
  const sizes = [256, 256, 192];
  const counts = [1500, 1050, 620];
  for (let layer = 0; layer < FUR_MAX_LAYERS; layer++) {
    const size = sizes[layer];
    const cv = document.createElement('canvas');
    cv.width = cv.height = size;
    const ctx = cv.getContext('2d');
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, size, size);
    ctx.lineCap = 'round';
    for (let i = 0; i < counts[layer]; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = (4 + rand() * 11) * (size / 256);
      const ang = (rand() - 0.5) * 1.35 + Math.PI * 0.5;
      const dx = Math.cos(ang) * len;
      const dy = Math.sin(ang) * len;
      const g = 150 + Math.floor(rand() * 105);
      ctx.strokeStyle = `rgb(${g},${g},${g})`;
      ctx.lineWidth = 0.7 + rand() * 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.quadraticCurveTo(x + dx * 0.45 + (rand() - 0.5) * 3, y + dy * 0.5, x + dx, y + dy);
      ctx.stroke();
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.name = `fur-strand-${layer}`;
    strandMaps.push(tex);
  }
  return strandMaps;
}

const matCache = new WeakMap();

function shellMaterialFor(base, layer) {
  let list = matCache.get(base);
  if (!list) {
    list = [];
    matCache.set(base, list);
  }
  if (list[layer]) return list[layer];
  const maps = buildStrandMaps();
  const mat = new THREE.MeshPhysicalMaterial({
    color: base.color ? base.color.clone() : new THREE.Color('#ffffff'),
    map: base.map || null,
    alphaMap: maps[layer],
    alphaTest: 0.16 + layer * 0.14,
    roughness: Math.min(1, (base.roughness ?? 0.9) + 0.04),
    metalness: 0,
    sheen: Math.max(0.6, (base.sheen ?? 0.5) * 1.15),
    sheenColor: base.sheenColor ? base.sheenColor.clone() : new THREE.Color('#fff4df'),
    sheenRoughness: 0.52,
    clearcoat: 0,
    envMapIntensity: base.envMapIntensity ?? 0.6,
    side: THREE.FrontSide,
  });
  mat.name = `${base.name || 'fur'}-shell-${layer}`;
  mat.userData.isFurShell = true;
  list[layer] = mat;
  return mat;
}

/**
 * 给 root 下符合条件的大块毛绒网格挂上绒毛壳层。
 * 返回壳层描述数组 [{ mesh, layer, baseScale, phase }]，由 CatModel 做风动/受击抖动。
 */
export function attachFurShells(root, options = {}) {
  const layers = options.layers ?? FUR_MAX_LAYERS;
  const minSize = options.minSize ?? 0.26;
  const shells = [];
  const targets = [];
  root.traverse((o) => {
    if (!o.isMesh || !o.geometry || o.userData?.noFur || o.userData?.isFurShell) return;
    const mat = o.material;
    if (!mat || Array.isArray(mat) || !mat.isMeshPhysicalMaterial) return;
    if ((mat.clearcoat || 0) > 0.02) return;
    if ((mat.sheen || 0) < 0.24) return;
    if (mat.transparent) return;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const bs = o.geometry.boundingSphere;
    if (!bs) return;
    const s = o.scale;
    const worldSize = bs.radius * Math.max(Math.abs(s.x), Math.abs(s.y), Math.abs(s.z)) * 2;
    if (worldSize < minSize) return;
    targets.push(o);
  });

  const soft = isSoftwareGL();
  for (const mesh of targets) {
    for (let layer = 0; layer < layers; layer++) {
      const shell = new THREE.Mesh(mesh.geometry, shellMaterialFor(mesh.material, layer));
      const baseScale = 1 + SHELL_THICKNESS * (layer + 1);
      shell.scale.setScalar(baseScale);
      shell.visible = !soft;
      shell.castShadow = false;
      shell.receiveShadow = false;
      shell.frustumCulled = false;
      shell.renderOrder = 1 + layer;
      shell.userData.isFurShell = true;
      shell.userData.noFur = true;
      shell.raycast = () => {};
      mesh.add(shell);
      shells.push({
        mesh: shell,
        layer,
        baseScale,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }
  root.userData.furShells = shells;
  return shells;
}

/** 设置壳层可见层数（0–3）。 */
export function setFurShellLayers(shells, layers) {
  if (!shells) return;
  for (const s of shells) s.mesh.visible = s.layer < layers;
}