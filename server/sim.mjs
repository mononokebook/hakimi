/**
 * 《哈基米》服务端权威战斗模拟。
 * 所有函数都直接修改 room / fighter 状态，并通过 room.events 追加需要广播的事件。
 */

import {
  ARENA,
  RULES,
  CATS,
  clamp,
  normalizeAngle,
} from '../shared/gameConfig.js';

const round1 = (v) => Math.round(v * 10) / 10;
const round2 = (v) => Math.round(v * 100) / 100;
const round3 = (v) => Math.round(v * 1000) / 1000;
const round4 = (v) => Math.round(v * 10000) / 10000;

function emit(room, event) {
  room.events.push(event);
}

export function forwardOf(yaw) {
  return { x: Math.sin(yaw), z: Math.cos(yaw) };
}

export function makeFighter({ slot, cat, skin, x, z, yaw, now, isDummy = false }) {
  const catData = CATS[cat] || CATS.cow;
  const maxHp = isDummy ? 999999 : Math.round(RULES.hpBase * catData.hpMult);
  const maxQi = isDummy ? 0 : RULES.qiMax;
  const dir = forwardOf(yaw);
  return {
    slot,
    isDummy,
    cat,
    skin,
    stats: {
      moveMult: catData.moveMult,
      dodgeMult: catData.dodgeMult,
      hpMult: catData.hpMult,
      attackMult: catData.attackMult,
      healMult: catData.healMult,
      hissDurationMult: catData.hissDurationMult,
      hissRadiusMult: catData.hissRadiusMult,
    },
    x,
    z,
    yaw,
    hp: maxHp,
    maxHp,
    qi: maxQi,
    maxQi,
    state: 'idle',
    stateStart: now,
    stateEnd: 0,
    attack: null,
    chargeStart: 0,
    healTotal: 0,
    healLastAt: now,
    brokenUntil: 0,
    invulnUntil: 0,
    nextAttackAt: 0,
    nextGuardAt: 0,
    nextDodgeAt: 0,
    nextHissAt: 0,
    nextHealAt: 0,
    input: { x: 0, z: 0, sprint: false, yaw },
    inputAt: now,
    lastMoveDir: dir,
    sprinting: false,
    hitCount: 0,
  };
}

export function makeFightersForRoom(room, now) {
  if (room.mode === 'training') {
    const s = room.slots[0];
    return [
      makeFighter({
        slot: 0,
        cat: s.cat,
        skin: s.skin,
        x: 0,
        z: -2.6,
        yaw: 0,
        now,
      }),
      makeFighter({
        slot: 1,
        cat: 'dummy',
        skin: 'none',
        x: 0,
        z: 2.55,
        yaw: Math.PI,
        now,
        isDummy: true,
      }),
    ];
  }
  const a = room.slots[0];
  const b = room.slots[1];
  return [
    makeFighter({
      slot: 0,
      cat: a.cat,
      skin: a.skin,
      x: 0,
      z: -3.4,
      yaw: 0,
      now,
    }),
    makeFighter({
      slot: 1,
      cat: b.cat,
      skin: b.skin,
      x: 0,
      z: 3.4,
      yaw: Math.PI,
      now,
    }),
  ];
}

export function setFighterInput(fighter, msg, now) {
  if (!fighter || fighter.isDummy || fighter.state === 'dead') return;
  const rawX = Number(msg.x);
  const rawZ = Number(msg.z);
  let x = Number.isFinite(rawX) ? rawX : 0;
  let z = Number.isFinite(rawZ) ? rawZ : 0;
  const len = Math.hypot(x, z);
  if (len > 1) {
    x /= len;
    z /= len;
  }
  const yaw = Number.isFinite(Number(msg.yaw))
    ? normalizeAngle(Number(msg.yaw))
    : fighter.yaw;
  fighter.input = {
    x,
    z,
    sprint: Boolean(msg.sprint),
    yaw,
  };
  fighter.inputAt = now;
  fighter.yaw = yaw;
  if (Math.hypot(x, z) > 0.05) {
    fighter.lastMoveDir = { x: x / Math.max(1e-6, Math.hypot(x, z)), z: z / Math.max(1e-6, Math.hypot(x, z)) };
  }
}

