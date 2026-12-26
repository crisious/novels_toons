#!/usr/bin/env node
// 소설 임시 표지(글자 없는 상징 그림)를 public/covers/<id>.jpg (600×900)로, 제목을 넣은 링크 미리보기 그림을
// public/og/<id>.jpg (1200×630)와 public/og/site.jpg로 만든다. 헤드리스 Chrome만 있으면 된다.
// 사용법: npm run covers:temp [-- --only <id>] [-- --force] [-- --og-only]
// 진짜 표지를 덮어쓰지 않도록 이미 있는 표지는 --force 없이는 건너뛴다. 미리보기 그림은 지금 표지로 늘 다시 만든다.
// 진짜 표지로 교체할 때: 같은 파일 이름으로 바꾼 뒤 npm run covers:temp -- --og-only
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "./e2e/cdp.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public", "covers");
const OG = join(ROOT, "public", "og");

const range = (n) => Array.from({ length: n }, (_, i) => i);
const ray = (cx, cy, r1, r2, deg) => {
  const a = (deg * Math.PI) / 180;
  const p = (r) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  return `M${p(r1)}L${p(r2)}`;
};

// 제목·필명은 사이트가 표지 위나 옆에 직접 쓰므로 표지에는 글자를 넣지 않는다.
// 세로 카드는 좌우가(x 50~550만 보임), 큰 배너는 위아래가(y 150~750만 보임) 잘리고 아래쪽에는 제목이 얹힌다.
// 그래서 상징(mark)은 어디서나 보이는 x 75~525, y 220~550 안에 두고, 배경(back)만 화면 끝까지 채운다.
const curtain = range(4)
  .map((i) => `<path d="M${i * 26} 0Q${40 + i * 24} 450 ${i * 16} 900" /><path d="M${600 - i * 26} 0Q${560 - i * 24} 450 ${600 - i * 16} 900" />`)
  .join("");

