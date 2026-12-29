import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";
import { GENRES, OFFICIAL_WORKS, SEED_NOVELS, FEATURED_IDS, seedById } from "../src/lib/novels.js";
import { checkNovelBody, checkToonEpisode, findMetaPhrase, validateCatalog } from "../scripts/validate-catalog.mjs";
import { syncNovelEpisodes } from "../scripts/sync-novel-episodes.mjs";

const goodBody = (no = 1) => ({
  no,
  title: `${no}번째 이야기`,
  summary: "요약",
  authorComment: "",
  charCount: 4500,
  paragraphs: Array.from({ length: 30 }, (_, i) => `${i % 10}번 문단 ${"가".repeat(146)}`),
});

// 임시 폴더에 소설 1편·웹툰 1편짜리 저장소를 만든다
function fixture() {
  const rootDir = mkdtempSync(join(tmpdir(), "catalog-"));
  const put = (rel, data) => {
    const path = join(rootDir, "public", rel);
    mkdirSync(join(path, ".."), { recursive: true });
    writeFileSync(path, data);
  };
  const base = { author: "작가", genres: ["판타지"], synopsis: "줄거리 ".repeat(30), completed: true };
  const novel = {
    ...base,
    id: "n1",
    title: "소설",
    kind: "소설",
    episodes: Array.from({ length: 10 }, (_, i) => ({ id: `n1-ep${i + 1}`, no: i + 1, title: `${i + 1}번째 이야기`, charCount: 4500, hasBody: true })),
  };
  const toon = {
    ...base,
    id: "t1",
    title: "웹툰",
    kind: "웹툰",
    episodes: Array.from({ length: 10 }, (_, i) => ({
      id: `t1-ep${i + 1}`,
      no: i + 1,
      title: `${i + 1}화`,
      images: Array.from({ length: 6 }, (_, k) => `/toons/t1/ep${String(i + 1).padStart(2, "0")}/0${k + 1}.jpg`),
      alt: Array(6).fill("설명"),
    })),
  };
  const img = Buffer.alloc(6000);
  for (const w of [novel, toon]) put(`covers/${w.id}.jpg`, img);
  for (const e of novel.episodes) put(`novels/n1/${e.no}.json`, JSON.stringify(goodBody(e.no)));
  for (const e of toon.episodes) for (const src of e.images) put(src, img);
  return { rootDir, put, works: [novel, toon], done: () => rmSync(rootDir, { recursive: true, force: true }) };
}

