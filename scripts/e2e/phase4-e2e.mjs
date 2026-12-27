// 4단계 기능 통합 E2E:
// - 뷰어(/read/): 키보드 방향키 회차 이동, 상단 독서 진행률 바, 스크롤 위치 저장/복원, 회차 목차 드로어(Escape 닫기/점프),
//   독서 맞춤 설정(테마/줄간격/본문 폭), 세션 중복 조회수 방지
// - 홈/검색/배지: 전체 장르 필터(미스터리/게임 등) 및 단편 명시 속성, Cmd+K 및 `/` 검색 단축키, 줄거리 검색 스니펫,
//   방향키+Enter 즉시 이동, Cover TypeBadges 집필실 배지 기준(draftId != null)
// - SEO & 접근성: out/robots.txt, out/sitemap.xml(카탈로그 전체 작품 포함), 작품 상세 OG/Twitter/description/canonical,
//   전 라우트 단일 <h1> 및 header h1 제거 확인
// - 집필실(/writer/): 친절한 WASM 로딩 오버레이 및 자동 숨김 확인
// 사용법: node scripts/e2e/phase4-e2e.mjs [사이트 주소]
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { HIDDEN_WORKS, SEED_NOVELS, pickNovel } from "./catalog.mjs";
import { launch } from "./cdp.mjs";
import { OUT_DIR } from "./helpers.mjs";
import { isSceneBreak } from "../../src/lib/scene.mjs";
import { serve } from "./serve.mjs";