const DESIGNS = {
  // 잿빛 왕관과 흩날리는 재
  "archive-of-ash-crown": {
    font: "serif", bg: ["#4a4f58", "#15171b"], ink: "#f1ede4", accent: "#d3b06c",
    back: (c) => range(60).map((i) => `<circle cx="${(i * 137) % 600}" cy="${(i * 211) % 900}" r="${2 + (i % 4)}" fill="${c.ink}" opacity="${0.1 + (i % 5) * 0.07}"/>`).join(""),
    mark: (c) => `<g transform="translate(0 -245)"><g fill="none" stroke="${c.accent}" stroke-width="13" stroke-linejoin="round" stroke-linecap="round"><path d="M170 720 150 570 235 645 300 535 365 645 450 570 430 720Z" fill="#23262b"/><path d="M170 760H430"/></g>
      ${[[150, 545], [300, 505], [450, 545]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="19" fill="${c.accent}"/>`).join("")}</g>`,
  },
  // 산줄기와 김이 오르는 찻잔
  "cheonma-tea-house": {
    font: "serif", bg: ["#e9e4d2", "#b9c4a6"], ink: "#24352a", accent: "#a8472f",
    back: () => `<path d="M0 520 130 390 230 480 350 350 470 470 600 380V900H0Z" fill="#7d9478" opacity=".5"/><path d="M0 640 160 540 320 630 460 550 600 620V900H0Z" fill="#48624f"/>`,
    mark: (c) => `<g transform="translate(-60 -406) scale(1.2)"><path d="M215 665H385Q382 765 300 765T215 665Z" fill="#fbf8ee"/><path d="M385 684q48 0 42 32t-56 24" fill="none" stroke="#fbf8ee" stroke-width="12"/><path d="M195 780H405" stroke="${c.accent}" stroke-width="12" stroke-linecap="round"/>
      <g fill="none" stroke="${c.ink}" stroke-width="8" stroke-linecap="round" opacity=".75"><path d="M265 640q-22-30 0-58t0-52"/><path d="M325 640q-22-30 0-58t0-52"/></g></g>`,
  },
  // 붉은 줄이 그어진 장부와 깃펜
  "divorce-ledger-duchess": {
    font: "serif", bg: ["#8a2742", "#3d0d1d"], ink: "#fbeee6", accent: "#e9b872",
    back: (c) => `<circle cx="300" cy="385" r="235" fill="${c.accent}" opacity=".1"/>`,
    mark: (c) => `<g transform="translate(-45 -365) scale(1.13)"><g transform="rotate(-6 300 665)"><rect x="180" y="545" width="240" height="250" rx="8" fill="${c.ink}"/><path d="M212 545V795" stroke="${c.accent}" stroke-width="6"/>
      ${range(6).map((i) => `<path d="M232 ${585 + i * 34}H${i === 3 ? 400 : 392}" stroke="${i === 3 ? "#d22c3f" : "#8f7a72"}" stroke-width="${i === 3 ? 12 : 5}"/>`).join("")}</g>
      <path d="M455 520Q380 590 350 715L362 722Q440 640 455 520Z" fill="${c.accent}"/><path d="M356 718 344 752" stroke="${c.accent}" stroke-width="7"/></g>`,
  },
  // 아래로 좁아지는 심연과 주황색 귀환 끈
  "seoul-abyss-dispatch": {
    font: "sans", bg: ["#17405a", "#04090f"], ink: "#f4f8fa", accent: "#ff7a1a",
    back: () => "",
    mark: (c) => `<g transform="translate(0 -265)">${range(6).map((i) => `<ellipse cx="300" cy="${555 + i * 42}" rx="${225 - i * 35}" ry="${58 - i * 8}" fill="${["#2a6a8b", "#1f536f", "#163e55", "#0f2c3e", "#081a26", "#020609"][i]}"/>`).join("")}
      <path d="M300 485V755" stroke="${c.accent}" stroke-width="14"/><circle cx="300" cy="782" r="28" fill="none" stroke="${c.accent}" stroke-width="15"/></g>`,
  },
  // 달 뒤편의 등대 불빛
  "lagrange-lighthouse": {
    font: "sans", bg: ["#24266a", "#070716"], ink: "#eef0ff", accent: "#ffd76a",
    back: () => `${range(50).map((i) => `<circle cx="${(i * 197) % 600}" cy="${(i * 113) % 900}" r="${1.5 + (i % 3)}" fill="#fff" opacity="${0.25 + (i % 4) * 0.15}"/>`).join("")}<circle cx="110" cy="690" r="230" fill="#3b3e85"/><circle cx="60" cy="570" r="28" fill="#2e316e"/><circle cx="190" cy="620" r="42" fill="#2e316e"/>`,
    mark: (c) => `<g transform="translate(-190 -498) scale(1.3)"><path d="M392 610 100 480V680Z" fill="${c.accent}" opacity=".4"/>
      <path d="M375 790 388 640H428L441 790Z" fill="${c.ink}"/><rect x="380" y="592" width="56" height="44" rx="6" fill="${c.accent}"/><path d="M368 592 408 552 448 592Z" fill="${c.ink}"/><ellipse cx="408" cy="705" rx="98" ry="22" fill="none" stroke="${c.accent}" stroke-width="9"/></g>`,
  },
  // 증기기관차 정면과 김
  "joseon-steam-bureau": {
    font: "serif", bg: ["#e0ac4c", "#a65a1c"], ink: "#24140a", accent: "#7a1f16",
    back: () => `<path d="M230 900 285 520H315L370 900Z" fill="#7d4315" opacity=".45"/>`,
    mark: (c) => `<g transform="translate(0 -285)"><g fill="#fff3d6"><circle cx="368" cy="522" r="28"/><circle cx="415" cy="506" r="40"/><circle cx="476" cy="514" r="31"/></g>
      <rect x="318" y="535" width="38" height="70" fill="${c.ink}"/><circle cx="300" cy="680" r="104" fill="${c.ink}"/><circle cx="300" cy="680" r="73" fill="none" stroke="#e8c983" stroke-width="9"/><circle cx="300" cy="680" r="28" fill="#ffe9ae"/>
      <path d="M185 782H415L455 838H145Z" fill="${c.accent}"/>${range(8).map((i) => `<path d="${ray(300, 680, 36, 62, i * 45)}" stroke="#e8c983" stroke-width="8"/>`).join("")}</g>`,
  },
  // 벨벳 커튼 사이의 바늘과 금실, 초승달
  "midnight-velvet-atelier": {
    font: "serif", bg: ["#5c2562", "#170a1e"], ink: "#f8e9ee", accent: "#e2b36b",
    back: () => `<g fill="none" stroke="#7a3a7d" stroke-width="13" opacity=".55">${curtain}</g>`,
    mark: (c) => `<g transform="translate(-24 -355) scale(1.08)"><path d="M405 545A62 62 0 1 0 440 655 50 50 0 1 1 405 545Z" fill="${c.accent}"/><path d="M185 800 345 560" stroke="${c.ink}" stroke-width="14" stroke-linecap="round"/><path d="M333 578 342 564" stroke="#170a1e" stroke-width="5"/>
      <path d="M338 570C250 510 170 590 235 650S420 700 350 770 200 810 150 760" fill="none" stroke="${c.accent}" stroke-width="8" stroke-linecap="round"/></g>`,
  },
};

const nm = (p) => pathToFileURL(join(ROOT, "node_modules", p)).href;

const FONTS = `<link rel="stylesheet" href="${nm("@fontsource/nanum-myeongjo/800.css")}"><link rel="stylesheet" href="${nm("pretendard/dist/web/static/pretendard.css")}">`;

function coverSvg(d) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900"><defs><linearGradient id="g" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="${d.bg[0]}"/><stop offset="1" stop-color="${d.bg[1]}"/></linearGradient></defs>
<rect width="600" height="900" fill="url(#g)"/>${d.back(d)}${d.mark(d)}</svg>`;
}