function toIdle(fighter, now) {
  fighter.state = 'idle';
  fighter.stateStart = now;
  fighter.stateEnd = 0;
  fighter.attack = null;
}

function cancelCharge(room, fighter, now, by) {
  if (fighter.state !== 'fcharge') return;
  toIdle(fighter, now);
  fighter.chargeStart = 0;
  emit(room, { type: 'chargeInterrupted', slot: fighter.slot, by });
}

function cancelHeal(room, fighter, now) {
  if (fighter.state !== 'heal') return;
  toIdle(fighter, now);
  fighter.healTotal = 0;
  emit(room, { type: 'healInterrupted', slot: fighter.slot, by: 'hiss' });
}

function startNormalAttack(room, fighter, now) {
  const cfg = RULES.normal;
  fighter.state = 'attack';
  fighter.stateStart = now;
  fighter.stateEnd = now + cfg.startupMs + cfg.recoveryMs;
  fighter.attack = {
    kind: 'normal',
    hitAt: now + cfg.startupMs,
    resolved: false,
    damage: cfg.damage,
    radius: cfg.radius,
    qiGain: cfg.qiGain,
    yaw: fighter.yaw,
  };
  fighter.nextAttackAt = fighter.stateEnd;
  emit(room, { type: 'attackStart', slot: fighter.slot, kind: 'normal' });
}

function releaseCharged(room, fighter, now, auto) {
  if (fighter.state !== 'fcharge') return;
  const cfg = RULES.charged;
  const ratio = clamp((now - fighter.chargeStart) / cfg.maxChargeMs, 0, 1);
  const damage = cfg.minDamage + (cfg.maxDamage - cfg.minDamage) * ratio;
  const hitAt = now + cfg.startupMs;
  fighter.state = 'frelease';
  fighter.stateStart = now;
  fighter.stateEnd = hitAt + cfg.recoveryMs;
  fighter.attack = {
    kind: 'charged',
    hitAt,
    resolved: false,
    damage,
    radius: cfg.radius,
    halfAngle: cfg.halfAngleRad,
    qiGain: cfg.qiGain,
    yaw: fighter.yaw,
  };
  fighter.nextAttackAt = fighter.stateEnd;
  fighter.chargeStart = 0;
  emit(room, {
    type: 'chargeRelease',
    slot: fighter.slot,
    ratio: round3(ratio),
    auto: Boolean(auto),
  });
}

