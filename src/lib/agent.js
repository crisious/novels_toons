// AI 집필 에이전트: 기획 → 집필 → 퇴고 → 맞춤법 → 요약을 차례로 돌려 회차 하나를 써 낸다.
// 서버 없이 브라우저에서 작가 본인의 AI 키로 바로 부른다. 키는 이 브라우저에만 저장된다.
// 3단계: 실시간 SSE 스트리밍(JSON 자동 폴백), 집필실 위키 자동 주입, Google Gemini 프로바이더 및 모델 직접 입력 지원.
import { fixAll } from "./spell.js";

export const AGENT_KEY = "mn_agent_settings";
export const WRITER_LIBRARY_KEY = "novel_like_library";
export const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

export const PROVIDERS = {
  anthropic: {
    label: "Claude (Anthropic)",
    models: ["claude-sonnet-4-6", "claude-opus-4-6", "claude-haiku-4-5"],
    defaultModel: "claude-sonnet-4-6",
    placeholder: "예: claude-sonnet-4-6, claude-opus-4-6",
    needsKey: true,
  },
  gemini: {
    label: "Google Gemini",
    models: ["gemini-2.5-flash", "gemini-2.5-pro", "gemini-2.5-flash-lite"],
    defaultModel: "gemini-2.5-flash",
    placeholder: "예: gemini-2.5-flash, gemini-2.5-pro",
    needsKey: true,
  },
  openai: {
    label: "OpenAI 호환 (OpenAI·Ollama·LM Studio 등)",
    models: ["gpt-4o-mini", "gpt-4.1-mini", "qwen2.5:14b"],
    defaultModel: "",
    placeholder: "예: gpt-4o-mini, qwen2.5:14b",
    needsKey: false,
  },
};

export const DEFAULT_SETTINGS = {
  provider: "anthropic",
  apiKey: "",
  model: "claude-sonnet-4-6",
  baseUrl: "https://api.openai.com/v1",
  length: 4000,
};

// ── SSE 스트림 파싱 및 JSON 자동 폴백 ────────────────────────
export function extractTextFromJson(provider, data) {
  if (!data || typeof data !== "object") return "";
  if (provider === "anthropic") {
    return (data.content || [])
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("");
  }
  if (provider === "gemini") {
    return (data.candidates || [])
      .flatMap((c) => c?.content?.parts || [])
      .map((p) => p?.text || "")
      .join("");
  }
  return data.choices?.[0]?.message?.content || "";
}

export function extractDeltaFromSSEPayload(provider, payload) {
  if (!payload || typeof payload !== "object") return "";
  if (provider === "anthropic") {
    if (payload.type === "content_block_delta" && payload.delta?.type === "text_delta") {
      return payload.delta.text || "";
    }
    return "";
  }
  if (provider === "gemini") {
    return (payload.candidates || [])
      .flatMap((c) => c?.content?.parts || [])
      .map((p) => p?.text || "")
      .join("");
  }
  // OpenAI 호환
  const choice = payload.choices?.[0];
  if (typeof choice?.delta?.content === "string") return choice.delta.content;
  if (typeof choice?.message?.content === "string") return choice.message.content;
  return "";
}

/**
 * HTTP 응답이 text/event-stream이면 SSE로 실시간 파싱하고,
 * application/json 등 비스트리밍 응답이면 기존 JSON 파싱으로 자동 폴백한다.
 */
