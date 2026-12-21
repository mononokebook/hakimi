# 《哈基米》最终验证记录

验证环境：Windows / Node.js v24.22.3 / pnpm 11.28.5 / 无头 Microsoft Edge 159（SwiftShader WebGL）/ 本地服务 `http://127.0.0.1:3000`。

> 最新交互以本节为准；下面保留的早期竖屏/鼠标转视角记录属于历史迭代，已在 2026-12-21 被自动锁敌、横屏专用与设置面板取代。

## 2026-12-21 追加：性能 / 画质 / 响应优化（RTX 4070 Laptop 实测）

- **路线确认**：浏览器 WebGL 无法直接启用 NVIDIA DLSS（需原生 DX12 / Vulkan），采用「强制独显 + 动态分辨率超分缩放 + 三档画质 + 毛壳/阴影/锐度优化」的浏览器等价方案；144Hz 垂直同步上限 144fps，不承诺同时稳定 200fps；30ms 口径为本地输入反馈（客户端即时预测出招 + 服务端 60Hz 校验回滚）；默认防晕 3D 并提供三档画质。
- **服务端（`server/index.mjs`）**：`handlePlayerAction` 中 `handleAction` 接受后当场 `broadcastRoom`，不再等下一个 60Hz tick；对局中周期快照阈值由 32ms 降到 15ms。无头软件测试统计客户端收到快照约 49–52 次/秒（受无头渲染卡顿影响，非服务端上限）。
- **画质/帧率/防晕（`src/three/battleScene.js`、`src/main.js`、`index.html`、CSS）**：`WebGLRenderer` 使用 `powerPreference:'high-performance'`、`desynchronized:true`、`PCFSoftShadowMap`；新增 `QUALITY_PRESETS`（ultra/balanced/performance）与 `applyQuality(name)`、`_applyPixelRatio()`、`_applyShadows()`、`_applyFurLayers()`、`_applyComfort()`、`setComfort(on)`、`getPerf()`。`balanced` 为默认：dprCap 1.5、minScale 0.7、阴影 2048、主猫毛壳 2 层、场景小猫 1 层、曝光 1.035、滤镜 `saturate(1.07) contrast(1.045) brightness(1.015)`；`ultra`：dprCap 2、minScale 0.85、阴影 4096、毛壳 3/2 层、曝光 1.06、滤镜 `saturate(1.1) contrast(1.06) brightness(1.025)`；`performance`：dprCap 1、minScale 0.55、阴影 1024、无毛壳、滤镜 `saturate(1.04) contrast(1.03)`。帧率统计 450ms 窗口；非软件渲染且刷新上限 ≥50 时启用自适应缩放（低于目标 93% 每次降 6%，连续 3 窗口高于 98.5% 每次升 4%）。防晕默认开启：相机跟随阻尼 13→8.5、震动 ×0.2、俯视/准备镜头旋转减半；`hakimi.quality` 与 `hakimi.comfort` 存入 localStorage。设置面板新增「画质与帧率」三胶囊与「防晕 3D」开关（`role=switch`），战斗 HUD 中央新增 `#hud-perf` 实时性能条；`window.__HAKIMI__` 新增 `getPerf() / setQuality() / setComfort()`。
- **输入预测 ≤30ms（`src/main.js`、`battleScene.js`）**：`predictAction` 在 `sendAction` 的同一调用栈内先播放预测动作与特效（攻击/蓄力释放/格挡/哈气/蓄力/回血/闪避），`_updateEntity`/`_updateEntityRings` 使用有效状态与年龄渲染预测姿态；快照确认预测状态后清除预测并记录 `inputConfirmMs`，不一致则回滚；重复事件按 `_predFx`（320ms）去重；移动发送节流 50ms→16ms，按键/摇杆按下时立即补发。`window.__HAKIMI__.getPerf()` 暴露 `inputVisualMs / inputConfirmMs / lastAction / predictions`。
- **毛发与背景物理**：新建 `src/three/furShells.js`（3 张 256/256/192 程序化纤维 CanvasTexture，1500/1050/620 笔触；`attachFurShells` 给符合条件毛绒网格挂 3 层壳，每猫约 87 个，共享材质缓存；`setFurShellLayers` 切换层数；`isSoftwareGL()` 检测软件渲染自动隐藏）；`catLooks.js` 新增 256px 纤维 bump 纹理；`catModel.js` 主毛绒材质加 bumpMap（0.016）、roughness+0.02、envMapIntensity 0.75，新增 `furJolt` 受击/哈气抖毛与壳层随呼吸/奔跑/炸毛缩放；`warmArena.js` 草地 InstancedMesh 顶点风场 shader（`hakimi-grass-wind-v1`）、地面 128px 凹凸（0.024）、向日葵/彩带摇摆、技能 `pulse` 累积 `windKick`、`setQuality` 控草丛密度（ultra 1.0 / balanced 0.86 / performance 0.62）、`getPhysics()`。
- **真实硬件实测（`test-artifacts/bench-gpu.mjs`，无头 Edge 硬件加速 `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`，2560×1440，dpr=1，RTX 4070 Laptop GPU）**：WebGL 渲染器 `ANGLE (NVIDIA, NVIDIA GeForce RTX 4070 Laptop GPU (0x00002820) Direct3D11 vs_5_0 ps_5_0, D3D11)`，`software=false`，画布 2560×1440。未锁帧（虚拟显示上限 238–240Hz）各档 100% 渲染比例：均衡 **213.6fps**（1070 draw calls / 617k 三角形）、画质优先 **211.4fps**（1186 / 749k）、性能优先 **237.8fps**（928 / 452k）。按键到下一帧画面 5.2–10.3ms，预测特效生成 0.2–1.0ms；服务端确认约 33–38ms（无头浏览器 WebSocket 调度下；公网总延迟不硬保证）。144Hz 垂直同步下帧率上限 144fps。
- **画质实测截图**：`test-artifacts/shot-fur-gpu.mjs` 真实独显截取，已归档 `docs/screenshots/44-perf-settings.png`（画质/防晕设置面板）、`45-gpu-2k-grass-ultra.png`（2K 画质优先草地，HUD 显示 190 FPS · 2560×1440 · 100% · 防晕）、`46-gpu-fur-closeup.png`（橘猫毛壳特写）、`47-gpu-select-fur.png`（选猫 3D 毛茸茸展示）、`48-gpu-battle-grass-sunset-ultra.png`（草地落日画质优先实战）。截图人工核对：猫轮廓与胸口呈蓬松绒毛感、背景草叶与向日葵有风场层次、暖色统一；未发现毛壳遮挡眼睛或穿模。
- **自动化测试（`test-artifacts/test-perf-predict.mjs`，全部通过）**：初始 balanced + 防晕开 + 3 个胶囊；切换 ultra/performance 后曝光、滤镜、状态文字、localStorage 均正确；防晕开关与持久化正确；无头 GPU 识别为 SwiftShader → `softwareGL=true`；草地 `groundBump=true`、`swayers=10`、`hasWindUniforms=true`、草丛基础 210 株（均衡 181、性能 130），`pulse('chargeRelease')` 后 `windKick=1.2825`；每猫 87 个毛壳，模拟硬件后 ultra 87/3 层、balanced 2 层、performance 0，bump 开启；本地预测 `inputVisualMs`：哈气 1.5ms、攻击 0.6ms、格挡 0.3ms、蓄力 0.1ms、蓄力释放 0.7ms，对应预测状态与特效均正确；按下 W 后 5ms 内已补发移动输入；无头软件测试快照约 50 次/秒。软件渲染下自动隐藏毛壳并限制渲染像素比（≤0.3）仅用于加快无头回归，真实显卡走完整画质。
- **回归（本轮改动后全部重跑）**：`npm run build` 通过；`scripts/test-sim.mjs` 16/16；`test-artifacts/test-perf-predict.mjs`；`e2e-training.mjs`、`e2e-gameplay.mjs`（双人完整对局/结算/再来一局 exit 0）、`e2e-flow.mjs`、`test-audio.mjs`、`e2e-mobile.mjs landscape`、`test-arena-sync.mjs`、`test-online-arena-ui.mjs`、`test-fx-live.mjs` 全部 exit 0。修复了 `e2e-gameplay.mjs` 在无头软件渲染下开战等待 10s 超时：对软件渲染降低测试分辨率后通过。
- **线上部署验证（`test-artifacts/verify-online-perf.mjs`）**：提交 `6445eec` 已推送 GitHub `main`，Railway 自动部署生效；入口 `/assets/index-CHoKJ4Xk.js`、样式 `/assets/index-PnjE4xvU.css`、主 chunk `/assets/main-BT-GxUPs.js` 均 200，根 HTML 含 `quality-options / comfort-toggle / hud-perf`。线上 1440×900 硬件加速 Edge 实测 GPU 为 RTX 4070 Laptop、`software=false`，默认均衡档 180–204 FPS，HUD 形如 `187 FPS · 1440×900 · 100% · 防晕`；三档画质胶囊与防晕开关切换、localStorage 持久化、训练场房主背景切换（足球场→篮球场→草地）均通过；本地攻击预测同步调用 0.9ms、`inputVisualMs=0.6ms`、预测状态 `attack` 立即生成；线上服务端权威确认约 703ms（郑州→Railway EU West 跨洲网络 + 无头测试），说明本地即时预测对线上“跟手”尤为关键。线上验证截图：`test-artifacts/online-perf-settings.png`、`test-artifacts/online-perf-battle.png`。
- **已知限制**：浏览器不能直接开启 DLSS；144Hz 垂直同步下不能同时维持 200fps；公网联机的端到端延迟取决于网络与服务端 tick；DLSS 画质对比与真实显示器上的 144Hz 锁帧体感需用户在本地窗口自行体验确认（本次为无头 Edge 硬件加速实测）。

