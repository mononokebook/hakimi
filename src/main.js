import '@fontsource/zcool-kuaile/chinese-simplified-400.css';
import '@fontsource/zcool-kuaile/latin-400.css';

import {
  CAT_IDS,
  CATS,
  SKIN_IDS,
  SKINS,
  RULES,
  KEY_HINTS,
  clamp,
} from '../shared/gameConfig.js';
import { AudioManager } from './audio.js';
import { Net } from './net.js';
import { MenuScene, SelectScene, ResultScene } from './three/showcaseScenes.js';
import { BattleScene } from './three/battleScene.js';
import { WARM_ARENA_IDS, WARM_TIME_IDS, getArenaMeta, getTimeMeta } from './three/warmArena.js';

const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const coarse = window.matchMedia('(pointer: coarse)').matches;
const isTouch = query.get('touch') === '1' || (query.get('desktop') !== '1' && coarse);
if (isTouch) document.body.classList.add('is-touch');

/* ----------------------------- 页面元素 ----------------------------- */
const screens = {
  menu: $('screen-menu'),
  select: $('screen-select'),
  battle: $('screen-battle'),
  result: $('screen-result'),
};
const screenResult = $('screen-result');
const roomModal = $('room-modal');
const roomInput = $('room-input');
const roomError = $('room-error');
const roomSubmit = $('room-submit');
const roomSubmitText = $('room-submit-text');
const roomRandom = $('room-random');
const catTabsEl = $('cat-tabs');
const skinListEl = $('skin-list');
const desktopSkillbar = $('desktop-skillbar');
const selectOverlay = $('select-overlay');
const overlayRoomEl = document.querySelector('#select-overlay .overlay-room');
const overlayBadge = $('overlay-badge');
const overlayTitle = $('overlay-title');
const overlayText = $('overlay-text');
const overlayPlayers = $('overlay-players');
const overlayHint = $('overlay-hint');
const btnEnterBattle = $('btn-enter-battle');
const btnSelectLock = $('btn-select-lock');
const timerChip = $('select-timer-chip');
const selectTimerNum = $('select-timer-num');
const connectionNote = $('connection-note');
const toastRoot = $('toast-root');
const battleCanvas = $('battle-canvas');
const battleWaitOverlay = $('battle-wait-overlay');
const battleBanner = $('battle-banner');
const battleTip = $('battle-tip');
const floatLayer = $('float-layer');
const volumeSlider = $('volume-slider');
const volumeValue = $('volume-value');
const btnMute = $('btn-mute');
const muteIcon = $('mute-icon');
const settingsModal = $('settings-modal');
const btnSettings = $('btn-settings');
const hitVolumeSlider = $('hit-volume-slider');
const hitVolumeValue = $('hit-volume-value');
const sensitivitySlider = $('mouse-sensitivity');
const sensitivityValue = $('mouse-sensitivity-value');
const qualityOptionsEl = $('quality-options');
const qualityNoteEl = $('quality-note');
const qualityStatusEl = $('quality-status');
const comfortToggleEl = $('comfort-toggle');
const hudPerfEl = $('hud-perf');
const btnRematch = $('btn-rematch');
const resultWait = $('result-wait');
const exitScreen = $('exit-screen');

/* ------------------------------ 运行时状态 ------------------------------ */
let currentScreen = 'menu';
let roomActive = false;
let lastState = null;
let lastPhase = '';
let selection = { cat: 'cow', skin: 'none' };
let selectionDeadline = 0;
let countdownDeadline = 0;
let lastCountdownNumber = null;
let bannerTimer = 0;
let battleTipTimer = 0;
let resultTimer = 0;
let resultPending = false;
let joinLoading = false;
let joyPointerId = null;
const joy = { x: 0, y: 0 };
let touchSprint = false;
let needCameraReset = false;
let mouseSensitivity = (() => {
  const stored = Number.parseFloat(localStorage.getItem('hakimi.mouseSensitivity') ?? '');
  return Number.isFinite(stored) ? clamp(stored, 20, 200) : 100;
})();
const keys = new Set();
let qualityPreset = (() => {
  const stored = localStorage.getItem('hakimi.quality');
  return ['ultra', 'balanced', 'performance'].includes(stored) ? stored : 'balanced';
})();
let comfortMode = localStorage.getItem('hakimi.comfort') !== '0';
const SKILL_ACTIONS = ['attack', 'guard', 'dodge', 'sprint', 'hiss', 'charge', 'heal'];
const SKILL_COSTS = {
  attack: 0,
  guard: 0,
  dodge: RULES.dodge.cost,
  sprint: 0,
  hiss: RULES.hiss.cost,
  charge: RULES.charged.cost,
  heal: RULES.heal.cost,
};
const SKILL_COOLDOWNS = { guard: 'guard', dodge: 'dodge', hiss: 'hiss', heal: 'heal' };
const catDataEls = {
  number: $('story-number'),
  name: $('cat-name'),
  english: $('cat-english'),
  passiveName: $('passive-name'),
  passiveDesc: $('passive-desc'),
  story: $('cat-story'),
  stageName: $('stage-name'),
  stageSkin: $('stage-skin'),
};
const hudEls = {
  selfName: $('hud-self-name'),
  selfPassive: $('hud-self-passive'),
  selfHp: $('hud-self-hp'),
  selfHpText: $('hud-self-hp-text'),
  selfQi: $('hud-self-qi'),
  selfQiText: $('hud-self-qi-text'),
  selfStatus: $('hud-self-status'),
  enemyName: $('hud-enemy-name'),
  enemyPassive: $('hud-enemy-passive'),
  enemyHp: $('hud-enemy-hp'),
  enemyHpText: $('hud-enemy-hp-text'),
  enemyQi: $('hud-enemy-qi'),
  enemyQiText: $('hud-enemy-qi-text'),
  enemyStatus: $('hud-enemy-status'),
  ping: $('hud-ping'),
};
const overheadCards = {
  self: document.querySelector('.fighter-self'),
  enemy: document.querySelector('.fighter-enemy'),
};
// 仅敌方卡片保留指向猫头的短引导线；己方卡片向左侧让位后不再绘制黄色长线。
if (overheadCards.enemy) {
  const leader = document.createElement('span');
  leader.className = 'overhead-leader';
  leader.setAttribute('aria-hidden', 'true');
  overheadCards.enemy.appendChild(leader);
}
const overlayStats = {
  other: null,
};

/* --------------------------- 场景、声音、网络 --------------------------- */
const audio = new AudioManager();
const net = new Net();
const menuScene = new MenuScene($('menu-canvas'));
const selectScene = new SelectScene($('select-canvas'));
const battleScene = new BattleScene(battleCanvas, {
  touch: isTouch,
  quality: qualityPreset,
  comfort: comfortMode,
  targetFps: 144,
  callbacks: { onFloatText: handleFloatText },
});
const resultScene = new ResultScene($('result-canvas'));

/* ----------------------------- 战斗背景切换 ----------------------------- */
// 背景由服务端统一管理并同步给全房：只有创建房间的房主（或训练模式本人）可以切换。
// 每次切换 / 每局开始，服务端会随机抽取时段（日出 / 正午 / 落日），并有 5% 概率触发雪地圣诞节彩蛋。
const arenaState = {
  id: '',
  time: 'sunset',
  festive: false,
  hostSlot: 0,
  revision: -1,
};
let festiveToastRevision = -1;

function isArenaHost() {
  return Boolean(lastState && lastState.you === (lastState.hostSlot ?? 0));
}

function arenaDisplayLabel(id = arenaState.id, time = arenaState.time, festive = arenaState.festive) {
  const meta = getArenaMeta(id || WARM_ARENA_IDS[0]);
  const tm = getTimeMeta(time);
  return `${meta.name} · ${tm.name}${festive ? ' · 🎄圣诞雪地' : ''}`;
}

