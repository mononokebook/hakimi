/**
 * 触屏设备的横屏外壳（移动端始终以横屏视口运行）。
 *
 * 浏览器要求「全屏 + 用户手势」才允许锁定屏幕方向，无法在页面打开瞬间强制系统旋转。
 * 因此这里用一个 iframe 承载游戏：
 *   - 横屏时：iframe 与屏幕等大，不旋转；
 *   - 竖屏时：iframe 始终按横屏尺寸（宽 = 屏幕高度，高 = 屏幕宽度）布局，再整体旋转 90°，
 *     把画面铺满竖持的屏幕 —— 游戏从第一帧起就运行在横屏布局里，不再显示“请把手机横过来”。
 * 同时在首次触摸时尝试进入全屏并锁定系统横屏（Android Chrome 等支持时生效）；
 * 用户把手机横过来后外壳自动取消旋转，游戏会话不会中断。
 */
(function () {
  'use strict';

  const query = new URLSearchParams(window.location.search);
  const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  const isTouch = query.get('touch') === '1' || (query.get('desktop') !== '1' && coarse);
  // frame=1 是外壳里的游戏子文档，不再嵌套第二层外壳。
  if (!isTouch || query.get('frame') === '1') return;

  window.__HAKIMI_SHELL__ = true;
  document.documentElement.classList.add('landscape-shell');

  let frame = null;
  let probe = null;
  let lockRequested = false;

  function readSafeInsets() {
    if (!probe) return { top: 0, right: 0, bottom: 0, left: 0 };
    const cs = window.getComputedStyle(probe);
    return {
      top: parseFloat(cs.paddingTop) || 0,
      right: parseFloat(cs.paddingRight) || 0,
      bottom: parseFloat(cs.paddingBottom) || 0,
      left: parseFloat(cs.paddingLeft) || 0,
    };
  }

  function applySafeInsets(rotated) {
    if (!frame) return;
    let doc;
    try {
      doc = frame.contentDocument;
    } catch {
      return;
    }
    if (!doc || !doc.documentElement) return;
    const safe = readSafeInsets();
    // 顺时针旋转 90° 时：画面顶边贴着屏幕右边，底边贴着屏幕左边，左边贴着屏幕顶边，右边贴着屏幕底边。
    const mapped = rotated
      ? { top: safe.right, right: safe.bottom, bottom: safe.left, left: safe.top }
      : safe;
    const root = doc.documentElement;
    root.style.setProperty('--safe-top', `${mapped.top}px`);
    root.style.setProperty('--safe-right', `${mapped.right}px`);
    root.style.setProperty('--safe-bottom', `${mapped.bottom}px`);
    root.style.setProperty('--safe-left', `${mapped.left}px`);
  }

  function layout() {
    if (!frame) return;
    const vw = window.innerWidth || document.documentElement.clientWidth || 390;
    const vh = window.innerHeight || document.documentElement.clientHeight || 844;
    const rotated = vh > vw;
    const width = rotated ? vh : vw;
    const height = rotated ? vw : vh;
    frame.style.width = `${width}px`;
    frame.style.height = `${height}px`;
    frame.style.transform = rotated
      ? 'translate(-50%, -50%) rotate(90deg)'
      : 'translate(-50%, -50%)';
    document.documentElement.dataset.shellOrientation = rotated ? 'portrait-rotated' : 'landscape';
    applySafeInsets(rotated);
  }

  /** 首次触摸时尝试进入全屏并锁定系统横屏；不支持或被拒绝时静默退回 CSS 旋转。 */
  function requestLandscapeLock() {
    if (lockRequested) return;
    lockRequested = true;
    try {
      // 桌面浏览器（含自动化测试）没有真实触屏，不触发全屏。
      if (navigator.maxTouchPoints === 0 && !('ontouchstart' in window)) return;
      if (window.innerWidth >= window.innerHeight) return;
      const orientation = screen.orientation;
      if (!orientation || typeof orientation.lock !== 'function') return;
      const lock = () => {
        try {
          const result = orientation.lock('landscape');
          if (result && typeof result.catch === 'function') result.catch(() => {});
        } catch {
          // 浏览器不支持方向锁：继续使用 CSS 旋转的横屏画面。
        }
      };
      const root = document.documentElement;
      if (!document.fullscreenElement && typeof root.requestFullscreen === 'function') {
        try {
          const request = root.requestFullscreen({ navigationUI: 'hide' });
          if (request && typeof request.then === 'function') {
            request.then(() => setTimeout(lock, 80)).catch(lock);
          } else {
            setTimeout(lock, 80);
          }
        } catch {
          lock();
        }
      } else {
        lock();
      }
    } catch {
      // ignore
    }
  }

  function mount() {
    probe = document.createElement('div');
    probe.id = 'safe-area-probe';
    probe.setAttribute('aria-hidden', 'true');
    probe.style.cssText =
      'position:fixed;inset:0;visibility:hidden;pointer-events:none;' +
      'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) ' +
      'env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
    document.body.appendChild(probe);

    frame = document.createElement('iframe');
    frame.id = 'landscape-frame';
    frame.className = 'landscape-shell-frame';
    frame.title = '哈基米';
    frame.setAttribute('allow', 'fullscreen; autoplay');
    frame.setAttribute('allowfullscreen', '');

    const frameQuery = new URLSearchParams(window.location.search);
    frameQuery.set('frame', '1');
    frameQuery.set('touch', '1');
    frame.src = `${window.location.pathname}?${frameQuery.toString()}${window.location.hash}`;
    frame.addEventListener('load', () => {
      layout();
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        doc.addEventListener('pointerdown', requestLandscapeLock, { passive: true, once: true });
        doc.addEventListener('click', requestLandscapeLock, { passive: true, once: true });
        doc.addEventListener('keydown', requestLandscapeLock, { once: true });
      } catch {
        // ignore
      }
    });
    document.body.appendChild(frame);
    layout();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  } else {
    mount();
  }

  window.addEventListener('resize', layout);
  window.addEventListener('orientationchange', () => setTimeout(layout, 80));
  if (window.visualViewport) window.visualViewport.addEventListener('resize', layout);
})();