"use client";
// 이 브라우저에 저장하는 것들: 연재 중인 작품, 작가 계정, 즐겨찾기, 조회수, 이어 읽기, 설정, 저장 동의.
import { useEffect, useState, useCallback } from "react";
import { SEED_NOVELS, seedById } from "./novels";
import {
  KEYS,
  SESSION_VIEWS_KEY,
  EVT,
  EVT_ERR,
  readJSON,
  writeJSON,
  removeKey,
  getStorageConsent,
  setStorageConsent,
  isTrackingAllowed,
  clearReadingHistory,
  countView,
  countViewOnce,
  getReadScroll,
  setReadScroll,
  setLastRead,
  removeLastRead,
} from "./storage-core.mjs";

export {
  KEYS,
  SESSION_VIEWS_KEY,
  EVT,
  EVT_ERR,
  readJSON,
  writeJSON,
  removeKey,
  getStorageConsent,
  setStorageConsent,
  isTrackingAllowed,
  clearReadingHistory,
  countView,
  countViewOnce,
  getReadScroll,
  setReadScroll,
  setLastRead,
  removeLastRead,
};

// 저장소가 바뀌면 다시 그리는 훅
export function useStored(key, fallback) {
  const [value, setValue] = useState(fallback);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const load = () => setValue(readJSON(key, fallback));
    load();
    setReady(true);
    const onChange = (e) => {
      if (!e.detail || e.detail === key) load();
    };
    const onStorage = (e) => {
      if (e.key === key) load();
    };
    window.addEventListener(EVT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVT, onChange);
      window.removeEventListener("storage", onStorage);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const set = useCallback(
    (v) => writeJSON(key, typeof v === "function" ? v(readJSON(key, fallback)) : v),
    [key, fallback],
  );
  return [value, set, ready];
}

export function useStorageConsent() {
  const [consent, setConsentState] = useState(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const load = () => setConsentState(getStorageConsent());
    load();
    setReady(true);
    const onChange = (e) => {
      if (!e.detail || e.detail === KEYS.cookie) load();
    };
    const onStorage = (e) => {
      if (e.key === KEYS.cookie) load();
    };
    window.addEventListener(EVT, onChange);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(EVT, onChange);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  const update = useCallback((status) => {
    const next = setStorageConsent(status);
    setConsentState(next);
    return next;
  }, []);
  return [consent, update, ready];
}

const EMPTY_LIST = [];
const EMPTY_OBJ = {};
export const DEFAULT_PREFS = {
  showSamples: true,
  hideAdult: false,
  fontSize: 18,
  serif: true,
  lineHeight: "normal",
  readerWidth: "normal",
  readerTheme: "default",
};

export function usePublished() {
  return useStored(KEYS.published, EMPTY_LIST);
}
export function useUser() {
  return useStored(KEYS.user, null);
}
export function usePrefs() {
  const [p, set, ready] = useStored(KEYS.prefs, DEFAULT_PREFS);
  return [{ ...DEFAULT_PREFS, ...p }, set, ready];
}
export function useFavorites() {
  return useStored(KEYS.favorites, EMPTY_LIST);
}
export function useViews() {
  return useStored(KEYS.views, EMPTY_OBJ);
}
export function useLastRead() {
  return useStored(KEYS.lastRead, EMPTY_OBJ);
}

// 첫 화면에 보일 작품 전체: 연재한 작품이 먼저, 그다음 공식 연재작
export function useAllNovels() {
  const [published] = usePublished();
  const [prefs] = usePrefs();
  const [views] = useViews();
  const withViews = (n) => ({ ...n, views: (n.views || 0) + (views[n.id] || 0) });
  const seeds = prefs.showSamples ? SEED_NOVELS : [];
  return {
    published: published.map(withViews),
    seeds: seeds.map(withViews),
    all: [...published.map(withViews), ...seeds.map(withViews)],
  };
}

export function findNovel(id) {
  return readJSON(KEYS.published, []).find((n) => n.id === id) || seedById(id);
}

// 작품 주소: 공식 연재작(official, 예전 표기 seed)은 미리 만든 /novel/아이디/, 연재 작품은 /work/?id=
export function novelHref(n) {
  return n.source === "official" || n.source === "seed" ? `/novel/${n.id}/` : `/work/?id=${encodeURIComponent(n.id)}`;
}
export function readHref(n, ep) {
  return `/read/?n=${encodeURIComponent(n.id)}&e=${encodeURIComponent(ep.id)}`;
}
