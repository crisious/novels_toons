// 계정 만들기·로그인·계정 관리 시험: node scripts/e2e/account-e2e.mjs [사이트 주소]
import { join } from "node:path";
import { launch } from "./cdp.mjs";
import { OUT_DIR, signup } from "./helpers.mjs";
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
  const alert = () => b.evaluate("document.querySelector('[role=alert]')?.textContent || ''");
  const ls = (k) => b.evaluate(`JSON.parse(localStorage.getItem('${k}') || 'null')`);
  const submit = () => b.click("", "form button[type=submit]");
  const login = async (email, pw) => {
    await b.goto(BASE + "/login/");
    await b.fill("#email", email);
    await b.fill("#password", pw);
    await submit();
    await b.sleep(900);
  };
  const logout = () => b.evaluate("localStorage.setItem('mn_user','null'); dispatchEvent(new CustomEvent('mn-store-change'))");

  await step("가입 화면 검사", async () => {
    await b.goto(BASE + "/login/");
    ok(
      "처음엔 로그인 화면",
      (await has("작품을 관리하려면 로그인하세요")) && !(await b.evaluate("!!document.querySelector('#confirm')")),
    );
    await b.click("계정 만들기", "form button[type=button]");
    ok(
      "계정 만들기로 바뀜",
      await b.evaluate("!!document.querySelector('#confirm') && !!document.querySelector('#penname') && !!document.querySelector('#agree')"),
    );
    await b.fill("#email", "nope");
    await submit();
    ok("잘못된 이메일", (await alert()).includes("이메일"));
    await b.fill("#email", "Kim.Writer@Example.com ");
    ok("필명 자동 채움", (await b.evaluate("document.querySelector('#penname').value")) === "kim.writer");
    await b.fill("#password", "abcdef");
    await submit();
    ok("약한 비밀번호 거절", (await alert()).includes("규칙"));
    ok("규칙 표시", (await b.evaluate("document.querySelector('[data-testid=pw-rules]').innerText")).includes("8자 이상"));
    await b.fill("#password", "story2026");
    await b.fill("#confirm", "story2027");
    await submit();
    ok("확인 불일치", (await alert()).includes("확인"));
    await b.fill("#confirm", "story2026");
    await submit();
    ok("동의 필요", (await alert()).includes("동의"));
    await b.fill("#penname", "   ");
    await b.click("", "#agree");
    await submit();
    ok("빈 필명 거절", (await alert()).includes("필명"));
    await b.click("보기", "form button[type=button]");
    ok("비밀번호 보기", (await b.evaluate("document.querySelector('#password').type")) === "text");
    await b.fill("#penname", "김작가");
    await submit();
    await b.waitFor("document.body.innerText.includes('작가님의 서재')", 10000);
    ok("가입 후 스튜디오", (await has("김작가 작가님의 서재")) && (await has("환영해요")));
    const acc = (await ls("mn_accounts"))["kim.writer@example.com"];
    ok(
      "비밀번호는 소금+PBKDF2로만 저장",
      acc.algo === "pbkdf2" && acc.salt?.length === 32 && !JSON.stringify(acc).includes("story2026"),
    );
    ok("이메일 소문자 정리", (await ls("mn_user")).email === "kim.writer@example.com");
  });

  await step("로그인 상태 화면", async () => {
    await b.goto(BASE + "/login/");
    ok("이미 로그인 안내", (await has("이미 로그인돼 있어요")) && (await has("김작가")));
    await b.goto(BASE + "/");
    ok("꼬리말 로그아웃", await has("로그아웃 (김작가)"));
    await b.click("로그아웃 (김작가)");
    ok("꼬리말로 로그아웃", (await ls("mn_user")) === null && (await has("계정 만들기")));
  });

  await step("로그인 오류와 이동", async () => {
    await login("kim.writer@example.com", "wrong1234");
    ok("틀린 비밀번호", (await alert()).includes("맞지 않"));
    await login("nobody@example.com", "story2026");
    ok("없는 계정", (await alert()).includes("없는 계정"));
    await b.goto(BASE + "/login/?mode=signup");
    await b.fill("#email", "KIM.writer@example.com");
    ok("가입 때 중복 안내", await has("이미 있는 계정이에요"));
    await b.goto(BASE + "/login/?next=/spell/");
    await b.fill("#email", "kim.writer@example.com");
    await b.fill("#password", "story2026");
    await submit();
    await b.sleep(1200);
    ok("next 주소로 이동", (await b.evaluate("location.pathname")).startsWith("/spell"));
    await b.goto(BASE + "/login/?next=//evil.example");
    ok("바깥 주소는 무시", (await b.evaluate("location.origin")) === new URL(BASE).origin);
  });

  await step("계정별 작품 나누기", async () => {
    await b.goto(BASE + "/studio/");
    await b.click("새 웹소설 시작");
    await b.fill("[data-testid=new-novel] input", "김작가의 소설");
    await b.click("작품 만들기");
    const n = (await ls("mn_published_novels")).find((x) => x.title === "김작가의 소설");
    ok("작품에 주인 표시", n.owner === "kim.writer@example.com");
    // 주인 없는 예전 작품 하나 끼워 넣기
    await b.evaluate(
      `localStorage.setItem('mn_published_novels', JSON.stringify([{ id: 'old-1', source: 'writer', title: '예전 작품', author: '옛날', kind: '소설', genres: [], episodes: [], hue: 1 }, ...JSON.parse(localStorage.getItem('mn_published_novels'))]))`,
    );
    await logout();
    await signup(b, BASE, "lee@example.com", "night2026", "이작가");
    ok(
      "다른 계정엔 남의 작품 안 보임",
      !(await b.evaluate("[...document.querySelectorAll('li p.font-bold')].some(p => p.textContent.includes('김작가의 소설'))")),
    );
    ok("주인 없는 작품 안내", await has("주인 표시가 없는 작품 1편"));
    await b.click("내 작품으로 가져오기");
    const o = (await ls("mn_published_novels")).find((x) => x.id === "old-1");
    ok("주인 없는 작품 가져오기", o.owner === "lee@example.com");
    const kim = (await ls("mn_published_novels")).find((x) => x.title === "김작가의 소설");
    await b.goto(`${BASE}/work/?id=${encodeURIComponent(kim.id)}`);
    await b.sleep(800);
    ok("다른 작가 작품도 독자에겐 보임", await has("김작가의 소설"));
  });

  await step("비밀번호 바꾸기", async () => {
    await b.goto(BASE + "/studio/");
    await b.click("비밀번호 바꾸기", "[data-testid=account-panel] button");
    await b.fill("[aria-label='지금 비밀번호']", "wrong0000");
    await b.fill("[aria-label='새 비밀번호']", "moon2027");
    await b.fill("[aria-label='새 비밀번호 확인']", "moon2027");
    await b.click("비밀번호 바꾸기", "[data-testid=change-password] button");
    await b.sleep(800);
    ok("지금 비밀번호 틀리면 거절", (await alert()).includes("지금 비밀번호"));
    await b.fill("[aria-label='지금 비밀번호']", "night2026");
    await b.click("비밀번호 바꾸기", "[data-testid=change-password] button");
    await b.sleep(900);
    ok("비밀번호 바뀜", await has("비밀번호를 바꿨어요"));
    await logout();
    await login("lee@example.com", "night2026");
    ok("옛 비밀번호 거절", (await alert()).includes("맞지 않"));
    await login("lee@example.com", "moon2027");
    ok("새 비밀번호로 로그인", (await b.evaluate("location.pathname")).startsWith("/studio"));
  });

  await step("계정 지우기", async () => {
    await b.goto(BASE + "/studio/");
    await b.click("계정 지우기", "[data-testid=account-panel] button");
    await b.fill("[data-testid=delete-account] input[type=password]", "moon2027");
    await b.fill("[aria-label='확인 문구']", "지워");
    await b.click("계정 지우기", "[data-testid=delete-account] button");
    ok("확인 문구 필요", (await alert()).includes("계정 지우기"));
    await b.fill("[aria-label='확인 문구']", "계정 지우기");
    await b.click("계정 지우기", "[data-testid=delete-account] button");
    await b.sleep(1200);
    const accs = await ls("mn_accounts");
    const o = (await ls("mn_published_novels")).find((x) => x.id === "old-1");
    ok("계정 지워지고 로그아웃", !accs["lee@example.com"] && (await ls("mn_user")) === null);
    ok("작품은 주인 없는 작품으로 남음", o && !o.owner);
  });

  await step("예전 방식 계정 이어 쓰기", async () => {
    // 예전 사이트가 만든 계정: 소금 없는 SHA-256
    await b.evaluate(
      `(async () => { const h = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('old@example.com:oldpw1')))].map(x=>x.toString(16).padStart(2,'0')).join('');
        const a = JSON.parse(localStorage.getItem('mn_accounts')); a['old@example.com'] = { hash: h, name: 'old', created: 1 }; localStorage.setItem('mn_accounts', JSON.stringify(a)); })()`,
    );
    await login("old@example.com", "oldpw1");
    const acc = (await ls("mn_accounts"))["old@example.com"];
    ok("예전 계정 로그인 + 새 방식으로 바뀜", (await b.evaluate("location.pathname")).startsWith("/studio") && acc.algo === "pbkdf2");
  });

  await step("좁은 화면", async () => {
    await logout();
    await b.send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
    await b.goto(BASE + "/login/?mode=signup");
    const w = await b.evaluate("document.documentElement.scrollWidth");
    ok("390px 가입 화면 가로 넘침 없음", w <= 390, `w=${w}`);
    await b.screenshot(join(b.dir, "signup-390.png"));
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
