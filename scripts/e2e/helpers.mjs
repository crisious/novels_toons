// 시험 공용 경로 및 계정 헬퍼
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const E2E_DIR = dirname(fileURLToPath(import.meta.url));
export const ROOT_DIR = resolve(E2E_DIR, "../..");
export const OUT_DIR = join(ROOT_DIR, "out");
export const SAMPLES_DIR = join(E2E_DIR, "samples");
// 웹툰 올리기 시험용 그림 (공개 작품 데이터와 무관한 작은 이미지: 2화 × 3컷)
export const TOON_FIXTURE_DIR = join(E2E_DIR, "fixtures", "toon");
export const toonCut = (ep, n) => join(TOON_FIXTURE_DIR, `ep0${ep}`, `0${n}.jpg`);

// 시험 공용: 새 계정 만들기 (필명·비밀번호 확인·정책 동의까지)
export async function signup(b, base, email, password = "secret123", penName = null) {
  await b.goto(base + "/login/?mode=signup");
  await b.waitFor("!!document.querySelector('#confirm')");
  await b.fill("#email", email);
  if (penName) await b.fill("#penname", penName);
  await b.fill("#password", password);
  await b.fill("#confirm", password);
  await b.evaluate("document.querySelector('#agree').checked || document.querySelector('#agree').click()");
  await b.click("계정 만들기", "form button[type=submit]");
  await b.waitFor("document.body.innerText.includes('작가님의 서재')", 10000);
}