export async function readLLMResponse(res, provider, onToken) {
  const ct = (res.headers?.get?.("content-type") || "").toLowerCase();
  if (ct.includes("text/event-stream") && res.body && typeof res.body.getReader === "function") {
    const reader = res.body.getReader();
    const decoder = new TextDecoder("utf-8");
    let buffer = "";
    let fullText = "";

    const handleLine = (rawLine) => {
      const line = rawLine.trim();
      if (!line || !line.startsWith("data:")) return;
      const dataStr = line.slice(5).trim();
      if (!dataStr || dataStr === "[DONE]") return;
      try {
        const parsed = JSON.parse(dataStr);
        const delta = extractDeltaFromSSEPayload(provider, parsed);
        if (delta) {
          fullText += delta;
          if (typeof onToken === "function") onToken(delta, fullText);
        }
      } catch {}
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || "";
        for (const line of lines) handleLine(line);
      }
      buffer += decoder.decode();
      if (buffer.trim()) {
        for (const line of buffer.split(/\r?\n/)) handleLine(line);
      }
    } finally {
      reader.releaseLock?.();
    }
    return fullText;
  }

  // JSON 자동 폴백 (기존 mockai.mjs 및 스트리밍 미지원 로컬 서버 100% 호환)
  const data = await res.json().catch(() => ({}));
  const text = extractTextFromJson(provider, data);
  if (typeof onToken === "function" && text) {
    onToken(text, text);
  }
  return text;
}