export function handleAction(room, slot, action, now) {
  if (room.phase !== 'playing') return false;
  const fighter = room.fighters?.find((f) => f.slot === slot);
  if (!fighter || fighter.isDummy || fighter.state === 'dead' || fighter.hp <= 0) return false;

  if (action === 'attack') {
    if (fighter.state === 'fcharge') {
      releaseCharged(room, fighter, now, false);
      return true;
    }
    if (fighter.state !== 'idle' || now < fighter.nextAttackAt) return false;
    startNormalAttack(room, fighter, now);
    return true;
  }

  if (fighter.state !== 'idle') return false;

  if (action === 'charge') {
    if (now < fighter.nextAttackAt) return false;
    if (fighter.qi < RULES.charged.cost) return false;
    fighter.qi = Math.max(0, fighter.qi - RULES.charged.cost);
    fighter.state = 'fcharge';
    fighter.stateStart = now;
    fighter.stateEnd = now + RULES.charged.maxChargeMs;
    fighter.chargeStart = now;
    fighter.attack = null;
    emit(room, { type: 'chargeStart', slot: fighter.slot });
    return true;
  }

  if (action === 'guard') {
    if (now < fighter.nextGuardAt) return false;
    fighter.state = 'guard';
    fighter.stateStart = now;
    fighter.stateEnd = now + RULES.guard.windowMs;
    fighter.nextGuardAt = now + RULES.guard.cooldownMs;
    emit(room, { type: 'guardStart', slot: fighter.slot });
    return true;
  }

  if (action === 'dodge') {
    if (now < fighter.nextDodgeAt) return false;
    if (fighter.qi < RULES.dodge.cost) return false;
    fighter.qi = Math.max(0, fighter.qi - RULES.dodge.cost);
    let dx = fighter.input.x;
    let dz = fighter.input.z;
    let len = Math.hypot(dx, dz);
    if (len < 0.08) {
      dx = fighter.lastMoveDir.x;
      dz = fighter.lastMoveDir.z;
      len = Math.hypot(dx, dz) || 1;
    }
    dx /= len;
    dz /= len;
    const dist = RULES.dodge.distance * fighter.stats.dodgeMult;
    const fromX = fighter.x;
    const fromZ = fighter.z;
    const limX = ARENA.halfW - ARENA.playerRadius;
    const limZ = ARENA.halfD - ARENA.playerRadius;
    fighter.x = clamp(fighter.x + dx * dist, -limX, limX);
    fighter.z = clamp(fighter.z + dz * dist, -limZ, limZ);
    fighter.state = 'dodge';
    fighter.stateStart = now;
    fighter.stateEnd = now + RULES.dodge.lockMs;
    fighter.invulnUntil = now + RULES.dodge.iframeMs;
    fighter.nextDodgeAt = now + RULES.dodge.cooldownMs;
    emit(room, {
      type: 'dodge',
      slot: fighter.slot,
      fromX: round2(fromX),
      fromZ: round2(fromZ),
      toX: round2(fighter.x),
      toZ: round2(fighter.z),
    });
    return true;
  }

  if (action === 'hiss') {
    if (now < fighter.nextHissAt) return false;
    if (fighter.qi < RULES.hiss.cost) return false;
    fighter.qi = Math.max(0, fighter.qi - RULES.hiss.cost);
    fighter.nextHissAt = now + RULES.hiss.cooldownMs;
    fighter.nextAttackAt = fighter.nextAttackAt || 0;
    const radius = RULES.hiss.radius * fighter.stats.hissRadiusMult;
    const duration = RULES.hiss.durationMs * fighter.stats.hissDurationMult;
    const ev = {
      type: 'hiss',
      slot: fighter.slot,
      radius: round2(radius),
      durationMs: Math.round(duration),
      hit: false,
      target: null,
      missing: false,
    };
    emit(room, ev);
    for (const target of room.fighters) {
      if (target === fighter || target.state === 'dead' || target.hp <= 0) continue;
      const dist = Math.hypot(target.x - fighter.x, target.z - fighter.z);
      if (dist > radius) continue;
      if (target.invulnUntil > now) {
        ev.missing = true;
        continue;
      }
      applyBreak(room, fighter, target, now, duration);
      ev.hit = true;
      ev.target = target.slot;
    }
    return true;
  }

  if (action === 'heal') {
    if (now < fighter.nextHealAt) return false;
    if (fighter.qi < RULES.heal.cost) return false;
    fighter.qi = Math.max(0, fighter.qi - RULES.heal.cost);
    fighter.nextHealAt = now + RULES.heal.cooldownMs;
    const total = RULES.heal.heal * fighter.stats.healMult;
    fighter.state = 'heal';
    fighter.stateStart = now;
    fighter.stateEnd = now + RULES.heal.durationMs;
    fighter.healTotal = total;
    fighter.healLastAt = now;
    emit(room, { type: 'healStart', slot: fighter.slot, total: Math.round(total * 10) / 10 });
    return true;
  }

  return false;
}

function applyBreak(room, source, target, now, duration) {
  target.brokenUntil = Math.max(target.brokenUntil, now + duration);
  if (target.state === 'fcharge') cancelCharge(room, target, now, 'hiss');
  if (target.state === 'heal') cancelHeal(room, target, now);
  if (target.state === 'guard') toIdle(target, now);
}

