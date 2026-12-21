'use strict';

/* ============================================================
   攒股收息 · 前端应用
   ============================================================ */

const STORE_HOLDINGS = 'nova-dividends-holdings-v1';
const STORE_TAX = 'nova-dividends-tax-v1';
const STORE_WALLETS = 'nova-dividends-wallets-v1';

const DEFAULT_TAX = { a: 0.10, hk: 0.20 };
const TAX_OPTIONS = {
  a: [
    { value: 0, label: '持股超过 1 年', short: '超过1年', rateText: '0%', desc: '股息红利所得暂免征收个人所得税（卖出时按先进先出计算持股期限）' },
    { value: 0.10, label: '持股 1 个月至 1 年', short: '1个月-1年', rateText: '10%', desc: '减按 50% 计入应纳税所得额，适用 20% 税率，实际税负 10%' },
    { value: 0.20, label: '持股 1 个月以内', short: '1个月以内', rateText: '20%', desc: '全额计入应纳税所得额，适用 20% 税率' },
  ],
  hk: [
    { value: 0.20, label: '港股通', short: '港股通', rateText: '20%', desc: '内地个人投资者通过港股通取得股息红利，按 20% 代扣个人所得税' },
    { value: 0, label: '香港券商直接持有', short: '直接持有', rateText: '0%', desc: '香港不代扣股息税；内地税务居民的境外所得申报请以当地税务机关口径为准' },
  ],
};

const PALETTE = ['#166bcd', '#e5a438', '#eb775f', '#00a494', '#8a9a5b', '#7b6b9d', '#b48962', '#5f8474'];
const MARKET_LABEL = { SH: '沪市', SZ: '深市', BJ: '北交所', HK: '港股' };
const MARKET_SHORT = { SH: '沪', SZ: '深', BJ: '京', HK: '港' };
const DEMO_HOLDINGS = [
  { code: '600519', shares: 100, cost: 1420 },
  { code: '600036', shares: 2000, cost: 35.2 },
  { code: '000651', shares: 600, cost: 33.8 },
  { code: '00700', shares: 200, cost: 310.5 },
  { code: '00005', shares: 400, cost: 105.2 },
  { code: '00941', shares: 400, cost: 72.3 },
];

const state = {
  page: 'holdings', query: '', marketFilter: 0, sort: '',
  wallets: [],
  activeWalletId: 'all',
  lastWalletId: '',
  stocks: {},
  universe: [],
  universeMap: new Map(),
  universeReady: false,
  universeLoading: false,
  universeError: '',
  meta: null,
  metaError: '',
  expanded: new Set(),
  refreshing: false,
  modal: null,
  ocr: null,
  manualAdded: [],
};

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

/* ============ 平台能力（Web / Android App） ============ */
function isAndroidApp() {
  return /DividendLedgerAndroid/i.test(navigator.userAgent || '');
}
function ocrAvailable() {
  if (isAndroidApp()) return false;
  if (state.meta && state.meta.capabilities && typeof state.meta.capabilities.ocr === 'boolean') {
    return state.meta.capabilities.ocr;
  }
  return true;
}
function syncPlatformClasses() {
  const android = isAndroidApp() || !!(state.meta && state.meta.platform === 'android');
  document.body.classList.toggle('platform-android', android);
  document.body.classList.toggle('no-ocr', !ocrAvailable());
}

