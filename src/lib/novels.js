import TOONS from "./toons.json";
import NOVEL_EPISODES from "./novels-episodes.json";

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

// 간단한 결정적 난수 (빈 초안 예비용)
function rng(seed) {
  let s = 0;
  for (const ch of String(seed)) s = (s * 31 + ch.charCodeAt(0)) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SENTENCES = [
  "창밖으로 저녁 바람이 지나가자 종이 등불이 한 번 크게 흔들렸다.",
  "“정말 그게 다예요?” 그는 믿을 수 없다는 얼굴로 되물었다.",
  "나는 대답 대신 주머니 속 쪽지를 꺼내 탁자 위에 펼쳤다.",
  "골목 끝에서 누군가 이름을 불렀지만, 돌아보았을 때는 아무도 없었다.",
  "그날의 공기는 유난히 맑아서, 멀리 산등성이의 나무까지 하나하나 셀 수 있을 것 같았다.",
  "“늦었네. 다들 기다리고 있어.”",
];

export function sampleBody(novelId, epNo) {
  const r = rng(`${novelId}#${epNo}`);
  const n = 14 + Math.floor(r() * 8);
  const out = [];
  for (let i = 0; i < n; i++) out.push(SENTENCES[Math.floor(r() * SENTENCES.length)]);
  return out;
}

// 21편 전작 50화 완결 웹소설 (각 회차 본문은 public/novels/<id>/<no>.json 에 저장)
const RAW = [
  // id, title, author, kind, genres, views, hue, adult, synopsis
  ["4a64223d-7066-4226-ae8b-58f1dbd689fc", "등불 배달부는 예언자를 자처하지 않았다", "MOONLIT", "소설", ["판타지", "웹소설", "라이트노벨"], 7336, 4, false,
    "등불 하나를 배달했을 뿐인데 예언자로 오해받기 시작한 배달부 이안의 어두운 중세 착각물. 잠들지 않는 시계탑, 성수 창고, 머리 없는 기사의 숲, 꿰매진 성녀의 관, 검은 빵 장터를 지나며 이안은 매번 “저는 그냥 배달 왔는데요”라고 말하지만, 사람들은 그를 자꾸 기적의 한가운데로 떠민다. 기괴한 저주와 소소한 심부름, 예언자 오해와 블랙코미디가 엇갈리는 50화 완결 장편."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e510", "인사만 했는데 영애들이 약혼을 청했다.", "푸른여우", "소설", ["로맨스판타지"], 1553, 1, false,
    "예의 바르게 인사했을 뿐인 시골 기사에게 쏟아지는 청혼장."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e511", "이세계에서편의점을차렸는데본점이천계입니다.", "푸른여우", "소설", ["판타지", "무협", "로맨스판타지", "웹소설", "현대판타지", "로맨스", "SF"], 805, 5, false,
    "이세계 골목에 편의점을 열었더니 본사가 하늘 위에 있었다."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e512", "야근 후 퇴마사는 생존 신호를 모은다", "MOONLIT", "소설", ["현대판타지", "미스터리", "웹소설", "게임"], 5467, 2, false,
    "야근을 마친 회사원 퇴마사가 도시의 경고 신호를 하나씩 줍는다."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e513", "E급 수레꾼의 고양이는 버려진 고철을 금으로 바꾼다", "푸른여우", "소설", ["판타지", "웹소설"], 1934, 2, false,
    "버려진 고철을 먹고 금을 내놓는 고양이와 E급 수레꾼의 성장기."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e514", "용의 탑으로 가는 마지막 견습직업", "MOONLIT", "소설", ["정통판타지", "웹소설"], 4086, 0, false,
    "아무도 고르지 않던 마지막 견습직업으로 용의 탑을 오른다."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e515", "망하기 직전 게임회사를 물려받았다", "MOONLIT", "소설", ["현대판타지", "게임회사", "경영", "성장"], 547, 6, false,
    "적자뿐인 게임회사를 물려받은 막내 개발자의 역전기."],
  ["4acbb545-6d33-4c13-ba6a-f60917553fc6", "달그림자 검객과 붓도사", "푸른여우", "소설", ["현대판타지"], 7345, 0, false,
    "검술을 물려받은 붓도사의 후손과\n도술을 물려받은 달그림자 검객의 후예가 벌이는\n가까운 미래의 서당 도술 활극"],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e519", "왕실 기록청에서 불사신을 은퇴시키는 법", "푸른여우", "소설", ["로맨스판타지"], 2310, 4, false,
    "죽지 않는 기사를 은퇴시켜야 하는 기록청 서기관의 하루."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e520", "내가 사라지면 네 일기가 공개된다", "푸른여우", "소설", ["웹소설", "현대판타지"], 1649, 2, false,
    "사라지는 순간 서로의 일기가 공개되는 기묘한 계약."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e521", "도요의 단편집 책장", "도요", "소설", ["판타지", "무협", "로맨스판타지", "웹소설", "게임", "현대판타지", "라이트노벨", "대체역사", "미스터리", "SF", "잔잔함"], 892, 4, false,
    "도요가 모아 둔 짧은 이야기들."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e522", "에셀 단편 모음", "에셀", "소설", ["판타지", "라이트노벨", "무협", "스포츠", "로맨스판타지", "대체역사", "미스터리", "웹소설", "게임", "SF", "현대판타지", "로맨스"], 72, 1, false,
    "에셀의 짧은 글 모음."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e523", "감나무의 계절", "에셀", "소설", ["판타지", "웹소설", "SF"], 715, 3, false,
    "감나무가 지켜본 마을의 네 계절."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e524", "하루달의 소소한 단편집", "하루달하루", "소설", [], 80, 7, false,
    "가볍게 읽는 단편들."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e525", "조연이 흑막 공작을 길들이는 법", "마리오넷", "소설", ["로맨스판타지", "웹소설", "현대판타지", "로맨스"], 2727, 1, false,
    "소설 속 조연으로 깨어난 내가 흑막 공작을 길들이는 법."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e526", "그 선비의 붓끝이 너무 다정하다", "청산", "소설", ["19금"], 238, 5, true,
    "다정한 선비와 서툰 화공의 이야기."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e527", "메모장", "모모", "소설", [], 909, 7, false,
    "짧은 메모들."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e528", "[새벽작가]'s 끄적끄적", "새벽작가", "소설", [], 185, 6, false,
    "새벽에 쓴 짧은 생각들."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e529", "바뀌어 가는 마음 속에서", "Story Lab AI", "소설", ["19금"], 125, 1, true,
    "조금씩 달라지는 마음을 따라가는 이야기."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e530", "시튼동물행동연구소, 소장님은 엄청난 괴짜", "MOONLIT", "소설", ["현대판타지"], 1836, 3, false,
    "동물의 말을 알아듣는 괴짜 소장과 신입 연구원."],
  ["c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e531", "누가 구미호냐?", "수리부엉", "소설", ["소설집"], 420, 5, false,
    "마을에 숨어든 구미호를 찾는 하룻밤."],
];