## 2026-12-21 追加：房主控背景 + 随机时段 + 5% 圣诞雪地彩蛋 + 战斗特效 + 环境互动

- **服务端（`server/index.mjs`）**：新增 `ARENA_IDS`、`ARENA_TIME_IDS`、`CHRISTMAS_EGG_CHANCE=0.05`、`randomArenaTime`、`rollArenaMood`。房间新增 `hostSlot: 0`、随机 `arenaId`、随机 `arenaTime`、`arenaFestive` 与 `arenaRevision`；建房与重开选猫时重新随机时段和 5% 彩蛋；快照下发 `hostSlot/arenaId/arenaTime/arenaFestive/arenaRevision`。新增 `handleSetArena`（消息 `setArena`）：仅房主可调用，切换 `arenaId` 时随机时段并掷 5% 彩蛋，向全房广播 `arenaChanged`；非房主返回 `NOT_HOST` 与「只有房主可以更换背景」；同时保留可选 `time`/`festive` 供测试指定。
- **客户端（`src/main.js`、`index.html`、样式）**：移除 `localStorage` 背景偏好与本地自动轮换，改为服务端 `arenaState` 驱动；新增 `isArenaHost()`、`arenaDisplayLabel()`、`syncArenaLabel()`、`maybeAnnounceFestive()`、`applyServerArena()`。战斗 HUD 左上角 `#btn-arena` 与准备弹层新 `#prep-arena-row`（`#btn-prep-arena` / `#prep-arena-name` / `#prep-arena-hint`）两处入口：房主可点并发送 `setArena`，客机禁用、带 🔒 与提示；`arenaChanged` 事件分别给房主/客机不同 toast（彩蛋带 🎄）。修复了准备弹层按钮被 `battle.css` 的 `position:absolute` 覆盖导致与标题重叠的问题（改用 `.prep-arena-row .arena-switch.prep-arena-btn` 高优先级覆盖）。
- **随机时段（`src/three/warmArena.js`）**：新增 `WARM_TIMES`、`getTimeMeta`、`TIME_THEMES`、`resolveTimeTheme`，`buildWarmArena(scene,id,{time,festive})` 按 `morning` 日出 / `noon` 正午 / `sunset` 落日切换天空、云、远山、雾、半球光/主光/轮廓光与 keyPos；返回 `meta`（时段名、彩蛋标识、组合 label）与 `ambient`、`update(dt,time,entities)`、`pulse(kind,x,z,power)`；`makeBunting` 增加 `kick(strength)` 受冲击抖动。
- **环境互动（`src/three/ambientLife.js`）**：每个赛场 8 只蝴蝶、4 只小鸟、2 只追逐打闹小猫 + 1 只玩毛线球小猫；玩家靠近（蝴蝶 1.9 / 小鸟 1.75 / 小猫 1.95）或技能 `pulse`（attack/guard/heal/hiss/chargeStart/chargeRelease/hit/dodge）触发蝴蝶惊飞、小鸟拍翅飞起、小猫加速蹦跳与毛线球弹动；彩带随冲击抖动。
- **5% 圣诞雪地彩蛋（`src/three/christmasOverlay.js`）**：雪地平面、边缘薄霜、雪堆、雪人（煤球眼、胡萝卜鼻、红围巾、礼帽、树枝手）、5 个发光南瓜头（部分戴圣诞帽）、4 层圣诞树与金彩带/彩球/树顶星、树下 5 个礼物盒、21 颗闪烁彩灯串、260 片飘雪；由 `arenaFestive` 全房同步。
- **战斗特效（`src/three/battleScene.js`）**：实体持续光环（防御护盾 Fresnel 球+双环、回血光环+6 个上浮加号、蓄力双环+8 个向心金粒）+ `timedFx` 事件特效（普通攻击 3/4 道弧形爪光、蓄力释放多层弧光+冲击环+爆闪、哈气声波拱环+地环、命中/完美防御/闪避爆闪与相机震动），接入 `attackStart/guardStart/hit/perfectDefense/evaded/hiss/dodge/chargeStart/chargeRelease/chargeInterrupted/healStart/healEnd/healInterrupted` 全部事件。
- **服务端与联机同步验证**：`node test-artifacts/test-arena-sync.mjs` 通过——建房快照含 `hostSlot=0/arenaId/arenaTime/arenaFestive`；房主 `setArena` 后双方快照一致；客机调用被拒（`NOT_HOST` /「只有房主可以更换背景」）；24 次随机建房出现 morning/noon/sunset 三种时段且 `festive` 1/24；训练模式可切换。`node test-artifacts/test-online-arena-ui.mjs`（双 1440×900 无头浏览器）通过——准备弹层房主按钮可见可点、客机禁用带 🔒 且文案「只有房主可以更换背景」；准备阶段与战斗中房主切换背景后双方本地场景与标签完全一致（含一次随机到 🎄 的草地落日）。
- **真实动作特效与环境互动验证**：`node test-artifacts/test-fx-live.mjs` 通过——训练场真实发送 `guard` / `heal` / `charge` / `attack` 动作，`guardW`、`healW`、`chargeW` 光环权重分别升至 0.55 / 0.39 / 0.50，蓄力释放产生 `timedFx=2`；`arena.pulse` 后蝴蝶 `scare=1.15`、小猫 `scare≈1.07`、小鸟进入飞行态；环境中 8 只蝴蝶、4 只小鸟、2 只小猫在小幅移动。慢放抓拍 `test-artifacts/probe-fx.mjs` 确认斩击、蓄力爆发、哈气拱环均可见。
- **回归**：`npm run build` 通过；`node scripts/test-sim.mjs` 16/16 通过；`e2e-training.mjs`、`e2e-gameplay.mjs`、`e2e-flow.mjs`、`test-audio.mjs`、`e2e-mobile.mjs landscape` 全部 exit 0，无页面报错。
- **截图人工核对**：`docs/screenshots/29-warm-football-morning.png`（足球场·日出）、`30-warm-basketball-noon.png`（篮球场·正午）、`31-warm-grass-sunset.png`（草地·落日）、`32-warm-ring-morning.png`（擂台·日出）、`33-warm-grass-christmas.png` / `34-warm-football-christmas.png`（圣诞雪地彩蛋：雪地、雪人、圣诞树、礼物盒、南瓜头、彩灯、飘雪）、`35-warm-mobile-christmas.png`（手机 844×390 横屏圣诞彩蛋）、`36-fx-guard.png`（真实格挡护盾）、`37-fx-heal.png`（真实回血光环与上浮加号）、`38-fx-charge.png`（真实蓄力双环+粒子+扇形）、`39-fx-attack-slash.png`、`40-fx-charge-release.png`、`41-fx-hiss.png`、`42-online-prep-host.png` / `43-online-prep-guest.png`（准备弹层房主/客机背景选择器）。护盾不透明度已由 0.46 调至 0.32，真实格挡截图中呈柔和金色球罩。

