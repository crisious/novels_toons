#!/usr/bin/env node
// 소설 본문(public/novels/<id>/<no>.json)을 읽어 회차 목록 src/lib/novels-episodes.json 의
// 제목·요약·charCount·hasBody를 맞춘다. 본문은 고치지 않으며 몇 번을 실행해도 결과가 같다.
// 사용법: npm run sync:novels              (반영)
//        npm run sync:novels -- --check   (쓰지 않고 달라질 내용만 보기. 다르면 종료 코드 1)
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { countParagraphChars } from "../src/lib/publish-bundle.mjs";

const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

/** @param {{ rootDir?: string, check?: boolean }} options */
export function syncNovelEpisodes({ rootDir = DEFAULT_ROOT, check = false } = {}) {
  const listPath = join(rootDir, "src", "lib", "novels-episodes.json");
  const before = readFileSync(listPath, "utf8");
  const map = JSON.parse(before);
  const changes = [];
  const warnings = [];
  let ready = 0;
  let total = 0;

  for (const [id, episodes] of Object.entries(map)) {
    map[id] = episodes.map((ep) => {
      total += 1;
      const file = join(rootDir, "public", "novels", id, `${ep.no}.json`);
      let next = { ...ep, charCount: 0, hasBody: false };
      delete next.summary;
      if (existsSync(file)) {
        let body = null;
        try {
          body = JSON.parse(readFileSync(file, "utf8"));
        } catch (e) {
          // 다른 사람이 쓰는 중인 파일일 수 있으므로 멈추지 않고 '본문 없음'으로 둔다
          warnings.push(`${id} ${ep.no}화: JSON을 읽지 못함 (${e.message})`);
        }
        if (body && Array.isArray(body.paragraphs) && body.paragraphs.length > 0) {
          const actual = countParagraphChars(body.paragraphs);
          if (body.no !== ep.no) warnings.push(`${id} ${ep.no}화: 본문의 no가 ${body.no}`);
          if (body.charCount !== actual) warnings.push(`${id} ${ep.no}화: 본문 charCount ${body.charCount}, 실제(공백 제외) ${actual}`);
          next = { ...next, title: body.title || ep.title, summary: body.summary || "", charCount: Number(body.charCount) || actual, hasBody: true };
          if (body.date) next.date = body.date;
          ready += 1;
        } else if (body) {
          warnings.push(`${id} ${ep.no}화: 본문 문단이 비어 있음`);
        }
      }
      const keys = ["title", "summary", "charCount", "hasBody", "date"].filter((k) => ep[k] !== next[k]);
      if (keys.length) changes.push(`${id} ${ep.no}화: ${keys.join(", ")}`);
      return next;
    });
  }

  const after = JSON.stringify(map) + "\n";
  if (!check && after !== before) writeFileSync(listPath, after, "utf8");
  return { changes, warnings, ready, total };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const check = process.argv.includes("--check");
  const { changes, warnings, ready, total } = syncNovelEpisodes({ check });
  changes.forEach((c) => console.log(`  ${check ? "달라짐" : "반영"} ${c}`));
  warnings.forEach((w) => console.warn(`  [확인] ${w}`));
  console.log(`본문 ${ready}/${total}화, ${check ? "반영할" : "반영한"} 회차 ${changes.length}개${warnings.length ? `, 확인할 것 ${warnings.length}건` : ""}`);
  if (check && changes.length) process.exitCode = 1;
}
