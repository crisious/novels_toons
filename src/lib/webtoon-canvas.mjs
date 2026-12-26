// 웹툰 다회차 콘티(최대 10화, 회당 2~12컷) 정규화·대본 파서·브라우저 Canvas 말풍선 합성기
// scripts/webtoons/*.json 스키마와 100% 호환되며, 브라우저 안에서 720×960 JPEG Blob을 즉시 생성한다.

export const PANEL_WIDTH = 720;
export const PANEL_HEIGHT = 960;
export const MAX_EPISODES = 10;
export const MIN_PANELS = 2;
export const MAX_PANELS = 12;

const MOOD_PALETTES = [
  { name: "밤거리", bg: ["#0f172a", "#1e1b4b", "#312e81"], accent: "#facc15", star: true },
  { name: "새벽빛", bg: ["#1e293b", "#334155", "#64748b"], accent: "#38bdf8", star: true },
  { name: "노을", bg: ["#451a03", "#9a3412", "#ea580c"], accent: "#fde68a", star: false },
  { name: "숲속", bg: ["#052e16", "#14532d", "#166534"], accent: "#86efac", star: false },
  { name: "실내", bg: ["#27272a", "#3f3f46", "#52525b"], accent: "#f4f4f5", star: false },
  { name: "로맨스", bg: ["#4c0519", "#881337", "#be123c"], accent: "#fda4af", star: true },
  { name: "신비", bg: ["#1e1b4b", "#4c1d95", "#6d28d9"], accent: "#c4b5fd", star: true },
  { name: "청량", bg: ["#0c4a6e", "#0369a1", "#0284c7"], accent: "#bae6fd", star: false },
];

export function createEmptyPanel(index = 0) {
  return {
    scene: "",
    narr: "",
    say: [["", ""]],
    bgDataUrl: null,
    _key: `p-${Date.now().toString(36)}-${index}-${Math.random().toString(36).slice(2, 6)}`,
  };
}

export function createDefaultStoryboard({
  title = "",
  author = "",
  genres = [],
  synopsis = "",
  hue = 0,
  episodesCount = 3,
  panelsPerEpisode = 4,
} = {}) {
  const epCount = Math.max(1, Math.min(MAX_EPISODES, Number(episodesCount) || 1));
  const pCount = Math.max(MIN_PANELS, Math.min(MAX_PANELS, Number(panelsPerEpisode) || 4));
  return {
    id: `toon-${Date.now().toString(36)}`,
    title,
    author,
    genres: Array.isArray(genres) ? [...genres] : [],
    hue: Number.isFinite(Number(hue)) ? Number(hue) : 0,
    synopsis,
    style: "single full-frame anime-style illustration, clean line art, soft cel shading, expressive characters",
    characters: {},
    cover: "",
    episodes: Array.from({ length: epCount }, (_, ei) => ({
      title: `${ei + 1}화`,
      panels: Array.from({ length: pCount }, (_, pi) => ({
        ...createEmptyPanel(pi),
        scene: ei === 0 && pi === 0 ? "night city street with warm convenience store lights" : "",
      })),
    })),
  };
}

function normalizeSay(rawSay, rawWho, rawText) {
  if (Array.isArray(rawSay)) {
    const out = [];
    for (const item of rawSay) {
      if (Array.isArray(item)) {
        const who = String(item[0] || "").trim();
        const text = String(item[1] || "").trim();
        if (who || text) out.push([who, text]);
      } else if (item && typeof item === "object") {
        const who = String(item.who || item.speaker || "").trim();
        const text = String(item.say || item.text || "").trim();
        if (who || text) out.push([who, text]);
      } else if (typeof item === "string" && item.trim()) {
        out.push(["", item.trim()]);
      }
    }
    return out;
  }
  const who = String(rawWho || "").trim();
  const text = String(rawText || (typeof rawSay === "string" ? rawSay : "")).trim();
  if (who || text) return [[who, text]];
  return [];
}

/**
 * scripts/webtoons/*.json 또는 스튜디오 내부 콘티 객체를 정규화한다.
 */
