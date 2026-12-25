// 집필실(사이트에 함께 실린 글쓰기 앱) 원고 읽기와 연재용 변환.
// 집필실은 브라우저 저장소의 "novel_like_library" 칸에 서재 전체를 JSON으로 저장한다
// (eframe 웹 저장소가 키를 그대로 쓴다). 데스크톱판의 "프로젝트 내보내기"는 소설 하나를 JSON 파일로 쓴다.

export const WRITER_LIBRARY_KEY = "novel_like_library";

export const EPISODE_KIND_LABEL = {
  Normal: "일반 회차",
  Prologue: "프롤로그",
  Epilogue: "에필로그",
  Special: "특별편",
  Memo: "메모",
  Short: "단편",
  Group: "에피소드 그룹",
};

export const STATUS_LABEL = {
  Planned: "집필 예정",
  InProgress: "집필 중",
  Revision: "퇴고 중",
  Completed: "집필 완료",
};

function isNovel(x) {
  return x && typeof x === "object" && typeof x.title === "string" && Array.isArray(x.episodes);
}

// 서재(JSON 문자열 또는 객체)에서 소설 목록을 꺼낸다. 서재·소설 하나·소설 배열 모두 받는다.
export function parseManuscript(input) {
  let data = input;
  if (typeof input === "string") {
    try {
      data = JSON.parse(input);
    } catch {
      throw new Error("JSON 파일이 아니에요. 집필실에서 내보낸 소설 파일을 골라 주세요.");
    }
  }
  if (data && Array.isArray(data.novels)) return data.novels.filter(isNovel);
  if (Array.isArray(data)) return data.filter(isNovel);
  if (isNovel(data)) return [data];
  throw new Error("집필실 소설 형식이 아니에요. (제목과 회차 목록이 필요해요)");
}

export function readWriterLibrary() {
  if (typeof window === "undefined") return null;
  const raw = window.localStorage.getItem(WRITER_LIBRARY_KEY);
  if (!raw) return null;
  try {
    return parseManuscript(raw);
  } catch {
    return null;
  }
}

// 연재할 회차: 그룹·메모는 빼고, 본문이 있는 것만
export function publishableEpisodes(novel, { completedOnly = false } = {}) {
  return (novel.episodes || []).filter((e) => {
    if (e.kind === "Group" || e.kind === "Memo") return false;
    if (completedOnly && e.status !== "Completed") return false;
    return (e.blocks || []).some((b) => b.kind === "Describe" && String(b.text || "").trim());
  });
}

// 블록 → 읽기용 문단. 주석 블록은 독자에게 보이지 않는다(집필실 내보내기와 같은 규칙).
export function blocksToParagraphs(blocks) {
  const out = [];
  for (const b of blocks || []) {
    if (b.kind === "Describe") {
      const t = String(b.text || "");
      if (t.trim()) out.push(t);
    } else if (b.kind === "Divider") {
      out.push({ divider: true });
    }
  }
  while (out.length && typeof out[out.length - 1] === "object") out.pop();
  return out;
}

function today() {
  const d = new Date();
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
}

export function charCount(novel) {
  let n = 0;
  for (const e of novel.episodes || []) for (const b of e.blocks || []) if (b.kind === "Describe") n += String(b.text || "").replace(/\s/g, "").length;
  return n;
}

// 집필실 소설 → 사이트 작품. 이미 연재 중이면(previous) 조회수·날짜·설정을 이어 받는다.
export function toSiteNovel(mv, { author, previous, completedOnly = false } = {}) {
  const id = previous?.id || `w-${mv.id ?? Date.now()}`;
  const oldEps = new Map((previous?.episodes || []).map((e) => [e.draftId, e]));
  const eps = publishableEpisodes(mv, { completedOnly }).map((e, i) => {
    const old = oldEps.get(e.id);
    return {
      id: `${id}-e${e.id}`,
      draftId: e.id,
      no: i + 1,
      title: e.title || `${i + 1}화`,
      label: e.kind && e.kind !== "Normal" ? EPISODE_KIND_LABEL[e.kind] : "",
      description: e.description || "",
      authorComment: e.author_comment || "",
      paragraphs: blocksToParagraphs(e.blocks),
      views: old?.views || 0,
      date: old?.date || today(),
    };
  });
  // 사이트에서 직접 쓰거나 AI 에이전트가 쓴 회차(집필실 원고에 없는 것)는 업데이트해도 지우지 않고 뒤에 이어 둔다
  const extra = (previous?.episodes || []).filter((e) => e.draftId == null);
  extra.forEach((e, i) => eps.push({ ...e, no: eps.length + 1 }));
  return {
    id,
    source: "writer",
    draftId: mv.id,
    title: mv.title || "제목 없는 소설",
    author: previous?.author || author || "익명 작가",
    kind: previous?.kind || "소설",
    genres: previous?.genres || [],
    views: previous?.views || 0,
    hue: typeof mv.cover_hue === "number" ? mv.cover_hue : 0,
    coverImage: previous?.coverImage || null,
    adult: previous?.adult || false,
    completed: previous?.completed || false,
    aiAssisted: previous?.aiAssisted ?? true,
    synopsis: previous?.synopsisEdited ? previous.synopsis : mv.description || "",
    synopsisEdited: previous?.synopsisEdited || false,
    completedOnly,
    publishedAt: previous?.publishedAt || today(),
    updatedAt: today(),
    episodes: eps,
  };
}