/* ============ 基础工具 ============ */
function esc(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function normText(value) {
  return String(value == null ? '' : value).normalize('NFKC').toUpperCase().replace(/\s+/g, '');
}

function marketOf(code) {
  if (/^\d{5}$/.test(code)) return 'HK';
  if (code.startsWith('6') || code.startsWith('5')) return 'SH';
  if (code.startsWith('4') || code.startsWith('8') || code.startsWith('92')) return 'BJ';
  return 'SZ';
}

function isHkCode(code) { return /^\d{5}$/.test(code); }
function curOf(market) { return market === 'HK' ? 'HKD' : 'CNY'; }
function symOf(currency) { return currency === 'HKD' ? 'HK$ ' : '¥ '; }

function fmtNum(value, digits = 2) {
  const n = Number(value);
  if (value == null || !Number.isFinite(n)) return '—';
  return n.toLocaleString('zh-CN', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}
function fmtMoney(value, currency = 'CNY', digits = 2) {
  const n = Number(value);
  if (value == null || !Number.isFinite(n)) return '—';
  return (currency === 'HKD' ? 'HK$ ' : '¥ ') + fmtNum(n, digits);
}
function fmtPrice(value, currency = 'CNY') {
  return fmtMoney(value, currency, currency === 'HKD' ? 3 : 2);
}
function fmtDps(value, currency = 'CNY') {
  const n = Number(value);
  if (value == null || !Number.isFinite(n)) return '—';
  return symOf(currency) + fmtNum(n, 3);
}
function fmtCost(value, currency = 'CNY') {
  const n = Number(value);
  if (value == null || !Number.isFinite(n) || n <= 0) return '';
  return symOf(currency) + fmtNum(n, currency === 'HKD' ? 3 : 2);
}
function fmtPct(value, digits = 2) {
  const n = Number(value);
  if (value == null || !Number.isFinite(n)) return '—';
  return `${n.toFixed(digits)}%`;
}
function fmtMarketValue(value, currency = 'CNY') {
  const n = Number(value);
  if (value == null || !Number.isFinite(n)) return '—';
  const sym = currency === 'HKD' ? 'HK$ ' : '¥ ';
  if (Math.abs(n) >= 10000) return `${sym}${(n / 10000).toFixed(2)} 万`;
  return sym + fmtNum(n, 2);
}
function fmtCompact(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '—';
  if (Math.abs(n) >= 1e8) return `¥ ${(n / 1e8).toFixed(2)} 亿`;
  if (Math.abs(n) >= 1e4) return `¥ ${(n / 1e4).toFixed(2)} 万`;
  return `¥ ${fmtNum(n, 0)}`;
}
function fmtAxis(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1e8) return `${(n / 1e8).toFixed(1)}亿`;
  if (n >= 1e4) return `${(n / 1e4).toFixed(n >= 1e5 ? 0 : 1)}万`;
  return Math.round(n).toLocaleString('zh-CN');
}
function marketBadge(market, short = false) {
  const cls = market === 'HK' ? ' m-hk' : (market === 'BJ' ? ' m-bj' : '');
  return `<span class="market-badge${cls}" title="${esc(MARKET_LABEL[market] || market)}">${esc(short ? (MARKET_SHORT[market] || market) : (MARKET_LABEL[market] || market))}</span>`;
}
function taxOption(type, value) {
  return TAX_OPTIONS[type].find((opt) => Math.abs(opt.value - Number(value)) < 1e-9) || TAX_OPTIONS[type][0];
}
function taxSummaryTextFor(tax) {
  const a = taxOption('a', tax.a);
  const hk = taxOption('hk', tax.hk);
  const hkText = hk.label === '港股通' ? '港股通' : `港股${hk.short}`;
  return `A股 ${a.short} ${a.rateText} · ${hkText} ${hk.rateText}`;
}
function taxSummaryText() {
  const active = activeWallet();
  if (active) return taxSummaryTextFor(active.tax);
  if (!state.wallets.length) return taxSummaryTextFor(DEFAULT_TAX);
  const first = taxSummaryTextFor(state.wallets[0].tax);
  const same = state.wallets.every((w) => taxSummaryTextFor(w.tax) === first);
  return same ? first : `各账户分别计税（${state.wallets.length} 个账户）`;
}

/* ============ 账户（多钱包） ============ */
function genWalletId() {
  return `w_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
function walletById(id) {
  return state.wallets.find((w) => w.id === id) || null;
}
function activeWallet() {
  return state.activeWalletId === 'all' ? null : walletById(state.activeWalletId);
}
function targetWallet() {
  const active = activeWallet();
  if (active) return active;
  return walletById(state.lastWalletId) || state.wallets[0] || null;
}
function viewHoldings() {
  if (state.activeWalletId === 'all') {
    return state.wallets.flatMap((wallet) => wallet.holdings.map((holding) => ({ wallet, holding })));
  }
  const wallet = activeWallet();
  return wallet ? wallet.holdings.map((holding) => ({ wallet, holding })) : [];
}
function allWalletCodes() {
  const codes = [];
  state.wallets.forEach((wallet) => wallet.holdings.forEach((h) => codes.push(h.code)));
  return Array.from(new Set(codes));
}
function normalizeHoldings(raw) {
  if (!Array.isArray(raw)) return [];
  const seen = new Set();
  const out = [];
  raw.forEach((item) => {
    if (!item) return;
    const code = String(item.code || '');
    if (!/^\d{5,6}$/.test(code) || seen.has(code)) return;
    const shares = Math.round(Number(item.shares));
    if (!Number.isFinite(shares) || shares <= 0) return;
    seen.add(code);
    const fee = Number(item.fee);
    out.push({
      code, shares, cost: Number(item.cost) > 0 ? Number(item.cost) : null,
      fee: item.fee != null && item.fee !== '' && Number.isFinite(fee) && fee >= 0 ? fee : null,
    });
  });
  return out;
}
function normalizeTax(raw, fallback = DEFAULT_TAX) {
  const base = fallback || DEFAULT_TAX;
  const a = Number(raw && raw.a);
  const hk = Number(raw && raw.hk);
  return {
    a: TAX_OPTIONS.a.some((opt) => Math.abs(opt.value - a) < 1e-9) ? a : base.a,
    hk: TAX_OPTIONS.hk.some((opt) => Math.abs(opt.value - hk) < 1e-9) ? hk : base.hk,
  };
}
function universeLookup(code) {
  return state.universeMap.get(code) || null;
}
function stockNameFallback(code) {
  const entry = state.stocks[code];
  if (entry && entry.status === 'ok') return entry.data.name;
  const uni = universeLookup(code);
  if (uni) return uni.name;
  return code;
}

/* ============ 本地存储 ============ */
function loadLocal() {
  state.wallets = [];
  state.activeWalletId = 'all';
  state.lastWalletId = '';
  let loaded = false;
  try {
    const raw = JSON.parse(localStorage.getItem(STORE_WALLETS) || 'null');
    if (raw && Array.isArray(raw.wallets) && raw.wallets.length) {
      const seen = new Set();
      raw.wallets.forEach((item) => {
        if (!item) return;
        let id = String(item.id || '');
        if (!id || seen.has(id)) id = genWalletId();
        seen.add(id);
        const name = String(item.name || '').trim().slice(0, 24) || `账户 ${state.wallets.length + 1}`;
        state.wallets.push({
          id,
          name,
          holdings: normalizeHoldings(item.holdings),
          tax: normalizeTax(item.tax),
        });
      });
      if (state.wallets.length) {
        loaded = true;
        const activeId = String(raw.activeId || '');
        state.activeWalletId = activeId === 'all' || state.wallets.some((w) => w.id === activeId) ? activeId : 'all';
      }
    }
  } catch (err) { /* 回退到旧版数据 */ }
  if (!loaded) {
    // 兼容旧版单钱包数据：迁入默认账户，旧键保留不删除
    let holdings = [];
    try { holdings = normalizeHoldings(JSON.parse(localStorage.getItem(STORE_HOLDINGS) || '[]')); } catch (err) { holdings = []; }
    let tax = { ...DEFAULT_TAX };
    try {
      const legacyTax = JSON.parse(localStorage.getItem(STORE_TAX) || 'null');
      if (legacyTax) tax = normalizeTax(legacyTax);
    } catch (err) { /* 使用默认税率 */ }
    state.wallets = [{ id: 'w_default', name: '默认账户', holdings, tax }];
    state.activeWalletId = 'all';
    saveWallets();
  }
}
function saveWallets() {
  try {
    localStorage.setItem(STORE_WALLETS, JSON.stringify({
      version: 1,
      activeId: state.activeWalletId,
      wallets: state.wallets,
    }));
  } catch (err) { /* ignore */ }
}
/* ============ API ============ */
import {api} from './market.js';
import {portfolio,paintReport,reportUrl,downloadReport} from './report.js';

function toast(message, type = '') {
  const root = $('#toastRoot');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `toast${type ? ' ' + type : ''}`;
  const icon = type === 'error' ? 'i-alert' : 'i-check';
  el.innerHTML = `<svg class="icon"><use href="#${icon}"></use></svg><span>${esc(message)}</span>`;
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  setTimeout(() => {
    el.classList.remove('show');
    setTimeout(() => el.remove(), 260);
  }, 3200);
}

/* ============ 数据加载 ============ */
async function loadMeta(refresh = false) {
  try {
    const data = await api(`/api/meta${refresh ? '?refresh=1' : ''}`);
    state.meta = data;
    state.metaError = '';
  } catch (err) {
    state.metaError = err.message;
  }
  syncPlatformClasses();
  renderHeader();
}

async function loadUniverse() {
  if (state.universeLoading) return;
  state.universeLoading = true;
  state.universeError = '';
  try {
    const data = await api('/api/universe');
    applyUniverse(data.list || []);
  } catch (err) {
    if (!state.universe.length) {
      state.universeError = err.message;
      toast(`股票列表加载失败：${err.message}`, 'error');
    }
  } finally {
    state.universeLoading = false;
  }
}

function applyUniverse(list) {
  state.universe = list;
  state.universeMap = new Map(list.map((item) => [item.code, item]));
  state.universeReady = list.length > 0;
  renderHeader();
  refreshOpenPicker();
}

function refreshOpenPicker() {
  // 若当前正打开着选择器菜单，列表到位后重新计算候选
  const active = document.activeElement;
  if (active && active.classList && active.classList.contains('picker-input')) {
    active.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

async function loadStocks(codes, { refresh = false } = {}) {
  const unique = Array.from(new Set(codes));
  const todo = unique.filter((code) => refresh || !state.stocks[code] || state.stocks[code].status === 'error');
  if (!todo.length) { render(); return; }
  todo.forEach((code) => { state.stocks[code] = { status: 'loading' }; });
  render();
  await Promise.all(todo.map(async (code) => {
    try {
      const data = await api(`/api/stock?code=${encodeURIComponent(code)}${refresh ? '&refresh=1' : ''}`);
      state.stocks[code] = { status: 'ok', data };
    } catch (err) {
      state.stocks[code] = { status: 'error', error: err.message };
    }
  }));
  render();
}

/* ============ 组合计算（含红利税与汇率折算） ============ */
function calcPortfolio() {
  const fxHkd = Number(state.meta && state.meta.fx && state.meta.fx.HKDCNY) || 0.9;
  const fxFallback = !state.meta || !state.meta.fx || !!state.meta.fx.fallback;
  const fxUpdatedAt = state.meta && state.meta.fx ? state.meta.fx.updatedAt : null;
  const currentYear = Number(((state.meta && state.meta.asOf) || new Date().toISOString()).slice(0, 4));
  const years = [currentYear - 4, currentYear - 3, currentYear - 2, currentYear - 1, currentYear];
  const viewAll = state.activeWalletId === 'all';
  const walletsInView = viewAll ? state.wallets : (activeWallet() ? [activeWallet()] : []);
  const pairs = [];
  walletsInView.forEach((wallet) => {
    wallet.holdings.forEach((holding) => pairs.push({ wallet, holding }));
  });

  const rows = pairs.map(({ wallet, holding }, index) => {
    const code = holding.code;
    const entry = state.stocks[code];
    const status = entry ? entry.status : 'idle';
    const data = status === 'ok' ? entry.data : null;
    const market = data ? data.market : marketOf(code);
    const hk = market === 'HK';
    const currency = hk ? 'HKD' : 'CNY';
    const fx = hk ? fxHkd : 1;
    const uni = universeLookup(code);
    const isFund = data ? !!data.isFund : !!(uni && (uni.isFund || uni.type === 'ETF' || uni.type === 'LOF'));
    const fundType = data
      ? (data.fundType || (isFund ? 'ETF' : null))
      : ((uni && (uni.type || (uni.isFund ? 'ETF' : null))) || (isFund ? 'ETF' : null));
    // A 股基金/ETF 分红对个人投资者暂不征收个人所得税；港股 ETF 仍按港股渠道口径
    const taxRate = hk ? Number(wallet.tax.hk) : (isFund ? 0 : Number(wallet.tax.a));
    const shares = Math.max(0, Number(holding.shares) || 0);
    const cost = Number(holding.cost) > 0 ? Number(holding.cost) : null;
    const name = data ? data.name : (uni ? uni.name : code);
    const price = data ? data.price : null;
    const dps = data ? Number(data.ttmDps) || 0 : 0;
    const grossNative = shares * dps;
    const netNative = grossNative * (1 - taxRate);
    const taxNative = grossNative * taxRate;
    const grossCny = grossNative * fx;
    const netCny = netNative * fx;
    const taxCny = taxNative * fx;
    const mvNative = price != null ? shares * price : null;
    const mvCny = mvNative != null ? mvNative * fx : null;
    const netYield = price ? (dps * (1 - taxRate) / price) * 100 : null;
    const grossYield = price ? (dps / price) * 100 : null;
    const costYieldNet = cost ? (dps * (1 - taxRate) / cost) * 100 : null;
    // 基金 / ETF 持有费（年化 %）：手动填写优先，否则用后端自动抓取的费率
    const autoFee = data && data.fee ? data.fee : null;
    const autoFeeTotal = autoFee && Number.isFinite(Number(autoFee.total)) ? Number(autoFee.total) : null;
    const manualFeeRaw = holding.fee;
    const hasManualFee = manualFeeRaw != null && manualFeeRaw !== '' && Number.isFinite(Number(manualFeeRaw)) && Number(manualFeeRaw) >= 0;
    const feeRate = isFund ? (hasManualFee ? Number(manualFeeRaw) : autoFeeTotal) : null;
    const feeSource = feeRate != null ? (hasManualFee ? 'manual' : 'auto') : null;
    const annualFeeNative = isFund && feeRate != null && mvNative != null ? mvNative * feeRate / 100 : null;
    const netAfterFeeNative = annualFeeNative != null ? netNative - annualFeeNative : null;
    const netAfterFeeYield = netAfterFeeNative != null && price ? (netAfterFeeNative / (shares * price)) * 100 : null;
    const annualMap = {};
    if (data && Array.isArray(data.annual)) data.annual.forEach((item) => { annualMap[item.year] = item.dps; });
    return {
      key: `${wallet.id}:${code}`, walletId: wallet.id, walletName: wallet.name,
      holding, index, code, status, error: entry && entry.error, data, name, market, hk, isFund, fundType, currency, fx, taxRate,
      pe: data ? data.pe : null, pb: data ? data.pb : null, percentiles: data ? data.percentiles : null,
      shares, cost, price, changePct: data ? data.changePct : null, dps, grossNative, netNative, taxNative,
      grossCny, netCny, taxCny, mvNative, mvCny, netYield, grossYield, costYieldNet, annualMap,
      feeRate, feeSource, feeDetail: autoFee, hasManualFee, annualFeeNative, netAfterFeeNative,
      netAfterFeeCny: netAfterFeeNative != null ? netAfterFeeNative * fx : null, netAfterFeeYield,
    };
  });

  const okRows = rows.filter((r) => r.status === 'ok');
  const totals = {
    grossCny: 0, taxCny: 0, netCny: 0, mvCny: 0, hasMv: false, feeCny: 0, netAfterFeeCny: 0,
    grossNativeByCur: { CNY: 0, HKD: 0 }, netNativeByCur: { CNY: 0, HKD: 0 }, taxNativeByCur: { CNY: 0, HKD: 0 },
  };
  okRows.forEach((r) => {
    totals.grossCny += r.grossCny;
    totals.taxCny += r.taxCny;
    totals.netCny += r.netCny;
    totals.grossNativeByCur[r.currency] += r.grossNative;
    totals.netNativeByCur[r.currency] += r.netNative;
    totals.taxNativeByCur[r.currency] += r.taxNative;
    if (r.mvCny != null) { totals.mvCny += r.mvCny; totals.hasMv = true; }
    if (r.annualFeeNative != null) totals.feeCny += r.annualFeeNative * r.fx;
    totals.netAfterFeeCny += (r.netAfterFeeNative != null ? r.netAfterFeeNative : r.netNative) * r.fx;
  });
  totals.netYield = totals.hasMv && totals.mvCny > 0 ? (totals.netCny / totals.mvCny) * 100 : null;
  totals.grossYield = totals.hasMv && totals.mvCny > 0 ? (totals.grossCny / totals.mvCny) * 100 : null;
  totals.netAfterFeeYield = totals.hasMv && totals.mvCny > 0 ? (totals.netAfterFeeCny / totals.mvCny) * 100 : null;
  totals.fundFeeCount = okRows.filter((r) => r.feeRate != null).length;
  totals.monthlyNet = totals.netCny / 12;
  totals.effectiveTaxRate = totals.grossCny > 0 ? (totals.taxCny / totals.grossCny) * 100 : null;
  totals.aCount = rows.filter((r) => r.market !== 'HK').length;
  totals.hkCount = rows.filter((r) => r.market === 'HK').length;
  totals.pending = rows.some((r) => r.status === 'loading' || r.status === 'idle');
  totals.errorCount = rows.filter((r) => r.status === 'error').length;

  const walletStats = walletsInView.map((wallet) => {
    const wRows = rows.filter((r) => r.walletId === wallet.id);
    const ok = wRows.filter((r) => r.status === 'ok');
    const stat = { id: wallet.id, name: wallet.name, count: wallet.holdings.length, okCount: ok.length, netCny: 0, grossCny: 0, taxCny: 0, mvCny: 0, hasMv: false, netYield: null, pending: false, errorCount: 0 };
    ok.forEach((r) => {
      stat.netCny += r.netCny;
      stat.grossCny += r.grossCny;
      stat.taxCny += r.taxCny;
      if (r.mvCny != null) { stat.mvCny += r.mvCny; stat.hasMv = true; }
    });
    stat.netYield = stat.hasMv && stat.mvCny > 0 ? (stat.netCny / stat.mvCny) * 100 : null;
    stat.pending = wRows.some((r) => r.status === 'loading' || r.status === 'idle');
    stat.errorCount = wRows.filter((r) => r.status === 'error').length;
    return stat;
  });
  const walletGroups = walletsInView.map((wallet) => ({
    wallet,
    rows: rows.filter((r) => r.walletId === wallet.id),
    stat: walletStats.find((s) => s.id === wallet.id),
  }));

  const yearTotals = years.map((year) => {
    let value = 0;
    okRows.forEach((r) => {
      const dps = Number(r.annualMap[year] || 0);
      value += r.shares * dps * r.fx * (1 - r.taxRate);
    });
    return { year, value, current: year === currentYear };
  });

  return {
    rows, okRows, totals, walletStats, walletGroups, yearTotals,
    fxHkd, fxFallback, fxUpdatedAt, currentYear, viewAll, activeWallet: activeWallet(),
  };
}

/* ============ 渲染：顶栏 / 页面切换 ============ */
function renderHeader() {
  const dateEl = $('#dataDate');
  const pill = $('#dataPill');
  const actions = $('#headerActions');
  if (!dateEl || !pill || !actions) return;
  if (state.meta) {
    pill.classList.remove('warn');
    dateEl.textContent = `数据更新 · ${state.meta.asOf}`;
  } else if (state.metaError) {
    pill.classList.add('warn');
    dateEl.textContent = '数据源未连接';
  } else {
    dateEl.textContent = '正在连接数据';
  }
  actions.hidden = viewHoldings().length === 0;

  const btn = $('#refreshBtn');
  if (btn) btn.classList.toggle('spinning', state.refreshing);
}

const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const pct = (v) => v == null ? '—' : fmtPct(v);
const scopeName = () => activeWallet()?.name ?? '全部账户';

function renderWalletBar() {
  const bar = $('#walletBar');
  const wallets = [{id:'all', name:'全部账户'}, ...state.wallets];
  const oldScroll = $('.wallet-tabs',bar)?.scrollLeft;
  bar.hidden = false;
  bar.innerHTML = `<div class="wallet-tabs" role="tablist" aria-label="账户切换">${wallets.map(w=>{
    const selected=w.id===state.activeWalletId;
    return `<button class="wallet-tab${selected?' active':''}" data-action="select-wallet" data-id="${esc(w.id)}" role="tab" aria-selected="${selected}" title="${esc(w.name)}">
      <strong>${esc(w.name)}</strong><small>${w.id==='all'?state.wallets.reduce((n,a)=>n+a.holdings.length,0):w.holdings.length}</small></button>`;
  }).join('')}</div>
  <button class="wallet-manage" data-action="open-wallets" title="新建、重命名或删除账户">${icon('wallet')}管理账户</button>`;
  const tabs=$('.wallet-tabs',bar);
  const tab=$('.active',tabs);
  tabs.scrollLeft=oldScroll;
  const box=tabs.getBoundingClientRect(), selected=tab.getBoundingClientRect();
  if(selected.left<box.left) tabs.scrollLeft+=selected.left-box.left;
  if(selected.right>box.right) tabs.scrollLeft+=selected.right-box.right;
}

function renderEmptyHint() {
  const hint = $('#emptyWalletHint');
  hint.hidden = false;
  hint.innerHTML = `${icon('wallet')}<span>新增持仓将存入 <b>${esc(targetWallet().name)}</b></span>
    <button class="link-btn" data-action="import-data">从备份恢复</button>`;
}

function render() {
  renderHeader();
  renderWalletBar();
  const empty=$('#emptyView'), dash=$('#dashboardView');
  const populated=viewHoldings().length>0;
  empty.hidden=populated;
  dash.hidden=!populated;
  $$('.nav-main button').forEach(b=>{
    const selected=b.dataset.action===state.page;
    b.classList.toggle('here',selected);
    if(selected) b.setAttribute('aria-current','page'); else b.removeAttribute('aria-current');
  });
  if (!populated) {
    dash.innerHTML='';
    $('.welcome h1').textContent=state.page==='analysis'?'还没有可分析的持仓':'我的年度股息';
    renderEmptyHint();
    return;
  }
  const searching=document.activeElement.id==='holdingQuery';
  const ctx=calcPortfolio();
  const analysis=state.page==='analysis';
  dash.innerHTML='<div id="summary">'+buildOverview(ctx)+'</div>'+(analysis?buildAnalysis(ctx):buildLedger());
  if(!analysis) renderPositions(ctx);
  if(searching && !analysis) $('#holdingQuery').focus({preventScroll:true});
  if(state.modal?.type==='share') drawPreview();
}

function buildOverview(ctx) {
  const t=ctx.totals, ready=ctx.okRows.length>0;
  const errors=ctx.rows.filter(r=>r.status==='error');
  const money=n=>ready?fmtMoney(n):'—';
  const title=t.pending?'正在更新股息…':'预计年度股息';
  const stat=(symbol,label,value,sub)=>`<div class="number-stat"><span>${icon(symbol)}${label}</span><strong>${value}</strong><small>${sub}</small></div>`;
  return `<section class="overview" aria-label="年度股息汇总">
    <div class="income landscape">
      <div class="income-top">${title} <span>税后 · 人民币</span></div>
      <div class="income-value"><small>¥</small>${ready?fmtNum(t.netCny):'—'}</div>
      <div class="income-split"><span>税前 ${money(t.grossCny)}</span><i></i><span>红利税 ${money(t.taxCny)}</span></div>
      <button class="tax-edit" data-action="open-tax" title="${esc(taxSummaryText())}">${icon('percent')} 税率设置 · 综合税负 ${pct(t.effectiveTaxRate)} ${icon('edit')}</button>
    </div>
    <div class="numbers">
      <div class="number-grid">
        ${stat('wallet','持仓总市值',t.hasMv?fmtCompact(t.mvCny):'—',`A 股 ${t.aCount} · 港股 ${t.hkCount}`)}
        ${stat('chart','税后股息率',pct(t.netYield),'税前 '+pct(t.grossYield))}
        ${stat('cash','月均股息',money(t.monthlyNet),'税后股息 ÷ 12')}
      </div>
      <div class="number-bottom">
        <span>${t.hkCount?`1 HKD ≈ ¥ ${ctx.fxHkd.toFixed(4)}${ctx.fxFallback?'（参考）':''}`:'按近 12 个月已实施分红估算'}</span>
        <button class="link-btn" data-action="${state.page==='analysis'?'holdings':'analysis'}">${state.page==='analysis'?'查看持仓':'查看持仓分析'} <b>→</b></button>
      </div>
    </div>
  </section>
  ${t.fundFeeCount?`<div class="fee-strip"><span>年度基金持有费 <b>${money(t.feeCny)}</b></span><span>扣费后股息 <b>${money(t.netAfterFeeCny)}</b></span><span>扣费后股息率 <b>${pct(t.netAfterFeeYield)}</b></span></div>`:''}
  ${errors.length?`<div class="advisory">${icon('alert')}<span>${errors.map(r=>esc(r.name)).join('、')} 暂未获取数据，未计入汇总。可在持仓明细中重试。</span></div>`:''}`;
}

const sortKeys={mvCny:'持仓市值',netYield:'税后股息率',netCny:'税后股息',shares:'持股数'};
function buildLedger() {
  return `<section class="card ledger">
    <div class="ledger-controls">
      <h2>持仓明细 <small id="matchCount"></small></h2>
      <div class="segments">${['全部','A 股','港股','基金'].map((label,i)=>`<button data-action="filter" data-index="${i}" aria-pressed="${state.marketFilter===i}">${label}</button>`).join('')}</div>
      <label class="holding-search">${icon('search')}<input type="search" id="holdingQuery" value="${esc(state.query)}" placeholder="搜索名称或代码" aria-label="搜索持仓"></label>
      <label class="sort-control">${icon('sort')}<select id="sortHoldings" aria-label="持仓排序">
        <option value="">默认排序</option>
        ${Object.entries(sortKeys).flatMap(([key,label])=>['desc','asc'].map(dir=>`<option value="${key}-${dir}" ${state.sort===key+'-'+dir?'selected':''}>${label} ${dir==='desc'?'↓':'↑'}</option>`)).join('')}
      </select></label>
    </div>
    <div id="filterScope" hidden>仅筛选下方明细，汇总和分享仍按所选账户计算。<button class="link-btn" data-action="reset-filter">清除筛选</button></div>
    <div class="ht-head"><div>股票 / 基金</div><div>持股数</div><div>现价 / 成本</div><div>持仓市值</div><div>每股分红</div><div>税后股息率</div><div>年度股息（税后）</div><div>操作</div></div>
    <div id="holdingsList" class="holdings-list"></div>
    <div class="edit-note">${icon('edit')} 点击股数、成本或市值即可修改。修改市值（万）会按现价换算成整数股。</div>
  </section>`;
}

function renderPositions(ctx) {
  const [field,dir]=state.sort.split('-');
  const query=normText(state.query);
  let count=0;
  const blocks=ctx.walletGroups.map(group=>{
    const rows=group.rows.filter(r=>{
      const match=[true,!r.hk,r.hk,r.isFund][state.marketFilter];
      return match && (normText(r.name).includes(query)||r.code.includes(query));
    });
    if(!rows.length) return '';
    count+=rows.length;
    if(field) rows.sort((a,b)=>{
      if(a[field]==null||b[field]==null) return Number(a[field]==null)-Number(b[field]==null);
      return (a[field]-b[field])*(dir==='desc'?-1:1);
    });
    const label=ctx.viewAll&&state.wallets.length>1?buildWalletGroupHeadHtml(group):'';
    return label+rows.map(r=>buildHoldingRow(r)+(r.status==='ok'&&state.expanded.has(r.key)?buildDetailHtml(r,ctx):'')).join('');
  });
  $('#matchCount').textContent=count;
  $('#filterScope').hidden=!query && !state.marketFilter;
  $('#holdingsList').innerHTML=count?blocks.join(''):'<div class="nothing">没有匹配的持仓</div>';
}

function resetFilter(){
  state.query='';
  state.marketFilter=0;
}

function rowActions(r) {
  const open=state.expanded.has(r.key);
  return `<div class="c-act">
    ${r.status==='ok'?`<button class="row-toggle" data-action="toggle-detail" data-key="${esc(r.key)}" aria-expanded="${open}" aria-label="${esc(r.name)} 分红明细">${open?'收起':'详情'}${icon('chevron')}</button>`:''}
    <button class="row-move" data-action="move" data-wallet="${esc(r.walletId)}" data-code="${r.code}" title="移动到账户" aria-label="移动 ${esc(r.name)} 到其他账户">${icon('move')}移动</button>
    <button class="icon-btn danger" data-action="remove-holding" data-wallet="${esc(r.walletId)}" data-code="${r.code}" title="移除持仓" aria-label="移除 ${esc(r.name)}">${icon('trash')}</button>
  </div>`;
}

function buildWalletGroupHeadHtml(group) {
  const stat = group.stat || { netCny: 0, mvCny: 0, hasMv: false, pending: false, okCount: 0 };
  const statText = stat.pending && stat.okCount === 0
    ? '加载中…'
    : `账户税后股息 ${fmtMoney(stat.netCny, 'CNY')}${stat.hasMv ? ` · 市值 ${fmtCompact(stat.mvCny)}` : ''}`;
  return `<div class="wallet-group-head" data-wallet="${esc(group.wallet.id)}">
    <div class="wallet-group-name">
      <span class="wallet-avatar">${esc((group.wallet.name || '账').slice(0, 1))}</span>
      <strong>${esc(group.wallet.name)}</strong>
      <span class="wallet-group-count">${group.rows.length} 条持仓</span>
    </div>
    <div class="wallet-group-stat">${esc(statText)}</div>
  </div>`;
}

function buildWalletOverviewHtml(ctx) {
  const totalNet = ctx.totals.netCny;
  const cards = ctx.walletStats.map((s, i) => {
    const color = PALETTE[i % PALETTE.length];
    const share = totalNet > 0 ? (s.netCny / totalNet) * 100 : 0;
    const yieldText = s.netYield == null ? '—' : `${s.netYield.toFixed(2)}%`;
    return `<button type="button" class="wallet-card" data-action="select-wallet" data-id="${esc(s.id)}" title="查看「${esc(s.name)}」明细">
      <div class="wallet-card-top">
        <span class="wallet-avatar" style="background:${color}22;color:${color}">${esc((s.name || '账').slice(0, 1))}</span>
        <span class="wallet-card-name">${esc(s.name)}</span>
        <span class="wallet-card-count">${s.count} 条持仓</span>
      </div>
      <div class="wallet-card-amount">${fmtMoney(s.netCny, 'CNY')}<small>/ 年 · 税后</small></div>
      <div class="wallet-card-meta"><span>市值 ${s.hasMv ? fmtCompact(s.mvCny) : '—'}</span><span>股息率 ${yieldText}</span></div>
      <div class="wallet-card-bar">
        <div class="wallet-card-track"><div class="wallet-card-fill" style="width:${share.toFixed(1)}%;background:${color}"></div></div>
        <span>${share.toFixed(1)}%</span>
      </div>
    </button>`;
  }).join('');
  return `<section class="card panel wallet-overview" aria-label="账户总览">
    <div class="panel-head">
      <div>
        <h2 class="panel-title">账户总览</h2>
        <p class="panel-sub">${state.wallets.length} 个账户的持仓与税后年度股息 · 点击卡片查看单个账户</p>
      </div>
      <button class="btn btn-ghost btn-sm" type="button" data-action="open-wallets"><svg class="icon"><use href="#i-wallet"></use></svg><span>管理账户</span></button>
    </div>
    <div class="wallet-cards">${cards}</div>
  </section>`;
}

function buildHoldingRow(r) {
  const cur = r.currency;
  const avatar = `<span style="--stock:${PALETTE[r.index%PALETTE.length]}" class="stock-avatar${r.hk ? ' hk' : ''}" aria-hidden="true">${esc((r.name || r.code).replace(/^\*?ST/, '').slice(0, 1) || '股')}</span>`;
  const hasFee = r.feeRate != null;
  const feeSourceText = r.hasManualFee ? '手动填写' : (feeBreakdownText(r.feeDetail) ? `自动：${feeBreakdownText(r.feeDetail)}` : '自动获取');
  const feeTag = r.isFund && hasFee
    ? `<div class="stock-fee"><span class="fee-tag" title="${esc(`持有年化费率 ${r.feeRate.toFixed(2)}%（${feeSourceText}）`)}">持有费率 ${r.feeRate.toFixed(2)}%/年</span></div>`
    : '';
  const nameHtml = `<div class="stock-meta"><div class="stock-name-line"><span class="stock-name" title="${esc(r.name)}">${esc(r.name)}</span></div><div class="stock-sub">${esc(r.code)} · ${esc(MARKET_LABEL[r.market] || r.market)}${r.isFund ? `<span class="fund-tag">${esc(r.fundType || 'ETF')}</span>` : ''}</div>${feeTag}</div>`;

  if (r.status === 'error') {
    return `<div class="ht-row row-error" data-code="${r.code}" data-wallet="${esc(r.walletId)}" style="grid-template-columns:minmax(0,1fr) auto">
      <div class="c-stock">${avatar}${nameHtml}</div>
      <button class="btn btn-sm btn-ghost" type="button" data-action="retry-stock" data-code="${r.code}"><svg class="icon"><use href="#i-refresh"></use></svg>重试</button>
      ${rowActions(r)}<div class="row-error-note"><span><svg class="icon" style="width:14px;height:14px;vertical-align:-2px;margin-right:4px"><use href="#i-alert"></use></svg>${esc(r.error || '数据获取失败，请稍后重试')}</span></div>
    </div>`;
  }
  if (r.status !== 'ok') {
    return `<div class="ht-row row-loading" data-code="${r.code}" data-wallet="${esc(r.walletId)}">
      <div class="c-stock">${avatar}${nameHtml}</div>
      <div class="c-shares"><div class="skel" style="height:30px;border-radius:9px"></div></div>
      <div class="c-price"><div class="skel" style="width:80%"></div></div>
      <div class="c-mv"><div class="skel" style="width:76%;margin-left:auto"></div></div>
      <div class="c-dps"><div class="skel" style="width:78%"></div></div>
      <div class="c-yield"><div class="skel" style="width:46px;height:24px;border-radius:8px"></div></div>
      <div class="c-annual"><div class="skel" style="width:82%;height:18px;margin-left:auto"></div></div>
      ${rowActions(r)}
    </div>`;
  }

  const open = state.expanded.has(r.key);
  const priceStr = r.price != null ? fmtPrice(r.price, cur) : '—';
  const costStr = r.cost ? `成本 ${fmtCost(r.cost, cur)}` : '未填成本';
  const costField = `<div class="val-sub cost-edit" title="${esc(costStr)} · 可直接修改成本价"><span class="cost-cur">${r.hk ? 'HK$' : '¥'}</span><input class="cost-input" type="number" min="0" step="0.001" inputmode="decimal" value="${r.cost != null ? esc(String(r.cost)) : ''}" placeholder="未填" data-field="cost" data-code="${r.code}" data-wallet="${esc(r.walletId)}" aria-label="${esc(r.name)} 成本价"></div>`;
  const mvSub = r.hk && r.mvCny != null ? `≈ ${fmtMarketValue(r.mvCny, 'CNY')}` : '';
  const canEditMv = r.mvNative != null && r.price != null && r.price > 0;
  const mvWan = canEditMv ? String(Number((r.mvNative / 10000).toFixed(4))) : '';
  const mvMain = canEditMv
    ? `<div class="mv-edit" title="当前市值 ${esc(fmtMoney(r.mvNative, cur))} · 修改后按现价 ${esc(fmtPrice(r.price, cur))} 折算持股数（取整到股）"><span class="mv-cur">${r.hk ? 'HK$' : '¥'}</span><input class="mv-input" type="number" min="0.0001" step="0.0001" inputmode="decimal" value="${esc(mvWan)}" data-field="mv" data-code="${r.code}" data-wallet="${esc(r.walletId)}" aria-label="${esc(r.name)} 持仓市值（万）"><span class="mv-unit">万</span></div>`
    : `<div class="val-main">${esc(r.mvNative != null ? fmtMarketValue(r.mvNative, cur) : '—')}</div>`;
  const dpsStr = r.dps > 0 ? fmtDps(r.dps, cur) : '—';
  const dpsSub = r.dps > 0 ? `近 12 个月 · ${r.data.ttmEvents.length} 次` : '近 12 个月无分红';
  const yieldStr = r.dps > 0 && r.netYield != null ? `${r.netYield.toFixed(2)}%` : '—';
  const feeYieldText = r.netAfterFeeYield == null ? '—' : `${r.netAfterFeeYield.toFixed(2)}%`;
  const yieldSub = hasFee && r.dps > 0 ? `扣费后 ${feeYieldText}` : '税后股息率';
  const yieldTitle = hasFee && r.dps > 0
    ? `税后股息率 ${yieldStr} · 扣费后（扣除年化 ${r.feeRate.toFixed(2)}% 持有费）${feeYieldText}`
    : '税后股息率';
  const ratePct = `${Math.round(r.taxRate * 100)}%`;
  const annualSub = r.dps <= 0
    ? `暂无现金分红${hasFee && r.annualFeeNative != null ? ` · 年费 −${fmtMoney(r.annualFeeNative, cur)}` : ''}`
    : `${r.hk
      ? `折合 ¥ ${fmtNum(r.netCny, 2)} · 税 ${ratePct}`
      : (r.taxRate > 0 ? `税前 ${fmtMoney(r.grossNative, 'CNY')} · 税 ${ratePct}` : (r.isFund ? '基金分红暂免个税' : '适用 0% 税率'))}${hasFee && r.netAfterFeeNative != null ? ` · 扣费后 ${fmtMoney(r.netAfterFeeNative, cur)}` : ''}`;

  return `<div class="ht-row${open ? ' is-open' : ''}" data-code="${r.code}" data-wallet="${esc(r.walletId)}">
    <div class="c-stock">${avatar}${nameHtml}</div>
    <div class="c-shares"><span class="cell-label">持股</span><div class="shares-wrap"><input class="shares-input" type="number" min="1" step="1" inputmode="numeric" value="${r.shares}" data-field="shares" data-code="${r.code}" data-wallet="${esc(r.walletId)}" aria-label="${esc(r.name)} 持股数量"><span class="shares-unit">股</span></div></div>
    <div class="c-price"><span class="cell-label">现价 / 成本</span><div><div class="val-main">${priceStr}</div>${costField}</div></div>
    <div class="c-mv"><span class="cell-label">持仓市值</span><div class="mv-cell">${mvMain}${mvSub ? `<div class="val-sub" title="${esc(fmtMoney(r.mvCny, 'CNY'))}">${esc(mvSub)}</div>` : ''}</div></div>
    <div class="c-dps"><span class="cell-label">每股分红</span><div><div class="val-main">${dpsStr}</div><div class="val-sub">${dpsSub}</div></div></div>
    <div class="c-yield"><span class="cell-label">税后股息率</span><span class="pill-yield${r.dps > 0 ? '' : ' muted'}" title="${esc(yieldTitle)}">${yieldStr}</span>${hasFee?`<div class="val-sub">${esc(yieldSub)}</div>`:''}</div>
    <div class="c-annual"><span class="cell-label">税后股息</span><div class="val-main" title="${esc(fmtMoney(r.netNative, cur))}">${fmtMoney(r.netNative, cur)}</div><div class="val-sub">${esc(annualSub)}</div></div>
    ${rowActions(r)}
  </div>`;
}

function pctCell(value) {
  if (value == null || !Number.isFinite(Number(value))) return '<span class="pct-cell is-empty">—</span>';
  const n = Math.max(0, Math.min(100, Number(value)));
  const cls = n >= 80 ? 'is-high' : (n <= 20 ? 'is-low' : 'is-mid');
  return `<span class="pct-cell ${cls}" title="当前值位于历史 ${n.toFixed(1)}% 分位"><span class="pct-bar"><i style="width:${Math.max(2, n)}%"></i></span><b>${n.toFixed(1)}%</b></span>`;
}

function buildPercentileHtml(r) {
  const pct = r.percentiles || (r.data && r.data.percentiles);
  const cur = (pct && pct.current) || {};
  const windows = (pct && pct.windows) || {};
  const periods = [['1y', '近1年'], ['3y', '近3年'], ['5y', '近5年'], ['10y', '近10年']];
  const divYield = cur.divYield != null ? `${(Number(cur.divYield) * 100).toFixed(2)}%` : '—';
  const rows = [
    { key: 'divYield', label: '股息率', current: divYield },
    { key: 'pe', label: 'PE', current: cur.pe != null ? Number(cur.pe).toFixed(2) : '—' },
    { key: 'pb', label: 'PB', current: cur.pb != null ? Number(cur.pb).toFixed(2) : '—' },
    { key: 'price', label: '价格', current: cur.price != null ? fmtPrice(cur.price, r.currency) : '—' },
  ];
  const sourceNote = r.isFund
    ? '基金 / ETF 不适用个股 PE/PB，以股息率分位与价格分位作参考。'
    : (r.hk ? '港股 PE/PB 按财报 EPS_TTM 与 BPS 近似估算。' : 'A 股 PE/PB 来自东方财富每日估值。');
  return `<div class="pct-block">
    <div class="detail-title">历史分位 <span class="tag">1 / 3 / 5 / 10 年</span></div>
    <div class="pct-table" role="table" aria-label="历史分位指标">
      <div class="pct-row pct-head" role="row">
        <span>指标</span><span>当前</span>${periods.map((p) => `<span>${p[1]}</span>`).join('')}
      </div>
      ${rows.map((row) => `<div class="pct-row" role="row">
        <span class="pct-name">${row.label}</span>
        <span class="pct-current">${row.current}</span>
        ${periods.map(([key]) => pctCell(windows[key] ? windows[key][row.key] : null)).join('')}
      </div>`).join('')}
    </div>
    <p class="detail-note">分位值 = 当前值在历史区间内的百分位（0% 最低，100% 最高）：股息率分位越高代表历史股息率越高，PE / PB 分位越低代表历史估值越低。${sourceNote} 历史不足 10 年时按可得数据计算。</p>
  </div>`;
}

function feeBreakdownText(fee) {
  if (!fee) return '';
  const parts = [];
  if (fee.management != null) parts.push(`管理费 ${Number(fee.management).toFixed(2)}%`);
  if (fee.custody != null) parts.push(`托管费 ${Number(fee.custody).toFixed(2)}%`);
  if (fee.salesService != null && Number(fee.salesService) > 0) parts.push(`销售服务费 ${Number(fee.salesService).toFixed(2)}%`);
  return parts.join(' + ');
}

function buildFeeEditorHtml(r) {
  const auto = r.feeDetail;
  const autoTotal = auto && Number.isFinite(Number(auto.total)) ? Number(auto.total) : null;
  let note = '';
  if (r.hasManualFee) {
    note = `手动填写，清空后恢复${autoTotal != null ? `自动获取值 ${autoTotal.toFixed(2)}%` : '为不计算持有费'}`;
  } else if (autoTotal != null) {
    note = `自动获取：${feeBreakdownText(auto) || '天天基金 F10'}`;
  } else {
    note = r.hk ? '港股 ETF 暂无自动费率数据，可手动填写年综合费率（如管理费 + 托管费）' : '未获取到自动费率，可手动填写年综合费率';
  }
  return `<div class="fee-editor">
    <span class="fee-editor-label">年化持有费率</span>
    <span class="fee-edit"><input class="fee-input" type="number" min="0" max="10" step="0.01" inputmode="decimal" value="${r.hasManualFee ? esc(String(r.holding.fee)) : ''}" placeholder="${autoTotal != null ? autoTotal.toFixed(2) : '手填'}" data-field="fee" data-code="${esc(r.code)}" data-wallet="${esc(r.walletId)}" aria-label="${esc(r.name)} 年化持有费率（%）"><span>%</span></span>
    <span class="fee-editor-note">${esc(note)}</span>
  </div>`;
}

function buildDetailHtml(r, ctx) {
  const cur = r.currency;
  const data = r.data;
  const ratePct = `${Math.round(r.taxRate * 100)}%`;
  const events = data.ttmEvents || [];
  const upcoming = data.upcoming || [];
  const hasFee = r.feeRate != null;

  const eventHtml = events.length
    ? events.map((ev) => {
      const cash = r.shares * ev.dps;
      const exLabel = r.hk ? '除净日' : '除息日';
      return `<div class="event-item">
        <div class="event-main">
          <div class="event-head"><span class="event-period">${esc(ev.periodLabel || '现金分红')}</span><span class="event-date">${exLabel} ${esc(ev.exDate || '—')}${ev.payDate ? ` · 派息日 ${esc(ev.payDate)}` : ''}</span></div>
          <div class="event-plan">${esc(ev.plan || '现金分红')}</div>
        </div>
        <div class="event-side"><div class="event-dps">${fmtDps(ev.dps, cur)}/股</div><div class="event-cash">${r.shares} 股 → ${fmtMoney(cash, cur)}</div></div>
      </div>`;
    }).join('')
    : `<div class="event-item"><div class="event-main"><div class="event-period">近 12 个月暂无已实施现金分红</div><div class="event-plan">${data.lastExDate ? `最近一次除息日为 ${esc(data.lastExDate)}，当前年度股息按 0 计。` : '该股票暂无现金分红记录，年度股息按 0 计。'}</div></div></div>`;

  const upcomingHtml = upcoming.length
    ? `<div class="upcoming-block">
        <div class="detail-title">已公告待实施 / 待除净 <span class="tag">不计入年度股息</span></div>
        <div class="event-list">
          ${upcoming.map((ev) => `<div class="upcoming-item"><div class="event-main"><div class="event-head"><span class="event-period">${esc(ev.periodLabel || '现金分红')} · ${esc(ev.progress || '待实施')}</span><span class="event-date">${ev.exDate ? `除净日 ${esc(ev.exDate)}` : '除净日待定'}</span></div><div class="event-plan">${esc(ev.plan || '')}</div></div><div class="event-side"><div class="event-dps">${fmtDps(ev.dps, cur)}/股</div></div></div>`).join('')}
        </div>
      </div>`
    : '';

  const annualMap = {};
  (data.annual || []).forEach((item) => { annualMap[item.year] = item.dps; });
  const yearList = [];
  for (let y = ctx.currentYear; y >= ctx.currentYear - 5; y -= 1) {
    yearList.push({ year: y, dps: Number(annualMap[y] || 0) });
  }
  const yearMax = Math.max(...yearList.map((item) => item.dps), 0);
  const miniYears = yearMax > 0
    ? `<div class="mini-years">
        ${yearList.map((item) => `<div class="mini-year-row${item.year === ctx.currentYear ? ' current' : ''}">
          <span class="mini-year-label">${item.year}${item.year === ctx.currentYear ? '*' : ''}</span>
          <div class="mini-year-track"><div class="mini-year-fill" style="width:${item.dps > 0 ? Math.max(6, (item.dps / yearMax) * 100) : 0}%"></div></div>
          <span class="mini-year-val">${item.dps > 0 ? `${fmtDps(item.dps, cur)}` : '—'}</span>
        </div>`).join('')}
      </div>
      <p class="detail-note">按除息年度汇总的每股现金分红；* 为今年以来已实施部分。</p>`
    : `<div class="detail-note">暂无历年现金分红记录。</div>`;

  const metaItems = [
    ['最近除息日', data.lastExDate || '—'],
    ['分红记录', data.dividendCount ? `近 10 年 ${data.dividendCount} 次` : '暂无'],
    [r.hk ? '折算汇率' : '红利税率', r.hk ? `1 HKD = ¥${r.fx.toFixed(4)}` : ratePct],
    ['税后成本股息率', r.costYieldNet == null ? '未填成本' : `${r.costYieldNet.toFixed(2)}%`],
  ];

  return `<div class="ht-detail" data-detail="${esc(r.key)}">
    <div class="detail-grid">
      <div>
        <div class="detail-title">年度股息测算明细 <span class="tag">近 12 个月已实施</span></div>
        <div class="event-list">${eventHtml}</div>
        ${upcomingHtml}
        <div class="detail-total">
          <div class="detail-total-row"><span>当前持仓市值</span><b>${r.mvNative != null ? fmtMoney(r.mvNative, cur) : '—'}${r.hk && r.mvCny != null ? ` <span style="font-weight:500;opacity:.8">≈ ¥ ${fmtNum(r.mvCny, 2)}</span>` : ''}</b></div>
          <div class="detail-total-row"><span>近 12 个月每股分红合计</span><b>${fmtDps(r.dps, cur)} × ${r.shares} 股</b></div>
          <div class="detail-total-row"><span>税前年度股息</span><b>${fmtMoney(r.grossNative, cur)}</b></div>
          <div class="detail-total-row"><span>预估红利税（${r.isFund && !r.hk ? '基金暂免' : ratePct}）</span><b>− ${fmtMoney(r.taxNative, cur)}</b></div>
          <div class="detail-total-row${hasFee ? '' : ' strong'}"><span>税后年度股息</span><b>${fmtMoney(r.netNative, cur)}${r.hk ? ` <span style="font-weight:500;opacity:.8">≈ ¥ ${fmtNum(r.netCny, 2)}</span>` : ''}</b></div>
          ${hasFee ? `
          <div class="detail-total-row"><span>基金综合费率（年化${r.feeSource === 'manual' ? ' · 手动' : ''}）</span><b>${r.feeRate.toFixed(2)}%</b></div>
          <div class="detail-total-row"><span>预估年度持有费（市值 × 费率）</span><b>− ${fmtMoney(r.annualFeeNative, cur)}</b></div>
          <div class="detail-total-row strong"><span>扣费后净到手（税后股息 − 持有费）</span><b>${fmtMoney(r.netAfterFeeNative, cur)}${r.hk && r.netAfterFeeCny != null ? ` <span style="font-weight:500;opacity:.8">≈ ¥ ${fmtNum(r.netAfterFeeCny, 2)}</span>` : ''}</b></div>` : ''}
        </div>
        ${r.isFund ? buildFeeEditorHtml(r) : ''}
        <p class="detail-note">年度股息按近 12 个月已实施现金分红 × 当前持股数估算；实际派息金额、除息日与税额以公司公告及券商扣款为准。${r.isFund && !r.hk ? 'A 股基金 / ETF 分红对个人投资者暂不征收个人所得税，按 0% 计税。' : ''}${hasFee ? '基金持有费按当前持仓市值 × 年化综合费率（管理费 + 托管费 + 销售服务费）估算，实际已在基金净值中逐日计提；扣费后净到手为股息扣除持有费后的口径。' : ''}</p>
      </div>
      <div>
        <div class="detail-title">历年每股现金分红 <span class="tag">${r.hk ? '港元' : '人民币'}</span></div>
        ${miniYears}
        <div class="detail-meta">
          ${metaItems.map(([label, value]) => `<div class="meta-item"><div class="meta-label">${esc(label)}</div><div class="meta-value">${esc(value)}</div></div>`).join('')}
        </div>
      </div>
    </div>
    ${buildPercentileHtml(r)}
  </div>`;
}

function buildYearChartHtml(ctx) {
  const years = ctx.yearTotals;
  const max = Math.max(...years.map((item) => item.value), 0);
  if (!(max > 0)) {
    return `<div class="empty-chart"><svg class="icon"><use href="#i-info"></use></svg>暂无可回溯的历年现金分红数据。</div>`;
  }
  const cols = years.map((item) => {
    const height = item.value > 0 ? Math.max(6, (item.value / max) * 100) : 0;
    const label = item.current ? `${item.year}<small> 至今</small>` : String(item.year);
    return `<div class="year-col${item.current ? ' current' : ''}${item.value <= 0 ? ' zero' : ''}" title="${item.year} 年税后估算股息：${fmtMoney(item.value, 'CNY', 2)}">
      <div class="year-val">${item.value > 0 ? fmtAxis(item.value) : '0'}</div>
      <div class="year-bar-wrap"><div class="year-bar" style="height:${height}%"></div></div>
      <div class="year-label">${label}</div>
    </div>`;
  }).join('');
  return `<div class="year-chart">${cols}</div>
    <p class="chart-note">按当前持股数、当前税率回溯各除息年度已实施现金分红，并折算为人民币；${ctx.currentYear} 年为截至目前，不代表全年预测。</p>`;
}

/* ============ 股票搜索与选择器 ============ */
function searchUniverse(rawQuery, limit = 8) {
  const q = normText(rawQuery || '');
  if (!q) return [];
  const digits = /^\d+$/.test(q);
  const scored = [];
  for (const s of state.universe) {
    const name = normText(s.name);
    const plain = name.replace(/-[A-Z]+$/, '');
    let score = 0;
    if (digits) {
      const qNoZero = q.replace(/^0+/, '');
      if (s.code === q) score = 120;
      else if (s.market === 'HK' && s.code === q.padStart(5, '0')) score = 110;
      else if (s.market !== 'HK' && s.code === q.padStart(6, '0')) score = 100;
      else if (s.code.startsWith(q) || (qNoZero && s.code.replace(/^0+/, '').startsWith(qNoZero))) score = 78;
      else if (s.code.includes(q) || (qNoZero && s.code.includes(qNoZero))) score = 42;
    } else {
      if (name === q || plain === q) score = 96;
      else if (name.startsWith(q) || plain.startsWith(q)) score = 84;
      else if (name.includes(q) || plain.includes(q)) score = 64;
    }
    if (score) scored.push({ s, score });
  }
  scored.sort((a, b) => b.score - a.score || (a.s.market === 'HK' ? 1 : 0) - (b.s.market === 'HK' ? 1 : 0) || a.s.code.localeCompare(b.s.code));
  return scored.slice(0, limit).map((x) => x.s);
}

function pickerMenuHtml(suggestions, emptyText) {
  if (!state.universeReady) {
    return `<div class="picker-hint">${state.universeError ? `股票列表加载失败：${esc(state.universeError)}` : '股票列表加载中，请稍候…'}</div>`;
  }
  if (!suggestions.length) {
    return `<div class="picker-empty">${esc(emptyText || '没有找到匹配的股票，可输入 6 位 A 股代码或 5 位港股代码')}</div>`;
  }
  return suggestions.map((s, i) => `<button type="button" class="picker-item" role="option" data-code="${esc(s.code)}" data-i="${i}">
    <span class="market-badge${s.market === 'HK' ? ' m-hk' : (s.market === 'BJ' ? ' m-bj' : '')}">${esc(MARKET_SHORT[s.market] || s.market)}</span>
    <span class="picker-item-name">${esc(s.name)}</span>${s.isFund ? `<span class="fund-tag">${esc(s.type || 'ETF')}</span>` : ''}
    <span class="picker-item-code">${esc(s.code)}</span>
  </button>`).join('');
}

function resolveExactStock(query) {
  const q = normText(query || '');
  if (!q) return null;
  if (/^\d{5,6}$/.test(q) && state.universeMap.has(q)) return state.universeMap.get(q);
  if (/^\d{1,4}$/.test(q)) {
    const hkCode = q.padStart(5, '0');
    if (state.universeMap.has(hkCode)) return state.universeMap.get(hkCode);
  }
  return state.universe.find((s) => {
    const name = normText(s.name);
    return name === q || name.replace(/-[A-Z]+$/, '') === q;
  }) || null;
}

function setupManualForm({ formEl, pickerEl, inputEl, sharesEl, costEl, onAdded, signal, initialPick }) {
  const menuEl = $('.picker-menu', pickerEl);
  let selected = initialPick || null;
  let suggestions = [];
  let activeIndex = -1;
  let open = false;
  const opts = signal ? { signal } : undefined;

  const close = () => {
    open = false;
    activeIndex = -1;
    if (menuEl) { menuEl.hidden = true; menuEl.innerHTML = ''; }
    inputEl.setAttribute('aria-expanded', 'false');
  };
  const updateActive = () => {
    $$('.picker-item', menuEl).forEach((el, i) => el.classList.toggle('active', i === activeIndex));
    const activeEl = $$('.picker-item', menuEl)[activeIndex];
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  };
  const renderMenu = (query) => {
    suggestions = searchUniverse(query);
    activeIndex = -1;
    menuEl.innerHTML = pickerMenuHtml(suggestions, String(query || '').trim() ? undefined : '输入名称或代码，例如：贵州茅台、600519、腾讯控股、00700');
    menuEl.hidden = false;
    open = true;
    inputEl.setAttribute('aria-expanded', 'true');
  };
  const select = (pick) => {
    selected = pick;
    inputEl.value = `${pick.name} (${pick.code})`;
    close();
    if (sharesEl) sharesEl.focus();
  };

  inputEl.addEventListener('focus', () => { if (!selected) renderMenu(inputEl.value); }, opts);
  inputEl.addEventListener('input', () => { selected = null; renderMenu(inputEl.value); }, opts);
  inputEl.addEventListener('keydown', (e) => {
    if (!open) {
      if (e.key === 'ArrowDown') { renderMenu(inputEl.value); e.preventDefault(); }
      return;
    }
    if (e.key === 'ArrowDown' && suggestions.length) {
      activeIndex = (activeIndex + 1) % suggestions.length;
      updateActive();
      e.preventDefault();
    } else if (e.key === 'ArrowUp' && suggestions.length) {
      activeIndex = (activeIndex - 1 + suggestions.length) % suggestions.length;
      updateActive();
      e.preventDefault();
    } else if (e.key === 'Enter' && suggestions.length) {
      e.preventDefault();
      select(suggestions[activeIndex >= 0 ? activeIndex : 0]);
    } else if (e.key === 'Escape') {
      close();
    }
  }, opts);
  menuEl.addEventListener('mousedown', (e) => {
    const item = e.target.closest('.picker-item');
    if (!item) return;
    e.preventDefault();
    const pick = state.universeMap.get(item.dataset.code);
    if (pick) select(pick);
  }, opts);
  document.addEventListener('click', (e) => {
    if (open && !pickerEl.contains(e.target)) close();
  }, opts);

  formEl.addEventListener('submit', (e) => {
    e.preventDefault();
    const pick = selected || resolveExactStock(inputEl.value);
    if (!pick) {
      toast('请先从下拉列表中选择一只股票（支持 A 股与港股）', 'error');
      inputEl.focus();
      renderMenu(inputEl.value);
      return;
    }
    const shares = Math.round(Number(sharesEl.value));
    if (!Number.isFinite(shares) || shares <= 0) {
      toast('请输入大于 0 的持股数量', 'error');
      sharesEl.focus();
      return;
    }
    const rawCost = costEl.value.trim();
    let cost = null;
    if (rawCost !== '') {
      cost = Number(rawCost);
      if (!Number.isFinite(cost) || cost < 0) {
        toast('成本价格式不正确', 'error');
        costEl.focus();
        return;
      }
      if (cost === 0) cost = null;
    }
    selected = null;
    inputEl.value = '';
    sharesEl.value = '';
    costEl.value = '';
    close();
    onAdded(pick, shares, cost);
  }, opts);
}

/* ============ 持仓增删改 ============ */
function mergeHolding(walletId, code, shares, cost) {
  const wallet = walletById(walletId) || targetWallet();
  if (!wallet) return null;
  const addShares = Math.max(1, Math.round(Number(shares)));
  const addCost = Number(cost) > 0 ? Number(cost) : null;
  const existing = wallet.holdings.find((h) => h.code === code);
  if (existing) {
    Object.assign(existing,combineLots(existing,addShares,addCost));
    saveWallets();
    return { merged: true, shares: existing.shares, name: stockNameFallback(code), walletName: wallet.name, walletId: wallet.id };
  }
  wallet.holdings.push({ code, shares: addShares, cost: addCost });
  saveWallets();
  return { merged: false, shares: addShares, name: stockNameFallback(code), walletName: wallet.name, walletId: wallet.id };
}

function handleInlineAdd(pick, shares, cost) {
  const wallet = targetWallet();
  if (!wallet) return;
  const res = mergeHolding(wallet.id, pick.code, shares, cost);
  if (!res) return;
  resetFilter();
  render();
  loadStocks([pick.code]);
  window.scrollTo({ top: 0, behavior: 'auto' });
  toast(res.merged
    ? `${pick.name} 已合并到「${res.walletName}」，当前共 ${res.shares} 股`
    : `已添加 ${pick.name}（${pick.code}）到「${res.walletName}」`, 'success');
}

function handleModalAdd(pick, shares, cost) {
  const wallet = (state.modal && walletById(state.modal.walletId)) || targetWallet();
  if (!wallet) return;
  const res = mergeHolding(wallet.id, pick.code, shares, cost);
  if (!res) return;
  closeModal();
  selectWallet(state.activeWalletId==='all'?'all':wallet.id);
  loadStocks([pick.code]);
  window.scrollTo({ top: 0, behavior: 'auto' });
  toast(res.merged
    ? `${pick.name} 已合并到「${res.walletName}」，当前共 ${res.shares} 股`
    : `已添加 ${pick.name}（${pick.code}）到「${res.walletName}」`, 'success');
}

function removeHolding(walletId, code) {
  const wallet = walletById(walletId) || targetWallet();
  if (!wallet) return;
  const name = stockNameFallback(code);
  wallet.holdings = wallet.holdings.filter((h) => h.code !== code);
  state.expanded.delete(`${wallet.id}:${code}`);
  saveWallets();
  render();
  toast(`已从「${wallet.name}」移除 ${name}`, '');
}

function loadDemo() {
  const wallet = targetWallet();
  if (!wallet || wallet.holdings.length) return;
  resetFilter();
  wallet.holdings = DEMO_HOLDINGS.map((item) => ({ ...item }));
  saveWallets();
  render();
  loadStocks(wallet.holdings.map((h) => h.code));
  toast(`已载入示例组合到「${wallet.name}」：3 只 A 股 + 3 只港股`, 'success');
  window.scrollTo({ top: 0, behavior: 'auto' });
}

async function refreshAll() {
  if (state.refreshing) return;
  state.refreshing = true;
  renderHeader();
  const codes = allWalletCodes();
  try {
    await Promise.all([loadMeta(true), codes.length ? loadStocks(codes, { refresh: true }) : Promise.resolve()]);
    const failed = codes.filter((code) => state.stocks[code] && state.stocks[code].status === 'error').length;
    if (failed) toast(`已刷新，仍有 ${failed} 只持仓获取失败`, 'error');
    else toast('行情、分红与汇率已刷新', 'success');
  } finally {
    state.refreshing = false;
    renderHeader();
  }
}

/* ============ 事件委托 ============ */
function dialog(title,subtitle,body,extra='') {
  return `<div class="modal-overlay"><div class="modal modal-md ${extra}" role="dialog" aria-modal="true" aria-labelledby="dialogTitle">
    <div class="modal-head"><div class="modal-title-wrap"><h2 id="dialogTitle" class="modal-title">${title}</h2><p class="modal-sub">${subtitle}</p></div>${modalCloseBtn()}</div>
    <div class="modal-body">${body}</div>
  </div></div>`;
}

function moveDialog() {
  const {source,holding}=state.modal;
  const targets=state.wallets.filter(w=>w!==source);
  return dialog('移动持仓','将这笔持仓转到其他账户，按新账户的税率重算股息。',`
    <div class="transfer-item"><span>${esc(stockNameFallback(holding.code))} <small>${holding.code}</small></span><b>${fmtNum(holding.shares,0)} 股</b></div>
    <form id="moveForm" novalidate>
      <div class="transfer-from">原账户 <b>${esc(source.name)}</b></div>
      <div class="field"><label for="destination">移至账户</label>
        <select class="wallet-select" id="destination" name="destination">
        ${targets.map(w=>`<option value="${esc(w.id)}">${esc(w.name)}</option>`).join('')}
        <option value="">＋ 新建账户</option></select></div>
      <div class="field" id="newTarget"><label for="moveName">新账户名称</label><input name="newName" id="moveName" maxlength="24" placeholder="例如：招商证券"></div>
      <div id="transferSummary"></div>
      <div class="dialog-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
        <button class="btn btn-primary" type="submit">${icon('move')}移动持仓</button></div>
    </form>`);
}

function showTransfer() {
  const {holding,source}=state.modal;
  const dest=walletById($('#destination').value);
  $('#newTarget').hidden=!!dest;
  const existing=dest?.holdings.find(h=>h.code===holding.code);
  const merged=existing?combineLots(existing,holding.shares,holding.cost):holding;
  const cost=fmtCost(merged.cost,curOf(marketOf(holding.code)));
  const tax=dest?dest.tax:source.tax;
  const row=calcPortfolio().okRows.find(r=>r.holding===holding);
  let impact='';
  if(row){
    const rate=row.hk?tax.hk:row.isFund?0:tax.a;
    if (rate!==row.taxRate) {
      const after=row.grossCny*(1-rate);
      impact=`<small>这笔持仓的税后年股息将从 ${fmtMoney(row.netCny)} 变为 ${fmtMoney(after)}</small>`;
    }
  }
  $('#transferSummary').innerHTML=`<div class="transfer-result">
    <b>${existing?'与已有的 '+fmtNum(existing.shares,0)+' 股合并为':'移入'} ${fmtNum(merged.shares,0)} 股</b>
    ${cost?`<span>持仓成本 ${cost} / 股</span>`:''}
    <small>${esc(taxSummaryTextFor(tax))}</small>${impact}
    ${existing&&holding.fee!==existing.fee?'<small>合并后沿用目标账户的费率设置。</small>':''}
  </div>`;
}

function combineLots(existing, shares, cost) {
  const total=existing.shares+shares;
  const weighted=cost!=null && existing.cost!=null
    ? Number(((existing.shares*existing.cost+shares*cost)/total).toFixed(4))
    : cost??existing.cost;
  return {...existing,shares:total,cost:weighted};
}

function moveHolding(form) {
  const {holding,source}=state.modal;
  const data=new FormData(form);
  const all=state.activeWalletId==='all';
  const dest=data.get('destination')?walletById(data.get('destination')):createWallet(data.get('newName'),source);
  if(!dest) return;
  const index=dest.holdings.findIndex(h=>h.code===holding.code);
  if(index===-1) dest.holdings.push(holding);
  else dest.holdings[index]=combineLots(dest.holdings[index],holding.shares,holding.cost);
  source.holdings.splice(source.holdings.indexOf(holding),1);
  state.expanded.delete(source.id+':'+holding.code);
  state.lastWalletId=dest.id;
  closeModal();
  selectWallet(all?'all':dest.id);
  toast(`${stockNameFallback(holding.code)} 已${index===-1?'移入':'合并到'}「${dest.name}」`,'success');
}

function backupDialog(){
  return dialog('持仓备份','备份包含全部账户、持仓和税率。',`
    <div class="backup-buttons">
      <button data-action="export-data">${icon('copy')}<span>导出备份<small>保存为 JSON 文件，可用于换设备或恢复数据</small></span></button>
      <button data-action="import-data">${icon('upload')}<span>导入备份<small>导入会替换本浏览器中的全部账户及持仓</small></span></button>
    </div>`);
}

function buildAnalysis(ctx) {
  const data=portfolio(ctx,true);
  const {items,top,hk}=data;
  const overview=ctx.viewAll&&state.wallets.length>1?buildWalletOverviewHtml(ctx):'';
  const contribution=items.slice().sort((a,b)=>b.dividend-a.dividend)[0];
  const slices=items.map(i=>({name:i.name,code:i.code,share:i.weight}));
  const colors=PALETTE;
  if(slices.length>7){
    const rest=slices.splice(6);
    slices.push({name:'其他 '+rest.length+' 只',share:rest.reduce((s,x)=>s+x.share,0)});
  }
  let start=0;
  const stops=slices.map((item,i)=>{
    const old=start;
    start+=item.share;
    return colors[i]+' '+old+'% '+start+'%';
  });
  const holdingLink = item => `<button class="analysis-stock" data-action="locate-stock" data-code="${esc(item.code)}" title="查看持仓 · ${esc(item.code)}">${esc(item.name)} <span aria-hidden="true">↗</span></button>`;
  const detail=items.map(r=>`<div class="comparison-row">
    <span>${holdingLink(r)}<small>${esc(r.code)}</small></span>
    <span>${fmtCompact(r.mv)}</span>
    <span class="bar-cell"><i><i style="width:${r.weight}%"></i></i>${fmtPct(r.weight,1)}</span>
    <span class="bar-cell cash-bar"><i><i style="width:${r.dividend}%"></i></i>${fmtPct(r.dividend,1)}</span>
    <span>${pct(r.yieldRate)}</span>
    <strong>${fmtMoney(r.cash)}</strong>
  </div>`).join('');
  return `<div class="analysis-grid">
    <section class="card breakdown">
      <h2>持仓分布 <small>按市值</small></h2>
      <div class="allocation">
        <div class="donut" style="background:${ctx.totals.mvCny?'conic-gradient('+stops.join(',')+')':'var(--line)'}">
          <div><strong>${items.length}</strong>只标的</div>
        </div>
        <div class="slices">${slices.map((s,i)=>`<div><i style="background:${colors[i]}"></i>${s.code ? holdingLink(s) : esc(s.name)}<b>${fmtPct(s.share,1)}</b></div>`).join('')}</div>
      </div>
      <p class="chart-note">前 ${Math.min(3,items.length)} 大持仓占 ${fmtPct(top,1)}　·　港股市值占 ${fmtPct(hk,1)}</p>
    </section>
    <section class="card breakdown"><h2>历年税后股息 <small>近 5 年 · 人民币</small></h2>${buildYearChartHtml(ctx)}</section>
  </div>
  <section class="card comparison">
    <h2>仓位与股息贡献 <small>按股票代码合并</small></h2>
    ${ctx.totals.netCny>0?`<p class="highlight"><b>${esc(contribution.name)}</b> 贡献了 ${fmtPct(contribution.dividend,1)} 的税后股息，占组合市值的 ${fmtPct(contribution.weight,1)}。</p>`:''}
    <div class="comparison-row captions"><span>标的</span><span>市值</span><span>仓位占比</span><span>股息贡献</span><span>税后股息率</span><span>税后股息</span></div>
    ${detail}
  </section>${overview}`;
}

function shareDialog(){
  return dialog('分享持仓分析',`当前范围 · ${esc(scopeName())}　同一标的跨账户合并`,`
    <label class="privacy"><input id="showAmounts" type="checkbox">显示市值和股息金额</label>
    <p class="share-note">包含名称、代码和比例，不含账户名、股数或成本。持有链接的人可查看这份只读快照。</p>
    <div id="shareCoverage"></div>
    <div class="report-preview"><canvas id="previewCanvas" aria-label="持仓分析预览"></canvas></div>
    <div class="dialog-actions">
      <button class="btn btn-ghost" data-action="save-report">${icon('image')}保存图片</button>
      <button class="btn btn-primary" data-action="copy-report">${icon('share')}复制分享链接</button>
    </div>`,'share-dialog');
}

function drawPreview(){
  const snapshot=portfolio(calcPortfolio(),$('#showAmounts').checked);
  state.modal.snapshot=snapshot;
  $('#shareCoverage').textContent=snapshot.total===snapshot.included?'':`当前报告已计入 ${snapshot.included} / ${snapshot.total} 笔持仓`;
  paintReport($('#previewCanvas'),snapshot);
}

function handleGlobalClick(e) {
  if (state.modal && state.modal.type === 'upload' && state.ocr && state.ocr.step === 'review') {
    const insidePicker = e.target.closest && e.target.closest('#ocrRows .picker');
    if (!insidePicker) closeOcrMenus();
  }
  if (e.target.classList && e.target.classList.contains('modal-overlay')) {
    closeModal();
    return;
  }
  const target = e.target.closest('[data-action]');
  if (!target || target.disabled) return;
  const action = target.dataset.action;
  if (action==='holdings'||action==='analysis') {
    state.page=action;
    render();
    window.scrollTo({top:0});
  } else if (action==='locate-stock') {
    state.page='holdings';
    state.marketFilter=0;
    state.query=target.dataset.code;
    render();
    $('.ledger').scrollIntoView({block:'start'});
  } else if (action==='filter') {
    state.marketFilter=Number(target.dataset.index);
    render();
  } else if (action==='reset-filter') {
    resetFilter();
    render();
  } else if (action==='move') {
    const source=walletById(target.dataset.wallet);
    const holding=source.holdings.find(r=>r.code===target.dataset.code);
    state.modal={type:'move',source,holding};
    renderModal();
  } else if (action==='share'||action==='backup') {
    state.modal={type:action};
    renderModal();
  } else if (action==='save-report') {
    downloadReport($('#previewCanvas'));
  } else if (action==='copy-report') {
    navigator.clipboard.writeText(reportUrl(state.modal.snapshot)).then(()=>toast('分享链接已复制','success'));
  } else if (action === 'open-upload') { e.preventDefault(); openUploadModal(); }
  else if (action === 'open-manual') { e.preventDefault(); openManualModal(); }
  else if (action === 'open-screener') { e.preventDefault(); openScreenerModal(); }
  else if (action === 'screener-add') { e.preventDefault(); addScreenerToHolding(target.dataset.code); }
  else if (action === 'open-tax') { e.preventDefault(); openTaxModal(); }
  else if (action === 'open-wallets') { e.preventDefault(); openWalletsModal(); }
  else if (action === 'select-wallet') { e.preventDefault(); selectWallet(target.dataset.id); }
  else if (action === 'delete-wallet') { e.preventDefault(); askDeleteWallet(target.dataset.id); }
  else if (action === 'cancel-delete-wallet') { e.preventDefault(); if (state.modal) { state.modal.confirmDeleteId = null; renderModal(); } }
  else if (action === 'confirm-delete-wallet') { e.preventDefault(); deleteWallet(target.dataset.id); }
  else if (action === 'close-modal') { e.preventDefault(); closeModal(); }
  else if (action === 'load-demo') { e.preventDefault(); loadDemo(); }
  else if (action === 'refresh') { e.preventDefault(); refreshAll(); }
  else if (action === 'export-data') { e.preventDefault(); exportData(); }
  else if (action === 'import-data') {
    e.preventDefault();
    const input = $('#importFileInput');
    if (input) { input.value = ''; input.click(); }
  }
  else if (action === 'toggle-detail') {
    const key = target.dataset.key;
    if (state.expanded.has(key)) state.expanded.delete(key); else state.expanded.add(key);
    render();
  } else if (action === 'remove-holding') {
    removeHolding(target.dataset.wallet, target.dataset.code);
  } else if (action === 'retry-stock') {
    const code = target.dataset.code;
    if (code) loadStocks([code], { refresh: true });
  } else if (action === 'run-sample') {
    e.preventDefault();
    const sample = target.dataset.sample;
    if (!state.modal || state.modal.type !== 'upload') openUploadModal();
    runOcrSample(sample, target.dataset.name || '示例截图');
  } else if (action === 'ocr-reupload') {
    e.preventDefault();
    resetOcrToIdle();
  } else if (action === 'ocr-to-manual') {
    e.preventDefault();
    openManualModal();
  } else if (action === 'ocr-confirm') {
    e.preventDefault();
    confirmOcrImport();
  } else if (action === 'ocr-remove-row') {
    e.preventDefault();
    removePreviewRow(Number(target.dataset.idx));
  } else if (action === 'ocr-alt-pick') {
    e.preventDefault();
    selectPreviewStock(Number(target.dataset.idx), target.dataset.code);
  }
}

function handleChange(e) {
  const el = e.target;
  if (!el || !el.dataset) return;
  if(el.id==='destination') return showTransfer();
  if(el.id==='showAmounts') return drawPreview();
  if(el.id==='sortHoldings'){
    state.sort=el.value;
    return renderPositions(calcPortfolio());
  }
  // 弹窗/表单里的账户下拉
  if (el.dataset.role === 'wallet-select') {
    const value = el.value;
    if (el.id === 'taxWalletSelect' && state.modal && state.modal.type === 'tax') {
      state.modal.walletId = value;
      renderModal();
    } else if (el.id === 'manualWallet' && state.modal && state.modal.type === 'manual') {
      state.modal.walletId = value;
    } else if (el.id === 'ocrWalletSelect' && state.ocr) {
      state.ocr.walletId = value;
      updateOcrFooter();
    }
    return;
  }
  // 账户重命名
  if (el.matches && el.matches('[data-wallet-name]')) {
    const wallet = walletById(el.dataset.id);
    if (!wallet) return;
    const name = String(el.value || '').trim().slice(0, 24);
    if (!name) { toast('账户名称不能为空', 'error'); el.value = wallet.name; return; }
    if (state.wallets.some((w) => w.id !== wallet.id && w.name === name)) {
      toast('已有同名账户，请换一个名称', 'error');
      el.value = wallet.name;
      return;
    }
    if (name !== wallet.name) {
      wallet.name = name;
      saveWallets();
      render();
      toast('账户名称已更新', 'success');
    }
    return;
  }
  const input = el.closest('#holdingsList [data-field]');
  if (!input) return;
  const wallet = walletById(input.dataset.wallet) || targetWallet();
  if (!wallet) return;
  const code = input.dataset.code;
  const field = input.dataset.field;
  const holding = wallet.holdings.find((h) => h.code === code);
  if (!holding) return;
  let notice = '';
  if (field === 'shares') {
    const value = Math.round(Number(input.value));
    if (!Number.isFinite(value) || value <= 0) {
      toast('持股数量需为大于 0 的整数', 'error');
      render();
      return;
    }
    holding.shares = value;
  } else if (field === 'cost') {
    const raw = String(input.value || '').trim();
    if (raw === '') {
      holding.cost = null;
    } else {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0) {
        toast('成本价格式不正确', 'error');
        render();
        return;
      }
      holding.cost = value > 0 ? value : null;
    }
  } else if (field === 'fee') {
    const raw = String(input.value || '').trim();
    if (raw === '') {
      holding.fee = null;
    } else {
      const value = Number(raw);
      if (!Number.isFinite(value) || value < 0 || value > 10) {
        toast('年化持有费率格式不正确，请输入 0–10 之间的百分比数值', 'error');
        render();
        return;
      }
      holding.fee = value;
    }
    notice = holding.fee == null ? '已清空手动费率' : `已按年化 ${holding.fee.toFixed(2)}% 重算扣费后收益`;
  } else if (field === 'mv') {
    const entry = state.stocks[code];
    const data = entry && entry.status === 'ok' ? entry.data : null;
    const price = data ? Number(data.price) : NaN;
    if (!Number.isFinite(price) || price <= 0) {
      toast('行情暂不可用，无法按持仓市值折算持股数', 'error');
      render();
      return;
    }
    const wan = Number(String(input.value || '').trim());
    if (!Number.isFinite(wan) || wan <= 0) {
      toast('请输入大于 0 的持仓市值', 'error');
      render();
      return;
    }
    const nextShares = Math.round((wan * 10000) / price);
    if (!Number.isFinite(nextShares) || nextShares < 1) {
      toast('按当前现价折算不足 1 股，请调高持仓市值', 'error');
      render();
      return;
    }
    holding.shares = nextShares;
    const cur = (data.market || marketOf(code)) === 'HK' ? 'HKD' : 'CNY';
    notice = `已按现价折算为 ${nextShares} 股，实际市值 ${fmtMarketValue(nextShares * price, cur)}`;
  }
  saveWallets();
  updateEditedHolding(wallet.id,code);
  if (notice) toast(notice, 'success');
}

// 编辑时保留输入框和操作按钮节点，避免失焦重绘吞掉下一次点击或 Tab。
function updateEditedHolding(walletId,code) {
  const ctx=calcPortfolio();
  const r=ctx.rows.find(item=>item.walletId===walletId&&item.code===code);
  $('#summary').innerHTML=buildOverview(ctx);
  const row=$$('.ht-row').find(el=>el.dataset.wallet===walletId && el.dataset.code===code);
  const template=document.createElement('template');
  template.innerHTML=buildHoldingRow(r);
  const next=template.content;
  for(const field of $$('[data-field]',row)){
    const fresh=$('[data-field="'+field.dataset.field+'"]',next);
    field.value=fresh.value;
  }
  for(const cell of ['.c-stock','.c-yield','.c-annual','.c-mv .val-sub']){
    const el=$(cell,row);
    if(el) el.replaceWith($(cell,next));
  }
  if($('.mv-edit',row)) $('.mv-edit',row).title=$('.mv-edit',next).title;
  if(state.expanded.has(r.key)) row.nextElementSibling.outerHTML=buildDetailHtml(r,ctx);
  const group=ctx.walletGroups.find(g=>g.wallet.id===walletId);
  const header=$$('.wallet-group-head').find(h=>h.dataset.wallet===walletId);
  if(header) header.outerHTML=buildWalletGroupHeadHtml(group);
}

function handleSubmit(e) {
  if (!e.target) return;
  if (e.target.id==='moveForm'){
    e.preventDefault();
    moveHolding(e.target);
    return;
  }
  if (e.target.id === 'walletCreateForm') {
    e.preventDefault();
    const fd = new FormData(e.target);
    const wallet = createWallet(fd.get('walletName'));
    if (!wallet) return;
    render();
    renderModal();
    toast(`已新建账户「${wallet.name}」，现在添加的持仓会保存到该账户`, 'success');
    const input = $('#walletNewName');
    if (input) input.focus();
    return;
  }
  if (e.target.id === 'screenerForm') {
    e.preventDefault();
    runScreener(e.target);
    return;
  }
  if (e.target.id === 'taxForm') {
    e.preventDefault();
    const wallet = walletById(state.modal && state.modal.walletId) || targetWallet();
    if (!wallet) return;
    const fd = new FormData(e.target);
    const a = Number(fd.get('aTax'));
    const hk = Number(fd.get('hkTax'));
    wallet.tax = normalizeTax({ a, hk }, wallet.tax);
    saveWallets();
    closeModal();
    render();
    toast(`「${wallet.name}」的税率假设已更新，金额已按新税率重算`, 'success');
  }
}

function exportData() {
  const target = targetWallet();
  const wallets = state.wallets.map((w) => ({
    id: w.id,
    name: w.name,
    holdings: w.holdings,
    tax: w.tax,
  }));
  const totalHoldings = wallets.reduce((sum, w) => sum + w.holdings.length, 0);
  const payload = {
    app: '攒股收息',
    version: 2,
    exportedAt: new Date().toISOString(),
    activeWalletId: state.activeWalletId,
    wallets,
    // 兼容旧版备份结构
    holdings: target ? target.holdings : [],
    tax: target ? target.tax : { ...DEFAULT_TAX },
  };
  const text = JSON.stringify(payload, null, 2);
  const now = new Date();
  const stamp = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}`;
  const filename = `攒股收息持仓备份-${stamp}.json`;
  // Android App 通过原生桥接保存到「下载」目录（WebView 不支持 Blob 下载）
  if (window.DividendAndroid && typeof window.DividendAndroid.saveBackup === 'function') {
    try {
      const savedPath = window.DividendAndroid.saveBackup(filename, text);
      if (savedPath) {
        toast(`已导出备份：${savedPath}`, 'success');
        return;
      }
    } catch (err) { /* 回退到浏览器下载 */ }
  }
  const blob = new Blob([text], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  toast(`已导出 ${wallets.length} 个账户、${totalHoldings} 条持仓备份`, 'success');
}

function normalizeImportCode(raw) {
  const q = normText(raw || '').replace(/\.HK$/, '').replace(/^HK/, '');
  if (!/^\d{1,6}$/.test(q)) return '';
  if (state.universeMap.has(q)) return q;
  if (q.length <= 5 && state.universeMap.has(q.padStart(5, '0'))) return q.padStart(5, '0');
  if (state.universeMap.has(q.padStart(6, '0'))) return q.padStart(6, '0');
  return '';
}

function normalizeImportedHoldings(rawHoldings, onSkip) {
  const holdings = [];
  const seen = new Set();
  (Array.isArray(rawHoldings) ? rawHoldings : []).forEach((item) => {
    const code = normalizeImportCode(item && item.code);
    const shares = Math.round(Number(item && item.shares));
    const rawCost = item && item.cost != null && item.cost !== '' ? Number(item.cost) : null;
    if (!code || !Number.isFinite(shares) || shares <= 0 || seen.has(code)) {
      if (onSkip) onSkip();
      return;
    }
    seen.add(code);
    const rawFee = item && item.fee != null && item.fee !== '' ? Number(item.fee) : null;
    holdings.push({
      code, shares,
      cost: rawCost != null && Number.isFinite(rawCost) && rawCost > 0 ? rawCost : null,
      fee: rawFee != null && Number.isFinite(rawFee) && rawFee >= 0 ? rawFee : null,
    });
  });
  return holdings;
}

function uniqueWalletName(base, used) {
  const clean = String(base || '').trim().slice(0, 24) || '账户';
  let name = clean;
  let n = 2;
  while (used.has(name)) {
    const suffix = ` (${n})`;
    name = clean.slice(0, 24 - suffix.length) + suffix;
    n += 1;
  }
  used.add(name);
  return name;
}

async function handleImportFile(e) {
  const input = e.target;
  const file = input.files && input.files[0];
  input.value = '';
  if (!file) return;
  if (!state.universeReady) { toast('股票列表还在加载，请稍候再导入备份', 'error'); return; }
  if (file.size > 1024 * 1024) { toast('备份文件过大，无法导入', 'error'); return; }
  try {
    const parsed = JSON.parse(await file.text());
    const fallbackTax = (targetWallet() && targetWallet().tax) || { ...DEFAULT_TAX };
    const usedNames = new Set();
    const importedWallets = [];
    let skipped = 0;
    const countSkip = () => { skipped += 1; };

    if (parsed && Array.isArray(parsed.wallets)) {
      parsed.wallets.forEach((rawWallet) => {
        if (!rawWallet) return;
        const holdings = normalizeImportedHoldings(rawWallet.holdings, countSkip);
        importedWallets.push({
          id: genWalletId(),
          name: uniqueWalletName(rawWallet.name, usedNames),
          holdings,
          tax: normalizeTax(rawWallet.tax, fallbackTax),
        });
      });
    } else {
      const rawHoldings = Array.isArray(parsed) ? parsed : (parsed && parsed.holdings);
      if (!Array.isArray(rawHoldings)) throw new Error('文件里没有持仓数据');
      const holdings = normalizeImportedHoldings(rawHoldings, countSkip);
      importedWallets.push({
        id: genWalletId(),
        name: uniqueWalletName('默认账户', usedNames),
        holdings,
        tax: normalizeTax(parsed && parsed.tax, fallbackTax),
      });
    }

    const totalHoldings = importedWallets.reduce((sum, w) => sum + w.holdings.length, 0);
    if (!importedWallets.length || !totalHoldings) throw new Error('没有找到可导入的有效持仓');

    if (state.modal?.type==='backup') closeModal();
    resetFilter();
    state.wallets = importedWallets;
    state.activeWalletId = 'all';
    state.lastWalletId = importedWallets[0].id;
    state.expanded.clear();
    state.stocks = {};
    saveWallets();
    render();
    loadStocks(allWalletCodes());
    window.scrollTo({ top: 0, behavior: 'auto' });
    toast(`已导入 ${importedWallets.length} 个账户、${totalHoldings} 条持仓备份${skipped ? `，忽略 ${skipped} 条无效记录` : ''}`, 'success');
  } catch (err) {
    toast(`导入失败：${err && err.message ? err.message : '备份文件格式不正确'}`, 'error');
  }
}

function bindGlobalEvents() {
  document.addEventListener('click', handleGlobalClick);
  document.addEventListener('input',e=>{
    if(e.target.id==='holdingQuery'){
      state.query=e.target.value;
      renderPositions(calcPortfolio());
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Enter' && e.target.matches('#holdingsList [data-field]')) e.target.blur();
  });
  document.addEventListener('change', handleChange);
  const importInput = $('#importFileInput');
  if (importInput) importInput.addEventListener('change', handleImportFile);
  document.addEventListener('submit', handleSubmit);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.modal) closeModal();
  });
  window.addEventListener('paste', handlePaste);
}

