/**
 * 《哈基米》Node 入口：静态文件服务 + WebSocket 房间 + 60Hz 权威模拟。
 */

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import {
  CAT_IDS,
  SKIN_IDS,
  RULES,
} from '../shared/gameConfig.js';
import {
  makeFightersForRoom,
  setFighterInput,
  handleAction,
  startBattleSimulation,
  stepBattle,
  serializeFighter,
  resetTraining,
} from './sim.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const TICK_MS = 1000 / 60;
const START_HISS_COOLDOWN = 0;
const ARENA_IDS = ['football', 'basketball', 'grass', 'ring'];
const ARENA_TIME_IDS = ['morning', 'noon', 'sunset'];
const CHRISTMAS_EGG_CHANCE = 0.05;

function randomArenaTime(prev = null) {
  const pool = ARENA_TIME_IDS.filter((t) => t !== prev);
  return pool[Math.floor(Math.random() * pool.length)] || ARENA_TIME_IDS[0];
}

function rollArenaMood(room, opts = {}) {
  if (typeof opts.time === 'string' && ARENA_TIME_IDS.includes(opts.time)) {
    room.arenaTime = opts.time;
  } else {
    room.arenaTime = randomArenaTime(room.arenaTime);
  }
  if (typeof opts.festive === 'boolean') {
    room.arenaFestive = opts.festive;
  } else {
    room.arenaFestive = Math.random() < CHRISTMAS_EGG_CHANCE;
  }
  room.arenaRevision = (room.arenaRevision || 0) + 1;
}

/** @type {Map<string, any>} */
const rooms = new Map();
/** @type {Set<any>} */
const allRooms = new Set();
/** @type {Map<WebSocket, any>} */
const clients = new Map();
let nextClientId = 1;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.wav': 'audio/wav',
  '.ico': 'image/x-icon',
};

function log(...args) {
  console.log(new Date().toISOString(), ...args);
}

function send(client, obj) {
  if (!client || !client.ws || client.ws.readyState !== WebSocket.OPEN) return;
  try {
    client.ws.send(JSON.stringify(obj));
  } catch (err) {
    log('send failed', err?.message || err);
  }
}

function sendError(client, code, message) {
  send(client, { type: 'error', code, message });
}

function newSession(slot, client) {
  return {
    slot,
    client,
    cat: 'cow',
    skin: 'none',
    chosen: false,
    locked: false,
    ready: false,
    rematchVote: false,
  };
}

function createRoom(code, mode = 'online') {
  const room = {
    id: `${mode}-${code ?? 'solo'}-${Math.random().toString(36).slice(2, 8)}`,
    mode,
    code,
    slots: [null, null],
    hostSlot: 0,
    arenaId: ARENA_IDS[Math.floor(Math.random() * ARENA_IDS.length)],
    arenaTime: 'sunset',
    arenaFestive: false,
    arenaRevision: 0,
    phase: 'waiting',
    phaseEndAt: 0,
    fighters: null,
    winnerSlot: null,
    rematchVotes: null,
    events: [],
    lastTickAt: 0,
    lastBroadcastAt: 0,
    broadcastNow: false,
    createdAt: Date.now(),
    closed: false,
  };
  rollArenaMood(room);
  return room;
}

function activeSessions(room) {
  return room.slots.filter((s) => s && s.client && s.client.ws.readyState === WebSocket.OPEN);
}

function buildSnapshot(room, client, now) {
  const phaseRemainingMs = room.phaseEndAt ? Math.max(0, room.phaseEndAt - now) : 0;
  let players;
  if (room.fighters) {
    players = room.fighters.map((f) =>
      serializeFighter(f, now, f.isDummy ? null : room.slots[f.slot]),
    );
  } else {
    players = activeSessions(room).map((s) => ({
      slot: s.slot,
      isDummy: false,
      cat: s.cat,
      skin: s.skin,
      connected: true,
      locked: s.locked,
      ready: s.ready,
    }));
  }
  return {
    type: 'state',
    mode: room.mode,
    room: room.code,
    you: client.slot,
    hostSlot: room.hostSlot ?? 0,
    arenaId: room.arenaId || ARENA_IDS[0],
    arenaTime: room.arenaTime || 'sunset',
    arenaFestive: Boolean(room.arenaFestive),
    arenaRevision: room.arenaRevision || 0,
    phase: room.phase,
    phaseRemainingMs: Math.round(phaseRemainingMs),
    serverNow: now,
    players,
    winnerSlot: room.winnerSlot,
    rematchVotes: room.rematchVotes ? room.rematchVotes.slice() : null,
    events: room.events,
  };
}