function syncArenaLabel() {
  const host = isArenaHost();
  const meta = getArenaMeta(arenaState.id || WARM_ARENA_IDS[0]);
  const tm = getTimeMeta(arenaState.time);
  const label = `背景 · ${meta.name} · ${tm.name}${arenaState.festive ? ' 🎄' : ''}`;
  for (const el of [$('arena-name'), $('prep-arena-name')]) {
    if (el) el.textContent = label;
  }
  for (const [btn, name] of [[$('btn-arena'), ''], [$('btn-prep-arena'), '准备阶段 ']]) {
    if (!btn) continue;
    btn.classList.toggle('is-locked', !host);
    btn.disabled = !host;
    btn.title = host
      ? `${name}切换背景（房主专属；时段随机，5% 概率出现圣诞雪地彩蛋）`
      : '只有房主可以更换背景';
    btn.setAttribute('aria-label', host ? '切换战斗背景' : '背景由房主控制');
    const arrow = btn.querySelector('.arena-switch-arrow');
    if (arrow) arrow.textContent = host ? '↻' : '🔒';
  }
  const hint = $('prep-arena-hint');
  if (hint) {
    hint.textContent = host
      ? '你是房主，点击背景可随时切换（时段随机，5% 概率出现圣诞彩蛋）'
      : '只有房主可以更换背景';
  }
}

function maybeAnnounceFestive(snap) {
  if (!snap || !snap.arenaFestive) return;
  if (Array.isArray(snap.events) && snap.events.some((e) => e.type === 'arenaChanged')) return;
  const rev = snap.arenaRevision ?? 0;
  const battleLike = snap.phase === 'prep' || snap.phase === 'countdown' || snap.phase === 'playing';
  if (battleLike && currentScreen === 'battle' && festiveToastRevision !== rev) {
    festiveToastRevision = rev;
    showToast('🎄 5% 彩蛋触发：雪地圣诞节降临赛场！', 'good', 3200);
  }
}

function applyServerArena(snap, { announce = false } = {}) {
  if (!snap) return;
  const id = WARM_ARENA_IDS.includes(snap.arenaId) ? snap.arenaId : WARM_ARENA_IDS[0];
  const time = WARM_TIME_IDS.includes(snap.arenaTime) ? snap.arenaTime : 'sunset';
  const festive = Boolean(snap.arenaFestive);
  arenaState.id = id;
  arenaState.time = time;
  arenaState.festive = festive;
  arenaState.hostSlot = snap.hostSlot ?? 0;
  arenaState.revision = snap.arenaRevision ?? 0;
  battleScene.setArena(id, { time, festive });
  syncArenaLabel();
  if (announce) maybeAnnounceFestive(snap);
}

syncArenaLabel();

/* ------------------------------- 小工具 ------------------------------- */
function showToast(message, type = 'info', duration = 2600) {
  if (!message) return;
  const node = document.createElement('div');
  node.className = `toast${type === 'error' ? ' is-error' : type === 'good' ? ' is-good' : ''}`;
  node.textContent = message;
  toastRoot.appendChild(node);
  while (toastRoot.children.length > 3) toastRoot.firstElementChild.remove();
  setTimeout(() => {
    node.classList.add('is-out');
    setTimeout(() => node.remove(), 280);
  }, duration);
}

function showConnectionNote(text) {
  connectionNote.textContent = text;
  connectionNote.hidden = false;
}

function hideConnectionNote() {
  connectionNote.hidden = true;
}

function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(
      () => showToast('已复制房间号，快发给朋友吧', 'good'),
      () => fallbackCopy(text),
    );
  } else {
    fallbackCopy(text);
  }
}

function fallbackCopy(text) {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    showToast('已复制房间号，快发给朋友吧', 'good');
  } catch {
    showToast(`房间号是 ${text}`, 'info');
  }
  ta.remove();
}

function getMe(snap) {
  return snap?.players?.find((p) => p.slot === snap.you) || null;
}

function getOther(snap) {
  return snap?.players?.find((p) => p.slot !== snap.you) || null;
}

function showScreen(name) {
  const prevScreen = currentScreen;
  currentScreen = name;
  for (const [key, node] of Object.entries(screens)) node.classList.toggle('is-active', key === name);
  document.body.dataset.screen = name;
  menuScene.setActive(name === 'menu');
  selectScene.setActive(name === 'select');
  battleScene.setActive(name === 'battle');
  resultScene.setActive(name === 'result');
  if (name === 'select') selectScene.resize();
  if (name === 'battle') {
    if (lastState) applyServerArena(lastState, { announce: prevScreen !== 'battle' });
    battleScene.resize();
  }
  if (name === 'result') resultScene.resize();
}

function playClickRipple(btn, event) {
  if (!btn.classList.contains('btn')) return;
  const rect = btn.getBoundingClientRect();
  const x = event.detail > 0 ? event.clientX - rect.left : rect.width / 2;
  const y = event.detail > 0 ? event.clientY - rect.top : rect.height / 2;
  const span = document.createElement('span');
  span.className = 'ripple';
  span.style.left = `${x}px`;
  span.style.top = `${y}px`;
  btn.appendChild(span);
  btn.classList.remove('is-burst');
  void btn.offsetWidth;
  btn.classList.add('is-burst');
  setTimeout(() => span.remove(), 620);
  setTimeout(() => btn.classList.remove('is-burst'), 400);
}

function syncAudioUi() {
  volumeSlider.value = String(Math.round(audio.volume * 100));
  volumeValue.textContent = String(Math.round(audio.volume * 100));
  hitVolumeSlider.value = String(Math.round(audio.hitVolume * 100));
  hitVolumeValue.textContent = String(Math.round(audio.hitVolume * 100));
  sensitivitySlider.value = String(Math.round(mouseSensitivity));
  sensitivityValue.textContent = String(Math.round(mouseSensitivity));
  muteIcon.textContent = audio.muted ? '🔇' : '🔊';
  btnMute.classList.toggle('is-muted', audio.muted);
  btnMute.setAttribute('aria-pressed', String(audio.muted));
  btnMute.setAttribute('aria-label', audio.muted ? '取消静音' : '静音');
  syncQualityUi();
}

const QUALITY_NAMES = { ultra: '画质优先', balanced: '均衡 144fps', performance: '性能优先' };

function syncQualityUi() {
  if (qualityOptionsEl) {
    for (const btn of qualityOptionsEl.querySelectorAll('.quality-pill')) {
      const active = btn.dataset.quality === qualityPreset;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-pressed', String(active));
    }
  }
  if (qualityStatusEl) qualityStatusEl.textContent = QUALITY_NAMES[qualityPreset] || '均衡 144fps';
  if (qualityNoteEl) {
    const notes = {
      ultra: '画质优先：3 层猫毛壳、4K 阴影、原彩渲染与更强锐度；目标 144fps，帧率不足时在 85%–100% 分辨率间自适应。适合 RTX 4070 等独显。',
      balanced: '均衡 144fps：2 层猫毛壳、2K 阴影、自适应超分；帧率不足时自动降低渲染分辨率，富余时回升，在真实感与高帧率间平衡。',
      performance: '性能优先：关闭毛壳、1K 阴影与更低渲染分辨率下限，优先保证团战和低配设备的流畅度。',
    };
    qualityNoteEl.textContent = notes[qualityPreset] || notes.balanced;
  }
  if (comfortToggleEl) {
    comfortToggleEl.classList.toggle('is-on', comfortMode);
    comfortToggleEl.setAttribute('aria-checked', String(comfortMode));
  }
}

function setQualityPreset(name, { announce = false } = {}) {
  if (!QUALITY_NAMES[name]) return;
  qualityPreset = name;
  localStorage.setItem('hakimi.quality', name);
  battleScene.applyQuality(name);
  syncQualityUi();
  if (announce) showToast(`画质已切换：${QUALITY_NAMES[name]}`, 'good', 1900);
}

function setComfortMode(on, { announce = false } = {}) {
  comfortMode = Boolean(on);
  localStorage.setItem('hakimi.comfort', comfortMode ? '1' : '0');
  battleScene.setComfort(comfortMode);
  syncQualityUi();
  if (announce) showToast(comfortMode ? '防晕 3D 已开启：镜头更平稳' : '防晕 3D 已关闭：恢复完整打击震动', 'info', 1900);
}

