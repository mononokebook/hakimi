/**
 * 服务端权威模拟的规则级自动化测试（不依赖浏览器）。
 */
import assert from 'node:assert/strict';
import {
  makeFightersForRoom,
  startBattleSimulation,
  stepBattle,
  handleAction,
  setFighterInput,
  resetTraining,
} from '../server/sim.mjs';
import { RULES, CAT_IDS } from '../shared/gameConfig.js';

let passed = 0;
function test(name, fn) {
  try {
    fn();
    passed += 1;
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}`);
    console.error(err);
    process.exitCode = 1;
  }
}

function fresh(mode = 'online', cat0 = 'cow', cat1 = 'orange') {
  const room = {
    mode,
    code: mode === 'online' ? '1234' : null,
    phase: 'playing',
    phaseEndAt: 0,
    events: [],
    fighters: null,
    winnerSlot: null,
    rematchVotes: mode === 'online' ? [false, false] : null,
  };
  room.slots =
    mode === 'training'
      ? [{ slot: 0, cat: cat0, skin: 'none' }]
      : [
          { slot: 0, cat: cat0, skin: 'none' },
          { slot: 1, cat: cat1, skin: 'none' },
        ];
  room.fighters = makeFightersForRoom(room, 1000);
  const [a, b] = room.fighters;
  a.x = 0;
  a.z = -1;
  a.yaw = 0;
  if (b) {
    b.x = 0;
    b.z = 1;
    b.yaw = Math.PI;
  }
  startBattleSimulation(room, 1000);
  room.phase = 'playing';
  room.events = [];
  a.qi = 50;
  if (b) b.qi = 50;
  return room;
}

function step(room, t) {
  stepBattle(room, t);
}

function types(room) {
  return room.events.map((e) => e.type);
}

test('普通攻击：300ms 前摇命中，伤害与哈气增长正确', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  const t = 2000;
  assert.equal(handleAction(room, 0, 'attack', t), true);
  assert.equal(a.state, 'attack');
  assert.ok(types(room).includes('attackStart'), '普通攻击应发出 attackStart 事件（用来播放猫咪攻击叫声）');
  step(room, t + 250);
  assert.equal(b.hp, 130, '前摇内不应命中');
  step(room, t + 320);
  assert.equal(b.hp, 118);
  assert.equal(a.qi, 56);
  assert.equal(b.qi, 54);
  assert.ok(types(room).includes('hit'));
  step(room, t + 700);
  assert.equal(a.state, 'idle');
});

test('攻击范围锁定：在半径内命中、在半径外落空', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  b.x = 2.7; // 半径 2.55 之外
  b.z = -1;
  handleAction(room, 0, 'attack', 2000);
  step(room, 2320);
  assert.equal(b.hp, 130);
  room.fighters[1].x = 2.4;
  room.fighters[1].z = -1;
  step(room, 3000);
  handleAction(room, 0, 'attack', 3000);
  step(room, 3330);
  assert.equal(b.hp, 118);
});

test('完美防御：不扣血、增加大量哈气值，只看窗口时机不看朝向', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  a.yaw = 0;
  b.x = 1.9; // 在防御方侧前方，依然能完美防御
  b.z = -1.0;
  a.z = -1.4;
  // a 面朝 +Z，b 在 a 的右侧；普攻锁定不看向量
  const t = 5000;
  handleAction(room, 0, 'attack', t); // 命中时间 5300
  handleAction(room, 1, 'guard', t + 280); // 窗口 5280..5560
  const before = b.qi;
  step(room, t + 310);
  assert.equal(b.hp, 130, '完美防御不应扣血');
  assert.equal(b.qi, before + RULES.perfectGuard.qiGain);
  assert.ok(types(room).includes('perfectDefense'));
  assert.ok(!types(room).includes('hit'));
});

test('没防住：窗口过早时仍然扣血', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  const t = 5000;
  handleAction(room, 0, 'attack', t);
  handleAction(room, 1, 'guard', t + 20); // 窗口 5020..5300 前结束
  step(room, t + 330);
  assert.equal(b.hp, 118);
  assert.ok(types(room).includes('hit'));
});

test('E 哈气：打断蓄力/回血、破防、下一击增伤并消耗破防', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  const t = 5000;
  handleAction(room, 1, 'heal', t);
  assert.equal(b.state, 'heal');
  step(room, t + 100);
  handleAction(room, 0, 'hiss', t + 120);
  assert.equal(b.state, 'idle', '哈气应打断回血');
  assert.ok(b.brokenUntil > t);
  assert.ok(types(room).includes('healInterrupted'));
  // 取消状态后立刻测试下一击加成
  handleAction(room, 0, 'attack', t + 500);
  const hpBefore = b.hp;
  step(room, t + 840);
  const dmg = hpBefore - b.hp;
  assert.ok(Math.abs(dmg - 12 * RULES.hiss.bonusMult) < 0.11, `破防重击伤害 ${dmg}`);
  assert.equal(b.brokenUntil, 0, '破防在下一次命中后消耗');
});

test('哈气也能打断 F 蓄力并使其作废', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  handleAction(room, 0, 'charge', 5000);
  assert.equal(a.state, 'fcharge');
  step(room, 5300);
  handleAction(room, 1, 'hiss', 5320);
  assert.equal(a.state, 'idle');
  assert.ok(types(room).includes('chargeInterrupted'));
  assert.ok(!types(room).includes('chargeRelease'));
});

test('F 蓄力：左键按时机释放，伤害随蓄力增长；1.5s 自动释放', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  handleAction(room, 0, 'charge', 5000);
  assert.equal(a.qi, 50 - RULES.charged.cost);
  step(room, 5500);
  assert.equal(a.state, 'fcharge');
  handleAction(room, 0, 'attack', 5500);
  assert.equal(a.state, 'frelease');
  const rel = room.events.find((e) => e.type === 'chargeRelease');
  assert.ok(rel && Math.abs(rel.ratio - 1 / 3) < 0.01);
  step(room, 5500 + 260);
  const expected = RULES.charged.minDamage + (RULES.charged.maxDamage - RULES.charged.minDamage) * (500 / 1500);
  assert.ok(Math.abs(130 - b.hp - expected) < 0.15, `蓄力伤害 ${130 - b.hp} / ${expected}`);
  // 自动释放
  const room2 = fresh();
  const [a2, b2] = room2.fighters;
  handleAction(room2, 0, 'charge', 5000);
  step(room2, 5000 + RULES.charged.maxChargeMs + 1);
  assert.equal(a2.state, 'frelease');
  step(room2, 5000 + RULES.charged.maxChargeMs + 1 + RULES.charged.startupMs);
  assert.ok(b2.hp < 130);
});

test('F 扇形范围：背后的目标不在扇形内', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  b.x = 0;
  b.z = -2.4; // 在施放者背后
  handleAction(room, 0, 'charge', 5000);
  step(room, 6501);
  step(room, 6501 + 260);
  assert.equal(b.hp, 130);
});

test('F 蓄力途中被任意普攻命中会打断', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  handleAction(room, 0, 'charge', 5000);
  handleAction(room, 1, 'attack', 5050); // 命中 5350，早于 6500
  step(room, 5380);
  assert.equal(a.state, 'idle');
  assert.ok(types(room).includes('chargeInterrupted'));
  assert.ok(!types(room).includes('chargeRelease'));
  assert.ok(a.hp < 130);
});

test('普通攻击不会打断 Q 回血；回血在 3 秒内缓慢生效', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  a.hp = 50;
  handleAction(room, 0, 'heal', 5000);
  assert.equal(a.state, 'heal');
  assert.equal(a.qi, 50 - RULES.heal.cost);
  handleAction(room, 1, 'attack', 5050);
  step(room, 5400);
  assert.equal(a.state, 'heal', '普攻不应打断回血');
  assert.ok(a.hp < 50 + RULES.heal.heal);
  const before = a.hp;
  step(room, 5000 + RULES.heal.durationMs + 10);
  assert.equal(a.state, 'idle');
  assert.ok(a.hp > before);
  assert.ok(Math.abs(a.hp - (50 - 12 + RULES.heal.heal)) < 0.3, `回血总量 ${a.hp}`);
});

test('空格闪避：消耗哈气、向移动方向位移、短暂无敌', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  setFighterInput(a, { x: 0, z: 1, yaw: 0 }, 5000);
  handleAction(room, 1, 'attack', 4800); // 命中 5100，恰好在闪避无敌帧内
  handleAction(room, 0, 'dodge', 5000);
  assert.equal(a.qi, 50 - RULES.dodge.cost);
  assert.ok(a.z > -1 + 3.0);
  assert.ok(a.invulnUntil > 5000);
  step(room, 5120);
  assert.equal(a.hp, 100);
  assert.ok(types(room).includes('evaded'));
});

test('破防期间无法完美防御', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  handleAction(room, 0, 'hiss', 5000);
  assert.ok(b.brokenUntil > 5000);
  handleAction(room, 1, 'guard', 5200);
  const hpBefore = b.hp;
  // b 的 guard 窗口为 5200..5480，但处于破防，攻击命中 5300 时无法完美防御
  handleAction(room, 0, 'attack', 5000);
  step(room, 5320);
  assert.ok(b.hp < hpBefore, '破防期间不能完美防御');
  assert.ok(!types(room).includes('perfectDefense'));
});

test('角色被动生效：橘猫血量、狸花攻击、布偶嘲讽范围/时间、暹罗回血', () => {
  const orange = fresh('online', 'cow', 'orange').fighters[1];
  assert.equal(orange.maxHp, 130);
  const tabbyRoom = fresh('online', 'tabby', 'cow');
  handleAction(tabbyRoom, 0, 'attack', 2000);
  step(tabbyRoom, 2320);
  assert.ok(Math.abs(tabbyRoom.fighters[1].hp - (100 - 12 * 1.18)) < 0.11);
  const ragRoom = fresh('online', 'ragdoll', 'cow');
  handleAction(ragRoom, 0, 'hiss', 5000);
  const ev = ragRoom.events.find((e) => e.type === 'hiss');
  assert.ok(ev.radius > RULES.hiss.radius * 1.2);
  assert.ok(ev.durationMs > RULES.hiss.durationMs * 1.3);
  const siRoom = fresh('online', 'siamese', 'cow');
  const si = siRoom.fighters[0];
  si.hp = 20;
  handleAction(siRoom, 0, 'heal', 5000);
  step(siRoom, 5000 + RULES.heal.durationMs + 10);
  assert.ok(Math.abs(si.hp - (20 + RULES.heal.heal * 1.35)) < 0.2);
});

test('一方血量归零后进入 ended 并产生胜者', () => {
  const room = fresh();
  const [a, b] = room.fighters;
  b.hp = 5;
  handleAction(room, 0, 'attack', 2000);
  step(room, 2320);
  assert.equal(room.phase, 'ended');
  assert.equal(room.winnerSlot, 0);
  assert.equal(b.state, 'dead');
  assert.ok(types(room).includes('matchEnd'));
});

test('人机训练：木偶无限血、重置会恢复双方与位置', () => {
  const room = fresh('training', 'tabby');
  const [a, b] = room.fighters;
  assert.equal(b.isDummy, true);
  assert.ok(b.maxHp > 100000);
  handleAction(room, 0, 'attack', 2000);
  step(room, 2320);
  assert.ok(b.hp < b.maxHp);
  assert.equal(room.phase, 'playing');
  a.x = 3;
  a.hp = 7;
  assert.equal(resetTraining(room, 2400), true);
  assert.equal(room.fighters[0].x, 0);
  assert.equal(room.fighters[0].hp, 100);
  assert.ok(room.fighters[1].hp > 100000);
});

test('所有五只猫都可以被创建，并且默认数值合法', () => {
  for (const cat of CAT_IDS) {
    const room = fresh('online', cat, 'cow');
    const f = room.fighters[0];
    assert.ok(f.maxHp >= 100);
    assert.ok(Number.isFinite(f.x) && Number.isFinite(f.z));
  }
});

console.log(`\n${passed} tests passed${process.exitCode ? ' (with failures)' : ''}`);
