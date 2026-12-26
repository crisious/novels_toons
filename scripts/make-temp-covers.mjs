#!/usr/bin/env node
// 소설 임시 표지를 SVG 타이포그래피로 그려 public/covers/<id>.jpg (600×900)로 저장한다. 헤드리스 Chrome만 있으면 된다.
// 사용법: npm run covers:temp [-- --only <id>] [-- --force]
// 진짜 표지를 덮어쓰지 않도록 이미 있는 파일은 --force 없이는 건너뛴다.
// 나중에 같은 파일 이름으로 바꾸면 그대로 교체된다 (예: python scripts/gen_covers.py --only <id> --force).
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "./e2e/cdp.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "covers");

const range = (n) => Array.from({ length: n }, (_, i) => i);
const ray = (cx, cy, r1, r2, deg) => {
  const a = (deg * Math.PI) / 180;
  const p = (r) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  return `M${p(r1)}L${p(r2)}`;
};

// 카드에서는 좌우가, 큰 배너에서는 위아래가 잘리고 아래쪽에 사이트 글자가 얹힌다.
// 그래서 제목은 가운데 위(y 180~470), 상징 도형은 그 아래(중심 300,650)에 둔다.
const DESIGNS = {
  // 잿빛 왕관과 흩날리는 재
  "archive-of-ash-crown": {
    lines: ["잿빛 왕관의", "기록관"], font: "serif", bg: ["#3b3f46", "#15171b"], ink: "#f1ede4", accent: "#c9a86a",
    art: (c) => `<g fill="none" stroke="${c.accent}" stroke-width="7" stroke-linejoin="round"><path d="M170 720 150 570 235 645 300 535 365 645 450 570 430 720Z"/><path d="M170 752H430"/></g>
      ${[[150, 545], [300, 510], [450, 545]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="13" fill="${c.accent}"/>`).join("")}
      ${range(26).map((i) => `<circle cx="${(i * 137) % 600}" cy="${520 + ((i * 89) % 360)}" r="${2 + (i % 4)}" fill="${c.ink}" opacity="${0.12 + (i % 5) * 0.07}"/>`).join("")}`,
  },
  // 산줄기와 김이 오르는 찻잔
  "cheonma-tea-house": {
    lines: ["종남산", "끝자락의", "찻집 주인"], font: "serif", bg: ["#e9e4d2", "#b9c4a6"], ink: "#24352a", accent: "#a8472f",
    art: (c) => `<path d="M0 720 130 590 230 680 350 560 470 670 600 580V900H0Z" fill="#7d9478" opacity=".55"/><path d="M0 800 160 700 320 790 460 710 600 780V900H0Z" fill="#48624f"/>
      <path d="M215 665H385Q382 765 300 765T215 665Z" fill="#f7f3e6"/><path d="M385 684q48 0 42 32t-56 24" fill="none" stroke="#f7f3e6" stroke-width="11"/><path d="M195 778H405" stroke="${c.accent}" stroke-width="10" stroke-linecap="round"/>
      <g fill="none" stroke="${c.ink}" stroke-width="6" stroke-linecap="round" opacity=".7"><path d="M265 640q-22-30 0-58t0-52"/><path d="M325 640q-22-30 0-58t0-52"/></g>`,
  },
  // 붉은 줄이 그어진 장부와 깃펜
  "divorce-ledger-duchess": {
    lines: ["폐기된", "공작부인의", "회계장부"], font: "serif", bg: ["#7c2038", "#3d0d1d"], ink: "#fbeee6", accent: "#e9b872",
    art: (c) => `<g transform="rotate(-6 300 665)"><rect x="180" y="545" width="240" height="250" rx="8" fill="${c.ink}"/><path d="M212 545V795" stroke="${c.accent}" stroke-width="5"/>
      ${range(6).map((i) => `<path d="M232 ${585 + i * 34}H${i === 3 ? 400 : 392}" stroke="${i === 3 ? "#d22c3f" : "#8f7a72"}" stroke-width="${i === 3 ? 9 : 4}"/>`).join("")}</g>
      <path d="M455 520Q380 590 350 715L362 722Q440 640 455 520Z" fill="${c.accent}"/><path d="M356 718 344 752" stroke="${c.accent}" stroke-width="6"/>`,
  },
  // 아래로 좁아지는 심연과 주황색 귀환 끈
  "seoul-abyss-dispatch": {
    lines: ["서울", "심연구조대", "0번 출동반"], font: "sans", bg: ["#10293b", "#04090f"], ink: "#f4f8fa", accent: "#ff7a1a",
    art: (c) => `${range(6).map((i) => `<ellipse cx="300" cy="${555 + i * 42}" rx="${225 - i * 35}" ry="${58 - i * 8}" fill="${["#1d4a63", "#163c52", "#102e41", "#0b2130", "#07151f", "#020609"][i]}"/>`).join("")}
      <path d="M300 500V760" stroke="${c.accent}" stroke-width="9"/><circle cx="300" cy="786" r="27" fill="none" stroke="${c.accent}" stroke-width="11"/>`,
  },
  // 달 뒤편의 등대 불빛
  "lagrange-lighthouse": {
    lines: ["라그랑주", "L2의", "등대지기"], font: "sans", bg: ["#1b1c4b", "#070716"], ink: "#eef0ff", accent: "#ffd76a",
    art: (c) => `${range(40).map((i) => `<circle cx="${(i * 197) % 600}" cy="${(i * 113) % 900}" r="${1 + (i % 3)}" fill="#fff" opacity="${0.2 + (i % 4) * 0.15}"/>`).join("")}
      <path d="M392 610 0 505V655Z" fill="${c.accent}" opacity=".28"/><circle cx="130" cy="830" r="210" fill="#32346f"/><circle cx="75" cy="745" r="26" fill="#272959"/><circle cx="185" cy="790" r="38" fill="#272959"/>
      <path d="M375 790 388 640H428L441 790Z" fill="${c.ink}"/><rect x="380" y="592" width="56" height="42" rx="6" fill="${c.accent}"/><path d="M372 592 408 556 444 592Z" fill="${c.ink}"/><ellipse cx="408" cy="705" rx="98" ry="22" fill="none" stroke="${c.accent}" stroke-width="7"/>`,
  },
  // 증기기관차 정면과 김
  "joseon-steam-bureau": {
    lines: ["경성", "증기기관차와", "비변사 밀서"], font: "serif", bg: ["#d9a441", "#a65a1c"], ink: "#24140a", accent: "#7a1f16",
    art: (c) => `<g fill="#fff3d6" opacity=".75"><circle cx="372" cy="520" r="30"/><circle cx="420" cy="498" r="42"/><circle cx="482" cy="506" r="33"/></g>
      <rect x="318" y="535" width="38" height="70" fill="${c.ink}"/><circle cx="300" cy="680" r="102" fill="${c.ink}"/><circle cx="300" cy="680" r="72" fill="none" stroke="#e8c983" stroke-width="7"/><circle cx="300" cy="680" r="27" fill="#ffe9ae"/>
      <path d="M185 782H415L455 838H145Z" fill="${c.accent}"/>${range(8).map((i) => `<path d="${ray(300, 680, 34, 62, i * 45)}" stroke="#e8c983" stroke-width="7"/>`).join("")}`,
  },
  // 벨벳 커튼 사이의 바늘과 금실, 초승달
  "midnight-velvet-atelier": {
    lines: ["자정의", "벨벳", "아틀리에"], font: "serif", bg: ["#4a1d4f", "#170a1e"], ink: "#f8e9ee", accent: "#e2b36b",
    art: (c) => `${range(4).map((i) => `<path d="M${i * 26} 0Q${40 + i * 24} 450 ${i * 16} 900" fill="none" stroke="#7a3a7d" stroke-width="13" opacity=".5"/><path d="M${600 - i * 26} 0Q${560 - i * 24} 450 ${600 - i * 16} 900" fill="none" stroke="#7a3a7d" stroke-width="13" opacity=".5"/>`).join("")}
      <path d="M405 545A62 62 0 1 0 440 655 50 50 0 1 1 405 545Z" fill="${c.accent}"/><path d="M185 800 345 560" stroke="${c.ink}" stroke-width="9" stroke-linecap="round"/><path d="M334 576 342 564" stroke="#170a1e" stroke-width="4"/>
      <path d="M338 570C250 510 170 590 235 650S420 700 350 770 200 810 150 760" fill="none" stroke="${c.accent}" stroke-width="5" stroke-linecap="round"/>`,
  },
};

const nm = (p) => pathToFileURL(join(ROOT, "node_modules", p)).href;

function html(work, d) {
  // 세로로 긴 카드에서 좌우가 약 8%씩 잘려도 제목이 남도록 긴 줄은 글자를 줄인다
  const size = d.lines.some((l) => l.length > 5) ? 84 : 92;
  const top = d.lines.length > 2 ? 235 : 285;
  const lines = d.lines.map((l, i) => `<text x="300" y="${top + i * size * 1.16}" class="t">${l}</text>`).join("");
  return `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="${nm("@fontsource/nanum-myeongjo/800.css")}"><link rel="stylesheet" href="${nm("pretendard/dist/web/static/pretendard.css")}">