function updatePerfHud() {
  if (!hudPerfEl) return;
  if (currentScreen !== 'battle' || !lastState) {
    hudPerfEl.textContent = '-- FPS · 2K';
    return;
  }
  const p = battleScene.getPerf();
  const fps = p.fps > 0 ? Math.round(p.fps) : '--';
  hudPerfEl.textContent = `${fps} FPS · ${p.renderWidth}×${p.renderHeight} · ${Math.round(p.resolutionScale * 100)}%${p.comfort ? ' · 防晕' : ''}`;
}

/* ---------------------------- 菜单里的静态元素 ---------------------------- */
function buildSelectionUi() {
  CAT_IDS.forEach((id) => {
    const cat = CATS[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'cat-tab';
    btn.dataset.cat = id;
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', 'false');
    btn.style.setProperty('--swatch', cat.color);
    btn.innerHTML = `<span class="cat-swatch" aria-hidden="true"></span><span>${cat.name}</span>`;
    btn.addEventListener('click', () => chooseCat(id));
    catTabsEl.appendChild(btn);
  });

  const swatches = { none: '#ffe7c7', croc: '#b8e7a7', dino: '#d8c8ff', clown: '#ffc8dc' };
  SKIN_IDS.forEach((id) => {
    const skin = SKINS[id];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'skin-btn';
    btn.dataset.skin = id;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', 'false');
    btn.innerHTML = `<span class="skin-icon" style="--swatch:${swatches[id] || '#ffe7c7'}" aria-hidden="true">${skin.emoji}</span><span class="skin-copy"><strong>${skin.name}</strong><small>${skin.desc}</small></span>`;
    btn.addEventListener('click', () => chooseSkin(id));
    skinListEl.appendChild(btn);
  });

  desktopSkillbar.innerHTML = KEY_HINTS.map(
    (hint, i) =>
      `<span class="skill-chip" data-skill="${SKILL_ACTIONS[i]}"><kbd>${hint.key}</kbd><span>${hint.label}</span></span>`,
  ).join('');
}

function chooseCat(id) {
  if (!lastState || lastState.phase !== 'selecting' || getMe(lastState)?.locked) return;
  if (!CAT_IDS.includes(id)) return;
  selection.cat = id;
  renderSelectionContent();
  net.send({ type: 'select', cat: selection.cat, skin: selection.skin });
}

function chooseSkin(id) {
  if (!lastState || lastState.phase !== 'selecting' || getMe(lastState)?.locked) return;
  if (!SKIN_IDS.includes(id)) return;
  selection.skin = id;
  renderSelectionContent();
  net.send({ type: 'select', cat: selection.cat, skin: selection.skin });
}

function renderSelectionContent() {
  const cat = CATS[selection.cat] || CATS.cow;
  const skin = SKINS[selection.skin] || SKINS.none;
  const idx = Math.max(0, CAT_IDS.indexOf(cat.id));
  catDataEls.number.textContent = `${String(idx + 1).padStart(2, '0')} / 05`;
  catDataEls.name.textContent = cat.name;
  catDataEls.english.textContent = cat.english;
  catDataEls.passiveName.textContent = cat.passiveName;
  catDataEls.passiveDesc.textContent = cat.passiveDesc;
  catDataEls.story.textContent = cat.story;
  catDataEls.stageName.textContent = cat.name;
  catDataEls.stageSkin.textContent = skin.name;
  for (const btn of catTabsEl.querySelectorAll('.cat-tab')) {
    const active = btn.dataset.cat === cat.id;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
  }
  for (const btn of skinListEl.querySelectorAll('.skin-btn')) {
    const active = btn.dataset.skin === skin.id;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-checked', String(active));
  }
  selectScene.setCat(cat.id, skin.id);
}

function updateSelectionUi(snap) {
  const me = getMe(snap);
  const other = getOther(snap);
  if (me && CATS[me.cat]) selection.cat = me.cat;
  if (me && me.skin in SKINS) selection.skin = me.skin;
  renderSelectionContent();

  const editable = snap.phase === 'selecting' && Boolean(me) && !me.locked;
  for (const btn of catTabsEl.querySelectorAll('.cat-tab')) btn.disabled = !editable;
  for (const btn of skinListEl.querySelectorAll('.skin-btn')) btn.disabled = !editable;

  const isTraining = snap.mode === 'training';
  $('select-eyebrow').textContent = isTraining ? 'TRAINING GROUND' : 'ROOM LOBBY';
  $('select-heading').textContent = isTraining ? '人机训练 · 选择猫猫' : '选择你的猫猫';
  $('select-room-chip').hidden = isTraining;
  $('select-room-code').textContent = snap.room || '----';
  timerChip.hidden = !(snap.phase === 'selecting' && !isTraining);
  if (snap.phase === 'selecting' && !isTraining && selectionDeadline) {
    const remain = Math.max(0, selectionDeadline - performance.now());
    selectTimerNum.textContent = String(Math.ceil(remain / 1000));
    timerChip.classList.toggle('is-urgent', remain <= 10000 && remain > 0);
  }

  const locked = Boolean(me?.locked);
  let lockLabel;
  if (snap.phase === 'waiting') lockLabel = '等待对手加入…';
  else if (snap.phase === 'prep') lockLabel = '准备中…';
  else if (locked) lockLabel = '已锁定 · 等待对手';
  else lockLabel = isTraining ? '开始训练 <span aria-hidden="true">→</span>' : '锁定选择 <span aria-hidden="true">→</span>';
  btnSelectLock.innerHTML = lockLabel;
  btnSelectLock.disabled = !(snap.phase === 'selecting' && !locked);

  let status = '选择你的猫猫';
  if (snap.phase === 'waiting') status = '等待另一位玩家输入房间号…';
  else if (snap.phase === 'prep') status = '双方已锁定，准备进入战场';
  else if (snap.phase === 'selecting' && locked) status = '已锁定，等待对手选择…';
  else if (snap.phase === 'selecting' && isTraining) status = '选一只猫猫，开始自由训练吧';
  else if (snap.phase === 'selecting') status = '30 秒内选择猫猫与皮肤，然后锁定';
  $('select-status-text').textContent = status;

  if (snap.phase === 'waiting') {
    showWaitingOverlay(snap);
  } else if (snap.phase === 'prep') {
    showPrepOverlay(snap, me, other);
  } else {
    selectOverlay.hidden = true;
    const prepArenaRow = $('prep-arena-row');
    if (prepArenaRow) prepArenaRow.hidden = true;
  }
}

function showWaitingOverlay(snap) {
  selectOverlay.hidden = false;
  overlayBadge.textContent = '房间已创建';
  overlayTitle.textContent = '等待另一位玩家…';
  overlayText.textContent = '把房间号告诉朋友。TA 输入相同号码后，30 秒选猫倒计时就会开始。';
  overlayRoomEl.hidden = false;
  $('overlay-room-code').textContent = snap.room || '';
  overlayPlayers.innerHTML = `<span class="overlay-player"><i></i>你 · 已加入房间</span>`;
  const prepArenaRow = $('prep-arena-row');
  if (prepArenaRow) prepArenaRow.hidden = true;
  btnEnterBattle.hidden = true;
  overlayHint.textContent = '房间号相同的两位玩家会进入同一个房间。';
}

function showPrepOverlay(snap, me, other) {
  const isTraining = snap.mode === 'training';
  selectOverlay.hidden = false;
  overlayBadge.textContent = '准备就绪';
  overlayTitle.textContent = isTraining ? '猫咪选好啦！' : '双方都锁定啦！';
  overlayText.textContent = isTraining
    ? '木偶已经在暖阳赛场等你了。点击下方按钮进入训练场，熟悉猫猫的每一个技能。'
    : '双方点击「进入战斗」后，就会开始 3 秒倒计时。';
  overlayRoomEl.hidden = true;
  const players = snap.players.filter((p) => !p.isDummy);
  overlayPlayers.innerHTML = players
    .map((p) => {
      const name = p.slot === snap.you ? '你' : '对手';
      const ready = p.ready;
      return `<span class="overlay-player${ready ? ' is-ready' : ''}"><i></i>${name} · ${ready ? '已准备' : '已锁定'}</span>`;
    })
    .join('');
  if (isTraining) {
    overlayPlayers.innerHTML = `<span class="overlay-player is-ready"><i></i>你 · ${CATS[me?.cat]?.name || '猫猫'} 已就位</span>`;
  }
  const prepArenaRow = $('prep-arena-row');
  if (prepArenaRow) prepArenaRow.hidden = false;
  syncArenaLabel();
  btnEnterBattle.hidden = false;
  btnEnterBattle.disabled = Boolean(me?.ready);
  btnEnterBattle.innerHTML = isTraining ? '进入训练场 <span aria-hidden="true">→</span>' : '进入战斗 <span aria-hidden="true">→</span>';
  overlayHint.textContent = isTraining
    ? '进入后视角会自动锁定木偶；左键挠击，右键格挡。'
    : other
      ? '进入后视角会自动锁定对手；左键挠击，右键格挡。'
      : '';
}

/* ---------------------------- 进入 / 离开房间 ---------------------------- */
function closeRoomModal() {
  roomModal.hidden = true;
  setJoinLoading(false);
  roomError.textContent = '';
}

function setJoinLoading(loading) {
  joinLoading = loading;
  roomSubmit.disabled = loading;
  roomInput.disabled = loading;
  roomRandom.disabled = loading;
  roomSubmitText.textContent = loading ? '正在进入…' : '进入房间';
  $('room-cancel').disabled = loading;
  $('room-x').disabled = loading;
}

function openRoomModal(prefill) {
  if (prefill) roomInput.value = String(prefill).replace(/\D/g, '').slice(0, 6);
  roomError.textContent = '';
  roomModal.hidden = false;
  setJoinLoading(false);
  setTimeout(() => roomInput.focus(), 30);
}

function closeModalIfOpen() {
  if (joinLoading) return;
  closeRoomModal();
}

function openSettings() {
  if (!settingsModal.hidden) return;
  resetInputState();
  sendInputNow();
  syncAudioUi();
  settingsModal.hidden = false;
  setTimeout(() => $('settings-x')?.focus(), 30);
}

function closeSettings() {
  if (settingsModal.hidden) return;
  settingsModal.hidden = true;
  btnSettings?.focus({ preventScroll: true });
}

function resetInputState() {
  keys.clear();
  joy.x = 0;
  joy.y = 0;
  touchSprint = false;
  joyPointerId = null;
  const knob = $('joystick-knob');
  if (knob) {
    knob.style.setProperty('--jx', '0px');
    knob.style.setProperty('--jy', '0px');
  }
  $('touch-sprint')?.classList.remove('is-held');
  for (const b of document.querySelectorAll('.tbtn.is-held')) b.classList.remove('is-held');
}

function clearFloatLayer() {
  floatLayer.innerHTML = '';
}

function hideBanner() {
  clearTimeout(bannerTimer);
  battleBanner.classList.remove('is-show', 'is-sub');
  battleBanner.textContent = '';
}

function showBanner(text, opts = {}) {
  const { sub = false, duration = 820 } = opts;
  clearTimeout(bannerTimer);
  battleBanner.textContent = text;
  battleBanner.classList.toggle('is-sub', sub);
  battleBanner.classList.remove('is-show');
  void battleBanner.offsetWidth;
  battleBanner.classList.add('is-show');
  if (duration > 0) {
    bannerTimer = setTimeout(() => battleBanner.classList.remove('is-show'), duration);
  }
}

function setBattleTip(text, sticky = false, duration = 2600) {
  clearTimeout(battleTipTimer);
  if (!text) {
    battleTip.classList.remove('is-visible');
    battleTip.textContent = '';
    return;
  }
  battleTip.textContent = text;
  battleTip.classList.add('is-visible');
  if (!sticky) battleTipTimer = setTimeout(() => battleTip.classList.remove('is-visible'), duration);
}

function hideBattleOverlays() {
  battleWaitOverlay.hidden = true;
  hideBanner();
  setBattleTip('');
}

function leaveToMenu(message, type = 'info') {
  roomActive = false;
  lastState = null;
  lastPhase = '';
  clearTimeout(resultTimer);
  resultPending = false;
  clearTimeout(bannerTimer);
  clearTimeout(battleTipTimer);
  resetInputState();
  clearFloatLayer();
  hideBattleOverlays();
  battleScene.clearEntities();
  selectOverlay.hidden = true;
  closeRoomModal();
  showScreen('menu');
  audio.setBgm('menu');
  hideConnectionNoteIfReady();
  if (message) showToast(message, type);
}

function hideConnectionNoteIfReady() {
  if (net.ready) hideConnectionNote();
}

function requestLeaveRoom() {
  if (roomActive) net.send({ type: 'leaveRoom' });
  leaveToMenu();
}

function showSelectScreen() {
  closeRoomModal();
  resetInputState();
  clearFloatLayer();
  hideBattleOverlays();
  battleScene.clearEntities();
  clearTimeout(resultTimer);
  resultPending = false;
  showScreen('select');
  audio.setBgm('select');
  selectionDeadline = 0;
  countdownDeadline = 0;
  lastCountdownNumber = null;
}

function beginSelectionDeadline(snap) {
  selectionDeadline = performance.now() + Math.max(0, snap.phaseRemainingMs || 0);
  lastCountdownNumber = null;
  countdownDeadline = 0;
}

/* ------------------------------ 界面刷新 ------------------------------ */
function statusHtml(fighter) {
  if (!fighter) return '';
  const parts = [];
  if (fighter.state === 'dead') {
    parts.push('<span class="status-pill">倒下了</span>');
    return parts.join('');
  }
  if (fighter.brokenRemainingMs > 0) {
    parts.push(`<span class="status-pill is-broken">破防 ${Math.ceil(fighter.brokenRemainingMs / 1000)}s</span>`);
  }
  if (fighter.state === 'fcharge') {
    parts.push(`<span class="status-pill is-charge">蓄力 ${Math.round((fighter.chargeRatio || 0) * 100)}%</span>`);
  } else if (fighter.state === 'frelease') {
    parts.push('<span class="status-pill is-charge">利爪挥出</span>');
  } else if (fighter.state === 'heal') {
    parts.push('<span class="status-pill is-heal">回血中</span>');
  } else if (fighter.state === 'guard') {
    parts.push('<span class="status-pill is-guard">防御中</span>');
  }
  if (fighter.sprinting) parts.push('<span class="status-pill is-sprint">冲刺中</span>');
  if (fighter.invulnRemainingMs > 0) parts.push('<span class="status-pill is-invuln">无敌</span>');
  return parts.join('');
}

function updateSkillbar(me) {
  if (!me || me.hp === undefined) return;
  const cd = me.cooldowns || {};
  for (const chip of desktopSkillbar.querySelectorAll('.skill-chip')) {
    const action = chip.dataset.skill;
    if (action === 'attack') {
      chip.classList.toggle('is-alert', me.state === 'fcharge');
      chip.classList.remove('is-muted');
      continue;
    }
    if (action === 'sprint') {
      chip.classList.toggle('is-muted', me.qi <= 0.5);
      continue;
    }
    const cost = SKILL_COSTS[action] || 0;
    const cooldownKey = SKILL_COOLDOWNS[action];
    const remaining = cooldownKey ? cd[cooldownKey] || 0 : 0;
    chip.classList.toggle('is-muted', (cost > 0 && me.qi < cost) || remaining > 0);
  }
}

function updateTouchHud(me) {
  if (!isTouch || !me || me.hp === undefined) return;
  const state = me.state;
  const cd = me.cooldowns || {};
  const attack = $('touch-attack');
  attack.querySelector('span').textContent = state === 'fcharge' ? '释放' : '攻击';
  attack.classList.toggle('is-release', state === 'fcharge');
  const btnInfo = [
    ['touch-attack', 0, null],
    ['touch-guard', 0, 'guard'],
    ['touch-dodge', RULES.dodge.cost, 'dodge'],
    ['touch-hiss', RULES.hiss.cost, 'hiss'],
    ['touch-charge', RULES.charged.cost, null],
    ['touch-heal', RULES.heal.cost, 'heal'],
  ];
  for (const [id, cost, cdKey] of btnInfo) {
    const btn = $(id);
    if (!btn) continue;
    const cooling = cdKey ? (cd[cdKey] || 0) > 0 : false;
    btn.classList.toggle('is-cooling', cooling);
    if (id !== 'touch-guard' && cost > 0) btn.classList.toggle('is-no-qi', me.qi < cost);
  }
  $('touch-sprint').classList.toggle('is-no-qi', me.qi <= 0.5);
}

function updateBattleHud(snap) {
  const me = getMe(snap);
  const enemy = getOther(snap);
  if (!me || me.hp === undefined) return;
  const enemyIsDummy = Boolean(enemy?.isDummy);
  hudEls.selfName.textContent = CATS[me.cat]?.name || '猫猫';
  hudEls.selfPassive.textContent = CATS[me.cat]?.passiveName || '';
  hudEls.enemyName.textContent = enemyIsDummy ? '木偶' : CATS[enemy?.cat]?.name || '猫猫';
  hudEls.enemyPassive.textContent = enemyIsDummy ? '无限血 · 不还手' : CATS[enemy?.cat]?.passiveName || '';
  const selfPct = clamp((me.hp / Math.max(1, me.maxHp)) * 100, 0, 100);
  hudEls.selfHp.style.width = `${selfPct}%`;
  hudEls.selfHpText.textContent = `${Math.ceil(me.hp)} / ${Math.round(me.maxHp)}`;
  hudEls.selfQi.style.width = `${clamp((me.qi / Math.max(1, me.maxQi)) * 100, 0, 100)}%`;
  hudEls.selfQiText.textContent = `${Math.round(me.qi)}`;
  const selfStatusHtml = statusHtml(me);
  if (hudEls.selfStatus._lastHtml !== selfStatusHtml) {
    hudEls.selfStatus.innerHTML = selfStatusHtml;
    hudEls.selfStatus._lastHtml = selfStatusHtml;
  }

  if (enemy && enemy.hp !== undefined) {
    const pct = clamp((enemy.hp / Math.max(1, enemy.maxHp)) * 100, 0, 100);
    hudEls.enemyHp.style.width = `${pct}%`;
    hudEls.enemyHpText.textContent = enemyIsDummy ? '∞' : `${Math.ceil(enemy.hp)} / ${Math.round(enemy.maxHp)}`;
    hudEls.enemyQi.style.width = enemyIsDummy ? '0%' : `${clamp((enemy.qi / Math.max(1, enemy.maxQi)) * 100, 0, 100)}%`;
    hudEls.enemyQiText.textContent = enemyIsDummy ? '—' : `${Math.round(enemy.qi)}`;
    const enemyStatusHtml = statusHtml(enemy);
    if (hudEls.enemyStatus._lastHtml !== enemyStatusHtml) {
      hudEls.enemyStatus.innerHTML = enemyStatusHtml;
      hudEls.enemyStatus._lastHtml = enemyStatusHtml;
    }
  }

  hudEls.ping.textContent = snap.mode === 'training' ? '训练模式' : net.pingMs != null ? `${net.pingMs} ms` : '-- ms';
  updateSkillbar(me);
  updateTouchHud(me);
  $('btn-training-reset').hidden = snap.mode !== 'training' || snap.phase !== 'playing';
  $('touch-reset').hidden = snap.mode !== 'training' || snap.phase !== 'playing';
}

function overheadPlacement(el, anchor) {
  if (!el || !anchor || anchor.behind) return null;
  const w = el.offsetWidth || (isTouch ? 160 : 250);
  const h = el.offsetHeight || (isTouch ? 80 : 96);
  const half = w / 2 + 10;
  const x = Math.min(window.innerWidth - half, Math.max(half, anchor.x));
  const y = Math.min(window.innerHeight - 52, Math.max(h + (isTouch ? 10 : 14), anchor.y));
  return { x, y, w, h, anchorX: anchor.x, anchorY: anchor.y };
}

function applyOverheadPlacement(el, p) {
  if (!p) {
    el?.classList.remove('is-tracked');
    el?.style.removeProperty('--hud-stem');
    return;
  }
  el.style.left = `${Math.round(p.x)}px`;
  el.style.top = `${Math.round(p.y)}px`;
  const dx = p.anchorX - p.x;
  const leadY = Math.max(0, p.anchorY - p.y);
  const dy = Math.max(1, leadY);
  el.style.setProperty('--hud-stem', `${Math.max(0, Math.round(Math.hypot(dx, dy)))}px`);
  el.style.setProperty('--hud-lean', `${Math.atan2(dx, dy).toFixed(4)}rad`);
  el.style.setProperty('--hud-lead-x', `${Math.round(dx)}px`);
  el.style.setProperty('--hud-lead-y', `${Math.round(leadY)}px`);
  el.classList.add('is-tracked');
}

/** 自动锁定时相机中心瞄准敌方：己方头顶条向左让开，不遮挡敌人和瞄准圈。 */
function keepSelfHudClearOfCenter(p) {
  if (!p) return;
  const clearance = isTouch ? 76 : 110;
  const limit = window.innerWidth / 2 - clearance - p.w / 2;
  p.x = Math.max(p.w / 2 + 10, Math.min(p.x, limit));
}

/** 两张头顶条投影重叠时，把靠上的那张沿屏幕上移并留下细引导线。 */
function separateOverheadPlacements(a, b) {
  if (!a || !b) return;
  const rectsOverlap = (p, q) => Math.abs(p.x - q.x) < (p.w + q.w) / 2 - 4 && p.y > q.y - q.h && q.y > p.y - p.h;
  if (!rectsOverlap(a, b)) return;
  const upper = a.anchorY <= b.anchorY ? a : b;
  const lower = upper === a ? b : a;
  const movedUpY = lower.y - lower.h - 8;
  if (movedUpY - upper.h >= 4) {
    upper.y = movedUpY;
    return;
  }
  // 屏幕顶端空间不够：改为把另一张向下错开（保持其头顶在视口内）。
  const movedDownY = upper.y + 8 + lower.h;
  if (movedDownY <= window.innerHeight - 20) lower.y = Math.max(lower.y, movedDownY);
  else upper.y = Math.max(upper.h + 2, movedUpY);
}

function refreshOverheadHud() {
  const visible =
    currentScreen === 'battle' &&
    lastState &&
    lastState.players &&
    ['countdown', 'playing', 'ended'].includes(lastState.phase);
  if (!visible) {
    overheadCards.self?.classList.remove('is-tracked');
    overheadCards.enemy?.classList.remove('is-tracked');
    return;
  }
  const me = getMe(lastState);
  const other = getOther(lastState);
  const selfA = overheadPlacement(overheadCards.self, me ? battleScene.getOverheadAnchor(me.slot) : null);
  const enemyA = overheadPlacement(overheadCards.enemy, other ? battleScene.getOverheadAnchor(other.slot) : null);
  keepSelfHudClearOfCenter(selfA);
  separateOverheadPlacements(selfA, enemyA);
  applyOverheadPlacement(overheadCards.self, selfA);
  applyOverheadPlacement(overheadCards.enemy, enemyA);
}

function updateBattleWaitOverlay(snap) {
  const me = getMe(snap);
  const other = getOther(snap);
  battleWaitOverlay.hidden = false;
  $('battle-wait-title').textContent = '等待对手准备…';
  $('battle-wait-text').textContent = me?.ready
    ? '你已经准备好了，等对手点击「进入战斗」就会开始倒计时。'
    : other?.ready
      ? '对手已经准备好了，准备进入战斗吧。'
      : '双方点击「进入战斗」后，倒计时开始。';
  if (snap.mode === 'training') {
    $('battle-wait-title').textContent = '准备进入训练场';
    $('battle-wait-text').textContent = '训练场马上就绪…';
  }
}

/* ------------------------------ 流程切换 ------------------------------ */
function onCountdownStart(snap) {
  countdownDeadline = performance.now() + Math.max(0, snap.phaseRemainingMs || 0);
  lastCountdownNumber = null;
  hideBattleOverlays();
  clearFloatLayer();
  resetInputState();
  battleScene.clearEntities();
  audio.setBgm('battle');
  resultPending = false;
  clearTimeout(resultTimer);
}

function onPlayingStart(snap, prevPhase) {
  if (prevPhase === 'countdown' || prevPhase !== 'playing') {
    showBanner('开战！', { duration: 780 });
    audio.playSfx('go');
  }
  lastCountdownNumber = null;
  countdownDeadline = 0;
  if (snap.mode === 'training') {
    setBattleTip('视角已锁定木偶 · 木偶不会还手，用「重置木偶」可重练', false, 3600);
  } else {
    setBattleTip('视角已锁定对手 · 打空对手的血条，就能拿下这一局！', false, 2400);
  }
}

function onEnded(snap) {
  resetInputState();
  hideBanner();
  battleWaitOverlay.hidden = true;
  setBattleTip('');
  clearTimeout(resultTimer);
  resultPending = true;
  resultTimer = setTimeout(() => {
    if (roomActive && lastState?.phase === 'ended') showResultScreen();
  }, 960);
}

function showResultScreen() {
  if (!lastState || lastState.phase !== 'ended' || !roomActive) return;
  resultPending = false;
  clearTimeout(resultTimer);
  const snap = lastState;
  const me = getMe(snap);
  const won = snap.winnerSlot === snap.you;
  screenResult.classList.toggle('is-win', won);
  screenResult.classList.toggle('is-lose', !won);
  $('result-eyebrow').textContent = won ? 'VICTORY' : 'DEFEAT';
  $('result-title').textContent = won ? '胜利！' : '失败';
  $('result-desc').textContent = won
    ? '王座、奖杯和肥鱼，都是你的。'
    : '没关系，猫猫也会摔跤。\n拍拍灰，再来一局吧。';
  showScreen('result');
  if (me) resultScene.show(won, me.cat, me.skin);
  resultScene.resize();
  audio.setBgm(won ? 'victory' : 'defeat');
  battleScene.clearEntities();
  clearFloatLayer();
  hideBattleOverlays();
  updateResultWaitUi(snap);
}

function updateResultWaitUi(snap) {
  if (!snap || snap.phase !== 'ended') return;
  const votes = snap.rematchVotes || [false, false];
  const my = Boolean(votes[snap.you]);
  const other = Boolean(votes[1 - snap.you]);
  if (my) {
    btnRematch.disabled = true;
    btnRematch.textContent = '已申请 · 等待对手';
  } else {
    btnRematch.disabled = false;
    btnRematch.innerHTML = '再来一局 <span aria-hidden="true">→</span>';
  }
  if (my && !other) resultWait.textContent = '已申请再来一局，等待对手同意…';
  else if (!my && other) resultWait.textContent = '对手想再来一局！点击「再来一局」同意吧。';
  else if (my && other) resultWait.textContent = '双方都同意啦，马上重新选猫猫…';
  else resultWait.textContent = '';
}

/* ------------------------------ 事件处理 ------------------------------ */
function handleFloatText({ x, y, z, text, type }) {
  const p = battleScene.projectPoint(x, y, z);
  if (p.behind) return;
  const node = document.createElement('div');
  node.className = `float-text type-${type || 'info'}`;
  node.textContent = text;
  node.style.left = `${p.x + (Math.random() - 0.5) * 24}px`;
  node.style.top = `${p.y}px`;
  floatLayer.appendChild(node);
  setTimeout(() => node.remove(), 1050);
  while (floatLayer.children.length > 18) floatLayer.firstElementChild.remove();
}

function playEventAudio(ev, snap) {
  switch (ev.type) {
    case 'attackStart':
      audio.playSfx('slash');
      break;
    case 'hit':
      if (ev.kind === 'charged') audio.playSfx('hitHeavy');
      else audio.playSfx(ev.target === snap.you ? 'hurt' : 'hit');
      break;
    case 'perfectDefense':
      audio.playSfx('perfect');
      break;
    case 'evaded':
      audio.playSfx('evade');
      break;
    case 'hiss':
      audio.playSfx('hiss');
      if (ev.hit) audio.playSfx('broken', 0.42);
      break;
    case 'chargeStart':
      audio.playSfx('chargeStart');
      break;
    case 'chargeRelease':
      audio.playSfx('heavy');
      break;
    case 'chargeInterrupted':
      audio.playSfx('broken', 0.36);
      break;
    case 'dodge':
      audio.playSfx('dodge');
      break;
    case 'healStart':
      audio.playLaoWu();
      break;
    case 'healInterrupted':
      audio.playSfx('broken', 0.45);
      break;
    case 'healEnd':
      audio.playSfx('healEnd');
      break;
    default:
      break;
  }
}

function handleEvents(events, snap) {
  for (const ev of events || []) {
    if (ev.type === 'autoSelected') {
      if (ev.slot === snap.you) {
        showToast(`时间到！系统自动帮你选了 ${CATS[ev.cat]?.name || '一只猫猫'}`, 'info', 3000);
      } else {
        showToast('对手没有选择，系统已自动帮 TA 选好猫猫', 'info', 2400);
      }
    }
    if (ev.type === 'hit' && ev.target === snap.you && isTouch) {
      try {
        navigator.vibrate?.(18);
      } catch {
        // ignore
      }
    }
    if (ev.type === 'arenaChanged') {
      const label = arenaDisplayLabel(ev.arenaId, ev.time, ev.festive);
      festiveToastRevision = snap.arenaRevision ?? 0;
      if (ev.bySlot === snap.you) {
        showToast(`${ev.festive ? '🎄 ' : ''}背景已切换：${label}`, 'good', 2200);
      } else {
        showToast(`${ev.festive ? '🎄 ' : ''}房主切换了背景：${label}`, 'info', 2200);
      }
    }
    if (ev.type === 'trainingReset') {
      clearFloatLayer();
      needCameraReset = true;
      showToast('训练状态已重置：血量、哈气与木偶都恢复啦', 'info', 1900);
    }
    playEventAudio(ev, snap);
    battleScene.handleEvent(ev);
  }
  if (needCameraReset) {
    needCameraReset = false;
    battleScene.snapCameraLock();
    sendInputNow();
  }
}

function onState(snap) {
  if (!roomActive) return;
  const prevPhase = lastPhase;
  lastPhase = snap.phase;
  lastState = snap;
  const phase = snap.phase;
  const me = getMe(snap);
  const other = getOther(snap);
  applyServerArena(snap, { announce: currentScreen === 'battle' || phase !== 'selecting' });

  if (phase === 'waiting' || phase === 'selecting') {
    if (currentScreen !== 'select') showSelectScreen();
    if (phase === 'selecting' && prevPhase !== 'selecting') beginSelectionDeadline(snap);
    updateSelectionUi(snap);
  } else if (phase === 'prep') {
    if (currentScreen !== 'select' && currentScreen !== 'battle') showSelectScreen();
    if (currentScreen === 'select') {
      updateSelectionUi(snap);
    } else {
      battleScene.applySnapshot(snap);
      updateBattleHud(snap);
      updateBattleWaitOverlay(snap);
    }
  } else if (phase === 'countdown') {
    if (currentScreen !== 'battle') showScreen('battle');
    if (prevPhase !== 'countdown') onCountdownStart(snap);
    battleScene.applySnapshot(snap);
    updateBattleHud(snap);
    battleWaitOverlay.hidden = true;
  } else if (phase === 'playing') {
    if (currentScreen !== 'battle') showScreen('battle');
    if (prevPhase !== 'playing') onPlayingStart(snap, prevPhase);
    battleScene.applySnapshot(snap);
    updateBattleHud(snap);
    battleWaitOverlay.hidden = true;
  } else if (phase === 'ended') {
    if (currentScreen === 'battle') {
      battleScene.applySnapshot(snap);
      updateBattleHud(snap);
      if (prevPhase !== 'ended') onEnded(snap);
    } else if (currentScreen === 'result') {
      updateResultWaitUi(snap);
    }
  }

  handleEvents(snap.events, snap);
}

/* ---------------------------- 服务端 / 网络事件 ---------------------------- */
function onServerError(msg) {
  if (!roomModal.hidden) {
    roomError.textContent = msg.message || '无法进入房间';
    setJoinLoading(false);
    roomActive = false;
  } else {
    showToast(msg.message || '操作失败', 'error');
  }
}

function onRoomClosed(msg) {
  if (!roomActive && currentScreen === 'menu') return;
  const message = msg.message || '对手离开了房间';
  leaveToMenu(message, 'info');
}

function onSocketClose() {
  showConnectionNote('连接已断开，正在重新连接…');
  if (roomActive || currentScreen !== 'menu') {
    leaveToMenu('与服务器的连接断开了，正在重新连接…', 'error');
  }
}

/* ------------------------------ 输入系统 ------------------------------ */
function sendAction(action) {
  if (!lastState || lastState.phase !== 'playing' || currentScreen !== 'battle') return;
  // 关键：先在同一帧内做本地动作预测（动画/特效即时出现），再发送给服务端校验同步。
  // 这样玩家按键→画面的本地反馈不依赖网络 RTT，可稳定控制在 1 帧内（144Hz 约 7ms，60Hz 约 16ms）。
  battleScene.predictAction?.(action);
  net.send({ type: 'action', action });
}

function buildInputMessage() {
  let strafe = 0;
  let forward = 0;
  let sprint = false;
  if (isTouch) {
    strafe = joy.x;
    forward = joy.y;
    sprint = touchSprint;
  } else {
    if (keys.has('KeyW')) forward += 1;
    if (keys.has('KeyS')) forward -= 1;
    if (keys.has('KeyD')) strafe += 1;
    if (keys.has('KeyA')) strafe -= 1;
    sprint = keys.has('ShiftLeft') || keys.has('ShiftRight');
  }
  const len = Math.hypot(strafe, forward);
  if (len > 1) {
    strafe /= len;
    forward /= len;
  }
  const yaw = battleScene.getAimYaw();
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  return {
    type: 'input',
    // 相机朝向 (sin yaw, cos yaw)，屏幕右方向 = (-cos yaw, sin yaw)
    x: forward * sy - strafe * cy,
    z: forward * cy + strafe * sy,
    sprint,
    yaw,
  };
}

let lastInputSentAt = 0;
function sendInputNow(force = false) {
  if (!lastState) return;
  const phase = lastState.phase;
  if (currentScreen === 'battle' && (phase === 'playing' || phase === 'countdown')) {
    const now = performance.now();
    if (!force && now - lastInputSentAt < 10) return;
    lastInputSentAt = now;
    net.send(buildInputMessage());
  }
}

function updateJoystickFromEvent(e) {
  const zone = $('joystick-zone');
  const rect = zone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  let dx = e.clientX - cx;
  let dy = e.clientY - cy;
  const max = Math.max(20, rect.width * 0.29);
  const dist = Math.hypot(dx, dy);
  if (dist > max) {
    dx = (dx / dist) * max;
    dy = (dy / dist) * max;
  }
  joy.x = dx / max;
  joy.y = -dy / max;
  const knob = $('joystick-knob');
  knob.style.setProperty('--jx', `${dx}px`);
  knob.style.setProperty('--jy', `${dy}px`);
}

function resetJoystick() {
  joyPointerId = null;
  joy.x = 0;
  joy.y = 0;
  const knob = $('joystick-knob');
  if (knob) {
    knob.style.setProperty('--jx', '0px');
    knob.style.setProperty('--jy', '0px');
  }
}

function setupTouchControls() {
  const zone = $('joystick-zone');
  zone.addEventListener('pointerdown', (e) => {
    if (joyPointerId !== null) return;
    e.preventDefault();
    joyPointerId = e.pointerId;
    try {
      zone.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    updateJoystickFromEvent(e);
    sendInputNow(true);
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId !== joyPointerId) return;
    e.preventDefault();
    updateJoystickFromEvent(e);
    sendInputNow();
  });
  const endJoy = (e) => {
    if (e.pointerId !== joyPointerId) return;
    resetJoystick();
    sendInputNow(true);
  };
  zone.addEventListener('pointerup', endJoy);
  zone.addEventListener('pointercancel', endJoy);
  zone.addEventListener('lostpointercapture', endJoy);

  for (const btn of document.querySelectorAll('.tbtn[data-action]')) {
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      btn.classList.add('is-held');
      sendAction(btn.dataset.action);
      setTimeout(() => btn.classList.remove('is-held'), 140);
    });
  }

  const sprintBtn = $('touch-sprint');
  const endSprint = (e) => {
    if (e && e.pointerId !== undefined) {
      try {
        if (sprintBtn.hasPointerCapture(e.pointerId)) sprintBtn.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
    touchSprint = false;
    sprintBtn.classList.remove('is-held');
    sendInputNow(true);
  };
  sprintBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    touchSprint = true;
    sprintBtn.classList.add('is-held');
    sendInputNow(true);
    try {
      sprintBtn.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  });
  sprintBtn.addEventListener('pointerup', endSprint);
  sprintBtn.addEventListener('pointercancel', endSprint);
  sprintBtn.addEventListener('lostpointercapture', endSprint);

  $('touch-leave').addEventListener('click', () => {
    audio.playSfx('click');
    requestLeaveRoom();
  });
  $('touch-reset').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (lastState?.mode === 'training' && lastState?.phase === 'playing') {
      net.send({ type: 'resetTraining' });
    }
  });
}

