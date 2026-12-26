// 작가 스튜디오 전체 기능 시험: node scripts/e2e/studio-e2e.mjs [local | 사이트 주소]
import fs from "node:fs";
import { join } from "node:path";
import { launch } from "./cdp.mjs";
import { OUT_DIR, TOONS_DIR, signup } from "./helpers.mjs";
import { startMockAI } from "./mockai.mjs";
import { serve } from "./serve.mjs";

const IMG = (ep, n) => join(TOONS_DIR, "toon-cat-night", `ep0${ep}`, `0${n}.jpg`);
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
  srv = !process.argv[2] || process.argv[2] === "local" ? await serve(OUT_DIR) : null;
  const BASE = (srv ? srv.url : process.argv[2]).replace(/\/$/, "");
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

  await step("로그인", async () => {
    await signup(b, BASE, "writer@example.com");
    ok("로그인 후 스튜디오", true);
  });

  // 집필실 원고를 브라우저 저장소에 넣어 둔다 (집필실이 저장한 것과 같은 모양)
  const lib = {
    novels: [
      {
        id: 7,
        title: "시험 소설",
        description: "시험 소개",
        cover_hue: 2,
        episodes: [
          {
            id: 1,
            title: "1화 시작",
            kind: "Prologue",
            status: "Completed",
            description: "",
            author_comment: "작가의 말",
            blocks: [
              { id: 1, kind: "Describe", text: "첫 문장이다." },
              { id: 2, kind: "Comment", text: "숨김 메모" },
              { id: 3, kind: "Divider", text: "" },
              { id: 4, kind: "Describe", text: "둘째 문단 할수있다." },
            ],
          },
          {
            id: 2,
            title: "2화 진행",
            kind: "Normal",
            status: "InProgress",
            description: "",
            author_comment: "",
            blocks: [{ id: 5, kind: "Describe", text: "이어지는 이야기." }],
          },
        ],
      },
    ],
  };

  await step("집필실 원고 → 연재", async () => {
    await b.evaluate(`localStorage.setItem('novel_like_library', ${JSON.stringify(JSON.stringify(lib))})`);
    await b.click("다시 읽기");
    ok("집필실 원고 보임", await has("시험 소설"));
    await b.click("집필 완료 회차만");
    await b.click("연재하기");
    let p = await published();
    ok("완료 회차만 연재", p[0]?.episodes.length === 1, `eps=${p[0]?.episodes.length}`);
    ok("맞춤법 자동 교정", JSON.stringify(p[0]?.episodes).includes("할 수 있다"));
    ok("주석 블록 숨김", !JSON.stringify(p[0]?.episodes).includes("숨김 메모"));
    await b.click("집필 완료 회차만");
    await b.click("업데이트");
    p = await published();
    ok("업데이트로 회차 추가", p[0]?.episodes.length === 2);
  });

  await step("작품 정보 고치기", async () => {
    await b.click("정보 고치기");
    await b.fill(
      "js:[...document.querySelectorAll('label')].find(l=>l.textContent.startsWith('필명')&&l.querySelector('input')&&l.closest('li'))?.querySelector('input')",
      "새필명",
    );
    await b.click("판타지", "li button");
    await b.fill("js:document.querySelector('li textarea')", "고친 줄거리");
    await b.setFiles("li input[type=file]", [IMG(1, 1)]);
    await b.sleep(800);
    const n = (await published())[0];
    ok(
      "필명/장르/줄거리/표지 저장",
      n.author === "새필명" && n.genres.includes("판타지") && n.synopsis === "고친 줄거리" && !!n.coverImage,
      JSON.stringify({ a: n.author, g: n.genres, s: n.synopsis, c: !!n.coverImage }),
    );
  });

  await step("작품·회차 읽기", async () => {
    const n = (await published())[0];
    await b.goto(`${BASE}/work/?id=${encodeURIComponent(n.id)}`);
    await b.waitFor("document.body.innerText.includes('시험 소설')");
    ok("작품 페이지", await has("고친 줄거리"));
    await b.click("첫 회차 읽기");
    await b.waitFor("location.pathname.includes('/read')");
    await b.sleep(800);
    ok("회차 본문", await has("첫 문장이다"));
    ok("작가의 말", await has("작가의 말"));
  });

  await step("웹툰 새로 만들기 + 한 회차", async () => {
    await b.goto(BASE + "/studio/");
    await b.waitFor("document.body.innerText.includes('웹툰 올리기')");
    await b.fill("input[placeholder='웹툰 제목']", "시험 웹툰");
    await b.fill("input[placeholder='회차 제목']", "첫 컷들");
    const inputs = await b.evaluate(
      "[...document.querySelectorAll('input[type=file]')].map((e,i)=>i+':'+(e.accept||'')+(e.hasAttribute('webkitdirectory')?':dir':'')).join(',')",
    );
    console.log("file inputs:", inputs);
    await b.setFiles("input[type=file][accept='image/*'][multiple]:not([webkitdirectory])", [
      IMG(1, 2),
      IMG(1, 1),
      IMG(1, 3),
    ]);
    ok("컷 준비", await has("컷 3장 준비됨"));
    await b.click("연재하기", "button.ml-auto");
    await b.waitFor("!!document.querySelector('ul.max-h-64 li')", 15000);
    const t = (await published()).find((n) => n.kind === "웹툰");
    ok("웹툰 회차 저장", t?.episodes.length === 1 && t.episodes[0].images.length === 3 && !!t.coverImage);
    await b.goto(`${BASE}/read/?n=${encodeURIComponent(t.id)}&e=${encodeURIComponent(t.episodes[0].id)}`);
    await b.sleep(2000);
    const imgs = await b.evaluate("[...document.images].filter(i=>i.src.startsWith('blob:')).length");
    ok("웹툰 컷 보임", imgs === 3, `imgs=${imgs}`);
  });

  await step("AI 에이전트 (가짜 AI 서버)", async () => {
    await b.goto(BASE + "/studio/");
    await b.waitFor("document.body.innerText.includes('AI 연결')");
    await b.fill("js:[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.value==='openai'))", "openai");
    await b.fill("input[placeholder^='https://api.openai.com']", `${ai.url}/v1`);
    await b.fill("input[placeholder^='예: gpt']", "mock");
    await b.fill("js:[...document.querySelectorAll('select')].find(s=>[...s.options].some(o=>o.textContent.includes('다음')))", "__new__");
    await b.fill("input[placeholder='새 작품 제목']", "AI 시험작");
    await b.click("에이전트로 1화 쓰기");
    await b.waitFor("document.body.innerText.includes('에이전트가 쓴 회차')", 20000);
    ok("에이전트 초안", await has("달빛 아래 첫 걸음"));
    await b.click("연재하기", "div.rounded-xl button");
    const a = (await published()).find((n) => n.title === "AI 시험작");
    ok("에이전트 회차 연재", a?.episodes.length === 1 && a.synopsis.includes("시험용"), `calls=${ai.calls.length}`);
  });

  await step("맞춤법 검사기", async () => {
    const ta = "js:[...document.querySelectorAll('textarea')].at(-1)";
    await b.fill(ta, "그는 할수있다고 말했다.");
    await b.sleep(600);
    ok("맞춤법 찾기", await has("할 수 있"));
  });

  await step("백업", async () => {
    const before = await published();
    await b.click("백업 파일 만들기");
    await b.sleep(1500);
    const dl = join(b.dir, "dl");
    const files = fs.existsSync(dl) ? fs.readdirSync(dl).filter((f) => !f.endsWith(".crdownload")) : [];
    ok("백업 파일 내려받기", files.length > 0, files.join(","));
    if (files.length) {
      const backupFile = join(dl, files[0]);
      const data = JSON.parse(fs.readFileSync(backupFile, "utf8"));
      ok("백업에 작품 수", data.novels.length === before.length);
      await b.evaluate("localStorage.removeItem('mn_published_novels')");
      await b.goto(BASE + "/studio/");
      await b.setFiles("input[type=file][accept='.json']", [backupFile]);
      await b.sleep(800);
      ok("백업에서 되살리기", (await published()).length === before.length);
    }
  });

  await step("웹툰 회차 내리기", async () => {
    await b.goto(BASE + "/studio/");
    await b.waitFor("!!document.querySelector('ul.max-h-64 li')");
    await b.evaluate("window.confirm = () => true");
    await b.click("내리기", "li li button, ul.max-h-64 button");
    await b.sleep(800);
    const t = (await published()).find((n) => n.kind === "웹툰");
    ok(
      "웹툰 회차 삭제",
      t?.episodes.length === 0,
      JSON.stringify({
        eps: t?.episodes.length,
        owner: t?.owner,
        user: await b.evaluate("localStorage.getItem('mn_user')"),
        all: (await published()).map((n) => n.title + ":" + n.owner),
      }),
    );
  });

  await step("연재 내리기", async () => {
    const n0 = (await published()).length;
    await b.click("내리기");
    await b.sleep(500);
    ok("작품 내리기", (await published()).length === n0 - 1);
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
