'use strict';

const DEFAULTS = {
  enabled: true,
  step: 5,
  holdMs: 260,
  holdRate: 2,
  rateMin: 0.3,
  rateMax: 5,
  rateStep: 0.25,
  wheelTick: 80,
  rememberRate: false,
  siteRateMemory: true,
  siteRateAutoApply: false,
  holdRewind: true,
  rewindStep: 2,
  rewindInterval: 180,
  pointerOnly: true,
  mainAreaRatio: 0.2,
  previewRatio: 0.12,
  fallbackKeys: true,
  osd: true,
  osdDuration: 1200,
  holdToastPersist: true,
  playerToast: true,
  hijackRate: true,
  speedAnim: true,
  edgeAnim: true,
  lockBadge: true,
  osdStyle: 'default',
  osdPosX: 50,
  osdPosY: 14,
  osdScale: 100,
  osdScaleX: 0,
  osdScaleY: 0,
  osdBg: 'rgba(16,16,18,.88)',
  osdColor: '#ffffff',
  osdBorder: 'rgba(255,255,255,.18)',
  osdRadius: 12,
  osdFontSize: 18,
  debug: false,
};

const FIELDS = Object.keys(DEFAULTS);
const GLOBAL_ONLY_FIELDS = new Set(['enabled', 'rememberRate', 'siteRateMemory', 'siteRateAutoApply', 'debug']);
const GEOMETRY_KEYS = ['osdPosX', 'osdPosY', 'osdScaleX', 'osdScaleY', 'osdScale'];
function stripGlobalOnly(source) {
  const out = { ...source };
  for (const k of GLOBAL_ONLY_FIELDS) delete out[k];
  return out;
}
function copyGeometry(target, source, onlyMissing = false) {
  for (const k of GEOMETRY_KEYS) {
    if (source[k] === undefined) continue;
    if (onlyMissing && target[k] !== undefined) continue;
    target[k] = source[k];
  }
  return target;
}
function carrySiteGeometry(prev, target = {}) {
  if (prev.customGeometry !== true) return target;
  target.customGeometry = true;
  return copyGeometry(target, prev);
}
const OSD_COLOR_FIELDS = new Set(['osdBg', 'osdColor', 'osdBorder']);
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
    textShadow: '0 1px 4px rgba(0,0,0,.45)', backdropFilter: 'blur(20px) saturate(180%)',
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

const $ = (id) => document.getElementById(id);
let saveTimer = 0;
let statusTimer = 0;
let globalCfg = { ...DEFAULTS };
let siteRules = {};
let siteRates = {};
let activeSite = null;
let activeTab = 'global';
let siteReady = false;

function setStatus(text, saved) {
  const el = $('status');
  if (!el) return;
  el.textContent = text;
  el.classList.toggle('saved', !!saved);
  clearTimeout(statusTimer);
  if (saved) {
    statusTimer = setTimeout(() => {
      el.textContent = '修改后自动保存并立即生效';
      el.classList.remove('saved');
    }, 1600);
  }
}

function clampNumber(input) {
  const def = DEFAULTS[input.id];
  let v = Number(input.value);
  if (!Number.isFinite(v)) v = def;
  const min = input.min !== '' ? Number(input.min) : -Infinity;
  const max = input.max !== '' ? Number(input.max) : Infinity;
  if (Number.isFinite(min) && v < min) v = min;
  if (Number.isFinite(max) && v > max) v = max;
  if (Number(input.value) !== v) input.value = v;
  return v;
}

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

function collect() {
  const out = {};
  for (const k of FIELDS) {
    const input = $(k);
    if (!input) continue;
    if (input.type === 'checkbox') {
      out[k] = input.checked;
    } else if (input.type === 'number' || input.type === 'range') {
      out[k] = clampNumber(input);
    } else {
      let v = String(input.value == null ? '' : input.value).trim();
      if (OSD_COLOR_FIELDS.has(k) && v === '') v = DEFAULTS[k];
      out[k] = v;
    }
  }
  return out;
}

