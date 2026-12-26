import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildWikiSearchUrl,
  mergeResearchNotes,
  parseWikiSearchResponse,
  researchNotesToText,
  searchKoreanWiki,
} from "../src/lib/wiki-research.mjs";
import {
  DAY_MS,
  WEEK_MS,
  computeScheduledPublishTimes,
  formatPublishAt,
  isEpisodeScheduled,
  isEpisodeVisible,
  visibleEpisodes,
} from "../src/lib/schedule.mjs";
import {
  MAX_EPISODES,
  exportStoryboardJson,
  normalizeStoryboard,
  panelAltText,
  parsePipeScript,
  pickMoodPalette,
} from "../src/lib/webtoon-canvas.mjs";
import {
  PROVIDERS,
  callLLM,
  contextBlock,
  findWriterWikiEntries,
  formatWikiContext,
  readLLMResponse,
} from "../src/lib/agent.js";
import {
  createWriterWriteGuard,
  heartbeatWriterTab,
  isWriterTabOpen,
  notifyWriterLibraryChanged,
  releaseWriterTab,
} from "../src/lib/writer-sync.mjs";

function makeMemoryStorage() {
  const map = new Map();
  return {
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      map.set(k, String(v));
    },
    removeItem(k) {
      map.delete(k);
    },
    clear() {
      map.clear();
    },
  };
}

function makeSSEResponse(chunks, contentType = "text/event-stream; charset=utf-8") {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      for (const chunk of chunks) {
        controller.enqueue(encoder.encode(chunk));
      }
      controller.close();
    },
  });
  return new Response(stream, { status: 200, headers: { "content-type": contentType } });
}

