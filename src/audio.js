/**
 * 音乐与音效：BGM 与提示音为原创合成；战斗与猫咪叫声使用 CC0 的真实录音片段
 * （裁剪/归一化见 scripts/process_cat_sounds.py 与 docs/AUDIO_CREDITS.md）。
 */
const BATTLE_SFX = new Set([
  'slash',
  'heavy',
  'hit',
  'hitHeavy',
  'perfect',
  'dodge',
  'hiss',
  'chargeStart',
  'chargeRelease',
  'healStart',
  'healEnd',
  'broken',
  'evade',
  'hurt',
  'laowu',
]);

export class AudioManager {
  constructor() {
    this.volume = this._readNumber('hakimi.volume', 0.7);
    this.hitVolume = this._readNumber('hakimi.hitVolume', 1);
    this.muted = localStorage.getItem('hakimi.muted') === '1';
    this.unlocked = false;
    this.currentBgm = null;
    this.bgm = {};
    this.bgmGain = {
      menu: 0.62,
      select: 0.5,
      battle: 0.46,
      victory: 0.82,
      defeat: 0.82,
    };
    const bgmFiles = {
      menu: 'menu.wav',
      select: 'select.wav',
      battle: 'battle.wav',
      victory: 'victory.wav',
      defeat: 'defeat.wav',
    };
    for (const [name, file] of Object.entries(bgmFiles)) {
      const a = new Audio(`/audio/${file}`);
      // 首次进入页面只预取主菜单音乐，其余音乐/音效按需加载，手机流量也更友好。
      a.preload = name === 'menu' ? 'auto' : 'none';
      a.loop = name === 'menu' || name === 'select' || name === 'battle';
      a.volume = this._bgmVolume(name);
      this.bgm[name] = a;
    }
    this.sfx = {};
    this.sfxBaseVolume = {
      click: 0.86,
      count: 0.7,
      go: 0.9,
      slash: 0.72,
      heavy: 0.8,
      hit: 0.9,
      hitHeavy: 1,
      perfect: 0.95,
      dodge: 0.7,
      hiss: 0.9,
      chargeStart: 0.7,
      chargeRelease: 0.85,
      healStart: 0.8,
      healEnd: 0.65,
      broken: 0.8,
      evade: 0.7,
      hurt: 0.9,
      laowu: 1,
    };
    const sfxFiles = {
      click: 'click.wav',
      count: 'count.wav',
      go: 'go.wav',
      slash: 'slash.wav',
      heavy: 'heavy.wav',
      hit: 'hit.wav',
      hitHeavy: 'hit-heavy.wav',
      perfect: 'perfect.wav',
      dodge: 'dodge.wav',
      hiss: 'hiss.wav',
      chargeStart: 'charge-start.wav',
      chargeRelease: 'charge-release.wav',
      healStart: 'heal-start.wav',
      healEnd: 'heal-end.wav',
      broken: 'broken.wav',
      evade: 'evade.wav',
      hurt: 'hurt.wav',
      laowu: 'laowu.wav',
    };
    for (const [name, file] of Object.entries(sfxFiles)) {
      const a = new Audio(`/audio/${file}`);
      a.preload = 'none';
      this.sfx[name] = a;
    }
    // 首次点击/触摸后解锁声音
    const unlock = () => {
      this.unlock();
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
    };
    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock);
  }

  _readNumber(key, fallback) {
    const raw = Number.parseFloat(localStorage.getItem(key) ?? '');
    return Number.isFinite(raw) ? Math.max(0, Math.min(1, raw)) : fallback;
  }

  _effective() {
    return this.muted ? 0 : this.volume;
  }

  _bgmVolume(name) {
    return this._effective() * (this.bgmGain[name] ?? 0.55);
  }

  unlock() {
    if (this.unlocked) return;
    this.unlocked = true;
    if (this.currentBgm) {
      const a = this.bgm[this.currentBgm];
      a.play().catch(() => {});
    }
  }

  setBgm(name) {
    if (!this.bgm[name]) return;
    if (this.currentBgm === name) return;
    for (const [n, a] of Object.entries(this.bgm)) {
      if (n !== name) a.pause();
    }
    this.currentBgm = name;
    const a = this.bgm[name];
    try {
      a.currentTime = 0;
    } catch {
      // ignore
    }
    a.volume = this._bgmVolume(name);
    if (this.unlocked) a.play().catch(() => {});
  }

  stopBgm() {
    for (const a of Object.values(this.bgm)) a.pause();
    this.currentBgm = null;
  }

  playSfx(name, gain = 1) {
    const base = this.sfx[name];
    if (!base) return;
    if (this.muted || this.volume <= 0.001) return;
    try {
      const a = base.cloneNode(true);
      const hitGain = BATTLE_SFX.has(name) ? this.hitVolume : 1;
      a.volume = Math.max(
        0,
        Math.min(1, this.volume * hitGain * (this.sfxBaseVolume[name] ?? 0.8) * gain),
      );
      a.play().catch(() => {});
    } catch {
      // 部分浏览器不支持 cloneNode 之后的 play；忽略即可
    }
  }

  /**
   * “老吴老吴”是形容猫咪“嗷呜嗷呜”叫的梗：
   * 这里不再用 TTS 念字，而是播放真实猫咪的两连嗷呜录音。
   */
  playLaoWu() {
    this.playSfx('laowu');
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    localStorage.setItem('hakimi.volume', String(this.volume));
    if (this.volume > 0 && this.muted) {
      // 拖动音量时自动解除静音
      this.muted = false;
      localStorage.setItem('hakimi.muted', '0');
    }
    this.applyVolumes();
  }

  setHitVolume(v) {
    this.hitVolume = Math.max(0, Math.min(1, v));
    localStorage.setItem('hakimi.hitVolume', String(this.hitVolume));
  }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('hakimi.muted', this.muted ? '1' : '0');
    this.applyVolumes();
    return this.muted;
  }

  setMuted(m) {
    this.muted = Boolean(m);
    localStorage.setItem('hakimi.muted', this.muted ? '1' : '0');
    this.applyVolumes();
  }

  applyVolumes() {
    for (const [name, a] of Object.entries(this.bgm)) {
      a.volume = this._bgmVolume(name);
    }
  }
}
