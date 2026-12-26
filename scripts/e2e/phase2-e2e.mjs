// 2단계 기능 통합 E2E: 제목 수정·웹툰 alt 보존·임시 초안·백업 v2·계정 격리·출판 번들·내 서재·19금 필터/게이트
// 사용법: node scripts/e2e/phase2-e2e.mjs [사이트 주소]
import fs from "node:fs";
import { join } from "node:path";
import { HIDDEN_WORKS, pickNovel } from "./catalog.mjs";
import { launch } from "./cdp.mjs";
import { OUT_DIR, signup, toonCut } from "./helpers.mjs";
import { serve } from "./serve.mjs";

const IMG = toonCut;
const ADULT_SEED = pickNovel({ adult: true });
const ADULT_SEED_ID = ADULT_SEED.id;
const ADULT_SEED_TITLE = ADULT_SEED.title;
const { id: NORMAL_SEED_ID, title: NORMAL_SEED_TITLE } = pickNovel();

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
let b = null;
let fatalError = null;

try {
  srv = process.argv[2] ? null : await serve(OUT_DIR);
  const BASE = (process.argv[2] || srv.url).replace(/\/$/, "");
  b = await launch();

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

  await signup(b, BASE, "phase2-a@example.com", "alpha2026", "작가알파");

  await step("작품 제목 수정 및 공백 제목 방지", async () => {
    await b.click("새 웹소설 시작");
    await b.fill("[data-testid=new-novel] input", "원래 작품 제목");
    await b.fill("[data-testid=new-novel] textarea", "소개 글");
    await b.click("작품 만들기");

    // 회차 1개 추가 (출판 번들 테스트용)
    await rowClick("원래 작품 제목", "회차 관리");
    await b.click("새 회차 쓰기", "[data-testid=episode-manager] button");
    await b.fill("[data-testid=episode-editor] input", "첫 화");
    await b.fill("[data-testid=episode-editor] textarea[aria-label='본문']", "첫 번째 문단입니다.\n\n두 번째 문단입니다.");
    await b.click("이 회차 연재하기", "[data-testid=episode-editor] button");
    await b.sleep(300);

    // 정보 고치기에서 제목 수정
    await rowClick("원래 작품 제목", "정보 고치기");
    await b.fill("[data-testid=edit-novel-title]", "   ");
    await b.sleep(200);
    let n = (await published()).find((x) => x.author === "작가알파");
    ok("공백만인 제목은 저장되지 않음", n?.title === "원래 작품 제목", `title=${n?.title}`);

    await b.fill("[data-testid=edit-novel-title]", "수정된 작품 제목");
    await b.sleep(200);
    n = (await published()).find((x) => x.author === "작가알파");
    ok("수정된 작품 제목 반영", n?.title === "수정된 작품 제목", `title=${n?.title}`);
  });

  await step("소설 회차 편집 임시 초안 자동 보관", async () => {
    await b.click("새 회차 쓰기", "[data-testid=episode-manager] button");
    await b.fill("[data-testid=episode-editor] input", "임시 회차 제목");
    await b.fill("[data-testid=episode-editor] textarea[aria-label='본문']", "저장 전 임시 초안 본문입니다.");
    await b.sleep(200);
    const hasDraft = await b.evaluate(
      "Object.keys(sessionStorage).some(k => k.startsWith('mn_ep_draft:') && sessionStorage.getItem(k).includes('저장 전 임시 초안'))",
    );
    ok("sessionStorage에 임시 초안 자동 보관", hasDraft);
    await b.click("취소", "[data-testid=episode-editor] button");
    await b.sleep(200);
  });

  await step("웹툰 회차 수정 시 컷 alt 보존 및 편집", async () => {
    await b.fill("input[placeholder='웹툰 제목']", "알트 테스트 웹툰");
    await b.fill("input[placeholder='회차 제목']", "1화");
    await b.setFiles("input[type=file][accept='image/*'][multiple]:not([webkitdirectory]):not([data-testid])", [IMG(1, 1), IMG(1, 2)]);
    await b.click("연재하기", "button.ml-auto");
    await b.waitFor("!!document.querySelector('ul.max-h-64 li')", 15000);

    await rowClick("알트 테스트 웹툰", "회차 관리");
    await b.click("고치기", "[data-testid=episode-manager] ol button");
    await b.fill("[aria-label='1번째 컷 설명']", "첫 컷 대사 설명");
    await b.fill("[aria-label='2번째 컷 설명']", "둘째 컷 장면 설명");
    await b.click("고친 내용 저장", "[data-testid=episode-editor] button");
    await b.sleep(400);

    // 다시 열어서 제목만 수정해도 기존 alt가 유지되는지 검증
    await b.click("고치기", "[data-testid=episode-manager] ol button");
    await b.fill("[data-testid=episode-editor] input", "1화 수정");
    await b.click("고친 내용 저장", "[data-testid=episode-editor] button");
    await b.sleep(400);

    const toon = (await published()).find((x) => x.title === "알트 테스트 웹툰");
    ok(
      "웹툰 컷 alt 보존 및 저장",
      JSON.stringify(toon?.episodes?.[0]?.alt) === JSON.stringify(["첫 컷 대사 설명", "둘째 컷 장면 설명"]),
      JSON.stringify(toon?.episodes?.[0]?.alt),
    );
  });

  await step("공개 출판 번들 내보내기", async () => {
    const dl = join(b.dir, "dl");
    const beforeFiles = new Set(fs.existsSync(dl) ? fs.readdirSync(dl) : []);
    await b.click("공개 출판 번들 내보내기", "[data-testid=export-publish-all]");
    await b.sleep(2000);
    const afterFiles = fs.existsSync(dl) ? fs.readdirSync(dl).filter((f) => !f.endsWith(".crdownload") && !beforeFiles.has(f)) : [];
    const bundleFile = afterFiles.length ? join(dl, afterFiles[0]) : null;
    const bundle = bundleFile ? JSON.parse(fs.readFileSync(bundleFile, "utf8")) : null;
    ok(
      "출판 번들 JSON 구조 및 파일 매핑",
      bundle?.app === "NovelsToonsPublishBundle" &&
        bundle?.version === 1 &&
        bundle?.works?.length === 2 &&
        Object.keys(bundle?.fileMap || {}).some((k) => k.startsWith("public/novels/")) &&
        Object.keys(bundle?.fileMap || {}).some((k) => k.startsWith("public/toons/")),
      bundleFile ? `works=${bundle?.works?.length}` : "no file",
    );
  });

  await step("계정별 AI 설정 격리 및 계정 전환 시 대상 동기화", async () => {
    // 작가알파 API 키 저장
    await b.fill("input[placeholder='sk-...']", "sk-alpha-only-secret");
    await b.sleep(300);

    // 로그아웃 후 작가베타 가입
    await b.click("로그아웃");
    await b.sleep(500);
    await signup(b, BASE, "phase2-b@example.com", "beta2026", "작가베타");

    const betaKey = await b.evaluate("document.querySelector(\"input[placeholder='sk-...']\")?.value || ''");
    ok("타 계정에 이전 계정 API 키 미노출", betaKey === "", `betaKey=${betaKey}`);

    const toonSelectVal = await b.evaluate("document.querySelector(\"[aria-label='웹툰 대상 작품']\")?.value || ''");
    ok("계정 전환 시 웹툰 대상 작품 목록 동기화", toonSelectVal === "__new__", `val=${toonSelectVal}`);
  });

  await step("내 서재(/library/) 이어 읽기·즐겨찾기·동의 거부 안내", async () => {
    // 일반 시드 작품 즐겨찾기 + 1화 읽기
    await b.goto(`${BASE}/novel/${NORMAL_SEED_ID}/`);
    await b.waitFor(`document.body.innerText.includes(${JSON.stringify(NORMAL_SEED_TITLE)})`);
    await b.click("즐겨찾기");
    await b.click("첫 회차 읽기");
    await b.waitFor("location.pathname.includes('/read')");
    await b.sleep(800);

    // 홈에 빠른 이어 읽기 표시 확인
    await b.goto(`${BASE}/`);
    await b.waitFor("!!document.querySelector('[data-testid=home-continue-reading]')");
    ok("홈 빠른 이어 읽기 진입점 표시", await has(NORMAL_SEED_TITLE));

    // 상단 내비게이션으로 내 서재 이동
    await b.click("내 서재", "header nav a");
    await b.waitFor("location.pathname.includes('/library')");
    await b.sleep(500);
    const hasContinue = await b.evaluate(
      `document.querySelector('[data-testid=library-continue]')?.innerText.includes(${JSON.stringify(NORMAL_SEED_TITLE)})`,
    );
    const hasFav = await b.evaluate(
      `document.querySelector('[data-testid=library-favorites]')?.innerText.includes(${JSON.stringify(NORMAL_SEED_TITLE)})`,
    );
    ok("내 서재 이어 읽기 및 즐겨찾기 표시", hasContinue && hasFav);

    // 개별 이어 읽기 기록 지우기 + 즐겨찾기 해제
    await b.click("기록 지우기", "[data-testid=library-continue] button");
    await b.sleep(300);
    ok("개별 이어 읽기 기록 삭제", !(await b.evaluate("!!document.querySelector('[data-testid=continue-item]')")));

    await b.click("해제", "[data-testid=library-favorites] button");
    await b.sleep(300);
    ok("즐겨찾기 해제", !(await b.evaluate("!!document.querySelector('[data-testid=favorite-item]')")));

    // 저장 동의 거부 시 안내 + /policy/ 링크
    await b.evaluate("localStorage.setItem('mn_cookie_consent', 'declined'); dispatchEvent(new CustomEvent('mn-store-change', { detail: 'mn_cookie_consent' }))");
    await b.sleep(300);
    ok(
      "동의 거부 시 안내 및 /policy/ 링크",
      await b.evaluate("!!document.querySelector('[data-testid=library-consent-declined] a[href*=\"/policy/\"]')"),
    );
    await b.evaluate("localStorage.setItem('mn_cookie_consent', 'accepted'); dispatchEvent(new CustomEvent('mn-store-change', { detail: 'mn_cookie_consent' }))");
  });

  await step("내려간 옛 작품·비공개 작품을 보관하던 독자", async () => {
    const goneIds = ["4a64223d-7066-4226-ae8b-58f1dbd689fc", "toon-cat-night", ...HIDDEN_WORKS.map((n) => n.id)];
    const errorsBefore = b.logs.filter((l) => l.startsWith("EXC")).length;
    await b.evaluate(`(() => {
      const ids = ${JSON.stringify(goneIds)};
      localStorage.setItem('mn_favorites', JSON.stringify(ids));
      localStorage.setItem('mn_last_read', JSON.stringify(Object.fromEntries(ids.map((id) => [id, id + '-ep1']))));
    })()`);
    await b.goto(`${BASE}/library/`);
    await b.waitFor("!!document.querySelector('[data-testid=library-favorites]')");
    ok("내 서재: 사라진 작품은 건너뛰고 빈 상태 표시", !(await b.evaluate("!!document.querySelector('[data-testid=continue-item],[data-testid=favorite-item]')")));
    await b.goto(`${BASE}/`);
    await b.waitFor("!!document.querySelector('[data-testid=home-tabs]')");
    ok("홈: 사라진 작품의 이어 읽기 숨김", !(await b.evaluate("!!document.querySelector('[data-testid=home-continue-reading]')")));
    for (const id of goneIds) {
      await b.goto(`${BASE}/read/?n=${id}&e=${id}-ep1`);
      await b.waitFor("!!document.querySelector('[data-testid=episode-missing]')");
    }
    ok("뷰어: 옛 이어 읽기 주소는 안내 화면", await has("내려간 작품"));
    const gone = await fetch(`${BASE}/novel/${goneIds[0]}/`);
    ok("작품 상세: 옛 주소는 404 안내", gone.status === 404);
    ok("화면 오류 없음", b.logs.filter((l) => l.startsWith("EXC")).length === errorsBefore);
    await b.evaluate("localStorage.removeItem('mn_favorites'); localStorage.removeItem('mn_last_read')");
  });

  await step("19금 필터 토글(홈·검색·내 서재) 및 열람 확인 게이트", async () => {
    await b.evaluate("sessionStorage.removeItem('mn_adult_verified')");
    await b.goto(`${BASE}/`);
    await b.waitFor("!!document.querySelector('[data-testid=toggle-hide-adult]')");

    // 19금 필터 켜고 검색 모달에서 성인 작품이 숨겨지는지 확인
    await b.click("", "[data-testid=toggle-hide-adult]");
    await b.sleep(300);
    ok("홈 19금 숨김 토글 활성화", (await ls("mn_prefs"))?.hideAdult === true);

    await b.click("제목, 작가를 입력하세요.");
    await b.fill("[role=dialog] input[placeholder*='작품 제목']", ADULT_SEED_TITLE);
    await b.sleep(300);
    // 검색어가 안내 문구에 그대로 되풀이되므로 화면 전체가 아니라 결과 목록에서 찾는다
    const adultInResults = () =>
      b.evaluate(`[...document.querySelectorAll('[data-testid=search-result-item]')].some((x) => x.innerText.includes(${JSON.stringify(ADULT_SEED_TITLE)}))`);
    ok("검색 모달 19금 작품 숨김 적용", !(await adultInResults()));

    // 검색 모달에서 19금 숨김 해제 시 다시 나타남
    await b.click("", "[data-testid=search-hide-adult]");
    await b.sleep(300);
    ok("검색 모달 19금 숨김 해제 시 표시", await adultInResults());

    // 성인 작품 상세 진입 시 열람 확인 게이트 표시 + 회차 목록/읽기 링크 가림
    await b.goto(`${BASE}/novel/${ADULT_SEED_ID}/`);
    await b.waitFor("!!document.querySelector('[data-testid=adult-gate]')");
    const hasEpisodeLinks = await b.evaluate("!!document.querySelector('a[href*=\"/read/\"]')");
    ok("작품 상세 19금 열람 확인 모달 표시", (await has("성인 콘텐츠 열람 확인")) && !hasEpisodeLinks, `hasEpisodeLinks=${hasEpisodeLinks}`);

    // 돌아가기 버튼으로 홈 이동
    await b.click("", "[data-testid=adult-gate-cancel]");
    await b.waitFor("location.pathname === '/'");
    ok("게이트 돌아가기 버튼 동작", true);

    // /read/ 직접 진입 시에도 게이트 표시 후 19세 이상 확인으로 잠금 해제
    await b.goto(`${BASE}/read/?n=${encodeURIComponent(ADULT_SEED_ID)}&e=${encodeURIComponent(ADULT_SEED.episodes[0].id)}`);
    await b.waitFor("!!document.querySelector('[data-testid=adult-gate]')");
    ok("뷰어 직접 진입 시 19금 게이트 차단", await has("성인 콘텐츠 열람 확인"));

    await b.click("", "[data-testid=adult-gate-confirm]");
    await b.sleep(600);
    const verified = await b.evaluate("sessionStorage.getItem('mn_adult_verified') === '1'");
    const unlocked = !(await b.evaluate("!!document.querySelector('[data-testid=adult-gate]')"));
    ok("19세 이상 확인 후 세션 유지 및 본문 열람 허용", verified && unlocked);
  });

  console.log("console:", b.logs.filter((l) => !l.includes("deprecated")).slice(0, 15));
} catch (err) {
  fatalError = err;
  console.error("FATAL:", err);
} finally {
  srv?.close();
  if (b) await b.close();
  const fails = results.filter((r) => r[0] === "FAIL");
  console.log(`\n${results.length - fails.length}/${results.length} 통과`);
  if (fatalError || fails.length > 0 || results.length === 0) {
    process.exitCode = 1;
  }
}