function broadcastRoom(room, now = Date.now()) {
  if (room.closed) return;
  for (const session of room.slots) {
    if (!session?.client) continue;
    const client = session.client;
    if (client.room !== room) continue;
    send(client, buildSnapshot(room, client, now));
  }
  room.events = [];
  room.lastBroadcastAt = now;
  room.broadcastNow = false;
}

function markDirty(room, now = Date.now()) {
  room.broadcastNow = true;
  broadcastRoom(room, now);
}

function startSelecting(room, now) {
  room.phase = 'selecting';
  room.phaseEndAt = now + RULES.selectMs;
  rollArenaMood(room);
  room.fighters = null;
  room.winnerSlot = null;
  room.rematchVotes = null;
  for (const s of room.slots.filter(Boolean)) {
    s.locked = false;
    s.ready = false;
    s.rematchVote = false;
  }
  room.events.push({ type: 'selectingStart' });
}

function enterPrep(room, now) {
  room.phase = 'prep';
  room.phaseEndAt = 0;
  for (const s of room.slots.filter(Boolean)) {
    s.ready = false;
  }
  room.events.push({ type: 'prepStart' });
  markDirty(room, now);
}

function autoResolveSelection(room, now) {
  for (const s of room.slots.filter(Boolean)) {
    if (s.locked) continue;
    let random = false;
    if (!s.chosen) {
      s.cat = CAT_IDS[Math.floor(Math.random() * CAT_IDS.length)];
      random = true;
    }
    s.locked = true;
    s.chosen = true;
    room.events.push({
      type: 'autoSelected',
      slot: s.slot,
      cat: s.cat,
      random,
    });
  }
  enterPrep(room, now);
}

function beginCountdown(room, now) {
  room.phase = 'countdown';
  room.phaseEndAt = now + RULES.countdownMs;
  room.winnerSlot = null;
  room.rematchVotes = null;
  room.fighters = makeFightersForRoom(room, now);
  room.lastTickAt = now;
  room.events.push({ type: 'countdownStart' });
  markDirty(room, now);
}

function beginPlaying(room, now) {
  room.phase = 'playing';
  room.phaseEndAt = 0;
  room.lastStepAt = now;
  room.lastTickAt = now;
  startBattleSimulation(room, now);
  room.events.push({ type: 'fightStart' });
  markDirty(room, now);
}

function resetForRematch(room, now) {
  room.fighters = null;
  room.winnerSlot = null;
  room.rematchVotes = null;
  startSelecting(room, now);
  markDirty(room, now);
}

function tickRoom(room, now) {
  if (room.closed) return;

  if (room.phase === 'selecting' && room.phaseEndAt && now >= room.phaseEndAt) {
    autoResolveSelection(room, now);
  } else if (room.phase === 'countdown' && room.phaseEndAt && now >= room.phaseEndAt) {
    beginPlaying(room, now);
  } else if (room.phase === 'playing') {
    stepBattle(room, now);
    if (room.phase === 'ended') {
      // ended 的 event 必须在同一轮广播出去
      room.broadcastNow = true;
    }
  }

  if (room.closed) return;
  const periodic =
    room.phase === 'playing'
      ? now - room.lastBroadcastAt >= 15
      : room.phase === 'countdown'
        ? now - room.lastBroadcastAt >= 100
        : room.phase === 'selecting'
          ? now - room.lastBroadcastAt >= 250
          : false;
  if (periodic || room.broadcastNow || room.events.length > 0) {
    broadcastRoom(room, now);
  }
}

function attachSession(room, client, slot) {
  client.room = room;
  client.slot = slot;
  room.slots[slot] = newSession(slot, client);
}

function handleJoinRoom(client, msg, now) {
  if (client.room) {
    sendError(client, 'ALREADY_IN_ROOM', '你已经在房间里了');
    return;
  }
  const code = String(msg.code ?? '').trim();
  if (!/^[0-9]{4,6}$/.test(code)) {
    sendError(client, 'BAD_CODE', '请输入 4-6 位数字房间号');
    return;
  }
  let room = rooms.get(code);
  if (room) {
    if (room.closed || room.phase !== 'waiting' || room.slots[0] === null || room.slots[1] !== null) {
      sendError(client, 'ROOM_FULL', '这个房间已满或对局已经开始，换一个房间号吧');
      return;
    }
    attachSession(room, client, 1);
    startSelecting(room, now);
    log(`client ${client.id} joined room ${code} as slot 1`);
    markDirty(room, now);
    return;
  }

  room = createRoom(code, 'online');
  room.slots[0] = newSession(0, client);
  client.room = room;
  client.slot = 0;
  rooms.set(code, room);
  allRooms.add(room);
  log(`client ${client.id} created room ${code}`);
  markDirty(room, now);
}