function previewSpec(data) {
  const styleId = String(data.osdStyle || 'default');
  if (styleId === 'custom') {
    return {
      background: osdColor(data.osdBg, 'rgba(16,16,18,.88)', 'background'),
      color: osdColor(data.osdColor, '#ffffff', 'color'),
      border: '1px solid ' + osdColor(data.osdBorder, 'rgba(255,255,255,.18)', 'color'),
      borderRadius: osdNum(data.osdRadius, 0, 40, 12) + 'px',
      padding: '10px 18px',
      fontFamily: OSD_FONT_SYSTEM,
      fontSize: osdNum(data.osdFontSize, 10, 36, 18) + 'px',
      fontWeight: '600',
      lineHeight: '1.45',
      letterSpacing: '.4px',
      boxShadow: '0 8px 28px rgba(0,0,0,.45)',
      textShadow: 'none',
      backdropFilter: 'none',
    };
  }
  return OSD_PRESETS[styleId] || OSD_PRESETS.default;
}

function applyPreview(data) {
  const el = $('osdPreview');
  if (!el) return;
  const spec = previewSpec(data);
  const st = el.style;
  st.fontFamily = spec.fontFamily;
  st.fontSize = spec.fontSize;
  st.fontWeight = spec.fontWeight;
  st.lineHeight = spec.lineHeight;
  st.letterSpacing = spec.letterSpacing;
  st.background = spec.background;
  st.color = spec.color;
  st.border = spec.border;
  st.borderRadius = spec.borderRadius;
  st.padding = spec.padding;
  st.boxShadow = spec.boxShadow;
  st.textShadow = spec.textShadow;
  st.backdropFilter = spec.backdropFilter;
  try { st.setProperty('-webkit-backdrop-filter', spec.backdropFilter); } catch (_) {}
  st.left = '50%';
  st.top = '18%';
  st.transform = 'translateX(-50%) scale(1)';
  st.opacity = data.osd ? '1' : '0.3';
  el.classList.toggle('speed-anim', data.osd === true && data.speedAnim === true);
}

function syncUi() {
  const data = collect();
  const custom = String(data.osdStyle || '') === 'custom';
  const box = $('osdCustom');
  if (box) box.style.display = custom ? '' : 'none';
  for (const k of ['osdBg', 'osdColor', 'osdBorder', 'osdRadius', 'osdFontSize']) {
    const input = $(k);
    if (input) input.disabled = !custom;
  }
  applyPreview(data);
}

function siteRule(host) {
  if (!host) return null;
  const r = siteRules && siteRules[host];
  return r && typeof r === 'object' ? r : null;
}

function currentSiteHasCustom() {
  if (!activeSite || !activeSite.host) return false;
  const r = siteRule(activeSite.host);
  return !!(r && r.custom === true);
}

function editingSite() {
  return !!(activeTab === 'site' && siteReady && activeSite && activeSite.host && currentSiteHasCustom());
}

function currentFormSource() {
  if (editingSite()) {
    const r = siteRule(activeSite.host);
    if (r) return { ...globalCfg, ...r };
  }
  return globalCfg;
}

function applyFormValues(vals) {
  for (const k of FIELDS) {
    const input = $(k);
    if (!input) continue;
    const v = Object.prototype.hasOwnProperty.call(vals, k) ? vals[k] : DEFAULTS[k];
    if (input.type === 'checkbox') input.checked = !!v;
    else input.value = v;
  }
}

