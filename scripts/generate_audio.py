"""生成《哈基米》的原创 BGM、提示音和部分界面音效（纯 numpy 合成）。

战斗/Q/E 的猫咪叫声另由 scripts/process_cat_sounds.py 从 CC0 真实猫叫录音制作；
下面 CAT_RECORDING_FILES 中的文件会被 save() 跳过，避免重跑本脚本时覆盖真实猫叫。
"""
from __future__ import annotations

import math
import wave
from pathlib import Path

import numpy as np

SR = 22050
OUT = Path(__file__).resolve().parent.parent / "public" / "audio"
OUT.mkdir(parents=True, exist_ok=True)
TAU = 2 * math.pi

CAT_RECORDING_FILES = {
    "hiss.wav", "slash.wav", "heavy.wav", "hit.wav", "hit-heavy.wav",
    "hurt.wav", "evade.wav", "charge-start.wav", "laowu.wav",
}


def hz(midi: float) -> float:
    return 440.0 * (2 ** ((midi - 69) / 12))


def tt(dur: float) -> np.ndarray:
    return np.arange(int(round(dur * SR)), dtype=np.float64) / SR


def fade(sig: np.ndarray, attack: float = 0.004, release: float = 0.03) -> np.ndarray:
    n = len(sig)
    out = sig.copy()
    a = min(n, int(attack * SR))
    r = min(n, int(release * SR))
    if a > 0:
        out[:a] *= np.linspace(0, 1, a) ** 0.7
    if r > 0:
        out[-r:] *= np.linspace(1, 0, r) ** 1.3
    return out


def pluck(freq: float, dur: float, bright: float = 1.0) -> np.ndarray:
    t = tt(dur)
    sig = np.zeros_like(t)
    for h in range(1, 6):
        sig += np.sin(TAU * freq * h * t + 0.17 * h) * (bright / h) ** 1.15 * np.exp(-t * (3.1 + 1.5 * h))
    sig *= np.minimum(1, t / 0.006)
    return fade(sig * np.exp(-t / (dur * 0.75)), 0.002, 0.025)


def bell(freq: float, dur: float, tint: float = 1.0) -> np.ndarray:
    t = tt(dur)
    sig = np.zeros_like(t)
    for ratio, amp, decay in [(1, 1, 3.0), (2.0, 0.36, 4.3), (3.01, 0.18, 5.8), (4.16, 0.08, 8.0)]:
        sig += np.sin(TAU * freq * ratio * t) * amp * np.exp(-t * decay * tint)
    sig *= np.minimum(1, t / 0.004)
    return fade(sig, 0.002, 0.03)


def lead_synth(freq: float, dur: float) -> np.ndarray:
    t = tt(dur)
    sig = (
        np.sin(TAU * freq * t)
        + 0.34 * np.sin(TAU * freq * 2 * t + 0.2)
        + 0.16 * np.sin(TAU * freq * 3 * t + 0.5)
        + 0.06 * np.sin(TAU * freq * 4 * t)
    )
    sig *= np.minimum(1, t / 0.012) * np.exp(-t * 2.0)
    return fade(sig, 0.003, 0.04)


def soft_lead(freq: float, dur: float) -> np.ndarray:
    t = tt(dur)
    vib = np.sin(TAU * 5.2 * t) * 0.2
    sig = np.sin(TAU * freq * t + vib) + 0.26 * np.sin(TAU * freq * 2 * t) + 0.08 * np.sin(TAU * freq * 3 * t)
    env = np.minimum(1, t / 0.02) * (0.6 + 0.4 * np.exp(-t * 2.6))
    return fade(sig * env, 0.004, 0.04)


def pad_chord(freqs, dur: float, attack: float = 0.45, release: float = 0.65) -> np.ndarray:
    t = tt(dur)
    sig = np.zeros_like(t)
    for i, f in enumerate(freqs):
        sig += np.sin(TAU * f * t + i * 0.4) * 0.8
        sig += np.sin(TAU * f * 1.004 * t + i * 1.1) * 0.45
        sig += np.sin(TAU * f * 0.5 * t + i * 0.8) * 0.18
    env = np.minimum(1, t / max(0.01, attack)) * np.minimum(1, (dur - t) / max(0.01, release))
    env = np.clip(env, 0, 1) ** 1.2
    return sig * env / max(1, len(freqs))