function setupBattlePointerControls() {
  battleCanvas.addEventListener('mousedown', (e) => {
    if (isTouch) return;
    if (currentScreen !== 'battle') return;
    if (e.button !== 0 && e.button !== 2) return;
    e.preventDefault();
    if (lastState?.phase === 'playing') {
      sendAction(e.button === 0 ? 'attack' : 'guard');
    }
  });

  document.addEventListener('contextmenu', (e) => {
    if (currentScreen === 'battle') e.preventDefault();
  });
}

function setupKeyboard() {
  window.addEventListener(
    'keydown',
    (e) => {
      const t = e.target;
      if (e.code === 'Escape') {
        if (!settingsModal.hidden) {
          closeSettings();
          return;
        }
        if (!roomModal.hidden && !joinLoading) closeRoomModal();
        return;
      }
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (!settingsModal.hidden) return;
      if (currentScreen === 'menu' && e.code === 'Enter' && roomModal.hidden) {
        // 主菜单回车直接打开房间号窗口，方便键盘玩家
        if (document.activeElement === document.body) openRoomModal();
        return;
      }
      if (currentScreen !== 'battle') return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ShiftLeft', 'ShiftRight'].includes(e.code)) {
        const isNew = !keys.has(e.code);
        keys.add(e.code);
        if (isNew) sendInputNow(true);
      }
      if (e.code === 'Space') {
        e.preventDefault();
        if (!e.repeat) keys.add('Space');
      }
      if (e.repeat) return;
      if (lastState?.phase !== 'playing') return;
      if (e.code === 'Space') sendAction('dodge');
      else if (e.code === 'KeyE') sendAction('hiss');
      else if (e.code === 'KeyF') sendAction('charge');
      else if (e.code === 'KeyQ') sendAction('heal');
    },
    { passive: false },
  );
  window.addEventListener('keyup', (e) => {
    const had = keys.delete(e.code);
    if (e.code === 'Space') keys.delete('Space');
    if (had) sendInputNow(true);
  });
  window.addEventListener('blur', () => {
    keys.clear();
    resetJoystick();
    touchSprint = false;
    $('touch-sprint')?.classList.remove('is-held');
  });
}