function syncSiteUi() {
  const hostEl = $('siteHost');
  const tag = $('siteTag');
  const dis = $('siteDisabled');
  const cus = $('siteCustom');
  const geom = $('siteGeometry');
  const rateNote = $('siteRateNote');
  const clearBtn = $('btnClearSiteRate');
  const siteCard = $('siteCard');
  const configWrap = $('configWrap');
  const advancedHint = $('advancedHint');
  const tabGlobal = $('tabGlobal');
  const tabSite = $('tabSite');
  const supported = !!(siteReady && activeSite && activeSite.host);
  const siteTab = activeTab === 'site';
  const rule = supported ? (siteRule(activeSite.host) || {}) : {};
  const disabled = rule.disabled === true;
  const custom = rule.custom === true;

  if (tabGlobal) {
    tabGlobal.classList.toggle('is-active', !siteTab);
    tabGlobal.setAttribute('aria-selected', String(!siteTab));
  }
  if (tabSite) {
    tabSite.classList.toggle('is-active', siteTab);
    tabSite.setAttribute('aria-selected', String(siteTab));
  }
  document.body.classList.toggle('site-unsupported', !supported);
  for (const el of document.querySelectorAll('[data-global-only]')) el.hidden = siteTab;
  if (advancedHint) advancedHint.textContent = siteTab ? '视频判定' : '视频判定 · 调试日志';
  if (siteCard) {
    siteCard.hidden = !siteTab;
    siteCard.classList.toggle('is-custom', siteTab && supported && custom);
  }
  if (configWrap) {
    configWrap.hidden = !(!siteTab || (supported && custom));
  }

  if (!supported) {
    if (hostEl) hostEl.textContent = '当前页面不支持按网站配置';
    if (tag) { tag.textContent = '不可用'; tag.className = 'site-tag'; }
    if (dis) { dis.disabled = true; dis.checked = false; }
    if (cus) { cus.disabled = true; cus.checked = false; }
    if (geom) { geom.disabled = true; geom.checked = false; }
    if (rateNote) rateNote.textContent = '—';
    if (clearBtn) clearBtn.disabled = true;
    const hint = $('scopeHint');
    if (hint) hint.textContent = '';
    document.body.classList.remove('editing-site');
    return;
  }

  if (hostEl) hostEl.textContent = activeSite.display || activeSite.host;
  if (dis) { dis.disabled = false; dis.checked = disabled; }
  if (cus) { cus.disabled = false; cus.checked = custom; }
  if (geom) {
    geom.disabled = custom;
    geom.checked = custom || rule.customGeometry === true;
  }
  const rate = Number(siteRates[activeSite.host]);
  if (rateNote) {
    rateNote.textContent = rate > 0
      ? `已记住 ${Math.round(rate * 100) / 100}×（长按倍速时从此起步）`
      : '尚未记录；锁定倍速时自动记住';
  }
  if (clearBtn) clearBtn.disabled = !(rate > 0);
  if (tag) {
    tag.textContent = disabled ? '本站已禁用' : (custom ? '本站独立配置' : '使用全局设置');
    tag.className = 'site-tag' + (disabled ? ' disabled' : custom ? ' custom' : '');
  }
  const hint = $('scopeHint');
  if (hint) {
    hint.textContent = custom
      ? `当前编辑：本站独立配置（仅对 ${activeSite.display || activeSite.host} 生效）；总开关、倍速记忆和调试日志请在「全局设置」中修改`
      : '本站沿用全局设置；开启「为此网站启用独立配置」后可单独修改下方设置';
  }
  document.body.classList.toggle('editing-site', siteTab && custom);
}

async function readStorage() {
  let all = {};
  try {
    all = await chrome.storage.local.get(null);
  } catch (_) {
    all = {};
  }
  const g = { ...DEFAULTS };
  for (const k of FIELDS) {
    if (all[k] !== undefined) g[k] = all[k];
  }
  globalCfg = g;
  siteRules = all.siteRules && typeof all.siteRules === 'object' ? all.siteRules : {};
  siteRates = all.siteRates && typeof all.siteRates === 'object' ? all.siteRates : {};
}

async function load() {
  await readStorage();
  applyFormValues(currentFormSource());
  syncUi();
  syncSiteUi();
}

function fromUrlToSite(url, tabId) {
  if (!url) return null;
  try {
    const x = new URL(url);
    if (x.protocol === 'http:' || x.protocol === 'https:') {
      const host = x.hostname.toLowerCase();
      if (!host) return null;
      return { host, display: host, url, tabId };
    }
    if (x.protocol === 'file:') return { host: 'file://', display: '本地文件 (file://)', url, tabId };
  } catch (_) {}
  return null;
}

