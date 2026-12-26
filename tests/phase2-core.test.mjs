import assert from "node:assert/strict";
import { mkdtempSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { beforeEach, describe, it } from "node:test";
import { EVT_ERR, KEYS, readJSON, writeJSON } from "../src/lib/storage-core.mjs";
import { parseMarkdownNovel } from "../src/lib/markdown.js";
import {
  GUEST_SCOPE,
  LEGACY_AGENT_DRAFTS_KEY,
  LEGACY_AGENT_SETTINGS_KEY,
  agentDraftsKey,
  agentSettingsKey,
  clearAccountAgentData,
  getAccountScope,
  readAgentDrafts,
  readAgentSettings,
  writeAgentDrafts,
  writeAgentSettings,
} from "../src/lib/agent-storage.mjs";
import { buildPublishBundle, validatePublishBundle } from "../src/lib/publish-bundle.mjs";
import { importPublishBundle } from "../scripts/import-publish-bundle.mjs";

const TINY_PNG_DATA_URL =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";

function installMockBrowser({ throwOnSet } = {}) {
  const map = new Map();
  const events = [];
  const localStorage = {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      if (throwOnSet) {
        const err = new Error("The quota has been exceeded.");
        err.name = "QuotaExceededError";
        throw err;
      }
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

describe("writeJSON quota error protection", () => {
  it("returns true on successful write and false with mn-store-error event on QuotaExceededError", () => {
    const okMock = installMockBrowser();
    assert.equal(writeJSON(KEYS.published, [{ id: "n1" }]), true);
    assert.deepEqual(readJSON(KEYS.published, []), [{ id: "n1" }]);
    assert.equal(okMock.events.some((e) => e.type === EVT_ERR), false);

    const quotaMock = installMockBrowser({ throwOnSet: true });
    assert.equal(writeJSON(KEYS.published, [{ id: "too-big" }]), false);
    const errEvt = quotaMock.events.find((e) => e.type === EVT_ERR);
    assert.ok(errEvt, "expected mn-store-error event");
    assert.equal(errEvt.detail.key, KEYS.published);
    assert.equal(errEvt.detail.isQuota, true);
  });
});

describe("markdown group preamble merging", () => {
  it("appends preamble text under a group heading before the first episode to description, ignoring text after episode 1", () => {
    const md = [
      "# 별빛 연대기",
      "작품의 기본 소개 문단입니다.",
      "",
      "# 1부 여명",
      "첫 회차 앞에 놓인 1부 서문입니다.",
      "",
      "## 1화 시작",
      "첫 번째 회차 본문입니다.",
      "",
      "# 2부 황혼",
      "이 문단은 첫 회차 뒤의 묶음 글이므로 소개에 붙지 않아야 합니다.",
      "",
      "## 2화 전환",
      "두 번째 회차 본문입니다.",
    ].join("\n");

    const { novel } = parseMarkdownNovel(md, "star.md");
    assert.equal(novel.title, "별빛 연대기");
    assert.ok(novel.description.includes("작품의 기본 소개 문단입니다."));
    assert.ok(novel.description.includes("첫 회차 앞에 놓인 1부 서문입니다."));
    assert.equal(novel.description.includes("첫 회차 뒤의 묶음 글"), false);
    assert.equal(novel.episodes.filter((e) => e.kind === "Group").length, 2);
    assert.equal(novel.episodes.filter((e) => e.kind !== "Group").length, 2);
  });

  it("uses group preamble as description when there is no earlier intro text", () => {
    const md = [
      "# 빈 소개 테스트",
      "# 1부 서막",
      "묶음 아래에 바로 적힌 서문입니다.",
      "## 1화 첫걸음",
      "본문 내용입니다.",
    ].join("\n");

    const { novel } = parseMarkdownNovel(md, "group-only.md");
    assert.equal(novel.description, "묶음 아래에 바로 적힌 서문입니다.");
  });
});

describe("per-account AI settings and drafts isolation", () => {
  beforeEach(() => {
    installMockBrowser();
  });

  it("isolates settings (including API keys) and drafts per account and guest scope", () => {
    const userA = { email: "alpha@example.com", name: "작가A" };
    const userB = { email: "beta@example.com", name: "작가B" };

    assert.equal(getAccountScope(null), GUEST_SCOPE);
    assert.equal(getAccountScope(userA), "alpha@example.com");

    writeAgentSettings(userA, { provider: "anthropic", apiKey: "sk-secret-A", model: "claude-sonnet-5-5" });
    writeAgentDrafts(userA, [{ novelId: "n-a", novelTitle: "A작품", ep: { id: "ep-a1", title: "1화" } }]);

    writeAgentSettings(userB, { provider: "openai", apiKey: "sk-secret-B", model: "gpt-4o-mini" });
    writeAgentDrafts(userB, [{ novelId: "n-b", novelTitle: "B작품", ep: { id: "ep-b1", title: "1화" } }]);

    const aSettings = readAgentSettings(userA, { apiKey: "" });
    const bSettings = readAgentSettings(userB, { apiKey: "" });
    const guestSettings = readAgentSettings(null, { apiKey: "" });

    assert.equal(aSettings.apiKey, "sk-secret-A");
    assert.equal(bSettings.apiKey, "sk-secret-B");
    assert.equal(guestSettings.apiKey, "");

    assert.equal(readAgentDrafts(userA).length, 1);
    assert.equal(readAgentDrafts(userA)[0].novelId, "n-a");
    assert.equal(readAgentDrafts(userB).length, 1);
    assert.equal(readAgentDrafts(userB)[0].novelId, "n-b");
    assert.equal(readAgentDrafts(null).length, 0);
  });

  it("migrates legacy single-key AI data safely without leaking API keys to another account", () => {
    const userA = { email: "a@example.com", name: "A" };
    const userB = { email: "b@example.com", name: "B" };

    writeJSON(KEYS.published, [
      { id: "work-a", owner: "a@example.com" },
      { id: "work-b", owner: "b@example.com" },
    ]);
    writeJSON(LEGACY_AGENT_SETTINGS_KEY, { provider: "anthropic", apiKey: "sk-legacy-only" });
    writeJSON(LEGACY_AGENT_DRAFTS_KEY, [
      { novelId: "work-a", novelTitle: "A작품", ep: { id: "a1", title: "A1" } },
      { novelId: "work-b", novelTitle: "B작품", ep: { id: "b1", title: "B1" } },
    ]);

    const aSettings = readAgentSettings(userA, { apiKey: "" });
    const aDrafts = readAgentDrafts(userA, []);
    assert.equal(aSettings.apiKey, "sk-legacy-only");
    assert.deepEqual(aDrafts.map((d) => d.novelId), ["work-a"]);

    // Legacy settings key should have been removed after migration so userB never sees userA's API key
    assert.equal(globalThis.localStorage.getItem(LEGACY_AGENT_SETTINGS_KEY), null);
    const bSettings = readAgentSettings(userB, { apiKey: "" });
    const bDrafts = readAgentDrafts(userB, []);
    assert.equal(bSettings.apiKey, "");
    assert.deepEqual(bDrafts.map((d) => d.novelId), ["work-b"]);
    assert.equal(globalThis.localStorage.getItem(LEGACY_AGENT_DRAFTS_KEY), null);
  });

  it("clears account AI settings and drafts on account deletion", () => {
    const userA = { email: "delete-me@example.com", name: "지울작가" };
    writeAgentSettings(userA, { apiKey: "sk-delete" });
    writeAgentDrafts(userA, [{ novelId: "work-del", ep: { id: "e1" } }]);
    assert.ok(globalThis.localStorage.getItem(agentSettingsKey(userA)));
    assert.ok(globalThis.localStorage.getItem(agentDraftsKey(userA)));

    clearAccountAgentData(userA, ["work-del"]);
    assert.equal(globalThis.localStorage.getItem(agentSettingsKey(userA)), null);
    assert.equal(globalThis.localStorage.getItem(agentDraftsKey(userA)), null);
  });
});

describe("publish bundle builder, validator, and CLI importer", () => {
  function setupTempRepo() {
    const dir = mkdtempSync(join(tmpdir(), "nt-publish-test-"));
    mkdirSync(join(dir, "src", "lib"), { recursive: true });
    mkdirSync(join(dir, "public"), { recursive: true });
    writeFileSync(
      join(dir, "src", "lib", "novels.js"),
      [
        "import TOONS from './toons.json';",
        "import NOVEL_EPISODES from './novels-episodes.json';",
        "// PUBLISH_IMPORTED_NOVELS_START",
        "const IMPORTED_NOVELS = [];",
        "// PUBLISH_IMPORTED_NOVELS_END",
        "export { IMPORTED_NOVELS, TOONS, NOVEL_EPISODES };",
      ].join("\n"),
      "utf8",
    );
    writeFileSync(join(dir, "src", "lib", "novels-episodes.json"), "{}\n", "utf8");
    writeFileSync(join(dir, "src", "lib", "toons.json"), "[]\n", "utf8");
    return dir;
  }

  it("validates, dry-runs without writing, imports novel + webtoon, and upserts without duplicates", async () => {
    const repoDir = setupTempRepo();
    try {
      const sampleWorks = [
        {
          id: "pub-novel-1",
          title: "정적 공개 소설",
          author: "공개작가",
          kind: "소설",
          genres: ["판타지"],
          hue: 3,
          adult: false,
          completed: true,
          aiAssisted: true,
          synopsis: "정적 사이트로 출판되는 소설입니다.",
          coverImage: TINY_PNG_DATA_URL,
          episodes: [
            {
              id: "pub-novel-1-ep1",
              no: 1,
              title: "여는 화",
              date: "12/26/2026",
              paragraphs: ["첫 문단입니다.", { divider: true }, "둘째 문단입니다."],
              authorComment: "출판 감사합니다.",
            },
          ],
        },
        {
          id: "pub-toon-1",
          title: "정적 공개 웹툰",
          author: "웹툰작가",
          kind: "웹툰",
          genres: ["현대판타지"],
          hue: 1,
          adult: false,
          completed: false,
          aiAssisted: false,
          synopsis: "웹툰 출판 테스트입니다.",
          coverImage: TINY_PNG_DATA_URL,
          episodes: [
            {
              id: "pub-toon-1-ep1",
              no: 1,
              title: "1화 컷",
              date: "12/26/2026",
              images: [TINY_PNG_DATA_URL, TINY_PNG_DATA_URL],
              alt: ["첫 번째 컷 설명", "두 번째 컷 설명"],
            },
          ],
        },
      ];

      const bundle = await buildPublishBundle(sampleWorks);
      const v = validatePublishBundle(bundle);
      assert.equal(v.ok, true, v.errors.join("; "));

      // 1) --dry-run must NOT write any files
      const dry = importPublishBundle(bundle, { rootDir: repoDir, dryRun: true });
      assert.equal(dry.dryRun, true);
      assert.equal(dry.works.length, 2);
      assert.equal(existsSync(join(repoDir, "public/novels/pub-novel-1/1.json")), false);
      assert.equal(existsSync(join(repoDir, "public/toons/pub-toon-1/ep01/01.jpg")), false);
      assert.equal(existsSync(join(repoDir, "public/covers/pub-novel-1.jpg")), false);

      // 2) Actual import creates static assets and updates metadata
      const applied = importPublishBundle(bundle, { rootDir: repoDir, dryRun: false });
      assert.equal(applied.dryRun, false);
      assert.equal(existsSync(join(repoDir, "public/covers/pub-novel-1.jpg")), true);
      assert.equal(existsSync(join(repoDir, "public/covers/pub-toon-1.jpg")), true);
      assert.equal(existsSync(join(repoDir, "public/novels/pub-novel-1/1.json")), true);
      assert.equal(existsSync(join(repoDir, "public/toons/pub-toon-1/ep01/01.jpg")), true);
      assert.equal(existsSync(join(repoDir, "public/toons/pub-toon-1/ep01/02.jpg")), true);

      const epJson = JSON.parse(readFileSync(join(repoDir, "public/novels/pub-novel-1/1.json"), "utf8"));
      assert.equal(epJson.title, "여는 화");
      assert.equal(epJson.paragraphs.length, 3);
      assert.equal(epJson.authorComment, "출판 감사합니다.");

      const epMap = JSON.parse(readFileSync(join(repoDir, "src/lib/novels-episodes.json"), "utf8"));
      assert.equal(epMap["pub-novel-1"].length, 1);
      assert.equal(epMap["pub-novel-1"][0].hasBody, true);

      const toons = JSON.parse(readFileSync(join(repoDir, "src/lib/toons.json"), "utf8"));
      assert.equal(toons.length, 1);
      assert.deepEqual(toons[0].episodes[0].alt, ["첫 번째 컷 설명", "두 번째 컷 설명"]);

      // 3) Re-importing same IDs updates without duplicates
      bundle.works[0].title = "정적 공개 소설 (개정판)";
      const reapplied = importPublishBundle(bundle, { rootDir: repoDir, dryRun: false });
      assert.equal(reapplied.works[0].action, "updated");
      const novelsSrc = readFileSync(join(repoDir, "src/lib/novels.js"), "utf8");
      assert.equal(novelsSrc.match(/"id": "pub-novel-1"/g)?.length, 1);
      assert.ok(novelsSrc.includes("정적 공개 소설 (개정판)"));
      const toonsAfter = JSON.parse(readFileSync(join(repoDir, "src/lib/toons.json"), "utf8"));
      assert.equal(toonsAfter.length, 1);
    } finally {
      rmSync(repoDir, { recursive: true, force: true });
    }
  });

  it("rejects invalid bundle schemas and unsafe work IDs", () => {
    const bad = validatePublishBundle({
      app: "NovelsToonsPublishBundle",
      version: 1,
      works: [{ id: "../escape", title: "위험", kind: "소설", episodes: [] }],
    });
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.some((e) => e.includes("../escape")));
  });
});
