// 정적 사이트 공개 출판 번들 생성 및 검증 헬퍼 (브라우저 스튜디오 + 저장소 CLI 공용)

export const PUBLISH_BUNDLE_APP = "NovelsToonsPublishBundle";
export const PUBLISH_BUNDLE_VERSION = 1;
export const PUBLISH_BUNDLE_FILENAME = "novels-toons-publish-bundle.json";

const SAFE_ID_RE = /^[a-zA-Z0-9_-]{1,80}$/;
const DATA_URL_IMAGE_RE = /^data:image\/(jpeg|jpg|png|webp|gif|avif);base64,([A-Za-z0-9+/=\s]+)$/i;

export function pad2(n) {
  return String(Number(n) || 0).padStart(2, "0");
}

export function isValidWorkId(id) {
  return typeof id === "string" && SAFE_ID_RE.test(id);
}

export function isValidImageDataUrl(value) {
  return typeof value === "string" && DATA_URL_IMAGE_RE.test(value);
}

export function parseImageDataUrl(value) {
  if (typeof value !== "string") return null;
  const m = value.match(DATA_URL_IMAGE_RE);
  if (!m) return null;
  const mimeSubtype = m[1].toLowerCase();
  const ext = mimeSubtype === "jpeg" || mimeSubtype === "jpg" ? "jpg" : mimeSubtype;
  return { mime: `image/${mimeSubtype}`, ext, base64: m[2].replace(/\s+/g, "") };
}

export function countParagraphChars(paragraphs = []) {
  return (paragraphs || []).reduce((sum, p) => sum + (typeof p === "string" ? p.replace(/\s/g, "").length : 0), 0);
}

function today() {
  const d = new Date();
  return `${d.getMonth() + 1}/${d.getDate()}/${d.getFullYear()}`;
}

/**
 * 스튜디오 연재작 배열을 공개 정적 사이트 출판 번들 JSON으로 직렬화한다.
 * @param {Array<object>} novels
 * @param {{ resolveImageDataUrl?: (src: string) => Promise<string|null> }} options
 */