## 2026-12-21 追加：暖色调 + 四个战斗背景（足球场 / 篮球场 / 草地 / 擂台）

- 新增 `src/three/warmArena.js`：四个程序化暖色夕阳赛场（`football` 足球场、`basketball` 篮球场、`grass` 草地、`ring` 擂台），含落日天空 shader、暖色云朵/远山、三点暖光、浮尘粒子与各自主题道具/动态（看台观众、球门球网、篮球架篮板篮筐篮网、金橡树/谷仓/风车、鸟居/灯笼/火盆/围绳）。
- `src/three/battleScene.js` 接入 `setArena(id)` / `getArena()`，释放旧场景几何、材质与贴图后重建新场景；默认背景为足球场。
- `src/main.js` 与 `index.html`：战斗 HUD 左上角新增 `#btn-arena`「背景 · ×× ↻」按钮（桌面 `left:24px; top:74px`，手机横屏 `left:12px; top:12px`）；未手动选择时每场战斗按 足球场 → 篮球场 → 草地 → 擂台 自动轮换，点击按钮循环切换并把偏好写入 `localStorage`（`hakimi-arena-pref`）。训练可选提示与菜单/舞台文案同步改为暖阳赛场。
- 展示场景全量暖化：`showcaseScenes.js` 主菜单改为落日草甸圆台 + 「HAKIMI / SUNSET ARENA · 暖阳赛场」木牌 + 两侧彩旗 + 金秋小树 + 向日葵；选猫改为暖木纹圆台 + 「暖阳猫场」木牌 + 暖色光环/星星灯；结算胜利暖金王座/红毯/暖色彩纸，失败改为暖黄昏棕橙色调。
- UI 样式全量暖化：`base.css`、`stray.css`、`result.css`、`battle.css`、`mobile.css` 的菜单/选猫/结算/暗角/按钮/训练按钮由冷青蓝改为暖棕/金橙/赤陶色系。
- 截图人工核对（1440×900 桌面 + 844×390 手机横屏）：四个背景主体清晰、暖色统一；修正了足球场记分牌被顶棚遮挡（抬高到 y=7.05）、主菜单/选猫彩旗横穿木牌（改为左右两段侧旗）两处问题。截图见 `docs/screenshots/21-warm-menu.png` ～ `28-warm-victory.png`。
- 交互验证：`test-artifacts/test-arena-switch.mjs` 确认第 1 场自动为足球场、第 2 场自动轮换为篮球场，点击 `#btn-arena` 后依次切到草地、擂台并写入偏好；`arena-name` 文案同步更新。
- 回归：`npm run build` 通过；`test-sim.mjs` 16/16、`e2e-training.mjs`、`e2e-gameplay.mjs`（含暖色胜利/失败结算截图）、`e2e-flow.mjs`、`test-audio.mjs`、`e2e-mobile.mjs landscape` 全部通过，无页面报错。

