// 한국어 위키백과 공개 API 기반 소재 조사 헬퍼 (React 의존성 없음 — 단위 테스트와 앱 공용)

export const WIKI_API_ENDPOINT = "https://ko.wikipedia.org/w/api.php";

/**
 * 한국어 위키백과 검색 API URL을 생성한다 (origin=* 포함, 브라우저 CORS 대응).
 */
export function buildWikiSearchUrl(query, { limit = 5, endpoint = WIKI_API_ENDPOINT } = {}) {
  const q = String(query || "").trim();
  const safeLimit = Math.max(1, Math.min(10, Number(limit) || 5));
  const params = new URLSearchParams({
    action: "query",
    generator: "search",
    gsrsearch: q,
    gsrlimit: String(safeLimit),
    prop: "extracts|info",
    exintro: "1",
    explaintext: "1",
    exchars: "320",
    inprop: "url",
    format: "json",
    formatversion: "2",
    origin: "*",
  });
  return `${endpoint}?${params.toString()}`;
}

/**
 * MediaWiki API JSON 응답을 정규화된 검색 결과 배열로 파싱한다.
 * formatversion=2 (배열)와 formatversion=1 (객체 맵) 모두 지원한다.
 */
export function parseWikiSearchResponse(data) {
  const rawPages = data?.query?.pages;
  if (!rawPages) return [];
  const list = Array.isArray(rawPages) ? rawPages : Object.values(rawPages);
  return list
    .filter((p) => p && typeof p.title === "string" && p.title.trim())
    .sort((a, b) => (Number(a.index) || 999) - (Number(b.index) || 999))
    .map((p) => {
      const title = p.title.trim();
      const extract = String(p.extract || "")
        .replace(/\s+/g, " ")
        .trim();
      const url =
        typeof p.fullurl === "string" && p.fullurl.trim()
          ? p.fullurl.trim()
          : `https://ko.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_"))}`;
      return {
        pageid: p.pageid ?? null,
        title,
        extract,
        url,
      };
    });
}

/**
 * 한국어 위키백과에서 소재를 검색한다.
 * 검색어가 비어 있으면 fallbackText 앞 80자를 사용한다.
 * credentials: "omit"으로 쿠키·인증 정보 없이 공개 API만 호출한다.
 */
export async function searchKoreanWiki(
  query,
  { fallbackText = "", limit = 5, fetchImpl = globalThis.fetch, signal, endpoint = WIKI_API_ENDPOINT } = {},
) {
  const effectiveQuery = String(query || "").trim() || String(fallbackText || "").trim().slice(0, 80);
  if (!effectiveQuery) {
    return { query: "", items: [], offline: false, error: "검색어를 입력해 주세요." };
  }
  if (typeof fetchImpl !== "function") {
    return { query: effectiveQuery, items: [], offline: true, error: "네트워크 요청을 실행할 수 없어요. 직접 메모를 입력해 주세요." };
  }
  const url = buildWikiSearchUrl(effectiveQuery, { limit, endpoint });
  try {
    const res = await fetchImpl(url, {
      method: "GET",
      credentials: "omit",
      headers: { accept: "application/json" },
      signal,
    });
    if (!res.ok) {
      return {
        query: effectiveQuery,
        items: [],
        offline: false,
        error: `위키백과 응답 오류 (${res.status}). 직접 소재를 입력해 주세요.`,
      };
    }
    const data = await res.json();
    const items = parseWikiSearchResponse(data);
    return {
      query: effectiveQuery,
      items,
      offline: false,
      error: items.length === 0 ? "검색 결과가 없어요. 다른 키워드로 찾거나 직접 입력해 주세요." : null,
    };
  } catch (err) {
    if (err?.name === "AbortError") {
      return { query: effectiveQuery, items: [], offline: false, error: "검색을 취소했어요." };
    }
    return {
      query: effectiveQuery,
      items: [],
      offline: true,
      error: "오프라인이거나 위키백과에 연결할 수 없어요. 아래에서 소재를 직접 입력해 주세요.",
    };
  }
}

/**
 * 선택한 위키백과 항목을 소재 노트 한 건으로 변환한다.
 */
export function formatWikiNote(item) {
  const title = String(item?.title || "").trim();
  const extract = String(item?.extract || "").trim();
  const url = String(item?.url || "").trim();
  return {
    id: item?.id || `wiki-${item?.pageid || Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    title: title || "직접 메모",
    extract,
    url,
    source: url ? "wikipedia" : "manual",
  };
}

/**
 * 기존 소재 노트 목록에 새로 선택한 항목을 중복 없이 추가한다.
 */
export function mergeResearchNotes(existing = [], incoming = []) {
  const list = Array.isArray(existing) ? [...existing] : [];
  const seen = new Set(list.map((n) => (n.url ? `u:${n.url}` : `t:${n.title}:${n.extract}`)));
  for (const raw of incoming || []) {
    const note = formatWikiNote(raw);
    const key = note.url ? `u:${note.url}` : `t:${note.title}:${note.extract}`;
    if (!seen.has(key)) {
      seen.add(key);
      list.push(note);
    }
  }
  return list;
}

/**
 * 소재 노트 목록을 AI/콘티 참고용 요약 문자열로 조합한다.
 */
export function researchNotesToText(notes = []) {
  return (notes || [])
    .map((n) => {
      const head = n.title ? `[${n.title}] ` : "";
      const body = n.extract || "";
      const src = n.url ? ` (${n.url})` : "";
      return `${head}${body}${src}`.trim();
    })
    .filter(Boolean)
    .join("\n");
}