function handleTraining(client, now) {
  if (client.room) leaveCurrentRoom(client, false);
  const room = createRoom(null, 'training');
  room.phase = 'selecting';
  room.phaseEndAt = 0;
  attachSession(room, client, 0);
  allRooms.add(room);
  log(`client ${client.id} entered training`);
  markDirty(room, now);
}

function handleSelect(client, msg, now) {
  const room = client.room;
  if (!room) return;
  if (room.phase !== 'waiting' && room.phase !== 'selecting') return;
  const session = room.slots[client.slot];
  if (!session || session.locked) return;
  if (CAT_IDS.includes(msg.cat)) {
    session.cat = msg.cat;
    session.chosen = true;
  }
  if (SKIN_IDS.includes(msg.skin)) {
    session.skin = msg.skin;
    session.chosen = true;
  }
  markDirty(room, now);
}

function handleLock(client, now) {
  const room = client.room;
  if (!room) return;
  if (room.phase !== 'selecting') return;
  const session = room.slots[client.slot];
  if (!session || session.locked) return;
  session.locked = true;
  session.chosen = true;
  room.events.push({ type: 'locked', slot: session.slot });
  if (activeSessions(room).every((s) => s.locked)) {
    enterPrep(room, now);
  } else {
    markDirty(room, now);
  }
}

function handleReady(client, now) {
  const room = client.room;
  if (!room || room.phase !== 'prep') return;
  const session = room.slots[client.slot];
  if (!session || !session.locked) return;
  if (!session.ready) {
    session.ready = true;
    room.events.push({ type: 'ready', slot: session.slot });
  }
  if (activeSessions(room).every((s) => s.ready)) {
    beginCountdown(room, now);
  } else {
    markDirty(room, now);
  }
}

function handleInput(client, msg, now) {
  const room = client.room;
  if (!room || !room.fighters) return;
  if (room.phase !== 'playing' && room.phase !== 'countdown') return;
  const f = room.fighters.find((x) => x.slot === client.slot);
  if (!f) return;
  setFighterInput(f, msg, now);
}

function handleSetArena(client, msg, now) {
  const room = client.room;
  if (!room) return;
  const hostSlot = room.hostSlot ?? 0;
  if (client.slot !== hostSlot) {
    sendError(client, 'NOT_HOST', '只有房主可以更换背景');
    return;
  }
  const nextId = msg.arenaId ?? msg.id;
  if (ARENA_IDS.includes(nextId)) room.arenaId = nextId;
  rollArenaMood(room, {
    time: msg.time,
    festive: typeof msg.festive === 'boolean' ? msg.festive : undefined,
  });
  room.events.push({
    type: 'arenaChanged',
    arenaId: room.arenaId,
    time: room.arenaTime,
    festive: room.arenaFestive,
    bySlot: client.slot,
  });
  markDirty(room, now);
}

function handlePlayerAction(client, msg, now) {
  const room = client.room;
  if (!room || room.phase !== 'playing') return;
  const action = String(msg.action || '');
  if (!['attack', 'guard', 'dodge', 'hiss', 'charge', 'heal'].includes(action)) return;
  const ok = handleAction(room, client.slot, action, now);
  // 动作结果立刻广播，不再等下一个 60Hz tick，减少按键到服务端回包的等待。
  if (ok) broadcastRoom(room, now);
}

function handleRematch(client, now) {
  const room = client.room;
  if (!room || room.phase !== 'ended' || room.mode === 'training') return;
  const session = room.slots[client.slot];
  if (!session) return;
  if (!room.rematchVotes) room.rematchVotes = [false, false];
  room.rematchVotes[client.slot] = true;
  session.rematchVote = true;
  if (activeSessions(room).every((s) => room.rematchVotes[s.slot])) {
    resetForRematch(room, now);
  } else {
    markDirty(room, now);
  }
}

function handleResetTraining(client, now) {
  const room = client.room;
  if (!room || room.mode !== 'training') return;
  const ok = resetTraining(room, now);
  if (ok) markDirty(room, now);
}

function leaveCurrentRoom(client, notify = true) {
  const room = client.room;
  if (!room) return;
  client.room = null;
  client.slot = null;

  if (room.mode === 'training') {
    room.closed = true;
    allRooms.delete(room);
    return;
  }

  for (const s of room.slots) {
    if (!s || s.client === client) continue;
    if (s.client && s.client.ws.readyState === WebSocket.OPEN) {
      if (notify) {
        send(s.client, {
          type: 'roomClosed',
          reason: 'opponentLeft',
          message: '对手离开了房间',
        });
      }
      s.client.room = null;
      s.client.slot = null;
    }
  }
  room.closed = true;
  allRooms.delete(room);
  if (room.code && rooms.get(room.code) === room) rooms.delete(room.code);
}

