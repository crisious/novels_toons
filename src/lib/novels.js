import CATALOG from "./catalog.json" with { type: "json" };
import TOONS from "./toons.json" with { type: "json" };
import NOVEL_EPISODES from "./novels-episodes.json" with { type: "json" };

export const GENRES = [
  "판타지",
  "무협",
  "로맨스판타지",
  "웹소설",
  "게임",
  "현대판타지",
  "로맨스",
  "라이트노벨",
  "스포츠",
  "대체역사",
  "미스터리",
  "SF",
];

// 집필실 표지와 같은 그라데이션 8쌍
export const COVER_PAIRS = [
  ["#8B5CF6", "#312E81"],
  ["#F472B6", "#7C3AED"],
  ["#38BDF8", "#1E3A8A"],
  ["#34D399", "#065F46"],
  ["#FBBF24", "#C2410C"],
  ["#F87171", "#7F1D1D"],
  ["#A78BFA", "#4C1D95"],
  ["#94A3B8", "#334155"],
];

// 정식 연재작 목록. 작품 메타는 catalog.json, 회차는 novels-episodes.json(소설)·toons.json(웹툰)에 있다.
// 조회수는 지어내지 않고 0에서 시작하며, 이 브라우저에서 읽은 만큼만 store.js가 더한다.
export const SEED_NOVELS = CATALOG.map((w) => ({
  id: w.id,
  title: w.title,
  author: w.author,
  kind: w.kind,
  genres: w.genres,
  isShort: !!w.isShort,
  views: w.views ?? 0,
  hue: w.hue ?? 0,
  adult: !!w.adult,
  completed: !!w.completed,
  aiAssisted: w.aiAssisted ?? true,
  synopsis: w.synopsis,
  source: "official",
  cover: `/covers/${w.id}.jpg`,
  episodes: NOVEL_EPISODES[w.id] || [],
}));

// 공개 출판 번들(npm run publish:import)로 등록·갱신되는 소설 메타
// PUBLISH_IMPORTED_NOVELS_START
const IMPORTED_NOVELS = [];
// PUBLISH_IMPORTED_NOVELS_END

for (const item of IMPORTED_NOVELS) {
  const entry = {
    id: item.id,
    title: item.title,
    author: item.author,
    kind: item.kind || "소설",
    genres: item.genres || [],
    isShort: Boolean(item.isShort || (item.genres || []).includes("단편")),
    views: item.views || 0,
    hue: item.hue ?? 0,
    adult: !!item.adult,
    completed: !!item.completed,
    aiAssisted: !!item.aiAssisted,
    synopsis: item.synopsis || "",
    source: "official",
    cover: item.cover ?? null,
    episodes: NOVEL_EPISODES[item.id] || [],
  };
  const idx = SEED_NOVELS.findIndex((n) => n.id === entry.id);
  if (idx >= 0) SEED_NOVELS[idx] = entry;
  else SEED_NOVELS.push(entry);
}

// 대표작 10선 순서 (조회수가 같을 때의 순위. catalog.json에 적힌 순서를 따른다)
export const TOP10_IDS = CATALOG.slice(0, 10).map((w) => w.id);

// ComfyUI로 그린 웹툰 (scripts/gen_webtoon.py 또는 scripts/import-publish-bundle.mjs 가 toons.json 을 갱신한다)
const CATALOG_BY_ID = new Map(CATALOG.map((w) => [w.id, w]));
const TOON_SEEDS = TOONS.map((t) => {
  const meta = { ...CATALOG_BY_ID.get(t.id), ...t };
  return {
    id: t.id,
    title: meta.title,
    author: meta.author,
    kind: "웹툰",
    genres: meta.genres || [],
    isShort: !!meta.isShort,
    views: meta.views ?? 0,
    hue: meta.hue ?? 0,
    adult: !!meta.adult,
    completed: !!meta.completed,
    aiAssisted: meta.aiAssisted ?? true,
    synopsis: meta.synopsis || "",
    source: "official",
    cover: meta.cover !== undefined ? meta.cover : `/covers/${t.id}.jpg`,
    episodes: (t.episodes || []).map((e) => ({
      id: e.id || `${t.id}-ep${e.no}`,
      no: e.no,
      title: e.title,
      images: e.images,
      alt: e.alt,
      ai: e.ai ?? true,
      views: e.views ?? 0,
      date: e.date || "",
    })),
  };
});
for (const entry of TOON_SEEDS) {
  const idx = SEED_NOVELS.findIndex((n) => n.id === entry.id);
  if (idx >= 0) SEED_NOVELS[idx] = entry;
  else SEED_NOVELS.push(entry);
}

export function seedById(id) {
  return SEED_NOVELS.find((n) => n.id === id) || null;
}
