// 触屏设备由横屏外壳（public/landscape-shell.js）先在 iframe 里加载游戏；
// 桌面端直接在本文档加载主程序。
if (!window.__HAKIMI_SHELL__) {
  import('./main.js');
}