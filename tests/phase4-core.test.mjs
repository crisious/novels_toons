import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, it } from "node:test";
import {
  blocksToParagraphs,
  charCount,
  parseManuscript,
  publishableEpisodes,
  toSiteNovel,
} from "../src/lib/manuscript.js";
import {
  changePassword,
  createAccount,
  deleteAccount,
  isEmail,
  listAccounts,
  normalizeEmail,
  passwordOk,
  passwordRules,
  penNameProblem,
  setPenName,
  signIn,
  signOut,
} from "../src/lib/account.js";
import { SEED_NOVELS } from "../src/lib/novels.js";
import { isSceneBreak } from "../src/lib/scene.mjs";
import { addToWriterLibrary, parseMarkdownNovel, reportLines } from "../src/lib/markdown.js";
import {
  KEYS,
  SESSION_VIEWS_KEY,
  clearReadingHistory,
  countViewOnce,
  getReadScroll,
  readJSON,
  setReadScroll,
  setStorageConsent,
  writeJSON,
} from "../src/lib/storage-core.mjs";
import {
  SITE_URL,
  STATIC_ROUTES,
  buildNovelDescription,
  buildNovelMetadata,
  buildRobotsData,
  buildRobotsTxt,
  buildSiteMetadata,
  buildSitemapEntries,
  buildSitemapXml,
  toAbsoluteUrl,
} from "../src/lib/seo.mjs";

