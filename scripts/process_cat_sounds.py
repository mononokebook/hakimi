"""把 Freesound 上 CC0 的真实猫叫裁剪、归一化成游戏音效 WAV。

前置：node scripts/fetch_cat_sounds.mjs
依赖：python -m pip install soundfile numpy
用法：python scripts/process_cat_sounds.py
素材来源与许可见 docs/AUDIO_CREDITS.md。
"""
from pathlib import Path
import numpy as np
import soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "test-artifacts" / "cat-sounds" / "src"
OUT = ROOT / "public" / "audio"


def read(name):
    data, sr = sf.read(SRC / f"{name}.mp3", always_2d=True)
    return data.mean(axis=1).astype(np.float64), sr


def window(x, sr, start, end, fade_in=0.012, fade_out=0.04):
    a, b = int(start * sr), min(len(x), int(end * sr))
    y = x[a:b].copy()
    y -= y.mean()
    n_in = min(int(fade_in * sr), len(y) // 2)
    n_out = min(int(fade_out * sr), len(y) // 2)
    if n_in > 0:
        y[:n_in] *= np.linspace(0, 1, n_in) ** 2
    if n_out > 0:
        y[-n_out:] *= np.linspace(1, 0, n_out) ** 2
    return y


def write(name, y, sr, peak=0.9):
    y = y.copy()
    y -= y.mean()
    mx = np.max(np.abs(y)) or 1.0
    y = y / mx * peak
    sf.write(OUT / name, y.astype(np.float32), sr, subtype="PCM_16")
    print(f"{name:16s} {len(y) / sr:5.2f}s  {sr}Hz  peak={peak:.2f}")


def one(src, name, start, end, peak=0.9, fade_in=0.012, fade_out=0.04):
    x, sr = read(src)
    write(name, window(x, sr, start, end, fade_in, fade_out), sr, peak)


# 哈气：真实公猫哈气
one("hiss", "hiss.wav", 0.0, 0.674, 0.92, 0.005, 0.045)
# 普攻：短促的“喵”
one("cat_call", "slash.wav", 0.01, 0.63, 0.82)
# 蓄力中：生气的低吼（短剪）
one("angry_cat", "charge-start.wav", 0.0, 0.72, 0.82, 0.02, 0.12)
# 蓄力释放：猫扑过来时的攻击叫声
one("cat_attack", "heavy.wav", 0.28, 1.75, 0.92, 0.02, 0.12)
# 被打/挨打：两种不同的猫叫（怨念喵 + 委屈长喵）
one("annoyed_wail", "hit.wav", 0.95, 2.3, 0.9, 0.015, 0.07)
one("annoyed_wail", "hurt.wav", 3.55, 4.7, 0.9, 0.015, 0.07)
# 重击命中：暹罗猫的一声拖长嗷呜
one("siamese_yowls", "hit-heavy.wav", 0.25, 1.32, 0.94, 0.01, 0.07)
# 闪避躲开时的一声小奶猫“咪”
one("small_meow", "evade.wav", 0.0, 0.96, 0.82, 0.01, 0.07)

# Q“老吴老吴”：把暹罗猫的两段真实嗷呜剪在一起，形成两连叫
x, sr = read("siamese_yowls")
first = window(x, sr, 1.90, 3.02, 0.012, 0.05)
second = window(x, sr, 3.58, 4.70, 0.012, 0.07)
gap = np.zeros(int(0.18 * sr))
write("laowu.wav", np.concatenate([first, gap, second]), sr, 0.92)