function finishMatch(room, winnerSlot, now) {
  if (room.phase === 'ended') return;
  room.phase = 'ended';
  room.phaseEndAt = 0;
  room.winnerSlot = winnerSlot;
  room.rematchVotes = [false, false];
  if (room.fighters) {
    for (const f of room.fighters) {
      if (f.isDummy) continue;
      if (f.slot !== winnerSlot) {
        f.state = 'dead';
        f.stateStart = now;
        f.stateEnd = 0;
        f.attack = null;
      }
    }
  }
  emit(room, {
    type: 'matchEnd',
    winnerSlot,
    loserSlot: 1 - winnerSlot,
    now,
  });
}

function resolveAttack(room, attacker, now) {
  const atk = attacker.attack;
  if (!atk || atk.resolved) return;
  atk.resolved = true;

  for (const target of room.fighters) {
    if (target === attacker || target.state === 'dead' || target.hp <= 0) continue;
    const dx = target.x - attacker.x;
    const dz = target.z - attacker.z;
    const dist = Math.hypot(dx, dz);
    if (dist > atk.radius) continue;

    if (atk.kind === 'charged') {
      if (dist > 1e-4) {
        const dot = (dx * Math.sin(atk.yaw) + dz * Math.cos(atk.yaw)) / dist;
        if (dot < Math.cos(atk.halfAngle) - 1e-9) continue;
      }
    }

    if (target.invulnUntil > now) {
      emit(room, {
        type: 'evaded',
        attacker: attacker.slot,
        target: target.slot,
        kind: atk.kind,
      });
      continue;
    }

    // 完美防御：只吃窗口、不吃朝向；破防期间无法触发。
    if (
      !target.isDummy &&
      target.state === 'guard' &&
      now < target.stateEnd &&
      target.brokenUntil <= now
    ) {
      const gain = RULES.perfectGuard.qiGain;
      target.qi = Math.min(target.maxQi, target.qi + gain);
      emit(room, {
        type: 'perfectDefense',
        defender: target.slot,
        attacker: attacker.slot,
        qiGain: gain,
      });
      continue;
    }

    const wasBroken = target.brokenUntil > now;
    let damage = atk.damage * attacker.stats.attackMult;
    if (wasBroken) damage *= RULES.hiss.bonusMult;
    damage = Math.max(1, Math.round(damage * 10) / 10);

    target.hp = Math.max(0, target.hp - damage);
    target.hitCount += 1;
    if (wasBroken) target.brokenUntil = 0;

    const gain = atk.qiGain ?? RULES.hitQiGain;
    attacker.qi = Math.min(attacker.maxQi, attacker.qi + gain);
    if (!target.isDummy) {
      target.qi = Math.min(target.maxQi, target.qi + RULES.hurtQiGain);
    }

    emit(room, {
      type: 'hit',
      attacker: attacker.slot,
      target: target.slot,
      damage,
      boosted: wasBroken,
      kind: atk.kind,
      hp: round1(target.hp),
    });

    if (target.state === 'fcharge') {
      cancelCharge(room, target, now, 'hit');
    }

    if (!target.isDummy && target.hp <= 0) {
      target.state = 'dead';
      target.stateStart = now;
      target.stateEnd = 0;
      target.attack = null;
      finishMatch(room, attacker.slot, now);
      return;
    }
  }
}