/* ------------------------------ 按钮绑定 ------------------------------ */
function bindUi() {
  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('button');
    if (!btn || btn.disabled || btn.classList.contains('tbtn')) return;
    audio.playSfx('click');
    playClickRipple(btn, e);
  });

  volumeSlider.addEventListener('input', () => {
    audio.setVolume(Number(volumeSlider.value) / 100);
    syncAudioUi();
  });
  btnMute.addEventListener('click', () => {
    audio.toggleMute();
    syncAudioUi();
  });
  btnSettings.addEventListener('click', openSettings);
  $('settings-x').addEventListener('click', closeSettings);
  $('settings-done').addEventListener('click', closeSettings);
  $('settings-backdrop').addEventListener('click', closeSettings);
  hitVolumeSlider.addEventListener('input', () => {
    audio.setHitVolume(Number(hitVolumeSlider.value) / 100);
    syncAudioUi();
  });
  hitVolumeSlider.addEventListener('change', () => audio.playSfx('hit', 0.65));
  sensitivitySlider.addEventListener('input', () => {
    mouseSensitivity = clamp(Number(sensitivitySlider.value), 20, 200);
    localStorage.setItem('hakimi.mouseSensitivity', String(Math.round(mouseSensitivity)));
    syncAudioUi();
  });
  qualityOptionsEl?.addEventListener('click', (e) => {
    const pill = e.target.closest?.('.quality-pill');
    if (!pill || !pill.dataset.quality) return;
    if (pill.dataset.quality === qualityPreset) return;
    setQualityPreset(pill.dataset.quality, { announce: true });
  });
  comfortToggleEl?.addEventListener('click', () => {
    setComfortMode(!comfortMode, { announce: true });
  });

  $('btn-start').addEventListener('click', () => openRoomModal());
  $('btn-training').addEventListener('click', () => {
    if (roomActive) return;
    roomActive = true;
    net.send({ type: 'training' });
  });
  $('btn-exit').addEventListener('click', () => {
    audio.stopBgm();
    exitScreen.hidden = false;
    try {
      window.close();
    } catch {
      // ignore
    }
  });
  $('btn-exit-back').addEventListener('click', () => {
    exitScreen.hidden = true;
    audio.unlock();
    audio.setBgm('menu');
  });

  $('room-form').addEventListener('submit', (e) => {
    e.preventDefault();
    if (joinLoading) return;
    const code = roomInput.value.trim();
    if (!/^\d{4,6}$/.test(code)) {
      roomError.textContent = '请输入 4–6 位数字房间号';
      roomInput.focus();
      return;
    }
    roomError.textContent = '';
    setJoinLoading(true);
    roomActive = true;
    net.send({ type: 'joinRoom', code });
  });
  roomInput.addEventListener('input', () => {
    roomInput.value = roomInput.value.replace(/\D/g, '').slice(0, 6);
    roomError.textContent = '';
  });
  roomRandom.addEventListener('click', () => {
    roomInput.value = String(1000 + Math.floor(Math.random() * 9000));
    roomInput.focus();
    roomError.textContent = '';
  });
  $('room-cancel').addEventListener('click', closeModalIfOpen);
  $('room-x').addEventListener('click', closeModalIfOpen);
  $('room-backdrop').addEventListener('click', closeModalIfOpen);

  $('btn-select-back').addEventListener('click', requestLeaveRoom);
  $('btn-overlay-leave').addEventListener('click', requestLeaveRoom);
  $('btn-copy-room').addEventListener('click', () => lastState?.room && copyText(lastState.room));
  $('btn-overlay-copy').addEventListener('click', () => lastState?.room && copyText(lastState.room));

  btnSelectLock.addEventListener('click', () => {
    if (!lastState || lastState.phase !== 'selecting') return;
    const me = getMe(lastState);
    if (!me || me.locked) return;
    btnSelectLock.disabled = true;
    net.send({ type: 'lock' });
  });

  btnEnterBattle.addEventListener('click', () => {
    if (!lastState || lastState.phase !== 'prep' || !roomActive) return;
    const me = getMe(lastState);
    if (!me || me.ready) return;
    audio.setBgm('battle');
    showScreen('battle');
    battleScene.clearEntities();
    battleScene.applySnapshot(lastState);
    clearFloatLayer();
    updateBattleHud(lastState);
    updateBattleWaitOverlay(lastState);
    net.send({ type: 'ready' });
  });

  $('btn-battle-leave').addEventListener('click', requestLeaveRoom);
  const onArenaSwitchClick = () => {
    if (!lastState || !roomActive) return;
    if (!isArenaHost()) {
      showToast('只有房主可以更换背景', 'info', 1700);
      return;
    }
    const cur = arenaState.id || battleScene.getArena();
    const idx = WARM_ARENA_IDS.indexOf(cur);
    const next = WARM_ARENA_IDS[(idx + 1) % WARM_ARENA_IDS.length];
    net.send({ type: 'setArena', arenaId: next });
  };
  $('btn-arena')?.addEventListener('click', onArenaSwitchClick);
  $('btn-prep-arena')?.addEventListener('click', onArenaSwitchClick);
  $('btn-training-reset').addEventListener('click', () => {
    if (lastState?.mode === 'training' && lastState.phase === 'playing') net.send({ type: 'resetTraining' });
  });

  btnRematch.addEventListener('click', () => {
    if (!lastState || lastState.phase !== 'ended') return;
    net.send({ type: 'rematch' });
    btnRematch.disabled = true;
    btnRematch.textContent = '等待对手…';
    resultWait.textContent = '已申请再来一局，等待对手同意…';
  });
  $('btn-result-home').addEventListener('click', requestLeaveRoom);

  // 触屏操作需要单独绑定 pointer 事件，不使用 click。
  setupTouchControls();
  setupBattlePointerControls();
  setupKeyboard();
}