## 2026-12-21 追加更新：取消竖屏提示，触屏设备始终横屏

- 删除 `#rotate-device` 遮罩和 `rotate-phone` 动画，`index.html` 不再包含「请把手机横过来」提示。
- 新增 `public/landscape-shell.js` + `src/boot.js`：触屏设备（`?touch=1` 或 `pointer: coarse`）由外壳 iframe 以 844×390 的横屏视口加载游戏；竖持时外壳把 844×390 的 iframe 顺时针旋转 90° 铺满屏幕，手机转成横屏后自动取消旋转，全程不刷新 iframe、不中断会话。桌面端仍直接加载 `src/main.js`，行为不变。
- 首次触摸且处于竖持时，支持的浏览器（如 Android Chrome）会尝试进入全屏并调用 `screen.orientation.lock('landscape')`；不支持或被拒时静默退回 CSS 旋转横屏。父页面安全区内边距会转发给游戏 iframe 的 `--safe-top/right/bottom/left`。
- `node scripts/e2e-mobile.mjs landscape` exit 0：竖持 390×844 打开时游戏 iframe 内视口即为 844×390 横屏、无 `#rotate-device`，旋转状态下点击设置/完成命中正确；转成 844×390 后同一 iframe 会话保留；完整横屏流程（设置持久化、选猫、训练、摇杆、锁定、普攻 12、蓄力 42、重置）通过；对局中切回 390×844 竖持仍为旋转横屏、`screen=battle/phase=playing` 不中断。
- 回归：`test-sim.mjs` 16/16、`e2e-training.mjs`、`e2e-gameplay.mjs`、`e2e-flow.mjs`、`test-audio.mjs` 全部通过；`npm run build` 通过，Vite dev 桌面与触屏外壳均正常。
- 截图：`docs/screenshots/09-mobile-portrait-landscape.png`（竖持打开即横屏的主菜单）、`20-mobile-portrait-battle.png`（对局中竖持仍横屏）。