def bass_note(freq: float, dur: float) -> np.ndarray:
    t = tt(dur)
    sig = np.sin(TAU * freq * t) + 0.26 * np.sin(TAU * freq * 2 * t) + 0.07 * np.sin(TAU * freq * 3 * t)
    env = np.minimum(1, t / 0.012) * (0.55 + 0.45 * np.exp(-t * 7.0))
    return fade(sig * env, 0.003, 0.04)


def kick(dur: float = 0.3, punch: float = 1.0) -> np.ndarray:
    t = tt(dur)
    freq = 46 + 95 * np.exp(-t * 28)
    phase = TAU * np.cumsum(freq) / SR
    sig = np.sin(phase) * np.exp(-t * 18) * punch
    if len(sig) > 20:
        sig[:20] += np.random.default_rng(2).normal(0, 0.12, 20)
    return fade(sig, 0.002, 0.025)


def snare(dur: float = 0.22, gain: float = 1.0) -> np.ndarray:
    t = tt(dur)
    rng = np.random.default_rng(4)
    noise = rng.normal(0, 1, len(t))
    noise = np.concatenate([[0], np.diff(noise)])[: len(t)]
    env = np.exp(-t * 28) * gain
    sig = noise * env * 0.46 + np.sin(TAU * 183 * t) * np.exp(-t * 40) * 0.38
    return fade(sig, 0.001, 0.02)


def hat(dur: float = 0.075, gain: float = 1.0) -> np.ndarray:
    t = tt(dur)
    rng = np.random.default_rng(5)
    noise = rng.normal(0, 1, len(t))
    noise = np.concatenate([np.zeros(2), np.diff(noise, n=2)])
    return fade(noise * np.exp(-t * 68) * 0.21 * gain, 0.001, 0.018)


def shaker(dur: float = 0.13, gain: float = 1.0) -> np.ndarray:
    t = tt(dur)
    rng = np.random.default_rng(6)
    n = rng.normal(0, 1, len(t))
    n = np.convolve(n, np.ones(4) / 4, mode="same")
    env = np.minimum(1, t / 0.013) * np.exp(-t * 32)
    return fade(n * env * 0.18 * gain, 0.002, 0.02)


def add_wrap(buf: np.ndarray, sig: np.ndarray, at_sec: float, gain: float = 1.0) -> None:
    """把 sig 加进循环 buffer；超出末尾自动回绕，保证首尾无缝。"""
    n = len(buf)
    s = int(round(at_sec * SR)) % n
    s = (s + n) % n
    m = len(sig)
    if n == 0 or m == 0:
        return
    if m > n:
        reps = m // n + 1
        for r in range(reps):
            add_wrap(buf, sig[r * n : (r + 1) * n], (s + r * n) / SR, gain)
        return
    end = s + m
    if end <= n:
        buf[s:end] += sig * gain
    else:
        k = n - s
        buf[s:] += sig[:k] * gain
        buf[: m - k] += sig[k:] * gain


def add_plain(buf: np.ndarray, sig: np.ndarray, at_sec: float, gain: float = 1.0) -> None:
    s = int(round(at_sec * SR))
    if s >= len(buf):
        return
    m = min(len(sig), len(buf) - s)
    if m > 0:
        buf[s : s + m] += sig[:m] * gain


def echo_wrap(buf: np.ndarray, delay: float, gain: float) -> np.ndarray:
    out = buf.copy()
    d = int(delay * SR)
    if d <= 0:
        return out
    out += np.roll(buf, d) * gain
    out += np.roll(buf, d * 2) * (gain**2)
    return out


def normalize(buf: np.ndarray, peak: float = 0.84) -> np.ndarray:
    m = float(np.max(np.abs(buf)))
    if m < 1e-9:
        return buf
    return buf * (peak / m)