/* ------------------------------ 时钟 / 主循环 ------------------------------ */
function updateUiClock() {
  if (!lastState) return;
  if (lastState.phase === 'selecting' && lastState.mode === 'online' && currentScreen === 'select') {
    const remain = Math.max(0, selectionDeadline - performance.now());
    selectTimerNum.textContent = String(Math.ceil(remain / 1000));
    timerChip.classList.toggle('is-urgent', remain <= 10000 && remain > 0);
  }
  if (lastState.phase === 'countdown' && currentScreen === 'battle') {
    const remain = countdownDeadline - performance.now();
    const n = Math.ceil(remain / 1000);
    if (remain > 0 && n !== lastCountdownNumber) {
      lastCountdownNumber = n;
      showBanner(String(n));
      audio.playSfx('count');
    }
  }
}

function init() {
  buildSelectionUi();
  bindUi();
  syncAudioUi();
  renderSelectionContent();
  showScreen('menu');
  audio.setBgm('menu');
  showConnectionNote('正在连接服务器…');

  net.on('open', () => {
    hideConnectionNote();
  });
  net.on('reconnecting', () => {
    showConnectionNote('连接已断开，正在重新连接…');
  });
  net.on('close', onSocketClose);
  net.on('state', onState);
  net.on('error', onServerError);
  net.on('roomClosed', onRoomClosed);
  net.on('ping', (ms) => {
    if (currentScreen === 'battle' && lastState) {
      hudEls.ping.textContent = lastState.mode === 'training' ? '训练模式' : `${ms} ms`;
    }
  });
  net.connect();

  setInterval(updateUiClock, 100);
  // 移动输入 60Hz 发送（16ms），并在按键/摇杆事件发生时立即补发一次，降低移动响应延迟。
  setInterval(() => sendInputNow(), 16);
  setInterval(updatePerfHud, 300);
  // 每帧跟随投影：血条/哈气条钉在猫头顶上，而不是固定在屏幕角落。
  const overheadLoop = () => {
    refreshOverheadHud();
    requestAnimationFrame(overheadLoop);
  };
  requestAnimationFrame(overheadLoop);

  const roomParam = query.get('room');
  if (roomParam && /^\d{4,6}$/.test(roomParam)) roomInput.value = roomParam;

  // 调试和自动化测试用的只读入口（不会暴露任何危险操作）。
  window.__HAKIMI__ = {
    net,
    audio,
    scenes: { menuScene, selectScene, battleScene, resultScene },
    getState: () => lastState,
    getScreen: () => currentScreen,
    getArena: () => ({ ...arenaState, isHost: isArenaHost() }),
    getLocalArena: () => battleScene.getArenaState(),
    isTouch,
    getSettings: () => ({
      volume: audio.volume,
      hitVolume: audio.hitVolume,
      muted: audio.muted,
      mouseSensitivity,
      quality: qualityPreset,
      comfort: comfortMode,
    }),
    getPerf: () => battleScene.getPerf(),
    setQuality: (name) => {
      setQualityPreset(name);
      return qualityPreset;
    },
    setComfort: (on) => {
      setComfortMode(on);
      return comfortMode;
    },
  };
}

init();