describe("Korean Wikipedia research helper", () => {
  it("builds ko.wikipedia.org URL with origin=* and parses formatversion=2 and v1 responses", () => {
    const url = buildWikiSearchUrl("조선 야경꾼", { limit: 4 });
    assert.ok(url.startsWith("https://ko.wikipedia.org/w/api.php?"));
    assert.ok(url.includes("origin=*"));
    assert.ok(url.includes("gsrlimit=4"));

    const v2 = parseWikiSearchResponse({
      query: {
        pages: [
          { pageid: 2, index: 2, title: "순라군", extract: "조선 시대 야간 순찰 군사.", fullurl: "https://ko.wikipedia.org/wiki/%EC%88%9C%EB%9D%BC%EA%B5%B0" },
          { pageid: 1, index: 1, title: "야경꾼", extract: "밤에 마을을 지키는 사람." },
        ],
      },
    });
    assert.equal(v2.length, 2);
    assert.equal(v2[0].title, "야경꾼");
    assert.ok(v2[0].url.startsWith("https://ko.wikipedia.org/wiki/"));
    assert.equal(v2[1].title, "순라군");

    const v1 = parseWikiSearchResponse({
      query: {
        pages: {
          10: { pageid: 10, index: 1, title: "도깨비", extract: "한국 전설의 요괴." },
        },
      },
    });
    assert.equal(v1.length, 1);
    assert.equal(v1[0].title, "도깨비");
  });

  it("calls fetch with credentials: omit, uses fallbackText when query empty, and handles offline failures", async () => {
    const seen = [];
    const okFetch = async (url, init) => {
      seen.push({ url, init });
      return new Response(
        JSON.stringify({ query: { pages: [{ pageid: 1, index: 1, title: "구미호", extract: "꼬리가 아홉 달린 여우." }] } }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };
    const res = await searchKoreanWiki("", { fallbackText: "구미호 편의점 이야기", fetchImpl: okFetch });
    assert.equal(res.error, null);
    assert.equal(res.items.length, 1);
    assert.equal(res.items[0].title, "구미호");
    assert.equal(seen[0].init.credentials, "omit");
    assert.ok(seen[0].url.includes("origin=*"));

    const offlineRes = await searchKoreanWiki("구미호", {
      fetchImpl: async () => {
        throw new TypeError("Failed to fetch");
      },
    });
    assert.equal(offlineRes.offline, true);
    assert.equal(offlineRes.items.length, 0);
    assert.ok(offlineRes.error.includes("오프라인"));

    const notes = mergeResearchNotes([], [res.items[0], res.items[0]]);
    assert.equal(notes.length, 1);
    assert.ok(researchNotesToText(notes).includes("[구미호]"));
  });
});

describe("Scheduled publishing helpers (publishAt)", () => {
  it("filters future episodes with isEpisodeVisible and visibleEpisodes", () => {
    const now = 1_700_000_000_000;
    const epImmediate = { id: "e1", no: 1, title: "즉시" };
    const epPast = { id: "e2", no: 2, title: "과거", publishAt: now - 1000 };
    const epExact = { id: "e3", no: 3, title: "정각", publishAt: now };
    const epFuture = { id: "e4", no: 4, title: "미래", publishAt: now + 60_000 };

    assert.equal(isEpisodeVisible(epImmediate, now), true);
    assert.equal(isEpisodeVisible(epPast, now), true);
    assert.equal(isEpisodeVisible(epExact, now), true);
    assert.equal(isEpisodeVisible(epFuture, now), false);
    assert.equal(isEpisodeScheduled(epFuture, now), true);
    assert.equal(isEpisodeScheduled(epPast, now), false);

    const visible = visibleEpisodes({ episodes: [epImmediate, epPast, epExact, epFuture] }, now);
    assert.deepEqual(
      visible.map((e) => e.id),
      ["e1", "e2", "e3"],
    );
  });

  it("computes immediate, 24h daily, and 7d weekly schedules accurately", () => {
    const base = 1_700_000_000_000;
    assert.deepEqual(computeScheduledPublishTimes(3, { mode: "immediate", startAt: base }), [null, null, null]);
    assert.deepEqual(computeScheduledPublishTimes(3, { mode: "daily", startAt: base }), [null, base + DAY_MS, base + 2 * DAY_MS]);
    assert.deepEqual(computeScheduledPublishTimes(3, { mode: "weekly", startAt: base }), [null, base + WEEK_MS, base + 2 * WEEK_MS]);
    // Single episode scheduled in the future
    assert.deepEqual(computeScheduledPublishTimes(1, { mode: "daily", startAt: base }), [base + DAY_MS]);
    assert.ok(formatPublishAt(base).includes("."));
  });
});

describe("Webtoon storyboard pipe parser and schema compatibility", () => {
  it("parses pipe-delimited multi-episode scripts and exports scripts/webtoons/*.json schema", () => {
    const script = [
      "1화 새벽 손님 | 비 내리는 편의점 외경 | | | 새벽 2시, 첫 야간 알바.",
      "1화 새벽 손님 | 카운터의 검은 고양이 | 나비 | 점장이다. 말 조심해! |",
      "2화 컵라면 손님 | 라면 매대 | 구미호 | 매운 걸로 세 개. |",
      "2화 컵라면 손님 | 계산대 | 하윤 | 포인트 적립하세요? |",
    ].join("\n");

    const board = parsePipeScript(script, { title: "심야 편의점", author: "작가", genres: ["현대판타지"] });
    assert.equal(board.episodes.length, 2);
    assert.equal(board.episodes[0].title, "1화 새벽 손님");
    assert.equal(board.episodes[0].panels.length, 2);
    assert.equal(board.episodes[0].panels[0].narr, "새벽 2시, 첫 야간 알바.");
    assert.deepEqual(board.episodes[0].panels[1].say, [["나비", "점장이다. 말 조심해!"]]);

    const exported = exportStoryboardJson(board);
    assert.equal(exported.title, "심야 편의점");
    assert.equal("bgDataUrl" in exported.episodes[0].panels[0], false);
    assert.equal(panelAltText(exported.episodes[0].panels[1]), "나비: 점장이다. 말 조심해!");
    assert.ok(pickMoodPalette("rainy night convenience store").name);

    // Enforces max 10 episodes cap
    const big = normalizeStoryboard({
      title: "긴 콘티",
      episodes: Array.from({ length: 14 }, (_, i) => ({
        title: `${i + 1}화`,
        panels: [{ scene: "s1" }, { scene: "s2" }],
      })),
    });
    assert.equal(big.episodes.length, MAX_EPISODES);
  });
});

describe("AI agent: SSE streaming, JSON fallback, Gemini, and Writing Room wiki context", () => {
  it("parses OpenAI, Anthropic, and Gemini SSE streams incrementally via onToken", async () => {
    const openAiTokens = [];
    const openAiRes = makeSSEResponse([
      'data: {"choices":[{"delta":{"content":"안녕"}}]}\n\n',
      'data: {"choices":[{"delta":{"content":"하세요"}}]}\n\n',
      "data: [DONE]\n\n",
    ]);
    const openAiText = await readLLMResponse(openAiRes, "openai", (delta) => openAiTokens.push(delta));
    assert.equal(openAiText, "안녕하세요");
    assert.deepEqual(openAiTokens, ["안녕", "하세요"]);

    const claudeTokens = [];
    const claudeRes = makeSSEResponse([
      'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"달빛"}}\n\n',
      'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":" 아래"}}\n\n',
    ]);
    const claudeText = await readLLMResponse(claudeRes, "anthropic", (d) => claudeTokens.push(d));
    assert.equal(claudeText, "달빛 아래");
    assert.deepEqual(claudeTokens, ["달빛", " 아래"]);

    const geminiTokens = [];
    const geminiRes = makeSSEResponse([
      'data: {"candidates":[{"content":{"parts":[{"text":"별빛"}]}}]}\n\n',
      'data: {"candidates":[{"content":{"parts":[{"text":" 여정"}]}}]}\n\n',
    ]);
    const geminiText = await readLLMResponse(geminiRes, "gemini", (d) => geminiTokens.push(d));
    assert.equal(geminiText, "별빛 여정");
    assert.deepEqual(geminiTokens, ["별빛", " 여정"]);
  });

  it("automatically falls back to JSON parsing when response content-type is application/json", async () => {
    const seen = [];
    const mockFetch = async () =>
      new Response(JSON.stringify({ choices: [{ message: { role: "assistant", content: "JSON 폴백 응답" } }] }), {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    const out = await callLLM(
      { provider: "openai", baseUrl: "http://127.0.0.1:9999/v1", model: "mock", apiKey: "" },
      "sys",
      "usr",
      { onToken: (d) => seen.push(d), fetchImpl: mockFetch },
    );
    assert.equal(out, "JSON 폴백 응답");
    assert.deepEqual(seen, ["JSON 폴백 응답"]);
  });

  it("supports Google Gemini provider in PROVIDERS and callLLM", async () => {
    assert.ok(PROVIDERS.gemini);
    assert.ok(PROVIDERS.gemini.models.length > 0);
    let capturedUrl = "";
    let capturedHeaders = null;
    const mockFetch = async (url, init) => {
      capturedUrl = url;
      capturedHeaders = init.headers;
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: "제미나이 응답" }] } }] }),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    };
    const out = await callLLM(
      { provider: "gemini", apiKey: "AIza-test", model: "gemini-2.5-flash" },
      "작가 시스템",
      "안녕",
      { fetchImpl: mockFetch },
    );
    assert.equal(out, "제미나이 응답");
    assert.ok(capturedUrl.includes("generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent"));
    assert.equal(capturedHeaders["x-goog-api-key"], "AIza-test");
  });

  it("injects Writing Room wiki entries into contextBlock by draftId or title match", () => {
    const writerLibrary = {
      novels: [
        {
          id: 42,
          title: "별빛 도서관",
          wiki: [
            { id: 1, title: "해린", category: "인물", content: "왼손에 별빛 문양을 지닌 사서", tags: ["주인공"] },
            { id: 2, title: "유리탑", category: "장소", content: "자정에만 문이 열리는 서고" },
          ],
        },
      ],
    };

    const byDraftId = findWriterWikiEntries({ id: "w-42", draftId: 42, title: "다른 제목" }, writerLibrary);
    assert.equal(byDraftId.length, 2);
    assert.equal(byDraftId[0].title, "해린");

    const byTitle = findWriterWikiEntries({ id: "sn-1", draftId: null, title: "별빛 도서관" }, writerLibrary);
    assert.equal(byTitle.length, 2);

    const formatted = formatWikiContext(byTitle);
    assert.ok(formatted.includes("[인물] 해린 (주인공): 왼손에 별빛 문양을 지닌 사서"));

    const ctxWithWiki = contextBlock(
      { id: "sn-1", title: "별빛 도서관", genres: ["판타지"], synopsis: "소개", episodes: [] },
      2,
      { useWiki: true, writerLibrary },
    );
    assert.ok(ctxWithWiki.includes("[작품 설정·위키]"));
    assert.ok(ctxWithWiki.includes("유리탑"));

    const ctxNoWiki = contextBlock(
      { id: "sn-1", title: "별빛 도서관", genres: ["판타지"], synopsis: "소개", episodes: [] },
      2,
      { useWiki: false, writerLibrary },
    );
    assert.equal(ctxNoWiki.includes("[작품 설정·위키]"), false);
  });
});