describe("official catalog", () => {
  it("exposes official works with honest zero starting views", () => {
    assert.ok(SEED_NOVELS.length > 0);
    for (const n of SEED_NOVELS) {
      assert.equal(n.source, "official");
      assert.ok(n.episodes.length > 0, n.id);
    }
    const catalog = JSON.parse(readFileSync(join(process.cwd(), "src/lib/catalog.json"), "utf8"));
    for (const { id } of catalog) {
      const work = OFFICIAL_WORKS.find((n) => n.id === id);
      assert.equal(work.views, 0);
      assert.ok(work.episodes.every((e) => e.views === 0), id);
    }
    assert.ok(FEATURED_IDS.every((id) => seedById(id)));
    // 공개 작품은 모두 추천 순서에 들어가고, 맨 앞에는 19금 작품이 오지 않으며 19금 작품은 맨 끝에 둔다
    assert.equal(SEED_NOVELS.length, 50);
    assert.equal(OFFICIAL_WORKS.length, 53);
    assert.equal(
      SEED_NOVELS.reduce((sum, n) => sum + n.episodes.length, 0),
      640,
    );
    assert.deepEqual(new Set(FEATURED_IDS), new Set(catalog.filter((w) => w.published).map((w) => w.id)));
    assert.equal(seedById(FEATURED_IDS[0]).adult, false);
    assert.equal(FEATURED_IDS.at(-1), "midnight-velvet-atelier");

    // 50부작 공개 웹툰 무결성 확인
    const flagshipToon = seedById("toon-glass-tower-clockmaker");
    assert.ok(flagshipToon, "공개 50부작 웹툰이 SEED_NOVELS에 존재해야 함");
    assert.equal(flagshipToon.kind, "웹툰");
    assert.equal(flagshipToon.completed, true);
    assert.equal(flagshipToon.episodes.length, 50);
    assert.equal(new Set(flagshipToon.episodes.map((e) => e.title)).size, 50);
    flagshipToon.episodes.forEach((ep, i) => {
      assert.equal(ep.no, i + 1);
      assert.ok(ep.images.length >= 6, `${ep.no}화 컷 수 부족`);
      assert.equal(ep.images.length, ep.alt.length);
    });

    // 100부작 공개 웹툰 무결성 확인
    const notLeavingToon = seedById("toon-not-leaving");
    assert.ok(notLeavingToon, "공개 100부작 웹툰이 SEED_NOVELS에 존재해야 함");
    assert.equal(notLeavingToon.kind, "웹툰");
    assert.equal(notLeavingToon.title, "가지 않는다");
    assert.equal(notLeavingToon.completed, true);
    assert.equal(notLeavingToon.episodes.length, 100);
    assert.equal(new Set(notLeavingToon.episodes.map((e) => e.title)).size, 100);
    notLeavingToon.episodes.forEach((ep, i) => {
      assert.equal(ep.no, i + 1);
      assert.ok(ep.images.length >= 6, `${ep.no}화 컷 수 부족`);
      assert.equal(ep.images.length, ep.alt.length);
    });
    assert.equal(notLeavingToon.episodes[99].images[0], "/toons/toon-not-leaving/ep100/01.jpg");
  });

  it("hides unpublished works everywhere the public list is used, and keeps their data", () => {
    for (const w of OFFICIAL_WORKS) {
      assert.equal(!!seedById(w.id), w.published, w.id);
      if (!w.published) assert.ok(!FEATURED_IDS.includes(w.id));
      if (w.kind === "웹툰") assert.ok(w.episodes.length >= 10, w.id);
    }
  });

  it("covers every genre plus the short and adult filters across the whole lineup", () => {
    for (const g of GENRES.filter((x) => x !== "웹소설")) {
      assert.ok(OFFICIAL_WORKS.some((n) => n.genres.includes(g)), `장르 탭이 비어 있음: ${g}`);
    }
    assert.ok(SEED_NOVELS.some((n) => n.isShort));
    assert.ok(SEED_NOVELS.some((n) => n.adult));
  });

  it("links both official and legacy seed works to static pages", () => {
    const src = readFileSync(join(process.cwd(), "src/lib/store.js"), "utf8");
    assert.match(src, /n\.source === "official" \|\| n\.source === "seed" \? `\/novel\/\$\{n\.id\}\/`/);
  });

  it("has valid metadata, bibles and storyboards (missing bodies and art are reported as pending)", () => {
    const { errors } = validateCatalog({ allowPendingAssets: true });
    assert.deepEqual(errors, []);
  });
});