/* ============ 弹窗通用 ============ */
function closeModal() {
  if (state.manualAbort) {
    try { state.manualAbort.abort(); } catch (err) { /* ignore */ }
    state.manualAbort = null;
  }
  if (state.ocr && state.ocr.imageUrl && state.ocr.imageUrl.startsWith('blob:')) {
    try { URL.revokeObjectURL(state.ocr.imageUrl); } catch (err) { /* ignore */ }
  }
  const previous=state.modal?.screener;
  state.modal=previous || null;
  state.ocr=null;
  renderModal();
  if(previous){
    $('.screener-body').scrollTop=previous.scroll;
    $('.screener-table-wrap').scrollLeft=previous.tableScroll;
  }
}

function renderModal() {
  const root = $('#modalRoot');
  if (!root) return;
  if (!state.modal) {
    root.innerHTML = '';
    document.body.classList.remove('modal-open');
    return;
  }
  if (!document.body.classList.contains('modal-open')) $('#toastRoot').replaceChildren();
  document.body.classList.add('modal-open');
  if(state.modal.type==='move'){
    root.innerHTML=moveDialog();
    showTransfer();
    $('#destination').focus();
  } else if(state.modal.type==='backup') {
    root.innerHTML=backupDialog();
  } else if(state.modal.type==='share'){
    root.innerHTML=shareDialog();
    drawPreview();
  } else if (state.modal.type === 'upload') {
    root.innerHTML = buildUploadModalHtml();
    bindUploadModal();
  } else if (state.modal.type === 'manual') {
    root.innerHTML = buildManualModalHtml();
    bindManualModal();
  } else if (state.modal.type === 'tax') {
    root.innerHTML = buildTaxModalHtml();
  } else if (state.modal.type === 'wallets') {
    root.innerHTML = buildWalletsModalHtml();
  } else if (state.modal.type === 'screener') {
    root.innerHTML = buildScreenerModalHtml();
  }
}

