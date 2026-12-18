/**
 * 哈基米 — 客户端与服务端共用的配置和平衡数值。
 * 所有时间单位均为毫秒，距离单位均为米（逻辑坐标）。
 */

export const ARENA = {
  halfW: 12.4,
  halfD: 8.4,
  playerRadius: 0.62,
  minSeparation: 1.15,
};

export const CAT_IDS = ['cow', 'orange', 'siamese', 'tabby', 'ragdoll'];

export const SKIN_IDS = ['none', 'croc', 'dino', 'clown'];

export const CATS = {
  cow: {
    id: 'cow',
    name: '奶牛猫',
    english: 'COW CAT',
    color: '#3f4752',
    accent: '#f4b54a',
    passiveName: '猫咪神经病',
    passiveDesc: '移动速度 +12%，闪避距离 +25%。嘴上说着不要，身体已经冲出去了。',
    story: '奶牛猫从小就精力过剩，黑白花纹像是把永远用不完的电力穿在了身上。别的猫还在打盹，它已经绕着院子跑了三十圈。江湖人称“猫咪神经病”，但它坚称自己只是比较热爱生活。',
    moveMult: 1.12,
    dodgeMult: 1.25,
    hpMult: 1,
    attackMult: 1,
    healMult: 1,
    hissDurationMult: 1,
    hissRadiusMult: 1,
  },
  orange: {
    id: 'orange',
    name: '橘猫',
    english: 'ORANGE CAT',
    color: '#f39a36',
    accent: '#ffe0a3',
    passiveName: '大局为重',
    passiveDesc: '最大血量 +30%。吃进去的每一口饭，都化作了抗揍的底气。',
    story: '橘猫的名言是“吃饱了才有力气打架”。它把整条街的猫粮都记在心上，也把每一份重量都长在了身上。虽然看起来圆滚滚的，但到了关键时刻，它永远是最稳得住局面的那一个——毕竟，大局为重。',
    moveMult: 1,
    dodgeMult: 1,
    hpMult: 1.3,
    attackMult: 1,
    healMult: 1,
    hissDurationMult: 1,
    hissRadiusMult: 1,
  },
  siamese: {
    id: 'siamese',
    name: '暹罗猫',
    english: 'SIAMESE',
    color: '#ece2ce',
    accent: '#6d503f',
    passiveName: '我是女仆',
    passiveDesc: '回血量 +35%。一杯热茶，一块小饼干，伤口就不疼了。',
    story: '暹罗猫总是把毛发梳得一丝不苟，说话轻声细语，像一位尽职的小女仆。它相信温柔的照顾也是一种力量：当别人忙着挥爪子时，它已经在角落里泡好了茶，顺便把血条也照顾得妥妥帖帖。',
    moveMult: 1,
    dodgeMult: 1,
    hpMult: 1,
    attackMult: 1,
    healMult: 1.35,
    hissDurationMult: 1,
    hissRadiusMult: 1,
  },
  tabby: {
    id: 'tabby',
    name: '狸花猫',
    english: 'TABBY',
    color: '#9b7a4f',
    accent: '#4e3b28',
    passiveName: '杀手来了',
    passiveDesc: '攻击伤害 +18%。当它眯起眼睛，猎物就该开始紧张了。',
    story: '狸花猫是雨巷里最神秘的行者，脚步轻得像一阵风。没人知道它从哪里来，只知道每当那对琥珀色眼睛在暗处亮起，整条街的老鼠都会集体搬家。“杀手来了”——这句话，是邻居们给它取的外号，也是最高的敬意。',
    moveMult: 1,
    dodgeMult: 1,
    hpMult: 1,
    attackMult: 1.18,
    healMult: 1,
    hissDurationMult: 1,
    hissRadiusMult: 1,
  },
  ragdoll: {
    id: 'ragdoll',
    name: '布偶猫',
    english: 'RAGDOLL',
    color: '#f4f0ea',
    accent: '#8a7c91',
    passiveName: '美少女驾到',
    passiveDesc: '嘲讽（E）的持续时间 +35%，范围 +25%。没有人能拒绝它的登场。',
    story: '布偶猫天生就是舞台的中心。它迈着优雅的步子走进霓虹灯下的街心，蓝宝石一样的眼睛扫过全场，连雨都忍不住停下来鼓掌。“美少女驾到”——只要它一开口，再凶的对手也会忍不住多看两眼，然后被嘲讽得明明白白。',
    moveMult: 1,
    dodgeMult: 1,
    hpMult: 1,
    attackMult: 1,
    healMult: 1,
    hissDurationMult: 1.35,
    hissRadiusMult: 1.25,
  },
};

export const SKINS = {
  none: {
    id: 'none',
    name: '原皮',
    desc: '天然毛色，刚晒过太阳的蓬松味道。',
    emoji: '🐾',
  },
  croc: {
    id: 'croc',
    name: '鳄鱼玩偶服',
    desc: '把嘴巴张得大大的，虽然里面装着一只猫。',
    emoji: '🐊',
  },
  dino: {
    id: 'dino',
    name: '恐龙玩偶服',
    desc: '背上一排小骨板，走起路来一抖一抖的。',
    emoji: '🦖',
  },
  clown: {
    id: 'clown',
    name: '小丑玩偶服',
    desc: '红鼻子、花领结，再严肃的对局也忍不住想笑。',
    emoji: '🤡',
  },
};

/**
 * 基础规则。角色被动会在创建战斗单位时乘到对应属性上。
 */
export const RULES = {
  qiMax: 100,
  hpBase: 100,

  moveSpeed: 4.9,
  arenaHalfW: ARENA.halfW,
  arenaHalfD: ARENA.halfD,

  sprint: {
    costPerSec: 13,
    speedMult: 1.5,
  },

  normal: {
    startupMs: 300,
    recoveryMs: 260,
    radius: 2.55,
    damage: 12,
    qiGain: 6,
    slowMult: 0.72,
  },

  charged: {
    maxChargeMs: 1500,
    startupMs: 250,
    recoveryMs: 360,
    radius: 3.4,
    halfAngleRad: (120 * Math.PI) / 180 / 2,
    minDamage: 10,
    maxDamage: 30,
    cost: 24,
    slowMult: 0.42,
    qiGain: 7,
  },

  guard: {
    windowMs: 280,
    cooldownMs: 560,
    slowMult: 0.8,
  },

  dodge: {
    cost: 18,
    distance: 3.25,
    iframeMs: 240,
    lockMs: 150,
    cooldownMs: 520,
  },

  hiss: {
    cost: 24,
    radius: 3.2,
    durationMs: 3000,
    cooldownMs: 4200,
    bonusMult: 1.55,
  },

  heal: {
    cost: 30,
    durationMs: 3000,
    heal: 32,
    cooldownMs: 9000,
  },

  perfectGuard: {
    qiGain: 24,
  },

  hitQiGain: 6,
  hurtQiGain: 4,

  selectMs: 30000,
  countdownMs: 3000,

  bodyRadius: 0.62,

  rematchMs: 1200, // 结算后多久可以操作（纯客户端展示用）
};

export const KEY_HINTS = [
  { key: '左键', label: '挠击' },
  { key: '右键', label: '格挡' },
  { key: '空格', label: '闪避' },
  { key: 'Shift', label: '冲刺' },
  { key: 'E', label: '哈气' },
  { key: 'F', label: '蓄力' },
  { key: 'Q', label: '回血' },
];

/** 方便客户端做插值/动画的默认值构建。 */
export function getCat(id) {
  return CATS[id] || CATS.cow;
}

export function getSkin(id) {
  return SKINS[id] || SKINS.none;
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function normalizeAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}