<style>html,body{margin:0}svg{display:block}text{text-anchor:middle;fill:${d.ink}}.t{font:800 ${size}px ${d.font === "serif" ? "'Nanum Myeongjo'" : "Pretendard"};letter-spacing:-3px}.a{font:700 27px Pretendard;letter-spacing:5px}</style>
<svg xmlns="http://www.w3.org/2000/svg" width="600" height="900"><defs><linearGradient id="g" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="${d.bg[0]}"/><stop offset="1" stop-color="${d.bg[1]}"/></linearGradient></defs>
<rect width="600" height="900" fill="url(#g)"/>${d.art(d)}<text x="300" y="112" class="a">${work.author}</text><path d="M268 134H332" stroke="${d.accent}" stroke-width="4"/>${lines}</svg>`;
}

async function main(argv) {
  const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1] : null;
  const force = argv.includes("--force");
  const works = JSON.parse(readFileSync(join(ROOT, "src", "lib", "catalog.json"), "utf8")).filter((w) => DESIGNS[w.id] && (!only || w.id === only));
  if (!works.length) throw new Error(`임시 표지 도안이 없는 작품이에요: ${only}`);
  mkdirSync(OUT, { recursive: true });
  const todo = works.filter((w) => force || !existsSync(join(OUT, `${w.id}.jpg`)));
  works.filter((w) => !todo.includes(w)).forEach((w) => console.log(`건너뜀(이미 있음) ${w.id}`));
  if (!todo.length) return;
  const dir = mkdtempSync(join(tmpdir(), "covers-"));
  const b = await launch({ width: 600, height: 900 });
  try {
    for (const w of todo) {
      const page = join(dir, `${w.id}.html`);
      writeFileSync(page, html(w, DESIGNS[w.id]));
      await b.goto(pathToFileURL(page).href);
      await b.evaluate("document.fonts.ready.then(() => true)");
      if (await b.evaluate("[...document.fonts].some((f) => f.status === 'error') || ![...document.fonts].some((f) => f.status === 'loaded')")) throw new Error("글꼴을 불러오지 못했어요. npm install을 먼저 실행해 주세요.");
      const { data } = await b.send("Page.captureScreenshot", { format: "jpeg", quality: 88 });
      const buf = Buffer.from(data, "base64");
      writeFileSync(join(OUT, `${w.id}.jpg`), buf);
      console.log(`${w.id}  ${Math.round(buf.length / 1024)} KB`);
    }
  } finally {
    await b.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
