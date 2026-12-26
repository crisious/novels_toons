// 계정별 AI 집필 설정(API 키 포함) 및 초안 데이터 격리 헬퍼 (React 의존성 없음)
import { KEYS, readJSON, removeKey, writeJSON } from "./storage-core.mjs";

export const LEGACY_AGENT_SETTINGS_KEY = "mn_agent_settings";
export const LEGACY_AGENT_DRAFTS_KEY = "mn_agent_drafts";
export const GUEST_SCOPE = "__guest__";

function rawStorage() {
  if (typeof globalThis === "undefined") return null;
  try {
    return globalThis.window?.localStorage || globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function getAccountScope(user) {
  if (!user) return GUEST_SCOPE;
  if (typeof user === "string") {
    const trimmed = user.trim().toLowerCase();
    return trimmed || GUEST_SCOPE;
  }
  const raw = user.email || user.name || "";
  const normalized = String(raw).trim().toLowerCase();
  return normalized || GUEST_SCOPE;
}

export function agentSettingsKey(user) {
  return `${LEGACY_AGENT_SETTINGS_KEY}:${getAccountScope(user)}`;
}

export function agentDraftsKey(user) {
  return `${LEGACY_AGENT_DRAFTS_KEY}:${getAccountScope(user)}`;
}

// 기존 단일 키(mn_agent_settings, mn_agent_drafts) 데이터를 최초 접근 계정의 격리 키로 안전하게 이관한다.
// 이관 후 기존 단일 키를 정리해 동일 브라우저의 다른 계정에 API 키나 초안이 노출되지 않게 한다.
export function migrateLegacyAgentData(user) {
  const s = rawStorage();
  if (!s) return;
  const scope = getAccountScope(user);
  const settingsKey = agentSettingsKey(scope);
  const draftsKey = agentDraftsKey(scope);

  // 1) 설정(API 키 포함) 이관: 기존 단일 키가 있으면 현재 계정에 이관 후 단일 키 삭제
  if (s.getItem(settingsKey) === null && s.getItem(LEGACY_AGENT_SETTINGS_KEY) !== null) {
    const legacySettings = readJSON(LEGACY_AGENT_SETTINGS_KEY, null);
    if (legacySettings && typeof legacySettings === "object" && !Array.isArray(legacySettings)) {
      writeJSON(settingsKey, legacySettings);
    }
    removeKey(LEGACY_AGENT_SETTINGS_KEY);
  }

  // 2) 초안 이관: 현재 계정이 소유한 작품(또는 주인 없는 작품)의 초안만 이관하고 타 계정 초안은 제외
  if (s.getItem(LEGACY_AGENT_DRAFTS_KEY) !== null) {
    const legacyDrafts = readJSON(LEGACY_AGENT_DRAFTS_KEY, null);
    if (Array.isArray(legacyDrafts)) {
      const published = readJSON(KEYS.published, []);
      const ownerById = new Map(published.map((n) => [n.id, n.owner ? String(n.owner).trim().toLowerCase() : null]));
      const mine = [];
      const rest = [];
      for (const d of legacyDrafts) {
        const owner = ownerById.get(d?.novelId);
        if (owner && owner !== scope) {
          rest.push(d);
        } else {
          mine.push(d);
        }
      }
      if (mine.length > 0) {
        const current = readJSON(draftsKey, []);
        const seen = new Set(current.map((x) => x?.ep?.id).filter(Boolean));
        const merged = [...current, ...mine.filter((x) => !x?.ep?.id || !seen.has(x.ep.id))];
        writeJSON(draftsKey, merged);
      }
      if (rest.length > 0) {
        writeJSON(LEGACY_AGENT_DRAFTS_KEY, rest);
      } else {
        removeKey(LEGACY_AGENT_DRAFTS_KEY);
      }
    } else {
      removeKey(LEGACY_AGENT_DRAFTS_KEY);
    }
  }
}

export function readAgentSettings(user, fallback = {}) {
  migrateLegacyAgentData(user);
  return { ...fallback, ...readJSON(agentSettingsKey(user), fallback) };
}

export function writeAgentSettings(user, settings) {
  return writeJSON(agentSettingsKey(user), settings);
}

export function readAgentDrafts(user, fallback = []) {
  migrateLegacyAgentData(user);
  const list = readJSON(agentDraftsKey(user), fallback);
  return Array.isArray(list) ? list : fallback;
}

export function writeAgentDrafts(user, drafts) {
  return writeJSON(agentDraftsKey(user), drafts);
}

// 계정 삭제 시 해당 계정과 연결된 AI 집필 설정·초안 및 삭제된 작품의 초안을 함께 정리한다.
export function clearAccountAgentData(user, removedWorkIds = []) {
  const scopes = new Set([getAccountScope(user)]);
  if (user && typeof user === "object" && user.name) {
    const nameScope = getAccountScope(user.name);
    if (nameScope !== GUEST_SCOPE) scopes.add(nameScope);
  }
  for (const scope of scopes) {
    removeKey(agentSettingsKey(scope));
    removeKey(agentDraftsKey(scope));
  }

  // 삭제된 작품에 연결된 잔여 초안이 legacy 키에 남아 있다면 함께 정리
  if (removedWorkIds.length > 0) {
    const dropIds = new Set(removedWorkIds);
    const legacyDrafts = readJSON(LEGACY_AGENT_DRAFTS_KEY, null);
    if (Array.isArray(legacyDrafts)) {
      const kept = legacyDrafts.filter((d) => !dropIds.has(d?.novelId));
      if (kept.length === 0) removeKey(LEGACY_AGENT_DRAFTS_KEY);
      else if (kept.length !== legacyDrafts.length) writeJSON(LEGACY_AGENT_DRAFTS_KEY, kept);
    }
  }
}
