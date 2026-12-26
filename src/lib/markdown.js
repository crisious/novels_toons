// Markdown(.md)·텍스트(.txt) 원고 → 집필실 소설(JSON) 변환기.
// 집필실의 "프로젝트 가져오기"가 읽는 Novel 모양 그대로 만든다:
// { id, title, description, cover_hue, episodes: [{ id, title, kind, status, description, blocks: [{ id, kind, text }], author_comment, memo, manual_line_break, collapsed }], wiki: [] }
//
// 알아듣는 원고 모양
// - 맨 앞 --- 사이의 머리말(front matter): title/제목, description/소개/줄거리, genres/장르, author/작가, adult/19금
// - # 제목 → 작품 제목, ## 회차 제목 → 회차 (제목 없이 # 1화, # 2화 … 만 있어도 회차로 본다)
// - 회차 제목 없이 "1화", "제2화 …", "프롤로그" 같은 줄만 있어도 회차로 나눈다
// - 첫 회차 앞의 글 → 작품 소개
// - ---, ***, * * *, ◆◆◆ 같은 줄 → 장면 구분선
// - <!-- 메모 --> 또는 %% 메모 %% → 독자에게 안 보이는 주석
// - "작가의 말" 줄 아래 → 그 회차의 작가의 말
// 서식 맞춤: 마크다운 기호 지우기, 곧은 따옴표 → “ ” ‘ ’, ... → …, 줄 끝이 문장이 아닌 줄바꿈 이어 붙이기, 앞뒤 공백 정리
import { notifyWriterLibraryChanged } from "./writer-sync.mjs";

