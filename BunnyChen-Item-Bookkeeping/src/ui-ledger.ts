/**
 * 独立双页面引擎：
 * 1. Tab 1「日历（#ledger-root）」：纯图 1 图标月历 + 双联透明镂空票根 & 复古圆形已扣印章（无概览切换按钮）
 * 2. Tab 2「概览（#overview-root）」：图 3 大扇形延伸至屏幕外的票根轮播 + 可实时拖动时间刻度尺双向跟随 + 彩色钱包卡
 */

import { showToast, escapeHtml, platformLabel, categoryLabel } from "./utils";
import { notifyDataChanged, onDataChange } from "./data-events";
import { browserDb } from "./db";
import { showItemModal } from "./ui-modal";
import type { OrderItem, IncomeRecord } from "./types";

export const LEDGER_STORAGE_KEY = "dailycost_ledger_v1";

export interface LedgerAccount {
  id: string;
  name: string;
  type: "wechat" | "alipay" | "debit" | "credit" | "cash";
  balanceCents: number;
  icon: string;
  color: string;
}

export interface LedgerCategory {
  id: string;
  name: string;
  type: "expense" | "income";
  icon: string;
  defaultAccountId: string;
}

export interface LedgerTemplate {
  id: string;
  name: string;
  icon: string;
  type: "expense" | "income";
  amountCents: number;
  categoryId: string;
  accountId: string;
}

export interface LedgerTx {
  id: string;
  type: "expense" | "income" | "transfer";
  amountCents: number;
  accountId: string;
  targetAccountId: string;
  categoryId: string;
  note: string;
  status?: "paid" | "pending";
  timestamp: number;
  updatedAt: number;
  /** 可选：来自 CSV 导入（browserDb）的实时投影元数据，不写入 dailycost_ledger_v1 */
  source?: "db_item" | "db_income";
  dbId?: number;
  overrideIcon?: string;
  overrideCatName?: string;
  overrideAccName?: string;
}

export interface LedgerState {
  version: number;
  monthlyBudgetCents: number;
  accounts: LedgerAccount[];
  categories: LedgerCategory[];
  templates: LedgerTemplate[];
  transactions: LedgerTx[];
  deletedIds: string[];
}

function defaultLedgerState(): LedgerState {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();
  const mkDate = (day: number, hour = 10) => new Date(y, m, Math.min(day, 28), hour, 15, 0).getTime();

  return {
    version: 2,
    monthlyBudgetCents: 500000,
    accounts: [
      { id: "acc_debit", name: "招行储蓄卡", type: "debit", balanceCents: 3860000, icon: "🏦", color: "#2d4cc8" },
      { id: "acc_wx", name: "微信零钱", type: "wechat", balanceCents: 128540, icon: "💬", color: "#16a34a" },
      { id: "acc_ali", name: "支付宝", type: "alipay", balanceCents: 245000, icon: "💠", color: "#2563eb" },
      { id: "acc_credit", name: "招行信用卡", type: "credit", balanceCents: -186400, icon: "💳", color: "#7c3aed" }
    ],
    categories: [
      { id: "c_sub", name: "订阅", type: "expense", icon: "✨", defaultAccountId: "acc_credit" },
      { id: "c_food", name: "餐饮", type: "expense", icon: "🍜", defaultAccountId: "acc_wx" },
      { id: "c_coffee", name: "饮品", type: "expense", icon: "☕", defaultAccountId: "acc_wx" },
      { id: "c_trans", name: "交通", type: "expense", icon: "🚇", defaultAccountId: "acc_ali" },
      { id: "c_shop", name: "购物", type: "expense", icon: "🛍️", defaultAccountId: "acc_credit" },
      { id: "c_net", name: "宽带话费", type: "expense", icon: "📡", defaultAccountId: "acc_wx" },
      { id: "c_home", name: "居家", type: "expense", icon: "🏠", defaultAccountId: "acc_debit" },
      { id: "c_fun", name: "娱乐", type: "expense", icon: "🎮", defaultAccountId: "acc_wx" },
      { id: "c_fruit", name: "水果", type: "expense", icon: "🍑", defaultAccountId: "acc_ali" },
      { id: "c_med", name: "医疗", type: "expense", icon: "💊", defaultAccountId: "acc_wx" },
      { id: "c_study", name: "学习", type: "expense", icon: "📚", defaultAccountId: "acc_ali" },
      { id: "c_other", name: "其他", type: "expense", icon: "🧾", defaultAccountId: "acc_wx" },
      { id: "i_salary", name: "工资", type: "income", icon: "💰", defaultAccountId: "acc_debit" },
      { id: "i_bonus", name: "奖金", type: "income", icon: "🎁", defaultAccountId: "acc_debit" },
      { id: "i_red", name: "红包", type: "income", icon: "🧧", defaultAccountId: "acc_wx" },
      { id: "i_other", name: "入账", type: "income", icon: "💎", defaultAccountId: "acc_ali" }
    ],
    templates: [
      { id: "t_coffee", name: "瑞幸咖啡", icon: "☕", type: "expense", amountCents: 1800, categoryId: "c_coffee", accountId: "acc_wx" },
      { id: "t_lunch", name: "工作午餐", icon: "🍱", type: "expense", amountCents: 3500, categoryId: "c_food", accountId: "acc_wx" },
      { id: "t_metro", name: "地铁通勤", icon: "🚇", type: "expense", amountCents: 500, categoryId: "c_trans", accountId: "acc_ali" }
    ],
    transactions: [
      { id: "tx_t1", type: "expense", amountCents: 10200, accountId: "acc_wx", targetAccountId: "", categoryId: "c_net", note: "中国电信宽带卡", status: "paid", timestamp: mkDate(1, 9), updatedAt: mkDate(1, 9) },
      { id: "tx_t2", type: "expense", amountCents: 2800, accountId: "acc_wx", targetAccountId: "", categoryId: "c_coffee", note: "瑞幸生椰拿铁", status: "paid", timestamp: mkDate(4, 14), updatedAt: mkDate(4, 14) },
      { id: "tx_t3", type: "expense", amountCents: 14500, accountId: "acc_credit", targetAccountId: "", categoryId: "c_sub", note: "AI 会员订阅", status: "pending", timestamp: mkDate(10, 10), updatedAt: mkDate(10, 10) },
      { id: "tx_t4", type: "expense", amountCents: 3850, accountId: "acc_wx", targetAccountId: "", categoryId: "c_food", note: "轻食午餐", status: "paid", timestamp: mkDate(12, 12), updatedAt: mkDate(12, 12) },
      { id: "tx_t5", type: "expense", amountCents: 18900, accountId: "acc_ali", targetAccountId: "", categoryId: "c_shop", note: "山姆超市采买", status: "paid", timestamp: mkDate(18, 19), updatedAt: mkDate(18, 19) },
      { id: "tx_t6", type: "expense", amountCents: 6800, accountId: "acc_credit", targetAccountId: "", categoryId: "c_fun", note: "音乐 & 云空间", status: "pending", timestamp: mkDate(25, 8), updatedAt: mkDate(25, 8) },
      { id: "tx_t7", type: "expense", amountCents: 4200, accountId: "acc_ali", targetAccountId: "", categoryId: "c_fruit", note: "鲜果车厘子", status: "paid", timestamp: mkDate(27, 17), updatedAt: mkDate(27, 17) }
    ],
    deletedIds: []
  };
}

export function loadLedgerState(): LedgerState {
  try {
    const raw = localStorage.getItem(LEDGER_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as LedgerState;
      if (parsed && Array.isArray(parsed.accounts) && Array.isArray(parsed.transactions)) {
        return parsed;
      }
    }
  } catch { /* ignore */ }
  const seed = defaultLedgerState();
  saveLedgerState(seed);
  return seed;
}

export function saveLedgerState(state: LedgerState): void {
  try {
    localStorage.setItem(LEDGER_STORAGE_KEY, JSON.stringify(state));
  } catch { /* ignore */ }
}

let _selfEmitting = false;
let _lastDbItemCount = 0;

function commitLedgerState(state: LedgerState): void {
  saveLedgerState(state);
  _selfEmitting = true;
  try {
    notifyDataChanged();
  } finally {
    _selfEmitting = false;
  }
}

function parseOrderTimeMs(raw: string): number {
  if (!raw) return Date.now();
  const norm = raw.trim().replace(" ", "T");
  const t = Date.parse(norm);
  if (!isNaN(t)) return t;
  const m = raw.match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (m) {
    return new Date(parseInt(m[1], 10), parseInt(m[2], 10) - 1, parseInt(m[3], 10), 12, 0, 0).getTime();
  }
  return Date.now();
}

function mapPlatformToAccId(platform: string, accounts: LedgerAccount[]): string {
  const p = (platform || "").toLowerCase();
  if (p === "wx") return accounts.find((a) => a.type === "wechat")?.id || accounts[0]?.id || "acc_wx";
  if (p === "alipay") return accounts.find((a) => a.type === "alipay")?.id || accounts[0]?.id || "acc_ali";
  return accounts.find((a) => a.type === "debit")?.id || accounts[0]?.id || "acc_debit";
}