def save(name: str, buf: np.ndarray, peak: float = 0.84) -> None:
    if name in CAT_RECORDING_FILES:
        print(f"skip {name} (真实猫叫录音，由 scripts/process_cat_sounds.py 生成)")
        return
    data = np.clip(normalize(buf, peak) * 32767.0, -32768, 32767).astype(np.int16)
    path = OUT / name
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(data.tobytes())
    print(f"wrote {name} {len(data) / SR:.2f}s {(len(data) * 2) / 1024:.0f}KB")


# -----------------------------------------------------------------------------
# 主菜单 BGM：明亮的木琴 + 钟琴 + 轻快伴奏，C 大调，104 BPM
# -----------------------------------------------------------------------------
def make_menu() -> None:
    bpm = 104
    beat = 60 / bpm
    bars = 8
    total = bars * 4 * beat
    buf = np.zeros(int(round(total * SR)))
    chords = [
        (48, [60, 64, 67, 72], [76, 79, 76, 74]),
        (45, [57, 60, 64, 69], [72, 76, 81, 79]),
        (41, [53, 57, 60, 65], [77, 81, 79, 77]),
        (43, [55, 59, 62, 67], [74, 79, 83, 79]),
        (48, [60, 64, 67, 72], [76, 79, 84, 83]),
        (45, [57, 60, 64, 69], [81, 76, 72, 74]),
        (41, [53, 57, 60, 65], [77, 81, 84, 81]),
        (43, [55, 59, 62, 67], [79, 83, 86, 83]),
    ]
    rng = np.random.default_rng(7)
    for bar in range(bars):
        root, arp, melody = chords[bar]
        b0 = bar * 4 * beat
        # 柔和的和弦铺底
        pad = pad_chord([hz(arp[0] - 12), hz(arp[1] - 12), hz(arp[2] - 12), hz(arp[3] - 12)], 4 * beat * 0.97)
        add_wrap(buf, pad, b0, 0.18)
        # 贝斯
        for off, semi, dur, g in [(0, 0, 0.42, 0.5), (2, 0, 0.42, 0.42), (3.5, 7, 0.25, 0.26)]:
            add_wrap(buf, bass_note(hz(root - 12 + semi), dur), b0 + off * beat, g)
        # 木琴琶音
        pattern = [0, 1, 2, 3, 2, 1, 2, 1]
        if bar in (3, 7):
            pattern = [0, 2, 1, 3, 2, 3, 1, 2]
        for i, idx in enumerate(pattern):
            g = 0.26 if i % 2 == 0 else 0.19
            add_wrap(buf, pluck(hz(arp[idx] + 12), 0.5, 0.9), b0 + i * beat * 0.5, g)
        # 钟琴主旋律
        for i, m in enumerate(melody):
            add_wrap(buf, bell(hz(m), 0.7, 1.25), b0 + i * beat, 0.19)
        # 轻巧的打击乐
        for off in (0, 2):
            add_wrap(buf, kick(0.25, 0.55), b0 + off * beat, 0.3)
        for i in range(8):
            add_wrap(buf, shaker(0.09, 0.55), b0 + i * beat * 0.5, 0.38)
        # 每小节末尾一点闪亮的小装饰
        if bar % 2 == 1:
            add_wrap(buf, bell(hz(arp[3] + 12), 0.55, 1.35), b0 + 3.5 * beat, 0.12)
    buf = echo_wrap(buf, beat * 0.75, 0.13)
    save("menu.wav", buf, 0.82)