export async function buildPublishBundle(novels, { resolveImageDataUrl } = {}) {
  const list = Array.isArray(novels) ? novels : [novels].filter(Boolean);
  const works = [];
  const fileMap = {};

  for (const novel of list) {
    if (!novel || !isValidWorkId(novel.id)) {
      throw new Error(`유효하지 않은 작품 ID입니다: ${novel?.id ?? "(없음)"}`);
    }
    const isToon = novel.kind === "웹툰" || (novel.episodes || []).some((e) => Array.isArray(e.images) && e.images.length > 0);
    const kind = isToon ? "웹툰" : "소설";
    const eps = Array.isArray(novel.episodes) ? novel.episodes : [];
    if (eps.length === 0) {
      throw new Error(`‘${novel.title || novel.id}’에는 출판할 회차가 없어요.`);
    }

    let cover = null;
    if (novel.coverImage) {
      let dataUrl = novel.coverImage;
      if (!isValidImageDataUrl(dataUrl) && typeof resolveImageDataUrl === "function") {
        dataUrl = await resolveImageDataUrl(dataUrl);
      }
      if (isValidImageDataUrl(dataUrl)) {
        const targetPath = `public/covers/${novel.id}.jpg`;
        cover = {
          targetPath,
          publicPath: `/covers/${novel.id}.jpg`,
          dataUrl,
        };
        fileMap[targetPath] = `cover:${novel.id}`;
      }
    }

    const outEpisodes = [];
    for (let idx = 0; idx < eps.length; idx++) {
      const ep = eps[idx];
      const no = Number.isInteger(ep.no) && ep.no > 0 ? ep.no : idx + 1;
      const epId = ep.id || `${novel.id}-ep${no}`;
      const epTitle = String(ep.title || `${no}화`).trim() || `${no}화`;
      const epDate = ep.date || today();

      if (kind === "웹툰") {
        const imgs = Array.isArray(ep.images) ? ep.images : [];
        if (imgs.length === 0) {
          throw new Error(`‘${novel.title}’ ${no}화에 컷 그림이 없어요.`);
        }
        const panels = [];
        for (let pi = 0; pi < imgs.length; pi++) {
          const src = imgs[pi];
          let dataUrl = isValidImageDataUrl(src) ? src : null;
          if (!dataUrl && typeof resolveImageDataUrl === "function") {
            dataUrl = await resolveImageDataUrl(src);
          }
          if (!isValidImageDataUrl(dataUrl)) {
            throw new Error(`‘${novel.title}’ ${no}화 ${pi + 1}번째 컷 그림을 읽지 못했어요.`);
          }
          const targetPath = `public/toons/${novel.id}/ep${pad2(no)}/${pad2(pi + 1)}.jpg`;
          const publicPath = `/toons/${novel.id}/ep${pad2(no)}/${pad2(pi + 1)}.jpg`;
          panels.push({
            index: pi + 1,
            targetPath,
            publicPath,
            dataUrl,
          });
          fileMap[targetPath] = `panel:${novel.id}:${no}:${pi + 1}`;
        }
        const alt = Array.isArray(ep.alt) ? panels.map((_, pi) => String(ep.alt[pi] || "")) : undefined;
        outEpisodes.push({
          id: epId,
          no,
          title: epTitle,
          date: epDate,
          views: Number(ep.views) || 0,
          ai: !!ep.ai,
          ...(alt && alt.some(Boolean) ? { alt } : {}),
          panels,
        });
      } else {
        const paragraphs = Array.isArray(ep.paragraphs) ? ep.paragraphs : [];
        if (!paragraphs.some((p) => typeof p === "string" && p.trim())) {
          throw new Error(`‘${novel.title}’ ${no}화에 본문이 없어요.`);
        }
        const charCount = Number(ep.charCount) || countParagraphChars(paragraphs);
        const targetPath = `public/novels/${novel.id}/${no}.json`;
        const publicPath = `/novels/${novel.id}/${no}.json`;
        fileMap[targetPath] = `episode:${novel.id}:${no}`;
        outEpisodes.push({
          id: epId,
          no,
          title: epTitle,
          label: ep.label || "",
          date: epDate,
          views: Number(ep.views) || 0,
          ai: !!ep.ai,
          charCount,
          summary: ep.summary || "",
          authorComment: ep.authorComment || "",
          targetPath,
          publicPath,
          paragraphs,
        });
      }
    }

    works.push({
      id: novel.id,
      title: String(novel.title || "").trim(),
      author: String(novel.author || "익명 작가").trim() || "익명 작가",
      kind,
      genres: Array.isArray(novel.genres) ? novel.genres.filter((g) => typeof g === "string" && g.trim()) : [],
      views: Number(novel.views) || 0,
      hue: typeof novel.hue === "number" ? novel.hue : 0,
      adult: !!novel.adult,
      completed: !!novel.completed,
      aiAssisted: !!novel.aiAssisted,
      synopsis: String(novel.synopsis || ""),
      cover,
      episodes: outEpisodes,
    });
  }

  return {
    app: PUBLISH_BUNDLE_APP,
    version: PUBLISH_BUNDLE_VERSION,
    exportedAt: new Date().toISOString(),
    works,
    fileMap,
  };
}

/**
 * 출판 번들의 스키마와 회차·경로 무결성을 검증한다.
 */