/**
 * 合并手动记账票根与 CSV 导入数据（browserDb items + incomes），
 * 让「主页（日历）」与「账单（概览）」在导入 CSV 后立即与分析页 100% 同步，且不造成分析页重复统计。
 */
function getMergedTransactions(state: LedgerState): LedgerTx[] {
  const merged: LedgerTx[] = [...state.transactions];
  const dbItems = browserDb.getItems();
  for (const item of dbItems) {
    if (item.archived || !item.total_price || item.total_price <= 0) continue;
    const ts = parseOrderTimeMs(item.order_time);
    const platName = platformLabel(item.platform || "");
    const catName = item.category ? categoryLabel(item.category) : "导入账单";
    merged.push({
      id: `db_item_${item.id}`,
      type: "expense",
      amountCents: Math.round(item.total_price * 100),
      accountId: mapPlatformToAccId(item.platform, state.accounts),
      targetAccountId: "",
      categoryId: "c_shop",
      note: item.product_name || item.store_name || platName || "导入账单",
      status: "paid",
      timestamp: ts,
      updatedAt: ts,
      source: "db_item",
      dbId: item.id,
      overrideIcon: item.emoji && !item.emoji.startsWith("custom:") ? item.emoji : "🧾",
      overrideCatName: catName,
      overrideAccName: platName || "导入账单"
    });
  }

  try {
    const rawInc = localStorage.getItem("bookkeeping_browser_incomes");
    if (rawInc) {
      const incomes = JSON.parse(rawInc) as IncomeRecord[];
      for (const inc of incomes) {
        if (!inc.amount || inc.amount <= 0) continue;
        const ts = parseOrderTimeMs(inc.order_time);
        const platName = platformLabel(inc.platform || "");
        merged.push({
          id: `db_inc_${inc.id}`,
          type: "income",
          amountCents: Math.round(inc.amount * 100),
          accountId: mapPlatformToAccId(inc.platform, state.accounts),
          targetAccountId: "",
          categoryId: "i_other",
          note: inc.peer || inc.income_type || "账单入账",
          status: "paid",
          timestamp: ts,
          updatedAt: ts,
          source: "db_income",
          dbId: inc.id,
          overrideIcon: "💰",
          overrideCatName: inc.income_type || "入账",
          overrideAccName: platName || "账单入账"
        });
      }
    }
  } catch { /* ignore */ }

  return merged;
}

function formatDateTime(ts: number): string {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/**
 * 将记账本中的支出票根同步转换为分析页兼容的 OrderItem 列表
 * 这样分析页的 KPI、月度趋势、分类饼图、账户占比、月度下钻全部实时与账单同步
 */
export function getLedgerAsOrderItems(): OrderItem[] {
  const state = loadLedgerState();
  const now = Date.now();
  const accMap = new Map(state.accounts.map((a) => [a.id, a]));
  const catMap = new Map(state.categories.map((c) => [c.id, c]));

  return state.transactions
    .filter((tx) => tx.type === "expense" && tx.amountCents > 0)
    .map((tx, idx) => {
      const acc = accMap.get(tx.accountId);
      const cat = catMap.get(tx.categoryId);
      const price = tx.amountCents / 100;
      const days = Math.max(1, Math.floor((now - tx.timestamp) / 86400000) + 1);
      return {
        id: -100000 - idx,
        order_id: tx.id,
        parent_order_id: "",
        product_id: "",
        platform: acc ? acc.name : "日常账单",
        store_name: acc ? acc.name : "",
        product_name: tx.note || (cat ? cat.name : "日常账单"),
        model_style: tx.status === "pending" ? "待扣" : "已扣",
        quantity: 1,
        total_price: price,
        order_time: formatDateTime(tx.timestamp),
        daily_avg_cost: price / days,
        emoji: cat ? cat.icon : "🧾",
        import_batch: "ledger_sync",
        product_url: "",
        end_date: "",
        end_reason: "",
        sell_price: 0,
        archived: false,
        category: cat ? cat.name : "其他"
      };
    });
}

/** 从分析页下钻直接唤起对应票根的编辑弹窗 */
export function openLedgerTxEditor(txId: string): void {
  const state = loadLedgerState();
  openEditModalById(state, txId);
}

function fmtYuan(cents: number): string {
  const neg = cents < 0;
  const abs = Math.abs(Math.round(cents));
  const y = Math.floor(abs / 100);
  const f = abs % 100;
  return `${neg ? "-" : ""}${y.toLocaleString("zh-CN")}.${f < 10 ? "0" + f : f}`;
}

function splitYuanParts(cents: number): { intPart: string; decPart: string } {
  const full = fmtYuan(cents);
  const dot = full.indexOf(".");
  if (dot < 0) return { intPart: full, decPart: ".00" };
  return { intPart: full.slice(0, dot), decPart: full.slice(dot) };
}

function evalExprCents(expr: string): number {
  const s = expr.replace(/\s+/g, "").replace(/×/g, "*").replace(/÷/g, "/");
  if (!s) return 0;
  const tokens: string[] = [];
  let buf = "";
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if ((ch >= "0" && ch <= "9") || ch === ".") buf += ch;
    else if ("+-*/".includes(ch)) {
      if (buf) { tokens.push(buf); buf = ""; }
      tokens.push(ch);
    }
  }
  if (buf) tokens.push(buf);
  while (tokens.length > 0 && "+-*/".includes(tokens[tokens.length - 1])) tokens.pop();
  if (tokens.length === 0) return 0;
  let total = parseFloat(tokens[0]) || 0;
  for (let i = 1; i < tokens.length - 1; i += 2) {
    const op = tokens[i];
    const v = parseFloat(tokens[i + 1]) || 0;
    if (op === "+") total += v;
    else if (op === "-") total -= v;
    else if (op === "*") total *= v;
    else if (op === "/" && v !== 0) total /= v;
  }
  return Math.max(0, Math.round(total * 100));
}

function applyDelta(state: LedgerState, tx: LedgerTx, dir: 1 | -1): void {
  const acc = state.accounts.find((a) => a.id === tx.accountId);
  if (!acc) return;
  const delta = tx.amountCents * dir;
  if (tx.type === "expense") acc.balanceCents -= delta;
  else if (tx.type === "income") acc.balanceCents += delta;
  else if (tx.type === "transfer") {
    acc.balanceCents -= delta;
    const dst = state.accounts.find((a) => a.id === tx.targetAccountId);
    if (dst) dst.balanceCents += delta;
  }
}

const WEEK_LABELS = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
const PAPER_TINTS = [
  "linear-gradient(180deg, #ffffff 0%, #faece6 100%)",
  "linear-gradient(180deg, #ffffff 0%, #eaf5ec 100%)",
  "linear-gradient(180deg, #ffffff 0%, #fcf4dc 100%)",
  "linear-gradient(180deg, #ffffff 0%, #e9f1fc 100%)",
  "linear-gradient(180deg, #ffffff 0%, #f3ecfb 100%)"
];

let curYear = new Date().getFullYear();
let curMonth = new Date().getMonth();
let selectedCalDay: number | null = null;

// 概览页扇形票根与时间刻度尺的连续浮点位置（支持丝滑手指拖拽！）
let fanPos = 2;
let lastFanNearestIdx = -1;
let monthSlideDir: "prev" | "next" | null = null;

// 共享记账弹窗状态
let sheetOpen = false;
let sheetWasOpen = false;
let editingTxId: string | null = null;
let sheetType: "expense" | "income" | "transfer" = "expense";
let sheetStatus: "paid" | "pending" = "paid";
let sheetCatId = "c_food";
let sheetAccId = "acc_wx";
let sheetTargetAccId = "acc_credit";
let sheetExpr = "";
let sheetNote = "";

// 银行卡/钱包账户编辑弹窗状态
let accModalOpen = false;
let accModalWasOpen = false;
let editingAccId: string | null = null;
let accDraftName = "";
let accDraftType: LedgerAccount["type"] = "debit";
let accDraftBalance = "";
let accDraftIcon = "🏦";
let accDraftColor = "#2d4cc8";

function triggerHaptic(kind: "soft" | "confirm" = "soft"): void {
  try {
    const w = window as unknown as { harmonyBridge?: { haptic?: (k: string) => void } };
    w.harmonyBridge?.haptic?.(kind);
  } catch { /* ignore */ }
}

function animateCloseMask(hostId: string, maskSelector: string, onDone: () => void): void {
  const host = document.getElementById(hostId);
  const mask = host?.querySelector<HTMLElement>(maskSelector);
  if (!host || !mask) {
    if (host) host.innerHTML = "";
    onDone();
    return;
  }
  mask.classList.remove("is-open");
  mask.classList.add("is-closing");
  window.setTimeout(() => {
    if (mask.isConnected) host.innerHTML = "";
    onDone();
  }, 240);
}

/**
 * 鸿蒙底部弹窗手势下拉关闭（带实时跟手阻尼 + 松手弹性回弹/收起）
 */