# -----------------------------------------------------------------------------
# 选猫 BGM：梦幻的 7 和弦 + 铃音，86 BPM
# -----------------------------------------------------------------------------
def make_select() -> None:
    bpm = 86
    beat = 60 / bpm
    bars = 8
    total = bars * 4 * beat
    buf = np.zeros(int(round(total * SR)))
    chords = [
        (41, [53, 57, 60, 64, 69], [72, 76, 79, 76]),
        (48, [48, 55, 60, 64, 67], [76, 79, 83, 79]),
        (50, [50, 57, 60, 65, 69], [74, 77, 81, 77]),
        (46, [46, 53, 57, 62, 65], [77, 74, 70, 74]),
        (41, [53, 57, 60, 64, 69], [72, 76, 81, 76]),
        (48, [48, 55, 60, 64, 67], [79, 83, 86, 83]),
        (50, [50, 57, 60, 65, 69], [81, 77, 74, 77]),
        (46, [46, 53, 57, 62, 65], [74, 70, 72, 77]),
    ]
    for bar in range(bars):
        root, chord, melody = chords[bar]
        b0 = bar * 4 * beat
        pad = pad_chord([hz(chord[0] - 12), hz(chord[1] - 12), hz(chord[2] - 12), hz(chord[3] - 12)], 4 * beat * 1.2, 0.7, 1.0)
        add_wrap(buf, pad, b0, 0.18)
        # 缓缓落下的铃音
        seq = [0, 1, 2, 3, 4, 3, 2, 1]
        for i, idx in enumerate(seq):
            if (i + bar) % 4 == 3:
                continue
            add_wrap(buf, bell(hz(chord[idx] + 12), 0.85, 1.05), b0 + i * beat * 0.5, 0.11 + 0.03 * (i % 2 == 0))
        # 主旋律
        for i, m in enumerate(melody):
            add_wrap(buf, soft_lead(hz(m), 0.68), b0 + i * beat, 0.27)
        # 温柔的贝斯
        for off, semi in [(0, 0), (2, 0)]:
            add_wrap(buf, bass_note(hz(root - 12 + semi), 0.55), b0 + off * beat, 0.38)
        for i in range(4):
            add_wrap(buf, shaker(0.11, 0.35), b0 + (i + 0.5) * beat, 0.25)
        if bar % 4 == 0:
            add_wrap(buf, bell(hz(melody[0] + 12), 1.0, 1.4), b0, 0.12)
    buf = echo_wrap(buf, beat * 0.75, 0.17)
    save("select.wav", buf, 0.8)


# -----------------------------------------------------------------------------
# 对战 BGM：138 BPM，鼓组 + 贝斯 + 合成主音，A 小调
# -----------------------------------------------------------------------------
def make_battle() -> None:
    bpm = 138
    beat = 60 / bpm
    bars = 16
    total = bars * 4 * beat
    buf = np.zeros(int(round(total * SR)))
    chords = [
        # root, arp/lead notes for 8 eighth-notes
        (45, [69, 72, 76, 81, 79, 76, 72, 76], [57, 60, 64, 69]),
        (41, [65, 69, 72, 77, 76, 72, 69, 72], [53, 57, 60, 65]),
        (48, [72, 76, 79, 84, 81, 79, 76, 79], [60, 64, 67, 72]),
        (43, [67, 71, 74, 79, 77, 74, 71, 74], [55, 59, 62, 67]),
    ]
    rng = np.random.default_rng(42)
    for bar in range(bars):
        root, lead, chord = chords[bar % 4]
        b0 = bar * 4 * beat
        # 鼓组
        for off in (0, 2):
            add_wrap(buf, kick(0.28, 1.0), b0 + off * beat, 0.55)
        if bar % 4 == 3:
            add_wrap(buf, kick(0.2, 0.7), b0 + 3.5 * beat, 0.35)
        for off in (1, 3):
            add_wrap(buf, snare(0.22, 1.0), b0 + off * beat, 0.4)
        for i in range(8):
            add_wrap(buf, hat(0.06, 0.65 if i % 2 else 1.0), b0 + i * beat * 0.5, 0.77)
        # 贝斯 8th
        bass_pat = [0, 0, 7, 0, 12, 0, 7, 10]
        for i, semi in enumerate(bass_pat):
            add_wrap(buf, bass_note(hz(root - 12 + semi), beat * 0.43), b0 + i * beat * 0.5, 0.48)
        # 合成器主音
        for i, m in enumerate(lead):
            add_wrap(buf, lead_synth(hz(m), beat * 0.42), b0 + i * beat * 0.5, 0.17)
        # 第二段加一点高八度钟琴
        if bar % 4 in (1, 3):
            add_wrap(buf, bell(hz(lead[3] + 12), 0.45, 1.4), b0 + 1.5 * beat, 0.1)
            add_wrap(buf, bell(hz(lead[5] + 12), 0.45, 1.4), b0 + 3.5 * beat, 0.1)
        # 和弦小切分
        for off in (1.5, 3.5):
            for m in chord[1:4]:
                add_wrap(buf, pluck(hz(m), 0.24, 0.9), b0 + off * beat, 0.06)
        # 极轻的铺底，防止中高频太干
        add_wrap(buf, pad_chord([hz(chord[0] - 12), hz(chord[1] - 12), hz(chord[2] - 12)], 4 * beat, 0.03, 0.12), b0, 0.07)
    buf = echo_wrap(buf, beat * 0.75, 0.08)
    save("battle.wav", buf, 0.82)


