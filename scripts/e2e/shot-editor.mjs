// 화면 스크린샷 확인 도구: node scripts/e2e/shot-editor.mjs
import { tmpdir } from "node:os";
import { join } from "node:path";
import { launch } from "./cdp.mjs";
import { OUT_DIR, signup } from "./helpers.mjs";
import { serve } from "./serve.mjs";

const shotDir = process.env.SHOT_DIR || join(tmpdir(), "nt-e2e-shots");
let srv = null;
let b = null;

try {
  srv = await serve(OUT_DIR);
  b = await launch({ width: 390, height: 844 });
  await b.goto(srv.url + "/login/");
  await b.evaluate("localStorage.setItem('mn_cookie_consent','accepted')");
  await signup(b, srv.url, "s@example.com");
  await b.click("새 웹소설 시작");
  await b.fill("[data-testid=new-novel] input", "화면 확인용 소설");
  await b.click("작품 만들기");
  await b.click("회차 관리");
  await b.click("새 회차 쓰기", "[data-testid=episode-manager] button");
  await b.fill("[data-testid=episode-editor] input", "첫 화");
  await b.fill("[data-testid=episode-editor] textarea[aria-label='본문']", "그는 할수있다고 말했다.\n\n“안녕.”");
  await b.click("이 회차 연재하기", "[data-testid=episode-editor] button");
  await b.click("고치기", "[data-testid=episode-manager] button");
  await b.evaluate("document.querySelector('[data-testid=episode-manager]').scrollIntoView()");
  await b.sleep(400);
  const mobilePath = join(shotDir, "editor-390.png");
  await b.screenshot(mobilePath);
  await b.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await b.sleep(400);
  await b.evaluate("document.querySelector('[data-testid=episode-manager]').closest('li').scrollIntoView()");
  const desktopPath = join(shotDir, "editor-1280.png");
  await b.screenshot(desktopPath);
  console.log("Screenshots saved:", mobilePath, desktopPath);
} catch (err) {
  console.error(err);
  process.exitCode = 1;
} finally {
  srv?.close();
  if (b) await b.close();
}