function modalCloseBtn() {
  return `<button class="modal-close" type="button" data-action="close-modal" aria-label="关闭弹窗"><svg class="icon"><use href="#i-close"></use></svg></button>`;
}

function walletSelectHtml(id, selectedId, attrs = '') {
  const selected = walletById(selectedId) ? selectedId : (targetWallet() ? targetWallet().id : '');
  return `<select id="${id}" class="wallet-select" data-role="wallet-select" ${attrs}>${state.wallets.map((w) => `<option value="${esc(w.id)}"${w.id === selected ? ' selected' : ''}>${esc(w.name)}</option>`).join('')}</select>`;
}

function openUploadModal() {
  if (!ocrAvailable()) {
    openManualModal();
    return;
  }
  const wallet = targetWallet();
  state.modal = { type: 'upload' };
  state.ocr = { step: 'idle', imageUrl: '', imageName: '', rows: [], error: '', pickerIdx: null, activeIndex: -1, suggestions: [], walletId: wallet ? wallet.id : '' };
  renderModal();
  if (!state.universeReady && !state.universeLoading) loadUniverse();
}

function openManualModal(prefill = null) {
  const wallet = targetWallet();
  const screener=state.modal?.type==='screener'?state.modal:null;
  if (screener) {
    screener.scroll=$('.screener-body').scrollTop;
    screener.tableScroll=$('.screener-table-wrap').scrollLeft;
  }
  state.modal = { type: 'manual', walletId: wallet ? wallet.id : '', prefill: prefill || null,screener };
  renderModal();
  if (!state.universeReady && !state.universeLoading) loadUniverse();
}

