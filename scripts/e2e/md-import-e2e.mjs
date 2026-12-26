// MD 원고 → 집필실 JSON → 연재 시험: node scripts/e2e/md-import-e2e.mjs [사이트 주소]
import fs from "node:fs";
import { join } from "node:path";
import { launch } from "./cdp.mjs";
import { OUT_DIR, SAMPLES_DIR, signup } from "./helpers.mjs";
import { serve } from "./serve.mjs";

const results = [];
const ok = (name, cond, extra = "") => {
  results.push(Boolean(cond));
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
  const ls = (k) => b.evaluate(`JSON.parse(localStorage.getItem('${k}') || 'null')`);
  const mine = async () => (await ls("mn_published_novels")) || [];
  const upload = (file) => b.setFiles("input[type=file][accept*='.md']", [file]).then(() => b.sleep(1200));
  const inReport = (title, label) =>
    b
      .evaluate(`(() => { const box = [...document.querySelectorAll('[data-testid=md-report] > div')].find(d => d.querySelector('p.font-bold')?.textContent.startsWith(${JSON.stringify(title)}));
        const el = box && [...box.querySelectorAll('button,a')].find(x => x.textContent.trim() === ${JSON.stringify(label)}); if (!el) return false; el.click(); return true; })()`)
      .then(async (r) => {
        if (!r) throw new Error(`report: no ${label} for ${title}`);
        await b.sleep(600);
      });

  await signup(b, BASE, "md@example.com");

  let first;
  await step("MD 올리면 바로 연재", async () => {
    await upload(join(SAMPLES_DIR, "novel-a.md"));
    const n = (await mine()).find((x) => x.title === "달빛 우편배달부");
    first = n;
    ok("작품이 연재됨", !!n && n.episodes.length === 3, `eps=${n?.episodes.length}`);
    ok("머리말 장르·작가", n.genres.join() === "판타지,로맨스" && n.author === "시험작가" && n.owner === "md@example.com");
    ok("작품 소개", n.synopsis.startsWith("밤마다 편지를"));
    const ep1 = n.episodes[0];
    const text = JSON.stringify(ep1.paragraphs);
    ok("회차 제목 번호 정리", ep1.title === "첫 배달" && n.episodes[2].title === "에필로그" && n.episodes[2].label === "에필로그");
    ok("따옴표·말줄임표 맞춤", text.includes("“오늘도 가는 거야?”") && text.includes("‘응.’") && text.includes("…"));
    ok("끊긴 줄 이어 붙임", text.includes("그녀는 가방을"));
    ok("마크다운 기호 지움", text.includes("굵은 글씨와 기울임이") && !text.includes("**"));
    ok("구분선과 숨김 메모", ep1.paragraphs.some((p) => p?.divider) && !text.includes("복선"));
    ok("작가의 말", ep1.authorComment === "첫 화를 읽어 주셔서 고마워요.");
    ok("변환 결과 표시", (await has("MD 원고 변환 결과")) && (await has("본문이 없어 뺀 회차")) && (await has("연재 중이에요")));
    await inReport("달빛 우편배달부", "미리보기");
    ok("미리보기", (await b.evaluate("document.querySelector('[data-testid=md-preview]')?.innerText || ''")).includes("숨김 메모"));
  });

  await step("독자 화면", async () => {
    await b.goto(`${BASE}/read/?n=${encodeURIComponent(first.id)}&e=${encodeURIComponent(first.episodes[0].id)}`);
    await b.sleep(900);
    ok("회차 본문과 작가의 말", (await has("“오늘도 가는 거야?”")) && (await has("첫 화를 읽어 주셔서 고마워요")));
    await b.goto(BASE + "/studio/");
    await b.waitFor("document.body.innerText.includes('집필실')");
  });

  await step("고친 원고 다시 올리면 업데이트", async () => {
    const src = fs
      .readFileSync(join(SAMPLES_DIR, "novel-a.md"), "utf8")
      .replace("## 빈 회차\n", "## 3화 새로 쓴 회차\n\n새 회차 본문이다.\n");
    const v2File = join(b.dir, "novel-a-v2.md");
    fs.writeFileSync(v2File, src);
    await upload(v2File);
    const list = (await mine()).filter((x) => x.title === "달빛 우편배달부");
    ok("같은 작품으로 업데이트", list.length === 1 && list[0].episodes.length === 4, `works=${list.length} eps=${list[0]?.episodes.length}`);
    ok("기존 회차 주소 유지", list[0].episodes[0].id === first.episodes[0].id);
    ok("업데이트 안내", await has("연재를 업데이트했어요"));
  });

  let jsonPath;
  await step("확인 뒤 연재 + JSON 받기", async () => {
    await b.click("", "[data-testid=md-auto]");
    await upload(join(SAMPLES_DIR, "plain.txt"));
    ok("자동 연재 끄면 바로 안 올림", !(await mine()).some((x) => x.title === "plain"));
    ok("집필실 목록에 MD 변환 표시", await has("MD 변환"));
    await inReport("plain", "JSON 받기");
    await b.sleep(1200);
    const dl = join(b.dir, "dl");
    const files = fs.existsSync(dl) ? fs.readdirSync(dl).filter((f) => !f.endsWith(".crdownload")) : [];
    jsonPath = files.length ? join(dl, files[0]) : null;
    const j = jsonPath ? JSON.parse(fs.readFileSync(jsonPath, "utf8")) : {};
    const epKeys = ["id", "title", "kind", "status", "description", "blocks", "author_comment", "memo", "manual_line_break", "collapsed"];
    ok(
      "집필실 형식 JSON",
      j.title === "plain" &&
        Array.isArray(j.wiki) &&
        typeof j.cover_hue === "number" &&
        j.episodes.every((e) => epKeys.every((k) => k in e) && e.blocks.every((x) => ["Describe", "Comment", "Divider"].includes(x.kind))),
      jsonPath || "no file",
    );
    ok("프롤로그 종류", j.episodes[0].kind === "Prologue");
    await inReport("plain", "연재하기");
    ok("확인 뒤 연재", (await mine()).some((x) => x.title === "plain" && x.episodes.length === 3));
  });

  await step("집필실로 보내기", async () => {
    await inReport("달빛 우편배달부", "집필실로 보내기");
    const lib = await ls("novel_like_library");
    const n = lib?.novels.find((x) => x.title === "달빛 우편배달부");
    ok("집필실 서재에 들어감", !!n && lib.next_id >= Math.max(...n.episodes.map((e) => e.id)));
    ok(
      "스튜디오 목록 하나로 합쳐짐",
      (await b.evaluate("[...document.querySelectorAll('li p.font-bold')].filter(p => p.textContent.startsWith('달빛 우편배달부')).length")) === 2,
      "(집필실 1 + 연재 1)",
    );
    // 집필실 앱이 이 서재를 제대로 읽는지: 열고 글자를 쳐서 저장시킨 뒤에도 작품과 회차·블록이 온전히 남아 있어야 한다
    await b.goto(BASE + "/writer/");
    await b.waitFor("!document.querySelector('#loading')", 15000);
    await b.sleep(1500);
    for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) {
      await b.send("Input.dispatchMouseEvent", { type, x: 700, y: 400, button: "left", clickCount: 1 });
    }
    await b.send("Input.insertText", { text: " " });
    await b.sleep(7000);
    const after = await ls("novel_like_library");
    const saved = after?.novels?.find((x) => x.title === "달빛 우편배달부");
    const savedHasExpectedContent =
      !!saved &&
      Array.isArray(saved.episodes) &&
      saved.episodes.length === n.episodes.length &&
      saved.episodes[0]?.blocks?.length > 0 &&
      JSON.stringify(saved.episodes[0].blocks).includes("오늘도 가는 거야");
    ok(
      "집필실 앱이 서재를 읽고 다시 저장",
      savedHasExpectedContent,
      `novels=${after?.novels?.map((x) => `${x.title}(${x.episodes?.length ?? 0})`).join("|") || "none"}`,
    );
    await b.screenshot(join(b.dir, "writer-md.png"));
  });

  console.log("console:", b.logs.filter((l) => !l.includes("deprecated")).slice(0, 10));
} catch (err) {
  fatalError = err;
  console.error("FATAL:", err);
} finally {
  srv?.close();
  if (b) await b.close();
  const passed = results.filter(Boolean).length;
  console.log(`\n${passed}/${results.length} 통과`);
  if (fatalError || passed !== results.length || results.length === 0) {
    process.exitCode = 1;
  }
}
