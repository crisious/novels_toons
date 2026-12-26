#!/usr/bin/env node
// 스튜디오에서 내보낸 공개 출판 번들(novels-toons-publish-bundle.json)을 저장소 정적 구조에 반영하는 CLI.
// 사용법: node scripts/import-publish-bundle.mjs <bundle.json> [--dry-run]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  countParagraphChars,
  pad2,
  parseImageDataUrl,
  validatePublishBundle,
} from "../src/lib/publish-bundle.mjs";

const SCRIPT_DIR = dirname(fileURLToPath(import.meta.url));
const DEFAULT_ROOT = resolve(SCRIPT_DIR, "..");
const START_MARKER = "// PUBLISH_IMPORTED_NOVELS_START";
const END_MARKER = "// PUBLISH_IMPORTED_NOVELS_END";

function ensureParentDir(filePath) {
  mkdirSync(dirname(filePath), { recursive: true });
}

function readJsonFile(filePath, fallback) {
  if (!existsSync(filePath)) return fallback;
  return JSON.parse(readFileSync(filePath, "utf8"));
}

function parseImportedNovelsBlock(source) {
  const startIdx = source.indexOf(START_MARKER);
  const endIdx = source.indexOf(END_MARKER);
  if (startIdx < 0 || endIdx < 0 || endIdx <= startIdx) {
    throw new Error(`src/lib/novels.js에서 ${START_MARKER} ~ ${END_MARKER} 구간을 찾지 못했습니다.`);
  }
  const block = source.slice(startIdx + START_MARKER.length, endIdx);
  const match = block.match(/const\s+IMPORTED_NOVELS\s*=\s*(\[[\s\S]*?\])\s*;/);
  if (!match) {
    throw new Error("src/lib/novels.js의 IMPORTED_NOVELS 배열을 읽지 못했습니다.");
  }
  const list = JSON.parse(match[1]);
  if (!Array.isArray(list)) {
    throw new Error("IMPORTED_NOVELS가 배열 형식이 아닙니다.");
  }
  return { startIdx, endIdx, list };
}

function updateImportedNovelsSource(source, nextList) {
  const { startIdx, endIdx } = parseImportedNovelsBlock(source);
  const serialized = JSON.stringify(nextList, null, 2);
  const replacement = `${START_MARKER}\nconst IMPORTED_NOVELS = ${serialized};\n`;
  return source.slice(0, startIdx) + replacement + source.slice(endIdx);
}

/**
 * 공개 출판 번들을 검증하고 저장소 정적 에셋 및 시드 메타에 반영한다.
 * @param {string|object} bundleInput - 번들 JSON 파일 경로 또는 파싱된 번들 객체
 * @param {{ rootDir?: string, dryRun?: boolean }} options
 */
