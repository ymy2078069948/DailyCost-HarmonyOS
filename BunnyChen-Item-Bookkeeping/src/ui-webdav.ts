/**
 * 设置页 · WebDAV 网盘多端双向同步模块（坚果云 / Alist / Nextcloud）
 * 一次性双向无损合并：
 *  1. 日耗仓物品资产 (bookkeeping_browser_items)
 *  2. 日耗仓回款流水 (bookkeeping_browser_incomes)
 *  3. 日常记账账本与流水 (dailycost_ledger_v1)
 * 鸿蒙手机端自动经 harmonyBridge 走原生 HTTPS 请求，彻底绕开 WebView CORS 跨域限制。
 */

import { showToast } from "./utils";
import { loadLedgerState, saveLedgerState, renderLedgerPage, type LedgerState } from "./ui-ledger";

const WEBDAV_CONFIG_KEY = "dailycost_webdav_config_v1";
const BROWSER_DB_KEY = "bookkeeping_browser_items";
const BROWSER_DB_INCOME_KEY = "bookkeeping_browser_incomes";

interface WebDavConfig {
  provider: string;
  url: string;
  user: string;
  pass: string;
  lastSyncAt: number;
}

interface NativeWebDavResponse {
  status: number;
  body: string;
  error: string;
}

interface UnifiedSyncPayload {
  version: number;
  syncedAt: number;
  items: Array<Record<string, unknown>>;
  incomes: Array<Record<string, unknown>>;
  ledger: LedgerState;
}

declare global {
  interface Window {
    harmonyBridge?: {
      saveExportFile?: (fileName: string, content: string, isBase64: boolean) => void;
      webDavRequest?: (reqId: string, method: string, url: string, authHeader: string, body: string) => void;
    };
    __onHarmonyWebDavResult?: (reqId: string, status: number, body: string, error: string) => void;
  }
}

const pendingNativeRequests = new Map<string, (res: NativeWebDavResponse) => void>();

if (typeof window !== "undefined") {
  window.__onHarmonyWebDavResult = (reqId: string, status: number, body: string, error: string) => {
    const resolver = pendingNativeRequests.get(reqId);
    if (resolver) {
      pendingNativeRequests.delete(reqId);
      resolver({ status, body, error });
    }
  };
}

function loadConfig(): WebDavConfig {
  try {
    const raw = localStorage.getItem(WEBDAV_CONFIG_KEY);
    if (raw) return JSON.parse(raw) as WebDavConfig;
  } catch { /* ignore */ }
  return {
    provider: "坚果云",
    url: "https://dav.jianguoyun.com/dav/DailyCostVault/",
    user: "",
    pass: "",
    lastSyncAt: 0
  };
}

function saveConfig(cfg: WebDavConfig): void {
  try {
    localStorage.setItem(WEBDAV_CONFIG_KEY, JSON.stringify(cfg));
  } catch { /* ignore */ }
}

function buildBasicAuth(user: string, pass: string): string {
  const bytes = new TextEncoder().encode(`${user}:${pass}`);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return `Basic ${btoa(bin)}`;
}

function fileUrlFrom(cfg: WebDavConfig): string {
  let base = cfg.url.trim();
  if (!base.endsWith("/")) base += "/";
  return `${base}dailycost_sync.json`;
}

