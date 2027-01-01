// ==UserScript==
// @name         鼠标侧键倍速
// @namespace    https://local.videoseek/
// @version      1.0.1
// @description  鼠标侧键直接控制网页视频：短按 ±5 秒；长按倍速（滚轮 0.3~5×）/ 可调倒带；左键锁定、再长按继续倍速松开解锁；接管播放器自带倍速；倍速 toast 融入播放器（全屏/网页全屏/画中画）；iframe 内嵌播放器支持；按网站独立配置/禁用/每站记住锁定倍速；锁定常驻徽标；toast 自由宽高与独立动画开关
// @author       F1YM4ch1n3
// @match        *://*/*
// @match        file:///*
// @grant        GM_info
// @run-at       document-start
// ==/UserScript==
(() => {
  'use strict';

  /* ================== 配置区（默认值；扩展内可用设置页覆盖） ================== */
  const DEFAULT_CFG = {
    enabled: true,       // 总开关
    step: 5,             // 短按快进/快退秒数
    holdMs: 260,         // 按住超过这个毫秒数算长按

    holdRate: 2,         // 长按进入倍速时的起始倍率
    rateMin: 0.3,        // 滚轮能调到的最低倍速
    rateMax: 5,          // 滚轮能调到的最高倍速
    rateStep: 0.25,      // 滚轮一格调整多少（按住 Shift 变 1/5 步长）
    wheelTick: 80,       // 多少 deltaY 算一格滚轮
    rememberRate: false, // true = 记住上次滚轮调到的倍速，下次长按直接用

    holdRewind: true,    // 长按后退侧键 = 连续倒带（false 则长按后退侧键什么都不做）
    rewindStep: 2,       // 长按后退侧键倒带：每次后退秒数
    rewindInterval: 180, // 长按后退侧键倒带：触发间隔（毫秒）

    pointerOnly: true,   // 指针不在视频上就一律当普通页面：光标压在画面上才算视频
    mainAreaRatio: 0.2,  // 指针下没有视频时的兜底门槛（pointerOnly=false 才用）
    previewRatio: 0.12,  // 小于这个比例且默认静音的才算封面预览；0.3 太松，会把静音小窗的主视频误杀

    sideButtons: true,   // 直接抓 mouse button 3/4（扩展独立工作，不需要 AHK）
    navFallback: true,   // 没有视频时，把侧键还原成浏览器的前进/后退
    fallbackKeys: true,  // 播放器锁了 currentTime 时，改发 ←/→ 给它自己处理
    osd: true,
    osdDuration: 1200,   // toast 显示时长（毫秒）
    holdToastPersist: true, // 长按倍速（含锁定后的长按）期间让 toast 保持显示，松开后再按时长淡出
    playerToast: true,   // 倍速 toast 融入视频播放器（普通/网页全屏/全屏；画中画用原生字幕轨显示）
    hijackRate: true,    // 接管站点/播放器自己的倍速变化，统一显示本扩展的倍速 toast
    speedAnim: true,      // 倍速播放（长按倍速或锁定倍速）时 toast 的脉冲 / 流光扫过动画
    edgeAnim: true,       // 倍速播放时屏幕上下边缘的流动条纹 / 发光动画（独立开关）
    lockBadge: true,      // 锁定倍速时右下角常驻 🔒 x× 小徽标
    osdStyle: 'default', // default | glass | liquid | neon | terminal | pill | outline | custom
    osdPosX: 50,          // toast 水平位置（视口宽度百分比，50=居中）
    osdPosY: 14,          // toast 顶部位置（视口高度百分比）
    osdScale: 100,        // 旧版统一缩放（%）；osdScaleX/osdScaleY 未设置时作为两者的回退值
    osdScaleX: 0,         // toast 水平缩放（%）；0 = 沿用 osdScale
    osdScaleY: 0,         // toast 垂直缩放（%）；0 = 沿用 osdScale
    osdBg: 'rgba(16,16,18,.88)', // custom：背景色
    osdColor: '#ffffff',          // custom：文字色
    osdBorder: 'rgba(255,255,255,.18)', // custom：描边色
    osdRadius: 12,       // custom：圆角（px）
    osdFontSize: 18,     // custom：字号（px）
    siteRateMemory: true, // 记住每个网站的锁定倍速，并作为下次长按的起始倍率
    siteRateAutoApply: false, // 打开站点视频时自动应用记住的倍速（默认关闭，避免莫名 2×）
    debug: false,
  };
  const CFG = { ...DEFAULT_CFG };

  const IS_TOP = (() => { try { return window.top === window; } catch (_) { return false; } })();
  const OWN_SITE_KEY = (() => {
    try { return location.protocol === 'file:' ? 'file://' : String(location.hostname || '').toLowerCase(); } catch (_) { return ''; }
  })();
  let siteKey = OWN_SITE_KEY;
  let globalCfg = { ...DEFAULT_CFG };
  let siteRules = {};
  let siteRates = {};
  let relayActive = false;
  const SITE_SKIP_KEYS = new Set(['enabled', 'rememberRate', 'siteRateMemory', 'siteRateAutoApply', 'debug']);

  function rebuildCfg() {
    const next = { ...DEFAULT_CFG, ...globalCfg };
    next.enabled = globalCfg.enabled !== false;
    const rule = siteKey && siteRules && siteRules[siteKey];
    if (rule && typeof rule === 'object') {
      for (const key of Object.keys(DEFAULT_CFG)) {
        if (SITE_SKIP_KEYS.has(key)) continue;
        if (Object.prototype.hasOwnProperty.call(rule, key)) next[key] = rule[key];
      }
      if (rule.disabled === true) next.enabled = false;
    }
    Object.assign(CFG, next);
  }

  const HAS_CHROME = typeof chrome !== 'undefined' && !!(chrome.runtime && chrome.runtime.id);
  if (HAS_CHROME && chrome.storage && chrome.storage.local) {
    try {
      chrome.storage.local.get(null, (stored) => {
        const s = stored && typeof stored === 'object' ? stored : {};
        globalCfg = { ...DEFAULT_CFG };
        for (const key of Object.keys(DEFAULT_CFG)) {
          if (Object.prototype.hasOwnProperty.call(s, key)) globalCfg[key] = s[key];
        }
        siteRules = s.siteRules && typeof s.siteRules === 'object' ? s.siteRules : {};
        siteRates = s.siteRates && typeof s.siteRates === 'object' ? s.siteRates : {};
        rebuildCfg();
        applyCfgChange();
        maybeReapplySiteRate();
      });
      chrome.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        let cfgChanged = false;
        for (const k of Object.keys(changes)) {
          const nv = changes[k].newValue;
          if (k === 'siteRules') {
            siteRules = nv && typeof nv === 'object' ? nv : {};
            cfgChanged = true;
          } else if (k === 'siteRates') {
            siteRates = nv && typeof nv === 'object' ? nv : {};
          } else if (Object.prototype.hasOwnProperty.call(DEFAULT_CFG, k)) {
            if (nv === undefined) delete globalCfg[k];
            else globalCfg[k] = nv;
            cfgChanged = true;
          }
        }
        if (cfgChanged) {
          rebuildCfg();
          applyCfgChange();
          maybeReapplySiteRate();
        }
      });
    } catch (_) {}
  }

  // 可选兼容通道：旧 AHK 转发来的虚拟键 F15 = 后退、F16 = 前进（不影响直接抓侧键）
  const VK = { back: 'F15', forward: 'F16' };
  /* ============================================ */

  const log = (...a) => CFG.debug && console.log('[sidebtn]', ...a);

  function fmt(t) {
    if (!Number.isFinite(t) || t < 0) return '--:--';
    const s = Math.floor(t % 60);
    const m = Math.floor(t / 60) % 60;
    const h = Math.floor(t / 3600);
    const mm = String(m).padStart(2, '0');
    const ss = String(s).padStart(2, '0');
    return h > 0 ? `${h}:${mm}:${ss}` : `${m}:${ss}`;
  }

  const rateText = (r) => `${Number((r || 1).toFixed(2))}×`;
  const vpArea = () => Math.max(1, innerWidth * innerHeight);
  const areaRatio = (v) => {
    const r = v.getBoundingClientRect();
    return (r.width * r.height) / vpArea();
  };

  /* ---------- 鼠标位置（键盘事件没有坐标，直接抓侧键时仍可用事件自身的坐标） ---------- */
  let lastPt = null;
  document.addEventListener('pointermove', (e) => {
    lastPt = { x: e.clientX, y: e.clientY };
  }, { capture: true, passive: true });

  /* ---------- 可见性 / 预览判定 ---------- */
  function isVisible(v) {
    if (!v || !v.isConnected) return false;
    const cs = getComputedStyle(v);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    if (Number(cs.opacity) < 0.05) return false;
    const r = v.getBoundingClientRect();
    if (r.width < 80 || r.height < 45) return false;
    if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return false;
    return true;
  }

  // 封面悬停预览：默认静音 + 不占屏 + 没有控件
  function isPreview(v) {
    if (document.fullscreenElement) return false;
    if (v.controls) return false;
    const ratio = areaRatio(v);
    if (ratio < 0.05) return true;
    return v.muted && v.defaultMuted && ratio < CFG.previewRatio;
  }

  // 真·播放器：全屏 / 带原生控件 / 有声 / 占屏够大
  function isMainPlayer(v) {
    if (!isVisible(v)) return false;
    const fs = document.fullscreenElement;
    if (fs && (fs === v || fs.contains(v))) return true;
    if (v.controls) return true;
    if (!v.muted && v.volume > 0) return true;
    return areaRatio(v) >= CFG.mainAreaRatio;
  }

  /* ---------- 指针下面到底是不是视频 ---------- */
  function videoAtPoint(x, y) {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;

    const stack = (document.elementsFromPoint
      ? document.elementsFromPoint(x, y)
      : [document.elementFromPoint(x, y)]).filter(Boolean);

    for (const el of stack) {
      if (el.tagName === 'VIDEO' && isVisible(el)) return el;
    }

    // 视频被播放器覆盖层挡住：沿祖先链向上找，用 rect 命中点来筛，避免抓到隔壁卡片的预览
    let node = stack[0];
    for (let i = 0; i < 6 && node; i++, node = node.parentElement) {
      if (!node.querySelectorAll) continue;
      for (const v of node.querySelectorAll('video')) {
        if (!isVisible(v)) continue;
        const r = v.getBoundingClientRect();
        if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return v;
      }
    }
    return null;
  }

  // 指针下没有视频时的兜底：页面上真正在播的主播放器
  function mainPlayingVideo() {
    let best = null;
    let bestScore = -1;
    for (const v of document.querySelectorAll('video')) {
      if (v.paused || v.ended) continue;
      if (!isMainPlayer(v)) continue;
      const r = v.getBoundingClientRect();
      const score = (v.muted ? 0 : 1e9) + r.width * r.height;
      if (score > bestScore) { bestScore = score; best = v; }
    }
    return best;
  }

  // 按下侧键这一刻的判定：指针优先，其次主播放器兜底
  function currentVideo() {
    const pt = lastPt || { x: innerWidth / 2, y: innerHeight / 2 };
    const hit = videoAtPoint(pt.x, pt.y);
    if (hit && !isPreview(hit)) return hit;
    if (CFG.pointerOnly) return null;
    return mainPlayingVideo();
  }

  /* ---------- 画面提示：Top Layer（全局置顶，支持全屏） + 风格预设/自定义 + 倍速动画 ---------- */
  let host = null;
  let osd = null;
  let osdInner = null;
  let osdBaseCache = { w: 0, h: 0, dirty: true };
  let fx = null;
  let badge = null;
  let timer = 0;
  let hideTimer = 0;
  let osdPinned = false;
  let osdVisible = false;
  let fxOn = false;
  let badgeOn = false;
  let remoteBoost = false;       // 子 frame 正在长按/锁定时，顶层替它播放边缘动画
  let remoteBadgeOn = false;     // 子 frame 锁定的倍速徽标由顶层显示
  let remoteBadgeText = '';
  let editActive = false;
  let editHandle = null;
  let editBar = null;
  let editDrag = null;
  // 倍速 toast 融入播放器：位置按播放器/视频矩形计算；画中画则改用原生字幕轨
  let playerToastRect = null;
  let playerToastVideo = null;
  let osdPlayerMode = false;
  const rateWriteRecords = new WeakMap();
  const pipTrackStates = new WeakMap();
  let editSaveTimer = 0;

  const OSD_FONT_SYSTEM = 'system-ui,-apple-system,"Segoe UI",sans-serif';
  const OSD_FONT_MONO = 'ui-monospace,Consolas,"Courier New",monospace';
  const OSD_PRESETS = {
    default: {
      background: 'rgba(16,16,18,.88)', color: '#ffffff', border: '1px solid transparent',
      borderRadius: '12px', padding: '10px 18px',
      fontFamily: OSD_FONT_SYSTEM, fontSize: '18px', fontWeight: '600', lineHeight: '1.45',
      letterSpacing: '.4px', boxShadow: '0 8px 28px rgba(0,0,0,.45)',
      textShadow: 'none', backdropFilter: 'none',
    },
    glass: {
      background: 'rgba(255,255,255,.16)', color: '#ffffff', border: '1px solid rgba(255,255,255,.45)',
      borderRadius: '16px', padding: '11px 20px',
      fontFamily: OSD_FONT_SYSTEM, fontSize: '18px', fontWeight: '600', lineHeight: '1.45',
      letterSpacing: '.3px',
      boxShadow: '0 10px 34px rgba(0,0,0,.35), inset 0 1px 0 rgba(255,255,255,.35)',
      textShadow: '0 1px 3px rgba(0,0,0,.45)', backdropFilter: 'blur(14px) saturate(160%)',
    },
    liquid: {
      background: 'linear-gradient(135deg, rgba(255,255,255,.44) 0%, rgba(190,225,255,.22) 26%, rgba(255,255,255,.08) 50%, rgba(170,215,255,.24) 74%, rgba(255,255,255,.38) 100%)',
      color: '#ffffff', border: '1px solid rgba(255,255,255,.62)',
      borderRadius: '18px', padding: '12px 24px',
      fontFamily: OSD_FONT_SYSTEM, fontSize: '18px', fontWeight: '600', lineHeight: '1.45',
      letterSpacing: '.3px',
      boxShadow: '0 12px 40px rgba(0,0,0,.36), inset 0 1px 1px rgba(255,255,255,.78), inset 0 -8px 18px rgba(120,180,255,.18), inset 0 0 24px rgba(255,255,255,.14)',
      textShadow: '0 1px 4px rgba(0,0,0,.45)',
      backdropFilter: 'blur(20px) saturate(180%)',
    },
    neon: {
      background: 'rgba(4,8,20,.9)', color: '#8ff8ff', border: '1px solid #2de2ff',
      borderRadius: '10px', padding: '10px 20px',
      fontFamily: OSD_FONT_SYSTEM, fontSize: '18px', fontWeight: '700', lineHeight: '1.45',
      letterSpacing: '1px',
      boxShadow: '0 0 10px rgba(45,226,255,.65), 0 0 26px rgba(45,226,255,.35)',
      textShadow: '0 0 8px rgba(45,226,255,.9)', backdropFilter: 'none',
    },
    terminal: {
      background: 'rgba(6,12,6,.92)', color: '#8dff7a', border: '1px solid rgba(141,255,122,.55)',
      borderRadius: '4px', padding: '9px 16px',
      fontFamily: OSD_FONT_MONO, fontSize: '17px', fontWeight: '600', lineHeight: '1.45',
      letterSpacing: '.4px', boxShadow: '0 6px 22px rgba(0,0,0,.45)',
      textShadow: '0 0 6px rgba(141,255,122,.5)', backdropFilter: 'none',
    },
    pill: {
      background: 'rgba(255,255,255,.94)', color: '#14161c', border: '1px solid rgba(255,255,255,.95)',
      borderRadius: '999px', padding: '8px 24px',
      fontFamily: OSD_FONT_SYSTEM, fontSize: '18px', fontWeight: '700', lineHeight: '1.45',
      letterSpacing: '.2px', boxShadow: '0 8px 24px rgba(0,0,0,.38)',
      textShadow: 'none', backdropFilter: 'none',
    },
    outline: {
      background: 'rgba(0,0,0,.25)', color: '#ffffff', border: '2px solid rgba(255,255,255,.92)',
      borderRadius: '12px', padding: '9px 18px',
      fontFamily: OSD_FONT_SYSTEM, fontSize: '18px', fontWeight: '600', lineHeight: '1.45',
      letterSpacing: '.4px', boxShadow: '0 4px 18px rgba(0,0,0,.35)',
      textShadow: '0 1px 2px rgba(0,0,0,.4)', backdropFilter: 'none',
    },
  };

  const OSD_FX_GLOW = {
    default: 'rgba(150,220,255,.30)',
    glass: 'rgba(255,255,255,.26)',
    liquid: 'rgba(170,225,255,.38)',
    neon: 'rgba(45,226,255,.40)',
    terminal: 'rgba(141,255,122,.32)',
    pill: 'rgba(255,255,255,.30)',
    outline: 'rgba(255,255,255,.28)',
    custom: 'rgba(170,225,255,.30)',
  };

  // 页面拖动缩放：宽高独立自由缩放（不锁长宽比），但按实际像素限制最小宽高，避免文字/手柄错位
  const OSD_SCALE_MIN = 10;
  const OSD_SCALE_MAX = 400;
  const OSD_MIN_PX_W = 132;
  const OSD_MIN_PX_H = 32;
  const OSD_EDIT_MARGIN = 6;

  const OSD_SHADOW_CSS = `
    .sidebtn-fx, .sidebtn-osd { box-sizing: border-box; }
    .sidebtn-fx {
      position: absolute; inset: 0; overflow: hidden; pointer-events: none;
      opacity: 0; transition: opacity .18s ease;
    }
    .sidebtn-fx.on { opacity: 1; }
    .sidebtn-fx::before, .sidebtn-fx::after {
      content: ''; position: absolute; left: 0; right: 0; height: 27vh;
      background-image: repeating-linear-gradient(112deg,
        rgba(255,255,255,0) 0px, rgba(255,255,255,0) 44px,
        rgba(255,255,255,.17) 50px, rgba(255,255,255,0) 58px);
      background-size: 132px 100%;
      animation: sidebtn-speed-streak .52s linear infinite;
      pointer-events: none;
      -webkit-mask-image: linear-gradient(to bottom, rgba(0,0,0,.95) 0%, rgba(0,0,0,0) 100%);
      mask-image: linear-gradient(to bottom, rgba(0,0,0,.95) 0%, rgba(0,0,0,0) 100%);
    }
    .sidebtn-fx::before { top: 0; }
    .sidebtn-fx::after { bottom: 0; transform: scaleY(-1); }
    .sidebtn-fx .glow {
      position: absolute; inset: 0; pointer-events: none;
      box-shadow: inset 0 0 110px var(--fx-glow, rgba(150,220,255,.34)), inset 0 0 18px rgba(255,255,255,.12);
      animation: sidebtn-speed-glow 1.05s ease-in-out infinite;
    }
    @keyframes sidebtn-speed-streak {
      from { background-position: 0 0; }
      to { background-position: -132px 0; }
    }
    @keyframes sidebtn-speed-glow {
      0%, 100% { opacity: .5; }
      50% { opacity: 1; }
    }
    .sidebtn-osd {
      position: absolute; display: flex; align-items: center; justify-content: center;
      box-sizing: border-box; padding: 0; overflow: hidden;
      opacity: 0; white-space: nowrap; text-align: center;
      transition: opacity .12s ease;
      pointer-events: none; will-change: filter;
    }
    .sidebtn-osd-inner {
      display: inline-flex; align-items: center; white-space: nowrap; flex: none;
      transform-origin: center center;
    }
    .sidebtn-osd.speed-anim {
      animation: sidebtn-osd-pulse .86s ease-in-out infinite;
    }
    .sidebtn-osd.speed-anim::after {
      content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none;
      background: linear-gradient(110deg, rgba(255,255,255,0) 24%, rgba(255,255,255,.34) 45%, rgba(255,255,255,0) 66%);
      background-size: 210% 100%;
      animation: sidebtn-osd-sheen 1.05s linear infinite;
      mix-blend-mode: screen;
    }
    @keyframes sidebtn-osd-pulse {
      0%, 100% { filter: brightness(1); }
      50% { filter: brightness(1.18); }
    }
    @keyframes sidebtn-osd-sheen {
      from { background-position: 180% 0; }
      to { background-position: -80% 0; }
    }
    .sidebtn-icon {
      display: inline-flex; align-items: center; gap: 2px;
      margin-right: 6px; vertical-align: -.06em;
    }
    .sidebtn-icon i {
      display: block; width: 0; height: 0; border-style: solid;
      border-width: .30em 0 .30em .46em;
      border-color: transparent transparent transparent currentColor;
      opacity: .35;
      animation: sidebtn-chevron .9s linear infinite;
    }
    .sidebtn-icon i:nth-child(2) { animation-delay: .16s; }
    .sidebtn-icon i:nth-child(3) { animation-delay: .32s; }
    @keyframes sidebtn-chevron {
      0% { opacity: .25; transform: translateX(-2px) scale(.88); }
      35% { opacity: 1; transform: translateX(1px) scale(1.08); }
      70% { opacity: .55; transform: translateX(2px) scale(.98); }
      100% { opacity: .25; transform: translateX(-2px) scale(.88); }
    }
    .sidebtn-icon-rev i {
      border-width: .30em .46em .30em 0;
      border-color: transparent currentColor transparent transparent;
      animation-name: sidebtn-chevron-rev;
    }
    @keyframes sidebtn-chevron-rev {
      0% { opacity: .25; transform: translateX(2px) scale(.88); }
      35% { opacity: 1; transform: translateX(-1px) scale(1.08); }
      70% { opacity: .55; transform: translateX(-2px) scale(.98); }
      100% { opacity: .25; transform: translateX(2px) scale(.88); }
    }
    .sidebtn-osd.editing {
      pointer-events: auto; cursor: move; touch-action: none; user-select: none;
      outline: 2px dashed rgba(255,255,255,.55); outline-offset: 4px;
    }
    .sidebtn-edit-handle {
      position: absolute; width: 22px; height: 22px; margin: 0; padding: 0; box-sizing: border-box;
      border-radius: 50%; background: #ffffff; border: 2px solid #2f6fed;
      box-shadow: 0 2px 12px rgba(0,0,0,.5), inset 0 0 0 2px #fff, inset 0 0 0 5px rgba(47,111,237,.9);
      transform: translate(-50%,-50%);
      pointer-events: auto; cursor: nwse-resize; touch-action: none; z-index: 6;
    }
    .sidebtn-edit-bar {
      position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%);
      display: flex; align-items: center; gap: 10px; max-width: 92vw;
      padding: 7px 12px; border-radius: 999px;
      background: rgba(15,18,24,.88); color: #e8edf5;
      border: 1px solid rgba(255,255,255,.24);
      box-shadow: 0 6px 24px rgba(0,0,0,.38);
      font: 500 13px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;
      pointer-events: none; cursor: default; white-space: nowrap; z-index: 7;
    }
    .sidebtn-edit-done {
      pointer-events: auto; cursor: pointer; flex: none;
      border: 1px solid rgba(255,255,255,.32); background: #2f6fed; color: #fff;
      font: inherit; border-radius: 999px; padding: 3px 10px;
    }
    .sidebtn-badge {
      position: absolute; right: 18px; bottom: 18px;
      display: flex; align-items: center; justify-content: center;
      white-space: nowrap; pointer-events: none; user-select: none;
      opacity: 0; transform: translateY(4px);
      transition: opacity .16s ease, transform .16s ease;
      padding: 6px 12px; font-size: 14px; line-height: 1.2; font-weight: 700;
      max-width: calc(100vw - 36px); overflow: hidden;
    }
    .sidebtn-badge.on { opacity: 1; transform: translateY(0); }
  `;

  function osdColor(value, fallback, prop) {
    const s = String(value == null ? '' : value).trim();
    if (!s || s.length > 120) return fallback;
    try {
      if (globalThis.CSS && typeof CSS.supports === 'function' && !CSS.supports(prop || 'color', s)) return fallback;
    } catch (_) {}
    return s;
  }

  function osdNum(value, min, max, fallback) {
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  }

  function osdStyleSpec() {
    if (String(CFG.osdStyle || '') === 'custom') {
      const radius = osdNum(CFG.osdRadius, 0, 40, 12);
      const size = osdNum(CFG.osdFontSize, 10, 36, 18);
      return {
        background: osdColor(CFG.osdBg, 'rgba(16,16,18,.88)', 'background'),
        color: osdColor(CFG.osdColor, '#ffffff', 'color'),
        border: '1px solid ' + osdColor(CFG.osdBorder, 'rgba(255,255,255,.18)', 'color'),
        borderRadius: `${radius}px`,
        padding: '10px 18px',
        fontFamily: OSD_FONT_SYSTEM,
        fontSize: `${size}px`,
        fontWeight: '600',
        lineHeight: '1.45',
        letterSpacing: '.4px',
        boxShadow: '0 8px 28px rgba(0,0,0,.45)',
        textShadow: 'none',
        backdropFilter: 'none',
      };
    }
    return OSD_PRESETS[String(CFG.osdStyle || 'default')] || OSD_PRESETS.default;
  }

  function parseCssPadding(value) {
    const parts = String(value || '').trim().split(/\s+/).map((s) => parseFloat(s) || 0);
    if (parts.length === 1) return { t: parts[0], r: parts[0], b: parts[0], l: parts[0] };
    if (parts.length === 2) return { t: parts[0], r: parts[1], b: parts[0], l: parts[1] };
    if (parts.length === 3) return { t: parts[0], r: parts[1], b: parts[2], l: parts[1] };
    return { t: parts[0] || 0, r: parts[1] || 0, b: parts[2] || 0, l: parts[3] || 0 };
  }

  function parseCssBorderWidth(value) {
    const m = /^\s*(\d+(?:\.\d+)?)px/.exec(String(value || ''));
    return m ? Number(m[1]) : 0;
  }

  function invalidateOsdMetrics() {
    osdBaseCache.dirty = true;
  }

  // 自然盒尺寸 = 文字/图标内容 + 风格内边距 + 边框；自由调宽高时据此算出外框尺寸，
  // 内部内容始终按较短边做等比缩放（不拉扁文字），居中显示。
  function osdBaseMetrics() {
    if (!osd || !osdInner) return { w: 0, h: 0 };
    if (!osdBaseCache.dirty && osdBaseCache.w > 0) return osdBaseCache;
    const spec = osdStyleSpec();
    const p = parseCssPadding(spec.padding);
    const bw = parseCssBorderWidth(spec.border);
    const w = Math.max(1, (osdInner.offsetWidth || 0) + p.l + p.r + bw * 2);
    const h = Math.max(1, (osdInner.offsetHeight || 0) + p.t + p.b + bw * 2);
    osdBaseCache = { w, h, dirty: false };
    return osdBaseCache;
  }

  function applySpecStyle(st, spec) {
    st.fontFamily = spec.fontFamily;
    st.fontWeight = spec.fontWeight;
    st.letterSpacing = spec.letterSpacing;
    st.background = spec.background;
    st.color = spec.color;
    st.border = spec.border;
    st.borderRadius = spec.borderRadius;
    st.boxShadow = spec.boxShadow;
    st.textShadow = spec.textShadow;
    st.backdropFilter = spec.backdropFilter;
    try { st.setProperty('-webkit-backdrop-filter', spec.backdropFilter); } catch (_) {}
  }

  function applyBadgeStyle() {
    if (!badge) return;
    applySpecStyle(badge.style, osdStyleSpec());
  }

  function applyOsdStyle() {
    if (!osd) return;
    const styleKey = String(CFG.osdStyle || 'default');
    const spec = osdStyleSpec();
    const st = osd.style;
    st.display = 'flex';
    st.alignItems = 'center';
    st.justifyContent = 'center';
    st.whiteSpace = 'nowrap';
    st.textAlign = 'center';
    st.boxSizing = 'border-box';
    st.padding = '0';
    st.overflow = 'hidden';
    st.fontSize = spec.fontSize;
    st.lineHeight = spec.lineHeight;
    applySpecStyle(st, spec);
    if (fx) fx.style.setProperty('--fx-glow', OSD_FX_GLOW[styleKey] || OSD_FX_GLOW.default);
    invalidateOsdMetrics();
    applyBadgeStyle();
  }

  function rawOsdScales() {
    const legacy = osdNum(CFG.osdScale, OSD_SCALE_MIN, OSD_SCALE_MAX, 100);
    const rawX = Number(CFG.osdScaleX);
    const rawY = Number(CFG.osdScaleY);
    const x = Number.isFinite(rawX) && rawX > 0 ? osdNum(rawX, OSD_SCALE_MIN, OSD_SCALE_MAX, legacy) : legacy;
    const y = Number.isFinite(rawY) && rawY > 0 ? osdNum(rawY, OSD_SCALE_MIN, OSD_SCALE_MAX, legacy) : legacy;
    return { x, y };
  }

  function minOsdScales() {
    const base = osdBaseMetrics();
    if (!base.w || !base.h) return { x: OSD_SCALE_MIN, y: OSD_SCALE_MIN };
    const minX = (OSD_MIN_PX_W / base.w) * 100;
    const minY = (OSD_MIN_PX_H / base.h) * 100;
    return {
      x: Math.min(OSD_SCALE_MAX, Math.max(OSD_SCALE_MIN, Math.ceil(minX * 10) / 10)),
      y: Math.min(OSD_SCALE_MAX, Math.max(OSD_SCALE_MIN, Math.ceil(minY * 10) / 10)),
    };
  }

  function effectiveOsdScales() {
    const raw = rawOsdScales();
    const min = minOsdScales();
    return {
      x: Math.min(OSD_SCALE_MAX, Math.max(raw.x, min.x)),
      y: Math.min(OSD_SCALE_MAX, Math.max(raw.y, min.y)),
    };
  }

  function osdVisualSize() {
    const base = osdBaseMetrics();
    if (!base.w || !base.h) return { w: 0, h: 0 };
    const sc = effectiveOsdScales();
    return { w: base.w * sc.x / 100, h: base.h * sc.y / 100 };
  }

  function applyOsdPlacement() {
    if (!osd || !osdInner) return;
    const x = osdNum(CFG.osdPosX, 0, 100, 50);
    const y = osdNum(CFG.osdPosY, 0, 100, 14);
    const base = osdBaseMetrics();
    const sc = base.w && base.h ? effectiveOsdScales() : null;
    const boxW = sc ? Math.round(base.w * (sc.x / 100) * 1000) / 1000 : 0;
    const boxH = sc ? Math.round(base.h * (sc.y / 100) * 1000) / 1000 : 0;

    const usePlayer = !!(playerToastRect && !editActive);
    if (usePlayer) {
      const r = playerToastRect;
      const gx = r.left + r.width * (x / 100);
      const gy = r.top + r.height * (y / 100);
      let left = gx - boxW / 2;
      let top = gy;
      if (boxW > 0 && boxH > 0) {
        const minLeft = r.left;
        const maxLeft = Math.max(minLeft, r.left + r.width - boxW);
        const minTop = r.top;
        const maxTop = Math.max(minTop, r.top + r.height - boxH);
        left = Math.min(maxLeft, Math.max(minLeft, left));
        top = Math.min(maxTop, Math.max(minTop, top));
      }
      osd.style.left = (left + boxW / 2) + 'px';
      osd.style.top = top + 'px';
    } else {
      osd.style.left = x + '%';
      osd.style.top = y + '%';
    }
    osd.style.transform = 'translateX(-50%)';

    if (!sc) {
      osd.style.width = 'auto';
      osd.style.height = 'auto';
      osdInner.style.transform = 'none';
      if (editActive) updateEditHandle();
      return;
    }
    osd.style.width = boxW + 'px';
    osd.style.height = boxH + 'px';
    // 文字/图标按较短边等比缩放（绝不拉扁变形），在自由宽高的外框里居中
    const k = Math.round(Math.min(sc.x, sc.y) / 100 * 1000) / 1000;
    osdInner.style.transform = 'scale(' + k + ')';
    if (editActive) updateEditHandle();
  }

  /* ---------- 播放器倍速提示：定位到播放器/视频矩形，画中画用原生字幕轨 ---------- */
  function findPlayerRoot(v) {
    if (!v || v.tagName !== 'VIDEO') return null;
    try {
      const fs = document.fullscreenElement;
      if (fs && fs !== v && fs.contains(v)) return fs;
    } catch (_) {}
    let el = v.parentElement;
    let best = null;
    let bestArea = 0;
    const vr = v.getBoundingClientRect();
    const minW = vr.width * 0.9;
    const minH = vr.height * 0.9;
    const maxW = Math.max(vr.width * 3, vr.width + 600);
    const maxH = Math.max(vr.height * 3, vr.height + 400);
    for (let i = 0; el && i < 14; i++, el = el.parentElement) {
      if (el === document.body || el === document.documentElement) break;
      let cls = '';
      try { cls = (typeof el.className === 'string' ? el.className : (el.getAttribute && el.getAttribute('class')) || ''); } catch (_) {}
      const tag = String(el.id || '') + ' ' + cls;
      if (!/player|video|bpx|vjs|jw|media|pip/i.test(tag)) continue;
      const r = el.getBoundingClientRect();
      if (r.width >= minW && r.height >= minH && r.width <= maxW && r.height <= maxH) {
        const area = r.width * r.height;
        if (area >= bestArea) { best = el; bestArea = area; }
      }
    }
    return best;
  }

  function playerRectForVideo(v) {
    if (!v || !v.isConnected || v.tagName !== 'VIDEO') return null;
    let r;
    try {
      const fs = document.fullscreenElement;
      const root = (fs && (fs === v || fs.contains(v))) ? fs : (findPlayerRoot(v) || v);
      r = root.getBoundingClientRect();
      if (!r || r.width < 80 || r.height < 45) r = v.getBoundingClientRect();
      if (!r || r.width < 80 || r.height < 45) return null;
      if (r.bottom <= 0 || r.right <= 0 || r.top >= innerHeight || r.left >= innerWidth) return null;
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    } catch (_) { return null; }
  }

  function refreshPlayerToastRect() {
    if (!osdPlayerMode || !playerToastVideo || !osdVisible) return;
    const r = playerRectForVideo(playerToastVideo);
    if (!r) return;
    playerToastRect = r;
    applyOsdPlacement();
  }

  function isVideoInPip(v) {
    try { return !!v && document.pictureInPictureElement === v; } catch (_) { return false; }
  }

  function pipCueText(text) {
    return String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
  }

  function clearTrackCues(track) {
    try {
      while (track && track.cues && track.cues.length) track.removeCue(track.cues[0]);
    } catch (_) {}
  }

  function hidePipTrack(st) {
    clearTrackCues(st.track);
    try { st.track.mode = 'hidden'; } catch (_) {}
  }

  function showPipRateToast(v, text, durationMs, sticky) {
    if (!v || !isVideoInPip(v)) return;
    try {
      let st = pipTrackStates.get(v);
      if (!st) {
        const track = v.addTextTrack('captions', '倍速提示', 'zh-CN');
        track.mode = 'hidden';
        st = { track, timer: 0 };
        pipTrackStates.set(v, st);
      }
      if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
      const track = st.track;
      clearTrackCues(track);
      const now = Number.isFinite(v.currentTime) ? v.currentTime : 0;
      const seconds = Math.max(0.8, (Number(durationMs) || Number(CFG.osdDuration) || 1200) / 1000);
      const end = now + (sticky ? Math.max(seconds, 30) : seconds);
      const cue = new VTTCue(now, end, pipCueText(text));
      try { cue.align = 'center'; cue.position = '50'; cue.line = '0'; cue.size = '90'; } catch (_) {}
      track.mode = 'showing';
      track.addCue(cue);
      const cleanupMs = Math.max(900, Math.round((end - now) * 1000) + 200);
      st.timer = setTimeout(() => {
        hidePipTrack(st);
        st.timer = 0;
      }, cleanupMs);
    } catch (_) {}
  }

  function clearPipRateToast(v) {
    const st = v && pipTrackStates.get(v);
    if (!st) return;
    if (st.timer) { clearTimeout(st.timer); st.timer = 0; }
    hidePipTrack(st);
  }

  function setVideoRate(v, rate) {
    if (!v || v.tagName !== 'VIDEO') return false;
    try {
      const r = Number(rate);
      if (!Number.isFinite(r)) return false;
      rateWriteRecords.set(v, { rate: r, at: Date.now() });
      v.playbackRate = r;
      return true;
    } catch (_) { return false; }
  }

  function rateWriteMatches(v, rate) {
    const rec = v && rateWriteRecords.get(v);
    if (!rec) return false;
    if (Math.abs(Number(rate) - rec.rate) > 0.01) return false;
    if (Date.now() - rec.at > 700) return false;
    rateWriteRecords.delete(v);
    return true;
  }

  function isBoostState() {
    return remoteBoost === true || P.locked === true || (P.active === true && P.boostHold === true);
  }

  function ensureOsdHost() {
    const root = document.documentElement || document.body;
    if (!root) return false;
    if (host && host.isConnected && osd && fx) return true;
    try { if (host && host.isConnected) host.remove(); } catch (_) {}
    host = document.createElement('div');
    host.setAttribute('popover', 'manual');
    host.style.cssText = [
      'all:initial', 'display:block', 'position:fixed', 'inset:0', 'margin:0', 'padding:0', 'border:0',
      'background:transparent', 'overflow:hidden', 'pointer-events:none',
      'z-index:2147483647', 'width:100vw', 'height:100vh', 'max-width:none', 'outline:none',
    ].join(';');
    const shadow = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
    const styleEl = document.createElement('style');
    styleEl.textContent = OSD_SHADOW_CSS;
    shadow.appendChild(styleEl);
    fx = document.createElement('div');
    fx.className = 'sidebtn-fx';
    const glow = document.createElement('div');
    glow.className = 'glow';
    fx.appendChild(glow);
    shadow.appendChild(fx);
    osd = document.createElement('div');
    osd.className = 'sidebtn-osd';
    osdInner = document.createElement('span');
    osdInner.className = 'sidebtn-osd-inner';
    osd.appendChild(osdInner);
    osd.addEventListener('pointerdown', (e) => {
      if (!editActive || e.button !== 0) return;
      beginEditDrag('move', e);
    }, true);
    shadow.appendChild(osd);
    badge = document.createElement('div');
    badge.className = 'sidebtn-badge';
    badge.setAttribute('aria-hidden', 'true');
    shadow.appendChild(badge);
    fxOn = false;
    osdVisible = false;
    badgeOn = false;
    applyOsdStyle();
    applyOsdPlacement();
    root.appendChild(host);
    return true;
  }

  function setOsdContent(text) {
    if (!osd || !osdInner) return;
    const raw = String(text == null ? '' : text);
    const m = /^([⏩⏪])\s?/.exec(raw);
    osdInner.textContent = '';
    osd.dataset.text = raw;
    if (m) {
      const icon = document.createElement('span');
      icon.className = 'sidebtn-icon ' + (m[1] === '⏩' ? 'sidebtn-icon-fwd' : 'sidebtn-icon-rev');
      icon.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 3; i++) icon.appendChild(document.createElement('i'));
      osdInner.appendChild(icon);
      const rest = raw.slice(m[0].length);
      if (rest) osdInner.appendChild(document.createTextNode(rest));
      osd.dataset.icon = m[1] === '⏩' ? 'fwd' : 'rev';
      osd.setAttribute('aria-label', raw);
    } else {
      osdInner.appendChild(document.createTextNode(raw));
      osd.dataset.icon = '';
      osd.removeAttribute('aria-label');
    }
    invalidateOsdMetrics();
  }

  /* ---------- 当前页面直接拖动预览 toast 位置与大小 ---------- */
  function editClamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function updateEditHandle() {
    if (!editActive || !editHandle || !osd) return;
    const r = osd.getBoundingClientRect();
    editHandle.style.left = r.right + 'px';
    editHandle.style.top = r.bottom + 'px';
  }

  // 保持整个 toast 在视口内：移动时自由拖动但不会被甩出屏幕，缩放时手柄也不会跑到屏幕外
  function clampEditAnchor(cx, top) {
    const sz = osdVisualSize();
    const w = sz.w;
    const h = sz.h;
    const m = OSD_EDIT_MARGIN;
    let x = cx;
    let y = top;
    const minX = w / 2 + m;
    const maxX = innerWidth - w / 2 - m;
    if (minX > maxX) x = innerWidth / 2;
    else x = editClamp(x, minX, maxX);
    const minY = m;
    const maxY = innerHeight - h - m;
    if (minY > maxY) y = m;
    else y = editClamp(y, minY, maxY);
    return { cx: x, top: y };
  }

  function patchGeometryStorage(patch) {
    if (!HAS_CHROME || !chrome.storage || !chrome.storage.local) return;
    const rule = siteKey && siteRules && siteRules[siteKey];
    try {
      if (rule && (rule.custom === true || rule.customGeometry === true)) {
        const nextRules = { ...(siteRules || {}) };
        nextRules[siteKey] = { ...rule, ...patch };
        siteRules = nextRules;
        chrome.storage.local.set({ siteRules: nextRules }, () => { void chrome.runtime.lastError; });
      } else {
        chrome.storage.local.set(patch, () => { void chrome.runtime.lastError; });
      }
    } catch (_) {}
  }

  function saveEditSettings() {
    patchGeometryStorage({
      osdPosX: osdNum(CFG.osdPosX, 0, 100, 50),
      osdPosY: osdNum(CFG.osdPosY, 0, 100, 14),
      osdScaleX: osdNum(CFG.osdScaleX, OSD_SCALE_MIN, OSD_SCALE_MAX, 100),
      osdScaleY: osdNum(CFG.osdScaleY, OSD_SCALE_MIN, OSD_SCALE_MAX, 100),
    });
  }

  function queueEditSave() {
    clearTimeout(editSaveTimer);
    editSaveTimer = setTimeout(saveEditSettings, 120);
  }

  function beginEditDrag(kind, e) {
    if (!editActive || !osd) return;
    e.preventDefault();
    e.stopPropagation();
    clearTimeout(editSaveTimer);
    const rect = osd.getBoundingClientRect();
    const anchorX = rect.left + rect.width / 2;
    const anchorY = rect.top;
    const sc = effectiveOsdScales();
    const min = minOsdScales();
    const drag = {
      kind, startX: e.clientX, startY: e.clientY,
      anchorX, anchorY,
      startScaleX: sc.x, startScaleY: sc.y,
      minX: min.x, minY: min.y,
      maxX: OSD_SCALE_MAX, maxY: OSD_SCALE_MAX,
    };
    if (kind === 'scale') {
      const base = osdBaseMetrics();
      drag.left = rect.left;
      drag.top = rect.top;
      drag.baseW = Math.max(1, base.w || 1);
      drag.baseH = Math.max(1, base.h || 1);
      drag.startCornerX = rect.right;
      drag.startCornerY = rect.bottom;
      // 自由调整宽高时左上角固定；上限同时保证右/下边不出视口
      const m = OSD_EDIT_MARGIN;
      const fitX = ((innerWidth - m - drag.left) / drag.baseW) * 100;
      const fitY = ((innerHeight - m - drag.top) / drag.baseH) * 100;
      drag.maxX = Math.max(drag.minX, sc.x, Math.min(OSD_SCALE_MAX, Math.floor(fitX)));
      drag.maxY = Math.max(drag.minY, sc.y, Math.min(OSD_SCALE_MAX, Math.floor(fitY)));
    }
    editDrag = drag;
    window.addEventListener('pointermove', onEditPointerMove, true);
    window.addEventListener('pointerup', onEditPointerUp, true);
    window.addEventListener('pointercancel', onEditPointerUp, true);
  }

  function onEditPointerMove(e) {
    if (!editActive || !editDrag) return;
    e.preventDefault();
    e.stopPropagation();
    if (editDrag.kind === 'move') {
      const cx = editDrag.anchorX + (e.clientX - editDrag.startX);
      const top = editDrag.anchorY + (e.clientY - editDrag.startY);
      const c = clampEditAnchor(cx, top);
      CFG.osdPosX = Math.round((c.cx / Math.max(1, innerWidth)) * 1000) / 10;
      CFG.osdPosY = Math.round((c.top / Math.max(1, innerHeight)) * 1000) / 10;
    } else {
      const cornerX = editDrag.startCornerX + (e.clientX - editDrag.startX);
      const cornerY = editDrag.startCornerY + (e.clientY - editDrag.startY);
      const sx = editClamp(((cornerX - editDrag.left) / editDrag.baseW) * 100, editDrag.minX, editDrag.maxX);
      const sy = editClamp(((cornerY - editDrag.top) / editDrag.baseH) * 100, editDrag.minY, editDrag.maxY);
      CFG.osdScaleX = Math.round(sx * 10) / 10;
      CFG.osdScaleY = Math.round(sy * 10) / 10;
      // 宽高各自独立变化，不锁长宽比；用中心百分比保持左上角不动
      const newW = editDrag.baseW * CFG.osdScaleX / 100;
      CFG.osdPosX = Math.round(((editDrag.left + newW / 2) / Math.max(1, innerWidth)) * 1000) / 10;
      CFG.osdPosY = Math.round((editDrag.top / Math.max(1, innerHeight)) * 1000) / 10;
    }
    applyOsdPlacement();
    updateEditHandle();
    queueEditSave();
  }

  function onEditPointerUp(e) {
    if (!editDrag) return;
    e.preventDefault();
    e.stopPropagation();
    editDrag = null;
    clearTimeout(editSaveTimer);
    saveEditSettings();
    updateEditHandle();
    window.removeEventListener('pointermove', onEditPointerMove, true);
    window.removeEventListener('pointerup', onEditPointerUp, true);
    window.removeEventListener('pointercancel', onEditPointerUp, true);
  }

  function onEditKeyDown(e) {
    if (!editActive) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      stopEdit(true);
    }
  }

  function startEdit() {
    if (editActive) return;
    if (!ensureOsdHost()) return;
    editActive = true;
    editDrag = null;
    osdPlayerMode = false;
    playerToastVideo = null;
    playerToastRect = null;
    cancelOsdTimers();
    osdPinned = false;
    applyOsdStyle();
    setOsdContent('⏩ 2× 倍速 · 拖动调整');
    // 进入编辑时按当前文字尺寸钳到最小宽高，且把旧位置收进可视范围
    const raw = rawOsdScales();
    const min = minOsdScales();
    CFG.osdScaleX = Math.round(Math.min(OSD_SCALE_MAX, Math.max(min.x, raw.x)) * 10) / 10;
    CFG.osdScaleY = Math.round(Math.min(OSD_SCALE_MAX, Math.max(min.y, raw.y)) * 10) / 10;
    const startPos = clampEditAnchor(
      (osdNum(CFG.osdPosX, 0, 100, 50) / 100) * innerWidth,
      (osdNum(CFG.osdPosY, 0, 100, 14) / 100) * innerHeight
    );
    CFG.osdPosX = Math.round((startPos.cx / Math.max(1, innerWidth)) * 1000) / 10;
    CFG.osdPosY = Math.round((startPos.top / Math.max(1, innerHeight)) * 1000) / 10;
    applyOsdPlacement();
    osd.style.opacity = '1';
    osd.classList.add('editing');
    osdVisible = true;
    const shadow = host.shadowRoot || host;
    if (!editHandle) {
      editHandle = document.createElement('div');
      editHandle.className = 'sidebtn-edit-handle';
      editHandle.title = '拖动自由调整宽高（不锁比例，最小 132×32）';
      editHandle.addEventListener('pointerdown', (e) => {
        if (editActive && e.button === 0) beginEditDrag('scale', e);
      }, true);
      editHandle.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); });
      shadow.appendChild(editHandle);
    }
    if (!editBar) {
      editBar = document.createElement('div');
      editBar.className = 'sidebtn-edit-bar';
      const hint = document.createElement('span');
      hint.textContent = '拖动 toast 移动 · 右下角圆点自由调整宽高（最小 132×32） · Esc 完成';
      const done = document.createElement('button');
      done.type = 'button';
      done.className = 'sidebtn-edit-done';
      done.textContent = '完成';
      done.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); stopEdit(true); });
      editBar.appendChild(hint);
      editBar.appendChild(done);
      editBar.addEventListener('pointerdown', (e) => { e.stopPropagation(); }, true);
      shadow.appendChild(editBar);
    }
    syncSpeedAnim();
    topLayerShow();
    updateEditHandle();
    requestAnimationFrame(updateEditHandle);
    setTimeout(updateEditHandle, 80);
    window.addEventListener('keydown', onEditKeyDown, true);
    window.addEventListener('resize', updateEditHandle, true);
    log('edit mode start');
  }

  function stopEdit(save) {
    if (!editActive) return;
    editActive = false;
    editDrag = null;
    clearTimeout(editSaveTimer);
    window.removeEventListener('keydown', onEditKeyDown, true);
    window.removeEventListener('pointermove', onEditPointerMove, true);
    window.removeEventListener('pointerup', onEditPointerUp, true);
    window.removeEventListener('pointercancel', onEditPointerUp, true);
    window.removeEventListener('resize', updateEditHandle, true);
    if (save !== false) saveEditSettings();
    if (osd) {
      osd.classList.remove('editing');
      osd.style.opacity = '0';
    }
    if (editHandle) { editHandle.remove(); editHandle = null; }
    if (editBar) { editBar.remove(); editBar = null; }
    osdVisible = false;
    osdPinned = false;
    osdPlayerMode = false;
    playerToastVideo = null;
    playerToastRect = null;
    cancelOsdTimers();
    syncOverlayVisibility();
    log('edit mode stop');
  }

  function syncOverlayVisibility() {
    if (!IS_TOP && relayActive) return;
    if (!host) return;
    const want = osdVisible || fxOn || badgeOn;
    try {
      if (want) {
        if (host.showPopover && !(host.matches && host.matches(':popover-open'))) host.showPopover();
      } else if (host.hidePopover && host.matches && host.matches(':popover-open')) {
        host.hidePopover();
      }
    } catch (_) {}
  }

  function localLockBadgeOn() {
    return CFG.lockBadge === true && CFG.enabled !== false && P.locked === true && Number(P.lockedRate) > 0;
  }

  function syncLockBadge() {
    if (!IS_TOP && relayActive) {
      const on = localLockBadgeOn();
      postToTop({ kind: 'relay', action: 'badge', on, text: on ? `🔒 ${rateText(P.lockedRate)}` : '' });
      return;
    }
    const localOn = localLockBadgeOn();
    const remoteOn = IS_TOP && CFG.lockBadge === true && CFG.enabled !== false && remoteBadgeOn === true;
    const want = localOn || remoteOn;
    const text = localOn ? `🔒 ${rateText(P.lockedRate)}` : remoteBadgeText;
    if (want) ensureOsdHost();
    badgeOn = want;
    if (badge) {
      if (badge.textContent !== text) badge.textContent = text;
      badge.classList.toggle('on', want);
    }
    syncOverlayVisibility();
  }

  function syncSpeedAnim() {
    const boost = isBoostState();
    if (!IS_TOP && relayActive) {
      postToTop({ kind: 'relay', action: 'anim', boost });
      return;
    }
    const toastOn = CFG.speedAnim === true && boost;
    const edgeOn = CFG.edgeAnim === true && boost;
    if (toastOn || edgeOn) ensureOsdHost();
    if (fx) {
      fxOn = edgeOn;
      fx.classList.toggle('on', edgeOn);
    }
    if (osd) osd.classList.toggle('speed-anim', toastOn && CFG.osd !== false);
    syncOverlayVisibility();
  }

  function topLayerShow() {
    if (!host) return;
    try {
      if (host.matches && host.matches(':popover-open')) host.hidePopover();
      if (host.showPopover) host.showPopover();
    } catch (_) {
      // 不支持 Popover API 的旧浏览器：退化为普通 fixed + 最高 z-index
    }
  }

  function cancelOsdTimers() {
    clearTimeout(timer);
    clearTimeout(hideTimer);
    timer = 0;
    hideTimer = 0;
  }

  function hideOsdNow() {
    if (!IS_TOP && relayActive) {
      postToTop({ kind: 'relay', action: 'hide' });
      return;
    }
    cancelOsdTimers();
    osdPinned = false;
    osdVisible = false;
    osdPlayerMode = false;
    playerToastVideo = null;
    playerToastRect = null;
    if (osd) osd.style.opacity = '0';
    syncOverlayVisibility();
  }

  function showOsdLocal(text, durationMs, sticky, opts) {
    const usePlayer = !!(opts && opts.player === true && CFG.playerToast === true &&
      CFG.enabled !== false && !editActive);
    if (!IS_TOP && relayActive && !usePlayer) {
      postToTop({
        kind: 'relay', action: 'osd', text: String(text == null ? '' : text),
        duration: Number(durationMs) || Number(CFG.osdDuration) || 1200,
        sticky: sticky === true,
      });
      return;
    }
    if (!CFG.osd) {
      hideOsdNow();
      return;
    }
    if (usePlayer) {
      const pv = (opts && opts.video) || P.video || P.lockedVideo || null;
      if (isVideoInPip(pv)) {
        cancelOsdTimers();
        osdPinned = false;
        osdVisible = false;
        if (osd) osd.style.opacity = '0';
        osdPlayerMode = true;
        playerToastVideo = pv;
        playerToastRect = null;
        showPipRateToast(pv, text, durationMs, sticky === true);
        syncOverlayVisibility();
        return;
      }
      osdPlayerMode = true;
      playerToastVideo = pv;
      playerToastRect = pv ? playerRectForVideo(pv) : null;
    } else {
      osdPlayerMode = false;
      playerToastVideo = null;
      playerToastRect = null;
    }
    if (!ensureOsdHost()) return;
    applyOsdStyle();
    const dur = Math.max(200, Number(durationMs) || Number(CFG.osdDuration) || 1200);
    setOsdContent(text);
    applyOsdPlacement();
    osd.style.opacity = '1';
    osdVisible = true;
    cancelOsdTimers();
    osdPinned = sticky === true;
    syncSpeedAnim();
    syncLockBadge();
    topLayerShow();
    if (osdPinned) return; // 常驻模式：等下一次更新或松手/关闭
    timer = setTimeout(() => {
      if (osd) osd.style.opacity = '0';
      hideTimer = setTimeout(() => {
        osdVisible = false;
        osdPinned = false;
        syncOverlayVisibility();
      }, 250);
    }, dur);
  }

  function showSpeedOsd(text, keepVisible, video) {
    if (!CFG.osd) return;
    const sticky = keepVisible === true && CFG.holdToastPersist !== false;
    showOsdLocal(text, CFG.osdDuration, sticky, {
      player: CFG.playerToast === true,
      video: video || P.video || P.lockedVideo || null,
    });
  }

  function showOsd(text, keepVisible) {
    if (!CFG.osd) return;
    const sticky = keepVisible === true && CFG.holdToastPersist !== false;
    showOsdLocal(text, CFG.osdDuration, sticky);
  }

  /* ---------- 兜底：把 ←/→ 送给播放器 ---------- */
  function sendSiteKey(dir) {
    const code = dir > 0 ? 39 : 37;
    const key = dir > 0 ? 'ArrowRight' : 'ArrowLeft';
    const targets = new Set([document.activeElement, document.body].filter(Boolean));
    for (const t of targets) {
      const ev = new KeyboardEvent('keydown', {
        key, code: key, bubbles: true, cancelable: true, composed: true,
      });
      try { Object.defineProperty(ev, 'keyCode', { get: () => code }); } catch (_) {}
      try { Object.defineProperty(ev, 'which', { get: () => code }); } catch (_) {}
      t.dispatchEvent(ev);
    }
    log('fallback keys', key);
  }

  /* ---------- 短按：跳秒 ---------- */
  function seek(v, dir) {
    if (!v) return false;
    const before = v.currentTime;
    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : Infinity;
    const maxT = Number.isFinite(dur) ? Math.max(0, dur - 0.1) : Number.MAX_SAFE_INTEGER;
    const target = Math.min(Math.max(0, before + dir * CFG.step), maxT);

    let moved = false;
    try {
      v.currentTime = target;
      moved = Math.abs(v.currentTime - before) > 0.15;
    } catch (e) { log('currentTime rejected', e); }

    if (!moved && CFG.fallbackKeys) sendSiteKey(dir);

    const now = Number.isFinite(v.currentTime) ? v.currentTime : target;
    showOsd(`${dir > 0 ? '⏩' : '⏪'} ${dir > 0 ? '+' : '−'}${CFG.step}s   ${fmt(now)} / ${fmt(Number.isFinite(dur) ? dur : NaN)}`);
    log('seek', dir, before, '->', now);
    return true;
  }

  function navigate(dir) {
    try { dir > 0 ? history.forward() : history.back(); } catch (_) {}
    showOsd(dir > 0 ? '→ 前进' : '← 后退');
    log('navigate', dir, 'no video under pointer');
  }

  /* ---------- 长按：倍速（滚轮可调）/ 倒带 ---------- */
  const P = {
    dir: 0,
    at: 0,
    video: null,
    timer: 0,
    active: false,
    rate: CFG.holdRate,
    lastRate: 0,
    rateBefore: 1,
    lastRestored: 0,   // 上一次成功恢复到的倍率，避免某次 keyup 丢失后把 2× 当成原始值
    rewind: 0,
    locked: false,     // 长按倍速期间按左键锁定：松开侧键后保持倍速
    lockedRate: 0,     // 锁定的倍率
    lockBase: 1,       // 锁定前的正常倍率（解锁时恢复到这里）
    lockedVideo: null, // 锁定期间的 video 元素引用
    boostHold: false,  // 本次长按是否正在倍速（用于速度动画）
  };

  /* ---------- 每站锁定倍速记忆 ---------- */
  const siteRateApplied = new WeakSet();

  function rememberedSiteRate() {
    if (CFG.siteRateMemory !== true || !siteKey) return 0;
    const r = Number(siteRates && siteRates[siteKey]);
    if (!Number.isFinite(r) || r <= 0) return 0;
    const lo = osdNum(CFG.rateMin, 0.05, 20, 0.3);
    const hi = Math.max(lo, osdNum(CFG.rateMax, lo, 20, 5));
    return Math.min(hi, Math.max(lo, r));
  }

  function saveLockedSiteRate(rate) {
    if (!HAS_CHROME || !chrome.storage || !chrome.storage.local) return;
    if (CFG.siteRateMemory !== true || !siteKey) return;
    const r = Math.round(Number(rate) * 100) / 100;
    if (!Number.isFinite(r) || r <= 0) return;
    if (Math.abs(Number(siteRates[siteKey]) - r) < 0.001) return;
    siteRates = { ...(siteRates || {}), [siteKey]: r };
    try { chrome.storage.local.set({ siteRates }, () => { void chrome.runtime.lastError; }); } catch (_) {}
  }

  function siteRateAutoApplyOn() {
    return !!(CFG.enabled && CFG.siteRateMemory === true && CFG.siteRateAutoApply === true);
  }

  function maybeApplySiteRate(v) {
    if (!v || v.tagName !== 'VIDEO') return;
    if (!siteRateAutoApplyOn()) return;
    if (P.active || P.locked) return;
    if (siteRateApplied.has(v)) return;
    if (isPreview(v)) return;
    const rate = rememberedSiteRate();
    if (!(rate > 0)) return;
    siteRateApplied.add(v);
    const apply = () => {
      if (!v.isConnected || P.active || P.locked) return;
      if (Math.abs(v.playbackRate - rate) > 0.005) setVideoRate(v, rate);
    };
    apply();
    setTimeout(apply, 150);
    setTimeout(apply, 600);
    log('site rate auto-apply', rate);
  }

  function maybeReapplySiteRate() {
    if (!siteRateAutoApplyOn()) return;
    if (!(rememberedSiteRate() > 0)) return;
    let list;
    try { list = document.querySelectorAll('video'); } catch (_) { return; }
    for (const v of list) {
      if (!v.paused && !v.ended) maybeApplySiteRate(v);
    }
  }

  function onVideoPlay(e) {
    if (e.target && e.target.tagName === 'VIDEO') maybeApplySiteRate(e.target);
  }
  document.addEventListener('playing', onVideoPlay, true);
  document.addEventListener('play', onVideoPlay, true);
  document.addEventListener('loadstart', (e) => {
    if (e.target && e.target.tagName === 'VIDEO') siteRateApplied.delete(e.target);
  }, true);

  function beginHold(dir, v) {
    if (!v || !v.isConnected) return;
    P.active = true;
    P.boostHold = false;

    // 已锁定倍速时再长按侧键：长按期间继续按锁定倍速播放，松开后才解锁并恢复到锁定前的速度
    if (P.locked) {
      const base = P.lockBase || 1;
      const start = P.lockedRate || P.rate || CFG.holdRate;
      P.locked = false;
      P.lockedVideo = null;
      P.rateBefore = base;
      P.rate = start;
      P.lastRestored = base;
      P.boostHold = true;
      setVideoRate(v, start);
      showSpeedOsd(`⏩ ${rateText(start)} 倍速 · 松开恢复`, true, v);
      syncSpeedAnim();
      syncLockBadge();
      log('hold while locked; unlock on release', start, '->', base);
      return;
    }

    P.rateBefore = P.lastRestored > 0 ? P.lastRestored : (v.playbackRate || 1);

    if (dir > 0) {
      const siteRate = rememberedSiteRate();
      const start = siteRate > 0 ? siteRate : ((CFG.rememberRate && P.lastRate) ? P.lastRate : CFG.holdRate);
      P.rate = start;
      P.boostHold = true;
      if (!setVideoRate(v, start)) log('rate rejected');
      showSpeedOsd(`⏩ ${rateText(start)} 倍速 · 滚轮调节`, true, v);
      syncSpeedAnim();
      log('hold rate', start);
    } else if (CFG.holdRewind) {
      const step = osdNum(CFG.rewindStep, 0.25, 30, 2);
      const interval = osdNum(CFG.rewindInterval, 50, 2000, 180);
      const tick = () => {
        try {
          v.currentTime = Math.max(0, v.currentTime - step);
          showOsd(`⏪ 倒带 ${Number(step.toFixed(2))}s   ${fmt(v.currentTime)} / ${fmt(v.duration)}`);
        } catch (_) {}
      };
      tick();
      P.rewind = setInterval(tick, interval);
      log('hold rewind', step, interval);
    }
    syncSpeedAnim();
  }

  function endHold() {
    if (!P.active) return;
    if (P.rewind) { clearInterval(P.rewind); P.rewind = 0; }
    const v = P.video;
    const keepLocked = P.locked && P.dir > 0;
    const target = keepLocked ? (P.lockedRate || P.rate || 1) : (P.rateBefore || 1);
    if (v) {
      setVideoRate(v, target);
      // 个别播放器（B 站自绘播放器就是）会在 ratechange 之后把倍速改回去，隔一帧再纠正一次
      setTimeout(() => {
        try {
          const sameLockState = keepLocked ? P.locked : !P.locked;
          if (!P.active && sameLockState && Math.abs(v.playbackRate - target) > 0.01) {
            setVideoRate(v, target);
          }
        } catch (_) {}
      }, 120);
      P.lastRestored = target;
    }
    if (P.dir > 0) {
      showSpeedOsd(keepLocked ? `🔒 保持 ${rateText(target)} 倍速` : `⏩ ${rateText(target)}`, false, v);
    } else {
      showOsd('⏪ 停止');
    }
    P.active = false;
    P.boostHold = false;
    syncSpeedAnim();
    syncLockBadge();
    log('hold end', 'locked', keepLocked, 'target', target);
  }

  function bumpRate(delta) {
    const v = P.video;
    if (!v) return;
    const cur = Number.isFinite(v.playbackRate) ? v.playbackRate : P.rate;
    let r = cur + delta;
    r = Math.round(Math.min(CFG.rateMax, Math.max(CFG.rateMin, r)) * 100) / 100;
    P.rate = r;
    if (P.locked) {
      P.lockedRate = r;
      saveLockedSiteRate(r);
    }
    if (CFG.rememberRate) P.lastRate = r;
    setVideoRate(v, r);
    showSpeedOsd(`${P.locked ? '🔒' : '⏩'} ${rateText(r)} 倍速`, true, v);
    syncLockBadge();
    log('rate', r);
  }

  let wheelAcc = 0;
  window.addEventListener('wheel', (e) => {
    if (!CFG.enabled || !P.active) return;
    e.preventDefault();
    e.stopPropagation();
    if (P.dir < 0) return;                 // 倒带模式只吞掉滚动，不改速度
    wheelAcc += e.deltaY;
    const stepSize = e.shiftKey ? Math.max(0.05, CFG.rateStep / 5) : CFG.rateStep;
    while (wheelAcc <= -CFG.wheelTick || wheelAcc >= CFG.wheelTick) {
      const up = wheelAcc < 0;             // 向上滚 = 加速
      wheelAcc += up ? CFG.wheelTick : -CFG.wheelTick;
      bumpRate(up ? stepSize : -stepSize);
    }
  }, { capture: true, passive: false });

  /* ---------- 按下 / 松开 ---------- */
  function pressDown(dir) {
    if (!CFG.enabled) return;
    // 上一次的 keyup 万一丢了，P.dir / P.active 会卡住，之后所有按键都被 return 掉；
    // 超过 6 秒还停在“按下”状态就强制复位，避免整段失效
    if ((P.dir || P.active) && Date.now() - P.at > 6000) {
      if (P.rewind) { clearInterval(P.rewind); P.rewind = 0; }
      P.dir = 0;
      P.video = null;
      P.active = false;
      P.boostHold = false;
      try { syncSpeedAnim(); } catch (_) {}
      log('stale press state reset');
    }
    if (P.dir || P.active) return;
    P.dir = dir;
    P.at = Date.now();
    P.video = currentVideo();
    wheelAcc = 0;
    if (!P.video) { log('down, 不是视频界面'); return; }
    P.timer = setTimeout(() => {
      P.timer = 0;
      if (P.dir === dir && P.video) beginHold(dir, P.video);
    }, CFG.holdMs);
  }

  function pressUp(dir) {
    if (P.timer) { clearTimeout(P.timer); P.timer = 0; }
    if (P.active) { endHold(); P.dir = 0; P.video = null; return; }
    if (P.dir !== dir) return;

    const dt = Date.now() - P.at;
    const v = P.video;                     // 用按下那一刻的判定，中途移动鼠标不改变结论
    if (v) {
      // 兜底：上一次的 keyup 万一丢了，倍速还停在我们设的值上，先恢复再跳
      if (P.lastRestored > 0 && Math.abs(v.playbackRate - CFG.holdRate) < 0.01) {
        setVideoRate(v, P.lastRestored);
      }
      seek(v, dir);
    }
    else if (CFG.navFallback) navigate(dir);
    log('press up', dir, `${dt}ms`, 'video', !!v);
    P.dir = 0;
    P.video = null;
  }

  /* ---------- 通道 1：可选的 AHK 虚拟键 F15/F16（兼容保留） ---------- */
  function dirOf(key) {
    if (key === VK.forward) return 1;
    if (key === VK.back) return -1;
    return 0;
  }

  window.addEventListener('keydown', (e) => {
    if (!CFG.enabled) return;
    const dir = dirOf(e.key);
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    pressDown(dir);
  }, true);

  window.addEventListener('keyup', (e) => {
    if (!CFG.enabled) return;
    const dir = dirOf(e.key);
    if (!dir) return;
    e.preventDefault();
    e.stopPropagation();
    pressUp(dir);
  }, true);

  /* ---------- 通道 2：直接抓鼠标侧键（button 3/4，不需要 AHK） ---------- */
  const SIDE_BACK = 3;  // DOM button 3 = 后退侧键
  const SIDE_FWD = 4;   // DOM button 4 = 前进侧键
  const sideClaimed = new Set();   // 本次按下已被视频控制接管
  const sideConsumedUp = new Set(); // 已拦截的 mouseup，对应 auxclick 也要拦

  function sideDir(btn) {
    if (btn === SIDE_BACK) return -1;
    if (btn === SIDE_FWD) return 1;
    return 0;
  }

  if (CFG.sideButtons) {
    // 注意：不能拦 pointerdown —— 在 Chromium 里取消 pointerdown 会连带吞掉
    // 兼容的 mousedown/mouseup 事件，而我们需要 mouseup 去 pressUp 并挡掉导航。
    window.addEventListener('mousedown', (e) => {
      if (!CFG.enabled) return;
      const dir = sideDir(e.button);
      if (!dir) return;
      sideConsumedUp.delete(e.button);
      // 指针下有视频才接管；没有就完全放手，让浏览器执行默认前进/后退，
      // 同时显示一条导航提示 toast（不拦截默认行为）。
      if (!currentVideo()) {
        sideClaimed.delete(e.button);
        showOsd(dir < 0 ? '← 后退' : '→ 前进');
        return;
      }
      sideClaimed.add(e.button);
      pressDown(dir);
      e.preventDefault();
      e.stopPropagation();
    }, true);

    window.addEventListener('mouseup', (e) => {
      const dir = sideDir(e.button);
      if (!dir || !sideClaimed.has(e.button)) return;
      sideClaimed.delete(e.button);
      sideConsumedUp.add(e.button);
      e.preventDefault();
      e.stopPropagation();
      pressUp(dir);
    }, true);

    window.addEventListener('auxclick', (e) => {
      if (e.button !== SIDE_BACK && e.button !== SIDE_FWD) return;
      if (!sideConsumedUp.delete(e.button)) return;
      e.preventDefault();
      e.stopPropagation();
    }, true);

    // 窗口失焦：清掉“接管”状态，避免按键抬起丢失后卡住
    window.addEventListener('blur', () => {
      sideClaimed.clear();
      sideConsumedUp.clear();
    });
  }

  /* ---------- 长按倍速时按左键：锁定 / 解锁倍速 ---------- */
  let lockClickGesture = false;
  let lockClickTimer = 0;
  function clearLockClickGesture() {
    lockClickGesture = false;
    clearTimeout(lockClickTimer);
    lockClickTimer = 0;
  }
  function armLockClickGesture() {
    lockClickGesture = true;
    clearTimeout(lockClickTimer);
    lockClickTimer = setTimeout(() => { lockClickGesture = false; }, 1500);
  }

  function stopEvent(e) {
    try { e.stopImmediatePropagation(); } catch (_) {}
    try { e.stopPropagation(); } catch (_) {}
  }

  window.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (!CFG.enabled || !P.active || P.dir <= 0) return;
    armLockClickGesture();
    // 不要 preventDefault：否则 Chromium 会吞掉兼容的 mousedown，锁动作就收不到
    stopEvent(e);
  }, true);

  window.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    const inBoost = CFG.enabled && P.active && P.dir > 0;
    if (!lockClickGesture && !inBoost) return;
    if (inBoost) armLockClickGesture();
    e.preventDefault();
    stopEvent(e);
    if (!inBoost || P.locked) return; // 左键只负责锁定；解锁靠再次长按侧键
    P.locked = true;
    P.lockedRate = P.rate || (P.video && P.video.playbackRate) || CFG.holdRate;
    P.lockBase = P.rateBefore || 1;
    P.lockedVideo = P.video;
    saveLockedSiteRate(P.lockedRate);
    showSpeedOsd(`🔒 锁定 ${rateText(P.lockedRate)} 倍速`, true, P.lockedVideo || P.video);
    syncSpeedAnim();
    syncLockBadge();
    log('lock toggled', P.locked, P.lockedRate, P.lockBase);
  }, true);

  window.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || !lockClickGesture) return;
    e.preventDefault();
    stopEvent(e);
  }, true);

  window.addEventListener('click', (e) => {
    if (e.button !== 0 || !lockClickGesture) return;
    e.preventDefault();
    stopEvent(e);
    clearLockClickGesture();
  }, true);

  /* ---------- 兜底：倍速卡在长按值上时自动纠正 ---------- */
  setInterval(() => {
    if (P.active) return;
    if (P.locked && P.lockedRate > 0 && P.lockedVideo && P.lockedVideo.isConnected) {
      if (Math.abs(P.lockedVideo.playbackRate - P.lockedRate) > 0.01) {
        setVideoRate(P.lockedVideo, P.lockedRate);
      }
      return;
    }
    const v = P.video;
    if (!v || !v.isConnected || P.lastRestored <= 0) return;
    if (Math.abs(v.playbackRate - CFG.holdRate) < 0.01) {
      setVideoRate(v, P.lastRestored);
    }
  }, 1500);

  // 切走标签页 / 最小化时如果还在"倍速中"，直接收尾，避免 keyup 丢失卡在倍速
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    if (editActive) stopEdit(true);
    if (P.active) {
      endHold();
      P.dir = 0;
      P.video = null;
    }
  });

  // B 站这类自绘播放器会在 seek 之后把 playbackRate 写回它自己的值，
  // 所以任何一次 seeked 都要检查一遍：没在长按却停在长按倍速，就恢复
  document.addEventListener('seeked', (e) => {
    restoreIfStuck(e.target, 0);
  }, true);

  // 切集 / 初始化（loadedmetadata）和播放器写回倍速（ratechange）也是重灾区
  function restoreIfStuck(v, delay) {
    if (!v || v.tagName !== 'VIDEO' || P.active) return;
    const later = (fn) => { if (delay) setTimeout(fn, delay); else fn(); };
    if (P.locked && P.lockedRate > 0) {
      later(() => {
        if (P.locked && !P.active && Math.abs(v.playbackRate - P.lockedRate) > 0.01) {
          setVideoRate(v, P.lockedRate);
        }
      });
      return;
    }
    if (P.lastRestored <= 0) return;
    if (Math.abs(P.lastRestored - CFG.holdRate) < 0.01) return;   // 基线就等于长按值，没啥可纠
    if (Math.abs(v.playbackRate - CFG.holdRate) > 0.01) return;    // 不在长按倍速上，不管
    later(() => {
      if (!P.active) setVideoRate(v, P.lastRestored);
    });
  }

  document.addEventListener('ratechange', (e) => {
    const v = e.target;
    if (!v || v.tagName !== 'VIDEO') return;
    restoreIfStuck(v, 60);
    const rate = Number(v.playbackRate);
    if (!Number.isFinite(rate) || rate <= 0) return;
    if (rateWriteMatches(v, rate)) return;
    if (!CFG.enabled || CFG.hijackRate !== true) return;
    if (P.active || P.locked) return;
    if (!isVisible(v) && !isVideoInPip(v)) return;
    P.lastRestored = rate;
    if (CFG.rememberRate) P.lastRate = rate;
    showSpeedOsd(`⏩ ${rateText(rate)} 倍速`, false, v);
    log('hijack site rate', rate);
  }, true);
  document.addEventListener('loadedmetadata', (e) => restoreIfStuck(e.target, 150), true);

  // 播放器位置/全屏/画中画变化时同步 toast 位置与原生字幕轨
  window.addEventListener('resize', refreshPlayerToastRect, true);
  window.addEventListener('scroll', refreshPlayerToastRect, { capture: true, passive: true });
  function onFullscreenChange() {
    if (!osdVisible) return;
    refreshPlayerToastRect();
    topLayerShow();
  }
  document.addEventListener('fullscreenchange', onFullscreenChange, true);
  document.addEventListener('webkitfullscreenchange', onFullscreenChange, true);
  document.addEventListener('enterpictureinpicture', (e) => {
    const v = e.target;
    if (!v || v.tagName !== 'VIDEO') return;
    if (P.locked && P.lockedRate > 0) setVideoRate(v, P.lockedRate);
    if (v === P.lockedVideo && osdVisible && osdPlayerMode) {
      showPipRateToast(v, osd.dataset.text || osd.textContent || '', CFG.osdDuration, true);
    }
  }, true);
  document.addEventListener('leavepictureinpicture', (e) => {
    if (e.target && e.target.tagName === 'VIDEO') clearPipRateToast(e.target);
  }, true);

  /* ---------- 设置热更新（含网站独立配置）与子 frame 顶层显示桥 ---------- */
  function cancelActiveControl() {
    if (P.timer) { clearTimeout(P.timer); P.timer = 0; }
    if (P.rewind) { clearInterval(P.rewind); P.rewind = 0; }
    if (P.active && !P.locked) {
      const v = P.video;
      if (v) setVideoRate(v, P.rateBefore || 1);
    }
    if (P.locked) {
      const v = P.lockedVideo || P.video;
      if (v) setVideoRate(v, P.lockBase || 1);
    }
    P.dir = 0;
    P.video = null;
    P.active = false;
    P.boostHold = false;
    P.locked = false;
    P.lockedRate = 0;
    P.lockedVideo = null;
    P.lastRestored = 0;
    try { clearLockClickGesture(); } catch (_) {}
  }

  function applyCfgChange() {
    try {
      if (!CFG.enabled) {
        remoteBoost = false;
        remoteBadgeOn = false;
        remoteBadgeText = '';
        cancelActiveControl();
      }
      applyOsdStyle();
      if (CFG.playerToast !== true) {
        osdPlayerMode = false;
        playerToastRect = null;
        playerToastVideo = null;
      }
      applyOsdPlacement();
      syncSpeedAnim();
      syncLockBadge();
      if (osd) {
        if (!CFG.osd) hideOsdNow();
        else if (osdPinned && CFG.holdToastPersist === false) {
          showOsdLocal(osd.dataset.text || osd.textContent || '', CFG.osdDuration, false, {
            player: osdPlayerMode,
            video: playerToastVideo,
          });
        }
      }
    } catch (_) {}
  }

  function postToTop(payload) {
    if (IS_TOP) return false;
    try {
      window.top.postMessage({ __sidebtn: 1, ...payload }, '*');
      return true;
    } catch (_) {
      return false;
    }
  }

  function stopLocalHostForRelay() {
    if (!host) return;
    try { host.remove(); } catch (_) {}
    host = null;
    osd = null;
    osdInner = null;
    osdBaseCache = { w: 0, h: 0, dirty: true };
    fx = null;
    badge = null;
    editHandle = null;
    editBar = null;
    editActive = false;
    editDrag = null;
    osdVisible = false;
    fxOn = false;
    badgeOn = false;
    osdPinned = false;
    osdPlayerMode = false;
    playerToastVideo = null;
    playerToastRect = null;
    cancelOsdTimers();
  }

  function onBridgeMessage(e) {
    const d = e && e.data;
    if (!d || typeof d !== 'object' || d.__sidebtn !== 1) return;
    if (d.kind === 'child-hello' && IS_TOP) {
      try {
        if (e.source) e.source.postMessage({ __sidebtn: 1, kind: 'top-hello', siteKey: OWN_SITE_KEY }, '*');
      } catch (_) {}
      return;
    }
    if (d.kind === 'top-hello' && !IS_TOP) {
      if (d.siteKey && String(d.siteKey) !== siteKey) {
        siteKey = String(d.siteKey);
        rebuildCfg();
        applyCfgChange();
      }
      if (!relayActive) {
        relayActive = true;
        stopLocalHostForRelay();
        syncSpeedAnim();
        syncLockBadge();
      }
      return;
    }
    if (d.kind === 'relay' && IS_TOP) {
      const action = d.action;
      if (action === 'osd') showOsdLocal(String(d.text == null ? '' : d.text), d.duration, d.sticky === true);
      else if (action === 'hide') hideOsdNow();
      else if (action === 'anim') { remoteBoost = d.boost === true; syncSpeedAnim(); }
      else if (action === 'badge') {
        remoteBadgeOn = d.on === true;
        remoteBadgeText = String(d.text == null ? '' : d.text);
        syncLockBadge();
      }
    }
  }
  window.addEventListener('message', onBridgeMessage, false);

  function initFrameBridge() {
    if (IS_TOP) {
      const helloAll = () => {
        try {
          for (let i = 0; i < window.frames.length; i++) {
            window.frames[i].postMessage({ __sidebtn: 1, kind: 'top-hello', siteKey: OWN_SITE_KEY }, '*');
          }
        } catch (_) {}
      };
      setTimeout(helloAll, 0);
      window.addEventListener('load', helloAll, true);
    } else {
      const hello = () => postToTop({ kind: 'child-hello' });
      hello();
      let attempts = 0;
      const timer = setInterval(() => {
        if (relayActive || ++attempts > 15) { clearInterval(timer); return; }
        hello();
      }, 250);
      window.addEventListener('pagehide', () => {
        if (!relayActive) return;
        postToTop({ kind: 'relay', action: 'anim', boost: false });
        postToTop({ kind: 'relay', action: 'badge', on: false, text: '' });
      }, true);
    }
  }

  if (HAS_CHROME && chrome.runtime && chrome.runtime.onMessage) {
    try {
      chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
        if (!msg || typeof msg.type !== 'string') return false;
        try {
          if (msg.type === 'sidebtn:site-info') {
            if (!IS_TOP) return false;
            const host = OWN_SITE_KEY === 'file://' ? '本地文件 (file://)' : (OWN_SITE_KEY || '当前网站');
            sendResponse({ ok: true, siteKey: OWN_SITE_KEY, host, url: location.href });
            return false;
          }
          if (msg.type === 'sidebtn:edit-toast') {
            if (!IS_TOP) return false;
            if (msg.active === false) stopEdit(true);
            else startEdit();
            sendResponse({ ok: true, editing: editActive });
            return false;
          }
        } catch (e) {
          sendResponse({ ok: false, error: String((e && e.message) || e) });
        }
        return false;
      });
    } catch (_) {}
  }

  initFrameBridge();
  log('ready', location.href);
})();