const SEED_NOVEL = pickNovel({ minEpisodes: 3 });
const SEED_NOVEL_ID = SEED_NOVEL.id;
const [SEED_EP1_ID, SEED_EP2_ID, SEED_EP3_ID] = SEED_NOVEL.episodes.map((e) => e.id);
const MYSTERY_NOVEL = pickNovel({ genre: "미스터리" });
// 제목·작가·장르에는 없고 줄거리에만 있는 구절로 줄거리 검색을 시험한다
const SYNOPSIS_PHRASE = SEED_NOVEL.synopsis.split(/[.!?]\s+/)[1].slice(0, 12).trim();
const SITE_URL = "https://crisious.github.io/novels_toons";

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

  const dispatchKey = (key, opts = {}) =>
    b.evaluate(`(() => {
      const target = document.activeElement || window;
      const ev = new KeyboardEvent('keydown', { key: ${JSON.stringify(key)}, bubbles: true, cancelable: true, ...${JSON.stringify(opts)} });
      target.dispatchEvent(ev);
      return true;
    })()`);

  await step("SEO 정적 파일(out/robots.txt · out/sitemap.xml) 및 HTTP 응답 검증", async () => {
    const allSeedIds = SEED_NOVELS.map((n) => n.id);

    const robotsFile = join(OUT_DIR, "robots.txt");
    const sitemapFile = join(OUT_DIR, "sitemap.xml");
    ok("out/robots.txt 및 out/sitemap.xml 파일 존재", existsSync(robotsFile) && existsSync(sitemapFile));

    const robotsRes = await fetch(`${BASE}/robots.txt`);
    const robotsText = await robotsRes.text();
    ok(
      "robots.txt HTTP 200 및 정식 Sitemap URL 포함",
      robotsRes.status === 200 && robotsText.includes(`Sitemap: ${SITE_URL}/sitemap.xml`),
      `status=${robotsRes.status}`,
    );

    const sitemapRes = await fetch(`${BASE}/sitemap.xml`);
    const sitemapText = await sitemapRes.text();
    const allSeedIncluded = allSeedIds.every((id) => sitemapText.includes(`<loc>${SITE_URL}/novel/${id}/</loc>`));
    const staticIncluded = ["/", "/library/", "/studio/", "/spell/", "/writer/", "/login/", "/policy/"].every((p) =>
      sitemapText.includes(`<loc>${SITE_URL}${p}</loc>`),
    );
    ok(
      "sitemap.xml HTTP 200 및 정적 경로 + 카탈로그 작품 URL 전부 포함",
      sitemapRes.status === 200 && allSeedIds.length > 0 && allSeedIncluded && staticIncluded,
      `seeds=${allSeedIds.length}`,
    );
    ok("sitemap.xml에 비공개 작품 없음", HIDDEN_WORKS.every((n) => !sitemapText.includes(n.id)));
  });

  await step("작품 상세 OG/Twitter/Canonical/Description 메타 태그 및 전 라우트 단일 <h1> 검증", async () => {
    await b.goto(`${BASE}/novel/${SEED_NOVEL_ID}/`);
    await b.waitFor("document.querySelectorAll('h1').length === 1");
    const meta = await b.evaluate(`(() => {
      const get = (sel, attr = 'content') => document.querySelector(sel)?.getAttribute(attr) || '';
      return {
        description: get('meta[name="description"]'),
        ogTitle: get('meta[property="og:title"]'),
        ogDesc: get('meta[property="og:description"]'),
        ogImage: get('meta[property="og:image"]'),
        twitterCard: get('meta[name="twitter:card"]'),
        canonical: get('link[rel="canonical"]', 'href'),
      };
    })()`);
    ok(
      "작품 상세 SEO 메타 태그(description · og:title · og:image · twitter · canonical)",
      meta.description.includes(SEED_NOVEL.author) &&
        meta.ogTitle.includes(SEED_NOVEL.title) &&
        meta.ogImage === `${SITE_URL}/og/${SEED_NOVEL_ID}.jpg` &&
        existsSync(join(OUT_DIR, "og", `${SEED_NOVEL_ID}.jpg`)) &&
        meta.twitterCard === "summary_large_image" &&
        meta.canonical === `${SITE_URL}/novel/${SEED_NOVEL_ID}/`,
      JSON.stringify(meta),
    );

    const routes = [
      "/",
      `/novel/${SEED_NOVEL_ID}/`,
      `/read/?n=${SEED_NOVEL_ID}&e=${SEED_EP1_ID}`,
      "/library/",
      "/spell/",
      "/login/",
      "/policy/",
      "/studio/",
    ];
    const h1Report = [];
    for (const r of routes) {
      await b.goto(`${BASE}${r}`);
      await b.sleep(350);
      const info = await b.evaluate(`({
        route: ${JSON.stringify(r)},
        totalH1: document.querySelectorAll('h1').length,
        siteHeaderH1: document.querySelectorAll('body > header h1').length,
      })`);
      h1Report.push(info);
    }
    const allSingleH1 = h1Report.every((x) => x.totalH1 === 1 && x.siteHeaderH1 === 0);
    ok("전 라우트 단일 <h1> 및 사이트 header h1 제거", allSingleH1, JSON.stringify(h1Report));
  });

  await step("뷰어(/read/) 독서 경험: 진행률 바 · 스크롤 복원 · 방향키 이동 · 목차 드로어 · 맞춤 설정 · 세션 중복 조회수 방지", async () => {
    await b.goto(`${BASE}/`);
    await b.evaluate("localStorage.clear(); sessionStorage.clear();");

    await b.goto(`${BASE}/read/?n=${SEED_NOVEL_ID}&e=${SEED_EP1_ID}`);
    await b.waitFor("!!document.querySelector('[data-testid=reader-progress]') && document.querySelectorAll('.reader-body p').length > 3", 10000);
    await b.sleep(400);

    // 1) 세션 중복 조회수 방지: 최초 1회 증가, 새로고침 시 유지
    const viewsAfterFirst = await b.evaluate("JSON.parse(localStorage.getItem('mn_views') || '{}')");
    await b.goto(`${BASE}/read/?n=${SEED_NOVEL_ID}&e=${SEED_EP1_ID}`);
    await b.waitFor("document.querySelectorAll('.reader-body p').length > 3", 10000);
    await b.sleep(400);
    const viewsAfterReload = await b.evaluate("JSON.parse(localStorage.getItem('mn_views') || '{}')");
    ok(
      "동일 세션 새로고침 시 조회수 중복 증가 방지",
      viewsAfterFirst[SEED_NOVEL_ID] === 1 &&
        viewsAfterFirst[SEED_EP1_ID] === 1 &&
        viewsAfterReload[SEED_NOVEL_ID] === 1 &&
        viewsAfterReload[SEED_EP1_ID] === 1,
      JSON.stringify({ first: viewsAfterFirst, reload: viewsAfterReload }),
    );

    // 2) 상단 독서 진행률 바 및 스크롤 위치 저장·복원
    await b.evaluate("window.scrollTo(0, 650); window.dispatchEvent(new Event('scroll'));");
    await b.sleep(450);
    const progressVal = await b.evaluate("Number(document.querySelector('[data-testid=reader-progress]')?.getAttribute('aria-valuenow') || 0)");
    const savedScroll = await b.evaluate(
      `JSON.parse(localStorage.getItem('mn_read_scroll') || '{}')[${JSON.stringify(`${SEED_NOVEL_ID}:${SEED_EP1_ID}`)}] || 0`,
    );
    ok("독서 진행률 바 갱신 및 회차 스크롤 위치 저장", progressVal > 0 && savedScroll >= 500, `progress=${progressVal}, saved=${savedScroll}`);

    // 새로고침 후 저장된 스크롤 위치로 복원
    await b.goto(`${BASE}/read/?n=${SEED_NOVEL_ID}&e=${SEED_EP1_ID}`);
    await b.waitFor("document.querySelectorAll('.reader-body p').length > 3", 10000);
    await b.sleep(500);
    const restoredY = await b.evaluate("Math.round(window.scrollY)");
    ok("동일 회차 재진입 시 마지막 스크롤 위치 복원", restoredY >= 500, `restoredY=${restoredY}`);

    // 3) 키보드 ArrowRight로 2화 이동 (이동 시 최상단 시작) -> ArrowLeft로 1화 복귀
    await dispatchKey("ArrowRight");
    await b.waitFor(`location.search.includes(${JSON.stringify(SEED_EP2_ID)})`, 5000);
    await b.waitFor("document.querySelectorAll('.reader-body p').length > 3", 10000);
    await b.sleep(400);
    const yAfterNext = await b.evaluate("Math.round(window.scrollY)");
    ok("ArrowRight 다음 화 이동 및 최상단 시작", yAfterNext <= 5, `scrollY=${yAfterNext}`);

    await dispatchKey("ArrowLeft");
    await b.waitFor(`location.search.includes(${JSON.stringify(SEED_EP1_ID)})`, 5000);
    await b.sleep(300);
    ok("ArrowLeft 이전 화 복귀", true);

    // 4) 회차 목차 드로어 열기 -> 현재 회차 강조 -> Escape 닫기 -> 다시 열어 3화로 점프
    await b.click("", "[data-testid=reader-toc-btn]");
    await b.waitFor("!!document.querySelector('[data-testid=reader-toc-drawer]')");
    const ep1Active = await b.evaluate(
      "document.querySelector('[data-testid=toc-ep-1]')?.getAttribute('aria-current') === 'page'",
    );
    ok("목차 드로어 열기 및 현재 회차 강조", ep1Active);

    await dispatchKey("Escape");
    await b.waitFor("!document.querySelector('[data-testid=reader-toc-drawer]')");
    ok("Escape 키로 목차 드로어 닫기", true);

    await b.click("", "[data-testid=reader-toc-bottom-btn]");
    await b.waitFor("!!document.querySelector('[data-testid=reader-toc-drawer]')");
    await b.click("", "[data-testid=toc-ep-3]");
    await b.waitFor(`location.search.includes(${JSON.stringify(SEED_EP3_ID)}) && !document.querySelector('[data-testid=reader-toc-drawer]')`, 5000);
    ok("목차 드로어에서 원하는 회차(3화) 즉시 점프", true);

    // 5) 독서 맞춤 설정(세피아/야간 테마, 줄간격, 본문 폭) 저장 및 DOM 반영
    await b.click("", "[data-testid=reader-settings-btn]");
    await b.waitFor("!!document.querySelector('[data-testid=reader-settings-panel]')");
    await b.click("", "[data-testid=reader-theme-sepia]");
    await b.click("", "[data-testid=reader-lh-relaxed]");
    await b.click("", "[data-testid=reader-width-narrow]");
    await b.sleep(250);
    const readerAttrs = await b.evaluate(`(() => {
      const m = document.querySelector('main');
      const p = JSON.parse(localStorage.getItem('mn_prefs') || '{}');
      return {
        theme: m?.getAttribute('data-reader-theme'),
        lh: m?.getAttribute('data-reader-line-height'),
        width: m?.getAttribute('data-reader-width'),
        prefs: p,
      };
    })()`);
    ok(
      "독서 맞춤 설정(세피아 테마 · 줄간격 · 본문 폭) 연동",
      readerAttrs.theme === "sepia" &&
        readerAttrs.lh === "relaxed" &&
        readerAttrs.width === "narrow" &&
        readerAttrs.prefs.readerTheme === "sepia",
      JSON.stringify(readerAttrs),
    );

    await b.click("", "[data-testid=reader-theme-night]");
    await b.sleep(150);
    ok(
      "차분한 야간 테마 전환",
      (await b.evaluate("document.querySelector('main')?.getAttribute('data-reader-theme')")) === "night",
    );
  });

  await step("공개 소설 전편: 첫 화·마지막 화 본문 · 장면 구분 · 이전/다음 · 끝 안내 · 성인 확인 (모바일·데스크톱)", async () => {
    const novels = SEED_NOVELS.filter((n) => n.kind !== "웹툰");
    const problems = [];
    for (const width of [390, 1280]) {
      await b.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 600 });
      for (const n of novels) {
        const last = n.episodes.length - 1;
        for (const idx of [0, last]) {
          const ep = n.episodes[idx];
          const at = `${n.id} ${ep.no}화 ${width}px`;
          const bad = (cond, what) => cond || problems.push(`${at}: ${what}`);
          await b.evaluate("sessionStorage.clear()");
          await b.goto(`${BASE}/read/?n=${n.id}&e=${ep.id}`);
          if (n.adult) {
            await b.waitFor("!!document.querySelector('[data-testid=adult-gate]')", 10000);
            await b.sleep(500);
            bad(await b.evaluate("!document.querySelector('.reader-body') && !performance.getEntriesByType('resource').some((r) => r.name.includes('/novels/'))"), "성인 확인 전에 본문이 나오거나 내려받음");
            bad(!(await b.evaluate(`(localStorage.getItem('mn_views') || '').includes(${JSON.stringify(ep.id)})`)) || width !== 390, "성인 확인 전에 조회수가 올라감");
            await b.click("", "[data-testid=adult-gate-confirm]");
          }
          await b.waitFor("document.querySelectorAll('.reader-body p').length > 3", 10000);
          const body = JSON.parse(readFileSync(join(OUT_DIR, "novels", n.id, `${ep.no}.json`), "utf8"));
          const breaks = body.paragraphs.filter(isSceneBreak).length;
          const got = await b.evaluate(`(() => {
            const nav = document.querySelector('nav[aria-label="이전·다음 회차 이동"]').innerText;
            return {
              title: document.querySelector('h1').innerText,
              paragraphs: [...document.querySelectorAll('.reader-body p')].map((p) => p.textContent),
              breaks: document.querySelectorAll('.reader-body [role=separator]').length,
              prev: nav.includes('이전 화'), next: nav.includes('다음 화'),
              ongoing: nav.includes('연재 중'), done: document.querySelector('article').innerText.includes('— 완 결 —'),
              overflow: document.documentElement.scrollWidth > innerWidth,
            };
          })()`);
          bad(got.title === ep.title, `제목 ${got.title}`);
          bad(JSON.stringify(got.paragraphs) === JSON.stringify(body.paragraphs.filter((p) => !isSceneBreak(p))), "문단이 본문 파일과 다름");
          bad(breaks > 0 && got.breaks === breaks, `장면 구분 ${got.breaks}/${breaks}`);
          bad(got.prev === idx > 0 && got.next === idx < last, "이전·다음 버튼");
          bad(got.done === (idx === last && n.completed) && got.ongoing === (idx === last && !n.completed), "끝 안내");
          bad(!got.overflow, "가로로 넘침");
          if (idx === 0) {
            await b.click("다음 화");
            await b.waitFor(`location.search.includes(${JSON.stringify(n.episodes[1].id)}) && document.querySelector('h1')?.innerText === ${JSON.stringify(n.episodes[1].title)}`, 5000);
            await b.click("이전 화");
            await b.waitFor(`document.querySelector('h1')?.innerText === ${JSON.stringify(ep.title)}`, 5000);
          }
        }
      }
    }
    await b.send("Emulation.clearDeviceMetricsOverride");
    ok(`소설 ${novels.length}편의 첫 화·마지막 화를 두 폭에서 확인`, novels.length > 0 && problems.length === 0, problems.join(" / "));
  });

  await step("모바일 390px·360px 뷰어·상단 헤더·오버레이·쿠키 배너 레이아웃 회귀 검증", async () => {
    const targetNovel = SEED_NOVELS.find((n) => n.kind !== "웹툰" && !n.adult && n.episodes.length >= 2) || SEED_NOVEL;
    const targetEp = targetNovel.episodes[targetNovel.episodes.length - 1];
    const issues = [];
    for (const vp of [
      { width: 390, height: 844, minTitleWidth: 180 },
      { width: 360, height: 800, minTitleWidth: 150 },
    ]) {
      await b.send("Emulation.setDeviceMetricsOverride", {
        width: vp.width,
        height: vp.height,
        deviceScaleFactor: 2,
        mobile: true,
      });
      await b.goto(`${BASE}/`);
      await b.evaluate("localStorage.clear(); sessionStorage.clear();");
      await b.goto(`${BASE}/read/?n=${targetNovel.id}&e=${targetEp.id}`);
      await b.waitFor("document.querySelectorAll('.reader-body p').length > 3 && !!document.querySelector('[data-testid=cookie-banner]')", 10000);
      await b.sleep(350);

      // 최대 글자 크기(26px)까지 확대 후 보기 설정 패널 열기
      for (let i = 0; i < 10; i++) {
        await b.evaluate("document.querySelector('button[aria-label=\"글자 크게\"]')?.click()");
      }
      await b.click("", "[data-testid=reader-settings-btn]");
      await b.waitFor("!!document.querySelector('[data-testid=reader-settings-panel]')");
      await b.sleep(200);

      const topCheck = await b.evaluate(`(() => {
        const vw = window.innerWidth;
        const doc = document.documentElement;
        const nav = document.querySelector('body > header nav');
        const navRect = nav?.getBoundingClientRect();
        const clippedNav = nav ? [...nav.querySelectorAll('a')].filter((a) => a.getBoundingClientRect().right > navRect.right + 0.5).map((a) => a.textContent.trim()) : [];
        const titleBox = document.querySelector('[data-testid=reader-toolbar-title]');
        const toolbarBtns = [...document.querySelectorAll('[data-testid=reader-toc-btn], [data-testid=reader-toolbar-controls] button')];
        const toolbarOverflow = toolbarBtns.some((btn) => btn.getBoundingClientRect().right > vw + 0.5);
        let toolbarOverlap = false;
        for (let i = 0; i < toolbarBtns.length; i++) {
          const a = toolbarBtns[i].getBoundingClientRect();
          for (let j = i + 1; j < toolbarBtns.length; j++) {
            const c = toolbarBtns[j].getBoundingClientRect();
            if (a.left < c.right - 0.5 && a.right > c.left + 0.5 && a.top < c.bottom - 0.5 && a.bottom > c.top + 0.5) toolbarOverlap = true;
          }
        }
        const settings = document.querySelector('[data-testid=reader-settings-panel]');
        const settingsOverflow = settings ? settings.scrollWidth > settings.clientWidth + 1 || [...settings.querySelectorAll('button')].some((btn) => btn.getBoundingClientRect().right > vw + 0.5) : true;
        const bodyOverflow = [...document.querySelectorAll('.reader-body p, .reader-body [role=separator], article aside')].some(
          (el) => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > vw + 0.5,
        );
        return {
          pageOverflow: doc.scrollWidth > doc.clientWidth,
          navScrollOverflow: nav ? nav.scrollWidth > nav.clientWidth + 1 : true,
          clippedNav,
          titleWidth: titleBox ? Math.round(titleBox.getBoundingClientRect().width) : 0,
          toolbarOverflow,
          toolbarOverlap,
          settingsOverflow,
          bodyOverflow,
          fontSize: getComputedStyle(document.querySelector('.reader-body')).fontSize,
        };
      })()`);

      if (topCheck.pageOverflow) issues.push(`${vp.width}px 페이지 가로 넘침`);
      if (topCheck.navScrollOverflow || topCheck.clippedNav.length > 0) issues.push(`${vp.width}px 헤더 메뉴 잘림(${topCheck.clippedNav.join(",")})`);
      if (topCheck.titleWidth < vp.minTitleWidth) issues.push(`${vp.width}px 툴바 제목 폭 과소(${topCheck.titleWidth}px)`);
      if (topCheck.toolbarOverflow || topCheck.toolbarOverlap) issues.push(`${vp.width}px 툴바 버튼 이탈/겹침`);
      if (topCheck.settingsOverflow) issues.push(`${vp.width}px 보기 설정 패널 넘침`);
      if (topCheck.bodyOverflow || topCheck.fontSize !== "26px") issues.push(`${vp.width}px 최대 글자 본문 이상(${topCheck.fontSize})`);

      await b.click("", "[data-testid=reader-settings-btn]");
      await b.sleep(150);

      // 목차 드로어 확인
      await b.click("", "[data-testid=reader-toc-btn]");
      await b.waitFor("!!document.querySelector('[data-testid=reader-toc-drawer]')");
      const tocOk = await b.evaluate(`(() => {
        const vw = window.innerWidth;
        const d = document.querySelector('[data-testid=reader-toc-drawer]');
        const close = document.querySelector('[data-testid=reader-toc-close]');
        return d && close && d.getBoundingClientRect().right <= vw + 0.5 && close.getBoundingClientRect().right <= vw + 0.5;
      })()`);
      if (!tocOk) issues.push(`${vp.width}px 목차 드로어/닫기 버튼 이탈`);
      await b.click("", "[data-testid=reader-toc-close]");
      await b.sleep(150);

      // 최하단 스크롤 시 쿠키 배너가 하단 회차 이동 버튼·푸터 링크를 가리지 않는지 확인
      await b.evaluate("window.scrollTo(0, document.documentElement.scrollHeight)");
      await b.sleep(300);
      const bottomCheck = await b.evaluate(`(() => {
        const vw = window.innerWidth;
        const banner = document.querySelector('[data-testid=cookie-banner]');
        const nav = document.querySelector('nav[aria-label="이전·다음 회차 이동"]');
        const footerContent = document.querySelector('footer > div');
        if (!banner || !nav || !footerContent) return { missing: true };
        const br = banner.getBoundingClientRect();
        const nr = nav.getBoundingClientRect();
        const fr = footerContent.getBoundingClientRect();
        const overlap = (a, b) => Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
        return {
          bannerOverflow: br.left < -0.5 || br.right > vw + 0.5,
          overlapNav: Math.round(overlap(br, nr)),
          overlapFooter: Math.round(overlap(br, fr)),
        };
      })()`);
      if (bottomCheck.missing || bottomCheck.bannerOverflow || bottomCheck.overlapNav > 0 || bottomCheck.overlapFooter > 0) {
        issues.push(`${vp.width}px 쿠키 배너 하단 가림(${JSON.stringify(bottomCheck)})`);
      }

      // 배너 닫으면 여백 변수 해제 확인
      await b.click("좋아요! 냠냠", "[data-testid=cookie-banner] button");
      await b.sleep(200);
      const spaceCleared = await b.evaluate("!document.documentElement.style.getPropertyValue('--cookie-banner-space')");
      if (!spaceCleared) issues.push(`${vp.width}px 쿠키 배너 닫힌 뒤 여백 미해제`);
    }
    await b.send("Emulation.clearDeviceMetricsOverride");
    ok("모바일 390px·360px 뷰어·헤더·오버레이·쿠키 배너 레이아웃 이상 없음", issues.length === 0, issues.join(" / "));
  });

  await step("홈 전체 장르 필터 · 단편 속성 · Cmd+K 및 `/` 검색 단축키 · 줄거리 검색 · 방향키 이동 · 배지 통일", async () => {
    await b.goto(`${BASE}/`);
    await b.waitFor("!!document.querySelector('[data-testid=home-tabs]')");

    // 1) 기존 누락 장르(미스터리·라이트노벨·게임·스포츠·대체역사) 탭 존재 및 필터링
    const missingGenreTabs = await b.evaluate(`['미스터리','라이트노벨','게임','스포츠','대체역사'].every(g => !!document.querySelector('[data-testid="home-tab-' + g + '"]'))`);
    ok("홈 전체 장르 탭(미스터리·라이트노벨·게임·스포츠·대체역사) 제공", missingGenreTabs);

    await b.click("", "[data-testid='home-tab-미스터리']");
    await b.waitFor("location.search.includes('%EB%AF%B8%EC%8A%A4%ED%84%B0%EB%A6%AC') || location.search.includes('미스터리')");
    await b.sleep(300);
    const mysteryText = await b.evaluate("document.querySelector('[data-testid=home-filtered-grid]')?.innerText || ''");
    ok("미스터리 장르 필터 결과 표시", mysteryText.includes(MYSTERY_NOVEL.title));

    // 비공개 작품은 홈 어디에도 없고, 빈 웹툰 탭은 안내를 보여 준다
    await b.click("", "[data-testid=home-tab-웹툰]");
    await b.sleep(300);
    const toonTab = await b.evaluate("({ empty: !!document.querySelector('[data-testid=home-empty-tab]'), cards: document.querySelectorAll('[data-testid=home-filtered-grid] li').length })");
    const publicToons = SEED_NOVELS.filter((n) => n.kind === "웹툰").length;
    ok("웹툰 탭: 공개 작품 수와 일치하고 비었으면 준비 안내", toonTab.cards === publicToons && toonTab.empty === (publicToons === 0), JSON.stringify(toonTab));
    await b.goto(`${BASE}/`);
    const homeText = await b.text();
    const hiddenPages = HIDDEN_WORKS.filter((n) => existsSync(join(OUT_DIR, "novel", n.id)));
    ok("비공개 작품은 홈·정적 상세 경로에서 제외", HIDDEN_WORKS.every((n) => !homeText.includes(n.title)) && hiddenPages.length === 0);

    // 근거 없는 순위 표시가 없고, 같은 작품 목록이 여러 줄로 반복되지 않으며, 조회수 0은 숨긴다
    await b.evaluate("localStorage.removeItem('mn_views'); localStorage.removeItem('mn_last_read')");
    await b.goto(`${BASE}/`);
    await b.waitFor("!!document.querySelector('[data-testid=home-recommended]')");
    // 작품 제목·줄거리에 나오는 말(이야기 속 '랭킹판' 등)은 사이트의 순위 표시가 아니므로 그 문장만 빼고 본다
    const flat = (t) => t.replace(/\s+/g, " ").trim();
    const uiText = SEED_NOVELS.flatMap((n) => [n.synopsis, n.title]).reduce((t, own) => t.replaceAll(flat(own), " "), flat(await b.text()));
    const rankWords = uiText.match(/랭킹|TOP ?10|인기|지금 ?핫|순위|\bUP\b/g) || [];
    ok("홈에 근거 없는 순위·인기 표시 없음", rankWords.length === 0, rankWords.join(", "));
    const repeats = await b.evaluate(`(() => {
      const seen = {};
      for (const a of document.querySelectorAll('main ul a[href*="/novel/"]')) seen[a.getAttribute('href')] = (seen[a.getAttribute('href')] || 0) + 1;
      return Object.values(seen);
    })()`);
    ok("홈 작품 줄에 같은 작품이 반복되지 않음", repeats.length === SEED_NOVELS.length && repeats.every((n) => n === 1), repeats.join(","));
    await b.goto(`${BASE}/novel/${MYSTERY_NOVEL.id}/`);
    ok("조회수가 0이면 상세·회차 목록에서 숨김", await b.evaluate("!!document.querySelector('h1') && !document.querySelector('[data-testid=novel-views], [data-testid=episode-views]')"));

    // 내가 많이 읽은: 이 브라우저 기록만, 많이 읽은 순서로
    await b.goto(`${BASE}/?tab=rank`);
    await b.waitFor("!!document.querySelector('[data-testid=home-empty-tab]')");
    ok("많이 읽은 작품: 기록이 없으면 안내 표시", (await b.text()).includes("아직 읽은 기록이 없어요"));
    const [less, more] = SEED_NOVELS;
    await b.evaluate(`localStorage.setItem('mn_views', ${JSON.stringify(JSON.stringify({ [less.id]: 2, [more.id]: 5 }))})`);
    await b.goto(`${BASE}/?tab=most-read`);
    await b.waitFor("!!document.querySelector('[data-testid=home-filtered-grid]')");
    const mostRead = await b.evaluate("[...document.querySelectorAll('[data-testid=home-filtered-grid] li')].map((li) => li.innerText)");
    ok(
      "많이 읽은 작품: 이 브라우저 횟수 순으로 표시",
      mostRead.length === 2 && mostRead[0].includes(more.title) && mostRead[0].includes("이 브라우저에서 5회") && mostRead[1].includes(less.title),
      JSON.stringify(mostRead),
    );
    await b.goto(`${BASE}/novel/${more.id}/`);
    await b.waitFor("!!document.querySelector('[data-testid=novel-views]')");
    ok("조회수가 0보다 크면 상세에 표시", (await b.evaluate("document.querySelector('[data-testid=novel-views]').innerText")).includes("5회 조회"));
    await b.goto(`${BASE}/`);

    // 2) 단편 명시 속성(isShort / genres:["단편"]) 우선 지원 + TypeBadges 집필실 배지 조건(draftId != null)
    await b.evaluate(`(() => {
      const works = [
        {
          id: 'studio-direct-short',
          source: 'writer',
          draftId: null,
          title: '새벽의 별자리',
          author: '직접작가',
          kind: '소설',
          genres: ['단편'],
          isShort: true,
          views: 50,
          hue: 2,
          adult: false,
          completed: false,
          synopsis: '직접 스튜디오에서 만든 단편입니다.',
          episodes: [{ id: 'sd-1', no: 1, title: '1화', paragraphs: ['내용'], views: 0, date: '12/26/2026' }],
        },
        {
          id: 'writer-linked-work',
          source: 'writer',
          draftId: 808,
          title: '집필실 연동 소설',
          author: '집필작가',
          kind: '소설',
          genres: ['판타지'],
          views: 60,
          hue: 3,
          adult: false,
          completed: false,
          synopsis: '집필실 초안에서 가져온 작품입니다.',
          episodes: [{ id: 'wl-1', no: 1, title: '1화', paragraphs: ['내용'], views: 0, date: '12/26/2026' }],
        },
      ];
      localStorage.setItem('mn_published_novels', JSON.stringify(works));
      dispatchEvent(new CustomEvent('mn-store-change', { detail: 'mn_published_novels' }));
    })()`);
    await b.click("", "[data-testid='home-tab-단편']");
    await b.sleep(350);
    const shortGrid = await b.evaluate("document.querySelector('[data-testid=home-filtered-grid]')?.innerText || ''");
    ok("단편 분류 명시 장르/속성 우선 지원", shortGrid.includes("새벽의 별자리"));

    // 3) `/` 단축키로 검색 모달 열기 -> Escape 닫기 -> Cmd+K로 다시 열기
    await b.evaluate("document.activeElement?.blur()");
    await dispatchKey("/");
    await b.waitFor("!!document.querySelector('[role=dialog][aria-label=\"작품 검색\"]')");
    ok("`/` 단축키로 검색 모달 즉시 열기", true);

    await dispatchKey("Escape");
    await b.waitFor("!document.querySelector('[role=dialog][aria-label=\"작품 검색\"]')");

    await dispatchKey("k", { metaKey: true });
    await b.waitFor("!!document.querySelector('[role=dialog][aria-label=\"작품 검색\"]')");
    ok("Cmd+K 단축키로 검색 모달 열기", true);

    // 4) Cover TypeBadges 집필실 배지 기준(draftId != null) 확인
    await b.fill("[role=dialog] input[placeholder*='작품 제목']", "새벽의 별자리");
    await b.sleep(250);
    const directHasWriterBadge = await b.evaluate(
      "document.querySelector('[data-testid=search-result-item]')?.innerText.includes('집필실') || false",
    );
    await b.fill("[role=dialog] input[placeholder*='작품 제목']", "집필실 연동 소설");
    await b.sleep(250);
    const linkedHasWriterBadge = await b.evaluate(
      "document.querySelector('[data-testid=search-result-item]')?.innerText.includes('집필실') || false",
    );
    ok(
      "Cover TypeBadges 집필실 배지 조건(draftId != null) 통일",
      directHasWriterBadge === false && linkedHasWriterBadge === true,
      `direct=${directHasWriterBadge}, linked=${linkedHasWriterBadge}`,
    );

    // 5) 줄거리(synopsis) 검색 스니펫 + ArrowDown/ArrowUp + Enter 즉시 이동
    await b.fill("[role=dialog] input[placeholder*='작품 제목']", SYNOPSIS_PHRASE);
    await b.sleep(250);
    const snippetText = await b.evaluate("document.querySelector('[data-testid=search-synopsis-snippet]')?.innerText || ''");
    ok("줄거리(synopsis) 검색 및 매칭 스니펫 표시", snippetText.includes(SYNOPSIS_PHRASE), snippetText);

    await b.fill("[role=dialog] input[placeholder*='작품 제목']", "판타지");
    await b.sleep(250);
    await dispatchKey("ArrowDown");
    await b.sleep(150);
    const secondHref = await b.evaluate(
      "document.querySelectorAll('[data-testid=search-result-item]')[1]?.querySelector('a')?.getAttribute('href') || ''",
    );
    const secondActive = await b.evaluate(
      "document.querySelectorAll('[data-testid=search-result-item]')[1]?.getAttribute('data-active') === 'true'",
    );
    await dispatchKey("Enter");
    await b.waitFor("!document.querySelector('[role=dialog][aria-label=\"작품 검색\"]')", 5000);
    await b.sleep(400);
    const currentHref = await b.evaluate("location.pathname + location.search");
    ok(
      "검색 결과 ArrowDown 선택 및 Enter 즉시 이동",
      secondActive && !!secondHref && currentHref.includes(secondHref.replace(/\/$/, "")),
      `active=${secondActive}, target=${secondHref}, now=${currentHref}`,
    );
  });

  await step("집필실(/writer/) WASM 로딩 오버레이 UX 및 초기화 후 자동 숨김", async () => {
    const html = readFileSync(join(OUT_DIR, "writer/index.html"), "utf8");
    ok(
      "writer/index.html 로딩 오버레이 UI 및 writer-sync 브리지 유지",
      html.includes('data-testid="writer-loading"') &&
        html.includes("loading-fill") &&
        html.includes('const SYNC_CHANNEL = "mn_writer_sync"'),
    );

    await b.goto(`${BASE}/writer/`);
    await b.waitFor("!document.querySelector('#loading')", 15000);
    const hasCanvas = await b.evaluate("!!document.querySelector('#the_canvas_id')");
    ok("집필실 캔버스 준비 완료 후 로딩 오버레이 자동 숨김", hasCanvas);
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