export function normalizeStoryboard(raw, { enforceMinPanels = false } = {}) {
  if (!raw || typeof raw !== "object") {
    throw new Error("콘티 JSON 형식이 올바르지 않아요.");
  }
  const rawEps = Array.isArray(raw.episodes) ? raw.episodes : [];
  if (rawEps.length === 0) {
    throw new Error("콘티에 회차(episodes)가 1화 이상 필요해요.");
  }
  const episodes = rawEps.slice(0, MAX_EPISODES).map((ep, ei) => {
    const rawPanels = Array.isArray(ep?.panels) ? ep.panels : [];
    const panels = rawPanels.slice(0, MAX_PANELS).map((p, pi) => ({
      scene: String(p?.scene || "").trim(),
      narr: String(p?.narr ?? p?.narration ?? "").trim(),
      say: normalizeSay(p?.say, p?.who, p?.dialogue),
      bgDataUrl: typeof p?.bgDataUrl === "string" && p.bgDataUrl.startsWith("data:image/") ? p.bgDataUrl : null,
      _key: p?._key || `p-${ei}-${pi}-${Math.random().toString(36).slice(2, 6)}`,
    }));
    if (enforceMinPanels) {
      while (panels.length < MIN_PANELS) {
        panels.push(createEmptyPanel(panels.length));
      }
    } else if (panels.length === 0) {
      panels.push(createEmptyPanel(0), createEmptyPanel(1));
    }
    return {
      title: String(ep?.title || `${ei + 1}화`).trim() || `${ei + 1}화`,
      panels,
    };
  });

  return {
    id: String(raw.id || `toon-${Date.now().toString(36)}`).trim(),
    title: String(raw.title || "").trim(),
    author: String(raw.author || "").trim(),
    genres: Array.isArray(raw.genres) ? raw.genres.filter((g) => typeof g === "string" && g.trim()) : [],
    hue: Number.isFinite(Number(raw.hue)) ? Number(raw.hue) : 0,
    synopsis: String(raw.synopsis || "").trim(),
    style:
      String(raw.style || "").trim() ||
      "single full-frame anime-style illustration, clean line art, soft cel shading, expressive characters",
    characters: raw.characters && typeof raw.characters === "object" && !Array.isArray(raw.characters) ? { ...raw.characters } : {},
    cover: String(raw.cover || "").trim(),
    episodes,
  };
}

/**
 * scripts/gen_webtoon.py가 바로 읽는 scripts/webtoons/*.json 스키마로 내보낸다.
 */
export function exportStoryboardJson(board) {
  const norm = normalizeStoryboard(board);
  return {
    id: norm.id,
    title: norm.title || "새 웹툰",
    author: norm.author || "",
    genres: norm.genres,
    hue: norm.hue,
    synopsis: norm.synopsis,
    style: norm.style,
    characters: norm.characters,
    cover: norm.cover || norm.episodes[0]?.panels?.[0]?.scene || "",
    episodes: norm.episodes.map((ep) => ({
      title: ep.title,
      panels: ep.panels.map((p) => {
        const out = { scene: p.scene };
        const cleanSay = (p.say || []).filter((pair) => pair && (String(pair[0] || "").trim() || String(pair[1] || "").trim()));
        if (cleanSay.length > 0) out.say = cleanSay.map(([w, t]) => [String(w || "").trim(), String(t || "").trim()]);
        if (p.narr && p.narr.trim()) out.narr = p.narr.trim();
        return out;
      }),
    })),
  };
}

/**
 * 파이프(|) 구분 대본 텍스트를 다회차 웹툰 콘티 구조로 파싱한다.
 *
 * 지원 형식:
 * 1) 회차 헤더(# 또는 ##) + 컷 줄:
 *    # 1화 새벽 손님
 *    비 내리는 편의점 앞 | | | 새벽 2시, 첫 출근.
 *    카운터 앞 주인공 | 하윤 | 손님도 없네… |
 * 2) 5칸 형식 (회차 | 장면 | 화자 | 대사 | 해설): 같은 회차명끼리 묶음
 * 3) 4칸 형식 (장면 | 화자 | 대사 | 해설): 현재 회차의 컷으로 추가
 * 4) 2~3칸 형식 (회차제목 | 장면 | 화자: 대사): 회차별 2컷 자동 구성
 */
