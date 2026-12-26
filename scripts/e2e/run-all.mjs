// 7개 핵심 E2E 테스트를 순차 실행하고, 하나라도 실패하면 종료 코드 1을 반환한다.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { E2E_DIR, OUT_DIR } from "./helpers.mjs";

const SUITES = [
  "studio-e2e.mjs",
  "studio-manage-e2e.mjs",
  "account-e2e.mjs",
  "md-import-e2e.mjs",
  "phase2-e2e.mjs",
  "phase3-e2e.mjs",
  "phase4-e2e.mjs",
];

const target = process.argv[2] || "";

if (!target || target === "local") {
  if (!existsSync(join(OUT_DIR, "index.html"))) {
    console.error(`정적 빌드 산출물(${OUT_DIR})이 없습니다. 먼저 'npm run build'를 실행해 주세요.`);
    process.exit(1);
  }
}

const summary = [];
let failed = false;

for (const suite of SUITES) {
  const scriptPath = join(E2E_DIR, suite);
  const args = target ? [scriptPath, target] : [scriptPath];
  console.log(`\n========== [E2E] ${suite} ==========`);
  const res = spawnSync(process.execPath, args, { stdio: "inherit" });
  const ok = res.status === 0 && !res.error;
  if (res.error) console.error(`[E2E] ${suite} 실행 오류:`, res.error);
  summary.push({ suite, ok, code: res.status });
  if (!ok) failed = true;
}

console.log("\n========== [E2E] 요약 ==========");
for (const item of summary) {
  console.log(`${item.ok ? "PASS" : "FAIL"} ${item.suite} (exit=${item.code ?? "err"})`);
}

if (failed) {
  process.exitCode = 1;
}
