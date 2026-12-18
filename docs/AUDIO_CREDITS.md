# 音频素材与授权

《哈基米》的音乐（主菜单、选猫、对战、胜利、失败）以及点击、倒计时、完美防御、冲刺风声、破防提示等提示音，由 [`scripts/generate_audio.py`](../scripts/generate_audio.py) 使用 numpy 原创合成。

战斗猫叫与角色发声使用下列 **Freesound CC0（公共领域贡献）** 真实猫咪录音，经过裁剪、单声道混合、去直流、淡入淡出、峰值归一化；`laowu.wav` 还把同一段录音中的两声嗷呜拼成两连叫。素材可商用、可改编，无需署名；仍在此列出来源与作者以便追溯。

| 原始素材 | 作者 | Freesound 页面 | 许可 | 用到的游戏文件 |
|---|---|---|---|---|
| Cat Hissing | aunrea | <https://freesound.org/people/aunrea/sounds/485952/> | CC0 1.0 | `hiss.wav`（E 哈气） |
| Cat Annoyed Meow / Wail | jbierfeldt | <https://freesound.org/people/jbierfeldt/sounds/440735/> | CC0 1.0 | `hit.wav`、`hurt.wav`（命中/挨打） |
| Siamese Cat Yowls | tcurless | <https://freesound.org/people/tcurless/sounds/826683/> | CC0 1.0 | `hit-heavy.wav`（重击）、`laowu.wav`（Q 回血，两声嗷呜） |
| catAttack.wav | Zabuhailo | <https://freesound.org/people/Zabuhailo/sounds/146972/> | CC0 1.0 | `heavy.wav`（蓄力释放） |
| Cat Call (Meow) | Jofae | <https://freesound.org/people/Jofae/sounds/362953/> | CC0 1.0 | `slash.wav`（普攻起手） |
| angry cat.wav | urmumsacow | <https://freesound.org/people/urmumsacow/sounds/49784/> | CC0 1.0 | `charge-start.wav`（蓄力中） |
| Small Cat Meow | PolterKaist | <https://freesound.org/people/PolterKaist/sounds/795848/> | CC0 1.0 | `evade.wav`（闪避成功） |

- CC0 1.0 授权全文：<https://creativecommons.org/publicdomain/zero/1.0/>
- 下载的是 Freesound 页面提供的 HQ MP3 预览（CC0 素材页面可直接播放）。裁剪与拼接方式见 [`scripts/process_cat_sounds.py`](../scripts/process_cat_sounds.py)。重跑 [`scripts/generate_audio.py`](../scripts/generate_audio.py) 时会跳过这些真实猫叫文件，不会把它们覆盖回合成音。
- “老吴老吴”是调侃猫咪“嗷呜嗷呜”叫的梗：本作不再用 `speechSynthesis` 念字；Q 回血时播放的是暹罗猫的两声真实嗷呜录音。