export function importPublishBundle(bundleInput, { rootDir = DEFAULT_ROOT, dryRun = false } = {}) {
  let bundle;
  if (typeof bundleInput === "string") {
    const absPath = resolve(bundleInput);
    if (!existsSync(absPath)) {
      throw new Error(`번들 파일을 찾을 수 없습니다: ${absPath}`);
    }
    try {
      bundle = JSON.parse(readFileSync(absPath, "utf8"));
    } catch (err) {
      throw new Error(`번들 JSON 파싱 실패: ${err.message}`);
    }
  } else {
    bundle = bundleInput;
  }

  const validation = validatePublishBundle(bundle);
  if (!validation.ok) {
    const err = new Error(`출판 번들 검증 실패:\n- ${validation.errors.join("\n- ")}`);
    err.validation = validation;
    throw err;
  }

  const novelsJsPath = join(rootDir, "src", "lib", "novels.js");
  const novelsEpisodesPath = join(rootDir, "src", "lib", "novels-episodes.json");
  const toonsJsonPath = join(rootDir, "src", "lib", "toons.json");

  const novelsJsSource = readFileSync(novelsJsPath, "utf8");
  const { list: existingImportedNovels } = parseImportedNovelsBlock(novelsJsSource);
  const nextImportedNovels = [...existingImportedNovels];
  const nextEpisodesMap = readJsonFile(novelsEpisodesPath, {});
  const nextToons = readJsonFile(toonsJsonPath, []);

  const plannedWrites = [];
  const updatedWorks = [];

  for (const work of bundle.works) {
    let coverPublicPath = null;
    if (work.cover?.dataUrl) {
      const parsed = parseImageDataUrl(work.cover.dataUrl);
      if (!parsed) throw new Error(`${work.id}: 표지 이미지 디코딩 실패`);
      const rel = `public/covers/${work.id}.jpg`;
      coverPublicPath = `/covers/${work.id}.jpg`;
      plannedWrites.push({
        relPath: rel,
        absPath: join(rootDir, rel),
        content: Buffer.from(parsed.base64, "base64"),
      });
    }

    const sortedEpisodes = [...work.episodes].sort((a, b) => a.no - b.no);

    if (work.kind === "소설") {
      const epMetaList = [];
      for (const ep of sortedEpisodes) {
        const charCount = Number(ep.charCount) || countParagraphChars(ep.paragraphs);
        const rel = `public/novels/${work.id}/${ep.no}.json`;
        const epBody = {
          novelId: work.id,
          no: ep.no,
          title: ep.title,
          ...(ep.label ? { label: ep.label } : {}),
          date: ep.date || "",
          summary: ep.summary || "",
          charCount,
          paragraphs: ep.paragraphs,
          authorComment: ep.authorComment || "",
        };
        plannedWrites.push({
          relPath: rel,
          absPath: join(rootDir, rel),
          content: JSON.stringify(epBody, null, 2) + "\n",
        });
        epMetaList.push({
          id: ep.id || `${work.id}-ep${ep.no}`,
          no: ep.no,
          title: ep.title,
          ...(ep.label ? { label: ep.label } : {}),
          views: Number(ep.views) || 0,
          date: ep.date || "",
          charCount,
          hasBody: true,
          ...(ep.ai ? { ai: true } : {}),
        });
      }

      nextEpisodesMap[work.id] = epMetaList;

      const novelMeta = {
        id: work.id,
        title: work.title,
        author: work.author,
        kind: "소설",
        genres: work.genres || [],
        views: Number(work.views) || 0,
        hue: typeof work.hue === "number" ? work.hue : 0,
        adult: !!work.adult,
        completed: !!work.completed,
        aiAssisted: !!work.aiAssisted,
        synopsis: work.synopsis || "",
        cover: coverPublicPath,
      };
      const existingIdx = nextImportedNovels.findIndex((n) => n.id === work.id);
      if (existingIdx >= 0) nextImportedNovels[existingIdx] = novelMeta;
      else nextImportedNovels.push(novelMeta);

      updatedWorks.push({
        id: work.id,
        title: work.title,
        kind: work.kind,
        episodes: sortedEpisodes.length,
        action: existingIdx >= 0 ? "updated" : "added",
      });
    } else if (work.kind === "웹툰") {
      const toonEpisodes = [];
      for (const ep of sortedEpisodes) {
        const epDir = `ep${pad2(ep.no)}`;
        const publicImages = [];
        for (let pi = 0; pi < ep.panels.length; pi++) {
          const panel = ep.panels[pi];
          const parsed = parseImageDataUrl(panel.dataUrl);
          if (!parsed) throw new Error(`${work.id} ${ep.no}화 ${pi + 1}번째 컷 디코딩 실패`);
          const fileName = `${pad2(pi + 1)}.jpg`;
          const rel = `public/toons/${work.id}/${epDir}/${fileName}`;
          publicImages.push(`/toons/${work.id}/${epDir}/${fileName}`);
          plannedWrites.push({
            relPath: rel,
            absPath: join(rootDir, rel),
            content: Buffer.from(parsed.base64, "base64"),
          });
        }
        toonEpisodes.push({
          id: ep.id || `${work.id}-ep${ep.no}`,
          no: ep.no,
          title: ep.title,
          date: ep.date || "",
          views: Number(ep.views) || 0,
          ai: !!ep.ai,
          images: publicImages,
          ...(Array.isArray(ep.alt) && ep.alt.some(Boolean) ? { alt: ep.alt } : {}),
        });
      }

      const toonMeta = {
        id: work.id,
        title: work.title,
        author: work.author,
        genres: work.genres || [],
        views: Number(work.views) || 0,
        hue: typeof work.hue === "number" ? work.hue : 0,
        adult: !!work.adult,
        completed: !!work.completed,
        aiAssisted: !!work.aiAssisted,
        cover: coverPublicPath,
        synopsis: work.synopsis || "",
        episodes: toonEpisodes,
      };
      const existingIdx = nextToons.findIndex((t) => t.id === work.id);
      if (existingIdx >= 0) nextToons[existingIdx] = toonMeta;
      else nextToons.push(toonMeta);

      updatedWorks.push({
        id: work.id,
        title: work.title,
        kind: work.kind,
        episodes: sortedEpisodes.length,
        action: existingIdx >= 0 ? "updated" : "added",
      });
    }
  }

  const touchedMetadata = [];
  const hasNovelUpdates = updatedWorks.some((w) => w.kind === "소설");
  const hasToonUpdates = updatedWorks.some((w) => w.kind === "웹툰");

  if (hasNovelUpdates) {
    touchedMetadata.push("src/lib/novels.js", "src/lib/novels-episodes.json");
  }
  if (hasToonUpdates) {
    touchedMetadata.push("src/lib/toons.json");
  }

  if (!dryRun) {
    for (const item of plannedWrites) {
      ensureParentDir(item.absPath);
      writeFileSync(item.absPath, item.content);
    }
    if (hasNovelUpdates) {
      writeFileSync(novelsEpisodesPath, JSON.stringify(nextEpisodesMap) + "\n", "utf8");
      const nextSource = updateImportedNovelsSource(novelsJsSource, nextImportedNovels);
      writeFileSync(novelsJsPath, nextSource, "utf8");
    }
    if (hasToonUpdates) {
      writeFileSync(toonsJsonPath, JSON.stringify(nextToons, null, 1) + "\n", "utf8");
    }
  }

  return {
    dryRun,
    warnings: validation.warnings,
    works: updatedWorks,
    files: plannedWrites.map((w) => w.relPath),
    metadataFiles: touchedMetadata,
  };
}

function main(argv) {
  const args = argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const bundleArg = args.find((a) => !a.startsWith("-"));
  if (!bundleArg) {
    console.error("사용법: node scripts/import-publish-bundle.mjs <bundle.json> [--dry-run]");
    process.exit(1);
  }
  try {
    const res = importPublishBundle(bundleArg, { dryRun });
    const modeLabel = dryRun ? "[DRY-RUN] " : "";
    console.log(`${modeLabel}출판 번들 반영 ${dryRun ? "시뮬레이션 " : ""}완료: 작품 ${res.works.length}편, 정적 파일 ${res.files.length}개`);
    for (const w of res.works) {
      console.log(`  - [${w.action}] (${w.kind}) ${w.title} (${w.id}) · ${w.episodes}화`);
    }
    if (res.metadataFiles.length > 0) {
      console.log(`  메타 갱신: ${res.metadataFiles.join(", ")}`);
    }
    for (const warn of res.warnings) {
      console.warn(`  [경고] ${warn}`);
    }
  } catch (err) {
    console.error(err.message);
    process.exit(1);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main(process.argv);
}