## 2026-12-21 追加：删除己方头顶血条的黄色引导线

- `src/main.js` 只给敌方卡片 `.fighter-enemy` 创建 `.overhead-leader`，己方卡片 `.fighter-self` 不再生成黄色引导线；猫头顶端的菱形锚点与敌方短引导线保留。
- 1440×900 桌面端与 844×390 手机横屏触屏的实战截图确认：己方血条/哈气条下方的黄色长线已消失；`e2e-training.mjs` 与 `e2e-mobile.mjs landscape` 通过。

## 2026-12-21 验证：锁敌 / 手机横屏 / 设置

- `node scripts/e2e-training.mjs`：敌方投影坐标为屏幕正中心（1440×900 下 `720,450`）；鼠标移动到其他位置后，`getAimYaw()` 与相机 yaw 不变，`document.pointerLockElement` 为 `null`。D 横移、Q 回血、E 哈气、鼠标左键攻击及猫叫音效仍通过。
- `node scripts/e2e-mobile.mjs landscape`：844×390 横屏；左侧摇杆（`x=18..176`）与右侧技能区（`x=538..832`）分列两边。木偶投影固定为屏幕中心（`422,195`）；触屏空白处拖动不改变 yaw/cameraYaw；摇杆前推 z `-2.6 → 1.4`；触屏普攻伤害 12、蓄力伤害 42、重置木偶成功。（当时竖屏显示遮罩；现已由上方追加更新改为横屏外壳强制横屏。）
- 设置面板：标签为「系统音量 / 打击音效音量 / 鼠标灵敏度」，设为 60 / 40 / 150 后 `audio.volume=0.6`、`audio.hitVolume=0.4`、`localStorage.hakimi.mouseSensitivity=150`；刷新后设置和滑杆从 localStorage 恢复，再还原默认。
- `node scripts/e2e-gameplay.mjs`（双人）：行走后锁定目标仍在屏幕中心；普攻 100→85.8、破防增伤 21.9、结算与再来一局通过，无 Pointer Lock。
- `node scripts/e2e-flow.mjs`：建房到开战完整流程 exit 0；镜头锁定时 `pointerLock=null`。
- `node scripts/test-audio.mjs`：打开设置面板后静音、总音量 30（BGM 0.19）、打击音效 40 均生效；9 个真实猫叫 WAV 全部解码成功。
- 视角锁定时己方头顶血条自动向左让位，P5 引导线改为斜向并仍以菱形锚定猫头；截图中敌方与中心 `LOCK ON` 准星均可见。
- 截图已更新：`01-main-menu.png`、`03-battle-start.png`、`10-mobile-settings.png`、`11-mobile-landscape-battle.png`、`18-mobile-menu.png`、`19-mobile-charge.png` 等（原 `09-mobile-portrait-gate.png` 已由 `09-mobile-portrait-landscape.png` 取代）。