export function validatePublishBundle(bundle) {
  const errors = [];
  const warnings = [];

  if (!bundle || typeof bundle !== "object" || Array.isArray(bundle)) {
    return { ok: false, errors: ["번들 최상위 데이터가 JSON 객체가 아닙니다."], warnings };
  }
  if (bundle.app !== PUBLISH_BUNDLE_APP) {
    errors.push(`지원하지 않는 번들 형식입니다 (app=${String(bundle.app)}).`);
  }
  if (bundle.version !== PUBLISH_BUNDLE_VERSION) {
    errors.push(`지원하지 않는 번들 버전입니다 (version=${String(bundle.version)}).`);
  }
  if (!Array.isArray(bundle.works) || bundle.works.length === 0) {
    errors.push("출판할 작품(works)이 1편 이상 필요합니다.");
    return { ok: false, errors, warnings };
  }

  const seenWorkIds = new Set();
  for (let wi = 0; wi < bundle.works.length; wi++) {
    const w = bundle.works[wi];
    const tag = `works[${wi}]`;
    if (!w || typeof w !== "object") {
      errors.push(`${tag}: 작품 객체가 올바르지 않습니다.`);
      continue;
    }
    if (!isValidWorkId(w.id)) {
      errors.push(`${tag}: 작품 id('${String(w.id)}')는 영문/숫자/_/- 조합(1~80자)이어야 합니다.`);
      continue;
    }
    if (seenWorkIds.has(w.id)) {
      errors.push(`${tag}: 중복된 작품 id('${w.id}')가 있습니다.`);
      continue;
    }
    seenWorkIds.add(w.id);

    if (typeof w.title !== "string" || !w.title.trim()) {
      errors.push(`${w.id}: 작품 제목(title)이 비어 있습니다.`);
    }
    if (w.kind !== "소설" && w.kind !== "웹툰") {
      errors.push(`${w.id}: 분류(kind)는 '소설' 또는 '웹툰'이어야 합니다.`);
    }
    if (w.cover != null) {
      const expectedCoverPath = `public/covers/${w.id}.jpg`;
      if (w.cover.targetPath !== expectedCoverPath) {
        errors.push(`${w.id}: cover.targetPath('${w.cover.targetPath}')가 '${expectedCoverPath}'와 다릅니다.`);
      }
      if (!isValidImageDataUrl(w.cover.dataUrl)) {
        errors.push(`${w.id}: cover.dataUrl이 유효한 Base64 이미지가 아닙니다.`);
      }
    }
    if (!Array.isArray(w.episodes) || w.episodes.length === 0) {
      errors.push(`${w.id}: 회차(episodes)가 1화 이상 필요합니다.`);
      continue;
    }

    const seenNos = new Set();
    for (let ei = 0; ei < w.episodes.length; ei++) {
      const ep = w.episodes[ei];
      const epTag = `${w.id}#ep[${ei}]`;
      if (!ep || typeof ep !== "object") {
        errors.push(`${epTag}: 회차 객체가 올바르지 않습니다.`);
        continue;
      }
      if (!Number.isInteger(ep.no) || ep.no < 1) {
        errors.push(`${epTag}: 회차 번호(no)는 1 이상의 정수여야 합니다.`);
      } else if (seenNos.has(ep.no)) {
        errors.push(`${epTag}: 중복된 회차 번호(${ep.no})가 있습니다.`);
      } else {
        seenNos.add(ep.no);
      }
      if (typeof ep.title !== "string" || !ep.title.trim()) {
        errors.push(`${epTag}: 회차 제목이 비어 있습니다.`);
      }

      if (w.kind === "소설") {
        const expectedPath = `public/novels/${w.id}/${ep.no}.json`;
        if (ep.targetPath && ep.targetPath !== expectedPath) {
          errors.push(`${epTag}: targetPath('${ep.targetPath}')가 '${expectedPath}'와 다릅니다.`);
        }
        if (!Array.isArray(ep.paragraphs) || !ep.paragraphs.some((p) => typeof p === "string" && p.trim())) {
          errors.push(`${epTag}: 소설 회차 본문(paragraphs)이 비어 있습니다.`);
        }
      } else if (w.kind === "웹툰") {
        if (!Array.isArray(ep.panels) || ep.panels.length === 0) {
          errors.push(`${epTag}: 웹툰 회차 컷(panels)이 1장 이상 필요합니다.`);
          continue;
        }
        for (let pi = 0; pi < ep.panels.length; pi++) {
          const panel = ep.panels[pi];
          const pTag = `${epTag}:panel[${pi}]`;
          const expectedPanelPath = `public/toons/${w.id}/ep${pad2(ep.no)}/${pad2(pi + 1)}.jpg`;
          if (panel?.targetPath && panel.targetPath !== expectedPanelPath) {
            errors.push(`${pTag}: targetPath('${panel.targetPath}')가 '${expectedPanelPath}'와 다릅니다.`);
          }
          if (!isValidImageDataUrl(panel?.dataUrl)) {
            errors.push(`${pTag}: 유효한 Base64 이미지 dataUrl이 아닙니다.`);
          }
        }
      }
    }

    // 회차 번호 연속성 경고
    const sortedNos = [...seenNos].sort((a, b) => a - b);
    for (let i = 0; i < sortedNos.length; i++) {
      if (sortedNos[i] !== i + 1) {
        warnings.push(`${w.id}: 회차 번호가 1부터 연속되지 않습니다 (${sortedNos.join(", ")}).`);
        break;
      }
    }
  }

  return { ok: errors.length === 0, errors, warnings };
}