function attachSheetSwipeDismiss(
  sheet: HTMLElement | null,
  mask: HTMLElement | null,
  onDismiss: () => void
): void {
  if (!sheet || !mask) return;
  let dragging = false;
  let startY = 0;
  let curDy = 0;

  const canStart = (target: EventTarget | null): boolean => {
    const el = target as HTMLElement | null;
    if (!el) return false;
    if (el.closest(".sheet-drag-handle, .ledger-sheet-head, .acc-sheet-head")) return true;
    return sheet.scrollTop <= 0 && !el.closest("input, button, .ledger-keypad");
  };

  sheet.addEventListener("pointerdown", (e: PointerEvent) => {
    if (!canStart(e.target)) return;
    dragging = true;
    startY = e.clientY;
    curDy = 0;
    sheet.style.transition = "none";
  });

  sheet.addEventListener("pointermove", (e: PointerEvent) => {
    if (!dragging) return;
    const dy = e.clientY - startY;
    if (dy <= 0) {
      curDy = 0;
      sheet.style.transform = "translate3d(0, 0, 0)";
      return;
    }
    curDy = dy;
    sheet.style.transform = `translate3d(0, ${dy}px, 0)`;
    mask.style.opacity = String(Math.max(0.25, 1 - dy / 360));
  });

  const endDrag = () => {
    if (!dragging) return;
    dragging = false;
    sheet.style.transition = "";
    mask.style.opacity = "";
    if (curDy > 72) {
      sheet.style.transform = "";
      onDismiss();
    } else {
      sheet.style.transform = "";
    }
  };

  sheet.addEventListener("pointerup", endDrag);
  sheet.addEventListener("pointercancel", endDrag);
}

const ACCOUNT_ICONS = ["🏦", "💳", "💬", "💠", "💰", "🪙", "🏧", "📱", "🧧", "💎", "🛡️", "⭐"];
const ACCOUNT_COLORS: Array<{ color: string; bg: string; light: boolean; label: string }> = [
  { color: "#2d4cc8", bg: "linear-gradient(135deg, #2d4cc8 0%, #3b5bdb 100%)", light: false, label: "深海蓝" },
  { color: "#2563eb", bg: "linear-gradient(135deg, #1d4ed8 0%, #3b82f6 100%)", light: false, label: "科技蓝" },
  { color: "#16a34a", bg: "linear-gradient(135deg, #15803d 0%, #22c55e 100%)", light: false, label: "翡翠绿" },
  { color: "#7c3aed", bg: "linear-gradient(135deg, #6d28d9 0%, #8b5cf6 100%)", light: false, label: "星云紫" },
  { color: "#d97706", bg: "linear-gradient(135deg, #b45309 0%, #f59e0b 100%)", light: false, label: "琥珀金" },
  { color: "#e11d48", bg: "linear-gradient(135deg, #be123c 0%, #f43f5e 100%)", light: false, label: "绯红" },
  { color: "#334155", bg: "linear-gradient(135deg, #1e293b 0%, #475569 100%)", light: false, label: "黑曜灰" }
];

const ACCOUNT_TYPE_LABELS: Record<LedgerAccount["type"], string> = {
  debit: "储蓄卡",
  credit: "信用卡",
  wechat: "微信",
  alipay: "支付宝",
  cash: "现金"
};

function getAccountCardBg(color: string): string {
  const hit = ACCOUNT_COLORS.find((c) => c.color.toLowerCase() === (color || "").toLowerCase());
  return hit ? hit.bg : `linear-gradient(135deg, ${color || "#2d4cc8"} 0%, #1e293b 100%)`;
}

export function renderLedgerPage(): void {
  const state = loadLedgerState();
  const allTxs = getMergedTransactions(state);
  const monthTxs = allTxs
    .filter((tx) => {
      const d = new Date(tx.timestamp);
      return d.getFullYear() === curYear && d.getMonth() === curMonth;
    })
    .sort((a, b) => a.timestamp - b.timestamp);

  let paidExpense = 0;
  let pendingExpense = 0;
  for (const tx of monthTxs) {
    if (tx.type !== "expense") continue;
    if (tx.status === "pending") pendingExpense += tx.amountCents;
    else paidExpense += tx.amountCents;
  }
  const totalMonthExpense = paidExpense + pendingExpense;
  const paidRatio = totalMonthExpense > 0 ? Math.min(100, Math.round((paidExpense / totalMonthExpense) * 100)) : 50;

  // 1. 渲染 Tab 1：纯日历账单页（去掉概览切换按钮）
  const calRoot = document.getElementById("ledger-root");
  if (calRoot) {
    calRoot.innerHTML = `<div class="tk-page">${renderCalendarView(state, monthTxs, totalMonthExpense, paidExpense, pendingExpense)}</div>`;
    bindCalendarEvents(calRoot, state, monthTxs, paidExpense, pendingExpense);
  }

  // 2. 渲染 Tab 2：纯概览页（大扇形票根延伸至左右屏幕外 + 可拖动时间刻度尺双向联动）
  const ovRoot = document.getElementById("overview-root");
  if (ovRoot) {
    ovRoot.innerHTML = `<div class="tk-page">${renderOverviewView(state, monthTxs, totalMonthExpense, paidExpense, pendingExpense, paidRatio)}</div>`;
    bindOverviewEvents(ovRoot, state, monthTxs);
  }

  monthSlideDir = null;

  // 3. 全局单手计算器弹窗（挂载到 body，两个 Tab 均可唤起）
  renderGlobalSheet(state);
  // 4. 银行卡/钱包账户编辑弹窗
  renderAccountModal(state);
}

/**
 * Tab 1：纯图 1 图标月历 + 双联透明镂空票根（无概览切换按钮）
 */
function renderCalendarView(
  state: LedgerState,
  monthTxs: LedgerTx[],
  totalExpense: number,
  paidExpense: number,
  pendingExpense: number
): string {
  const totalParts = splitYuanParts(totalExpense);
  const daysInMonth = new Date(curYear, curMonth + 1, 0).getDate();
  const firstWeekday = new Date(curYear, curMonth, 1).getDay();
  const leadingBlanks = firstWeekday === 0 ? 6 : firstWeekday - 1;
  const today = new Date();
  const isThisMonth = today.getFullYear() === curYear && today.getMonth() === curMonth;

  const dayIconMap = new Map<number, string>();
  for (const tx of monthTxs) {
    const d = new Date(tx.timestamp).getDate();
    if (!dayIconMap.has(d)) {
      const cat = state.categories.find((c) => c.id === tx.categoryId);
      dayIconMap.set(d, tx.overrideIcon || (cat ? cat.icon : "🧾"));
    }
  }

  let cellsHtml = "";
  for (let b = 0; b < leadingBlanks; b++) {
    cellsHtml += `<div class="tk-cal-cell is-blank"></div>`;
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const icon = dayIconMap.get(d);
    const isToday = isThisMonth && today.getDate() === d;
    const isSel = selectedCalDay === d;
    cellsHtml += `
      <button type="button" class="tk-cal-cell ${icon ? "has-icon" : ""} ${isToday ? "is-today" : ""} ${isSel ? "is-selected" : ""}" data-cal-day="${d}">
        ${icon ? `<span class="tk-cal-sticker">${icon}</span>` : `<span class="tk-cal-num">${d}</span>`}
        ${isToday ? `<span class="tk-today-bar"></span>` : ""}
      </button>
    `;
  }

  const descList = [...monthTxs].sort((a, b) => b.timestamp - a.timestamp);
  const filteredList = selectedCalDay !== null
    ? descList.filter((tx) => new Date(tx.timestamp).getDate() === selectedCalDay)
    : descList;

  const slideCls = monthSlideDir === "next" ? "hm-slide-from-right" : monthSlideDir === "prev" ? "hm-slide-from-left" : "";

  return `
    <div class="tk-hero-slate">
      <div class="tk-cal-topbar">
        <div class="tk-cal-month-nav">
          <button type="button" class="tk-m-arrow-light js-prev-month">‹</button>
          <span class="tk-cal-month-title ${slideCls}">${curMonth + 1}月</span>
          <button type="button" class="tk-m-arrow-light js-next-month">›</button>
        </div>
        <div class="tk-hero-actions">
          <button type="button" class="tk-glass-circle js-open-add" title="记一笔">＋</button>
        </div>
      </div>

      <div class="tk-cal-summary ${slideCls}">
        <div>
          <div class="tk-cal-count">${monthTxs.length} 笔</div>
          <div class="tk-cal-big">¥${totalParts.intPart}<small>${totalParts.decPart}</small></div>
        </div>
        <div class="tk-cal-pending">待扣 ¥${fmtYuan(pendingExpense)}</div>
      </div>

      <div class="tk-cal-card">
        <div class="tk-cal-weekdays">
          <span>一</span><span>二</span><span>三</span><span>四</span><span>五</span><span>六</span><span>日</span>
        </div>
        <div class="tk-cal-grid ${slideCls}">${cellsHtml}</div>
      </div>
    </div>

    <div class="tk-cal-list-wrap" id="tk-cal-list-wrap">
      <div class="tk-cal-list-head">
        <span>${selectedCalDay ? `${curMonth + 1}月${selectedCalDay}日 账单` : `${curMonth + 1}月 全部账单`}</span>
        <span>${selectedCalDay ? `<button type="button" id="tk-clear-day" class="tk-text-link">显示整月</button>` : `已扣 ¥${fmtYuan(paidExpense)} · 待扣 ¥${fmtYuan(pendingExpense)}`}</span>
      </div>
      ${renderTicketList(state, filteredList)}
    </div>
  `;
}