def make_victory() -> None:
    bpm = 126
    beat = 60 / bpm
    total = 6.0
    buf = np.zeros(int(total * SR))
    # 号角式上行
    for i, m in enumerate([65, 69, 72, 76, 79, 84]):
        add_plain(buf, bell(hz(m), 0.8, 0.85), 0.04 + i * beat * 0.5, 0.34)
        add_plain(buf, soft_lead(hz(m), 0.34), 0.04 + i * beat * 0.5, 0.25)
    # 终止和弦
    chord_at = 0.04 + 6 * beat * 0.5
    for i, m in enumerate([60, 64, 67, 72, 76, 79, 84]):
        add_plain(buf, bell(hz(m), 2.4, 0.65), chord_at + i * 0.035, 0.21)
        add_plain(buf, soft_lead(hz(m), 2.0), chord_at + i * 0.035, 0.14)
    for i, m in enumerate([60, 64, 67, 72]):
        add_plain(buf, pluck(hz(m + 12), 1.3, 0.7), chord_at + 0.1, 0.19)
    # 轻快的钟琴跑动
    for i, m in enumerate([84, 88, 91, 96, 91, 88, 84]):
        add_plain(buf, bell(hz(m), 0.65, 1.2), chord_at + 0.6 + i * beat * 0.5, 0.14)
    # 定音鼓
    for t in [0.04, chord_at, chord_at + beat, chord_at + 2 * beat, chord_at + 3 * beat]:
        add_plain(buf, kick(0.35, 0.9), t, 0.5)
    # 结尾刷一下闪光
    for i, m in enumerate([84, 88, 91, 96]):
        add_plain(buf, bell(hz(m), 1.2, 1.2), chord_at + 2.6 + i * 0.11, 0.17)
    buf = echo_wrap_plain(buf, 0.27, 0.12)
    save("victory.wav", buf, 0.86)


def echo_wrap_plain(buf: np.ndarray, delay: float, gain: float) -> np.ndarray:
    d = int(delay * SR)
    out = buf.copy()
    if d > 0 and d < len(buf):
        out[d:] += buf[:-d] * gain
        out[d * 2 :] += buf[: -d * 2] * gain * gain
    return out


def make_defeat() -> None:
    total = 5.2
    buf = np.zeros(int(total * SR))
    t = tt(0.82)
    # 低落的 "哇——哇——哇" 铜管
    pattern = [(60, 0.0, 0.7), (58, 0.68, 0.7), (57, 1.36, 0.72), (53, 2.08, 1.35)]
    for midi, at, dur in pattern:
        n = int(dur * SR)
        tt2 = np.arange(n) / SR
        f = hz(midi) * (1 - 0.022 * tt2 / dur)
        vib = np.sin(TAU * 4.4 * tt2) * 0.008 * np.sin(np.pi * np.minimum(1, tt2 / dur))
        env = np.minimum(1, tt2 / 0.09) * (0.65 + 0.35 * np.exp(-tt2 * 3)) * np.minimum(1, (dur - tt2) / 0.2)
        sig = np.sin(TAU * np.cumsum(f * (1 + vib)) / SR) + 0.28 * np.sin(TAU * np.cumsum(f * 2 * (1 + vib)) / SR) + 0.09 * np.sin(TAU * np.cumsum(f * 3) / SR)
        add_plain(buf, sig * env, 0.08 + at, 0.33)
    # 小调和弦，慢慢散开
    for i, m in enumerate([45, 48, 52, 57]):
        add_plain(buf, soft_lead(hz(m), 2.8), 2.08, 0.11)
    for i, m in enumerate([69, 72, 76, 81]):
        add_plain(buf, bell(hz(m), 1.8, 0.9), 2.1 + i * 0.04, 0.11)
    add_plain(buf, kick(0.4, 0.8), 2.08, 0.35)
    # 零星下坠的小星星
    for i, m in enumerate([79, 76, 72, 69, 64, 60]):
        add_plain(buf, bell(hz(m), 0.8, 1.2), 1.5 + i * 0.25, 0.09)
    buf = echo_wrap_plain(buf, 0.31, 0.12)
    save("defeat.wav", buf, 0.82)