// ── AI 부르기 ────────────────────────────────────────────────
export async function callLLM(settings, system, user, { maxTokens = 8000, signal, onToken, fetchImpl = globalThis.fetch } = {}) {
  const stream = typeof onToken === "function";

  if (settings.provider === "anthropic") {
    if (!settings.apiKey) throw new Error("Claude API 키를 넣어 주세요.");
    const model = (settings.model || DEFAULT_SETTINGS.model).trim();
    if (!model) throw new Error("Claude 모델 이름을 넣어 주세요.");
    const res = await fetchImpl("https://api.anthropic.com/v1/messages", {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        "x-api-key": settings.apiKey,
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true",
      },
      body: JSON.stringify({
        model,
        max_tokens: maxTokens,
        stream,
        system,
        messages: [{ role: "user", content: user }],
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(`Claude 오류 (${res.status}): ${data?.error?.message || "응답을 읽지 못했어요"}`);
    }
    return readLLMResponse(res, "anthropic", onToken);
  }

  if (settings.provider === "gemini") {
    if (!settings.apiKey) throw new Error("Gemini API 키를 넣어 주세요.");
    const model = (settings.model || PROVIDERS.gemini.defaultModel).trim();
    if (!model) throw new Error("Gemini 모델 이름을 넣어 주세요.");
    const base = (
      settings.baseUrl && /generativelanguage|localhost|127\.0\.0\.1/.test(settings.baseUrl)
        ? settings.baseUrl
        : GEMINI_BASE_URL
    ).replace(/\/+$/, "");
    const endpoint = stream
      ? `${base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`
      : `${base}/models/${encodeURIComponent(model)}:generateContent`;
    const res = await fetchImpl(endpoint, {
      method: "POST",
      signal,
      headers: {
        "content-type": "application/json",
        "x-goog-api-key": settings.apiKey,
      },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents: [{ role: "user", parts: [{ text: user }] }],
        generationConfig: { maxOutputTokens: maxTokens },
      }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(`Gemini 오류 (${res.status}): ${data?.error?.message || "응답을 읽지 못했어요"}`);
    }
    return readLLMResponse(res, "gemini", onToken);
  }

  const base = (settings.baseUrl || DEFAULT_SETTINGS.baseUrl).replace(/\/+$/, "");
  const model = (settings.model || "").trim();
  if (!model) throw new Error("모델 이름을 넣어 주세요. (예: gpt-4o-mini, qwen2.5:14b)");
  const res = await fetchImpl(`${base}/chat/completions`, {
    method: "POST",
    signal,
    headers: {
      "content-type": "application/json",
      ...(settings.apiKey ? { authorization: `Bearer ${settings.apiKey}` } : {}),
    },
    body: JSON.stringify({
      model,
      max_tokens: maxTokens,
      ...(stream ? { stream: true } : {}),
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`AI 서버 오류 (${res.status}): ${data?.error?.message || "응답을 읽지 못했어요"}`);
  }
  return readLLMResponse(res, "openai", onToken);
}

// ── 집필실 위키(novel_like_library → wiki) 자동 연동 ─────────
function readRawWriterLibrary() {
  if (typeof globalThis === "undefined") return null;
  try {
    const s = globalThis.window?.localStorage || globalThis.localStorage;
    if (!s) return null;
    const raw = s.getItem(WRITER_LIBRARY_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function normalizeWikiItem(item) {
  if (!item || typeof item !== "object") return null;
  const title = String(item.title ?? item.name ?? "").trim();
  const category = String(item.category ?? item.kind ?? item.type ?? "").trim();
  const content = String(item.content ?? item.body ?? item.description ?? item.text ?? "").trim();
  const tags = Array.isArray(item.tags) ? item.tags.map((t) => String(t).trim()).filter(Boolean) : [];
  if (!title && !content) return null;
  return { title: title || "설정", category, content, tags };
}

/**
 * novel_like_library에서 동일 작품(draftId 우선, 없으면 제목 일치)의 wiki 설정 항목을 찾는다.
 */
export function findWriterWikiEntries(novel, writerLibrary = null) {
  if (!novel || typeof novel !== "object") return [];
  const lib = writerLibrary ?? readRawWriterLibrary();
  const novels = Array.isArray(lib?.novels) ? lib.novels : Array.isArray(lib) ? lib : [];
  if (novels.length === 0) return [];

  let matched = null;
  if (novel.draftId != null) {
    matched = novels.find((w) => w && String(w.id) === String(novel.draftId)) || null;
  }
  if (!matched && novel.title && String(novel.title).trim()) {
    const targetTitle = String(novel.title).trim();
    matched = novels.find((w) => w && String(w.title || "").trim() === targetTitle) || null;
  }
  if (!matched || !Array.isArray(matched.wiki)) return [];
  return matched.wiki.map(normalizeWikiItem).filter(Boolean);
}

export function formatWikiContext(entries = [], { maxChars = 2400 } = {}) {
  const lines = [];
  let len = 0;
  for (const raw of entries || []) {
    const item = normalizeWikiItem(raw);
    if (!item) continue;
    const prefix = item.category ? `[${item.category}] ` : "";
    const tagStr = item.tags.length > 0 ? ` (${item.tags.join(", ")})` : "";
    const body = item.content ? `: ${item.content.replace(/\s+/g, " ")}` : "";
    const line = `- ${prefix}${item.title}${tagStr}${body}`;
    if (len + line.length + 1 > maxChars && lines.length > 0) break;
    lines.push(line);
    len += line.length + 1;
  }
  return lines.join("\n");
}

// ── 프롬프트 ────────────────────────────────────────────────
const WRITER_SYSTEM = `당신은 한국 웹소설 플랫폼에서 오래 연재해 온 전업 작가입니다.
- 모바일로 읽기 좋게 문단은 1~3문장으로 짧게 끊고, 대사와 서술을 번갈아 둡니다.
- 설명보다 장면과 행동으로 보여 줍니다. 인물의 말투를 일관되게 지킵니다.
- 번역투("~에 대해", "~를 통해", "~하는 것이다" 남발), 뻔한 AI식 요약 문장, 교훈조 마무리를 쓰지 않습니다.
- 회차 끝은 다음 화가 궁금해지는 장면에서 끊습니다.
- 앞 회차와 설정이 어긋나지 않게 합니다. 모르는 설정은 새로 만들되 기존 설정과 부딪치지 않게 합니다.`;

export function contextBlock(novel, recentCount = 2, { useWiki = true, wikiEntries = null, writerLibrary = null } = {}) {
  const eps = novel.episodes || [];
  const summaries = eps
    .map((e) => `${e.no}화 「${e.title}」: ${e.summary || textOf(e).slice(0, 160).replace(/\s+/g, " ")}`)
    .slice(-30)
    .join("\n");
  const recent = eps
    .slice(-recentCount)
    .map((e) => `### ${e.no}화 「${e.title}」 (끝부분)\n${textOf(e).slice(-1800)}`)
    .join("\n\n");
  const resolvedWiki = useWiki ? (Array.isArray(wikiEntries) ? wikiEntries : findWriterWikiEntries(novel, writerLibrary)) : [];
  const wikiText = resolvedWiki.length > 0 ? formatWikiContext(resolvedWiki) : "";

  return `[작품] ${novel.title}
[장르] ${(novel.genres || []).join(", ") || "미정"}
[작품 소개] ${novel.synopsis || "(없음)"}${wikiText ? `\n\n[작품 설정·위키]\n${wikiText}` : ""}
${summaries ? `\n[지난 회차 요약]\n${summaries}` : "\n[지난 회차] 아직 없음 — 이번이 1화입니다."}
${recent ? `\n[최근 회차 원문]\n${recent}` : ""}`;
}

export function textOf(ep) {
  return (ep.paragraphs || []).filter((p) => typeof p === "string").join("\n\n");
}

function pickJSON(text) {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/) || text.match(/(\{[\s\S]*\})/);
  if (!m) throw new Error("기획 결과를 읽지 못했어요. 다시 시도해 주세요.");
  return JSON.parse(m[1]);
}

// 본문을 문단 배열로 (빈 줄 기준, "* * *"는 구분선)
export function toParagraphs(text) {
  return text
    .replace(/\r/g, "")
    .split(/\n\s*\n|\n(?=[“"「『—-])/)
    .map((p) => p.trim())
    .filter(Boolean)
    .map((p) => (/^(\*\s*){3,}$|^-{3,}$|^＊/.test(p) ? { divider: true } : p));
}

function stripTitle(text) {
  const lines = text.replace(/\r/g, "").split("\n");
  let title = "";
  if (/^\s*(제목|title)\s*[:：]/i.test(lines[0])) title = lines.shift().replace(/^\s*(제목|title)\s*[:：]\s*/i, "").trim();
  else if (/^#+\s/.test(lines[0])) title = lines.shift().replace(/^#+\s*/, "").trim();
  return { title, body: lines.join("\n").trim() };
}

// ── 에이전트 한 번 돌리기 (회차 하나) ─────────────────────────
// onStep({ id, label, status: "run"|"done"|"error", detail })
// onStream({ id, label, delta, text })
export async function writeEpisode({
  settings,
  novel,
  direction = "",
  onStep = () => {},
  onStream,
  useWiki = true,
  wikiEntries = null,
  signal,
}) {
  const length = Number(settings.length) || DEFAULT_SETTINGS.length;
  const no = (novel.episodes?.length || 0) + 1;
  const ctx = contextBlock(novel, 2, { useWiki, wikiEntries });
  const makeOnToken = (id, label) => (typeof onStream === "function" ? (delta, text) => onStream({ id, label, delta, text }) : undefined);

  const step = async (id, label, fn) => {
    onStep({ id, label, status: "run" });
    try {
      const out = await fn();
      onStep({ id, label, status: "done", detail: typeof out === "string" ? out.slice(0, 120) : undefined });
      return out;
    } catch (e) {
      onStep({ id, label, status: "error", detail: e.message });
      throw e;
    }
  };

  // 1. 기획
  const plan = await step("plan", `${no}화 기획`, async () => {
    const raw = await callLLM(
      settings,
      WRITER_SYSTEM,
      `${ctx}

[작가의 방향] ${direction || "(따로 없음 — 흐름에 맞게 자연스럽게 이어 주세요)"}

${no}화를 기획하세요. 아래 JSON 하나만 \`\`\`json 블록으로 답하세요.
{"title": "회차 제목(15자 이내)", "beats": ["장면1", "장면2", "장면3", "장면4", "장면5"], "hook": "회차를 끊을 마지막 장면", "notes": "지켜야 할 설정·말투"}`,
      { maxTokens: 1500, signal, onToken: makeOnToken("plan", `${no}화 기획`) },
    );
    return pickJSON(raw);
  });

  // 2. 집필
  const draft = await step("draft", `${no}화 집필 (약 ${length.toLocaleString("en-US")}자)`, () =>
    callLLM(
      settings,
      WRITER_SYSTEM,
      `${ctx}

[${no}화 기획]
제목: ${plan.title}
장면 흐름: ${(plan.beats || []).map((b, i) => `${i + 1}) ${b}`).join(" / ")}
끊는 장면: ${plan.hook || ""}
유의: ${plan.notes || ""}

위 기획대로 ${no}화 본문을 공백 포함 약 ${length}자로 쓰세요.
첫 줄에 "제목: ${plan.title}"을 쓰고, 빈 줄 뒤에 본문만 씁니다. 문단 사이는 빈 줄 하나로 띄웁니다. 해설·메모는 쓰지 마세요.`,
      { maxTokens: Math.min(16000, Math.round(length * 2.2) + 1000), signal, onToken: makeOnToken("draft", `${no}화 집필`) },
    ),
  );

  // 3. 퇴고
  const revised = await step("revise", "퇴고 (설정·문장 다듬기)", () =>
    callLLM(
      settings,
      `${WRITER_SYSTEM}\n당신은 지금 편집자로서 원고를 퇴고합니다.`,
      `${ctx}

[퇴고할 ${no}화 원고]
${draft}

다음을 고쳐 원고 전체를 다시 쓰세요.
- 앞 회차·작품 소개와 어긋나는 설정, 인물 말투의 흔들림
- 늘어지는 설명, 반복 표현, 번역투, 상투적인 AI식 문장
- 끝 장면이 다음 화를 기대하게 하는지
분량은 비슷하게 유지하고, 첫 줄 "제목: ..." 형식을 지키세요. 고친 원고만 답하세요.`,
      { maxTokens: Math.min(16000, Math.round(length * 2.2) + 1000), signal, onToken: makeOnToken("revise", "퇴고") },
    ),
  );

  // 4. 맞춤법 (규칙 교정, AI를 부르지 않음)
  const { title: t, body } = stripTitle(revised || draft);
  const fixed = await step("spell", "맞춤법 교정", async () => fixAll(body));

  // 5. 요약 (다음 회차가 이어 쓸 기억)
  const summary = await step("summary", "다음 화를 위한 요약", async () =>
    (
      await callLLM(settings, "주어진 웹소설 회차를 다음 회차 작가가 참고할 수 있게 2~3문장으로 요약합니다. 요약만 답하세요.", fixed.slice(0, 12000), {
        maxTokens: 400,
        signal,
        onToken: makeOnToken("summary", "요약"),
      })
    ).trim(),
  );

  const today = new Date();
  return {
    id: `${novel.id}-a${Date.now().toString(36)}`,
    no,
    title: t || plan.title || `${no}화`,
    label: "",
    paragraphs: toParagraphs(fixed),
    summary,
    authorComment: "",
    views: 0,
    date: `${today.getMonth() + 1}/${today.getDate()}/${today.getFullYear()}`,
    ai: true,
    charCount: fixed.replace(/\s/g, "").length,
  };
}

// 새 작품의 작품 소개를 만들어 준다 (제목·장르·발상만 있을 때)
export async function draftSynopsis({ settings, title, genres, premise, onStream, signal }) {
  const out = await callLLM(
    settings,
    WRITER_SYSTEM,
    `제목: ${title}\n장르: ${genres.join(", ") || "미정"}\n발상: ${premise || "(없음)"}\n\n이 웹소설의 작품 소개를 독자를 끌어들이는 문장으로 3~4문장 쓰세요. 소개만 답하세요.`,
    {
      maxTokens: 600,
      signal,
      onToken: typeof onStream === "function" ? (delta, text) => onStream({ id: "synopsis", label: "작품 소개 쓰기", delta, text }) : undefined,
    },
  );
  return out.trim();
}

// ── 웹툰 콘티: 제작 도구(scripts/gen_webtoon.py) 및 콘티 스튜디오가 바로 읽는 JSON을 만든다 ──
export async function writeStoryboard({
  settings,
  title,
  genres = [],
  premise = "",
  episodes = 10,
  panels = 5,
  onStep = () => {},
  onStream,
  signal,
}) {
  onStep({ id: "board-plan", label: "인물·화풍 정하기", status: "run" });
  const head = pickJSON(
    await callLLM(
      settings,
      WRITER_SYSTEM,
      `웹툰 「${title}」(${genres.join(", ") || "장르 자유"})를 만듭니다. 발상: ${premise || "(자유)"}
아래 JSON 하나만 \`\`\`json 블록으로 답하세요. 인물 묘사·화풍·표지는 그림 AI가 읽도록 영어로, 나머지는 한국어로 씁니다.
{"synopsis": "작품 소개 3문장", "style": "영어 화풍 한 줄 (예: single full-frame anime-style illustration, soft cel shading, ...)",
 "characters": {"인물이름": "영어 외모 묘사 (나이, 머리, 옷 — 매 컷 같은 모습이 나오도록 구체적으로)"},
 "cover": "영어 표지 장면 ({인물이름} 형태로 인물 표시)",
 "outline": ["1화 한 줄 요약", "... ${episodes}화까지"]}`,
      {
        maxTokens: 3000,
        signal,
        onToken: typeof onStream === "function" ? (delta, text) => onStream({ id: "board-plan", label: "인물·화풍 정하기", delta, text }) : undefined,
      },
    ),
  );
  onStep({ id: "board-plan", label: "인물·화풍 정하기", status: "done", detail: Object.keys(head.characters || {}).join(", ") });
  const names = Object.keys(head.characters || {});
  const eps = [];
  for (let i = 0; i < episodes; i++) {
    const label = `${i + 1}화 콘티`;
    onStep({ id: `board-${i}`, label, status: "run" });
    const ep = pickJSON(
      await callLLM(
        settings,
        WRITER_SYSTEM,
        `웹툰 「${title}」 ${i + 1}화 콘티를 ${panels}컷으로 씁니다.
작품 소개: ${head.synopsis}
인물: ${names.join(", ")}
전체 흐름: ${(head.outline || []).map((o, k) => `${k + 1}화 ${o}`).join(" / ")}
지난 화: ${eps.slice(-2).map((e) => `${e.title}: ${e.panels.map((p) => p.narr || (p.say || []).map((s) => s[1]).join(" ")).join(" ")}`).join(" / ") || "(없음)"}

규칙: scene은 그림 AI용 영어 한 문장이며 인물은 반드시 {${names[0] || "이름"}}처럼 중괄호로 씁니다. say는 [["인물", "짧은 한국어 대사"]] (컷당 0~2개, 20자 안팎), narr는 짧은 한국어 해설(없으면 생략).
\`\`\`json
{"title": "회차 제목", "panels": [{"scene": "...", "say": [["이름", "대사"]], "narr": "..."}]}
\`\`\``,
        {
          maxTokens: 2500,
          signal,
          onToken: typeof onStream === "function" ? (delta, text) => onStream({ id: `board-${i}`, label, delta, text }) : undefined,
        },
      ),
    );
    eps.push({ title: ep.title || `${i + 1}화`, panels: (ep.panels || []).slice(0, panels) });
    onStep({ id: `board-${i}`, label, status: "done", detail: ep.title });
  }
  const slug = `toon-${Date.now().toString(36)}`;
  return {
    id: slug,
    title,
    author: "",
    genres,
    hue: Math.floor(Math.random() * 8),
    synopsis: head.synopsis,
    style: head.style,
    characters: head.characters,
    cover: head.cover,
    episodes: eps,
  };
}
