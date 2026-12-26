import assert from "node:assert/strict";
import { beforeEach, describe, it } from "node:test";
import {
  KEYS,
  clearReadingHistory,
  countView,
  getStorageConsent,
  isTrackingAllowed,
  readJSON,
  setLastRead,
  setStorageConsent,
} from "../src/lib/storage-core.mjs";

function installMockBrowser() {
  const map = new Map();
  const events = [];
  const localStorage = {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
  };
  const win = {
    localStorage,
    dispatchEvent(evt) {
      events.push(evt);
      return true;
    },
  };
  globalThis.window = win;
  globalThis.localStorage = localStorage;
  return { map, events };
}

describe("storage consent & reading history store", () => {
  let mock;

  beforeEach(() => {
    mock = installMockBrowser();
  });

  it("records views and lastRead when consent is unset (미선택)", () => {
    assert.equal(getStorageConsent(), null);
    assert.equal(isTrackingAllowed(), true);

    assert.equal(countView("novel-1"), true);
    assert.equal(countView("novel-1"), true);
    assert.equal(setLastRead("novel-1", "ep-2"), true);

    assert.deepEqual(readJSON(KEYS.views, {}), { "novel-1": 2 });
    assert.deepEqual(readJSON(KEYS.lastRead, {}), { "novel-1": "ep-2" });
  });

  it("records views and lastRead when consent is accepted", () => {
    setStorageConsent("accepted");
    assert.equal(getStorageConsent(), "accepted");
    assert.equal(isTrackingAllowed(), true);

    assert.equal(countView("novel-a"), true);
    assert.equal(setLastRead("novel-a", "ep-1"), true);

    assert.deepEqual(readJSON(KEYS.views, {}), { "novel-a": 1 });
    assert.deepEqual(readJSON(KEYS.lastRead, {}), { "novel-a": "ep-1" });
  });

  it("blocks countView and setLastRead when consent is declined and clears existing history", () => {
    // 먼저 열람 기록을 남긴 뒤 거부로 전환
    setStorageConsent("accepted");
    countView("novel-x");
    setLastRead("novel-x", "ep-3");
    assert.deepEqual(readJSON(KEYS.views, {}), { "novel-x": 1 });
    assert.deepEqual(readJSON(KEYS.lastRead, {}), { "novel-x": "ep-3" });

    // 거부 전환 시 기존 mn_views / mn_last_read 즉시 삭제
    setStorageConsent("declined");
    assert.equal(getStorageConsent(), "declined");
    assert.equal(isTrackingAllowed(), false);
    assert.equal(mock.map.has(KEYS.views), false);
    assert.equal(mock.map.has(KEYS.lastRead), false);

    // 거부 상태에서는 추가 기록이 차단되어야 함
    assert.equal(countView("novel-x"), false);
    assert.equal(setLastRead("novel-x", "ep-4"), false);
    assert.equal(mock.map.has(KEYS.views), false);
    assert.equal(mock.map.has(KEYS.lastRead), false);
  });

  it("re-enables recording when switching back from declined to accepted", () => {
    setStorageConsent("declined");
    assert.equal(countView("novel-b"), false);
    assert.equal(setLastRead("novel-b", "ep-1"), false);

    setStorageConsent("accepted");
    assert.equal(isTrackingAllowed(), true);
    assert.equal(countView("novel-b"), true);
    assert.equal(setLastRead("novel-b", "ep-2"), true);
    assert.deepEqual(readJSON(KEYS.views, {}), { "novel-b": 1 });
    assert.deepEqual(readJSON(KEYS.lastRead, {}), { "novel-b": "ep-2" });
  });

  it("clears reading history without altering consent status", () => {
    setStorageConsent("accepted");
    countView("novel-c");
    setLastRead("novel-c", "ep-5");

    clearReadingHistory();
    assert.equal(getStorageConsent(), "accepted");
    assert.deepEqual(readJSON(KEYS.views, {}), {});
    assert.deepEqual(readJSON(KEYS.lastRead, {}), {});
  });

  it("unwraps legacy JSON-quoted consent strings cleanly", () => {
    globalThis.localStorage.setItem(KEYS.cookie, JSON.stringify("declined"));
    assert.equal(getStorageConsent(), "declined");
    assert.equal(isTrackingAllowed(), false);
    assert.equal(countView("novel-legacy"), false);
  });
});