function onMessage(client, raw, now) {
  let msg;
  try {
    msg = JSON.parse(raw.toString());
  } catch {
    return;
  }
  if (!msg || typeof msg.type !== 'string') return;

  switch (msg.type) {
    case 'joinRoom':
      handleJoinRoom(client, msg, now);
      break;
    case 'training':
      handleTraining(client, now);
      break;
    case 'select':
      handleSelect(client, msg, now);
      break;
    case 'lock':
      handleLock(client, now);
      break;
    case 'ready':
      handleReady(client, now);
      break;
    case 'input':
      handleInput(client, msg, now);
      break;
    case 'action':
      handlePlayerAction(client, msg, now);
      break;
    case 'setArena':
      handleSetArena(client, msg, now);
      break;
    case 'leaveRoom':
      leaveCurrentRoom(client, true);
      break;
    case 'rematch':
      handleRematch(client, now);
      break;
    case 'resetTraining':
      handleResetTraining(client, now);
      break;
    case 'ping':
      send(client, { type: 'pong', t: msg.t, serverNow: now });
      break;
    default:
      break;
  }
}

function serveStatic(req, res) {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  } catch {
    res.writeHead(400);
    res.end('Bad request');
    return;
  }
  if (pathname === '/healthz') {
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(
      JSON.stringify({
        ok: true,
        rooms: rooms.size,
        trainingRooms: [...allRooms].filter((r) => r.mode === 'training').length,
        clients: clients.size,
        uptimeSec: Math.round(process.uptime()),
      }),
    );
    return;
  }
  let rel = pathname === '/' ? '/index.html' : pathname;
  let filePath = path.resolve(DIST, '.' + rel);
  if (!filePath.startsWith(DIST + path.sep) && filePath !== DIST) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  let st;
  try {
    st = fs.statSync(filePath);
  } catch {
    if (!path.extname(rel)) {
      filePath = path.join(DIST, 'index.html');
      try {
        st = fs.statSync(filePath);
      } catch {
        res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
        res.end('前端尚未构建，请先运行 npm run build');
        return;
      }
    } else {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
  }
  if (st.isDirectory()) filePath = path.join(filePath, 'index.html');
  const ext = path.extname(filePath).toLowerCase();
  const headers = {
    'content-type': MIME[ext] || 'application/octet-stream',
    'cache-control': ext === '.html' ? 'no-cache' : ext.match(/\.(woff2?|png|jpg|svg|webp|ico)$/) ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  try {
    const stream = fs.createReadStream(filePath);
    res.writeHead(200, headers);
    stream.pipe(res);
    stream.on('error', () => res.end());
  } catch {
    res.writeHead(500);
    res.end('Internal error');
  }
}

const server = http.createServer(serveStatic);
const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

server.on('upgrade', (req, socket, head) => {
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    if (pathname !== '/ws') {
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  } catch {
    socket.destroy();
  }
});

wss.on('connection', (ws) => {
  const client = { id: nextClientId++, ws, room: null, slot: null, connectedAt: Date.now() };
  clients.set(ws, client);
  ws.isAlive = true;
  ws.on('pong', () => {
    ws.isAlive = true;
  });
  ws.on('message', (data) => {
    try {
      onMessage(client, data, Date.now());
    } catch (err) {
      log('message handler error', err);
    }
  });
  ws.on('close', () => {
    try {
      leaveCurrentRoom(client, true);
    } finally {
      clients.delete(ws);
    }
  });
  ws.on('error', () => {});
  send(client, { type: 'hello', clientId: client.id, serverNow: Date.now() });
});

const heartbeat = setInterval(() => {
  for (const ws of wss.clients) {
    if (ws.isAlive === false) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    try {
      ws.ping();
    } catch {
      // ignore
    }
  }
}, 30000);

let lastTick = Date.now();
const tickTimer = setInterval(() => {
  const now = Date.now();
  lastTick = now;
  for (const room of Array.from(allRooms)) {
    try {
      tickRoom(room, now);
    } catch (err) {
      log('tick error', err);
    }
  }
}, TICK_MS);

server.listen(PORT, HOST, () => {
  log(`哈基米 server listening on http://${HOST}:${PORT}`);
  log(`serving static files from ${DIST}`);
});

function shutdown() {
  clearInterval(heartbeat);
  clearInterval(tickTimer);
  for (const client of clients.values()) {
    try {
      client.ws.close();
    } catch {
      // ignore
    }
  }
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1500).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