function openTaxModal() {
  const wallet = targetWallet();
  state.modal = { type: 'tax', walletId: wallet ? wallet.id : '' };
  renderModal();
}

function openWalletsModal() {
  state.modal = { type: 'wallets', confirmDeleteId: null };
  renderModal();
  setTimeout(() => { const input = $('#walletNewName'); if (input) input.focus(); }, 30);
}

function selectWallet(id) {
  resetFilter();
  if (id !== 'all' && !walletById(id)) return;
  state.activeWalletId = id;
  if (id !== 'all') state.lastWalletId = id;
  saveWallets();
  if (state.modal && state.modal.type === 'wallets') closeModal();
  render();
}

function createWallet(rawName, origin) {
  const name = String(rawName || '').trim().slice(0, 24);
  if (!name) { toast('请输入账户名称', 'error'); return null; }
  if (state.wallets.some((w) => w.name === name)) { toast('已有同名账户，请换一个名称', 'error'); return null; }
  const base = origin || targetWallet();
  const wallet = {
    id: genWalletId(),
    name,
    holdings: [],
    tax: base ? { ...base.tax } : { ...DEFAULT_TAX },
  };
  state.wallets.push(wallet);
  if(origin) return wallet;
  resetFilter();
  state.activeWalletId = wallet.id;
  state.lastWalletId = wallet.id;
  saveWallets();
  return wallet;
}

