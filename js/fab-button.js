/**
 * @fileoverview 悬浮操作按钮（FAB）控制器
 *
 * 采用「动作注册表 + data-fab-action 事件委托」模式：
 * 新增功能只需在 HTML 中添加 <button class="fab" data-fab-action="xxx">，
 * 并在 FAB_ACTIONS 中注册同名处理函数，无需改动事件绑定代码。
 */
(() => {
  'use strict';

  /** @type {HTMLElement} 根元素，主题以 theme="day" / "night" 属性挂载 */
  const html = document.documentElement;
  /** @type {string} 本地存储中保存主题偏好使用的键名 */
  const THEME_STORAGE_KEY = 'theme';
  /** @type {number} 判定为「位于页面顶部」的滚动阈值（像素） */
  const TOP_THRESHOLD = 10;

  /* ========================================================================
     本地存储工具：隐私模式或禁用 Cookie 时可能抛异常，统一降级为内存读写
     ======================================================================== */
  const store = {
    /** @type {string|null} 内存兜底值 */
    memory: null,

    /**
     * 读取存储值。
     * @param {string} key - 存储键名
     * @returns {string|null} 存储值，不可用时返回内存兜底值或 null
     */
    get(key) {
      try {
        return localStorage.getItem(key);
      } catch (_) {
        return this.memory;
      }
    },

    /**
     * 写入存储值。
     * @param {string} key - 存储键名
     * @param {string} value - 存储值
     * @returns {void}
     */
    set(key, value) {
      this.memory = value;
      try {
        localStorage.setItem(key, value);
      } catch (_) {
        // 忽略存储不可用错误，页面内主题切换仍可正常工作
      }
    }
  };

  /**
   * 同步主题切换按钮的图标与无障碍状态。
   * @param {boolean} isNight - 当前是否为夜间主题
   * @returns {void}
   */
  function syncThemeButton(isNight) {
    const btn = document.querySelector('[data-fab-action="theme"]');
    if (!btn) return;

    const icon = btn.querySelector('#theme-icon');
    if (icon) {
      icon.classList.toggle('fa-moon', isNight);
      icon.classList.toggle('fa-sun', !isNight);
    }
    btn.setAttribute('aria-pressed', String(isNight));
    btn.setAttribute('aria-label', isNight ? '切换到日间主题' : '切换到夜间主题');
  }

  /* ========================================================================
     动作注册表：键名与 HTML 的 data-fab-action 一一对应
     ======================================================================== */
  const FAB_ACTIONS = {
    /**
     * 返回顶部 / 滑到底部（按当前滚动位置自动切换目标）。
     * @returns {void}
     */
    top() {
      const isTop = window.scrollY < TOP_THRESHOLD;
      window.scrollTo({
        top: isTop ? document.body.scrollHeight : 0,
        behavior: 'smooth'
      });
    },

    /**
     * 切换日间 / 夜间主题并持久化偏好。
     * @returns {void}
     */
    theme() {
      const isNight = html.getAttribute('theme') === 'night';
      const nextTheme = isNight ? 'day' : 'night';
      html.setAttribute('theme', nextTheme);
      syncThemeButton(nextTheme === 'night');
      store.set(THEME_STORAGE_KEY, nextTheme);
    },

    /**
     * 扩展示例：保留占位动作，便于按同一模式继续添加新按钮。
     * @returns {void}
     */
    download() {
      console.info('[FAB] 已触发 download 动作，可在此编写具体逻辑。');
    }
  };

  /* ========================================================================
     初始化
     ======================================================================== */

  /**
   * 读取已保存主题，缺省时跟随系统「深色模式」偏好。
   * 与 index.html <head> 中的防闪烁脚本逻辑保持一致。
   * @returns {void}
   */
  function initTheme() {
    const saved = store.get(THEME_STORAGE_KEY);
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const initial = saved === 'night' || saved === 'day' ? saved : (prefersDark ? 'night' : 'day');

    html.setAttribute('theme', initial);
    syncThemeButton(initial === 'night');

    // 用户未手动选择过时，实时跟随系统外观变化
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    mediaQuery.addEventListener('change', (event) => {
      if (store.get(THEME_STORAGE_KEY)) return;
      const next = event.matches ? 'night' : 'day';
      html.setAttribute('theme', next);
      syncThemeButton(next === 'night');
    });
  }

  /**
   * 监听滚动，动态切换「返回顶部 / 滑到底部」按钮的箭头与无障碍标签。
   * @returns {void}
   */
  function initBackToTopIcon() {
    const topBtn = document.querySelector('.fab[data-fab-action="top"]');
    if (!topBtn) return;

    const icon = topBtn.querySelector('.fab-icon');
    let ticking = false;

    function toggleIcon() {
      const isTop = window.scrollY < TOP_THRESHOLD;
      if (icon) icon.textContent = isTop ? '↓' : '↑';
      topBtn.setAttribute('aria-label', isTop ? '滑动到底部' : '返回顶部');
    }

    toggleIcon();
    window.addEventListener('scroll', () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(() => {
        toggleIcon();
        ticking = false;
      });
    }, { passive: true });
  }

  /**
   * 事件委托：统一处理所有带 data-fab-action 的按钮，动态新增按钮同样生效。
   * @returns {void}
   */
  function bindFabActions() {
    document.addEventListener('click', (event) => {
      const btn = event.target.closest('.fab[data-fab-action]');
      if (!btn) return;

      const action = btn.dataset.fabAction;
      if (Object.prototype.hasOwnProperty.call(FAB_ACTIONS, action)) {
        FAB_ACTIONS[action](btn);
      } else {
        console.warn(`[FAB] 未定义的动作: ${action}`);
      }
    });
  }

  initTheme();
  initBackToTopIcon();
  bindFabActions();
})();