function advanceFighter(room, fighter, now) {
  if (fighter.isDummy || fighter.state === 'dead') return;

  if (fighter.state === 'heal') {
    const until = Math.min(now, fighter.stateEnd);
    if (until > fighter.healLastAt) {
      const total = fighter.healTotal || 0;
      const amount = (total / RULES.heal.durationMs) * (until - fighter.healLastAt);
      fighter.hp = Math.min(fighter.maxHp, fighter.hp + amount);
      fighter.healLastAt = until;
    }
    if (now >= fighter.stateEnd) {
      const remaining = fighter.hp < fighter.maxHp ? 0 : 0; // 持续治疗已经按时间精确结算
      void remaining;
      toIdle(fighter, now);
      fighter.healTotal = 0;
      emit(room, { type: 'healEnd', slot: fighter.slot });
    }
  }

  if (fighter.state === 'fcharge' && now >= fighter.stateEnd) {
    releaseCharged(room, fighter, now, true);
  }

  if (fighter.state === 'attack' || fighter.state === 'frelease') {
    if (fighter.attack && !fighter.attack.resolved && now >= fighter.attack.hitAt) {
      resolveAttack(room, fighter, now);
    }
    if (room.phase !== 'playing') return;
    if ((fighter.state === 'attack' || fighter.state === 'frelease') && now >= fighter.stateEnd) {
      toIdle(fighter, now);
    }
  }

  if (fighter.state === 'guard' && now >= fighter.stateEnd) {
    toIdle(fighter, now);
  }

  if (fighter.state === 'dodge' && now >= fighter.stateEnd) {
    toIdle(fighter, now);
  }
}

function moveFighter(room, fighter, now, dt) {
  if (fighter.isDummy || fighter.state === 'dead') {
    fighter.sprinting = false;
    return;
  }

  let mx = 0;
  let mz = 0;
  const inputFresh = now - fighter.inputAt < 600;
  if (inputFresh) {
    mx = fighter.input.x;
    mz = fighter.input.z;
  }
  let mag = Math.hypot(mx, mz);
  if (mag < 0.04) {
    mag = 0;
    mx = 0;
    mz = 0;
  } else if (mag > 1) {
    mx /= mag;
    mz /= mag;
    mag = 1;
  }

  let stateMult = 1;
  switch (fighter.state) {
    case 'attack':
      stateMult = RULES.normal.slowMult;
      break;
    case 'frelease':
      stateMult = RULES.normal.slowMult;
      break;
    case 'fcharge':
      stateMult = RULES.charged.slowMult;
      break;
    case 'guard':
      stateMult = RULES.guard.slowMult;
      break;
    case 'heal':
    case 'dodge':
      stateMult = 0;
      break;
    default:
      stateMult = 1;
  }

  const canSprint =
    inputFresh &&
    fighter.input.sprint &&
    mag > 0.05 &&
    fighter.qi > 0 &&
    (fighter.state === 'idle' || fighter.state === 'guard' || fighter.state === 'attack');
  const sprint = canSprint && stateMult > 0;

  if (sprint) {
    fighter.qi = Math.max(0, fighter.qi - RULES.sprint.costPerSec * dt);
  }
  fighter.sprinting = sprint;

  if (dt > 0 && mag > 0 && stateMult > 0) {
    const speed =
      RULES.moveSpeed *
      fighter.stats.moveMult *
      stateMult *
      (sprint ? RULES.sprint.speedMult : 1);
    fighter.x += mx * speed * dt;
    fighter.z += mz * speed * dt;
    const limX = ARENA.halfW - ARENA.playerRadius;
    const limZ = ARENA.halfD - ARENA.playerRadius;
    fighter.x = clamp(fighter.x, -limX, limX);
    fighter.z = clamp(fighter.z, -limZ, limZ);
  }
}

