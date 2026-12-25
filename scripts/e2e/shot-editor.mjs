import { launch } from "./cdp.mjs";
import { serve } from "./serve.mjs";
const srv = await serve("C:/fork/ai-novel-site/app/out", 18782);
const b = await launch({ width: 390, height: 844 });
try {
  await b.goto(srv.url + "/login/");
  await b.evaluate("localStorage.setItem('mn_cookie_consent','\"yes\"')");
  await b.fill("input[type=email]", "s@example.com"); await b.fill("input[type=password]", "secret123");
  await b.click("계정 만들기"); await b.waitFor("document.body.innerText.includes('작가님의 서재')");
  await b.click("새 웹소설 시작");
  await b.fill("[data-testid=new-novel] input", "화면 확인용 소설");
  await b.click("작품 만들기");
  await b.click("회차 관리");
  await b.click("새 회차 쓰기", "[data-testid=episode-manager] button");
  await b.fill("[data-testid=episode-editor] input", "첫 화");
  await b.fill("[data-testid=episode-editor] textarea", "그는 할수있다고 말했다.\n\n“안녕.”");
  await b.click("이 회차 연재하기", "[data-testid=episode-editor] button");
  await b.click("고치기", "[data-testid=episode-manager] button");
  await b.evaluate("document.querySelector('[data-testid=episode-manager]').scrollIntoView()");
  await b.sleep(400);
  await b.screenshot("C:/fork/ai-novel-site/app/scripts/e2e/editor-390.png");
  await b.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
  await b.sleep(400);
  await b.evaluate("document.querySelector('[data-testid=episode-manager]').closest('li').scrollIntoView()");
  await b.screenshot("C:/fork/ai-novel-site/app/scripts/e2e/editor-1280.png");
} finally { srv.close(); await b.close(); }