async function getActiveSite() {
  if (!chrome.tabs || !chrome.tabs.query) return null;
  let tab = null;
  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    tab = tabs && tabs[0];
  } catch (_) {
    return null;
  }
  if (!tab) return null;
  const direct = fromUrlToSite(tab.url || tab.pendingUrl || '', tab.id);
  if (direct) return direct;
  try {
    const info = await chrome.tabs.sendMessage(tab.id, { type: 'sidebtn:site-info' });
    if (info && info.ok && info.siteKey) {
      return {
        host: info.siteKey,
        display: info.host || info.siteKey,
        url: info.url || '',
        tabId: tab.id,
      };
    }
  } catch (_) {}
  return null;
}

function setStatusError(prefix, e) {
  setStatus(prefix + '：' + (e && e.message ? e.message : e), false);
}

async function save() {
  const data = collect();
  if (editingSite()) {
    const host = activeSite.host;
    const prev = stripGlobalOnly(siteRule(host) || {});
    const nextRule = { ...prev, ...stripGlobalOnly(data), custom: true };
    if (prev.disabled === true) nextRule.disabled = true;
    else delete nextRule.disabled;
    const nextRules = { ...siteRules, [host]: nextRule };
    await setSiteRules(nextRules, '已保存本站独立配置并立即生效');
    return;
  }
  try {
    await chrome.storage.local.set(data);
    globalCfg = { ...globalCfg, ...data };
    setStatus('已保存并立即生效', true);
  } catch (e) {
    setStatusError('保存失败', e);
  }
}

function queueSave(delay) {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(save, delay);
}

async function setSiteRules(nextRules, okText) {
  try {
    await chrome.storage.local.set({ siteRules: nextRules });
    siteRules = nextRules;
    setStatus(okText, true);
  } catch (e) {
    setStatusError('保存失败', e);
  }
}

async function onSiteDisabledChange() {
  if (!siteReady || !activeSite || !activeSite.host) return;
  const host = activeSite.host;
  const prev = stripGlobalOnly(siteRule(host) || {});
  const rule = { ...prev };
  if ($('siteDisabled').checked) rule.disabled = true;
  else delete rule.disabled;
  const nextRules = { ...siteRules };
  if (Object.keys(rule).length === 0) delete nextRules[host];
  else nextRules[host] = rule;
  await setSiteRules(nextRules, rule.disabled ? '已在本站禁用扩展' : '已在本站启用扩展');
  syncSiteUi();
}

async function onSiteCustomChange() {
  if (!siteReady || !activeSite || !activeSite.host) return;
  const host = activeSite.host;
  const prev = stripGlobalOnly(siteRule(host) || {});
  const nextRules = { ...siteRules };
  const want = $('siteCustom').checked;
  if (want) {
    const data = stripGlobalOnly(collect());
    const rule = carrySiteGeometry(prev, stripGlobalOnly({ ...globalCfg, ...data, custom: true }));
    if (prev.disabled === true) rule.disabled = true;
    else delete rule.disabled;
    nextRules[host] = rule;
    await setSiteRules(nextRules, '已开启本站独立配置（下方设置仅作用于本站）');
  } else {
    const rule = stripGlobalOnly(carrySiteGeometry(prev));
    if (prev.disabled === true) rule.disabled = true;
    if (Object.keys(rule).length) nextRules[host] = rule;
    else delete nextRules[host];
    await setSiteRules(nextRules, '已取消本站独立配置（恢复使用全局设置）');
  }
  applyFormValues(currentFormSource());
  syncUi();
  syncSiteUi();
}