function askDeleteWallet(id) {
  const wallet = walletById(id);
  if (!wallet) return;
  if (state.wallets.length <= 1) { toast('至少需要保留一个账户', 'error'); return; }
  if (!state.modal || state.modal.type !== 'wallets') return;
  state.modal.confirmDeleteId = id;
  renderModal();
}

function deleteWallet(id) {
  if (state.wallets.length <= 1) { toast('至少需要保留一个账户', 'error'); return; }
  const wallet = walletById(id);
  if (!wallet) return;
  state.wallets = state.wallets.filter((w) => w.id !== id);
  if (state.activeWalletId === id) state.activeWalletId = 'all';
  if (state.lastWalletId === id) state.lastWalletId = '';
  Array.from(state.expanded).forEach((key) => { if (key.startsWith(`${id}:`)) state.expanded.delete(key); });
  saveWallets();
  if (state.modal && state.modal.type === 'wallets') state.modal.confirmDeleteId = null;
  renderModal();
  render();
  toast(`已删除账户「${wallet.name}」${wallet.holdings.length ? `及其 ${wallet.holdings.length} 条持仓` : ''}`);
}

function buildWalletsModalHtml() {
  const rows = state.wallets.map((wallet) => {
    const confirming = state.modal && state.modal.confirmDeleteId === wallet.id;
    const active = state.activeWalletId === wallet.id;
    const canDelete = state.wallets.length > 1;
    return `<div class="wallet-manage-row${active ? ' is-active' : ''}">
      <span class="wallet-avatar">${esc((wallet.name || '账').slice(0, 1))}</span>
      <div class="wallet-manage-main">
        <input class="wallet-name-input" type="text" maxlength="24" value="${esc(wallet.name)}" data-wallet-name data-id="${esc(wallet.id)}" aria-label="账户名称" placeholder="账户名称">
        <div class="wallet-manage-meta">${wallet.holdings.length} 条持仓 · ${esc(taxSummaryTextFor(wallet.tax))}</div>
      </div>
      <div class="wallet-manage-actions">
        ${active
          ? '<span class="wallet-current-tag">当前账户</span>'
          : `<button class="btn btn-ghost btn-sm" type="button" data-action="select-wallet" data-id="${esc(wallet.id)}">查看</button>`}
        ${confirming
          ? `<button class="btn btn-danger-soft btn-sm" type="button" data-action="confirm-delete-wallet" data-id="${esc(wallet.id)}">确认删除</button>
             <button class="btn btn-ghost btn-sm" type="button" data-action="cancel-delete-wallet">取消</button>`
          : `<button class="icon-btn danger" type="button" data-action="delete-wallet" data-id="${esc(wallet.id)}" title="${canDelete ? '删除账户' : '至少保留一个账户'}" aria-label="删除账户 ${esc(wallet.name)}" ${canDelete ? '' : 'disabled'}><svg class="icon"><use href="#i-trash"></use></svg></button>`}
      </div>
    </div>`;
  }).join('');
  return `<div class="modal-overlay">
    <div class="modal modal-md" role="dialog" aria-modal="true" aria-labelledby="walletsModalTitle">
      <div class="modal-head">
        <div class="modal-title-wrap">
          <h2 class="modal-title" id="walletsModalTitle">管理账户</h2>
          <p class="modal-sub">每个账户可以有不同的持仓和税率假设（例如 A 股账户、港股通、香港券商）。顶部「全部账户」可查看跨账户汇总。</p>
        </div>
        ${modalCloseBtn()}
      </div>
      <div class="modal-body">
        <form id="walletCreateForm" class="wallet-create" autocomplete="off">
          <div class="field">
            <label for="walletNewName">新建账户</label>
            <div class="wallet-create-row">
              <input id="walletNewName" name="walletName" type="text" maxlength="24" placeholder="例如：A 股主账户、港股通、富途" autocomplete="off">
              <button class="btn btn-primary" type="submit"><svg class="icon"><use href="#i-plus"></use></svg>新建</button>
            </div>
          </div>
        </form>
        <div class="wallet-manage-list">${rows}</div>
        <p class="tax-note">删除账户会同时移除该账户下的持仓；账户名称可直接点击修改，修改后自动保存。新账户默认沿用当前账户的税率假设，可在「税负假设」中单独调整。</p>
      </div>
      <div class="modal-foot">
        <span class="foot-note">持仓只保存在当前浏览器本地。</span>
        <div class="foot-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">关闭</button></div>
      </div>
    </div>
  </div>`;
}

/* ============ 手动添加弹窗 / 税率弹窗 ============ */
function buildManualModalHtml() {
  const prefill = state.modal && state.modal.prefill;
  const prefillText = prefill ? `${prefill.name} (${prefill.code})` : '';
  return `<div class="modal-overlay">
    <div class="modal" role="dialog" aria-modal="true" aria-labelledby="manualModalTitle">
      <div class="modal-head">
        <div class="modal-title-wrap">
          <h2 class="modal-title" id="manualModalTitle">手动添加持仓</h2>
          <p class="modal-sub">输入股票名称或代码，支持 A 股（6 位代码）、港股（5 位代码）以及场内 ETF / LOF。</p>
        </div>
        ${modalCloseBtn()}
      </div>
      <div class="modal-body">
        <form id="manualModalForm" class="modal-form" autocomplete="off" novalidate>
          <div class="field">
            <label for="manualStock">股票 / 基金名称或代码</label>
            <div class="picker" data-picker="modal">
              <svg class="icon picker-icon"><use href="#i-search"></use></svg>
              <input id="manualStock" class="picker-input" type="text" value="${esc(prefillText)}" placeholder="例如：贵州茅台、600519、腾讯控股、00700、510300" autocomplete="off" spellcheck="false" role="combobox" aria-expanded="false">
              <div class="picker-menu" role="listbox" hidden></div>
            </div>
          </div>
          <div class="field-row">
            <div class="field"><label for="manualShares">持股数量（股）</label><input id="manualShares" type="number" min="1" step="1" inputmode="numeric" placeholder="例如 1000"></div>
            <div class="field"><label for="manualCost">成本价（选填）</label><input id="manualCost" type="number" min="0" step="0.001" inputmode="decimal" placeholder="用于计算成本股息率"></div>
          </div>
          <div class="field">
            <label for="manualWallet">归属账户</label>
            ${walletSelectHtml('manualWallet', state.modal && state.modal.walletId)}
          </div>
          <div class="modal-foot" style="padding:8px 0 0;border:none;background:transparent">
            <span class="foot-note">重复添加同一只股票会自动合并股数，并按成本加权。</span>
            <div class="foot-actions">
              <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
              <button class="btn btn-primary" type="submit"><svg class="icon"><use href="#i-plus"></use></svg>添加持仓</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>`;
}

function bindManualModal() {
  const formEl = $('#manualModalForm');
  if (!formEl) return;
  if (state.manualAbort) {
    try { state.manualAbort.abort(); } catch (err) { /* ignore */ }
  }
  state.manualAbort = new AbortController();
  setupManualForm({
    formEl,
    pickerEl: $('.picker', formEl),
    inputEl: $('#manualStock'),
    sharesEl: $('#manualShares'),
    costEl: $('#manualCost'),
    onAdded: handleModalAdd,
    signal: state.manualAbort.signal,
    initialPick: state.modal && state.modal.prefill,
  });
  setTimeout(() => {
    const input = (state.modal && state.modal.prefill) ? $('#manualShares') : $('#manualStock');
    if (input) input.focus();
  }, 30);
}

function buildTaxModalHtml() {
  const wallet = (state.modal && walletById(state.modal.walletId)) || targetWallet();
  const tax = wallet ? wallet.tax : DEFAULT_TAX;
  const optionHtml = (type, opt) => `<label class="tax-option">
    <input type="radio" name="${type}Tax" value="${opt.value}" ${Math.abs(opt.value - Number(tax[type])) < 1e-9 ? 'checked' : ''}>
    <span class="radio-mark"></span>
    <span class="tax-option-main">
      <span class="tax-option-title"><span>${esc(opt.label)}</span><span class="tax-option-rate">${esc(opt.rateText)}</span></span>
      <span class="tax-option-desc">${esc(opt.desc)}</span>
    </span>
  </label>`;
  return `<div class="modal-overlay">
    <div class="modal modal-md" role="dialog" aria-modal="true" aria-labelledby="taxModalTitle">
      <div class="modal-head">
        <div class="modal-title-wrap">
          <h2 class="modal-title" id="taxModalTitle">税率假设</h2>
          <p class="modal-sub">每个账户可单独设置 A 股 / 港股税率假设，税后年度股息会按各账户的税率重算。</p>
        </div>
        ${modalCloseBtn()}
      </div>
      <div class="modal-body">
        <form id="taxForm">
          <div class="tax-wallet-bar">
            <div class="tax-wallet-copy"><strong>调整账户</strong><span>切换账户可分别设置不同税率</span></div>
            ${walletSelectHtml('taxWalletSelect', wallet ? wallet.id : '')}
          </div>
          <div class="tax-section">
            <div class="tax-section-head"><h3>A 股现金分红 · 个人所得税</h3><span>按持股期限（先进先出）</span></div>
            <div class="tax-options">${TAX_OPTIONS.a.map((opt) => optionHtml('a', opt)).join('')}</div>
          </div>
          <div class="tax-section">
            <div class="tax-section-head"><h3>港股现金分红 · 红利税</h3><span>按投资渠道</span></div>
            <div class="tax-options">${TAX_OPTIONS.hk.map((opt) => optionHtml('hk', opt)).join('')}</div>
          </div>
          <p class="tax-note">说明：A 股红利税在卖出时按实际持股期限计算，持股超过 1 年暂免；本工具为年度估算，统一按所选档位测算。港股通股息红利按 20% 代扣个人所得税；通过香港券商直接持有，香港不代扣股息税。实际税额以券商扣款及税务机关口径为准。</p>
          <div class="modal-foot" style="padding:14px 0 0;border:none;background:transparent">
            <span class="foot-note">${wallet ? `将保存到账户「${esc(wallet.name)}」` : '修改后立即保存到本机浏览器。'}</span>
            <div class="foot-actions">
              <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
              <button class="btn btn-primary" type="submit"><svg class="icon"><use href="#i-check"></use></svg>保存并应用</button>
            </div>
          </div>
        </form>
      </div>
    </div>
  </div>`;
}

/* ============ 选股筛选弹窗 ============ */
const SCREENER_DEFAULT_FORM = {
  scope: 'a_stock',
  sort: 'divYield_desc',
  limit: '30',
  eval_limit: '60',
  pct_period: '5y',
  yield_min: '',
  yield_max: '',
  pe_min: '',
  pe_max: '',
  pb_min: '',
  pb_max: '',
  mcap_min: '',
  div_pct_min: '',
  pe_pct_max: '',
  pb_pct_max: '',
};
const SCREENER_SCOPE_LABELS = {
  a_stock: 'A 股股票',
  hk_stock: '港股股票',
  a_fund: 'A 股基金（ETF / LOF）',
  hk_fund: '港股基金（ETF / REITs）',
  all: '全部（A 股 + 港股 + 基金）',
};
const SCREENER_PERIOD_LABELS = { '1y': '近 1 年', '3y': '近 3 年', '5y': '近 5 年', '10y': '近 10 年' };

function openScreenerModal() {
  if (state.modal && state.modal.type === 'screener') {
    renderModal();
    return;
  }
  state.modal = {
    type: 'screener',
    form: { ...SCREENER_DEFAULT_FORM },
    result: null,
    loading: false,
    error: '',
  };
  renderModal();
}

function buildScreenerFormHtml(form) {
  const f = { ...SCREENER_DEFAULT_FORM, ...(form || {}) };
  const option = (value, label, current) => `<option value="${esc(value)}"${String(current) === String(value) ? ' selected' : ''}>${esc(label)}</option>`;
  const scopeOpts = Object.entries(SCREENER_SCOPE_LABELS).map(([value, label]) => option(value, label, f.scope)).join('');
  const sortOpts = [
    ['divYield_desc', '股息率从高到低'],
    ['divYield_asc', '股息率从低到高'],
    ['pe_asc', 'PE 从低到高'],
    ['pe_desc', 'PE 从高到低'],
    ['pb_asc', 'PB 从低到高'],
    ['pb_desc', 'PB 从高到低'],
    ['mcap_desc', '总市值从大到小'],
    ['divYieldPct_desc', '股息率分位从高到低'],
    ['pePct_asc', 'PE 分位从低到高'],
    ['pbPct_asc', 'PB 分位从低到高'],
    ['pricePct_asc', '价格分位从低到高'],
  ].map(([value, label]) => option(value, label, f.sort)).join('');
  const limitOpts = [['20', '20 只'], ['30', '30 只'], ['50', '50 只'], ['100', '100 只']].map(([value, label]) => option(value, label, f.limit)).join('');
  const evalOpts = [['30', '前 30 只'], ['60', '前 60 只'], ['100', '前 100 只']].map(([value, label]) => option(value, label, f.eval_limit)).join('');
  const periodOpts = Object.entries(SCREENER_PERIOD_LABELS).map(([value, label]) => option(value, label, f.pct_period)).join('');
  const inputIds = {
    yield_min: 'scrYieldMin', yield_max: 'scrYieldMax',
    pe_min: 'scrPeMin', pe_max: 'scrPeMax',
    pb_min: 'scrPbMin', pb_max: 'scrPbMax',
    mcap_min: 'scrMcapMin', div_pct_min: 'scrDivPctMin',
    pe_pct_max: 'scrPePctMax', pb_pct_max: 'scrPbPctMax',
  };
  const input = (name, placeholder, step = '0.1') => `<input id="${inputIds[name] || ''}" name="${name}" type="number" step="${step}" inputmode="decimal" value="${esc(f[name])}" placeholder="${esc(placeholder)}">`;
  return `<form id="screenerForm" class="screener-form" autocomplete="off" novalidate>
    <div class="screener-grid screener-grid-4">
      <div class="field"><label for="scrScope">市场范围</label><select id="scrScope" name="scope">${scopeOpts}</select></div>
      <div class="field"><label for="scrSort">排序</label><select id="scrSort" name="sort">${sortOpts}</select></div>
      <div class="field"><label for="scrLimit">显示数量</label><select id="scrLimit" name="limit">${limitOpts}</select></div>
      <div class="field"><label for="scrEvalLimit">分位评估上限</label><select id="scrEvalLimit" name="eval_limit">${evalOpts}</select></div>
    </div>
    <div class="screener-section-title">当前指标 <span>留空表示不限；PE / PB 仅适用于股票</span></div>
    <div class="screener-grid screener-grid-4">
      <div class="field"><label for="scrYieldMin">股息率 ≥ (%)</label>${input('yield_min', '例如 4', '0.1')}</div>
      <div class="field"><label for="scrYieldMax">股息率 ≤ (%)</label>${input('yield_max', '不限', '0.1')}</div>
      <div class="field"><label for="scrPeMin">PE ≥</label>${input('pe_min', '不限', '0.1')}</div>
      <div class="field"><label for="scrPeMax">PE ≤</label>${input('pe_max', '例如 15', '0.1')}</div>
      <div class="field"><label for="scrPbMin">PB ≥</label>${input('pb_min', '不限', '0.01')}</div>
      <div class="field"><label for="scrPbMax">PB ≤</label>${input('pb_max', '例如 2', '0.01')}</div>
      <div class="field"><label for="scrMcapMin">总市值 ≥ (亿)</label>${input('mcap_min', '例如 100', '1')}</div>
    </div>
    <div class="screener-section-title">历史分位 <span>0~100，越高代表当前值在历史中越高</span></div>
    <div class="screener-grid screener-grid-4">
      <div class="field"><label for="scrPeriod">分位周期</label><select id="scrPeriod" name="pct_period">${periodOpts}</select></div>
      <div class="field"><label for="scrDivPctMin">股息率分位 ≥ (%)</label>${input('div_pct_min', '例如 70', '0.1')}</div>
      <div class="field"><label for="scrPePctMax">PE 分位 ≤ (%)</label>${input('pe_pct_max', '例如 30', '0.1')}</div>
      <div class="field"><label for="scrPbPctMax">PB 分位 ≤ (%)</label>${input('pb_pct_max', '例如 30', '0.1')}</div>
    </div>
    <p class="screener-note">说明：股息率、PE、PB 按部署时快照初筛；历史分位按所选周期计算。为控制耗时，设置分位条件或按分位排序时，会先按当前指标初筛排序，再对前「分位评估上限」只计算历史分位并筛选；其余情况只对显示数量内的标的计算分位。港股 PE/PB 按财报 EPS_TTM / BPS 与现价近似，基金/ETF 无 PE/PB；A 股基金股息率按近 365 天每份分红 / 现价计算。</p>
    <div class="screener-form-foot">
      <span class="foot-note">结果仅供参考，不构成投资建议。</span>
      <div class="foot-actions">
        <button class="btn btn-primary" type="submit"><svg class="icon"><use href="#i-search"></use></svg>开始筛选</button>
      </div>
    </div>
  </form>`;
}

