// 순수 브라우저 저장소 및 동의 상태 헬퍼 (React 의존성 없음 — 단위 테스트와 앱에서 공용 사용)

export const KEYS = {
  published: "mn_published_novels",
  user: "mn_user",
  accounts: "mn_accounts",
  favorites: "mn_favorites",
  views: "mn_views",
  lastRead: "mn_last_read",
  prefs: "mn_prefs",
  cookie: "mn_cookie_consent",
};

export const EVT = "mn-store-change";
export const EVT_ERR = "mn-store-error";

function storage() {
  if (typeof globalThis === "undefined") return null;
  try {
    return globalThis.window?.localStorage || globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function emitChange(key) {
  if (typeof globalThis === "undefined") return;
  const target = globalThis.window || globalThis;
  if (typeof target?.dispatchEvent === "function" && typeof CustomEvent === "function") {
    target.dispatchEvent(new CustomEvent(EVT, { detail: key }));
  }
}

function isQuotaError(error) {
  if (!error) return false;
  return (
    error.name === "QuotaExceededError" ||
    error.name === "NS_ERROR_DOM_QUOTA_REACHED" ||
    error.code === 22 ||
    error.code === 1014 ||
    /quota/i.test(String(error.message || ""))
  );
}

function emitError(key, error) {
  if (typeof globalThis === "undefined") return;
  const target = globalThis.window || globalThis;
  if (typeof target?.dispatchEvent === "function" && typeof CustomEvent === "function") {
    target.dispatchEvent(
      new CustomEvent(EVT_ERR, {
        detail: {
          key,
          error,
          isQuota: isQuotaError(error),
          message: error?.message || String(error || ""),
        },
      }),
    );
  }
}

export function readJSON(key, fallback) {
  const s = storage();
  if (!s) return fallback;
  try {
    const raw = s.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function writeJSON(key, value) {
  const s = storage();
  if (!s) return false;
  try {
    s.setItem(key, JSON.stringify(value));
    emitChange(key);
    return true;
  } catch (error) {
    emitError(key, error);
    return false;
  }
}

export function removeKey(key) {
  const s = storage();
  if (!s) return false;
  try {
    s.removeItem(key);
    emitChange(key);
    return true;
  } catch (error) {
    emitError(key, error);
    return false;
  }
}

// 현재 저장 동의 상태 조회: "accepted" | "declined" | "dismissed" | null
export function getStorageConsent() {
  const s = storage();
  if (!s) return null;
  try {
    const raw = s.getItem(KEYS.cookie);
    if (!raw) return null;
    if (raw.startsWith('"') && raw.endsWith('"')) {
      try {
        const parsed = JSON.parse(raw);
        return typeof parsed === "string" && parsed ? parsed : null;
      } catch {
        return raw;
      }
    }
    return raw;
  } catch {
    return null;
  }
}

// 열람 기록(이어 읽기)과 조회수 초기화
export function clearReadingHistory() {
  removeKey(KEYS.views);
  removeKey(KEYS.lastRead);
}

// 동의 상태 변경: "declined"로 전환할 때 기존 열람 기록·조회수도 함께 정리한다.
export function setStorageConsent(status) {
  const s = storage();
  if (!s) return null;
  if (!status) {
    removeKey(KEYS.cookie);
    return null;
  }
  try {
    s.setItem(KEYS.cookie, status);
    emitChange(KEYS.cookie);
  } catch (error) {
    emitError(KEYS.cookie, error);
    return null;
  }
  if (status === "declined") {
    clearReadingHistory();
  }
  return status;
}

// 열람 기록(mn_last_read) 및 조회수(mn_views) 자동 기록 허용 여부
// 사용자가 명시적으로 "declined"를 선택한 경우에만 기록을 차단한다.
export function isTrackingAllowed() {
  return getStorageConsent() !== "declined";
}

export function countView(novelId) {
  if (!novelId || !isTrackingAllowed()) return false;
  const v = readJSON(KEYS.views, {});
  v[novelId] = (v[novelId] || 0) + 1;
  return writeJSON(KEYS.views, v);
}

export function setLastRead(novelId, episodeId) {
  if (!novelId || !episodeId || !isTrackingAllowed()) return false;
  const last = readJSON(KEYS.lastRead, {});
  delete last[novelId];
  last[novelId] = episodeId;
  return writeJSON(KEYS.lastRead, last);
}

export function removeLastRead(novelId) {
  if (!novelId) return false;
  const last = readJSON(KEYS.lastRead, {});
  if (!(novelId in last)) return false;
  delete last[novelId];
  return writeJSON(KEYS.lastRead, last);
}
