/**
 * @fileoverview 主页核心交互脚本
 *
 * 包含三个独立模块：
 *   1. 导航高亮：根据滚动位置同步 nav .active 与 aria-current
 *   2. 打字机效果：循环展示个人关键词，兼容「减少动态效果」偏好
 *   3. 站点运行计时器：实时显示从建站日期至今的天/时/分/秒
 *
 * 所有逻辑封装在立即执行函数中，不向全局作用域暴露变量。
 */
(() => {
  'use strict';

  /* ========================================================================
     可配置项
     ======================================================================== */
  /** @type {string[]} 打字机依次展示的关键词 */
  const ROLES = ['编程', '开源', '创新', '分享'];

  /** @type {number} 逐字输入间隔（毫秒） */
  const TYPING_DELAY = 100;
  /** @type {number} 逐字删除间隔（毫秒） */
  const ERASING_DELAY = 50;
  /** @type {number} 完整显示后的停留时间（毫秒） */
  const NEW_TEXT_DELAY = 2000;
  /** @type {number} 点击导航后短暂锁定高亮的时间（毫秒，覆盖平滑滚动过程） */
  const NAV_CLICK_LOCK_MS = 700;
  /** @type {number} 触发高亮的视口比例（元素顶部越过该位置即视为当前区块） */
  const ACTIVATION_RATIO = 0.4;

  /**
   * 站点开始搭建的时间：2025 年 9 月 20 日 00:00:00（本地时间）
   * 注意：Date 构造函数的月份从 0 开始，因此 9 月应写作 8。
   * @type {Date}
   */
  const START_DATE = new Date(2025, 8, 20, 0, 0, 0);

  /* ========================================================================
     1. 导航高亮
     ======================================================================== */

  /**
   * 根据滚动位置更新导航高亮状态，并处理点击后的短暂锁定与滚动节流。
   * @returns {void}
   */
  function initNavHighlight() {
    const navLinks = Array.from(document.querySelectorAll('nav ul li a'));
    if (navLinks.length === 0) return;

    /** @type {Array<{ el: Element, link: HTMLAnchorElement }>} 锚点与区块的映射缓存 */
    const sections = [];
    /** @type {number} 点击导航后的锁定截止时间（时间戳） */
    let lockUntil = 0;
    /** @type {HTMLAnchorElement|null} 被点击锁定的目标链接 */
    let lockedLink = null;
    /** @type {boolean} 是否有待处理的滚动更新 */
    let scrollTicking = false;

    /** 重建锚点映射；窗口尺寸变化时区块位置可能改变，需要重新计算。 */
    function buildSectionsMap() {
      sections.length = 0;
      navLinks.forEach((link) => {
        const hash = link.getAttribute('href');
        if (!hash || hash === '#') return;
        const el = document.querySelector(hash);
        if (el) sections.push({ el, link });
      });
    }

    /** 高亮指定链接，并同步无障碍属性 aria-current。 */
    function setActive(link) {
      navLinks.forEach((item) => {
        const isActive = item === link;
        item.classList.toggle('active', isActive);
        if (isActive) {
          item.setAttribute('aria-current', 'page');
        } else {
          item.removeAttribute('aria-current');
        }
      });
    }

    /** 计算当前滚动位置对应的高亮链接。 */
    function resolveCurrentLink() {
      if (sections.length === 0) return null;
      // 动态读取视口高度，避免窗口缩放后仍使用旧阈值
      const offset = window.innerHeight * ACTIVATION_RATIO;

      // 取最后一个顶部已越过触发线的区块；若已到底部则直接高亮最后一项
      let current = sections[0].link;
      for (const section of sections) {
        if (section.el.getBoundingClientRect().top <= offset) {
          current = section.link;
        }
      }
      const reachedBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
      if (reachedBottom) {
        current = sections[sections.length - 1].link;
      }
      return current;
    }

    /** 实际执行的更新逻辑。 */
    function updateActive() {
      if (Date.now() < lockUntil && lockedLink) {
        setActive(lockedLink);
        return;
      }
      setActive(resolveCurrentLink());
    }

    // 点击导航时立刻反馈高亮，并在平滑滚动期间保持该状态
    navLinks.forEach((link) => {
      link.addEventListener('click', () => {
        lockedLink = link;
        lockUntil = Date.now() + NAV_CLICK_LOCK_MS;
        setActive(link);
      });
    });

    // 使用 requestAnimationFrame 节流，避免滚动时频繁读取布局
    window.addEventListener('scroll', () => {
      if (scrollTicking) return;
      scrollTicking = true;
      requestAnimationFrame(() => {
        updateActive();
        scrollTicking = false;
      });
    }, { passive: true });

    window.addEventListener('resize', () => {
      buildSectionsMap();
      updateActive();
    });

    buildSectionsMap();
    updateActive();
  }

  /* ========================================================================
     2. 打字机效果
     ======================================================================== */

  /**
   * 启动打字机动画：逐字输入 → 停留 → 逐字删除 → 切换下一个词。
   * 若用户开启「减少动态效果」，则静态显示第一个关键词。
   * @returns {void}
   */
  function initTypewriter() {
    const typedElement = document.querySelector('.typed');
    if (!typedElement || ROLES.length === 0) return;

    // 尊重系统无障碍偏好，不启动循环动画
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      typedElement.textContent = ROLES[0];
      return;
    }

    let roleIndex = 0;
    let charIndex = 0;
    let isDeleting = false;
    let timerId = null;

    /** 调度下一次文本更新。 */
    function scheduleTick() {
      const currentRole = ROLES[roleIndex];
      let delay;

      if (isDeleting) {
        charIndex -= 1;
        delay = ERASING_DELAY;
      } else {
        charIndex += 1;
        delay = TYPING_DELAY;
      }
      typedElement.textContent = currentRole.slice(0, charIndex);

      if (!isDeleting && charIndex === currentRole.length) {
        isDeleting = true;
        delay = NEW_TEXT_DELAY;
      } else if (isDeleting && charIndex === 0) {
        isDeleting = false;
        roleIndex = (roleIndex + 1) % ROLES.length;
        delay = TYPING_DELAY;
      }

      timerId = window.setTimeout(scheduleTick, delay);
    }

    /** 页面隐藏时暂停动画，回到前台时恢复，减少后台资源消耗。 */
    function syncVisibility() {
      if (document.hidden) {
        window.clearTimeout(timerId);
        timerId = null;
      } else if (timerId === null) {
        scheduleTick();
      }
    }

    document.addEventListener('visibilitychange', syncVisibility);
    timerId = window.setTimeout(scheduleTick, NEW_TEXT_DELAY);
  }

  /* ========================================================================
     3. 站点运行计时器
     ======================================================================== */

  /**
   * 每秒刷新页脚中的站点运行天数、小时、分钟与秒数。
   * @returns {void}
   */
  function initSiteTimer() {
    const fields = {
      days: document.getElementById('days'),
      hours: document.getElementById('hours'),
      minutes: document.getElementById('minutes'),
      seconds: document.getElementById('seconds')
    };
    if (Object.values(fields).some((el) => !el)) return;

    /** 将数字补零到指定长度（不足两位时左侧补 0）。 */
    const pad = (value) => String(value).padStart(2, '0');

    function updateTimer() {
      // 防止系统时间早于建站时间时出现负数
      const diff = Math.max(0, Date.now() - START_DATE.getTime());
      const oneDay = 24 * 60 * 60 * 1000;
      const oneHour = 60 * 60 * 1000;
      const oneMinute = 60 * 1000;

      fields.days.textContent = String(Math.floor(diff / oneDay));
      fields.hours.textContent = pad(Math.floor((diff % oneDay) / oneHour));
      fields.minutes.textContent = pad(Math.floor((diff % oneHour) / oneMinute));
      fields.seconds.textContent = pad(Math.floor((diff % oneMinute) / 1000));
    }

    updateTimer();
    window.setInterval(updateTimer, 1000);
    // 浏览器后台标签页会降频定时器，切回前台时立刻校准一次
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) updateTimer();
    });
  }

  /* ========================================================================
     统一初始化入口
     ======================================================================== */
  function init() {
    initNavHighlight();
    initTypewriter();
    initSiteTimer();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    // defer 脚本执行时 DOM 可能已就绪，直接初始化
    init();
  }
})();