## 规则级模拟测试

命令：`node scripts/test-sim.mjs`

- **16 / 16 通过**。
- 覆盖：普通攻击前摇与半径、完美防御、防御过早/破防时无法防御、E 打断回血与蓄力、破防增伤与消耗、F 蓄力按左键释放/自动释放/扇形/被命中打断、Q 回血不因普攻中断且 3 秒完成、闪避位移与无敌帧、五只猫被动、血量归零结算、训练木偶重置。

## 桌面浏览器联机 E2E

命令：`node scripts/e2e-gameplay.mjs`（两个 1440×900 页面）

实测结果：

- 两个页面通过同一个随机房间号进入同一房间，分别选择狸花猫+小丑服 / 布偶猫。
- 选猫 → 双方锁定 → prep → 进入战斗 → 3 秒倒计时 → playing 全部通过。
- 键盘 `W` 靠近对手：距离 8.4 → 1.67，在攻击范围内。
- 真实鼠标左键攻击：对手 HP 100 → 85.8（狸花猫 12×1.18 = 14.16，余数因显示四舍五入）。
- 键盘 `E`：对手获得约 2.85 秒破防；随后一击伤害 21.9（14.16×1.55 ≈ 21.95）。
- 持续攻击直至对手血量归零：`phase='ended'`、`winnerSlot=0`。
- 结算：p1 显示「胜利！」`is-win`，p2 显示「失败」`is-lose`；均为独立场景绘制。
- 双方点击「再来一局」：回到同一房间 `selecting` 选猫界面。
- 无 pageerror / console error。

## 人机训练与方向验证

命令：`node scripts/e2e-training.mjs`

- 进入人机训练并选狸花猫+恐龙服；倒计时横幅显示 3、2、1、开战。
- `Q` 开始后状态为 `heal`、状态标签「回血中」出现；按住 `W` 380ms，z 保持 -2.6 不变（不能移动）；3 秒后恢复 `idle`。
- 面向 +Z 时按 `D`：x 变为约 -2.15（屏幕右侧 = -X），方向正确。
- 鼠标向右看：yaw 0 → -0.245，方向正确。
- 无 pageerror / console error。

## 手机触屏 E2E

命令：`node scripts/e2e-mobile.mjs portrait`、`node scripts/e2e-mobile.mjs landscape`（`?touch=1`）

- **390×844 竖屏**与 **844×390 横屏**两个流程均 exit 0，无 console error。
- 触屏布局渲染正常：虚拟摇杆在左下，技能/攻击/防御在右下。
- 鼠标模拟手指拖动左侧摇杆：z 从 -2.6 → 1.4（向前移动成功）。
- 在空白区域拖动视角：yaw 从 0 → -0.1488（向右转成功）。
- 点击触屏「攻击」：木偶 HP 减少 12；按钮状态/技能栏与冷却显示正常。
- 点击「蓄力」：`fcharge`，攻击按钮文案变为「释放」；点击后命中，木偶 HP 减少约 30。
- 点击「重置」：木偶与玩家位置、血量与哈气恢复。