/**
 * Tab 2：纯图 3 概览页（大张力扇形延伸至左右屏幕外 + 可拖动时间刻度尺实时跟随 + 双列彩色钱包卡）
 */
function renderOverviewView(
  state: LedgerState,
  monthTxs: LedgerTx[],
  totalExpense: number,
  paidExpense: number,
  pendingExpense: number,
  paidRatio: number
): string {
  const expenseList = monthTxs.filter((t) => t.type === "expense");
  const maxIdx = Math.max(0, expenseList.length - 1);
  if (fanPos > maxIdx) fanPos = maxIdx;
  if (fanPos < 0) fanPos = 0;

  const activeIdx = Math.round(fanPos);
  const focusTx = expenseList[activeIdx] || null;
  const focusDate = focusTx ? new Date(focusTx.timestamp) : new Date();
  const totalParts = splitYuanParts(totalExpense);

  const heroTitle = formatRelativeDay(focusTx ? focusDate : null);
  const heroSub = `${WEEK_LABELS[focusDate.getDay()]} · ${focusDate.getMonth() + 1}月${focusDate.getDate()}日`;

  // 真实渲染每一张账单为分散大扇形票根（左右自然延伸出屏幕外！）
  const fanCardsHtml = expenseList.length === 0
    ? `<div class="tk-fan-card is-empty" style="background:${PAPER_TINTS[0]}">
         <div class="tk-fan-badge">🧾</div>
         <div class="tk-fan-name">点击右上角 ＋ 记一笔</div>
       </div>`
    : expenseList
        .map((tx, idx) => {
          const cat = state.categories.find((c) => c.id === tx.categoryId);
          const d = new Date(tx.timestamp);
          const parts = splitYuanParts(tx.amountCents);
          const tint = PAPER_TINTS[idx % PAPER_TINTS.length];
          const badgeIcon = tx.overrideIcon || (cat ? cat.icon : "🧾");
          return `
            <div class="tk-fan-card" data-fan-idx="${idx}" data-tx-id="${tx.id}" style="background:${tint}">
              <div class="tk-fan-badge">${badgeIcon}</div>
              <div class="tk-fan-name">${escapeHtml(tx.note || (cat ? cat.name : "账单"))}</div>
              <div class="tk-fan-date">${d.getMonth() + 1}月${d.getDate()}日 ${WEEK_LABELS[d.getDay()]}</div>
              <div class="tk-fan-dash"></div>
              <div class="tk-fan-price">¥${parts.intPart}<small>${parts.decPart}</small></div>
              <div class="tk-fan-hint">${tx.status === "pending" ? "待扣" : "已扣"}</div>
            </div>
          `;
        })
        .join("");

  // 构建可拖动时间刻度尺（每个刻度对应一张票根的日期，带细刻度线）
  const rulerItemsHtml = expenseList
    .map((tx, idx) => {
      const d = new Date(tx.timestamp);
      return `
        <div class="tk-ruler-slot" data-slot-idx="${idx}">
          <div class="tk-ruler-subticks"><i></i><i></i><i class="is-major"></i><i></i><i></i></div>
          <span class="tk-ruler-day">${d.getDate()}</span>
        </div>
      `;
    })
    .join("");

  const walletCardsHtml = state.accounts
    .map((acc) => {
      const bal = acc.type === "credit" ? -Math.abs(acc.balanceCents) : acc.balanceCents;
      const parts = splitYuanParts(Math.abs(bal));
      const cardBg = getAccountCardBg(acc.color);
      return `
        <div class="tk-wallet-card tk-wallet-custom" data-acc-id="${acc.id}" style="background:${cardBg}">
          <div class="tk-wallet-head">
            <span class="tk-wallet-icon">${acc.icon}</span>
            <span class="tk-wallet-name">${escapeHtml(acc.name)}</span>
            <span class="tk-wallet-edit-badge" title="编辑账户">✎</span>
          </div>
          <div class="tk-wallet-amount">
            <span>${bal < 0 ? "-" : ""}¥${parts.intPart}</span><small>${parts.decPart}</small>
          </div>
          <div class="tk-wallet-sub">${acc.type === "credit" ? "信用待还 · 点击编辑" : `${ACCOUNT_TYPE_LABELS[acc.type] || "账户"} · 点击编辑`}</div>
        </div>
      `;
    })
    .join("");

  const descRecent = [...monthTxs].sort((a, b) => b.timestamp - a.timestamp).slice(0, 6);

  return `
    <div class="tk-hero-warm">
      <div class="tk-hero-top">
        <div>
          <div class="tk-hero-title" id="tk-ov-title">${heroTitle}</div>
          <div class="tk-hero-sub" id="tk-ov-sub">${heroSub}</div>
        </div>
        <div class="tk-hero-actions">
          <button type="button" class="tk-glass-circle js-open-add" title="记一笔">＋</button>
        </div>
      </div>

      <!-- 大张力分散扇形票根舞台（左右自然延伸出屏幕外） -->
      <div class="tk-fan-stage" id="tk-fan-stage">
        ${fanCardsHtml}
      </div>

      <!-- 可拖动时间刻度尺（拖动下方时间条，上方扇形逐帧跟随） -->
      <div class="tk-ruler-interactive" id="tk-ruler-interactive">
        <div class="tk-ruler-needle"></div>
        <div class="tk-ruler-strip" id="tk-ruler-strip">
          ${rulerItemsHtml}
        </div>
        <div class="tk-ruler-drag-tip">← 左右拖动时间刻度尺切换票根 →</div>
      </div>
    </div>

    <div class="tk-overview-panel">
      <div class="tk-panel-handle"></div>
      <div class="tk-month-row">
        <div>
          <div class="tk-month-cap">
            <button type="button" class="tk-m-arrow js-prev-month">‹</button>
            <span>${curMonth + 1}月</span>
            <button type="button" class="tk-m-arrow js-next-month">›</button>
          </div>
          <div class="tk-month-big">¥${totalParts.intPart}<small>${totalParts.decPart}</small></div>
        </div>
        <span class="tk-month-count">${monthTxs.length} 笔</span>
      </div>

      <div class="tk-split-bar">
        <div class="tk-split-paid" style="width:${Math.max(24, Math.min(76, paidRatio))}%">
          <span>已扣</span>
          <strong>¥${fmtYuan(paidExpense)}</strong>
        </div>
        <div class="tk-split-pending">
          <span>待扣</span>
          <strong>¥${fmtYuan(pendingExpense)}</strong>
        </div>
      </div>

      <div class="tk-wallet-section-head">
        <span class="tk-wallet-section-title">银行卡与钱包账户</span>
        <button type="button" class="tk-wallet-add-btn" id="tk-add-account-btn">＋ 添加账户</button>
      </div>
      <div class="tk-wallet-grid">${walletCardsHtml}</div>
    </div>

    <div class="tk-section-title">
      <span>近期票根明细</span>
    </div>
    ${renderTicketList(state, descRecent)}
  `;
}

function formatRelativeDay(d: Date | null): string {
  if (!d) return `${curMonth + 1}月账单`;
  const today = new Date();
  const t0 = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
  const t1 = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((t1 - t0) / 86400000);
  if (diff > 0) return `${diff} 天后`;
  if (diff === 0) return "今天";
  return `${Math.abs(diff)} 天前`;
}

/**
 * 真正透明镂空缺口的双联票根卡片（无突兀实心圆点）
 */
function renderTicketList(state: LedgerState, list: LedgerTx[]): string {
  if (list.length === 0) {
    return `<div class="ledger-empty">🎫 暂无账单票根，点击右上角「＋」记一笔</div>`;
  }
  return list
    .map((tx, idx) => {
      const cat = state.categories.find((c) => c.id === tx.categoryId);
      const acc = state.accounts.find((a) => a.id === tx.accountId);
      const d = new Date(tx.timestamp);
      const isPaid = tx.status !== "pending";
      const prefix = tx.type === "income" ? "+" : "";
      const delayMs = Math.min(idx, 6) * 32;
      const ticketIcon = tx.overrideIcon || (tx.type === "transfer" ? "⇄" : (cat ? cat.icon : "🧾"));
      const accLabel = tx.overrideAccName || (acc ? acc.name : "");
      const catLabel = tx.overrideCatName || (cat ? cat.name : "转账");
      return `
        <div class="tk-ticket-card tk-stagger-in" style="animation-delay:${delayMs}ms" data-tx-id="${tx.id}">
          <div class="tk-ticket-left">
            <div class="tk-ticket-icon">${ticketIcon}</div>
            <div class="tk-ticket-info">
              <div class="tk-ticket-title">${escapeHtml(tx.note || (cat ? cat.name : "日常账单"))}</div>
              <div class="tk-ticket-meta">
                <span>${d.getMonth() + 1}月${d.getDate()}日 ${WEEK_LABELS[d.getDay()]}</span>
                <span class="tk-ticket-acc-tag">${escapeHtml(accLabel)}</span>
              </div>
            </div>
            ${isPaid ? `<div class="tk-stamp"><span>已扣</span></div>` : `<div class="tk-stamp is-pending"><span>待扣</span></div>`}
          </div>
          <div class="tk-ticket-stub ${isPaid ? "is-paid-stub" : ""}">
            <div class="tk-stub-amount">${prefix}¥${fmtYuan(tx.amountCents)}</div>
            <div class="tk-stub-sub">${escapeHtml(catLabel)}</div>
          </div>
        </div>
      `;
    })
    .join("");
}