function resolveCollisions(room, now) {
  if (!room.fighters || room.fighters.length < 2) return;
  const active = room.fighters.filter((f) => f.state !== 'dead');
  if (active.length < 2) return;
  const [a, b] = active;
  if (a.state === 'dodge' || b.state === 'dodge') return;

  const dx = b.x - a.x;
  const dz = b.z - a.z;
  let dist = Math.hypot(dx, dz);
  let nx;
  let nz;
  if (dist < 0.0001) {
    // 完全重叠时沿着 a 的朝向分开
    nx = Math.sin(a.yaw) || 1;
    nz = Math.cos(a.yaw) || 0;
    dist = 0.0001;
  } else {
    nx = dx / dist;
    nz = dz / dist;
  }
  const overlap = ARENA.minSeparation - dist;
  if (overlap <= 0) return;

  if (a.isDummy && !b.isDummy) {
    b.x += nx * overlap;
    b.z += nz * overlap;
  } else if (b.isDummy && !a.isDummy) {
    a.x -= nx * overlap;
    a.z -= nz * overlap;
  } else {
    a.x -= nx * overlap * 0.5;
    a.z -= nz * overlap * 0.5;
    b.x += nx * overlap * 0.5;
    b.z += nz * overlap * 0.5;
  }

  const limX = ARENA.halfW - ARENA.playerRadius;
  const limZ = ARENA.halfD - ARENA.playerRadius;
  for (const f of [a, b]) {
    f.x = clamp(f.x, -limX, limX);
    f.z = clamp(f.z, -limZ, limZ);
  }
}

export function startBattleSimulation(room, now) {
  room.lastStepAt = now;
  for (const f of room.fighters) {
    f.state = 'idle';
    f.stateStart = now;
    f.stateEnd = 0;
  }
}

export function stepBattle(room, now) {
  if (room.phase !== 'playing' || !room.fighters) return;
  const dt = Math.max(0, Math.min(0.05, (now - (room.lastStepAt ?? now)) / 1000));
  room.lastStepAt = now;

  for (const f of room.fighters) {
    advanceFighter(room, f, now);
    if (room.phase !== 'playing') return;
  }

  if (dt <= 0) return;

  for (const f of room.fighters) {
    moveFighter(room, f, now, dt);
  }
  resolveCollisions(room, now);
}

export function resetTraining(room, now) {
  if (room.mode !== 'training' || room.phase !== 'playing' || !room.fighters) return false;
  const player = room.fighters.find((f) => !f.isDummy);
  const dummy = room.fighters.find((f) => f.isDummy);
  if (!player || !dummy) return false;
  const freshPlayer = makeFighter({
    slot: 0,
    cat: player.cat,
    skin: player.skin,
    x: 0,
    z: -2.6,
    yaw: 0,
    now,
  });
  const freshDummy = makeFighter({
    slot: 1,
    cat: 'dummy',
    skin: 'none',
    x: 0,
    z: 2.55,
    yaw: Math.PI,
    now,
    isDummy: true,
  });
  room.fighters = [freshPlayer, freshDummy];
  room.lastStepAt = now;
  emit(room, { type: 'trainingReset', slot: 0 });
  return true;
}

// 供服务端快照序列化使用
export function serializeFighter(f, now, session) {
  const stateAge = Math.max(0, now - f.stateStart);
  return {
    slot: f.slot,
    isDummy: f.isDummy,
    cat: f.cat,
    skin: f.skin,
    connected: true,
    locked: session?.locked ?? true,
    ready: session?.ready ?? false,
    x: round3(f.x),
    z: round3(f.z),
    yaw: round4(f.yaw),
    hp: round1(f.hp),
    maxHp: Math.round(f.maxHp),
    qi: round1(f.qi),
    maxQi: round1(f.maxQi),
    state: f.state,
    stateAgeMs: Math.round(stateAge),
    stateRemainingMs: Math.max(0, Math.round(f.stateEnd - now)),
    brokenRemainingMs: Math.max(0, Math.round(f.brokenUntil - now)),
    invulnRemainingMs: Math.max(0, Math.round(f.invulnUntil - now)),
    chargeRatio:
      f.state === 'fcharge'
        ? round3(clamp((now - f.chargeStart) / RULES.charged.maxChargeMs, 0, 1))
        : 0,
    sprinting: f.sprinting,
    cooldowns: {
      guard: Math.max(0, Math.round(f.nextGuardAt - now)),
      dodge: Math.max(0, Math.round(f.nextDodgeAt - now)),
      hiss: Math.max(0, Math.round(f.nextHissAt - now)),
      heal: Math.max(0, Math.round(f.nextHealAt - now)),
    },
  };
}

export { finishMatch };