describe("Writing Room tab sync and write-conflict guard", () => {
  it("tracks open writer tab heartbeats, TTL expiry, and release", () => {
    const storage = makeMemoryStorage();
    const t0 = 1_700_000_000_000;
    assert.equal(isWriterTabOpen({ now: t0, storage }), false);

    heartbeatWriterTab("writer-1", { now: t0, storage });
    assert.equal(isWriterTabOpen({ now: t0 + 3000, storage }), true);
    assert.equal(isWriterTabOpen({ now: t0 + 3000, excludeTabId: "writer-1", storage }), false);
    assert.equal(isWriterTabOpen({ now: t0 + 20_000, storage }), false);

    heartbeatWriterTab("writer-2", { now: t0 + 25_000, storage });
    assert.equal(isWriterTabOpen({ now: t0 + 26_000, storage }), true);
    releaseWriterTab("writer-2", { storage });
    assert.equal(isWriterTabOpen({ now: t0 + 26_000, storage }), false);
  });

  it("blocks stale writes after external update or storage mismatch and broadcasts notifications", () => {
    const storage = makeMemoryStorage();
    storage.setItem("novel_like_library", '{"novels":[{"id":1,"title":"초기"}]}');

    const conflicts = [];
    const guard = createWriterWriteGuard({
      tabId: "writer-A",
      storage,
      onConflict: (info) => conflicts.push(info),
    });

    // Normal self-write is allowed
    assert.equal(guard.shouldBlockWrite("novel_like_library", '{"novels":[{"id":1,"title":"편집1"}]}'), false);
    storage.setItem("novel_like_library", '{"novels":[{"id":1,"title":"편집1"}]}');

    // Another tab updates storage directly without event -> mismatch detected & write blocked
    storage.setItem("novel_like_library", '{"novels":[{"id":2,"title":"스튜디오 최신"}]}');
    assert.equal(guard.shouldBlockWrite("novel_like_library", '{"novels":[{"id":1,"title":"구버전 덮어쓰기"}]}'), true);
    assert.equal(guard.getState().stale, true);
    assert.equal(conflicts.length, 1);

    // Non-library keys are never blocked
    assert.equal(guard.shouldBlockWrite("mn_writer_lock", "{}"), false);

    // Explicit manual override re-enables writes
    guard.allowOverwrite();
    assert.equal(guard.shouldBlockWrite("novel_like_library", '{"novels":[{"id":1,"title":"의도적 유지"}]}'), false);

    // Broadcast notification helper invokes BroadcastChannel.postMessage
    const posted = [];
    class FakeChannel {
      constructor(name) {
        this.name = name;
      }
      postMessage(msg) {
        posted.push({ name: this.name, msg });
      }
      close() {}
    }
    notifyWriterLibraryChanged({ source: "studio", reason: "md-import", BroadcastChannelImpl: FakeChannel });
    assert.equal(posted.length, 1);
    assert.equal(posted[0].name, "mn_writer_sync");
    assert.equal(posted[0].msg.type, "library-updated");
  });
});