function screenerPctCell(value, kind) {
  if (value == null || !Number.isFinite(Number(value))) return '<span class="pct-empty">—</span>';
  const v = Number(value);
  let tone = 'mid';
  if (kind === 'divYield') tone = v >= 70 ? 'good' : (v <= 30 ? 'warn' : 'mid');
  else if (kind === 'pe' || kind === 'pb') tone = v <= 30 ? 'good' : (v >= 70 ? 'warn' : 'mid');
  return `<span class="pct-badge ${tone}" title="当前值处于历史 ${v.toFixed(1)}% 分位">${v.toFixed(1)}%</span>`;
}

function buildScreenerResultsHtml(result, loading, error) {
  if (loading) {
    return `<div class="screener-state"><span class="spinner"></span><div><strong>正在筛选并计算历史分位…</strong><p>按部署时的全市场快照初筛，再联网计算候选标的的历史分位。</p></div></div>`;
  }
  if (error) {
    return `<div class="screener-state is-error"><svg class="icon"><use href="#i-alert"></use></svg><div><strong>筛选失败</strong><p>${esc(error)}</p></div></div>`;
  }
  if (!result) {
    return `<div class="screener-state is-muted"><svg class="icon"><use href="#i-info"></use></svg><div><strong>设置条件后开始筛选</strong><p>可以只按股息率 / PE / PB 筛选，也可以叠加 1/3/5/10 年历史分位条件；支持 A 股、港股以及场内 ETF / LOF。</p></div></div>`;
  }
  const items = result.items || [];
  const periodLabel = SCREENER_PERIOD_LABELS[result.pctPeriod] || result.pctPeriod;
  const summary = `<div class="screener-summary">
    <span>快照 <strong>${fmtNum(result.snapshotCount, 0)}</strong> 只</span>
    <span>当前指标符合 <strong>${fmtNum(result.candidateCount, 0)}</strong> 只</span>
    <span>已计算分位 <strong>${fmtNum(result.evaluatedCount, 0)}</strong> 只</span>
    <span>匹配 <strong>${fmtNum(result.matchedCount, 0)}</strong> 只</span>
    <span class="screener-summary-meta">分位周期：${esc(periodLabel)} · 更新：${esc(result.asOf || '—')}</span>
  </div>`;
  if (!items.length) {
    return summary + `<div class="screener-state is-muted"><svg class="icon"><use href="#i-info"></use></svg><div><strong>没有符合条件的标的</strong><p>可以放宽当前指标或分位条件，或提高「分位评估上限」后再试。</p></div></div>`;
  }
  const rows = items.map((it) => {
    const pct = ((it.percentiles || {}).windows || {})[result.pctPeriod] || {};
    const currency = it.currency || (it.market === 'HK' ? 'HKD' : 'CNY');
    const marketLabel = it.market === 'HK' ? '港股' : (it.market === 'BJ' ? '北交所' : 'A股');
    const typeLabel = it.type === 'STOCK' ? '股票' : (it.type === 'REIT' ? 'REIT' : (it.type === 'LOF' ? 'LOF' : 'ETF'));
    const yieldText = it.dividendYield == null ? '—' : fmtPct(Number(it.dividendYield) * 100);
    const yieldCls = it.dividendYield == null ? '' : ' scr-yield';
    return `<tr>
      <td><div class="scr-name"><strong>${esc(it.name || it.code)}</strong><span>${esc(it.code)} · ${esc(marketLabel)} · ${esc(typeLabel)}</span></div></td>
      <td class="num">${fmtPrice(it.price, currency)}</td>
      <td class="num${yieldCls}">${yieldText}</td>
      <td class="num">${fmtNum(it.pe)}</td>
      <td class="num">${fmtNum(it.pb)}</td>
      <td class="num">${screenerPctCell(pct.divYield, 'divYield')}</td>
      <td class="num">${screenerPctCell(pct.pe, 'pe')}</td>
      <td class="num">${screenerPctCell(pct.pb, 'pb')}</td>
      <td class="num">${screenerPctCell(pct.price, 'price')}</td>
      <td class="scr-act"><button class="btn btn-ghost btn-sm" type="button" data-action="screener-add" data-code="${esc(it.code)}" data-name="${esc(it.name || it.code)}">加入持仓</button></td>
    </tr>`;
  }).join('');
  return `${summary}
    <p class="screener-scroll-hint">左右滑动查看完整表格</p>
    <div class="screener-table-wrap">
      <table class="screener-table">
        <thead><tr><th>名称 / 代码</th><th class="num">现价</th><th class="num">股息率</th><th class="num">PE</th><th class="num">PB</th><th class="num">股息率分位</th><th class="num">PE 分位</th><th class="num">PB 分位</th><th class="num">价格分位</th><th></th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <p class="screener-footnote">分位周期为${esc(periodLabel)}；分位值越高表示当前值在历史中越高。${result.candidateCount > result.evaluatedCount ? `当前指标共 ${result.candidateCount} 只符合，本次对前 ${result.evaluatedCount} 只计算了历史分位。` : ''}</p>`;
}

function buildScreenerModalHtml() {
  const modal = state.modal || {};
  return `<div class="modal-overlay">
    <div class="modal modal-lg screener-modal" role="dialog" aria-modal="true" aria-labelledby="screenerModalTitle">
      <div class="modal-head">
        <div class="modal-title-wrap">
          <h2 class="modal-title" id="screenerModalTitle">选股筛选
            <span class="tag tag-gold">股息率 · PE · PB · 历史分位</span>
          </h2>
          <p class="modal-sub">按当前指标与近 1/3/5/10 年历史分位动态筛选 A 股、港股与场内基金；结果可直接加入持仓。</p>
        </div>
        ${modalCloseBtn()}
      </div>
      <div class="modal-body screener-body">
        ${buildScreenerFormHtml(modal.form)}
        <div class="screener-results">${buildScreenerResultsHtml(modal.result, modal.loading, modal.error)}</div>
      </div>
    </div>
  </div>`;
}

async function runScreener(form) {
  if (!state.modal || state.modal.type !== 'screener') return;
  const fd = new FormData(form);
  const formState = {};
  for (const [key, value] of fd.entries()) formState[key] = String(value);
  state.modal.form = { ...SCREENER_DEFAULT_FORM, ...formState };
  state.modal.loading = true;
  state.modal.error = '';
  state.modal.result = null;
  renderModal();
  const params = new URLSearchParams();
  Object.entries(state.modal.form).forEach(([key, value]) => {
    if (value !== '' && value != null) params.set(key, value);
  });
  try {
    const data = await api(`/api/screener?${params.toString()}`);
    if (state.modal && state.modal.type === 'screener') state.modal.result = data;
  } catch (err) {
    if (state.modal && state.modal.type === 'screener') state.modal.error = err.message || '筛选失败';
  } finally {
    if (state.modal && state.modal.type === 'screener') {
      state.modal.loading = false;
      renderModal();
      if (window.innerWidth <= 800) {
        const results = $('.screener-results');
        if (results) results.scrollIntoView({ behavior: 'auto', block: 'start' });
      }
    }
  }
}

function addScreenerToHolding(code) {
  const modal = state.modal;
  const items = (modal && modal.result && modal.result.items) || [];
  const item = items.find((row) => row.code === code);
  if (!item) return;
  openManualModal({ code: item.code, name: item.name || item.code });
}

/* ============ 截图导入弹窗 ============ */
function buildUploadModalHtml() {
  const ocr = state.ocr || { step: 'idle' };
  const head = (sub) => `<div class="modal-head">
    <div class="modal-title-wrap">
      <h2 class="modal-title" id="uploadModalTitle">截图导入持仓
        <span class="step-dots" aria-hidden="true"><i class="${ocr.step === 'idle' ? 'on' : ''}"></i><i class="${ocr.step === 'scanning' ? 'on' : ''}"></i><i class="${ocr.step === 'review' ? 'on' : ''}"></i></span>
      </h2>
      <p class="modal-sub">${sub}</p>
    </div>
    ${modalCloseBtn()}
  </div>`;

  if (ocr.step === 'idle') {
    return `<div class="modal-overlay">
      <div class="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="uploadModalTitle">
        ${head('上传券商 App 的持仓页面截图，自动识别股票、持股数量与成本价，支持 A 股与港股。')}
        <div class="modal-body">
          <div class="dropzone modal-drop" id="ocrDropzone" role="button" tabindex="0" aria-label="选择持仓截图">
            <div class="drop-icon"><svg class="icon"><use href="#i-image"></use></svg></div>
            <div class="drop-title">点击选择持仓截图</div>
            <div class="drop-sub">支持 PNG / JPG / WebP，单张不超过 10MB · 电脑端可拖入或 Ctrl + V 粘贴</div>
          </div>
          <input type="file" id="ocrFileInput" accept="image/png,image/jpeg,image/webp" hidden>
          <div class="ocr-wallet-row">
            <span>导入到账户</span>
            ${walletSelectHtml('ocrWalletSelect', ocr.walletId)}
          </div>
          <div class="ocr-samples">
            <span>没有截图？试试</span>
            <button class="btn btn-ghost btn-sm" type="button" data-action="run-sample" data-sample="sample-holdings.png" data-name="A 股示例截图"><svg class="icon"><use href="#i-image"></use></svg>A 股示例</button>
            <button class="btn btn-ghost btn-sm" type="button" data-action="run-sample" data-sample="sample-holdings-hk.png" data-name="港股示例截图"><svg class="icon"><use href="#i-image"></use></svg>港股示例</button>
          </div>
          <p class="fineprint" style="justify-content:center;margin-top:16px"><svg class="icon"><use href="#i-shield"></use></svg>识别在本机完成；A 股与港股可以混合识别，识别后可逐条核对与修改。</p>
        </div>
        <div class="modal-foot">
          <span class="foot-note">建议上传完整、清晰的持仓列表截图；不要包含敏感的个人信息。</span>
          <div class="foot-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">取消</button></div>
        </div>
      </div>
    </div>`;
  }

  if (ocr.step === 'scanning') {
    return `<div class="modal-overlay">
      <div class="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="uploadModalTitle">
        ${head('正在本机识别截图内容，请稍候。')}
        <div class="modal-body">
          <div class="ocr-scan">
            <div class="scan-preview">
              <img src="${esc(ocr.imageUrl)}" alt="持仓截图预览">
              <div class="scan-line"></div>
            </div>
            <div class="scan-status">
              <span class="scan-badge"><span class="spinner"></span>正在识别截图</span>
              <h3>正在读取持仓信息…</h3>
              <p>先识别图片中的文字，再匹配股票名称、代码与持股数量，并核对成本价。首次识别会稍慢一些，通常只需几秒钟。</p>
              <div class="scan-steps">
                <div class="scan-step"><svg class="icon"><use href="#i-check"></use></svg>文字识别（RapidOCR 中文模型）</div>
                <div class="scan-step"><svg class="icon"><use href="#i-check"></use></svg>匹配 A 股 / 港股股票名称与代码</div>
                <div class="scan-step"><svg class="icon"><use href="#i-check"></use></svg>解析持股数、成本价并用实时行情交叉核对</div>
              </div>
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <span class="foot-note">${esc(ocr.imageName || '持仓截图')} · 识别期间可以取消，稍后重新上传。</span>
          <div class="foot-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">取消</button></div>
        </div>
      </div>
    </div>`;
  }

  if (ocr.step === 'error') {
    return `<div class="modal-overlay">
      <div class="modal modal-md" role="dialog" aria-modal="true" aria-labelledby="uploadModalTitle">
        ${head('识别没有成功，别担心，可以重试或改为手动录入。')}
        <div class="modal-body">
          <div class="modal-error">
            <div class="error-icon"><svg class="icon"><use href="#i-alert"></use></svg></div>
            <h3>没能识别这张截图</h3>
            <p>${esc(ocr.error || '请换一张更清晰的持仓截图重试，或直接手动录入持仓。')}</p>
            <div class="error-actions">
              <button class="btn btn-primary" type="button" data-action="ocr-reupload"><svg class="icon"><use href="#i-upload"></use></svg>重新上传</button>
              <button class="btn btn-ghost" type="button" data-action="ocr-to-manual"><svg class="icon"><use href="#i-plus"></use></svg>改为手动录入</button>
            </div>
          </div>
        </div>
        <div class="modal-foot">
          <span class="foot-note">识别在本机完成，截图不会上传；如多次失败可改为手动录入。</span>
          <div class="foot-actions"><button class="btn btn-ghost" type="button" data-action="close-modal">关闭</button></div>
        </div>
      </div>
    </div>`;
  }

  // review
  const rows = ocr.rows || [];
  const emptyHtml = `<div class="ocr-empty">
    <svg class="icon"><use href="#i-search"></use></svg>
    <h3>没有识别到完整的持仓行</h3>
    <p>可能是截图不够清晰、不是持仓页面，或列表中包含暂不支持的产品。可以查看左侧原始识别文字，换一张截图，或改为手动录入。</p>
    <div class="error-actions" style="margin-top:14px">
      <button class="btn btn-primary btn-sm" type="button" data-action="ocr-reupload"><svg class="icon"><use href="#i-upload"></use></svg>换一张截图</button>
      <button class="btn btn-ghost btn-sm" type="button" data-action="ocr-to-manual"><svg class="icon"><use href="#i-plus"></use></svg>手动录入</button>
    </div>
  </div>`;
  return `<div class="modal-overlay">
    <div class="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="uploadModalTitle">
      ${head('请核对识别结果。黄色标记为需要留意的条目，其余条目可以直接修改。')}
      <div class="modal-body">
        <div class="ocr-review">
          <div class="ocr-image-pane">
            <div class="ocr-image-frame"><img src="${esc(ocr.imageUrl)}" alt="持仓截图"></div>
            <div class="ocr-side-actions">
              <button class="btn btn-ghost" type="button" data-action="ocr-reupload"><svg class="icon"><use href="#i-upload"></use></svg>重新上传</button>
            </div>
            <details class="raw-details">
              <summary>查看原始识别文字（${(ocr.result && ocr.result.lines_count) || 0} 行）</summary>
              <pre class="raw-pre">${esc((ocr.result && ocr.result.raw_text) || '')}</pre>
            </details>
          </div>
          <div class="ocr-rows-pane">
            <div class="preview-head">
              <div class="preview-count">识别到 <b>${rows.length}</b> 条持仓</div>
              <label class="ocr-wallet-pick"><span>导入到</span>${walletSelectHtml('ocrWalletSelect', ocr.walletId)}</label>
              <button class="link-btn" type="button" data-action="ocr-reupload">换一张截图</button>
            </div>
            <p class="preview-note" id="ocrExistingNote"></p>
            ${rows.length ? `<div class="preview-cols"><div></div><div>股票（名称 / 代码）</div><div>持股数</div><div>成本价（选填）</div><div></div></div>
            <div class="preview-rows" id="ocrRows">${rows.map(previewRowHtml).join('')}</div>` : emptyHtml}
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <span class="foot-note" id="ocrFootNote"></span>
        <div class="foot-actions">
          <button class="btn btn-ghost" type="button" data-action="close-modal">取消</button>
          <button class="btn btn-primary" type="button" id="ocrConfirmBtn" data-action="ocr-confirm">确认导入</button>
        </div>
      </div>
    </div>
  </div>`;
}