async function sendWebDavRequest(method: string, url: string, auth: string, body: string = ""): Promise<NativeWebDavResponse> {
  // 优先走鸿蒙原生 NetworkKit（零 CORS 跨域问题）
  if (window.harmonyBridge && typeof window.harmonyBridge.webDavRequest === "function") {
    return new Promise<NativeWebDavResponse>((resolve) => {
      const reqId = `dav_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
      const timer = setTimeout(() => {
        if (pendingNativeRequests.has(reqId)) {
          pendingNativeRequests.delete(reqId);
          resolve({ status: 0, body: "", error: "请求超时" });
        }
      }, 15000);
      pendingNativeRequests.set(reqId, (res) => {
        clearTimeout(timer);
        resolve(res);
      });
      window.harmonyBridge!.webDavRequest!(reqId, method, url, auth, body);
    });
  }

  // 普通浏览器环境回退 fetch
  try {
    const headers: Record<string, string> = { Authorization: auth };
    if (body) headers["Content-Type"] = "application/json; charset=utf-8";
    const resp = await fetch(url, {
      method,
      headers,
      body: method === "PUT" ? body : undefined
    });
    const text = await resp.text();
    return { status: resp.status, body: text, error: "" };
  } catch (e) {
    return { status: 0, body: "", error: String(e) };
  }
}

function safeJsonArray(key: string): Array<Record<string, unknown>> {
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch { /* ignore */ }
  return [];
}

function mergeArrayByKey(
  localArr: Array<Record<string, unknown>>,
  remoteArr: Array<Record<string, unknown>>,
  keyField: string
): { merged: Array<Record<string, unknown>>; added: number } {
  const seen = new Set<string>();
  const merged: Array<Record<string, unknown>> = [];
  for (const item of localArr) {
    const k = String(item[keyField] || item["id"] || "");
    if (k) seen.add(k);
    merged.push(item);
  }
  let added = 0;
  for (const r of remoteArr) {
    const k = String(r[keyField] || r["id"] || "");
    if (k && seen.has(k)) continue;
    if (k) seen.add(k);
    merged.push(r);
    added++;
  }
  return { merged, added };
}

function mergeLedgerStates(local: LedgerState, remote: LedgerState): { merged: LedgerState; addedTx: number } {
  const delSet = new Set<string>([...(local.deletedIds || []), ...(remote.deletedIds || [])]);
  const accMap = new Map(local.accounts.map((a) => [a.id, { ...a }]));
  for (const ra of remote.accounts || []) {
    if (!accMap.has(ra.id)) accMap.set(ra.id, { ...ra });
  }
  const txMap = new Map(local.transactions.map((t) => [t.id, t]));
  let addedTx = 0;

  for (const rtx of remote.transactions || []) {
    if (delSet.has(rtx.id)) continue;
    const ltx = txMap.get(rtx.id);
    if (!ltx) {
      txMap.set(rtx.id, rtx);
      const acc = accMap.get(rtx.accountId);
      if (acc) {
        if (rtx.type === "expense") acc.balanceCents -= rtx.amountCents;
        else if (rtx.type === "income") acc.balanceCents += rtx.amountCents;
      }
      addedTx++;
    } else if ((rtx.updatedAt || rtx.timestamp) > (ltx.updatedAt || ltx.timestamp)) {
      txMap.set(rtx.id, rtx);
    }
  }

  const merged: LedgerState = {
    ...local,
    accounts: Array.from(accMap.values()),
    transactions: Array.from(txMap.values()).filter((t) => !delSet.has(t.id)),
    deletedIds: Array.from(delSet)
  };
  return { merged, addedTx };
}

function formatSyncTime(ms: number): string {
  if (!ms) return "尚未同步";
  const d = new Date(ms);
  const hh = d.getHours() < 10 ? `0${d.getHours()}` : `${d.getHours()}`;
  const mm = d.getMinutes() < 10 ? `0${d.getMinutes()}` : `${d.getMinutes()}`;
  return `上次同步 ${d.getMonth() + 1}/${d.getDate()} ${hh}:${mm}`;
}

export function initWebDavSync(): void {
  const urlInput = document.getElementById("webdav-url") as HTMLInputElement | null;
  const userInput = document.getElementById("webdav-user") as HTMLInputElement | null;
  const passInput = document.getElementById("webdav-pass") as HTMLInputElement | null;
  const statusEl = document.getElementById("webdav-status");
  const lastEl = document.getElementById("webdav-last-sync");
  const btnTest = document.getElementById("btn-webdav-test");
  const btnSync = document.getElementById("btn-webdav-sync");

  if (!urlInput || !userInput || !passInput || !btnTest || !btnSync) return;

  const cfg = loadConfig();
  urlInput.value = cfg.url;
  userInput.value = cfg.user;
  passInput.value = cfg.pass;
  if (lastEl) lastEl.textContent = formatSyncTime(cfg.lastSyncAt);

  const readForm = (): WebDavConfig => {
    const next: WebDavConfig = {
      provider: cfg.provider,
      url: urlInput.value.trim(),
      user: userInput.value.trim(),
      pass: passInput.value.trim(),
      lastSyncAt: cfg.lastSyncAt
    };
    saveConfig(next);
    return next;
  };

  document.querySelectorAll<HTMLElement>(".webdav-preset-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      cfg.provider = btn.dataset.provider || "WebDAV";
      urlInput.value = btn.dataset.url || "";
      readForm();
      showToast(`已填入 ${cfg.provider} 预设地址`);
    });
  });

  btnTest.addEventListener("click", async () => {
    const cur = readForm();
    if (!cur.url || !cur.user || !cur.pass) {
      if (statusEl) statusEl.textContent = "请先填写 WebDAV 文件夹地址、账号与应用密码";
      return;
    }
    if (statusEl) statusEl.textContent = "正在测试连接...";
    const res = await sendWebDavRequest("OPTIONS", cur.url, buildBasicAuth(cur.user, cur.pass));
    if (res.status >= 200 && res.status < 400) {
      if (statusEl) statusEl.textContent = `✅ 连接 ${cur.provider} 成功（HTTP ${res.status}）`;
    } else if (res.status === 401) {
      if (statusEl) statusEl.textContent = "❌ 鉴权失败（401），请检查账号与应用专用密码";
    } else {
      if (statusEl) statusEl.textContent = `❌ 连接失败（HTTP ${res.status || res.error}）`;
    }
  });

  btnSync.addEventListener("click", async () => {
    const cur = readForm();
    if (!cur.url || !cur.user || !cur.pass) {
      if (statusEl) statusEl.textContent = "请先填写 WebDAV 文件夹地址、账号与应用密码";
      return;
    }
    const auth = buildBasicAuth(cur.user, cur.pass);
    const targetUrl = fileUrlFrom(cur);
    if (statusEl) statusEl.textContent = "1/3 正在拉取网盘远端数据...";

    const getRes = await sendWebDavRequest("GET", targetUrl, auth);
    if (getRes.status === 401) {
      if (statusEl) statusEl.textContent = "❌ 认证失败（401），请检查网盘应用密码";
      return;
    }
    if (getRes.status === 0) {
      if (statusEl) statusEl.textContent = `❌ 网络请求失败：${getRes.error || "请检查网络"}`;
      return;
    }

    let localItems = safeJsonArray(BROWSER_DB_KEY);
    let localIncomes = safeJsonArray(BROWSER_DB_INCOME_KEY);
    let localLedger = loadLedgerState();
    let pulledItems = 0;
    let pulledLedger = 0;

    if (getRes.status >= 200 && getRes.status < 300 && getRes.body) {
      if (statusEl) statusEl.textContent = "2/3 正在本地无损双向合并...";
      try {
        const remote = JSON.parse(getRes.body) as UnifiedSyncPayload;
        if (remote && Array.isArray(remote.items)) {
          const mItems = mergeArrayByKey(localItems, remote.items, "order_id");
          localItems = mItems.merged;
          pulledItems = mItems.added;
          localStorage.setItem(BROWSER_DB_KEY, JSON.stringify(localItems));
        }
        if (remote && Array.isArray(remote.incomes)) {
          const mInc = mergeArrayByKey(localIncomes, remote.incomes, "order_id");
          localIncomes = mInc.merged;
          localStorage.setItem(BROWSER_DB_INCOME_KEY, JSON.stringify(localIncomes));
        }
        if (remote && remote.ledger) {
          const mLed = mergeLedgerStates(localLedger, remote.ledger);
          localLedger = mLed.merged;
          pulledLedger = mLed.addedTx;
          saveLedgerState(localLedger);
        }
      } catch { /* 远端非有效 JSON 时按首次上传处理 */ }
    }

    const payload: UnifiedSyncPayload = {
      version: 1,
      syncedAt: Date.now(),
      items: localItems,
      incomes: localIncomes,
      ledger: localLedger
    };

    if (statusEl) statusEl.textContent = "3/3 正在上传合并后的最新数据到网盘...";
    const putRes = await sendWebDavRequest("PUT", targetUrl, auth, JSON.stringify(payload));
    if (putRes.status >= 200 && putRes.status < 300) {
      cfg.lastSyncAt = Date.now();
      saveConfig({ ...cur, lastSyncAt: cfg.lastSyncAt });
      if (lastEl) lastEl.textContent = formatSyncTime(cfg.lastSyncAt);
      const msg = `✅ 双向同步完成！拉取物品 ${pulledItems} 件 · 拉取记账 ${pulledLedger} 笔`;
      if (statusEl) statusEl.textContent = msg;
      showToast(msg);
      renderLedgerPage();
      if (pulledItems > 0) {
        setTimeout(() => window.location.reload(), 600);
      }
    } else if (putRes.status === 409) {
      if (statusEl) statusEl.textContent = "❌ 网盘目录不存在（409），请先在网盘中创建 DailyCostVault 文件夹";
    } else {
      if (statusEl) statusEl.textContent = `❌ 上传失败（HTTP ${putRes.status || putRes.error}）`;
    }
  });
}
