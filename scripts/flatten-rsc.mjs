// Next 16 정적 내보내기는 미리 불러오기 파일을 "__next.login/__PAGE__.txt"처럼 폴더로 쓰는데,
// 브라우저는 "__next.login.__PAGE__.txt"라는 한 파일 이름으로 요청한다. 같은 내용을 그 이름으로도 둔다.
import { readdirSync, statSync, copyFileSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const root = "out";
let made = 0;

function filesUnder(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p));
    else out.push(p);
  }
  return out;
}

function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (!statSync(p).isDirectory()) continue;
    if (name.startsWith("__next.")) {
      for (const f of filesUnder(p)) {
        const flat = join(dir, name + "." + relative(p, f).split(sep).join("."));
        if (!existsSync(flat)) {
          copyFileSync(f, flat);
          made++;
        }
      }
    } else if (name !== "_next" && name !== "writer") {
      walk(p);
    }
  }
}

if (existsSync(root)) walk(root);
console.log(`[rsc] 미리 불러오기 파일 ${made}개를 요청 이름으로 복사했습니다.`);
