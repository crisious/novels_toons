// 내장 집필실(/writer/) ↔ 작가 스튜디오(/studio/) 탭 간 동시 저장 충돌 방지 헬퍼
// WASM 바이너리(novel_like_bg.wasm)는 건드리지 않고 JS 브리지 및 스튜디오에서 공용 사용한다.

export const WRITER_SYNC_CHANNEL = "mn_writer_sync";
export const WRITER_LOCK_KEY = "mn_writer_lock";
export const WRITER_LIBRARY_KEY = "novel_like_library";
export const WRITER_HEARTBEAT_MS = 4000;
export const WRITER_LOCK_TTL_MS = 12000;

function getStorage(customStorage) {
  if (customStorage) return customStorage;
  if (typeof globalThis === "undefined") return null;
  try {
    return globalThis.window?.localStorage || globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function createTabId(prefix = "tab") {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function readWriterLock(customStorage) {
  const s = getStorage(customStorage);
  if (!s) return { tabs: {} };
  try {
    const raw = s.getItem(WRITER_LOCK_KEY);
    if (!raw) return { tabs: {} };
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object" && parsed.tabs && typeof parsed.tabs === "object") {
      return { tabs: { ...parsed.tabs } };
    }
    if (parsed && typeof parsed === "object" && parsed.tabId) {
      return { tabs: { [parsed.tabId]: { updatedAt: Number(parsed.updatedAt) || 0, page: parsed.page || "writer" } } };
    }
    return { tabs: {} };
  } catch {
    return { tabs: {} };
  }
}

export function listActiveWriterTabs({
  now = Date.now(),
  excludeTabId = "",
  ttlMs = WRITER_LOCK_TTL_MS,
  storage,
} = {}) {
  const { tabs } = readWriterLock(storage);
  const active = [];
  for (const [tabId, meta] of Object.entries(tabs)) {
    if (excludeTabId && tabId === excludeTabId) continue;
    const ts = Number(meta?.updatedAt) || 0;
    if (ts > 0 && now - ts <= ttlMs) {
      active.push({ tabId, updatedAt: ts, page: meta?.page || "writer" });
    }
  }
  return active;
}

export function isWriterTabOpen(options = {}) {
  return listActiveWriterTabs(options).length > 0;
}

export function heartbeatWriterTab(
  tabId,
  { now = Date.now(), page = "writer", ttlMs = WRITER_LOCK_TTL_MS, storage } = {},
) {
  const s = getStorage(storage);
  if (!s || !tabId) return null;
  const { tabs } = readWriterLock(s);
  const nextTabs = {};
  for (const [id, meta] of Object.entries(tabs)) {
    const ts = Number(meta?.updatedAt) || 0;
    if (ts > 0 && now - ts <= ttlMs) nextTabs[id] = meta;
  }
  nextTabs[tabId] = { updatedAt: now, page };
  const payload = { tabs: nextTabs };
  try {
    s.setItem(WRITER_LOCK_KEY, JSON.stringify(payload));
  } catch {}
  return payload;
}

export function releaseWriterTab(tabId, { storage } = {}) {
  const s = getStorage(storage);
  if (!s || !tabId) return;
  const { tabs } = readWriterLock(s);
  if (!(tabId in tabs)) return;
  delete tabs[tabId];
  try {
    if (Object.keys(tabs).length === 0) s.removeItem(WRITER_LOCK_KEY);
    else s.setItem(WRITER_LOCK_KEY, JSON.stringify({ tabs }));
  } catch {}
}

/**
 * novel_like_library가 외부(스튜디오/백업복원/집필실)에서 갱신되었음을 BroadcastChannel로 알린다.
 */
export function notifyWriterLibraryChanged({
  source = "studio",
  tabId = "",
  reason = "update",
  updatedAt = Date.now(),
  BroadcastChannelImpl = globalThis.BroadcastChannel,
} = {}) {
  const message = { type: "library-updated", source, tabId, reason, updatedAt };
  if (typeof BroadcastChannelImpl === "function") {
    try {
      const ch = new BroadcastChannelImpl(WRITER_SYNC_CHANNEL);
      ch.postMessage(message);
      ch.close?.();
    } catch {}
  }
  return message;
}

/**
 * 집필실(/writer/) 탭의 localStorage 쓰기 충돌 가드 컨트롤러.
 * 다른 탭이 novel_like_library를 갱신했을 때 열려 있는 집필실의 구버전 메모리 자동 저장이
 * 최신 서재를 덮어쓰지 않도록 차단한다.
 */
export function createWriterWriteGuard({
  tabId = createTabId("writer"),
  storage,
  key = WRITER_LIBRARY_KEY,
  onConflict = () => {},
} = {}) {
  const s = getStorage(storage);
  let lastKnownRaw = s ? s.getItem(key) : null;
  let stale = false;
  let allowOverride = false;
  let conflictInfo = null;

  const markExternalChange = (info = {}) => {
    if (info.tabId && info.tabId === tabId) return false;
    stale = true;
    allowOverride = false;
    conflictInfo = {
      source: info.source || "other-tab",
      reason: info.reason || "external-update",
      updatedAt: info.updatedAt || Date.now(),
      tabId: info.tabId || "",
    };
    onConflict(conflictInfo);
    return true;
  };

  const shouldBlockWrite = (targetKey, nextValue) => {
    if (targetKey !== key) return false;
    if (stale && !allowOverride) return true;
    const currentRaw = s ? s.getItem(key) : lastKnownRaw;
    if (!allowOverride && currentRaw !== lastKnownRaw) {
      markExternalChange({ source: "storage-mismatch", reason: "external-write" });
      return true;
    }
    lastKnownRaw = nextValue == null ? null : String(nextValue);
    return false;
  };

  const allowOverwrite = () => {
    stale = false;
    allowOverride = true;
    conflictInfo = null;
    lastKnownRaw = s ? s.getItem(key) : lastKnownRaw;
  };

  const syncBaseline = () => {
    stale = false;
    allowOverride = false;
    conflictInfo = null;
    lastKnownRaw = s ? s.getItem(key) : null;
  };

  const getState = () => ({ stale, allowOverride, conflictInfo, tabId });

  return {
    tabId,
    markExternalChange,
    shouldBlockWrite,
    allowOverwrite,
    syncBaseline,
    getState,
  };
}
