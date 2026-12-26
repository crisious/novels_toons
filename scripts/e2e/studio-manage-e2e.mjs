// 새로 넣은 관리 기능 시험: node scripts/e2e/studio-manage-e2e.mjs [사이트 주소] (주소가 없으면 out 폴더를 띄워 시험)
import fs from "node:fs";
import { join } from "node:path";
import { launch } from "./cdp.mjs";
import { OUT_DIR, TOONS_DIR, signup } from "./helpers.mjs";
import { startMockAI } from "./mockai.mjs";
import { serve } from "./serve.mjs";

const IMG = (ep, n) => join(TOONS_DIR, "toon-cat-night", `ep0${ep}`, `0${n}.jpg`);
const results = [];
const ok = (name, cond, extra = "") => {
  results.push([cond ? "PASS" : "FAIL", name]);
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
  ai = await startMockAI();
  await b
    .send("Browser.grantPermissions", {
      origin: new URL(BASE).origin,
      permissions: ["localNetworkAccess", "localNetwork", "loopbackNetwork"],
    })
    .catch(() => {});

  const has = async (s) => (await b.text()).includes(s);
  const published = () => b.evaluate("JSON.parse(localStorage.getItem('mn_published_novels')||'[]')");
  const byTitle = async (t) => (await published()).find((n) => n.title === t);

  // 작품 줄(li)을 찾아 그 안의 단추를 누른다
  const rowClick = (title, label) =>
    b
      .evaluate(`(() => { const lis = [...document.querySelectorAll('li')].filter(l => l.querySelector('p.font-bold')?.textContent.trim() === ${JSON.stringify(title)});
        const el = lis.map(li => [...li.querySelectorAll('button,a')].find(x => x.textContent.trim().includes(${JSON.stringify(label)}))).find(Boolean); if (!el) return false; el.click(); return true; })()`)
      .then(async (r) => {
        if (!r) throw new Error(`no ${label} in ${title}`);
        await b.sleep(350);
      });
  const inEditor = (label) =>
    b
      .evaluate(`(() => { const ed = document.querySelector('[data-testid=episode-editor]'); const el = ed && [...ed.querySelectorAll('button')].find(x => (x.textContent.trim() + (x.getAttribute('aria-label')||'')).includes(${JSON.stringify(label)})); if (!el) return false; el.click(); return true; })()`)
      .then(async (r) => {
        if (!r) throw new Error("editor: no " + label);
        await b.sleep(400);
      });
  const epRow = (no, label) =>
    b
      .evaluate(`(() => { const m = document.querySelector('[data-testid=episode-manager]'); const li = [...m.querySelectorAll('ol > li')].find(l => l.querySelector('span')?.textContent.trim() === '${no}화');
        const el = li && [...li.querySelectorAll('button,a')].find(x => (x.textContent.trim() + (x.getAttribute('aria-label')||'')).includes(${JSON.stringify(label)})); if (!el) return false; el.click(); return true; })()`)
      .then(async (r) => {
        if (!r) throw new Error(`ep ${no}: no ${label}`);
        await b.sleep(400);
      });

  await signup(b, BASE, "manage@example.com");

  await step("새 웹소설을 사이트에서 바로 시작", async () => {
    await b.click("새 웹소설 시작");
    await b.fill("[data-testid=new-novel] input", "직접 쓰는 소설");
    await b.click("로맨스", "[data-testid=new-novel] button");
    await b.fill("[data-testid=new-novel] textarea", "사이트에서 바로 쓴 작품");
    await b.click("작품 만들기");
    const n = await byTitle("직접 쓰는 소설");
    ok("새 작품 생성", n && n.episodes.length === 0 && n.genres.includes("로맨스"));
    await rowClick("직접 쓰는 소설", "회차 관리");
    for (const [t, body] of [
      ["첫 만남", "그는 할수있다고 말했다.\n\n“안녕.”\n\n* * *\n\n다음 날."],
      ["두 번째", "둘째 화 본문."],
      ["세 번째", "셋째 화 본문."],
    ]) {
      await b.click("새 회차 쓰기", "[data-testid=episode-manager] button");
      await b.fill("[data-testid=episode-editor] input", t);
      await b.fill("[data-testid=episode-editor] textarea[aria-label='본문']", body);
      await inEditor("이 회차 연재하기");
    }
    const m = await byTitle("직접 쓰는 소설");
    ok("새 회차 3개 연재", m.episodes.length === 3, m.episodes.map((e) => e.title).join(","));
    ok("저장할 때 맞춤법 교정", m.episodes[0].paragraphs[0].includes("할 수 있"));
    ok("구분선 문단", m.episodes[0].paragraphs.some((p) => p && p.divider));
  });

  await step("회차 순서·고치기·내리기", async () => {
    await epRow(3, "위로");
    let m = await byTitle("직접 쓰는 소설");
    ok("순서 바꾸기", m.episodes.map((e) => e.title).join(",") === "첫 만남,세 번째,두 번째" && m.episodes[1].no === 2);
    await epRow(1, "고치기");
    await b.fill("[data-testid=episode-editor] input", "첫 만남 (수정)");
    await b.fill("[data-testid=episode-editor] select", "프롤로그");
    await b.fill("[data-testid=episode-editor] textarea[aria-label='작가의 말']", "읽어 주셔서 고마워요");
    await inEditor("고친 내용 저장");
    m = await byTitle("직접 쓰는 소설");
    ok(
      "회차 고치기",
      m.episodes[0].title === "첫 만남 (수정)" &&
        m.episodes[0].label === "프롤로그" &&
        m.episodes[0].authorComment === "읽어 주셔서 고마워요",
    );
    await epRow(3, "내리기");
    m = await byTitle("직접 쓰는 소설");
    ok("회차 내리기", m.episodes.length === 2 && m.episodes.at(-1).no === 2);
    // 독자 화면에 반영됐는지
    await b.goto(`${BASE}/read/?n=${encodeURIComponent(m.id)}&e=${encodeURIComponent(m.episodes[0].id)}`);
    await b.sleep(800);
    ok("독자 화면에 고친 회차", (await has("첫 만남 (수정)")) && (await has("읽어 주셔서 고마워요")));
    await b.goto(BASE + "/studio/");
    await b.waitFor("document.body.innerText.includes('연재 중인 작품')");
  });

  await step("완결 표시", async () => {
    await rowClick("직접 쓰는 소설", "정보 고치기");
    await b.click("완결", "li label");
    const m = await byTitle("직접 쓰는 소설");
    ok("완결 저장", m.completed === true);
    await b.goto(`${BASE}/work/?id=${encodeURIComponent(m.id)}`);
    await b.sleep(600);
    ok("작품 페이지 완결 표시", await has("완결"));
    await b.goto(BASE + "/studio/");
    await b.waitFor("document.body.innerText.includes('연재 중인 작품')");
  });

  await step("집필실 업데이트가 사이트 회차를 지키는지", async () => {
    const lib = {
      novels: [
        {
          id: 9,
          title: "집필실 소설",
          description: "소개",
          cover_hue: 3,
          episodes: [
            { id: 1, title: "1화", kind: "Normal", status: "Completed", blocks: [{ id: 1, kind: "Describe", text: "집필실 1화." }] },
          ],
        },
      ],
    };
    await b.evaluate(`localStorage.setItem('novel_like_library', ${JSON.stringify(JSON.stringify(lib))})`);
    await b.click("다시 읽기");
    await b.click("연재하기", "li button");
    await rowClick("집필실 소설", "회차 관리");
    await b.click("새 회차 쓰기", "[data-testid=episode-manager] button");
    await b.fill("[data-testid=episode-editor] input", "사이트 번외편");
    await b.fill("[data-testid=episode-editor] textarea[aria-label='본문']", "사이트에서 쓴 번외.");
    await inEditor("이 회차 연재하기");
    lib.novels[0].episodes.push({
      id: 2,
      title: "2화",
      kind: "Normal",
      status: "Completed",
      blocks: [{ id: 2, kind: "Describe", text: "집필실 2화." }],
    });
    await b.evaluate(`localStorage.setItem('novel_like_library', ${JSON.stringify(JSON.stringify(lib))})`);
    await b.click("다시 읽기");
    await b.click("업데이트", "li button");
    const m = await byTitle("집필실 소설");
    ok(
      "업데이트 뒤 회차 3개(집필실 2 + 사이트 1)",
      m.episodes.length === 3 && m.episodes.some((e) => e.title === "사이트 번외편"),
      m.episodes.map((e) => e.title).join(","),
    );
  });

  let toon;
  await step("웹툰 회차 편집 (이름·컷 순서·컷 빼기·더하기)", async () => {
    await b.goto(BASE + "/studio/");
    await b.waitFor("document.body.innerText.includes('웹툰 올리기')");
    await b.fill("input[placeholder='웹툰 제목']", "관리 웹툰");
    await b.fill("input[placeholder='회차 제목']", "첫 화");
    await b.setFiles("input[type=file][accept='image/*'][multiple]:not([webkitdirectory]):not([data-testid])", [
      IMG(1, 1),
      IMG(1, 2),
      IMG(1, 3),
    ]);
    await b.click("연재하기", "button.ml-auto");
    await b.waitFor("!!document.querySelector('ul.max-h-64 li')", 15000);
    toon = await byTitle("관리 웹툰");
    const orig = toon.episodes[0].images;
    await rowClick("관리 웹툰", "회차 관리");
    await epRow(1, "고치기");
    await b.fill("[data-testid=episode-editor] input", "첫 화 (다듬음)");
    await inEditor("1번째 컷 뒤로");
    await inEditor("3번째 컷 빼기");
    await b.setFiles("[data-testid=add-cuts]", [IMG(2, 1), IMG(2, 2)]);
    await b.sleep(1500);
    await inEditor("고친 내용 저장");
    await b.sleep(500);
    toon = await byTitle("관리 웹툰");
    const im = toon.episodes[0].images;
    ok(
      "웹툰 회차 편집",
      toon.episodes[0].title === "첫 화 (다듬음)" &&
        im.length === 4 &&
        im[0] === orig[1] &&
        im[1] === orig[0] &&
        !im.includes(orig[2]),
      JSON.stringify(im.map((s) => s.slice(-6))),
    );
    const gone = await b.evaluate(
      `new Promise(r => { const q = indexedDB.open('novels-toons-images'); q.onsuccess = () => { const g = q.result.transaction('images').objectStore('images').get(${JSON.stringify(orig[2].slice(4))}); g.onsuccess = () => r(!g.result); }; })`,
    );
    ok("뺀 컷 그림 지움", gone);
  });

  await step("폴더로 여러 회차 올리기", async () => {
    await b.setFiles("input[webkitdirectory]", [join(TOONS_DIR, "toon-cat-night")]);
    await b.sleep(800);
    const ready = await b.evaluate("document.body.innerText.match(/(\\d+)화 · 컷 (\\d+)장 준비됨/)?.[0] || ''");
    ok("폴더 회차 인식", /화 · 컷/.test(ready), ready);
    if (ready) {
      await b.click("연재하기", "button.ml-auto");
      await b.waitFor("!document.body.innerText.includes('올리는 중')", 60000);
      toon = await byTitle("관리 웹툰");
      ok("폴더 회차 올림", toon.episodes.length > 1, `eps=${toon.episodes.length}`);
    }
  });

  await step("AI 연결 시험·초안 남기기", async () => {
    await b.fill("js:[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='openai'))", "openai");
    await b.fill("input[placeholder^='https://api.openai.com']", `${ai.url}/v1`);
    await b.fill("input[placeholder^='예: gpt']", "mock");
    await b.click("연결 시험");
    await b.waitFor("document.body.innerText.includes('연결됐어요')", 10000);
    ok("연결 시험", true);
    const opts = await b.evaluate(
      "[...[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.textContent.includes('다음'))).options].map(o=>o.textContent).join('|')",
    );
    ok("에이전트 목록에서 웹툰 제외", !opts.includes("관리 웹툰"), opts);
    await b.fill(
      "js:[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.textContent.includes('다음')))",
      (await byTitle("직접 쓰는 소설")).id,
    );
    await b.click("에이전트로 1화 쓰기");
    await b.waitFor("document.body.innerText.includes('에이전트가 쓴 회차')", 20000);
    await b.goto(BASE + "/studio/");
    await b.waitFor("document.body.innerText.includes('AI 연결')");
    ok("새로 열어도 초안 남음", await has("달빛 아래 첫 걸음"));
    await b.fill("input[placeholder^='https://api.openai.com']", "http://127.0.0.1:18799/v1");
    await b.click("연결 시험");
    await b.waitFor("document.body.innerText.includes('서버에 닿지 못했어요')", 20000);
    ok("연결 실패 안내", true);
  });

  await step("그림까지 담은 백업과 되살리기", async () => {
    await b.click("백업 파일 만들기");
    await b.sleep(3000);
    const dl = join(b.dir, "dl");
    const files = fs.existsSync(dl) ? fs.readdirSync(dl).filter((f) => !f.endsWith(".crdownload")) : [];
    const backupFile = files.length ? join(dl, files[0]) : null;
    const data = backupFile ? JSON.parse(fs.readFileSync(backupFile, "utf8")) : {};
    ok("백업에 컷 그림", Object.keys(data.images || {}).length >= 4, `images=${Object.keys(data.images || {}).length}`);
    // 새 기기처럼 모두 지운다
    await b.evaluate(
      "localStorage.removeItem('mn_published_novels'); new Promise(r => { const q = indexedDB.deleteDatabase('novels-toons-images'); q.onsuccess = q.onerror = q.onblocked = () => r(1); })",
    );
    await b.goto(BASE + "/studio/");
    await b.waitFor("document.body.innerText.includes('사이트 설정')");
    if (!backupFile) throw new Error("백업 파일이 생성되지 않았습니다");
    await b.setFiles("input[type=file][accept='.json']", [backupFile]);
    await b.sleep(2500);
    toon = await byTitle("관리 웹툰");
    ok("백업에서 작품 되살림", !!toon);
    await b.goto(`${BASE}/read/?n=${encodeURIComponent(toon.id)}&e=${encodeURIComponent(toon.episodes[0].id)}`);
    await b.sleep(2000);
    const n = await b.evaluate("[...document.images].filter(i=>i.src.startsWith('blob:')&&i.complete&&i.naturalWidth>0).length");
    ok("되살린 컷이 보임", n >= 2, `loaded=${n}`);
  });

  await step("좁은 화면(390px)에서 가로 스크롤 없음", async () => {
    await b.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await b.goto(BASE + "/studio/");
    await b.waitFor("document.body.innerText.includes('연재 중인 작품')");
    await rowClick("관리 웹툰", "회차 관리");
    await epRow(1, "고치기");
    const w = await b.evaluate("document.documentElement.scrollWidth");
    ok("390px 가로 넘침 없음", w <= 390, `scrollWidth=${w}`);
    await b.screenshot(join(b.dir, "studio-390.png"));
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