export function parsePipeScript(scriptText, { title = "", author = "", genres = [], synopsis = "" } = {}) {
  const lines = String(scriptText || "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  if (lines.length === 0) {
    throw new Error("파이프(|) 구분 대본을 입력해 주세요.");
  }

  const hasHeaders = lines.some((l) => /^#{1,3}\s+/.test(l));
  const episodesMap = new Map();
  const orderedTitles = [];
  let currentEp = "1화";

  const ensureEp = (epTitle) => {
    const t = String(epTitle || "").trim() || `${orderedTitles.length + 1}화`;
    if (!episodesMap.has(t)) {
      if (orderedTitles.length >= MAX_EPISODES) return null;
      episodesMap.set(t, []);
      orderedTitles.push(t);
    }
    return episodesMap.get(t);
  };

  const splitSpeakerText = (cell) => {
    const s = String(cell || "").trim();
    if (!s) return [];
    const idx = s.search(/[:：]/);
    if (idx > 0 && idx < 16) {
      return [[s.slice(0, idx).trim(), s.slice(idx + 1).trim()]];
    }
    return [["", s]];
  };

  for (const line of lines) {
    const hm = line.match(/^#{1,3}\s+(.+)$/);
    if (hm) {
      currentEp = hm[1].trim();
      ensureEp(currentEp);
      continue;
    }
    const cols = line.split("|").map((c) => c.trim());
    if (cols.length >= 5) {
      // 회차 | 장면 | 화자 | 대사 | 해설
      const [epName, scene, who, sayText, narr] = cols;
      const list = ensureEp(epName || currentEp);
      if (list && list.length < MAX_PANELS) {
        list.push({
          scene,
          say: who || sayText ? [[who, sayText]] : [],
          narr: narr || "",
        });
      }
      currentEp = epName || currentEp;
    } else if (cols.length === 4) {
      // 장면 | 화자 | 대사 | 해설
      const [scene, who, sayText, narr] = cols;
      const list = ensureEp(currentEp);
      if (list && list.length < MAX_PANELS) {
        list.push({
          scene,
          say: who || sayText ? [[who, sayText]] : [],
          narr: narr || "",
        });
      }
    } else if (cols.length === 3 && hasHeaders) {
      // 장면 | 화자: 대사 | 해설
      const [scene, dialogue, narr] = cols;
      const list = ensureEp(currentEp);
      if (list && list.length < MAX_PANELS) {
        list.push({ scene, say: splitSpeakerText(dialogue), narr: narr || "" });
      }
    } else if (cols.length >= 2) {
      // 한 줄 1화 요약: 회차제목 | 장면 | (선택) 화자: 대사
      const [epName, scene, dialogue] = cols;
      const list = ensureEp(epName);
      if (list && list.length < MAX_PANELS) {
        list.push({ scene: scene || epName, narr: epName, say: [] });
        list.push({ scene: `${scene || epName}, close-up reaction`, say: splitSpeakerText(dialogue || "이야기가 시작된다!"), narr: "" });
      }
    } else {
      const list = ensureEp(currentEp);
      if (list && list.length < MAX_PANELS) {
        list.push({ scene: line, say: [], narr: line });
      }
    }
  }

  const episodes = orderedTitles.map((epTitle) => {
    const panels = episodesMap.get(epTitle) || [];
    while (panels.length < MIN_PANELS) {
      panels.push({ scene: panels[0]?.scene || "", say: [], narr: "" });
    }
    return { title: epTitle, panels: panels.slice(0, MAX_PANELS) };
  });

  if (episodes.length === 0) {
    throw new Error("대본에서 회차나 컷을 읽지 못했어요.");
  }

  return normalizeStoryboard({
    title: title || "새 웹툰",
    author,
    genres,
    synopsis,
    episodes,
  });
}

/**
 * 컷의 접근성 설명(alt) 텍스트를 생성한다.
 */
export function panelAltText(panel, index = 0) {
  const parts = [];
  if (panel?.narr) parts.push(panel.narr.trim());
  for (const [who, text] of panel?.say || []) {
    if (text && text.trim()) {
      parts.push(who && who.trim() ? `${who.trim()}: ${text.trim()}` : text.trim());
    }
  }
  if (parts.length > 0) return parts.join(" / ");
  if (panel?.scene) return panel.scene.trim();
  return `${index + 1}번째 컷`;
}

/**
 * 장면 키워드와 작품 hue로 배경 분위기 팔레트를 고른다.
 */
export function pickMoodPalette(scene = "", hue = 0, panelIndex = 0) {
  const s = String(scene || "").toLowerCase();
  if (/night|밤|새벽|moon|달|별|2am|rain|비/.test(s)) return MOOD_PALETTES[0];
  if (/dawn|아침|여명|안개|mist|morning/.test(s)) return MOOD_PALETTES[1];
  if (/sunset|노을|저녁|불|fire|전투|battle/.test(s)) return MOOD_PALETTES[2];
  if (/forest|숲|나무|산|정원|garden/.test(s)) return MOOD_PALETTES[3];
  if (/room|교실|편의점|counter|indoor|실내|카페|office/.test(s)) return MOOD_PALETTES[4];
  if (/love|꽃|로맨스|flower|heart|blush/.test(s)) return MOOD_PALETTES[5];
  if (/magic|마법|유령|ghost|portal|신비|우주|space/.test(s)) return MOOD_PALETTES[6];
  if (/sky|바다|sea|ocean|하늘|청량|summer/.test(s)) return MOOD_PALETTES[7];
  const idx = Math.abs((Number(hue) || 0) + (Number(panelIndex) || 0)) % MOOD_PALETTES.length;
  return MOOD_PALETTES[idx];
}

/**
 * Canvas 2D 컨텍스트 기준 한국어/단어 줄바꿈 유틸 (gen_webtoon.py wrap과 동일 규칙)
 */
export function wrapCanvasText(ctx, text, maxWidth) {
  const clean = String(text || "").replace(/\r/g, "");
  if (!clean.trim()) return [];
  const paragraphs = clean.split("\n");
  const lines = [];
  for (const para of paragraphs) {
    let line = "";
    for (const ch of para) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) {
        const cut = line.lastIndexOf(" ");
        if (cut > 0) {
          lines.push(line.slice(0, cut));
          line = line.slice(cut + 1) + ch;
        } else {
          lines.push(line);
          line = ch;
        }
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
  }
  return lines;
}

function drawRoundedRectPath(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawShoutBubblePath(ctx, x, y, w, h) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = w / 2;
  const ry = h / 2;
  const spikes = 16;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const angle = (i * Math.PI) / spikes;
    const scale = i % 2 === 0 ? 1.07 : 0.94;
    const px = cx + Math.cos(angle) * rx * scale;
    const py = cy + Math.sin(angle) * ry * scale;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

const FONT_STACK = '700 %SIZE%px "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';
const NARR_FONT_STACK = '600 %SIZE%px "Pretendard", "Apple SD Gothic Neo", "Malgun Gothic", "Noto Sans KR", sans-serif';

function drawMoodCard(ctx, panel, { width, height, hue = 0, panelIndex = 0, episodeNo = 1 }) {
  const palette = pickMoodPalette(panel?.scene, hue, panelIndex);
  const grad = ctx.createLinearGradient(0, 0, width * 0.35, height);
  grad.addColorStop(0, palette.bg[0]);
  grad.addColorStop(0.55, palette.bg[1]);
  grad.addColorStop(1, palette.bg[2]);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 분위기 조명 원형 글로우
  const glow = ctx.createRadialGradient(width * 0.5, height * 0.52, 20, width * 0.5, height * 0.52, width * 0.65);
  glow.addColorStop(0, "rgba(255,255,255,0.16)");
  glow.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, width, height);

  // 별빛 또는 분위기 빗금 장식
  if (palette.star) {
    ctx.fillStyle = "rgba(255,255,255,0.55)";
    for (let i = 0; i < 24; i++) {
      const sx = ((i * 197 + panelIndex * 73 + 41) % (width - 40)) + 20;
      const sy = ((i * 131 + episodeNo * 53 + 29) % (height - 160)) + 40;
      const sr = (i % 3) + 1;
      ctx.beginPath();
      ctx.arc(sx, sy, sr, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    ctx.strokeStyle = "rgba(255,255,255,0.08)";
    ctx.lineWidth = 2;
    for (let i = -2; i < 10; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 90, height);
      ctx.lineTo(i * 90 + 180, height * 0.45);
      ctx.stroke();
    }
  }

  // 하단 장면 분위기 카드 박스
  if (panel?.scene) {
    const boxY = height - 156;
    drawRoundedRectPath(ctx, 28, boxY, width - 56, 124, 16);
    ctx.fillStyle = "rgba(0,0,0,0.42)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.16)";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = palette.accent;
    ctx.font = NARR_FONT_STACK.replace("%SIZE%", "16");
    ctx.textBaseline = "top";
    ctx.fillText(`EP.${episodeNo} · CUT ${panelIndex + 1} · ${palette.name}`, 48, boxY + 18);

    ctx.fillStyle = "rgba(255,255,255,0.9)";
    ctx.font = NARR_FONT_STACK.replace("%SIZE%", "20");
    const sceneLines = wrapCanvasText(ctx, panel.scene, width - 96).slice(0, 2);
    sceneLines.forEach((line, idx) => {
      ctx.fillText(line, 48, boxY + 48 + idx * 30);
    });
  }
}

/**
 * 720×960 Canvas에 배경(업로드/ComfyUI 이미지 또는 기본 분위기 카드) + 해설 상자 + 말풍선(꼬리·외침 테두리)을 그린다.
 */
export function drawPanelOnCanvas(
  canvas,
  panel,
  { bgImage = null, hue = 0, panelIndex = 0, episodeNo = 1, width = PANEL_WIDTH, height = PANEL_HEIGHT } = {},
) {
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  // 1) 배경 렌더링
  if (bgImage && bgImage.width > 0 && bgImage.height > 0) {
    const ratio = Math.max(width / bgImage.width, height / bgImage.height);
    const dw = bgImage.width * ratio;
    const dh = bgImage.height * ratio;
    ctx.drawImage(bgImage, (width - dw) / 2, (height - dh) / 2, dw, dh);
  } else {
    drawMoodCard(ctx, panel, { width, height, hue, panelIndex, episodeNo });
  }

  // 2) 해설(narration) 상자
  let top = 24;
  const narrText = String(panel?.narr || panel?.narration || "").trim();
  if (narrText) {
    ctx.font = NARR_FONT_STACK.replace("%SIZE%", "24");
    ctx.textBaseline = "top";
    const lines = wrapCanvasText(ctx, narrText, width - 112);
    if (lines.length > 0) {
      const lineHeight = 35;
      const textW = Math.max(...lines.map((l) => ctx.measureText(l).width));
      const boxW = Math.min(width - 48, textW + 44);
      const boxH = lines.length * lineHeight + 28;
      drawRoundedRectPath(ctx, 24, top, boxW, boxH, 10);
      ctx.fillStyle = "rgba(17, 17, 17, 0.88)";
      ctx.fill();
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = "#ffffff";
      lines.forEach((l, i) => {
        ctx.fillText(l, 46, top + 14 + i * lineHeight);
      });
      top = top + boxH + 22;
    }
  }

  // 3) 말풍선 (화자 배지 + 흰 둥근 상자 / 외침 테두리 + 꼬리)
  const dialogues = (panel?.say || []).filter((pair) => Array.isArray(pair) && String(pair[1] || "").trim());
  let cursorY = top + 14;
  dialogues.forEach(([rawWho, rawText], slot) => {
    const who = String(rawWho || "").trim();
    const text = String(rawText || "").trim();
    const shout = text.endsWith("!") || text.endsWith("!?") || text.endsWith("?!");

    ctx.font = FONT_STACK.replace("%SIZE%", shout ? "28" : "26");
    ctx.textBaseline = "top";
    const maxBubbleTextW = Math.floor(width * 0.54);
    const lines = wrapCanvasText(ctx, text, maxBubbleTextW);
    if (lines.length === 0) return;

    const lineHeight = 38;
    const textW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const bw = Math.max(150, Math.min(width - 64, textW + 60));
    const bh = lines.length * lineHeight + 36;
    const isLeft = slot % 2 === 0;
    const bx = isLeft ? 28 : width - bw - 28;
    const by = Math.min(height - bh - 54, cursorY + (slot % 2 ? 12 : 0));

    // 화자 이름 배지
    if (who) {
      ctx.font = NARR_FONT_STACK.replace("%SIZE%", "16");
      const nameW = ctx.measureText(who).width + 22;
      const nx = isLeft ? bx + 16 : bx + bw - nameW - 16;
      const ny = Math.max(10, by - 14);
      drawRoundedRectPath(ctx, nx, ny, nameW, 26, 13);
      ctx.fillStyle = "#111111";
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.textBaseline = "middle";
      ctx.fillText(who, nx + 11, ny + 13);
    }

    // 말풍선 본체
    ctx.save();
    ctx.shadowColor = "rgba(0,0,0,0.22)";
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    if (shout) {
      drawShoutBubblePath(ctx, bx, by, bw, bh);
    } else {
      drawRoundedRectPath(ctx, bx, by, bw, bh, Math.min(36, bh / 2));
    }
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.restore();

    ctx.lineWidth = shout ? 4.5 : 3;
    ctx.strokeStyle = "#111111";
    ctx.stroke();

    // 아래로 향한 말풍선 꼬리
    const tx = bx + (isLeft ? bw * 0.3 : bw * 0.7);
    const tipOffset = isLeft ? 18 : -18;
    ctx.beginPath();
    ctx.moveTo(tx - 14, by + bh - 3);
    ctx.lineTo(tx + 14, by + bh - 3);
    ctx.lineTo(tx + tipOffset, by + bh + 30);
    ctx.closePath();
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = shout ? 4 : 3;
    ctx.strokeStyle = "#111111";
    ctx.stroke();

    // 꼬리와 말풍선 경계선 덮기
    ctx.beginPath();
    ctx.moveTo(tx - 12, by + bh - 2);
    ctx.lineTo(tx + 12, by + bh - 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "#ffffff";
    ctx.stroke();

    // 대사 텍스트
    ctx.font = FONT_STACK.replace("%SIZE%", shout ? "28" : "26");
    ctx.fillStyle = "#0a0a0a";
    ctx.textBaseline = "top";
    lines.forEach((l, li) => {
      const lw = ctx.measureText(l).width;
      ctx.fillText(l, bx + (bw - lw) / 2, by + 18 + li * lineHeight);
    });

    cursorY = by + bh + 44;
  });

  // 4) 컷 외곽선
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, width - 4, height - 4);
}

function loadImageElement(src) {
  return new Promise((resolve, reject) => {
    if (!src) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("배경 이미지를 불러오지 못했어요."));
    img.src = src;
  });
}

/**
 * 컷 하나를 720×960 JPEG Blob으로 렌더링한다.
 */
export async function renderPanelToBlob(panel, options = {}) {
  const { quality = 0.85, bgDataUrl = panel?.bgDataUrl } = options;
  const bgImage = bgDataUrl ? await loadImageElement(bgDataUrl).catch(() => null) : null;
  const canvas = document.createElement("canvas");
  drawPanelOnCanvas(canvas, panel, { ...options, bgImage });
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("컷 이미지를 JPEG로 합성하지 못했어요."))),
      "image/jpeg",
      quality,
    );
  });
}

