// 3단계 기능 통합 E2E: 콘티 표 편집·Canvas 말풍선 합성 바로 연재·예약 회차 독자 숨김/스튜디오 즉시 공개·
// AI 실시간 SSE 스트리밍 & 집필실 위키 자동 주입·내장 집필실(/writer/) 동시 저장 충돌 방지 배너·위키백과 폴백/정책 검증
// 사용법: node scripts/e2e/phase3-e2e.mjs [사이트 주소]
import { launch } from "./cdp.mjs";
import { OUT_DIR, signup } from "./helpers.mjs";
import { startMockAI } from "./mockai.mjs";
import { serve } from "./serve.mjs";

const results = [];
const ok = (name, cond, extra = "") => {
  results.push([cond ? "PASS" : "FAIL", name, extra]);
  console.log(cond ? "PASS" : "FAIL", name, extra);
};
const step = async (name, fn) => {
  try {
    await fn();
  } catch (e) {
    ok(name, false, e?.message || String(e));
  }
};

let srv = null;
let ai = null;
let b = null;
let fatalError = null;

try {
  srv = process.argv[2] ? null : await serve(OUT_DIR);
  const BASE = (process.argv[2] || srv.url).replace(/\/$/, "");
  b = await launch();
  ai = await startMockAI(0, { chunkDelayMs: 25 });
  await b
    .send("Browser.grantPermissions", {
      origin: new URL(BASE).origin,
      permissions: ["localNetworkAccess", "localNetwork", "loopbackNetwork"],
    })
    .catch(() => {});

  const has = async (s) => (await b.text()).includes(s);
  const ls = (k) => b.evaluate(`JSON.parse(localStorage.getItem(${JSON.stringify(k)}) || 'null')`);
  const published = async () => (await ls("mn_published_novels")) || [];
  const rowClick = (title, label) =>
    b
      .evaluate(`(() => { const lis = [...document.querySelectorAll('li')].filter(l => l.querySelector('p.font-bold')?.textContent.trim() === ${JSON.stringify(title)});
        const el = lis.map(li => [...li.querySelectorAll('button,a')].find(x => x.textContent.trim().includes(${JSON.stringify(label)}))).find(Boolean); if (!el) return false; el.click(); return true; })()`)
      .then(async (r) => {
        if (!r) throw new Error(`no ${label} in ${title}`);
        await b.sleep(350);
      });

  await signup(b, BASE, "phase3@example.com", "phase32026", "삼단계작가");

  let canvasToon = null;

  await step("웹툰 콘티 표 편집 · 위키백과 소재 메모 폴백 · Canvas 말풍선 합성 바로 연재 + 24시간 예약", async () => {
    // 1) 위키백과 소재 조사 패널 열기 + 오프라인 직접 메모 폴백 추가
    await b.click("", "[data-testid=toggle-wiki-research]");
    await b.fill("[data-testid=wiki-manual-title]", "심야 편의점 설정");
    await b.fill("[data-testid=wiki-manual-body]", "새벽 2시에만 손님이 바뀌는 단골 편의점");
    await b.click("", "[data-testid=wiki-manual-add]");
    await b.sleep(250);
    const hasNote = await b.evaluate(
      "document.querySelector('[data-testid=wiki-notes-list]')?.innerText.includes('심야 편의점 설정')",
    );
    ok("위키백과 소재 조사 직접 메모 폴백", hasNote);

    // 2) 작품 제목 입력 + 파이프(|) 대본으로 2화 콘티 채우기
    await b.fill("[data-testid=storyboard-title]", "캔버스 예약 웹툰");
    await b.click("", "[data-testid=toggle-pipe-script]");
    const pipeScript = [
      "1화 공개 회차 | 비 내리는 새벽 편의점 앞 | | | 새벽 2시, 첫 야간 알바.",
      "1화 공개 회차 | 카운터의 검은 고양이 | 나비 | 점장이다. 말 조심해! |",
      "2화 미래 예약 회차 | 라면 매대 앞 손님 | 구미호 | 매운 걸로 세 개. |",
      "2화 미래 예약 회차 | 놀란 신입 알바 | 하윤 | 진짜 여우 꼬리가…!? |",
    ].join("\n");
    await b.fill("[data-testid=pipe-script-input]", pipeScript);
    await b.click("", "[data-testid=pipe-script-apply]");
    await b.sleep(300);

    // 컷 추가 버튼으로 1화 컷 수 2 → 3컷 편집
    await b.click("", "[data-testid=storyboard-add-panel]");
    await b.sleep(200);
    const panelCount = await b.evaluate("document.querySelectorAll('[data-testid=storyboard-panel-row]').length");
    ok("콘티 표 편집 및 컷 추가", panelCount === 3, `panels=${panelCount}`);

    // 3) Canvas 미리보기 렌더링 확인
    await b.click("", "[data-testid=storyboard-preview-btn]");
    await b.waitFor("!!document.querySelector('[data-testid=storyboard-preview] img')", 10000);
    const previewImgs = await b.evaluate(
      "[...document.querySelectorAll('[data-testid=storyboard-preview] img')].filter(i => i.src.startsWith('data:image/jpeg')).length",
    );
    ok("Canvas 720x960 JPEG 미리보기 생성", previewImgs === 3, `previewImgs=${previewImgs}`);

    // 4) 24시간 간격 예약 연재 선택 후 원클릭 바로 연재
    await b.fill("[data-testid=storyboard-schedule]", "daily");
    await b.click("", "[data-testid=storyboard-publish-btn]");
    await b.waitFor(
      "(JSON.parse(localStorage.getItem('mn_published_novels')||'[]')).some(n => n.title === '캔버스 예약 웹툰')",
      20000,
    );
    await b.sleep(400);

    canvasToon = (await published()).find((n) => n.title === "캔버스 예약 웹툰");
    const ep1 = canvasToon?.episodes?.[0];
    const ep2 = canvasToon?.episodes?.[1];
    ok(
      "Canvas 합성 웹툰 2화(1화 즉시·2화 예약) 저장",
      !!canvasToon &&
        canvasToon.kind === "웹툰" &&
        !!canvasToon.coverImage &&
        ep1?.images?.length === 3 &&
        ep1?.images?.[0]?.startsWith("idb:") &&
        !ep1?.publishAt &&
        Number(ep2?.publishAt) > Date.now(),
      `ep1=${ep1?.images?.length}cuts, ep2.publishAt=${ep2?.publishAt}`,
    );
  });

  await step("예약 회차 독자 화면 숨김(상세·뷰어·내 서재) 및 스튜디오 즉시 공개 전환", async () => {
    const ep1 = canvasToon.episodes[0];
    const ep2 = canvasToon.episodes[1];

    // 1) 작품 상세(/work/?id=...)에서 1화만 보이고 2화(예약)는 숨겨져야 함
    await b.goto(`${BASE}/work/?id=${encodeURIComponent(canvasToon.id)}`);
    await b.waitFor("document.body.innerText.includes('캔버스 예약 웹툰')");
    const workText = await b.text();
    ok(
      "작품 상세에서 미래 예약 회차 숨김",
      workText.includes("1화 공개 회차") && !workText.includes("2화 미래 예약 회차") && workText.includes("총 1화"),
    );

    // 즐겨찾기 추가 후 내 서재(/library/)에서도 공개된 1화 기준으로만 표시되는지 확인
    await b.click("즐겨찾기");
    await b.goto(`${BASE}/library/`);
    await b.waitFor("document.body.innerText.includes('캔버스 예약 웹툰')");
    const libFavText = await b.evaluate("document.querySelector('[data-testid=library-favorites]')?.innerText || ''");
    ok("내 서재에서 공개 회차 수(1화)만 표시", libFavText.includes("1화") && !libFavText.includes("2화"));

    // 2) 1화 뷰어는 Canvas 합성 JPEG 컷 3장이 정상 렌더링 (3번째 컷은 lazy-loading이므로 스크롤하여 확인)
    await b.goto(`${BASE}/read/?n=${encodeURIComponent(canvasToon.id)}&e=${encodeURIComponent(ep1.id)}`);
    await b.sleep(1000);
    await b.evaluate("window.scrollTo(0, document.body.scrollHeight)");
    await b.waitFor(
      "[...document.images].filter(i => i.src.startsWith('blob:') && i.complete && i.naturalWidth === 720 && i.naturalHeight === 960).length === 3",
      10000,
    );
    const loadedCuts = await b.evaluate(
      "[...document.images].filter(i => i.src.startsWith('blob:') && i.complete && i.naturalWidth === 720 && i.naturalHeight === 960).length",
    );
    ok("Canvas 합성 720x960 컷 독자 뷰어 렌더링", loadedCuts === 3, `loadedCuts=${loadedCuts}`);

    // 3) 2화(미래 예약) 뷰어 직접 진입 시 차단 메시지 표시
    await b.goto(`${BASE}/read/?n=${encodeURIComponent(canvasToon.id)}&e=${encodeURIComponent(ep2.id)}`);
    await b.waitFor("!!document.querySelector('[data-testid=scheduled-blocked]')");
    ok("예약 회차 뷰어 직접 접근 차단", await has("아직 공개되지 않은 예약 회차예요"));

    // 4) 스튜디오 회차 관리에서는 예약 배지가 보이고 '즉시 공개'로 전환 가능
    await b.goto(`${BASE}/studio/`);
    await b.waitFor("document.body.innerText.includes('연재 중인 작품')");
    await rowClick("캔버스 예약 웹툰", "회차 관리");
    const hasBadge = await b.evaluate("!!document.querySelector('[data-testid=scheduled-badge]')");
    ok("스튜디오 회차 관리에 예약 배지 표시", hasBadge);

    await b.click("", "[data-testid=publish-now-btn]");
    await b.sleep(400);
    const updatedToon = (await published()).find((n) => n.id === canvasToon.id);
    ok("스튜디오 즉시 공개 전환 동작", !updatedToon.episodes[1].publishAt);

    await b.goto(`${BASE}/work/?id=${encodeURIComponent(canvasToon.id)}`);
    await b.waitFor("document.body.innerText.includes('2화 미래 예약 회차')");
    ok("즉시 공개 후 독자 화면에 2화 노출", await has("총 2화"));
  });

  await step("AI 실시간 SSE 스트리밍 미리보기 · 집필실 위키 자동 주입 · Gemini 프로바이더", async () => {
    await b.goto(`${BASE}/studio/`);
    await b.waitFor("document.body.innerText.includes('AI 연결')");

    // 집필실 서재에 위키 항목이 있는 소설을 넣고 연재
    const wikiLib = {
      novels: [
        {
          id: 77,
          title: "위키 연동 소설",
          description: "별빛 도서관 이야기",
          cover_hue: 4,
          episodes: [
            {
              id: 771,
              title: "1화 서고",
              kind: "Normal",
              status: "Completed",
              blocks: [{ id: 772, kind: "Describe", text: "해린이 서고 문을 열었다." }],
            },
          ],
          wiki: [
            { id: 773, title: "해린", category: "인물", content: "왼손에 별빛 문양을 지닌 사서", tags: ["주인공"] },
            { id: 774, title: "유리탑", category: "세계관", content: "자정에만 열리는 비밀 서고" },
          ],
        },
      ],
      next_id: 800,
    };
    await b.evaluate(`localStorage.setItem('novel_like_library', ${JSON.stringify(JSON.stringify(wikiLib))})`);
    await b.click("다시 읽기");
    await b.sleep(300);
    await b.click("연재하기", "li button");
    await b.sleep(400);

    // Gemini 프로바이더 선택 시 추천 모델 칩과 자유 입력 확인
    await b.fill("[data-testid=agent-provider]", "gemini");
    await b.sleep(200);
    const geminiChips = await b.evaluate("document.querySelector('[data-testid=agent-model-chips]')?.innerText || ''");
    ok("Gemini 프로바이더 및 추천 모델 칩 제공", geminiChips.includes("gemini-2.5-flash"));

    // OpenAI 호환 + SSE 엔드포인트(/sse/v1) + 모델 직접 입력 설정
    await b.fill("[data-testid=agent-provider]", "openai");
    await b.fill("input[placeholder^='https://api.openai.com']", `${ai.sseUrl}/v1`);
    await b.fill("[data-testid=agent-model-input]", "mock-sse-custom");

    // 위키 감지 건수 표시 확인
    const wikiNovel = (await published()).find((n) => n.title === "위키 연동 소설");
    await b.fill(
      "js:[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.textContent.includes('다음')))",
      wikiNovel.id,
    );
    await b.sleep(250);
    const wikiStatus = await b.evaluate("document.querySelector('[data-testid=agent-wiki-status]')?.innerText || ''");
    ok("스튜디오 AI 패널 집필실 위키 2건 감지 표시", wikiStatus.includes("설정 2건 감지"), wikiStatus);

    // 에이전트 실행 → SSE 실시간 스트리밍 미리보기 표시 및 위키 컨텍스트 주입 검증
    const reqStart = ai.requests.length;
    await b.click("에이전트로 1화 쓰기");
    await b.waitFor("!!document.querySelector('[data-testid=agent-stream-preview]')", 15000);
    const previewVisible = await b.evaluate(
      "(document.querySelector('[data-testid=agent-stream-preview]')?.innerText || '').length > 0",
    );
    await b.waitFor("document.body.innerText.includes('에이전트가 쓴 회차')", 20000);
    ok("AI 실시간 SSE 스트리밍 미리보기 표시", previewVisible);

    const newReqs = ai.requests.slice(reqStart);
    const streamed = newReqs.some((r) => r.stream === true && r.url.startsWith("/sse/"));
    const injectedWiki = newReqs.some(
      (r) => r.content.includes("[작품 설정·위키]") && r.content.includes("해린") && r.content.includes("별빛 문양"),
    );
    ok("SSE 스트리밍 요청 및 집필실 위키 프롬프트 자동 주입", streamed && injectedWiki, `reqs=${newReqs.length}`);
  });

  await step("내장 집필실(/writer/) 탭 간 동시 저장 충돌 방지 배너 및 쓰기 가드", async () => {
    await b.goto(`${BASE}/writer/`);
    await b.waitFor("!document.querySelector('#loading')", 15000);
    await b.sleep(800);

    // 하트비트 락 기록 확인
    const lock = await ls("mn_writer_lock");
    const activeIds = Object.keys(lock?.tabs || {});
    ok("집필실 열린 탭 하트비트(mn_writer_lock) 등록", activeIds.length >= 1, `tabs=${activeIds.length}`);

    // 다른 탭(스튜디오)에서 novel_like_library를 갱신하고 BroadcastChannel('mn_writer_sync')로 알린 상황 시뮬레이션
    const externalUpdated = {
      novels: [{ id: 901, title: "스튜디오에서 추가한 최신 작품", description: "", cover_hue: 1, episodes: [], wiki: [] }],
      next_id: 950,
    };
    await b.evaluate(`(() => {
      // 원시 setItem으로 외부 탭 쓰기를 시뮬레이션한 뒤 BroadcastChannel 알림 전송
      const ch = new BroadcastChannel('mn_writer_sync');
      ch.postMessage({ type: 'library-updated', source: 'studio', tabId: 'studio-other-tab', reason: 'md-import', updatedAt: Date.now() });
      ch.close();
    })()`);
    await b.sleep(300);

    // 충돌 알림 배너 표시 확인
    const bannerVisible = await b.evaluate(`(() => {
      const el = document.querySelector('[data-testid=writer-sync-banner]');
      return !!el && el.classList.contains('visible') && el.innerText.includes('다른 탭에서 서재가 변경되었습니다 — 새로고침하여 최신 서재 불러오기');
    })()`);
    ok("집필실 충돌 방지 알림 배너 표시", bannerVisible);

    // 최신 서재가 들어있는 상태에서 구버전 WASM 자동 저장(localStorage.setItem)이 덮어쓰지 못하도록 차단하는지 검증
    const guarded = await b.evaluate(`(() => {
      // 실제 외부 변경이 localStorage에 반영되어 있다고 가정하고(스튜디오가 이미 기록), 구버전 덮어쓰기 시도
      const latest = ${JSON.stringify(JSON.stringify(externalUpdated))};
      // 테스트를 위해 현재 상태 확인: stale=true이므로 localStorage.setItem('novel_like_library', staleVal)은 차단되어야 함
      const before = localStorage.getItem('novel_like_library');
      localStorage.setItem('novel_like_library', '{"novels":[{"id":1,"title":"구버전 덮어쓰기"}]}');
      const after = localStorage.getItem('novel_like_library');
      return { blocked: before === after && !after.includes('구버전 덮어쓰기'), state: window.__mnWriterSyncState };
    })()`);
    ok(
      "외부 변경 후 집필실 구버전 자동 덮어쓰기 차단",
      guarded?.blocked === true && (guarded?.state?.blockedWrites || 0) >= 1,
      JSON.stringify(guarded?.state),
    );

    // 스튜디오 측에서도 mn_writer_lock 기반 집필실 탭 열림 감지 안내 확인
    await b.goto(`${BASE}/studio/`);
    await b.waitFor("document.body.innerText.includes('집필실')");
    await b.evaluate(
      `localStorage.setItem('mn_writer_lock', JSON.stringify({ tabs: { 'writer-live': { updatedAt: Date.now(), page: 'writer' } } }))`,
    );
    await b.click("다시 읽기");
    await b.sleep(300);
    ok("스튜디오에서 열린 집필실 탭 감지 안내 표시", await b.evaluate("!!document.querySelector('[data-testid=writer-open-notice]')"));
  });

  await step("운영 정책(/policy/) 위키백과 외부 API 안내 반영 확인", async () => {
    await b.goto(`${BASE}/policy/`);
    await b.waitFor("document.body.innerText.includes('운영 정책')");
    ok("운영 정책에 위키백과 공개 API 안내 포함", (await has("위키백과")) && (await has("ko.wikipedia.org")));
  });

  console.log("console:", b.logs.filter((l) => !l.includes("deprecated")).slice(0, 15));
} catch (err) {
  fatalError = err;
  console.error("FATAL:", err);
} finally {
  ai?.close();
  srv?.close();
  if (b) await b.close();
  const fails = results.filter((r) => r[0] === "FAIL");
  console.log(`\n${results.length - fails.length}/${results.length} 통과`);
  if (fatalError || fails.length > 0 || results.length === 0) {
    process.exitCode = 1;
  }
}