async function onSiteGeometryChange() {
  if (!siteReady || !activeSite || !activeSite.host) return;
  const host = activeSite.host;
  const prev = stripGlobalOnly(siteRule(host) || {});
  if (prev.custom === true) {
    syncSiteUi();
    return;
  }
  const nextRules = { ...siteRules };
  if ($('siteGeometry').checked) {
    const rule = copyGeometry(stripGlobalOnly({ ...prev, customGeometry: true }), globalCfg, true);
    nextRules[host] = rule;
    await setSiteRules(nextRules, '已开启：本站 toast 位置与大小独立保存');
  } else {
    const rule = { ...prev };
    delete rule.customGeometry;
    for (const k of GEOMETRY_KEYS) delete rule[k];
    if (Object.keys(rule).length === 0) delete nextRules[host];
    else nextRules[host] = rule;
    await setSiteRules(nextRules, '已关闭：本站使用全局 toast 位置与大小');
  }
  syncSiteUi();
}

async function onClearSiteRate() {
  if (!siteReady || !activeSite || !activeSite.host) return;
  const next = { ...siteRates };
  delete next[activeSite.host];
  try {
    await chrome.storage.local.set({ siteRates: next });
    siteRates = next;
    setStatus('已清除本站记住的锁定倍速', true);
  } catch (e) {
    setStatusError('清除失败', e);
  }
  syncSiteUi();
}

async function switchTab(tab) {
  const next = tab === 'site' ? 'site' : 'global';
  if (next === activeTab) return;
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = 0;
    await save();
  }
  activeTab = next;
  applyFormValues(currentFormSource());
  syncUi();
  syncSiteUi();
}

document.addEventListener('DOMContentLoaded', async () => {
  activeSite = await getActiveSite();
  siteReady = true;
  await load();

  for (const k of FIELDS) {
    const input = $(k);
    if (!input) continue;
    if (input.type === 'checkbox') {
      input.addEventListener('change', () => { syncUi(); save(); });
    } else {
      input.addEventListener('change', () => { syncUi(); save(); });
      input.addEventListener('input', () => { syncUi(); queueSave(450); });
    }
  }

  const siteDisabled = $('siteDisabled');
  if (siteDisabled) siteDisabled.addEventListener('change', onSiteDisabledChange);
  const siteCustom = $('siteCustom');
  if (siteCustom) siteCustom.addEventListener('change', onSiteCustomChange);
  const siteGeometry = $('siteGeometry');
  if (siteGeometry) siteGeometry.addEventListener('change', onSiteGeometryChange);
  const clearRate = $('btnClearSiteRate');
  if (clearRate) clearRate.addEventListener('click', onClearSiteRate);

  const tabGlobal = $('tabGlobal');
  if (tabGlobal) tabGlobal.addEventListener('click', () => switchTab('global'));
  const tabSite = $('tabSite');
  if (tabSite) tabSite.addEventListener('click', () => switchTab('site'));

  const btnDefaults = $('btnDefaults');
  if (btnDefaults) {
    btnDefaults.addEventListener('click', async () => {
      try {
        await chrome.storage.local.set(DEFAULTS);
        await chrome.storage.local.set({ siteRules: {}, siteRates: {} });
        siteRules = {};
        siteRates = {};
        activeTab = 'global';
        await load();
        setStatus('已恢复默认设置（并清空网站独立配置与记忆倍速）', true);
      } catch (e) {
        setStatusError('恢复失败', e);
      }
    });
  }

  const btnEdit = $('btnEditOsd');
  if (btnEdit) {
    btnEdit.addEventListener('click', async () => {
      try {
        if (!chrome.tabs || !chrome.tabs.query || !chrome.tabs.sendMessage) throw new Error('tabs unavailable');
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        const tab = tabs && tabs[0];
        if (!tab || tab.id === undefined) throw new Error('no active tab');
        const resp = await chrome.tabs.sendMessage(tab.id, { type: 'sidebtn:edit-toast', active: true });
        if (!resp || resp.ok !== true) throw new Error('no receiver');
        setStatus('已进入页面拖动预览：拖动 toast / 右下角圆点自由调整宽高，Esc 或「完成」结束', true);
        setTimeout(() => { try { window.close(); } catch (_) {} }, 160);
      } catch (e) {
        setStatus('当前页面不支持页面拖动预览（请在普通网页 / 视频页使用）', false);
      }
    });
  }
});