## 音频

命令：`node scripts/test-audio.mjs`

- 页面未点击前：`audio.unlocked=false`、菜单 BGM `paused=true`。
- 点击页面后：`unlocked=true`、`currentTime` 正常推进（0.79 → 2.19 秒），`readyState=4`；所有音频资源加载成功。
- 静音按钮：`muted=true`、图标 🔇、BGM 实际音量 `0`。
- 音量滑条调到 30：`volume=0.3`、菜单 BGM 音量 0.19（0.62×0.3）。
- 其他 BGM/音效改为按需加载，降低首次打开流量。

### 真实猫叫音效修订

按用户反馈，已移除“用 TTS 念老吴老吴”的旧实现，并把战斗/猫咪发声替换为 **CC0 真实猫咪录音**（来源与授权见 [`AUDIO_CREDITS.md`](./AUDIO_CREDITS.md)）：

- `laowu.wav` 2.42s：暹罗猫两段真实嗷呜拼接（“老吴老吴” = 猫咪“嗷呜嗷呜”的梗）；Q 回血时播放。
- `hiss.wav` 0.67s：真实公猫哈气；E 时播放。
- `slash.wav` 0.62s：普通攻击起手短喵；服务端新增 `attackStart` 事件，由 `e2e-training` 实测触发 `slash`。
- `heavy.wav` 1.47s（蓄力释放）、`charge-start.wav` 0.72s（蓄力中低吼）、`hit.wav` 1.35s / `hurt.wav` 1.15s / `hit-heavy.wav` 1.07s（命中、挨打、重击）、`evade.wav` 0.96s（闪避成功小奶猫叫）。
- `node scripts/test-audio.mjs`：用浏览器 `AudioContext.decodeAudioData` 逐个解码 9 个真实猫叫 WAV，全部成功且时长正确。
- `node scripts/e2e-training.mjs` 日志：Q 触发 `['laowu']`；E 触发 `hiss`；鼠标普攻触发 `slash`；`node scripts/test-sim.mjs` 16/16 通过（含 `attackStart` 断言）。

## 四足猫 / 拟真姿态修订

按用户反馈，猫猫已从拟人站立模型改为四足猫（`src/three/catModel.js`）：肩/髋 + 膝（肘）两节式四肢、6 节链式尾巴、头颈独立控制，去掉了脸颊腮红、头顶呆毛以及人形抱奖杯/举手等动作。待机与战斗动作全部程序化生成。

- 待机循环（选猫预览）：19 秒一次，依次张望 → 趴伏（农民揣）→ 抬爪舔毛 → 嗅地 → 打哈欠。新主题下脚本在 `idleClock≈1.42`（alert）、`4.83`（loaf 0.90）、`8.69`（groom 0.86）、`11.17`（sniff 0.86）、`13.77`（yawn 开始）分别确认权重并截屏，动作正常。SwiftShader 下帧率降低且每帧 dt 有上限，因此截图脚本按 `idleClock` / 权重条件等待，不按秒数等待。
- 战斗姿态：常驻低伏（额外下沉 0.085 + 待机 0.03 模型单位）；普攻为抬起右前爪的拍击，蓄力时压低身体并带臀部小晃，F 释放为双前爪前伸扑击，防御压身收头，闪避弹开，Q 趴伏炸毛，E 哈气张嘴竖毛，失败/血量归零为侧躺。
- 用临时姿态脚本（停掉选猫场景动画环后手动推进 70 帧并渲染）检查了 idle / attack-windup / attack-swipe / fcharge / frelease / guard / heal / dodge / dead / victory / defeat 这 11 个姿态，均正常渲染。
- 相机降到猫背附近：距离 5.1、默认仰角 0.22、肩偏移 0.5，视点高度约 0.56；效果截图为 `03-battle-start.png`、`05-hiss-broken.png` 等。
- 本次修订之后重新运行并通过：`e2e-training.mjs`（exit 0）、`e2e-gameplay.mjs`（exit 0）、`e2e-mobile.mjs portrait` 与 `landscape`（exit 0）。
- 最终截图更新于 `docs/screenshots/`：`13-idle-groom.png`（舔毛）、`14-idle-yawn.png`（打哈欠）、`15-idle-cow.png`（原皮四足猫）、`16-idle-loaf.png`（趴伏）、`17-idle-alert.png`（张望）与 `18-mobile-menu.png`（手机主菜单）。