# -----------------------------------------------------------------------------
# 音效
# -----------------------------------------------------------------------------
def noise_env(dur: float, decay: float = 20.0, highpass: int = 1) -> np.ndarray:
    n = int(round(dur * SR))
    rng = np.random.default_rng(100 + highpass)
    x = rng.normal(0, 1, n)
    for _ in range(highpass):
        x = np.diff(x, prepend=0)
    t = np.arange(n) / SR
    return x * np.exp(-t * decay)


def make_sfx() -> None:
    # click
    t = tt(0.11)
    c = np.sin(TAU * 1040 * t) * np.exp(-t * 46) + np.sin(TAU * 1550 * t) * 0.35 * np.exp(-t * 55) + noise_env(0.11, 90, 2)[: len(t)] * 0.25
    save("click.wav", fade(c, 0.001, 0.025), 0.72)

    # countdown blip
    t = tt(0.2)
    c = np.sin(TAU * 660 * t) * np.exp(-t * 18) + 0.25 * np.sin(TAU * 1320 * t) * np.exp(-t * 25)
    save("count.wav", fade(c, 0.002, 0.06), 0.7)

    # go
    t = tt(0.42)
    c = np.sin(TAU * 880 * t) * np.exp(-t * 8) + 0.5 * np.sin(TAU * 1320 * t) * np.exp(-t * 9) + 0.2 * np.sin(TAU * 1760 * t) * np.exp(-t * 11)
    save("go.wav", fade(c, 0.002, 0.11), 0.72)

    # slash：轻快的风声
    dur = 0.25
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.random.default_rng(21).normal(0, 1, n)
    x = np.diff(x, prepend=0)
    sweep = np.linspace(0.3, 1.0, n) ** 2
    env = np.sin(np.pi * t / dur) ** 1.6
    sig = x * env * sweep * 0.8 + np.sin(TAU * (900 * (1 - t / dur) + 250) * t) * 0.12 * env
    save("slash.wav", fade(sig, 0.01, 0.04), 0.75)

    # heavy slash
    dur = 0.42
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.diff(np.random.default_rng(22).normal(0, 1, n), prepend=0)
    env = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.2
    sweep = np.exp(-t * 6.5) * (1 + 1.2 * np.exp(-t * 18))
    sig = x * env * sweep + 0.35 * np.sin(TAU * (180 - 80 * t / dur) * t) * env
    save("heavy.wav", fade(sig, 0.008, 0.08), 0.78)

    # hit
    t = tt(0.2)
    thump = np.sin(TAU * (95 + 85 * np.exp(-t * 28)) * t) * np.exp(-t * 25)
    slap = noise_env(0.2, 55, 2)[: len(t)] * 0.8
    sig = thump * 0.9 + slap * 0.45
    save("hit.wav", fade(sig, 0.001, 0.04), 0.82)

    # hit-heavy
    t = tt(0.32)
    thump = np.sin(TAU * (70 + 70 * np.exp(-t * 20)) * t) * np.exp(-t * 16)
    slap = noise_env(0.32, 34, 2)[: len(t)] * 0.6
    sig = thump + slap
    save("hit-heavy.wav", fade(sig, 0.001, 0.07), 0.86)

    # perfect defense：清脆的钟声
    out = np.zeros(int(0.85 * SR))
    for i, m in enumerate([88, 93, 100, 105]):
        add_plain(out, bell(hz(m), 0.75, 1.2), i * 0.035, 0.32)
    add_plain(out, hat(0.12, 1.2), 0.0, 0.5)
    save("perfect.wav", out, 0.84)

    # dodge：空气般的短促一声
    dur = 0.2
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.diff(np.random.default_rng(25).normal(0, 1, n), prepend=0)
    env = np.sin(np.pi * t / dur) ** 2
    sig = x * env * 0.9 + np.sin(TAU * (480 + 1700 * t) * t) * 0.16 * env
    save("dodge.wav", fade(sig, 0.005, 0.04), 0.7)

    # hiss：猫咪哈气
    dur = 0.85
    n = int(dur * SR)
    t = np.arange(n) / SR
    rng = np.random.default_rng(28)
    x = rng.normal(0, 1, n)
    x = np.convolve(x, np.ones(6) / 6, mode="same")
    hp = np.diff(x, prepend=0)
    env = np.minimum(1, t / 0.045) * np.exp(-t * 3.6) * (0.8 + 0.2 * np.sin(TAU * 16 * t) ** 2)
    sig = hp * env * 1.9
    # 添加一个尖锐的“嘶”高频带
    sig += np.sin(TAU * 2600 * t + 2.4 * np.sin(TAU * 38 * t)) * env * 0.11
    save("hiss.wav", fade(sig, 0.02, 0.12), 0.82)

    # charge start
    t = tt(0.55)
    sig = np.sin(TAU * (170 + 250 * t) * t) * np.minimum(1, t / 0.04) * np.exp(-t * 3.2) * 0.5
    save("charge-start.wav", fade(sig, 0.005, 0.1), 0.65)

    # charge release
    dur = 0.45
    n = int(dur * SR)
    t = np.arange(n) / SR
    x = np.diff(np.random.default_rng(30).normal(0, 1, n), prepend=0)
    env = np.minimum(1, t / 0.014) * np.exp(-t * 8.0)
    sig = x * env * 1.8 + np.sin(TAU * (150 - 95 * np.minimum(1, t / dur)) * t) * env * 0.9
    save("charge-release.wav", fade(sig, 0.004, 0.08), 0.82)

    # heal start / end
    out = np.zeros(int(0.65 * SR))
    for i, m in enumerate([72, 76, 79, 84]):
        add_plain(out, bell(hz(m), 0.6, 1.1), i * 0.07, 0.26)
    save("heal-start.wav", out, 0.72)
    out = np.zeros(int(0.5 * SR))
    for i, m in enumerate([84, 79, 76, 72]):
        add_plain(out, bell(hz(m), 0.5, 1.15), i * 0.06, 0.24)
    save("heal-end.wav", out, 0.65)

    # 治疗通道循环：1.8s 的轻轻叮当
    out = np.zeros(int(1.8 * SR))
    for i, m in enumerate([72, 76, 79, 76, 72, 79, 84, 79]):
        add_plain(out, bell(hz(m), 0.55, 1.4), i * 0.225, 0.25)
        add_plain(out, pluck(hz(m - 12), 0.55, 0.5), i * 0.225 + 0.02, 0.1)
    save("heal-channel.wav", out, 0.55)

    # broken 提示：往下掉的奇怪滑音
    t = tt(0.5)
    f = 520 * np.exp(-t * 2.1) + 95
    sig = np.sin(TAU * np.cumsum(f) / SR + 2.0 * np.sin(TAU * 12 * t)) * np.exp(-t * 3.3) * 0.55
    save("broken.wav", fade(sig, 0.005, 0.1), 0.7)

    # evade ping
    t = tt(0.24)
    sig = np.sin(TAU * (800 + 900 * t) * t) * np.exp(-t * 25) * 0.5
    save("evade.wav", fade(sig, 0.003, 0.05), 0.62)

    # hurt
    t = tt(0.28)
    sig = np.sin(TAU * (95 + 70 * np.exp(-t * 28)) * t) * np.exp(-t * 20) * 0.8 + noise_env(0.28, 35, 1)[: len(t)] * 0.32
    save("hurt.wav", fade(sig, 0.002, 0.05), 0.78)


if __name__ == "__main__":
    make_menu()
    make_select()
    make_battle()
    make_victory()
    make_defeat()
    make_sfx()
    print("Audio generation complete ->", OUT)