/**
 * 逐帧更新大扇形票根几何变换 + 刻度尺同步偏移（零 DOM 重建，120fps 丝滑！）
 */
function applyFanLayout(ovRoot: HTMLElement, expenseList: LedgerTx[], pos: number, animate: boolean): void {
  const cards = ovRoot.querySelectorAll<HTMLElement>(".tk-fan-card[data-fan-idx]");
  cards.forEach((card) => {
    const idx = parseInt(card.dataset.fanIdx || "0", 10);
    const offset = idx - pos;
    const absOff = Math.abs(offset);
    // 大幅左右分散，延伸至左右屏幕外
    const tx = offset * 108;
    const ty = absOff * absOff * 16;
    const rot = offset * 15;
    const scale = Math.max(0.76, 1 - absOff * 0.065);
    const z = 30 - Math.round(absOff * 5);
    const opacity = absOff > 3.2 ? 0 : Math.max(0.55, 1 - absOff * 0.14);

    card.style.transition = animate ? "transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease" : "none";
    card.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) rotate(${rot.toFixed(1)}deg) scale(${scale.toFixed(3)})`;
    card.style.zIndex = String(z);
    card.style.opacity = String(opacity);
  });

  // 同步拖动下方时间刻度尺，让当前焦点刻度精确对准正中红色指针
  const strip = ovRoot.querySelector<HTMLElement>("#tk-ruler-strip");
  const slotWidth = 64;
  if (strip) {
    const shiftX = -pos * slotWidth;
    strip.style.transition = animate ? "transform 0.28s cubic-bezier(0.22, 1, 0.36, 1)" : "none";
    strip.style.transform = `translate3d(${shiftX.toFixed(1)}px, 0, 0)`;
  }

  const nearest = Math.max(0, Math.min(expenseList.length - 1, Math.round(pos)));
  ovRoot.querySelectorAll<HTMLElement>(".tk-ruler-slot").forEach((slot) => {
    const sIdx = parseInt(slot.dataset.slotIdx || "0", 10);
    slot.classList.toggle("is-active", sIdx === nearest);
  });

  const focusTx = expenseList[nearest];
  if (focusTx) {
    const d = new Date(focusTx.timestamp);
    const titleEl = ovRoot.querySelector<HTMLElement>("#tk-ov-title");
    const subEl = ovRoot.querySelector<HTMLElement>("#tk-ov-sub");
    const nextTitle = formatRelativeDay(d);
    const nextSub = `${WEEK_LABELS[d.getDay()]} · ${d.getMonth() + 1}月${d.getDate()}日`;
    const changed = lastFanNearestIdx !== -1 && lastFanNearestIdx !== nearest;
    lastFanNearestIdx = nearest;

    if (titleEl && titleEl.textContent !== nextTitle) {
      titleEl.textContent = nextTitle;
      if (changed) {
        titleEl.classList.remove("hm-tick-text");
        void titleEl.offsetWidth;
        titleEl.classList.add("hm-tick-text");
      }
    }
    if (subEl && subEl.textContent !== nextSub) {
      subEl.textContent = nextSub;
      if (changed) {
        subEl.classList.remove("hm-tick-text");
        void subEl.offsetWidth;
        subEl.classList.add("hm-tick-text");
      }
    }
    if (changed) {
      triggerHaptic("soft");
    }
  }
}

function bindCalendarEvents(
  root: HTMLElement,
  state: LedgerState,
  monthTxs: LedgerTx[],
  paidExpense: number,
  pendingExpense: number
): void {
  bindCommonNavAndTicketEvents(root, state);

  const updateDayListInPlace = () => {
    root.querySelectorAll<HTMLElement>("[data-cal-day]").forEach((btn) => {
      const d = parseInt(btn.dataset.calDay || "0", 10);
      btn.classList.toggle("is-selected", selectedCalDay === d);
    });
    const listWrap = root.querySelector<HTMLElement>("#tk-cal-list-wrap");
    if (!listWrap) return;
    const descList = [...monthTxs].sort((a, b) => b.timestamp - a.timestamp);
    const filteredList = selectedCalDay !== null
      ? descList.filter((tx) => new Date(tx.timestamp).getDate() === selectedCalDay)
      : descList;
    listWrap.innerHTML = `
      <div class="tk-cal-list-head hm-fade-in">
        <span>${selectedCalDay ? `${curMonth + 1}月${selectedCalDay}日 账单` : `${curMonth + 1}月 全部账单`}</span>
        <span>${selectedCalDay ? `<button type="button" id="tk-clear-day" class="tk-text-link">显示整月</button>` : `已扣 ¥${fmtYuan(paidExpense)} · 待扣 ¥${fmtYuan(pendingExpense)}`}</span>
      </div>
      ${renderTicketList(state, filteredList)}
    `;
    listWrap.querySelector("#tk-clear-day")?.addEventListener("click", () => {
      triggerHaptic("soft");
      selectedCalDay = null;
      updateDayListInPlace();
    });
    listWrap.querySelectorAll<HTMLElement>(".tk-ticket-card").forEach((card) => {
      card.addEventListener("click", () => {
        openEditModalById(state, card.dataset.txId || "");
      });
    });
  };

  root.querySelector("#tk-clear-day")?.addEventListener("click", () => {
    triggerHaptic("soft");
    selectedCalDay = null;
    updateDayListInPlace();
  });
  root.querySelectorAll<HTMLElement>("[data-cal-day]").forEach((btn) => {
    btn.addEventListener("click", () => {
      triggerHaptic("soft");
      const d = parseInt(btn.dataset.calDay || "0", 10);
      selectedCalDay = selectedCalDay === d ? null : d;
      updateDayListInPlace();
    });
  });
}

function bindOverviewEvents(root: HTMLElement, state: LedgerState, monthTxs: LedgerTx[]): void {
  bindCommonNavAndTicketEvents(root, state);

  const expenseList = monthTxs.filter((t) => t.type === "expense");
  const maxPos = Math.max(0, expenseList.length - 1);
  lastFanNearestIdx = Math.max(0, Math.min(maxPos, Math.round(fanPos)));

  // 初始先轻收拢一帧，再用鸿蒙弹簧丝滑展开成宽扇形
  const cards = root.querySelectorAll<HTMLElement>(".tk-fan-card[data-fan-idx]");
  cards.forEach((card) => {
    card.style.transition = "none";
    card.style.transform = "translate3d(0, 18px, 0) scale(0.92)";
    card.style.opacity = "0.2";
  });
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      applyFanLayout(root, expenseList, fanPos, true);
    });
  });

  // 双向拖拽绑定器：拖动下方刻度尺 OR 直接滑动上方扇形，双方 100% 同步实时跟随！
  const attachDrag = (el: HTMLElement | null, pixelsPerCard: number, allowTapSelect: boolean) => {
    if (!el || expenseList.length <= 1) return;
    let dragging = false;
    let startX = 0;
    let startPos = fanPos;
    let moved = false;

    el.addEventListener("pointerdown", (e: PointerEvent) => {
      dragging = true;
      moved = false;
      startX = e.clientX;
      startPos = fanPos;
      el.setPointerCapture?.(e.pointerId);
    });

    el.addEventListener("pointermove", (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - startX;
      if (Math.abs(dx) > 4) moved = true;
      const nextPos = Math.max(-0.35, Math.min(maxPos + 0.35, startPos - dx / pixelsPerCard));
      fanPos = nextPos;
      applyFanLayout(root, expenseList, fanPos, false);
    });

    const finishDrag = (e: PointerEvent) => {
      if (!dragging) return;
      dragging = false;
      el.releasePointerCapture?.(e.pointerId);
      if (!moved && allowTapSelect) {
        const cardEl = (e.target as HTMLElement).closest<HTMLElement>(".tk-fan-card[data-fan-idx]");
        if (cardEl) {
          const idx = parseInt(cardEl.dataset.fanIdx || "0", 10);
          if (idx === Math.round(fanPos)) {
            openEditModalById(state, cardEl.dataset.txId || "");
            return;
          }
          fanPos = idx;
          applyFanLayout(root, expenseList, fanPos, true);
          return;
        }
      }
      fanPos = Math.max(0, Math.min(maxPos, Math.round(fanPos)));
      applyFanLayout(root, expenseList, fanPos, true);
    };

    el.addEventListener("pointerup", finishDrag);
    el.addEventListener("pointercancel", finishDrag);
  };

  // 下方时间刻度尺拖动（64px = 1 格，拖拽极其跟手）
  attachDrag(root.querySelector<HTMLElement>("#tk-ruler-interactive"), 64, false);
  // 上方扇形区域也可直接左右滑动或点两侧票根切换
  attachDrag(root.querySelector<HTMLElement>("#tk-fan-stage"), 95, true);

  // 点击钱包卡片打开银行卡/账户编辑弹窗
  root.querySelectorAll<HTMLElement>(".tk-wallet-card").forEach((card) => {
    card.addEventListener("click", () => {
      const acc = state.accounts.find((a) => a.id === card.dataset.accId);
      if (!acc) return;
      editingAccId = acc.id;
      accDraftName = acc.name;
      accDraftType = acc.type;
      accDraftBalance = (Math.abs(acc.balanceCents) / 100).toFixed(2);
      accDraftIcon = acc.icon || "🏦";
      accDraftColor = acc.color || "#2d4cc8";
      accModalOpen = true;
      renderAccountModal(state);
    });
  });

  // 添加新银行卡/账户按钮
  root.querySelector("#tk-add-account-btn")?.addEventListener("click", () => {
    editingAccId = null;
    accDraftName = "";
    accDraftType = "debit";
    accDraftBalance = "0.00";
    accDraftIcon = "🏦";
    accDraftColor = "#2d4cc8";
    accModalOpen = true;
    renderAccountModal(state);
  });
}

function openEditModalById(state: LedgerState, txId: string): void {
  if (txId.startsWith("db_item_")) {
    const numId = parseInt(txId.slice("db_item_".length), 10);
    const dbItem = browserDb.getItems().find((i) => i.id === numId);
    if (dbItem) {
      showItemModal(dbItem);
    }
    return;
  }
  if (txId.startsWith("db_inc_")) {
    showToast("此记录来自 CSV 导入的回款/入账流水");
    return;
  }
  const tx = state.transactions.find((t) => t.id === txId);
  if (!tx) return;
  editingTxId = tx.id;
  sheetType = tx.type;
  sheetStatus = tx.status === "pending" ? "pending" : "paid";
  sheetCatId = tx.categoryId;
  sheetAccId = tx.accountId;
  sheetTargetAccId = tx.targetAccountId || "acc_credit";
  sheetExpr = (tx.amountCents / 100).toFixed(2);
  sheetNote = tx.note;
  sheetOpen = true;
  renderGlobalSheet(state);
}

function bindCommonNavAndTicketEvents(root: HTMLElement, state: LedgerState): void {
  root.querySelectorAll(".js-prev-month").forEach((btn) => {
    btn.addEventListener("click", () => {
      triggerHaptic("soft");
      const d = new Date(curYear, curMonth - 1, 1);
      curYear = d.getFullYear();
      curMonth = d.getMonth();
      monthSlideDir = "prev";
      fanPos = 0;
      selectedCalDay = null;
      renderLedgerPage();
    });
  });
  root.querySelectorAll(".js-next-month").forEach((btn) => {
    btn.addEventListener("click", () => {
      triggerHaptic("soft");
      const d = new Date(curYear, curMonth + 1, 1);
      curYear = d.getFullYear();
      curMonth = d.getMonth();
      monthSlideDir = "next";
      fanPos = 0;
      selectedCalDay = null;
      renderLedgerPage();
    });
  });
  root.querySelectorAll(".js-open-add").forEach((btn) => {
    btn.addEventListener("click", () => {
      editingTxId = null;
      sheetType = "expense";
      sheetStatus = "paid";
      sheetCatId = "c_food";
      sheetAccId = "acc_wx";
      sheetExpr = "";
      sheetNote = "";
      sheetOpen = true;
      renderGlobalSheet(state);
    });
  });
  root.querySelectorAll<HTMLElement>(".tk-ticket-card").forEach((card) => {
    card.addEventListener("click", () => {
      openEditModalById(state, card.dataset.txId || "");
    });
  });
}

function renderGlobalSheet(state: LedgerState): void {
  let host = document.getElementById("ledger-sheet-host");
  if (!host) {
    host = document.createElement("div");
    host.id = "ledger-sheet-host";
    document.body.appendChild(host);
  }
  if (!sheetOpen) {
    if (sheetWasOpen) {
      sheetWasOpen = false;
      animateCloseMask("ledger-sheet-host", "#ledger-sheet-mask", () => {});
    } else {
      host.innerHTML = "";
    }
    return;
  }

  const animateEnter = !sheetWasOpen;
  sheetWasOpen = true;
  if (animateEnter) triggerHaptic("soft");

  const cats = sheetType === "transfer" ? [] : state.categories.filter((c) => c.type === sheetType);
  const catGrid = cats
    .map((c) => `
      <button type="button" class="ledger-cat-btn ${sheetCatId === c.id ? "active" : ""}" data-cat-id="${c.id}">
        <span class="ledger-cat-emoji">${c.icon}</span>
        <span class="ledger-cat-name">${escapeHtml(c.name)}</span>
      </button>
    `)
    .join("");

  const accPills = state.accounts
    .map((a) => `<button type="button" class="ledger-pill ${sheetAccId === a.id ? "active" : ""}" data-pick-acc="${a.id}">${escapeHtml(a.name)}</button>`)
    .join("");

  const preview = evalExprCents(sheetExpr);
  const keys = ["7", "8", "9", "DEL", "4", "5", "6", "+", "1", "2", "3", "-", ".", "0", "C", editingTxId ? "保存" : "完成"];

  host.innerHTML = `
    <div class="ledger-sheet-mask ${animateEnter ? "" : "is-open"}" id="ledger-sheet-mask">
      <div class="ledger-sheet" id="ledger-sheet">
        <div class="sheet-drag-handle" aria-hidden="true"></div>
        <div class="ledger-sheet-head">
          <div class="ledger-type-tabs">
            <button type="button" class="ledger-type-tab ${sheetType === "expense" ? "active" : ""}" data-stype="expense">支出</button>
            <button type="button" class="ledger-type-tab ${sheetType === "income" ? "active" : ""}" data-stype="income">收入</button>
            <button type="button" class="ledger-type-tab ${sheetType === "transfer" ? "active" : ""}" data-stype="transfer">转账</button>
          </div>
          <div class="ledger-sheet-actions">
            <button type="button" id="ledger-toggle-status" class="ledger-pill ${sheetStatus === "pending" ? "active" : ""}">${sheetStatus === "paid" ? "✓ 已扣" : "⏳ 待扣"}</button>
            ${editingTxId ? `<button type="button" id="ledger-del-tx" class="ledger-del-btn">删除</button>` : ""}
            <button type="button" id="ledger-close-sheet" class="ledger-close-btn">✕</button>
          </div>
        </div>

        <div id="ledger-cat-wrap" class="${sheetType === "transfer" ? "is-collapsed" : ""}">
          ${sheetType !== "transfer" ? `<div class="ledger-cat-grid">${catGrid}</div>` : ""}
        </div>

        <div class="ledger-acc-pick">
          <span class="ledger-pick-lbl">账户:</span>
          ${accPills}
        </div>

        <div class="ledger-input-bar">
          <input type="text" id="ledger-note-input" class="ledger-note-input" placeholder="名称 / 备注（如：中国电信宽带、瑞幸咖啡）..." value="${escapeHtml(sheetNote)}" />
          <div class="ledger-expr-display" id="ledger-expr-display">
            <div class="ledger-expr-main" id="ledger-expr-main">${escapeHtml(sheetExpr || "0.00")}</div>
            <div class="ledger-expr-sub" id="ledger-expr-sub">${/[+\-×÷]/.test(sheetExpr) ? `= ¥${fmtYuan(preview)}` : ""}</div>
          </div>
        </div>

        <div class="ledger-keypad">
          ${keys.map((k) => `<button type="button" class="ledger-key ${k === "完成" || k === "保存" ? "is-confirm" : ""}" data-key="${k}">${k}</button>`).join("")}
        </div>
      </div>
    </div>
  `;

  const maskEl = host.querySelector<HTMLElement>("#ledger-sheet-mask");
  const sheetEl = host.querySelector<HTMLElement>("#ledger-sheet");

  if (animateEnter) {
    requestAnimationFrame(() => {
      maskEl?.classList.add("is-open");
    });
  }

  const closeSheet = () => {
    sheetOpen = false;
    renderGlobalSheet(state);
  };

  attachSheetSwipeDismiss(sheetEl, maskEl, closeSheet);

  const syncExprInPlace = () => {
    const mainEl = host?.querySelector<HTMLElement>("#ledger-expr-main");
    const subEl = host?.querySelector<HTMLElement>("#ledger-expr-sub");
    if (mainEl) {
      mainEl.textContent = sheetExpr || "0.00";
      mainEl.classList.remove("hm-num-pop");
      void mainEl.offsetWidth;
      mainEl.classList.add("hm-num-pop");
    }
    if (subEl) {
      subEl.textContent = /[+\-×÷]/.test(sheetExpr) ? `= ¥${fmtYuan(evalExprCents(sheetExpr))}` : "";
    }
  };

  const syncAccPillsInPlace = () => {
    host?.querySelectorAll<HTMLElement>("[data-pick-acc]").forEach((b) => {
      b.classList.toggle("active", b.dataset.pickAcc === sheetAccId);
    });
  };

  const bindCatButtons = () => {
    host?.querySelectorAll<HTMLElement>(".ledger-cat-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        triggerHaptic("soft");
        sheetCatId = btn.dataset.catId || "c_food";
        host?.querySelectorAll<HTMLElement>(".ledger-cat-btn").forEach((b) => {
          b.classList.toggle("active", b.dataset.catId === sheetCatId);
        });
        const cat = state.categories.find((c) => c.id === sheetCatId);
        if (!editingTxId && cat?.defaultAccountId) {
          sheetAccId = cat.defaultAccountId;
          syncAccPillsInPlace();
        }
      });
    });
  };

  maskEl?.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).id === "ledger-sheet-mask") closeSheet();
  });
  host.querySelector("#ledger-close-sheet")?.addEventListener("click", closeSheet);
  host.querySelector("#ledger-toggle-status")?.addEventListener("click", (e) => {
    triggerHaptic("soft");
    sheetStatus = sheetStatus === "paid" ? "pending" : "paid";
    const btn = e.currentTarget as HTMLElement;
    btn.classList.toggle("active", sheetStatus === "pending");
    btn.textContent = sheetStatus === "paid" ? "✓ 已扣" : "⏳ 待扣";
  });
  host.querySelectorAll<HTMLElement>(".ledger-type-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      triggerHaptic("soft");
      const nextType = btn.dataset.stype as "expense" | "income" | "transfer";
      if (nextType === sheetType) return;
      sheetType = nextType;
      if (sheetType === "expense") sheetCatId = "c_food";
      if (sheetType === "income") sheetCatId = "i_salary";
      host?.querySelectorAll<HTMLElement>(".ledger-type-tab").forEach((b) => {
        b.classList.toggle("active", b.dataset.stype === sheetType);
      });
      const catWrap = host?.querySelector<HTMLElement>("#ledger-cat-wrap");
      if (catWrap) {
        if (sheetType === "transfer") {
          catWrap.classList.add("is-collapsed");
          catWrap.innerHTML = "";
        } else {
          catWrap.classList.remove("is-collapsed");
          const nextCats = state.categories.filter((c) => c.type === sheetType);
          catWrap.innerHTML = `<div class="ledger-cat-grid hm-fade-in">${nextCats
            .map((c) => `
              <button type="button" class="ledger-cat-btn ${sheetCatId === c.id ? "active" : ""}" data-cat-id="${c.id}">
                <span class="ledger-cat-emoji">${c.icon}</span>
                <span class="ledger-cat-name">${escapeHtml(c.name)}</span>
              </button>
            `)
            .join("")}</div>`;
          bindCatButtons();
        }
      }
    });
  });
  bindCatButtons();
  host.querySelectorAll<HTMLElement>("[data-pick-acc]").forEach((btn) => {
    btn.addEventListener("click", () => {
      triggerHaptic("soft");
      sheetAccId = btn.dataset.pickAcc || "acc_wx";
      syncAccPillsInPlace();
    });
  });
  host.querySelector<HTMLInputElement>("#ledger-note-input")?.addEventListener("input", (e) => {
    sheetNote = (e.target as HTMLInputElement).value;
  });

  host.querySelector("#ledger-del-tx")?.addEventListener("click", () => {
    if (!editingTxId) return;
    const idx = state.transactions.findIndex((t) => t.id === editingTxId);
    if (idx >= 0) {
      applyDelta(state, state.transactions[idx], -1);
      state.transactions.splice(idx, 1);
      if (!state.deletedIds.includes(editingTxId)) state.deletedIds.push(editingTxId);
      commitLedgerState(state);
      showToast("已删除票根并回滚余额");
    }
    sheetOpen = false;
    editingTxId = null;
    renderLedgerPage();
  });

  host.querySelectorAll<HTMLElement>(".ledger-key").forEach((btn) => {
    btn.addEventListener("click", () => {
      const k = btn.dataset.key || "";
      if (k === "完成" || k === "保存") {
        triggerHaptic("confirm");
        const cents = evalExprCents(sheetExpr);
        if (cents <= 0) {
          showToast("请输入有效金额");
          return;
        }
        const now = Date.now();
        if (editingTxId) {
          const idx = state.transactions.findIndex((t) => t.id === editingTxId);
          if (idx >= 0) {
            applyDelta(state, state.transactions[idx], -1);
            const updated: LedgerTx = {
              ...state.transactions[idx],
              type: sheetType,
              status: sheetStatus,
              amountCents: cents,
              accountId: sheetAccId,
              targetAccountId: sheetType === "transfer" ? sheetTargetAccId : "",
              categoryId: sheetType === "transfer" ? "" : sheetCatId,
              note: sheetNote.trim(),
              updatedAt: now
            };
            applyDelta(state, updated, 1);
            state.transactions[idx] = updated;
          }
          showToast("票根已更新");
        } else {
          const txDate = selectedCalDay !== null
            ? new Date(curYear, curMonth, selectedCalDay, new Date().getHours(), new Date().getMinutes()).getTime()
            : now;
          const tx: LedgerTx = {
            id: `tx_${now}_${Math.floor(Math.random() * 900 + 100)}`,
            type: sheetType,
            status: sheetStatus,
            amountCents: cents,
            accountId: sheetAccId,
            targetAccountId: sheetType === "transfer" ? sheetTargetAccId : "",
            categoryId: sheetType === "transfer" ? "" : sheetCatId,
            note: sheetNote.trim(),
            timestamp: txDate,
            updatedAt: now
          };
          applyDelta(state, tx, 1);
          state.transactions.unshift(tx);
          showToast("已生成新票根并联动余额");
        }
        commitLedgerState(state);
        sheetOpen = false;
        editingTxId = null;
        renderLedgerPage();
        return;
      }
      triggerHaptic("soft");
      if (k === "DEL") sheetExpr = sheetExpr.slice(0, -1);
      else if (k === "C") sheetExpr = "";
      else sheetExpr += k;
      syncExprInPlace();
    });
  });
}

function renderAccountModal(state: LedgerState): void {
  let host = document.getElementById("ledger-account-host");
  if (!host) {
    host = document.createElement("div");
    host.id = "ledger-account-host";
    document.body.appendChild(host);
  }
  if (!accModalOpen) {
    if (accModalWasOpen) {
      accModalWasOpen = false;
      animateCloseMask("ledger-account-host", "#acc-sheet-mask", () => {});
    } else {
      host.innerHTML = "";
    }
    return;
  }

  const animateEnter = !accModalWasOpen;
  accModalWasOpen = true;
  if (animateEnter) triggerHaptic("soft");

  const isEdit = Boolean(editingAccId);
  const typeList: LedgerAccount["type"][] = ["debit", "credit", "wechat", "alipay", "cash"];

  host.innerHTML = `
    <div class="acc-sheet-mask ${animateEnter ? "" : "is-open"}" id="acc-sheet-mask">
      <div class="acc-sheet" id="acc-sheet">
        <div class="sheet-drag-handle" aria-hidden="true"></div>
        <div class="acc-sheet-head">
          <h3>${isEdit ? "编辑银行卡 / 账户" : "添加银行卡 / 账户"}</h3>
          <button type="button" id="acc-close-btn" class="ledger-close-btn">✕</button>
        </div>

        <div class="acc-preview-card" style="background:${getAccountCardBg(accDraftColor)}">
          <div class="tk-wallet-head">
            <span class="tk-wallet-icon">${accDraftIcon}</span>
            <span class="tk-wallet-name">${escapeHtml(accDraftName || "新账户预览")}</span>
          </div>
          <div class="tk-wallet-amount">
            <span>${accDraftType === "credit" ? "-" : ""}¥${escapeHtml(accDraftBalance || "0.00")}</span>
          </div>
          <div class="tk-wallet-sub">${ACCOUNT_TYPE_LABELS[accDraftType]}</div>
        </div>

        <div class="acc-form-row">
          <label for="acc-name-input">账户名称</label>
          <input type="text" id="acc-name-input" class="acc-input" placeholder="如：招行储蓄卡、工商银行、微信零钱" value="${escapeHtml(accDraftName)}" />
        </div>

        <div class="acc-form-row">
          <label for="acc-bal-input">${accDraftType === "credit" ? "当前信用待还（元）" : "当前可用余额（元）"}</label>
          <input type="number" step="0.01" inputmode="decimal" id="acc-bal-input" class="acc-input" placeholder="0.00" value="${escapeHtml(accDraftBalance)}" />
        </div>

        <div class="acc-form-row">
          <label>账户类型</label>
          <div class="acc-type-grid">
            ${typeList.map((tp) => `<button type="button" class="acc-type-pill ${accDraftType === tp ? "active" : ""}" data-acc-type="${tp}">${ACCOUNT_TYPE_LABELS[tp]}</button>`).join("")}
          </div>
        </div>

        <div class="acc-form-row">
          <label>图标</label>
          <div class="acc-emoji-grid">
            ${ACCOUNT_ICONS.map((ic) => `<button type="button" class="acc-emoji-btn ${accDraftIcon === ic ? "active" : ""}" data-acc-icon="${ic}">${ic}</button>`).join("")}
          </div>
        </div>

        <div class="acc-form-row">
          <label>卡片配色</label>
          <div class="acc-color-grid">
            ${ACCOUNT_COLORS.map((c) => `<button type="button" class="acc-color-dot ${accDraftColor.toLowerCase() === c.color.toLowerCase() ? "active" : ""}" data-acc-color="${c.color}" style="background:${c.bg}" title="${c.label}"></button>`).join("")}
          </div>
        </div>

        <div class="acc-sheet-footer">
          ${isEdit ? `<button type="button" id="acc-quick-tx-btn" class="acc-btn-ghost">＋ 用此账户记一笔</button>` : ""}
          <div class="acc-footer-actions">
            ${isEdit && state.accounts.length > 1 ? `<button type="button" id="acc-delete-btn" class="acc-btn-danger">删除</button>` : ""}
            <button type="button" id="acc-save-btn" class="acc-btn-primary">${isEdit ? "保存修改" : "确认添加"}</button>
          </div>
        </div>
      </div>
    </div>
  `;

  const accMaskEl = host.querySelector<HTMLElement>("#acc-sheet-mask");
  const accSheetEl = host.querySelector<HTMLElement>("#acc-sheet");

  if (animateEnter) {
    requestAnimationFrame(() => {
      accMaskEl?.classList.add("is-open");
    });
  }

  const close = () => {
    accModalOpen = false;
    editingAccId = null;
    renderAccountModal(state);
  };

  attachSheetSwipeDismiss(accSheetEl, accMaskEl, close);

  const syncAccPreviewInPlace = () => {
    const card = host?.querySelector<HTMLElement>(".acc-preview-card");
    const iconEl = card?.querySelector<HTMLElement>(".tk-wallet-icon");
    const amtEl = card?.querySelector<HTMLElement>(".tk-wallet-amount span");
    const subEl = card?.querySelector<HTMLElement>(".tk-wallet-sub");
    const balLabel = host?.querySelector<HTMLElement>('label[for="acc-bal-input"]');
    if (card) card.style.background = getAccountCardBg(accDraftColor);
    if (iconEl) iconEl.textContent = accDraftIcon;
    if (amtEl) amtEl.textContent = `${accDraftType === "credit" ? "-" : ""}¥${accDraftBalance || "0.00"}`;
    if (subEl) subEl.textContent = ACCOUNT_TYPE_LABELS[accDraftType];
    if (balLabel) balLabel.textContent = accDraftType === "credit" ? "当前信用待还（元）" : "当前可用余额（元）";
  };

  accMaskEl?.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).id === "acc-sheet-mask") close();
  });
  host.querySelector("#acc-close-btn")?.addEventListener("click", close);

  host.querySelector<HTMLInputElement>("#acc-name-input")?.addEventListener("input", (e) => {
    accDraftName = (e.target as HTMLInputElement).value;
    const prevName = host?.querySelector(".acc-preview-card .tk-wallet-name");
    if (prevName) prevName.textContent = accDraftName || "新账户预览";
  });

  host.querySelector<HTMLInputElement>("#acc-bal-input")?.addEventListener("input", (e) => {
    accDraftBalance = (e.target as HTMLInputElement).value;
    const prevAmt = host?.querySelector(".acc-preview-card .tk-wallet-amount span");
    if (prevAmt) prevAmt.textContent = `${accDraftType === "credit" ? "-" : ""}¥${accDraftBalance || "0.00"}`;
  });

  host.querySelectorAll<HTMLElement>("[data-acc-type]").forEach((btn) => {
    btn.addEventListener("click", () => {
      triggerHaptic("soft");
      accDraftType = (btn.dataset.accType as LedgerAccount["type"]) || "debit";
      host?.querySelectorAll<HTMLElement>("[data-acc-type]").forEach((b) => {
        b.classList.toggle("active", b.dataset.accType === accDraftType);
      });
      syncAccPreviewInPlace();
    });
  });

  host.querySelectorAll<HTMLElement>("[data-acc-icon]").forEach((btn) => {
    btn.addEventListener("click", () => {
      triggerHaptic("soft");
      accDraftIcon = btn.dataset.accIcon || "🏦";
      host?.querySelectorAll<HTMLElement>("[data-acc-icon]").forEach((b) => {
        b.classList.toggle("active", b.dataset.accIcon === accDraftIcon);
      });
      syncAccPreviewInPlace();
    });
  });

  host.querySelectorAll<HTMLElement>("[data-acc-color]").forEach((btn) => {
    btn.addEventListener("click", () => {
      triggerHaptic("soft");
      accDraftColor = btn.dataset.accColor || "#2d4cc8";
      host?.querySelectorAll<HTMLElement>("[data-acc-color]").forEach((b) => {
        b.classList.toggle("active", (b.dataset.accColor || "").toLowerCase() === accDraftColor.toLowerCase());
      });
      syncAccPreviewInPlace();
    });
  });

  host.querySelector("#acc-quick-tx-btn")?.addEventListener("click", () => {
    const targetId = editingAccId || state.accounts[0]?.id || "acc_wx";
    accModalOpen = false;
    editingAccId = null;
    renderAccountModal(state);

    editingTxId = null;
    sheetType = "expense";
    sheetStatus = "paid";
    sheetAccId = targetId;
    sheetExpr = "";
    sheetNote = "";
    sheetOpen = true;
    renderGlobalSheet(state);
  });

  host.querySelector("#acc-delete-btn")?.addEventListener("click", () => {
    if (!editingAccId || state.accounts.length <= 1) return;
    const idx = state.accounts.findIndex((a) => a.id === editingAccId);
    if (idx >= 0) {
      const removedName = state.accounts[idx].name;
      state.accounts.splice(idx, 1);
      commitLedgerState(state);
      showToast(`已删除账户「${removedName}」`);
    }
    accModalOpen = false;
    editingAccId = null;
    renderLedgerPage();
  });

  host.querySelector("#acc-save-btn")?.addEventListener("click", () => {
    const name = accDraftName.trim();
    if (!name) {
      showToast("请输入账户名称");
      return;
    }
    const parsedYuan = parseFloat(accDraftBalance);
    const rawCents = isNaN(parsedYuan) ? 0 : Math.round(parsedYuan * 100);
    const finalCents = accDraftType === "credit" ? -Math.abs(rawCents) : rawCents;

    if (editingAccId) {
      const acc = state.accounts.find((a) => a.id === editingAccId);
      if (acc) {
        acc.name = name;
        acc.type = accDraftType;
        acc.balanceCents = finalCents;
        acc.icon = accDraftIcon;
        acc.color = accDraftColor;
      }
      showToast(`已更新账户「${name}」`);
    } else {
      state.accounts.push({
        id: `acc_${Date.now()}_${Math.floor(Math.random() * 900 + 100)}`,
        name,
        type: accDraftType,
        balanceCents: finalCents,
        icon: accDraftIcon,
        color: accDraftColor
      });
      showToast(`已添加账户「${name}」`);
    }

    commitLedgerState(state);
    accModalOpen = false;
    editingAccId = null;
    renderLedgerPage();
  });
}

export function initLedger(): void {
  _lastDbItemCount = browserDb.getItems().length;
  renderLedgerPage();

  // 监听 CSV 导入 / 物品编辑 / 清空数据等全局变更，实时同步「主页」与「账单」
  onDataChange(() => {
    if (_selfEmitting) return;
    const dbItems = browserDb.getItems();
    const grew = dbItems.length > _lastDbItemCount;
    _lastDbItemCount = dbItems.length;

    // 若刚导入了新 CSV 且当前展示月份没有导入记录，自动跳转到最新导入账单所在月份
    if (grew && dbItems.length > 0) {
      const hasInCurMonth = dbItems.some((item) => {
        if (item.archived) return false;
        const d = new Date(parseOrderTimeMs(item.order_time));
        return d.getFullYear() === curYear && d.getMonth() === curMonth;
      });
      if (!hasInCurMonth) {
        let latestTs = 0;
        for (const item of dbItems) {
          if (item.archived) continue;
          const ts = parseOrderTimeMs(item.order_time);
          if (ts > latestTs) latestTs = ts;
        }
        if (latestTs > 0) {
          const ld = new Date(latestTs);
          curYear = ld.getFullYear();
          curMonth = ld.getMonth();
          selectedCalDay = null;
          fanPos = 0;
        }
      }
    }

    renderLedgerPage();
  });
}