export const SEED_NOVELS = RAW.map(([id, title, author, kind, genres, views, hue, adult, synopsis]) => ({
  id,
  title,
  author,
  kind,
  genres,
  isShort: genres.includes("단편") || /단편|모음|메모|끄적/.test(title),
  views,
  hue,
  adult,
  completed: true,
  aiAssisted: true,
  synopsis,
  source: "seed",
  cover: `/covers/${id}.jpg`,
  episodes: NOVEL_EPISODES[id] || [],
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
    source: "seed",
    cover: item.cover ?? null,
    episodes: NOVEL_EPISODES[item.id] || [],
  };
  const idx = SEED_NOVELS.findIndex((n) => n.id === entry.id);
  if (idx >= 0) SEED_NOVELS[idx] = entry;
  else SEED_NOVELS.push(entry);
}

// 인기 TOP 10 순서 (조회 많은 순)
export const TOP10_IDS = [
  "4acbb545-6d33-4c13-ba6a-f60917553fc6",
  "4a64223d-7066-4226-ae8b-58f1dbd689fc",
  "c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e512",
  "c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e514",
  "c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e525",
  "c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e519",
  "c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e513",
  "c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e530",
  "c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e520",
  "c1a9e0f2-1b2c-4d3e-8f40-a1b2c3d4e510",
];

// ComfyUI로 그린 웹툰 (scripts/gen_webtoon.py 또는 scripts/import-publish-bundle.mjs 가 toons.json 을 갱신한다)
const TOON_VIEWS = { "toon-cat-night": 15420, "toon-star-boy": 9860, "toon-night-council": 12730 };
const TOON_SEEDS = TOONS.map((t) => ({
  id: t.id,
  title: t.title,
  author: t.author,
  kind: "웹툰",
  genres: t.genres || [],
  views: t.views ?? TOON_VIEWS[t.id] ?? 3000,
  hue: t.hue ?? 0,
  adult: !!t.adult,
  completed: !!t.completed,
  aiAssisted: t.aiAssisted ?? true,
  synopsis: t.synopsis || "",
  source: "seed",
  cover: t.cover !== undefined ? t.cover : `/covers/${t.id}.jpg`,
  episodes: (t.episodes || []).map((e, i) => ({
    id: e.id || `${t.id}-ep${e.no}`,
    no: e.no,
    title: e.title,
    images: e.images,
    alt: e.alt,
    ai: e.ai ?? true,
    views: e.views ?? Math.max(40, Math.round(((t.views ?? TOON_VIEWS[t.id] ?? 3000) / 12) * Math.pow(0.9, i))),
    date: e.date || `12/${11 + i}/2026`,
  })),
}));
for (const entry of TOON_SEEDS) {
  const idx = SEED_NOVELS.findIndex((n) => n.id === entry.id);
  if (idx >= 0) SEED_NOVELS[idx] = entry;
  else SEED_NOVELS.push(entry);
}

export function seedById(id) {
  return SEED_NOVELS.find((n) => n.id === id) || null;
}