## 雨夜霓虹主题修订（参考《Stray / 迷失》）

- 对战场景重写为雨夜旧城：湿石板、反光水洼、细雨线、旧混凝土楼立面、湿痕窗格、空调外机、管线、灯串、垃圾箱、售卖机、配电箱与街角野草；程序化霓虹「喵面馆」「24H」「夜猫」「猫街」「BAR」等带点光与闪烁。
- 主菜单改为雨夜街心霓虹平台，选猫舞台改为潮湿霓虹环、星星灯与街招，结算改为暗场古铜王座与冷蓝软垫；全部截图人工审阅。
- `src/styles/stray.css` 把界面换为烟玻深色、细描边、琥珀按钮与无衬线标题；更新了主菜单文案与部分猫猫故事。`docs/ART_DIRECTION.md` 记录了配色和实现位置。
- 本轮视觉修改后重新运行并通过：`node scripts/e2e-training.mjs`（Q 期间按住 W，z 保持 -2.6；exit 0）、`node scripts/e2e-gameplay.mjs`（exit 0）、`node scripts/e2e-mobile.mjs portrait` / `landscape`（exit 0）。
- 软渲染下全屏截图会耗时数秒，E2E 中原来“截图后再验证 3 秒破防增伤”的固定顺序导致破防自然过期；已把 `e2e-gameplay.mjs` 改为截图后若破防剩余不足则等 E 冷却补一次嘲讽（仍是“破防后下一击”），并验证破防后的普通攻击 21.9 点伤害；规则与数值没有改变。
- 主题截图更新在 `docs/screenshots/`（01–18），替换了旧奶油色版本；`16-pounce-release.png` 旧图已移除。

## P5 风格头顶血条 / 哈气条

- 顶部两侧的大血条卡移除；`hud-top` 只保留居中的 1v1 与延迟。两张 `.fighter-card` 改由 `main.js` 的 `refreshOverheadHud()` 每帧更新，位置来自 `BattleScene.getOverheadAnchor()` 的 3D 猫头投影（木偶取头顶高度）。
- 红色 HP 条、黄色哈气条采用白边黑底、点阵、斜切、粗体数字、星星指针与斜体状态徽章；CSS 在 `src/styles/hud-p5.css`。
- 两张头顶卡投影重叠时，代码将靠上的卡片上移并用 `.overhead-leader` 细线/菱形指针拉回原位；手机横屏另有更紧凑的尺寸。
- 截屏复查：桌面 1440×900、竖屏 390×844、横屏 844×390 均能看到两条 HUD 跟随各自猫头（训练木偶也显示「∞」血条）；移动端提示条不再遮住木偶的头顶卡。
- 按用户反馈再次缩小：桌面卡宽上限 152px、手机竖屏上限 132px、横屏上限 122px（与猫头相当）；字号、HP/哈气条高、内边距和状态标签同步缩小。缩小后重新运行 `e2e-training.mjs`、`e2e-mobile.mjs portrait` / `landscape`、`e2e-gameplay.mjs` 均 exit 0，并更新了桌面与手机截图。
- 本改动后重新运行：`e2e-training.mjs` exit 0、`e2e-gameplay.mjs` exit 0（破防增伤 21.9 通过）、`e2e-mobile.mjs portrait` / `landscape` exit 0；`test-sim.mjs` 16/16，`test-audio.mjs` 通过。
- 说明：同时运行多个无头 Edge 的软渲染测试时，其中一次 E2E 曾在等待进入 `playing` 的 10 秒超时；单独重跑即 exit 0。这是 SwiftShader 资源竞争的测试偶发超时，不是规则失败。

## 部署与外部验证

- **Railway 已上线**：<https://hakimi-production.up.railway.app>，健康检查 `GET /healthz` 返回 HTTP 200（`ok:true`），首页 200。
- 2026-12-19 首次上线后，从公网地址运行训练场端到端通过；2026-12-21 本轮修改后推送到 GitHub `main`，由 Railway 自动重新部署并再次验证 `/healthz` 与页面资源。
- 本次采用无需绑卡的 Railway 试用；部署页面显示剩余 30 天或 $5 美金额度，到期/用尽以后按 Railway 当时的政策处理。
- **Docker 镜像本地构建**：当前 Windows 环境未安装 Docker，未在本机构建镜像；Railway 已成功实际构建并运行 `Dockerfile`。
- 历史平台尝试：Render 当前要求绑卡验证；Hugging Face 免费账号创建 Docker Space 返回 HTTP 402（需要 PRO）；两者均未作为最终上线平台。
