#!/usr/bin/env node
// 출판 품질 검증기: 공식 연재작의 메타·회차 번호·소설 본문·웹툰 컷·설정집·콘티를 전수 검사한다.
// 사용법: npm run validate:catalog                             (엄격 모드: 빠진 파일도 실패)
// 비공개 작품(catalog.json의 published: false)은 데이터·콘티 규칙만 검사하고 그림 대기는 경고로만 알린다.
//        npm run validate:catalog -- --allow-pending-assets   (아직 없는 본문·그림만 '대기'로 센다. 있는데 잘못된 파일은 그대로 실패)
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { GENRES, OFFICIAL_WORKS, FEATURED_IDS } from "../src/lib/novels.js";
import { countParagraphChars } from "../src/lib/publish-bundle.mjs";

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

export const LIMITS = {
  minSynopsis: 80,
  minEpisodes: 10,
  maxEpisodes: 120,
  minChars: 3500,
  minParagraphs: 25,
  minPanels: 6,
  minImageBytes: 5 * 1024,
};

// 독자에게 보이면 안 되는 LLM 작업 보고 문구
export const META_PATTERNS = [
  /집필\s*(?:을\s*)?완료/,
  /풀어\s?냈습니다/,
  /작성(?:을\s*완료)?했습니다/,
  /작성\s*완료/,
  /다음은\s*(?:제?\s*\d+\s*화\s*)?본문/,
  /(?:요청하신|요청에\s*따라)/,
  /(?:전체|최종)\s*본문\s*(?:입니다|집필)/,
  /```/,
  /(?:AI|인공지능)\s*(?:언어\s*)?모델로서/,
  /as an ai (?:language )?model/i,
];

export function findMetaPhrase(text) {
  for (const re of META_PATTERNS) {
    const m = String(text ?? "").match(re);
    if (m) return m[0];
  }
  return null;
}

const isText = (v) => typeof v === "string" && v.trim().length > 0;

function checkWork(work, fail) {
  if (!isText(work.id) || !/^[\w-]+$/.test(work.id)) fail("id가 없거나 주소로 쓸 수 없는 글자가 있음");
  if (!isText(work.title)) fail("title 없음");
  if (!isText(work.author)) fail("author 없음");
  if (!["소설", "웹툰"].includes(work.kind)) fail(`kind가 소설·웹툰이 아님: ${work.kind}`);
  const genres = Array.isArray(work.genres) ? work.genres : [];
  if (genres.length < 1 || genres.length > 3) fail(`장르는 1~3개여야 함 (현재 ${genres.length}개)`);
  if (new Set(genres).size !== genres.length) fail("장르 중복");
  for (const g of genres) if (!GENRES.includes(g)) fail(`표준 장르가 아님: ${g}`);
  const synopsis = String(work.synopsis || "").trim();
  if (synopsis.length < LIMITS.minSynopsis) fail(`줄거리 ${synopsis.length}자 (${LIMITS.minSynopsis}자 이상 필요)`);
  if (typeof work.completed !== "boolean") fail("completed가 true/false가 아님");
  for (const field of ["title", "synopsis"]) {
    const hit = findMetaPhrase(work[field]);
    if (hit) fail(`${field}에 작업 보고 문구: ${hit}`);
  }

  const episodes = work.episodes || [];
  if (episodes.length < LIMITS.minEpisodes || episodes.length > LIMITS.maxEpisodes) {
    fail(`회차 수 ${episodes.length}화 (${LIMITS.minEpisodes}~${LIMITS.maxEpisodes}화 필요)`);
  }
  episodes.forEach((ep, i) => {
    if (ep.no !== i + 1) fail(`회차 번호가 이어지지 않음: ${i + 1}번째 회차의 no=${ep.no}`);
    if (!isText(ep.title)) fail(`${i + 1}화 제목 없음`);
    const hit = findMetaPhrase(ep.title);
    if (hit) fail(`${i + 1}화 제목에 작업 보고 문구: ${hit}`);
  });
  if (new Set(episodes.map((e) => e.id)).size !== episodes.length) fail("회차 id 중복");
}

/** 소설 회차 본문(public/novels/<id>/<no>.json) 하나를 검사해 문제 목록을 돌려준다. */
export function checkNovelBody(body, ep = {}) {
  const problems = [];
  const paragraphs = Array.isArray(body?.paragraphs) ? body.paragraphs : [];
  const actual = countParagraphChars(paragraphs);
  if (!(Number(body?.charCount) >= LIMITS.minChars)) problems.push(`charCount ${body?.charCount} (${LIMITS.minChars} 이상 필요)`);
  if (actual < LIMITS.minChars) problems.push(`실제 본문 ${actual}자 (공백 제외 ${LIMITS.minChars}자 이상 필요)`);
  if (paragraphs.length < LIMITS.minParagraphs) problems.push(`문단 ${paragraphs.length}개 (${LIMITS.minParagraphs}개 이상 필요)`);
  paragraphs.forEach((p, i) => {
    if (!isText(p)) problems.push(`${i + 1}번째 문단이 비어 있음`);
    else if (i > 0 && isText(paragraphs[i - 1]) && p.trim() === paragraphs[i - 1].trim()) problems.push(`${i + 1}번째 문단이 바로 앞 문단과 같음`);
    const hit = findMetaPhrase(p);
    if (hit) problems.push(`${i + 1}번째 문단에 작업 보고 문구: ${hit}`);
  });
  for (const field of ["title", "summary", "authorComment"]) {
    const hit = findMetaPhrase(body?.[field]);
    if (hit) problems.push(`${field}에 작업 보고 문구: ${hit}`);
  }
  if (ep.no != null && body?.no !== ep.no) problems.push(`본문 no=${body?.no}가 목록의 ${ep.no}화와 다름`);
  if (ep.title != null && body?.title !== ep.title) problems.push(`본문 제목 "${body?.title}"이 목록 "${ep.title}"과 다름`);
  return problems;
}

/** 웹툰 회차 메타를 검사해 문제 목록을 돌려준다 (그림 파일은 따로 본다). */
export function checkToonEpisode(ep) {
  const problems = [];
  const images = Array.isArray(ep.images) ? ep.images : [];
  const alt = Array.isArray(ep.alt) ? ep.alt : [];
  if (images.length < LIMITS.minPanels) problems.push(`컷 ${images.length}개 (${LIMITS.minPanels}개 이상 필요)`);
  if (images.length !== alt.length) problems.push(`컷 ${images.length}개와 alt ${alt.length}개의 수가 다름`);
  alt.forEach((a, i) => {
    if (!isText(a)) problems.push(`${i + 1}번째 컷의 alt가 비어 있음`);
    const hit = findMetaPhrase(a);
    if (hit) problems.push(`${i + 1}번째 컷의 alt에 작업 보고 문구: ${hit}`);
  });
  return problems;
}

/** 콘티(scripts/webtoons/*.json)가 toons.json·인물 시트와 맞는지 검사한다. */
export function checkStoryboard(spec, work) {
  const problems = [];
  for (const key of ["title", "author", "completed", "synopsis"]) {
    if (spec[key] !== work[key]) problems.push(`콘티 ${key}가 카탈로그와 다름`);
  }
  if (JSON.stringify(spec.genres) !== JSON.stringify(work.genres)) problems.push("콘티 genres가 카탈로그와 다름");
  if ((spec.episodes || []).length !== work.episodes.length) problems.push(`콘티 ${spec.episodes?.length}화와 목록 ${work.episodes.length}화가 다름`);
  const names = new Set(Object.keys(spec.characters || {}));
  (spec.episodes || []).forEach((ep, ei) => {
    const listed = work.episodes[ei];
    if (listed && ep.title !== listed.title) problems.push(`콘티 ${ei + 1}화 제목이 목록과 다름`);
    if (listed && ep.panels.length !== listed.images?.length) problems.push(`콘티 ${ei + 1}화 컷 수가 목록과 다름`);
    ep.panels.forEach((p, pi) => {
      const at = `콘티 ${ei + 1}화 ${pi + 1}컷`;
      if (!isText(p.scene)) problems.push(`${at} scene 없음`);
      if (/[가-힣]/.test(String(p.scene).replace(/\{[^}]+\}/g, ""))) problems.push(`${at} scene에 한글이 섞임`);
      for (const [, name] of String(p.scene).matchAll(/\{([^}]+)\}/g)) if (!names.has(name)) problems.push(`${at} 인물 시트에 없는 이름: ${name}`);
      if (!isText(p.narr) && !p.say?.length) problems.push(`${at} 해설도 대사도 없음`);
      for (const line of p.say || []) if (!isText(line[0]) || !isText(line[1])) problems.push(`${at} 빈 대사`);
    });
  });
  return problems;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

/**
 * @param {{ works?: object[], rootDir?: string, allowPendingAssets?: boolean, featured?: string[] }} options
 * @returns {{ errors: string[], pending: string[], warnings: string[], stats: object }}
 */
export function validateCatalog({ works = OFFICIAL_WORKS, rootDir = DEFAULT_ROOT, allowPendingAssets = false, featured = FEATURED_IDS } = {}) {
  const errors = [];
  const pending = [];
  const warnings = [];
  const stats = { works: works.length, published: 0, novels: 0, toons: 0, novelEpisodes: 0, toonEpisodes: 0, panels: 0, bodiesReady: 0, panelsReady: 0, coversReady: 0 };
  const missing = (msg) => (allowPendingAssets ? pending : errors).push(msg);

  const checkImage = (publicPath, label, waiting = null) => {
    const file = join(rootDir, "public", publicPath);
    // 비공개 작품의 그림은 아직 없거나 덜 되었어도 개수만 센다
    if (waiting && !(existsSync(file) && statSync(file).size >= LIMITS.minImageBytes)) {
      waiting.count += 1;
      return false;
    }
    if (!existsSync(file)) {
      missing(`${label} 그림 없음: public${publicPath}`);
      return false;
    }
    const { size } = statSync(file);
    if (size < LIMITS.minImageBytes) {
      errors.push(`${label} 그림이 너무 작음(${size}B, ${LIMITS.minImageBytes}B 이상 필요): public${publicPath}`);
      return false;
    }
    return true;
  };

  const storyboards = new Map();
  const boardDir = join(rootDir, "scripts", "webtoons");
  if (existsSync(boardDir)) {
    for (const f of readdirSync(boardDir).filter((x) => x.endsWith(".json"))) {
      const spec = readJson(join(boardDir, f));
      storyboards.set(spec.id, spec);
    }
  }

  if (works.length === 0) errors.push("카탈로그에 작품이 없음");
  const ids = works.map((w) => w.id);
  if (new Set(ids).size !== ids.length) errors.push("작품 id 중복");
  const publicIds = works.filter((w) => w.published !== false).map((w) => w.id);
  if (works.length && !publicIds.length) errors.push("공개 작품이 없음");
  for (const id of featured) if (!publicIds.includes(id)) errors.push(`FEATURED_IDS에 공개 중이 아닌 작품: ${id}`);

  for (const work of works) {
    const fail = (msg) => errors.push(`[${work.id}] ${msg}`);
    const isPublic = work.published !== false;
    const waiting = isPublic ? null : { count: 0 };
    if (isPublic) stats.published += 1;
    checkWork(work, fail);
    if (checkImage(`/covers/${work.id}.jpg`, `[${work.id}] 표지`, waiting)) stats.coversReady += 1;

    if (isPublic && work.ogImage) checkImage(work.ogImage, `[${work.id}] 링크 미리보기`);

    const biblePath = join(rootDir, "docs", "bibles", `${work.id}.json`);
    if (existsSync(biblePath)) {
      const bible = readJson(biblePath);
      if (bible.title !== work.title) fail("설정집 제목이 카탈로그와 다름");
      const a = bible.episodes.map((e) => `${e.no}:${e.title}`).join("|");
      const b = work.episodes.map((e) => `${e.no}:${e.title}`).join("|");
      if (a !== b) fail("설정집 회차 번호·제목이 카탈로그와 다름");
    }

    if (work.kind === "웹툰") {
      stats.toons += 1;
      for (const ep of work.episodes) {
        stats.toonEpisodes += 1;
        checkToonEpisode(ep).forEach((p) => fail(`${ep.no}화 ${p}`));
        (ep.images || []).forEach((src, i) => {
          stats.panels += 1;
          const expected = `/toons/${work.id}/ep${String(ep.no).padStart(2, "0")}/${String(i + 1).padStart(2, "0")}.jpg`;
          if (src !== expected) fail(`${ep.no}화 ${i + 1}번째 컷 경로가 규칙과 다름: ${src}`);
          if (checkImage(src, `[${work.id}] ${ep.no}화 ${i + 1}번째 컷`, waiting)) stats.panelsReady += 1;
        });
      }
      if (storyboards.has(work.id)) checkStoryboard(storyboards.get(work.id), work).forEach(fail);
      else if (!isPublic) fail("비공개 웹툰의 콘티(scripts/webtoons/*.json)가 없음");
    } else {
      stats.novels += 1;
      for (const ep of work.episodes) {
        stats.novelEpisodes += 1;
        const rel = `public/novels/${work.id}/${ep.no}.json`;
        const file = join(rootDir, rel);
        if (!existsSync(file)) {
          if (ep.hasBody) fail(`${ep.no}화 목록에는 본문이 있다고 적혔지만 파일이 없음: ${rel}`);
          else if (!isPublic) waiting.count += 1;
          else missing(`[${work.id}] ${ep.no}화 본문 없음: ${rel}`);
          continue;
        }
        let body;
        try {
          body = readJson(file);
        } catch (e) {
          fail(`${ep.no}화 본문 JSON을 읽지 못함: ${e.message}`);
          continue;
        }
        const problems = checkNovelBody(body, ep);
        if (!ep.hasBody) problems.push("본문 파일은 있는데 novels-episodes.json의 hasBody가 true가 아님");
        if (ep.charCount !== body.charCount) problems.push(`목록 charCount ${ep.charCount}와 본문 ${body.charCount}가 다름`);
        problems.forEach((p) => fail(`${ep.no}화 ${p}`));
        if (problems.length === 0) stats.bodiesReady += 1;
      }
    }
    if (waiting) warnings.push(`[${work.id}] 비공개 작품: 준비되지 않은 파일 ${waiting.count}개`);
  }

  // 카탈로그에 없는 옛 에셋은 사이트 용량만 차지하므로 알려 준다
  for (const [dir, toId] of [["novels", (x) => x], ["toons", (x) => x], ["covers", (x) => x.replace(/\.\w+$/, "")]]) {
    const path = join(rootDir, "public", dir);
    if (!existsSync(path)) continue;
    const orphans = readdirSync(path).filter((x) => !x.startsWith(".") && !ids.includes(toId(x)));
    if (orphans.length) warnings.push(`public/${dir}에 카탈로그에 없는 항목 ${orphans.length}개: ${orphans.slice(0, 3).join(", ")}${orphans.length > 3 ? " …" : ""}`);
  }
  return { errors, pending, warnings, stats };
}

function printList(title, list, max = 40) {
  if (!list.length) return;
  console.log(`\n${title} ${list.length}건`);
  list.slice(0, max).forEach((x) => console.log(`  - ${x}`));
  if (list.length > max) console.log(`  … 외 ${list.length - max}건 (--verbose 로 전부 보기)`);
}

function main(argv) {
  const allowPendingAssets = argv.includes("--allow-pending-assets");
  const max = argv.includes("--verbose") ? Infinity : 40;
  const { errors, pending, warnings, stats } = validateCatalog({ allowPendingAssets });
  console.log(`카탈로그 검증 (${allowPendingAssets ? "제작 중 허용" : "엄격"} 모드)`);
  console.log(`  작품 ${stats.works}편, 공개 ${stats.published}편 (소설 ${stats.novels} · 웹툰 ${stats.toons}), 표지 ${stats.coversReady}/${stats.works}`);
  console.log(`  소설 본문 ${stats.bodiesReady}/${stats.novelEpisodes}화, 웹툰 ${stats.toonEpisodes}화 컷 ${stats.panelsReady}/${stats.panels}`);
  printList("[경고]", warnings, max);
  printList("[대기]", pending, max);
  printList("[오류]", errors, max);
  console.log(errors.length ? `\n실패: 오류 ${errors.length}건` : `\n통과${pending.length ? ` (대기 ${pending.length}건 남음)` : ""}`);
  if (errors.length) process.exitCode = 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv.slice(2));
}