const coverHtml = (d) => `<!doctype html><meta charset="utf-8"><style>html,body{margin:0}svg{display:block;width:600px;height:900px}</style>${coverSvg(d)}`;

const DEFAULT_DESIGN = { font: "sans", bg: ["#2b2f38", "#121418"], ink: "#ffffff", accent: "#ffd200" };

// 링크 미리보기(OG)는 그림만 따로 퍼지기도 하므로 지금의 표지 파일 옆에 제목·필명을 쓴다. 표지를 바꾸면 다시 만들면 된다.
function ogHtml(work) {
  const d = DESIGNS[work.id] || DEFAULT_DESIGN;
  const cover = pathToFileURL(join(OUT, `${work.id}.jpg`)).href;
  return `<!doctype html><meta charset="utf-8">${FONTS}<style>html,body{margin:0}body{width:1200px;height:630px;display:flex;overflow:hidden;color:${d.ink};background:linear-gradient(120deg,${d.bg[0]},${d.bg[1]});font-family:Pretendard;word-break:keep-all}
img{width:420px;height:630px;object-fit:cover;flex:none}main{flex:1;padding:70px 64px;display:flex;flex-direction:column;box-sizing:border-box}h1{font:800 82px/1.2 ${d.font === "serif" ? "'Nanum Myeongjo'" : "Pretendard"};letter-spacing:-3px;margin:auto 0 28px;text-wrap:balance}p{margin:0;font-size:32px;font-weight:600}i{display:block;width:72px;height:6px;background:${d.accent};margin-bottom:28px}small{margin-top:auto;font-size:28px;font-weight:800}</style>
<img src="${cover}"><main><h1>${work.title}</h1><i></i><p>${work.author} · ${work.genres.join(", ")}</p><small>Novels&amp;Toons</small></main>`;
}

function siteOgHtml(works) {
  const tiles = works.slice(0, 6).map((w) => `<img src="${pathToFileURL(join(OUT, `${w.id}.jpg`)).href}">`).join("");
  return `<!doctype html><meta charset="utf-8">${FONTS}<style>html,body{margin:0}body{width:1200px;height:630px;overflow:hidden;background:#131313;color:#fff;font-family:Pretendard;text-align:center;word-break:keep-all}div{display:flex}img{width:200px;height:300px;object-fit:cover}h1{font-size:92px;font-weight:900;letter-spacing:-3px;margin:62px 0 18px;line-height:1.1}p{margin:0;font-size:36px;color:#ddd;font-weight:600}</style><div>${tiles}</div><h1>Novels&amp;Toons</h1><p>직접 쓰고 연재하는 웹소설·웹툰 서재</p>`;
}

async function main(argv) {
  const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1] : null;
  const force = argv.includes("--force");
  const ogOnly = argv.includes("--og-only");
  const published = JSON.parse(readFileSync(join(ROOT, "src", "lib", "catalog.json"), "utf8")).filter((w) => w.published !== false);
  const works = published.filter((w) => !only || w.id === only);
  if (!works.length) throw new Error(`공개 작품이 아니에요: ${only}`);
  mkdirSync(OUT, { recursive: true });
  mkdirSync(OG, { recursive: true });
  const dir = mkdtempSync(join(tmpdir(), "covers-"));
  const b = await launch({ width: 600, height: 900 });
  const shoot = async (html, dest, width, height) => {
    const page = join(dir, "page.html");
    writeFileSync(page, html);
    await b.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
    await b.goto(pathToFileURL(page).href);
    await b.evaluate("document.fonts.ready.then(() => true)");
    if (await b.evaluate("[...document.fonts].some((f) => f.status === 'error')")) throw new Error("글꼴을 불러오지 못했어요. npm install을 먼저 실행해 주세요.");
    if (await b.evaluate("[...document.images].some((i) => !i.naturalWidth)")) throw new Error(`표지 그림을 읽지 못했어요: ${dest}`);
    const { data } = await b.send("Page.captureScreenshot", { format: "jpeg", quality: 88 });
    const buf = Buffer.from(data, "base64");
    writeFileSync(dest, buf);
    console.log(`${dest.slice(ROOT.length + 1)}  ${Math.round(buf.length / 1024)} KB`);
  };
  try {
    for (const w of works) {
      const cover = join(OUT, `${w.id}.jpg`);
      if (!ogOnly && DESIGNS[w.id]) {
        if (!force && existsSync(cover)) console.log(`건너뜀(이미 있음) public/covers/${w.id}.jpg`);
        else await shoot(coverHtml(DESIGNS[w.id]), cover, 600, 900);
      }
      if (existsSync(cover)) await shoot(ogHtml(w), join(OG, `${w.id}.jpg`), 1200, 630);
      else console.log(`표지가 없어 건너뜀 public/og/${w.id}.jpg`);
    }
    const ready = published.filter((w) => existsSync(join(OUT, `${w.id}.jpg`)));
    if (ready.length) await shoot(siteOgHtml(ready), join(OG, "site.jpg"), 1200, 630);
  } finally {
    await b.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