describe("validate-catalog", () => {
  it("passes a complete catalog in strict mode", () => {
    const f = fixture();
    try {
      const { errors, pending } = validateCatalog({ ...f, featured: ["n1", "t1"] });
      assert.deepEqual([errors, pending], [[], []]);
    } finally {
      f.done();
    }
  });

  it("fails on missing files in strict mode but only defers them with the pending flag", () => {
    const f = fixture();
    try {
      rmSync(join(f.rootDir, "public/covers/n1.jpg"));
      rmSync(join(f.rootDir, "public/toons/t1/ep03/02.jpg"));
      rmSync(join(f.rootDir, "public/novels/n1/4.json"));
      f.works[0].episodes[3].hasBody = false;
      assert.equal(validateCatalog({ ...f, featured: [] }).errors.length, 3);
      const relaxed = validateCatalog({ ...f, featured: [], allowPendingAssets: true });
      assert.deepEqual([relaxed.errors.length, relaxed.pending.length], [0, 3]);
    } finally {
      f.done();
    }
  });

  it("treats art of unpublished works as a warning but still checks their data", () => {
    const f = fixture();
    try {
      const toon = f.works[1];
      toon.published = false;
      rmSync(join(f.rootDir, "public/toons"), { recursive: true });
      const spec = { ...toon, characters: { 하나: "Hana, a woman" }, episodes: toon.episodes.map((e) => ({ title: e.title, panels: e.images.map(() => ({ scene: "{하나} waving", narr: "안녕" })) })) };
      mkdirSync(join(f.rootDir, "scripts/webtoons"), { recursive: true });
      const save = () => writeFileSync(join(f.rootDir, "scripts/webtoons/t1.json"), JSON.stringify(spec));
      save();
      const clean = validateCatalog({ ...f, featured: ["n1"] });
      assert.deepEqual(clean.errors, []);
      assert.ok(clean.warnings.some((w) => w.includes("60개")));
      spec.episodes[0].panels[0].scene = "{모르는이} waving";
      save();
      toon.episodes[1].alt.pop();
      const errors = validateCatalog({ ...f, featured: ["n1"] }).errors.join("\n");
      assert.match(errors, /인물 시트에 없는 이름/);
      assert.match(errors, /수가 다름/);
      toon.published = true;
      assert.ok(validateCatalog({ ...f, featured: [] }).errors.length > 60);
    } finally {
      f.done();
    }
  });

  it("still fails on broken files with the pending flag", () => {
    const f = fixture();
    try {
      f.put("covers/n1.jpg", Buffer.alloc(10));
      f.put("novels/n1/2.json", JSON.stringify({ ...goodBody(2), summary: "제2화 전체 본문 집필 완료." }));
      f.works[1].episodes[4].no = 9;
      const { errors } = validateCatalog({ ...f, featured: [], allowPendingAssets: true });
      assert.ok(errors.some((e) => e.includes("너무 작음")));
      assert.ok(errors.some((e) => e.includes("summary에 작업 보고 문구")));
      assert.ok(errors.some((e) => e.includes("회차 번호가 이어지지 않음")));
    } finally {
      f.done();
    }
  });

  it("detects thin, empty, repeated and inflated novel bodies", () => {
    assert.deepEqual(checkNovelBody(goodBody()), []);
    const body = goodBody();
    body.paragraphs[3] = " ";
    body.paragraphs[6] = body.paragraphs[5];
    const problems = checkNovelBody(body).join("\n");
    assert.match(problems, /4번째 문단이 비어 있음/);
    assert.match(problems, /7번째 문단이 바로 앞 문단과 같음/);
    // charCount만 부풀린 짧은 본문도 잡는다
    assert.match(checkNovelBody({ ...goodBody(), paragraphs: ["짧다"] }).join("\n"), /실제 본문 2자/);
  });

  it("detects LLM report phrases and mismatched toon alts", () => {
    for (const s of ["본문 집필 완료", "긴장감 있게 풀어냈습니다.", "3,500자로 작성했습니다", "다음은 본문입니다", "```json"]) assert.ok(findMetaPhrase(s), s);
    assert.equal(findMetaPhrase("그는 이야기를 끝내고 찻잔을 내려놓았다."), null);
    assert.equal(checkToonEpisode({ images: ["a", "b"], alt: ["x", " ", "z"] }).length, 3);
  });
});

describe("sync-novel-episodes", () => {
  it("fills the episode list from bodies, is repeatable, and tolerates missing or half-written files", () => {
    const f = fixture();
    try {
      const listPath = join(f.rootDir, "src/lib/novels-episodes.json");
      mkdirSync(join(f.rootDir, "src/lib"), { recursive: true });
      const list = f.works[0].episodes.map((e) => ({ ...e, title: "옛 제목", charCount: 0, hasBody: false }));
      writeFileSync(listPath, JSON.stringify({ n1: list }));
      rmSync(join(f.rootDir, "public/novels/n1/3.json"));
      f.put("novels/n1/4.json", '{"no": 4, "para');

      assert.equal(syncNovelEpisodes({ rootDir: f.rootDir, check: true }).changes.length, 8);
      assert.equal(JSON.parse(readFileSync(listPath, "utf8")).n1[0].hasBody, false);

      const first = syncNovelEpisodes({ rootDir: f.rootDir });
      assert.deepEqual([first.ready, first.total], [8, 10]);
      assert.ok(first.warnings.some((w) => w.includes("4화")));
      const { n1 } = JSON.parse(readFileSync(listPath, "utf8"));
      assert.deepEqual([n1[0].title, n1[0].summary, n1[0].charCount, n1[0].hasBody], ["1번째 이야기", "요약", 4500, true]);
      assert.equal(n1[2].hasBody, false);
      assert.equal(syncNovelEpisodes({ rootDir: f.rootDir }).changes.length, 0);
    } finally {
      f.done();
    }
  });
});