function makeMemoryStorage() {
  const map = new Map();
  return {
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
}

function installMockBrowser() {
  const localStorage = makeMemoryStorage();
  const sessionStorage = makeMemoryStorage();
  const events = [];
  const win = {
    localStorage,
    sessionStorage,
    dispatchEvent(evt) {
      events.push(evt);
      return true;
    },
  };
  globalThis.window = win;
  globalThis.localStorage = localStorage;
  globalThis.sessionStorage = sessionStorage;
  return { localStorage, sessionStorage, events };
}

describe("manuscript.js — parsing, block conversion, and site serialization", () => {
  it("parses library JSON, single novel objects, and novel arrays while rejecting invalid payloads", () => {
    const sample = { id: 1, title: "샘플", episodes: [] };
    assert.equal(parseManuscript(JSON.stringify({ novels: [sample] })).length, 1);
    assert.equal(parseManuscript([sample]).length, 1);
    assert.equal(parseManuscript(sample).length, 1);
    assert.throws(() => parseManuscript("{broken"), /JSON/);
    assert.throws(() => parseManuscript({ hello: "world" }), /형식이 아니에요/);
  });

  it("converts Describe and Divider blocks while hiding Comment blocks and trimming trailing dividers", () => {
    const paragraphs = blocksToParagraphs([
      { id: 1, kind: "Describe", text: "첫 문단입니다." },
      { id: 2, kind: "Comment", text: "작가 전용 메모" },
      { id: 3, kind: "Describe", text: "   " },
      { id: 4, kind: "Divider", text: "" },
      { id: 5, kind: "Describe", text: "둘째 문단입니다." },
      { id: 6, kind: "Divider", text: "" },
      { id: 7, kind: "Divider", text: "" },
    ]);
    assert.deepEqual(paragraphs, ["첫 문단입니다.", { divider: true }, "둘째 문단입니다."]);
  });

  it("filters publishable episodes, counts non-whitespace chars, and preserves prior metadata on toSiteNovel", () => {
    const mv = {
      id: 55,
      title: "집필실 테스트",
      description: "집필실 소개",
      cover_hue: 3,
      episodes: [
        { id: 1, title: "1부", kind: "Group", status: "InProgress", blocks: [{ id: 11, kind: "Describe", text: "묶음" }] },
        { id: 2, title: "메모", kind: "Memo", status: "Completed", blocks: [{ id: 12, kind: "Describe", text: "메모" }] },
        { id: 3, title: "프롤로그", kind: "Prologue", status: "Completed", author_comment: "인사", blocks: [{ id: 13, kind: "Describe", text: "가 나 다" }] },
        { id: 4, title: "진행 중", kind: "Normal", status: "InProgress", blocks: [{ id: 14, kind: "Describe", text: "라 마" }] },
        { id: 5, title: "빈 화", kind: "Normal", status: "Completed", blocks: [{ id: 15, kind: "Describe", text: "   " }] },
      ],
    };

    assert.equal(publishableEpisodes(mv).length, 2);
    assert.equal(publishableEpisodes(mv, { completedOnly: true }).length, 1);
    assert.equal(charCount(mv), 9);

    const previous = {
      id: "w-55",
      author: "기존작가",
      views: 120,
      genres: ["판타지"],
      synopsis: "직접 고친 줄거리",
      synopsisEdited: true,
      episodes: [
        { id: "w-55-e3", draftId: 3, no: 1, title: "프롤로그", views: 45, date: "1/1/2026" },
        { id: "site-extra-1", draftId: null, no: 2, title: "사이트 외전", paragraphs: ["외전 본문"], views: 10, date: "1/2/2026" },
      ],
    };

    const siteNovel = toSiteNovel(mv, { author: "새작가", previous });
    assert.equal(siteNovel.id, "w-55");
    assert.equal(siteNovel.draftId, 55);
    assert.equal(siteNovel.author, "기존작가");
    assert.equal(siteNovel.views, 120);
    assert.equal(siteNovel.synopsis, "직접 고친 줄거리");
    assert.equal(siteNovel.episodes.length, 3);
    assert.equal(siteNovel.episodes[0].views, 45);
    assert.equal(siteNovel.episodes[0].label, "프롤로그");
    assert.equal(siteNovel.episodes[2].title, "사이트 외전");
    assert.equal(siteNovel.episodes[2].no, 3);
  });
});

describe("account.js — PBKDF2 hashing, verification, legacy upgrade, and lifecycle (Web Crypto)", () => {
  beforeEach(() => {
    installMockBrowser();
  });

  it("validates email, password rules, and pen names", () => {
    assert.equal(normalizeEmail("  Author@Example.COM "), "author@example.com");
    assert.equal(isEmail("author@example.com"), true);
    assert.equal(isEmail("invalid-email"), false);
    assert.equal(passwordRules("short", "a@b.com").find((r) => r.id === "len").ok, false);
    assert.equal(passwordOk("story2026", "author@example.com"), true);
    assert.equal(passwordOk("author", "author@example.com"), false);
    assert.equal(penNameProblem(""), "필명을 넣어 주세요.");
    assert.equal(penNameProblem("a".repeat(21)), "필명은 20자까지 쓸 수 있어요.");
    assert.equal(penNameProblem("별빛작가"), "");
  });

  it("hashes passwords with salted PBKDF2, verifies signIn, changes password, and deletes account", async () => {
    const user = await createAccount({
      email: "Writer@Example.com",
      password: "novel2026",
      penName: "초승달",
    });
    assert.equal(user.email, "writer@example.com");
    assert.equal(user.name, "초승달");

    const stored = listAccounts()["writer@example.com"];
    assert.equal(stored.algo, "pbkdf2");
    assert.equal(stored.salt.length, 32);
    assert.equal(stored.hash.length, 64);
    assert.equal(JSON.stringify(stored).includes("novel2026"), false);

    signOut();
    assert.equal(readJSON(KEYS.user, null), null);

    await assert.rejects(() => signIn({ email: "writer@example.com", password: "wrong9999" }), /맞지 않아요/);
    const signed = await signIn({ email: "WRITER@example.com", password: "novel2026" });
    assert.equal(signed.name, "초승달");

    setPenName("writer@example.com", "보름달");
    assert.equal(readJSON(KEYS.user, null).name, "보름달");

    await changePassword("writer@example.com", "novel2026", "moonlight99");
    await assert.rejects(() => signIn({ email: "writer@example.com", password: "novel2026" }), /맞지 않아요/);
    const relog = await signIn({ email: "writer@example.com", password: "moonlight99" });
    assert.equal(relog.email, "writer@example.com");

    writeJSON(KEYS.published, [{ id: "n1", title: "내 작품", owner: "writer@example.com" }]);
    await deleteAccount("writer@example.com", "moonlight99", { withWorks: false });
    assert.equal(listAccounts()["writer@example.com"], undefined);
    assert.equal(readJSON(KEYS.user, null), null);
    assert.equal(readJSON(KEYS.published, [])[0].owner, undefined);
  });

  it("upgrades legacy unsalted SHA-256 accounts to PBKDF2 on successful login", async () => {
    const mail = "legacy@example.com";
    const pw = "oldpass123";
    const digest = await globalThis.crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${mail}:${pw}`));
    const legacyHash = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");

    writeJSON(KEYS.accounts, {
      [mail]: { hash: legacyHash, name: "legacy", penName: "옛작가", created: 1 },
    });

    const user = await signIn({ email: mail, password: pw });
    assert.equal(user.name, "옛작가");
    const upgraded = listAccounts()[mail];
    assert.equal(upgraded.algo, "pbkdf2");
    assert.equal(upgraded.salt.length, 32);
    assert.notEqual(upgraded.hash, legacyHash);
  });
});

describe("markdown.js — advanced conversion and writer library ID reassignment", () => {
  beforeEach(() => {
    installMockBrowser();
  });

  it("parses front matter, inline formatting, smart punctuation, dividers, comments, and author notes", () => {
    const md = [
      "---",
      "title: 별빛 항해일지",
      "author: 항해사",
      "genres: [SF, 미스터리]",
      "adult: false",
      "completed: true",
      "---",
      "우주 등대를 지키는 기록.",
      "",
      "## 프롤로그",
      "\"잠시만...\"",
      "**굵은** *기울임* 문장이",
      "이어졌다.",
      "",
      "<!-- 비밀 복선 -->",
      "%% 내부 메모 %%",
      "",
      "* * *",
      "",
      "둘째 장면 문단.",
      "",
      "작가의 말: 읽어 주셔서 감사합니다.",
      "",
      "## 제1화. 첫 출항",
      "본문이 시작된다.",
      "",
      "## 외전: 뒷이야기",
      "짧은 외전 본문.",
    ].join("\n");

    const { novel, meta, report } = parseMarkdownNovel(md, "voyage.md");
    assert.equal(novel.title, "별빛 항해일지");
    assert.equal(novel.description, "우주 등대를 지키는 기록.");
    assert.deepEqual(meta.genres, ["SF", "미스터리"]);
    assert.equal(meta.author, "항해사");
    assert.equal(meta.completed, true);
    assert.equal(novel.episodes.length, 3);
    assert.equal(novel.episodes[0].kind, "Prologue");
    assert.equal(novel.episodes[1].title, "첫 출항");
    assert.equal(novel.episodes[2].kind, "Special");

    const ep0Blocks = novel.episodes[0].blocks;
    assert.ok(ep0Blocks.some((b) => b.kind === "Describe" && b.text === "“잠시만…”"));
    assert.ok(ep0Blocks.some((b) => b.kind === "Describe" && b.text === "굵은 기울임 문장이 이어졌다."));
    assert.ok(ep0Blocks.some((b) => b.kind === "Divider"));
    assert.equal(ep0Blocks.filter((b) => b.kind === "Comment").length, 2);
    assert.equal(novel.episodes[0].author_comment, "읽어 주셔서 감사합니다.");
    assert.ok(reportLines(report).join(" ").includes("회차 3개"));
  });

  it("reassigns colliding IDs when adding to writer library and preserves wiki on same-title replacement", () => {
    const { novel } = parseMarkdownNovel("# 충돌 테스트\n## 1화 시작\n본문입니다.", "collide.md");
    // 다른 제목의 기존 작품이 같은 novel.id를 선점한 상황 구성
    const existingLib = {
      novels: [
        {
          id: novel.id,
          title: "기존 다른 작품",
          episodes: [{ id: 9001, title: "1화", blocks: [{ id: 9002, kind: "Describe", text: "기존" }] }],
          wiki: [{ id: 9003, title: "기존위키" }],
        },
      ],
      next_id: 9500,
      local_memo: "",
      phrases: [],
    };
    globalThis.localStorage.setItem("novel_like_library", JSON.stringify(existingLib));

    const added = addToWriterLibrary(novel);
    assert.equal(added.replaced, false);
    assert.ok(added.id > 9500, `expected reassigned id > 9500, got ${added.id}`);

    const afterAdd = JSON.parse(globalThis.localStorage.getItem("novel_like_library"));
    assert.equal(afterAdd.novels.length, 2);
    const inserted = afterAdd.novels.find((n) => n.title === "충돌 테스트");
    assert.equal(inserted.id, added.id);
    assert.ok(inserted.episodes[0].id > inserted.id);
    assert.ok(afterAdd.next_id >= inserted.episodes[0].blocks[0].id);

    // 같은 제목으로 덮어쓸 때 기존 위키 항목이 보존되어야 함
    inserted.wiki = [{ id: 99999, title: "보존될 설정", content: "중요" }];
    globalThis.localStorage.setItem("novel_like_library", JSON.stringify(afterAdd));

    const updated = addToWriterLibrary(novel);
    assert.equal(updated.replaced, true);
    const afterReplace = JSON.parse(globalThis.localStorage.getItem("novel_like_library"));
    const replacedNovel = afterReplace.novels.find((n) => n.title === "충돌 테스트");
    assert.equal(replacedNovel.wiki.length, 1);
    assert.equal(replacedNovel.wiki[0].title, "보존될 설정");
  });
});

describe("storage-core.mjs — countViewOnce session dedup and scroll position storage", () => {
  beforeEach(() => {
    installMockBrowser();
  });

  it("increments views only once per session per targetId and resets on new session", () => {
    assert.equal(countViewOnce("novel-1"), true);
    assert.equal(countViewOnce("novel-1"), false);
    assert.equal(countViewOnce("novel-1-ep1"), true);
    assert.equal(countViewOnce("novel-1-ep1"), false);
    assert.deepEqual(readJSON(KEYS.views, {}), { "novel-1": 1, "novel-1-ep1": 1 });

    // 새 세션 시뮬레이션 (sessionStorage 초기화)
    globalThis.sessionStorage.removeItem(SESSION_VIEWS_KEY);
    assert.equal(countViewOnce("novel-1"), true);
    assert.deepEqual(readJSON(KEYS.views, {}), { "novel-1": 2, "novel-1-ep1": 1 });
  });

  it("blocks countViewOnce and read scroll persistence when tracking is declined", () => {
    setReadScroll("novel-1", "ep-1", 420);
    assert.equal(getReadScroll("novel-1", "ep-1"), 420);

    setStorageConsent("declined");
    assert.equal(countViewOnce("novel-2"), false);
    assert.equal(setReadScroll("novel-1", "ep-1", 600), false);
    assert.equal(getReadScroll("novel-1", "ep-1"), 0);
    assert.equal(globalThis.localStorage.getItem(KEYS.scrollPos), null);

    setStorageConsent("accepted");
    assert.equal(setReadScroll("novel-1", "ep-2", 315), true);
    assert.equal(getReadScroll("novel-1", "ep-2"), 315);
    clearReadingHistory();
    assert.equal(getReadScroll("novel-1", "ep-2"), 0);
  });
});

describe("SEO helpers and built robots.txt / sitemap.xml integrity", () => {
  const rootDir = process.cwd();
  const allSeedIds = SEED_NOVELS.map((n) => n.id);

  it("generates canonical robots.txt, sitemap.xml with every catalog work, and OG/Twitter metadata", () => {
    assert.ok(allSeedIds.length > 0);
    assert.equal(new Set(allSeedIds).size, allSeedIds.length);
    assert.equal(toAbsoluteUrl("/"), `${SITE_URL}/`);
    assert.equal(toAbsoluteUrl("/covers/a.jpg"), `${SITE_URL}/covers/a.jpg`);

    const robotsData = buildRobotsData();
    assert.equal(robotsData.sitemap, `${SITE_URL}/sitemap.xml`);
    const robotsTxt = buildRobotsTxt();
    assert.ok(robotsTxt.includes("Allow: /"));
    assert.ok(robotsTxt.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));

    const entries = buildSitemapEntries(allSeedIds);
    assert.equal(entries.length, STATIC_ROUTES.length + allSeedIds.length);
    const xml = buildSitemapXml(allSeedIds);
    assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
    assert.ok(xml.includes("<urlset xmlns=\"http://www.sitemaps.org/schemas/sitemap/0.9\">"));
    for (const route of STATIC_ROUTES) {
      assert.ok(xml.includes(`<loc>${toAbsoluteUrl(route.path)}</loc>`), `missing static route ${route.path}`);
    }
    for (const id of allSeedIds) {
      assert.ok(xml.includes(`<loc>${SITE_URL}/novel/${id}/</loc>`), `missing seed novel ${id}`);
    }

    const siteMeta = buildSiteMetadata("/novels_toons");
    assert.equal(siteMeta.alternates.canonical, `${SITE_URL}/`);
    assert.equal(siteMeta.twitter.card, "summary_large_image");

    const novelMeta = buildNovelMetadata({
      id: allSeedIds[0],
      title: "테스트 소설",
      author: "작가A",
      genres: ["판타지", "미스터리"],
      synopsis: "줄거리 요약 텍스트입니다.",
      cover: `/covers/${allSeedIds[0]}.jpg`,
    });
    assert.equal(novelMeta.alternates.canonical, `${SITE_URL}/novel/${allSeedIds[0]}/`);
    assert.equal(novelMeta.openGraph.images[0].url, `${SITE_URL}/covers/${allSeedIds[0]}.jpg`);
    assert.equal(buildNovelMetadata({ id: "a", title: "가", cover: "/covers/a.jpg", ogImage: "/og/a.jpg" }).openGraph.images[0].url, `${SITE_URL}/og/a.jpg`);
    assert.equal(novelMeta.twitter.card, "summary_large_image");
    assert.ok(buildNovelDescription({ author: "작가A", genres: ["SF"], synopsis: "우주 이야기" }).includes("작가A"));
  });

  it("validates built out/robots.txt and out/sitemap.xml when build output is present", () => {
    const robotsPath = join(rootDir, "out/robots.txt");
    const sitemapPath = join(rootDir, "out/sitemap.xml");
    if (!existsSync(robotsPath) || !existsSync(sitemapPath)) {
      // CI에서는 npm test가 npm run build 이전에 실행되므로, 빌드 전에는 생성기 테스트로 검증하고 빌드 후 E2E에서 엄격 검증한다.
      return;
    }
    const robotsContent = readFileSync(robotsPath, "utf8");
    const sitemapContent = readFileSync(sitemapPath, "utf8");
    assert.match(robotsContent, /User-Agent:\s*\*/i);
    assert.match(robotsContent, /Allow:\s*\//);
    assert.ok(robotsContent.includes(`Sitemap: ${SITE_URL}/sitemap.xml`));
    assert.ok(sitemapContent.includes("<urlset"));
    for (const route of STATIC_ROUTES) {
      assert.ok(sitemapContent.includes(`<loc>${toAbsoluteUrl(route.path)}</loc>`), `out/sitemap.xml missing ${route.path}`);
    }
    for (const id of allSeedIds) {
      assert.ok(sitemapContent.includes(`<loc>${SITE_URL}/novel/${id}/</loc>`), `out/sitemap.xml missing ${id}`);
    }
  });
});

describe("scene.mjs — scene break detection", () => {
  it("accepts divider objects and star or dash lines, but not prose", () => {
    for (const p of [{ divider: true }, "*", "* * *", "***", " * * * ", "---"]) assert.equal(isSceneBreak(p), true, JSON.stringify(p));
    for (const p of ["", "*별표로 시작하는 문장", "“…….”", "4,212.", "—"]) assert.equal(isSceneBreak(p), false, JSON.stringify(p));
  });
});