const EP_TITLE = /^(?:제\s*)?\d+\s*[화회편장](?:\s|[.:：\-–—]|$)|^(?:프롤로그|에필로그|외전|번외(?:편)?|특별편|후일담|서장|종장|막간)(?:\s|[.:：\-–—]|$)|^(?:episode|ep\.?|chapter|ch\.?)\s*\d+/i;
const DIVIDER = /^\s*(?:[-*_＊※◆◇○●■□☆★~=•·]\s*){3,}$/;
const AUTHOR_NOTE = /^(?:#{1,6}\s*)?(?:\*\*|__)?\s*[[【(]?\s*(?:작가의\s*말|작가\s*후기|후기|author'?s?\s*note)\s*[\]】)]?\s*(?:\*\*|__)?\s*[:：]?\s*(.*)$/i;
const TERMINAL = /[.!?…。？！~"'”’」』)\]>》〉]$|[다요죠까네군나]$/;
const OPENER = /^["'“‘「『([—–\-<《]/;

function hashId(text) {
  // 같은 제목이면 같은 번호 → 고친 원고를 다시 올리면 같은 작품으로 업데이트된다
  let h = 2166136261;
  for (const ch of text) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return 100000 + (h % 900000000);
}

function parseFrontMatter(src) {
  const m = src.match(/^---[ \t]*\n([\s\S]*?)\n---[ \t]*(?:\n|$)/);
  if (!m) return { meta: {}, body: src };
  const meta = {};
  for (const line of m[1].split("\n")) {
    const kv = line.match(/^\s*([^:#]+?)\s*:\s*(.*)$/);
    if (!kv) continue;
    let v = kv[2].trim().replace(/^["']|["']$/g, "");
    if (/^\[.*\]$/.test(v)) v = v.slice(1, -1).split(",").map((s) => s.trim().replace(/^["']|["']$/g, "")).filter(Boolean);
    meta[kv[1].trim().toLowerCase()] = v;
  }
  return { meta, body: src.slice(m[0].length) };
}

const pick = (meta, ...keys) => {
  for (const k of keys) if (meta[k] != null && meta[k] !== "") return meta[k];
  return null;
};
const asList = (v) => (Array.isArray(v) ? v : v ? String(v).split(/[,，/·]/).map((s) => s.trim()).filter(Boolean) : []);
const asBool = (v) => (Array.isArray(v) ? false : /^(true|yes|y|1|예|네|o)$/i.test(String(v || "").trim()));

// 한 줄 안의 마크다운 기호 지우기
function stripInline(s, stats) {
  let t = s;
  t = t.replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  t = t.replace(/\[([^\]]+)\]\([^)]*\)/g, "$1");
  t = t.replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, "$2").replace(/\[\[([^\]]+)\]\]/g, "$1");
  const before = t;
  t = t.replace(/\*\*\*(.+?)\*\*\*/g, "$1").replace(/\*\*(.+?)\*\*/g, "$1").replace(/__(.+?)__/g, "$1");
  t = t.replace(/(^|[^*\w])\*(?!\s)(.+?)(?<!\s)\*(?!\*)/g, "$1$2").replace(/(^|\s)_(?!\s)(.+?)(?<!\s)_(?=\s|$|[.,!?])/g, "$1$2");
  t = t.replace(/~~(.+?)~~/g, "$1").replace(/==(.+?)==/g, "$1").replace(/`([^`]+)`/g, "$1");
  if (t !== before) stats.marks++;
  t = t.replace(/\\([\\`*_{}[\]()#+\-.!>~|])/g, "$1");
  t = t.replace(/<\/?(?:b|i|u|em|strong|span|font|small|big|mark)[^>]*>/gi, "");
  t = t.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"');
  return t;
}

// 문단 하나 다듬기: 따옴표, 말줄임표, 공백
function tidy(p, stats) {
  let t = p.replace(/[\u3000\t]+/g, " ").replace(/ {2,}/g, " ").trim();
  const q = t;
  t = t.replace(/(^|[\s([{<「『—–-])"/g, "$1“").replace(/"/g, "”");
  t = t.replace(/(^|[\s([{<「『—–-])'/g, "$1‘").replace(/(?<![A-Za-z])'|'(?![A-Za-z])/g, "’");
  if (t !== q) stats.quotes++;
  const e = t;
  t = t.replace(/\.{3,}|。{3,}|(?:\. ){2,}\./g, "…").replace(/…{2,}/g, "……");
  if (t !== e) stats.ellipsis++;
  return t;
}

// 빈 줄로 나뉜 덩어리 안의 줄들을 문단으로: 문장이 끝나지 않은 줄바꿈은 이어 붙인다
function chunkToParagraphs(lines, stats) {
  const out = [];
  let cur = "";
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (!cur) cur = line;
    else if (!TERMINAL.test(cur) && !OPENER.test(line) && !OPENER.test(cur)) {
      cur = `${cur} ${line}`;
      stats.merged++;
    } else {
      out.push(cur);
      cur = line;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function episodeKind(title) {
  if (/^프롤로그|^서장|prologue/i.test(title)) return "Prologue";
  if (/^에필로그|^종장|^후일담|epilogue/i.test(title)) return "Epilogue";
  if (/^(외전|번외|특별편|막간)|special/i.test(title)) return "Special";
  return "Normal";
}

// "1화. 첫 만남" → "첫 만남" (숫자는 사이트가 붙인다)
function cleanEpisodeTitle(raw, no, stats) {
  const t = stripInline(raw, { marks: 0 }).trim();
  const m = t.match(/^(?:제\s*)?(\d+)\s*[화회편장]\s*[.:：\-–—)]?\s*(.*)$/) || t.match(/^(?:episode|ep\.?|chapter|ch\.?)\s*(\d+)\s*[.:：\-–—)]?\s*(.*)$/i);
  if (m) {
    stats.titles++;
    return m[2].trim() || `${Number(m[1])}화`;
  }
  return t || `${no}화`;
}

// 본문 줄 → 집필실 블록들
function bodyToBlocks(lines, stats, nextId) {
  const blocks = [];
  let author = [];
  let inAuthor = false;
  let chunk = [];
  const flush = () => {
    for (const p of chunkToParagraphs(chunk, stats)) {
      const text = tidy(p, stats);
      if (text) blocks.push({ id: nextId(), kind: "Describe", text });
    }
    chunk = [];
  };
  for (const raw of lines) {
    if (raw.startsWith("\u0000C")) {
      flush();
      const text = raw.slice(2).trim();
      if (text) {
        blocks.push({ id: nextId(), kind: "Comment", text });
        stats.comments++;
      }
      continue;
    }
    let line = raw.replace(/\s+$/, "");
    if (inAuthor) {
      author.push(line.replace(/^\s*>\s?/, ""));
      continue;
    }
    const an = line.match(AUTHOR_NOTE);
    if (an && line.length < 60 && !/^["“]/.test(line)) {
      flush();
      inAuthor = true;
      if (an[1]) author.push(an[1]);
      continue;
    }
    if (DIVIDER.test(line)) {
      flush();
      if (blocks.length && blocks[blocks.length - 1].kind !== "Divider") {
        blocks.push({ id: nextId(), kind: "Divider", text: "" });
        stats.dividers++;
      }
      continue;
    }
    if (!line.trim() || /^\s*<br\s*\/?>\s*$/i.test(line)) {
      flush();
      continue;
    }
    // 소제목(###)·인용(>)·목록 기호는 글자만 남긴다
    line = line.replace(/^\s*#{3,6}\s+/, "").replace(/^\s*>\s?/, "").replace(/^\s*[*+]\s+/, "");
    // 줄 안의 <br> 은 문단 나눔
    const parts = line.split(/<br\s*\/?>/i);
    parts.forEach((part, i) => {
      chunk.push(stripInline(part, stats));
      if (i < parts.length - 1) flush();
    });
  }
  flush();
  while (blocks.length && blocks[blocks.length - 1].kind === "Divider") blocks.pop();
  while (blocks.length && blocks[0].kind === "Divider") blocks.shift();
  const authorText = author
    .map((l) => stripInline(l, stats))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (authorText) stats.authorNotes++;
  return { blocks, authorComment: authorText ? tidy(authorText.replace(/\n(?!\n)/g, " "), stats) : "" };
}

/**
 * 원고 글 → { novel, meta, report }
 * novel은 집필실 Novel 모양, meta는 사이트용(장르·작가·19금), report는 고친 내용 요약.
 */
export function parseMarkdownNovel(input, fileName = "원고.md") {
  const stats = { marks: 0, quotes: 0, ellipsis: 0, merged: 0, dividers: 0, comments: 0, titles: 0, authorNotes: 0 };
  const warnings = [];
  let src = String(input || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const { meta, body } = parseFrontMatter(src);
  src = body;
  // 주석을 한 줄 표시로 바꿔 둔다 (\u0000C + 내용)
  src = src.replace(/<!--([\s\S]*?)-->/g, (_, c) => `\n\u0000C ${c.replace(/\s*\n\s*/g, " ").trim()}\n`);
  src = src.replace(/%%([\s\S]*?)%%/g, (_, c) => `\n\u0000C ${c.replace(/\s*\n\s*/g, " ").trim()}\n`);
  let lines = src.split("\n");
  // 밑줄식 제목(제목 다음 줄 ===)을 # 제목으로
  lines = lines.flatMap((l, i) => (/^=+\s*$/.test(l) && i > 0 && lines[i - 1].trim() ? [] : /^=+\s*$/.test(lines[i + 1] || "") && l.trim() ? [`# ${l}`] : [l]));

  const heads = lines.map((l, i) => {
    const m = l.match(/^(#{1,2})\s+(.+?)\s*#*\s*$/);
    return m ? { i, level: m[1].length, text: m[2].trim() } : null;
  }).filter(Boolean);
  const h1 = heads.filter((h) => h.level === 1);
  const h2 = heads.filter((h) => h.level === 2);
  const fmTitle = pick(meta, "title", "제목");
  let title = fmTitle ? String(fmTitle) : "";
  let titleLine = -1;
  let marks = []; // { i, text, group }

  if (h2.length) {
    // ## 회차. 첫 # 은 작품 제목(회차 이름처럼 보이지 않으면), 그 밖의 # 은 부·장 묶음
    const firstH1 = h1[0];
    if (!title && firstH1 && !EP_TITLE.test(firstH1.text)) {
      title = firstH1.text;
      titleLine = firstH1.i;
    } else if (firstH1 && firstH1.text === title) titleLine = firstH1.i;
    marks = heads.filter((h) => h.i !== titleLine).map((h) => ({ i: h.i, text: h.text, group: h.level === 1 }));
  } else if (h1.length) {
    const first = h1[0];
    if (!title && !EP_TITLE.test(first.text) && h1.length > 1) {
      title = first.text;
      titleLine = first.i;
    } else if (!title && h1.length === 1 && !EP_TITLE.test(first.text)) {
      title = first.text;
      titleLine = first.i;
    } else if (first.text === title) titleLine = first.i;
    marks = h1.filter((h) => h.i !== titleLine).map((h) => ({ i: h.i, text: h.text, group: false }));
  }
  if (!marks.length) {
    // 제목 기호 없이 "1화", "프롤로그" 같은 줄로 나뉜 원고
    marks = lines
      .map((l, i) => ({ i, text: stripInline(l.replace(/^#+\s*/, ""), { marks: 0 }).replace(/^\*\*|\*\*$/g, "").trim() }))
      .filter((x) => x.i !== titleLine && x.text.length <= 40 && EP_TITLE.test(x.text) && !lines[x.i].trim().startsWith(">") && (x.i === 0 || !lines[x.i - 1].trim() || x.i === titleLine + 1))
      .map((x) => ({ ...x, group: false }));
  }
  if (!title) title = fileName.replace(/\.(md|markdown|txt)$/i, "").replace(/[_]+/g, " ").trim() || "제목 없는 소설";
  title = stripInline(title, { marks: 0 }).trim();

  // 번호: 작품 번호는 제목에서, 회차 번호는 "작품 번호 × 10000 + 회차 순서"라서 고친 원고를 다시 올려도 같다
  const novelId = hashId(title);
  const base = novelId * 10000;
  let n = base + 1000;
  const nextId = () => ++n;
  let epSeq = 0;
  const epId = () => base + ++epSeq;
  const start = titleLine + 1;
  const firstMark = marks.length ? marks[0].i : lines.length;
  // 소개: 머리말 설명이 먼저, 없으면 제목과 첫 회차 사이 글
  let description = pick(meta, "description", "synopsis", "소개", "줄거리", "작품 소개") || "";
  const intro = lines.slice(Math.max(0, start), firstMark);
  const introParas = chunkToParagraphs(
    intro.filter((l) => !l.startsWith("\u0000C") && !DIVIDER.test(l)).map((l) => stripInline(l.replace(/^\s*>\s?/, ""), stats)),
    stats,
  );
  if (!description && marks.length) description = introParas.map((p) => tidy(p, stats)).join("\n");
  description = String(description).trim();

  const episodes = [];
  if (!marks.length) {
    const { blocks, authorComment } = bodyToBlocks(lines.slice(start), stats, nextId);
    if (blocks.length) episodes.push(makeEpisode(epId(), `1화`, "Normal", blocks, authorComment));
    warnings.push("회차를 나누는 제목(## 1화 같은 줄)을 찾지 못해 원고 전체를 한 회차로 만들었어요.");
  } else {
    let no = 0;
    marks.forEach((mk, k) => {
      const end = k + 1 < marks.length ? marks[k + 1].i : lines.length;
      const bodyLines = lines.slice(mk.i + 1, end);
      if (mk.group) {
        episodes.push({ ...makeEpisode(epId(), stripInline(mk.text, stats).trim(), "Group", [{ id: nextId(), kind: "Describe", text: "" }], ""), status: "InProgress" });
        // 묶음 제목 바로 아래 글은 첫 회차 앞이면 버리지 않고 소개 뒤에 붙인다
        if (no === 0) {
          const groupIntro = chunkToParagraphs(
            bodyLines
              .filter((l) => !l.startsWith("\u0000C") && !DIVIDER.test(l))
              .map((l) => stripInline(l.replace(/^\s*>\s?/, ""), stats)),
            stats,
          )
            .map((p) => tidy(p, stats))
            .filter(Boolean)
            .join("\n");
          if (groupIntro) {
            description = description ? `${description}\n\n${groupIntro}` : groupIntro;
          }
        }
        return;
      }
      no++;
      const { blocks, authorComment } = bodyToBlocks(bodyLines, stats, nextId);
      const epTitle = cleanEpisodeTitle(mk.text, no, stats);
      if (!blocks.some((b) => b.kind === "Describe")) {
        warnings.push(`본문이 없어 뺀 회차: ‘${epTitle}’`);
        no--;
        return;
      }
      episodes.push(makeEpisode(epId(), epTitle, episodeKind(epTitle), blocks, authorComment));
    });
  }

  const real = episodes.filter((e) => e.kind !== "Group");
  const chars = real.reduce((s, e) => s + e.blocks.reduce((a, b) => a + (b.kind === "Describe" ? b.text.replace(/\s/g, "").length : 0), 0), 0);
  for (const e of real) {
    const c = e.blocks.reduce((a, b) => a + (b.kind === "Describe" ? b.text.replace(/\s/g, "").length : 0), 0);
    if (c > 30000) warnings.push(`‘${e.title}’ 회차가 ${c.toLocaleString("en-US")}자로 아주 길어요. 나눠 올리는 편이 읽기 좋아요.`);
  }
  if (!real.length) throw new Error("원고에서 본문을 찾지 못했어요. 빈 파일인지 확인해 주세요.");

  const novel = { id: novelId, title, description, cover_hue: novelId % 8, episodes, wiki: [] };
  const genres = asList(pick(meta, "genres", "genre", "장르", "tags"));
  return {
    novel,
    meta: {
      genres,
      author: pick(meta, "author", "작가", "필명") || "",
      adult: asBool(pick(meta, "adult", "19금", "성인")),
      completed: asBool(pick(meta, "completed", "완결")),
    },
    report: { fileName, episodes: real.length, groups: episodes.length - real.length, chars, ...stats, warnings },
  };
}

function makeEpisode(id, title, kind, blocks, authorComment) {
  return { id, title, kind, status: "Completed", description: "", blocks, author_comment: authorComment || "", memo: "", manual_line_break: false, collapsed: false };
}

// 고친 내용을 사람이 읽을 말로
export function reportLines(r) {
  const out = [`회차 ${r.episodes}개${r.groups ? ` (묶음 ${r.groups}개)` : ""} · ${r.chars.toLocaleString("en-US")}자`];
  const fixes = [
    r.titles && `회차 제목 앞 번호 정리 ${r.titles}`,
    r.merged && `끊긴 줄 이어 붙이기 ${r.merged}`,
    r.quotes && `따옴표 맞춤 ${r.quotes}문단`,
    r.ellipsis && `말줄임표 맞춤 ${r.ellipsis}`,
    r.marks && `마크다운 기호 지우기 ${r.marks}`,
    r.dividers && `장면 구분선 ${r.dividers}`,
    r.comments && `숨김 주석 ${r.comments}`,
    r.authorNotes && `작가의 말 ${r.authorNotes}`,
  ].filter(Boolean);
  if (fixes.length) out.push(fixes.join(" · "));
  return out;
}

// 집필실(웹) 서재에 소설을 넣는다. 번호가 서재의 다른 것과 겹치지 않으면 그대로 두어
// 연재 중인 작품과 계속 이어지게 하고, 겹치면 서재의 다음 번호부터 새로 붙인다(집필실 가져오기와 같은 규칙).
// 같은 제목의 소설이 있으면 바꿔 끼운다(위키는 남긴다).
// 집필실 탭이 열려 있으면 그 탭이 저장하면서 덮어쓸 수 있으니, 닫았다가 다시 열어야 보인다.
export function addToWriterLibrary(novel, key = "novel_like_library") {
  const raw = window.localStorage.getItem(key);
  let lib;
  if (raw) {
    lib = JSON.parse(raw);
    if (!lib || !Array.isArray(lib.novels) || typeof lib.next_id !== "number") throw new Error("집필실 서재를 읽지 못했어요.");
  } else lib = { novels: [], next_id: 1000, local_memo: "", phrases: [] };
  const same = lib.novels.findIndex((n) => n.title === novel.title);
  const others = lib.novels.filter((_, i) => i !== same);
  const used = new Set();
  for (const n of others) {
    used.add(n.id);
    for (const e of n.episodes || []) {
      used.add(e.id);
      for (const b of e.blocks || []) used.add(b.id);
    }
    for (const w of n.wiki || []) used.add(w.id);
  }
  const copy = JSON.parse(JSON.stringify(novel));
  const all = [copy.id, ...copy.episodes.flatMap((e) => [e.id, ...e.blocks.map((b) => b.id)])];
  let top = Math.max(lib.next_id, ...all);
  if (all.some((x) => used.has(x))) {
    let id = lib.next_id;
    const nid = () => ++id;
    copy.id = nid();
    for (const e of copy.episodes) {
      e.id = nid();
      for (const b of e.blocks) b.id = nid();
    }
    top = id;
  }
  if (same >= 0) lib.novels[same] = { ...copy, wiki: lib.novels[same].wiki || [] };
  else lib.novels.unshift(copy);
  lib.next_id = top;
  window.localStorage.setItem(key, JSON.stringify(lib));
  notifyWriterLibraryChanged({ source: "studio", reason: "md-import" });
  return { replaced: same >= 0, id: copy.id };
}