function previewRowHtml(row, idx) {
  const invalid = !row.code || !(Number(row.shares) > 0);
  const needs = row.confidence === 'review' || (row.review_reasons && row.review_reasons.length > 0);
  const display = row.code ? `${row.name} (${row.code})` : '';
  const reasonsHtml = (row.review_reasons || []).map((reason) => `<span class="review-reason"><svg class="icon"><use href="#i-alert"></use></svg>${esc(reason)}</span>`).join('');
  const alts = (row.alternatives || []).filter((alt) => alt.code !== row.code);
  const altHtml = alts.length
    ? `<span class="alt-chips">${alts.slice(0, 2).map((alt) => `<button type="button" class="chip-btn" data-action="ocr-alt-pick" data-idx="${idx}" data-code="${esc(alt.code)}">切换为 ${esc(alt.name)}（${esc(alt.code)} · ${esc(MARKET_LABEL[alt.market] || alt.market)}）</button>`).join('')}</span>`
    : '';
  const notes = (reasonsHtml || altHtml) ? `<div class="preview-notes">${reasonsHtml}${altHtml}</div>` : '';
  return `<div class="preview-row${invalid ? ' invalid' : (needs ? ' needs-review' : '')}" data-idx="${idx}">
    <div class="pr-status"><span class="status-dot" title="${invalid ? '信息不完整' : (needs ? '建议核对' : '已匹配')}"></span></div>
    <div class="pr-field pr-stock-field">
      <div class="picker" data-picker="ocr-${idx}">
        <svg class="icon picker-icon"><use href="#i-search"></use></svg>
        <input class="picker-input ocr-picker-input" type="text" data-idx="${idx}" value="${esc(display)}" placeholder="搜索名称或代码" autocomplete="off" spellcheck="false" aria-label="第 ${idx + 1} 行股票">
        <div class="picker-menu" data-menu-idx="${idx}" hidden></div>
      </div>
    </div>
    <div class="pr-field pr-shares-field"><input class="ocr-shares-input" type="number" min="1" step="1" inputmode="numeric" data-idx="${idx}" value="${row.shares != null ? esc(row.shares) : ''}" placeholder="股数" aria-label="第 ${idx + 1} 行持股数量"></div>
    <div class="pr-field pr-cost-field"><input class="ocr-cost-input" type="number" min="0" step="0.001" inputmode="decimal" data-idx="${idx}" value="${row.cost != null ? esc(row.cost) : ''}" placeholder="选填" aria-label="第 ${idx + 1} 行成本价"></div>
    <button class="icon-btn danger" type="button" data-action="ocr-remove-row" data-idx="${idx}" title="移除这一行" aria-label="移除第 ${idx + 1} 行"><svg class="icon"><use href="#i-trash"></use></svg></button>
    ${notes}
  </div>`;
}

function bindUploadModal() {
  const ocr = state.ocr;
  if (!ocr) return;
  if (ocr.step === 'idle') {
    const drop = $('#ocrDropzone');
    const fileInput = $('#ocrFileInput');
    if (!drop || !fileInput) return;
    drop.addEventListener('click', () => fileInput.click());
    drop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      if (file) runOcrFile(file);
    });
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('dragover'); }));
    ['dragleave', 'dragend'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('dragover')));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('dragover');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) runOcrFile(file);
    });
  } else if (ocr.step === 'review') {
    updateOcrFooter();
  }
}

function updateOcrFooter() {
  const ocr = state.ocr;
  if (!ocr) return;
  const rows = ocr.rows || [];
  const valid = rows.filter((row) => row.code && Number(row.shares) > 0);
  const btn = $('#ocrConfirmBtn');
  if (btn) {
    btn.disabled = valid.length === 0;
    btn.innerHTML = `<svg class="icon"><use href="#i-check"></use></svg>确认导入 ${valid.length} 条持仓`;
  }
  const footNote = $('#ocrFootNote');
  if (footNote) {
    if (!rows.length) footNote.textContent = '没有可导入的持仓';
    else if (valid.length < rows.length) footNote.textContent = `有 ${rows.length - valid.length} 条缺少股票或持股数，导入时会自动跳过`;
    else footNote.textContent = '导入后可随时在页面上修改持股数与成本价';
  }
  const existingNote = $('#ocrExistingNote');
  if (existingNote) {
    const wallet = walletById(ocr.walletId) || targetWallet();
    const existingCodes = new Set((wallet ? wallet.holdings : []).map((h) => h.code));
    const dup = rows.filter((row) => row.code && existingCodes.has(row.code)).length;
    existingNote.textContent = dup
      ? `其中 ${dup} 只已在「${wallet ? wallet.name : ''}」持仓中，导入后会合并股数并按成本加权。请同时核对黄点标记的条目。`
      : `将导入到「${wallet ? wallet.name : ''}」；请核对股票名称、市场（A 股 / 港股）、持股数与成本价，黄色标记为需要留意的条目。`;
  }
}

function updatePreviewRowDom(idx) {
  const ocr = state.ocr;
  if (!ocr) return;
  const row = ocr.rows[idx];
  const el = $(`#ocrRows .preview-row[data-idx="${idx}"]`);
  if (!row || !el) return;
  const invalid = !row.code || !(Number(row.shares) > 0);
  const needs = row.confidence === 'review' || (row.review_reasons && row.review_reasons.length > 0);
  el.classList.toggle('invalid', invalid);
  el.classList.toggle('needs-review', !invalid && needs);
  const dot = $('.status-dot', el);
  if (dot) dot.title = invalid ? '信息不完整' : (needs ? '建议核对' : '已匹配');
  updateOcrFooter();
}

function renderPreviewRows() {
  const ocr = state.ocr;
  if (!ocr) return;
  const rows = ocr.rows || [];
  if (!rows.length) { renderModal(); return; }
  const container = $('#ocrRows');
  if (!container) { renderModal(); return; }
  container.innerHTML = rows.map(previewRowHtml).join('');
  const countEl = $('.preview-count b');
  if (countEl) countEl.textContent = String(rows.length);
  updateOcrFooter();
}

function closeOcrMenus(exceptIdx = null) {
  $$('#ocrRows .picker-menu').forEach((menu) => {
    if (exceptIdx != null && Number(menu.dataset.menuIdx) === exceptIdx) return;
    menu.hidden = true;
    menu.innerHTML = '';
  });
  if (state.ocr && state.ocr.rows) {
    state.ocr.rows.forEach((row) => { if (row && exceptIdx != null && Number(exceptIdx) !== state.ocr.rows.indexOf(row)) row._activeIndex = -1; });
  }
}

function selectPreviewStock(idx, code) {
  const ocr = state.ocr;
  if (!ocr || !ocr.rows[idx]) return;
  const entry = state.universeMap.get(code);
  if (!entry) return;
  const row = ocr.rows[idx];
  row.code = entry.code;
  row.name = entry.name;
  row.market = entry.market;
  row.currency = curOf(entry.market);
  row.match_type = 'manual';
  row.alternatives = [];
  row.review_reasons = (row.review_reasons || []).filter((reason) => !/同名|名称/.test(reason));
  row.confidence = row.review_reasons.length ? 'review' : 'high';
  row._activeIndex = -1;
  renderPreviewRows();
}

function removePreviewRow(idx) {
  const ocr = state.ocr;
  if (!ocr || !ocr.rows[idx]) return;
  ocr.rows.splice(idx, 1);
  renderPreviewRows();
}

function handleOcrInput(e) {
  const ocr = state.ocr;
  if (!ocr || ocr.step !== 'review' || !e.target) return;
  const target = e.target;
  if (target.classList.contains('ocr-picker-input')) {
    const idx = Number(target.dataset.idx);
    const row = ocr.rows[idx];
    if (!row) return;
    const display = row.code ? `${row.name} (${row.code})` : '';
    if (target.value !== display) {
      row.code = '';
      row.name = '';
      row.market = '';
      row.currency = '';
    }
    row._activeIndex = -1;
    const menu = $(`#ocrRows .picker-menu[data-menu-idx="${idx}"]`);
    if (menu) {
      const suggestions = searchUniverse(target.value);
      row._suggestions = suggestions;
      menu.innerHTML = pickerMenuHtml(suggestions, target.value.trim() ? undefined : '输入名称或代码搜索 A 股 / 港股');
      menu.hidden = false;
    }
    updatePreviewRowDom(idx);
  } else if (target.classList.contains('ocr-shares-input')) {
    const idx = Number(target.dataset.idx);
    const row = ocr.rows[idx];
    if (!row) return;
    const raw = target.value.trim();
    const value = Number(raw);
    row.shares = raw === '' || !Number.isFinite(value) ? null : Math.round(value);
    updatePreviewRowDom(idx);
  } else if (target.classList.contains('ocr-cost-input')) {
    const idx = Number(target.dataset.idx);
    const row = ocr.rows[idx];
    if (!row) return;
    const raw = target.value.trim();
    const value = Number(raw);
    row.cost = raw === '' || !Number.isFinite(value) || value <= 0 ? null : value;
  }
}

function handleOcrFocusIn(e) {
  const ocr = state.ocr;
  if (!ocr || ocr.step !== 'review') return;
  const target = e.target;
  if (!target.classList || !target.classList.contains('ocr-picker-input')) return;
  const idx = Number(target.dataset.idx);
  const row = ocr.rows[idx];
  if (!row || row.code) return;
  const menu = $(`#ocrRows .picker-menu[data-menu-idx="${idx}"]`);
  if (menu) {
    const suggestions = searchUniverse(target.value);
    row._suggestions = suggestions;
    menu.innerHTML = pickerMenuHtml(suggestions, target.value.trim() ? undefined : '输入名称或代码搜索 A 股 / 港股');
    menu.hidden = false;
  }
}

function handleOcrMouseDown(e) {
  const ocr = state.ocr;
  if (!ocr || ocr.step !== 'review' || !e.target.closest) return;
  const item = e.target.closest('#ocrRows .picker-item');
  if (!item) return;
  e.preventDefault();
  const menu = item.closest('.picker-menu');
  if (!menu) return;
  selectPreviewStock(Number(menu.dataset.menuIdx), item.dataset.code);
}

function handleOcrKeyDown(e) {
  const ocr = state.ocr;
  if (!ocr || ocr.step !== 'review' || !e.target.classList || !e.target.classList.contains('ocr-picker-input')) return;
  const idx = Number(e.target.dataset.idx);
  const row = ocr.rows[idx];
  const menu = $(`#ocrRows .picker-menu[data-menu-idx="${idx}"]`);
  if (!row || !menu || menu.hidden) return;
  const suggestions = row._suggestions || [];
  if (e.key === 'ArrowDown' && suggestions.length) {
    e.preventDefault();
    row._activeIndex = ((row._activeIndex == null ? -1 : row._activeIndex) + 1) % suggestions.length;
    $$('.picker-item', menu).forEach((el, i) => el.classList.toggle('active', i === row._activeIndex));
    const activeEl = $$('.picker-item', menu)[row._activeIndex];
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'ArrowUp' && suggestions.length) {
    e.preventDefault();
    row._activeIndex = ((row._activeIndex == null ? 0 : row._activeIndex) - 1 + suggestions.length) % suggestions.length;
    $$('.picker-item', menu).forEach((el, i) => el.classList.toggle('active', i === row._activeIndex));
    const activeEl = $$('.picker-item', menu)[row._activeIndex];
    if (activeEl) activeEl.scrollIntoView({ block: 'nearest' });
  } else if (e.key === 'Enter' && suggestions.length) {
    e.preventDefault();
    const pick = suggestions[row._activeIndex >= 0 ? row._activeIndex : 0];
    selectPreviewStock(idx, pick.code);
  } else if (e.key === 'Escape') {
    e.preventDefault();
    menu.hidden = true;
  }
}

function resetOcrToIdle() {
  if (state.ocr && state.ocr.imageUrl && state.ocr.imageUrl.startsWith('blob:')) {
    try { URL.revokeObjectURL(state.ocr.imageUrl); } catch (err) { /* ignore */ }
  }
  const keepWalletId = state.ocr && state.ocr.walletId;
  const wallet = walletById(keepWalletId) || targetWallet();
  state.ocr = { step: 'idle', imageUrl: '', imageName: '', rows: [], error: '', pickerIdx: null, activeIndex: -1, suggestions: [], walletId: wallet ? wallet.id : '' };
  renderModal();
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('读取图片失败'));
    reader.readAsDataURL(blob);
  });
}

function validateImageFile(file) {
  if (!file) return '没有选择图片';
  const typeOk = /^image\/(png|jpe?g|webp)$/i.test(file.type || '') || /\.(png|jpe?g|webp)$/i.test(file.name || '');
  if (!typeOk) return '仅支持 PNG / JPG / WebP 格式的截图';
  if (file.size > 10 * 1024 * 1024) return '图片超过 10MB，请压缩后再试';
  return '';
}

function handleOcrError(err) {
  if (!state.modal || state.modal.type !== 'upload' || !state.ocr) return;
  state.ocr.step = 'error';
  state.ocr.error = (err && err.message) || '识别失败，请稍后重试';
  renderModal();
}

async function sendOcrRequest(dataUrl) {
  let data;
  try {
    data = await api('/api/ocr', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image: dataUrl }),
    });
  } catch (err) {
    handleOcrError(err);
    return;
  }
  if (!state.modal || state.modal.type !== 'upload' || !state.ocr) return;
  state.ocr.step = 'review';
  state.ocr.result = data;
  state.ocr.rows = (data.rows || []).map((row, i) => ({
    idx: i,
    code: row.code || '',
    name: row.name || '',
    market: row.market || '',
    currency: row.currency || curOf(row.market || ''),
    shares: row.shares != null ? Number(row.shares) : null,
    cost: row.cost != null ? Number(row.cost) : null,
    confidence: row.confidence || 'review',
    review_reasons: row.review_reasons || [],
    alternatives: row.alternatives || [],
    raw_text: row.raw_text || '',
    _activeIndex: -1,
    _suggestions: [],
  }));
  renderModal();
}

async function runOcrFile(file) {
  const error = validateImageFile(file);
  if (error) { toast(error, 'error'); return; }
  if (!state.modal || state.modal.type !== 'upload') openUploadModal();
  if (state.ocr && state.ocr.imageUrl && state.ocr.imageUrl.startsWith('blob:')) {
    try { URL.revokeObjectURL(state.ocr.imageUrl); } catch (err) { /* ignore */ }
  }
  let imageUrl = '';
  try { imageUrl = URL.createObjectURL(file); } catch (err) { imageUrl = ''; }
  const keepWalletId = state.ocr && state.ocr.walletId;
  const wallet = walletById(keepWalletId) || targetWallet();
  state.ocr = { step: 'scanning', imageUrl, imageName: file.name || '持仓截图', rows: [], error: '', walletId: wallet ? wallet.id : '' };
  renderModal();
  try {
    const dataUrl = await blobToDataUrl(file);
    await sendOcrRequest(dataUrl);
  } catch (err) {
    handleOcrError(err);
  }
}

async function runOcrSample(sample, name) {
  if (!state.modal || state.modal.type !== 'upload') openUploadModal();
  if (state.ocr && state.ocr.imageUrl && state.ocr.imageUrl.startsWith('blob:')) {
    try { URL.revokeObjectURL(state.ocr.imageUrl); } catch (err) { /* ignore */ }
  }
  const keepWalletId = state.ocr && state.ocr.walletId;
  const wallet = walletById(keepWalletId) || targetWallet();
  state.ocr = { step: 'scanning', imageUrl: `/${sample}`, imageName: name || '示例截图', rows: [], error: '', walletId: wallet ? wallet.id : '' };
  renderModal();
  try {
    const res = await fetch(sample);
    if (!res.ok) throw new Error('示例截图加载失败，请上传自己的持仓截图');
    const blob = await res.blob();
    const dataUrl = await blobToDataUrl(blob);
    await sendOcrRequest(dataUrl);
  } catch (err) {
    handleOcrError(err);
  }
}

function confirmOcrImport() {
  const ocr = state.ocr;
  if (!ocr) return;
  const rows = ocr.rows || [];
  const validRows = rows.filter((row) => row.code && Number(row.shares) > 0 && (row.cost == null || Number.isFinite(Number(row.cost))));
  if (!validRows.length) {
    toast('请至少补全一条持仓的股票与持股数量', 'error');
    return;
  }
  const skipped = rows.length - validRows.length;
  const wallet = walletById(ocr.walletId) || targetWallet();
  if (!wallet) return;
  const codes = [];
  validRows.forEach((row) => {
    mergeHolding(wallet.id, row.code, row.shares, row.cost);
    codes.push(row.code);
  });
  closeModal();
  selectWallet(state.activeWalletId==='all'?'all':wallet.id);
  loadStocks(codes);
  window.scrollTo({ top: 0, behavior: 'auto' });
  toast(`已导入 ${validRows.length} 条持仓到「${wallet.name}」${skipped ? `，跳过 ${skipped} 条不完整记录` : ''}`, skipped ? '' : 'success');
}

function handlePaste(e) {
  if (!ocrAvailable()) return;
  const items = (e.clipboardData && e.clipboardData.items) || [];
  let file = null;
  for (const item of items) {
    if (item.kind === 'file' && item.type && item.type.indexOf('image/') === 0) {
      file = item.getAsFile();
      break;
    }
  }
  if (!file) return;
  e.preventDefault();
  if (state.modal && state.modal.type === 'upload' && state.ocr && state.ocr.step === 'scanning') return;
  if (!state.modal || state.modal.type !== 'upload') openUploadModal();
  runOcrFile(file);
}

/* ============ 初始化 ============ */
function bindInlineArea() {
  const formEl = $('#inlineManualForm');
  if (formEl) {
    setupManualForm({
      formEl,
      pickerEl: $('.picker', formEl),
      inputEl: $('#inlineStock'),
      sharesEl: $('#inlineShares'),
      costEl: $('#inlineCost'),
      onAdded: handleInlineAdd,
    });
  }
  const drop = $('#inlineDropzone');
  const fileInput = $('#inlineFileInput');
  if (drop && fileInput) {
    drop.addEventListener('click', () => fileInput.click());
    drop.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); }
    });
    fileInput.addEventListener('change', () => {
      const file = fileInput.files && fileInput.files[0];
      fileInput.value = '';
      if (!file) return;
      if (!state.modal || state.modal.type !== 'upload') openUploadModal();
      runOcrFile(file);
    });
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('dragover'); }));
    ['dragleave', 'dragend'].forEach((ev) => drop.addEventListener(ev, () => drop.classList.remove('dragover')));
    drop.addEventListener('drop', (e) => {
      e.preventDefault();
      drop.classList.remove('dragover');
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      if (!state.modal || state.modal.type !== 'upload') openUploadModal();
      runOcrFile(file);
    });
  }
}

window.__androidBack = function () {
  if (state.modal) {
    closeModal();
    return true;
  }
  return false;
};

function init() {
  loadLocal();
  syncPlatformClasses();
  bindGlobalEvents();
  bindInlineArea();
  document.addEventListener('input', handleOcrInput);
  document.addEventListener('focusin', handleOcrFocusIn);
  document.addEventListener('mousedown', handleOcrMouseDown);
  document.addEventListener('keydown', handleOcrKeyDown);
  render();
  loadMeta();
  loadUniverse();
  const codes = allWalletCodes();
  if (codes.length) loadStocks(codes);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();

