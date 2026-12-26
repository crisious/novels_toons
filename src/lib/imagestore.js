"use client";
// 작가가 올린 웹툰 컷을 브라우저 IndexedDB에 저장한다 (브라우저 저장소 5MB 한도를 넘는 그림용).
// 회차에는 "idb:<키>" 주소만 남기고, 그릴 때 꺼내 화면용 주소(blob:)로 바꾼다.
const DB = "novels-toons-images";
const STORE = "images";

function open() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx(mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode);
    const out = fn(t.objectStore(STORE));
    t.oncomplete = () => resolve(out?.result ?? out);
    t.onerror = () => reject(t.error);
  });
}

const cache = new Map();

function revokeUrl(url) {
  if (url && typeof URL !== "undefined" && typeof URL.revokeObjectURL === "function") {
    try {
      URL.revokeObjectURL(url);
    } catch {}
  }
}

function evictCacheKey(key) {
  const cacheKey = `idb:${key}`;
  if (cache.has(cacheKey)) {
    revokeUrl(cache.get(cacheKey));
    cache.delete(cacheKey);
  }
}

function evictCachePrefix(prefix) {
  const cachePrefix = `idb:${prefix}`;
  for (const [k, url] of cache.entries()) {
    if (k.startsWith(cachePrefix)) {
      revokeUrl(url);
      cache.delete(k);
    }
  }
}

export const putImage = async (key, blob) => {
  evictCacheKey(key);
  return tx("readwrite", (s) => s.put(blob, key));
};
export const deleteImages = async (prefix) => {
  evictCachePrefix(prefix);
  return tx("readwrite", (s) => s.delete(IDBKeyRange.bound(prefix, prefix + "\uffff")));
};
export async function getImage(key) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const r = db.transaction(STORE).objectStore(STORE).get(key);
    r.onsuccess = () => resolve(r.result || null);
    r.onerror = () => reject(r.error);
  });
}

// "idb:키" → blob: 주소 (한 번 만든 주소는 다시 쓴다)
export async function resolveImage(src) {
  if (!src?.startsWith("idb:")) return src;
  if (cache.has(src)) return cache.get(src);
  const blob = await getImage(src.slice(4));
  const url = blob ? URL.createObjectURL(blob) : null;
  cache.set(src, url);
  return url;
}

// 그림 파일을 웹툰 폭(720px)에 맞춰 줄인 JPEG 데이터로
export function resizeToWidth(file, width = 720, quality = 0.86) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const r = Math.min(1, width / img.width);
        const w = Math.round(img.width * r), h = Math.round(img.height * r);
        const c = document.createElement("canvas");
        c.width = w;
        c.height = h;
        c.getContext("2d").drawImage(img, 0, 0, w, h);
        c.toBlob((b) => (b ? resolve(b) : reject(new Error("그림을 줄이지 못했어요."))), "image/jpeg", quality);
      } catch (err) {
        reject(err);
      } finally {
        revokeUrl(url);
      }
    };
    img.onerror = () => {
      revokeUrl(url);
      reject(new Error(`${file.name}: 그림 파일이 아니에요.`));
    };
    img.src = url;
  });
}

// 첫 컷 가운데를 세로 2:3으로 잘라 작은 표지 데이터로
export function coverFromBlob(blob) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const W = 400, H = 600, c = document.createElement("canvas");
        c.width = W;
        c.height = H;
        const r = Math.max(W / img.width, H / img.height);
        c.getContext("2d").drawImage(img, (W - img.width * r) / 2, (H - img.height * r) / 2, img.width * r, img.height * r);
        resolve(c.toDataURL("image/jpeg", 0.8));
      } catch (err) {
        reject(err);
      } finally {
        revokeUrl(url);
      }
    };
    img.onerror = () => {
      revokeUrl(url);
      reject(new Error("표지 그림을 만들지 못했어요."));
    };
    img.src = url;
  });
}

// 저장된 그림 전부(또는 앞글자가 같은 것만)를 [키, blob] 목록으로 — 백업용
export async function listImages(prefix = "") {
  const db = await open();
  return new Promise((resolve, reject) => {
    const out = [];
    const store = db.transaction(STORE).objectStore(STORE);
    const range = prefix ? IDBKeyRange.bound(prefix, prefix + "\uffff") : undefined;
    const req = store.openCursor(range);
    req.onsuccess = () => {
      const c = req.result;
      if (!c) return resolve(out);
      out.push([c.key, c.value]);
      c.continue();
    };
    req.onerror = () => reject(req.error);
  });
}

export const blobToDataURL = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

export const dataURLToBlob = async (url) => (await fetch(url)).blob();

// 한 장만 지우기 (컷 하나 빼기)
export const deleteImage = async (key) => {
  evictCacheKey(key);
  return tx("readwrite", (s) => s.delete(key));
};