/**
 * 컷 하나를 미리보기용 JPEG Data URL로 렌더링한다.
 */
export async function renderPanelToDataUrl(panel, options = {}) {
  const { quality = 0.82, bgDataUrl = panel?.bgDataUrl } = options;
  const bgImage = bgDataUrl ? await loadImageElement(bgDataUrl).catch(() => null) : null;
  const canvas = document.createElement("canvas");
  drawPanelOnCanvas(canvas, panel, { ...options, bgImage });
  return canvas.toDataURL("image/jpeg", quality);
}

/**
 * 선택적 로컬 ComfyUI 서버(예: http://127.0.0.1:8188) 연결 확인 및 단일 이미지 프롬프트 생성 헬퍼.
 * ComfyUI가 실행 중이 아니거나 CORS가 막혀 있으면 친절한 안내 에러를 던진다.
 */
export async function probeLocalComfyUI(baseUrl = "http://127.0.0.1:8188", { fetchImpl = globalThis.fetch, signal } = {}) {
  const clean = String(baseUrl || "").replace(/\/+$/, "");
  if (!clean) throw new Error("ComfyUI 주소를 입력해 주세요.");
  try {
    const res = await fetchImpl(`${clean}/system_stats`, { signal });
    if (!res.ok) throw new Error(`ComfyUI 응답 오류 (${res.status})`);
    return true;
  } catch (e) {
    if (e?.name === "AbortError") throw new Error("ComfyUI 연결 확인 시간이 초과됐어요.");
    throw new Error("로컬 ComfyUI에 연결할 수 없어요. --enable-cors-header 옵션으로 실행 중인지 확인해 주세요.");
  }
}
