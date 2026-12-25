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
