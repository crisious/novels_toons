#!/usr/bin/env node
// 소설 임시 표지(글자 없는 상징 그림)를 public/covers/<id>.jpg (600×900)로, 제목을 넣은 링크 미리보기 그림을
// public/og/<id>.jpg (1200×630)와 public/og/site.jpg로 만든다. 헤드리스 Chrome만 있으면 된다.
// 사용법: npm run covers:temp [-- --only <id>] [-- --force] [-- --og-only]
// --only를 쓰면 사이트 공통 그림(site.jpg)은 그대로 둔다.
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
  // 서리 낀 냉동창고 통로 끝의 빈 칸과 그 앞의 노란 상자
  "the-keeper": {
    font: "sans", bg: ["#d3ecf5", "#5f9fbd"], ink: "#0d2c3d", accent: "#ffc928",
    back: () => `<path d="M0 0 200 250V470L0 900Z" fill="#8fc0d6"/><path d="M600 0 400 250V470L600 900Z" fill="#7fb3cb"/><path d="M200 470H400L600 900H0Z" fill="#eaf7fb"/>
      <g stroke="#f4fbfe" stroke-width="9">${[0.2, 0.5, 0.8].map((t) => `<path d="M0 ${900 * t} 200 ${250 + 220 * t}M600 ${900 * t} 400 ${250 + 220 * t}"/>`).join("")}${[60, 125, 170].map((x) => `<path d="M${x} ${x * 1.25}V${900 - x * 2.15}M${600 - x} ${x * 1.25}V${900 - x * 2.15}"/>`).join("")}</g>
      ${range(40).map((i) => `<circle cx="${Math.round(i * 370.8) % 600}" cy="${i * 22 + 10}" r="${2 + (i % 4)}" fill="#fff" opacity="${0.4 + (i % 3) * 0.2}"/>`).join("")}`,
    mark: (c) => `<rect x="200" y="250" width="200" height="220" fill="${c.ink}"/><rect x="234" y="290" width="132" height="180" fill="none" stroke="#d3ecf5" stroke-width="7" stroke-dasharray="20 14"/>
      <rect x="222" y="410" width="156" height="136" rx="6" fill="${c.accent}"/><path d="M222 452H378M300 410V452" stroke="#a86f00" stroke-width="9"/>`,
  },
  // 비 오는 밤, 살 하나가 휜 초록 우산
  "the-restorer": {
    font: "serif", bg: ["#38322c", "#14110f"], ink: "#f6ead6", accent: "#f0a63c",
    back: (c) => `<circle cx="300" cy="380" r="290" fill="${c.accent}" opacity=".13"/><circle cx="300" cy="380" r="205" fill="${c.accent}" opacity=".16"/><g stroke="#cfd9d6" stroke-width="4" stroke-linecap="round" opacity=".38">${range(46).map((i) => `<path d="M${Math.round(i * 370.8) % 600} ${i * 19 + 5}l-9 40"/>`).join("")}</g>`,
    mark: (c) => `<path d="M300 385V515q0 34-32 34t-32-30" fill="none" stroke="${c.ink}" stroke-width="13" stroke-linecap="round"/><path d="M300 222V250" stroke="${c.ink}" stroke-width="12" stroke-linecap="round"/>
      <path d="M100 400C112 300 198 242 300 242S470 292 484 372L516 354 474 424Q440 380 400 400 350 364 300 400 250 364 200 400 150 364 100 400Z" fill="#2f9a62"/>
      <g fill="none" stroke="#14593a" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"><path d="M300 246Q216 300 200 398M300 246V398M300 246Q386 300 400 398"/></g><path d="M300 246Q440 278 478 372L522 348" fill="none" stroke="${c.accent}" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>`,
  },
  // 동트는 아파트 단지 앞, 옆구리가 찌그러진 양동이
  "the-second-lion": {
    font: "sans", bg: ["#3b5570", "#f3a07a"], ink: "#fff6ec", accent: "#ffe08a",
    back: () => `<g fill="#2b3a50">${[[0, 430, 90], [104, 350, 84], [202, 470, 96], [312, 390, 84], [410, 455, 88], [512, 340, 88]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${900 - y}"/>`).join("")}</g><g fill="#ffe08a">${[[126, 380], [334, 420], [540, 372], [24, 462]].map(([x, y]) => `<rect x="${x}" y="${y}" width="16" height="20"/>`).join("")}</g><path d="M0 560H600V900H0Z" fill="#1e2838"/>`,
    mark: () => `<ellipse cx="300" cy="556" rx="150" ry="18" fill="#0f1622"/><path d="M172 318C172 190 428 190 428 318" fill="none" stroke="#f7fafc" stroke-width="11"/>
      <path d="M168 320 206 552H394L404 490 362 446 420 396 432 320Z" fill="#c3ced8"/><path d="M404 490 362 446 420 396 398 446Z" fill="#6f7f8f"/><path d="M196 350 226 530" stroke="#f7fafc" stroke-width="13" stroke-linecap="round"/>
      <ellipse cx="300" cy="320" rx="132" ry="30" fill="#4d5c6c" stroke="#f7fafc" stroke-width="11"/>`,
  },
  // 눈밭에 혼자 녹은 검은 동그라미와 가는 김
  "two-shovels": {
    font: "serif", bg: ["#8d9bab", "#f4f6f8"], ink: "#1d2733", accent: "#4a5a6c",
    back: () => `<path d="M0 330 140 190 250 290 400 150 600 320V900H0Z" fill="#76869a"/><path d="M0 400Q170 330 330 375T600 350V900H0Z" fill="#f7f9fb"/><path d="M0 660Q220 590 600 700V900H0Z" fill="#dfe6ed"/>${range(36).map((i) => `<circle cx="${(i * 173) % 600}" cy="${(i * 89) % 340}" r="${2 + (i % 3)}" fill="#fff" opacity=".8"/>`).join("")}`,
    mark: () => `<ellipse cx="300" cy="500" rx="126" ry="46" fill="#cbd5df"/><ellipse cx="300" cy="502" rx="104" ry="35" fill="#11161c"/><path d="M300 486C262 440 338 400 302 350S326 270 300 226" fill="none" stroke="#fff" stroke-width="20" stroke-linecap="round" opacity=".55"/><path d="M300 486C262 440 338 400 302 350S326 270 300 226" fill="none" stroke="#5d6d7f" stroke-width="7" stroke-linecap="round"/>`,
  },
  // 동짓날 밤, 뚜껑 열린 수도계량기함 속 손전등 불빛과 붉은 별침, 쇠갈고리
  "all-is-well": {
    font: "serif", bg: ["#192436", "#090e18"], ink: "#eef2f6", accent: "#e24a3f",
    back: () => `${range(34).map((i) => `<circle cx="${(i * 179) % 600}" cy="${(i * 97) % 360}" r="${1.2 + (i % 3) * 0.6}" fill="#cbd5e1" opacity="${0.14 + (i % 4) * 0.06}"/>`).join("")}<path d="M0 590H600V900H0Z" fill="#0c121e" opacity=".7"/><path d="M0 645H600M0 715H600M0 795H600" stroke="#1e293b" stroke-width="2" opacity=".45"/>`,
    mark: (c) => `<g>
      <path d="M168 264L194 218H406L432 264Z" fill="#273549" stroke="#5b6f89" stroke-width="6" stroke-linejoin="round"/>
      <ellipse cx="300" cy="240" rx="18" ry="6" fill="#0d1524" stroke="#5b6f89" stroke-width="3"/>
      <rect x="150" y="264" width="300" height="270" rx="18" fill="#0b111c" stroke="#475970" stroke-width="11"/>
      <rect x="166" y="280" width="268" height="238" rx="10" fill="#070b13" stroke="#243245" stroke-width="4"/>
      <path d="M0 130L425 322L280 518L0 250Z" fill="#f7da88" opacity=".11"/>
      <circle cx="300" cy="399" r="120" fill="#f7da88" opacity=".15"/>
      <circle cx="300" cy="399" r="96" fill="#2c3b4f" stroke="#7d90a8" stroke-width="9"/>
      <circle cx="300" cy="399" r="80" fill="#dce5ee" stroke="#1a2433" stroke-width="5"/>
      <circle cx="300" cy="399" r="76" fill="#f9e29c" opacity=".34"/>
      ${range(12).map((i) => `<path d="${ray(300, 399, 63, 72, i * 30)}" stroke="#64748b" stroke-width="${i % 3 === 0 ? 4 : 2.5}" stroke-linecap="round"/>`).join("")}
      <circle cx="300" cy="399" r="54" fill="none" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 6"/>
      <g transform="translate(300 399)">
        <circle r="32" fill="${c.accent}" opacity=".18"/>
        <polygon points="0,-32 8,-10 28,-16 14,0 28,16 8,10 0,32 -8,10 -28,16 -14,0 -28,-16 -8,-10" fill="${c.accent}" stroke="#8c1d18" stroke-width="2.5" stroke-linejoin="round"/>
        <circle r="6" fill="#fff1ed"/>
      </g>
      <path d="M242 355A70 70 0 0 1 344 338" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" opacity=".55"/>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M404 294C410 272 426 260 444 264L492 426M464 434L518 418" stroke="#090e18" stroke-width="18" opacity=".6"/>
        <path d="M404 294C410 272 426 260 444 264L492 426M464 434L518 418" stroke="#cbd5e1" stroke-width="10"/>
        <path d="M407 290C412 273 426 263 442 266L490 424" stroke="#f8fafc" stroke-width="3" opacity=".65"/>
      </g>
    </g>`,
  },
  // 어두운 겨울밤 가마의 푸른 불꽃빛을 받는 깨진 청빛 도자기 조각 받침 위 재유 머그잔(굽 안쪽 엄지 자국 홈, 무문자)
  "the-pieces": {
    font: "serif", bg: ["#162336", "#070c16"], ink: "#eef4fa", accent: "#60b6f5",
    back: () => `<radialGradient id="kilnGlow" cx="48%" cy="46%" r="48%"><stop offset="0%" stop-color="#3b9eff" stop-opacity=".28"/><stop offset="55%" stop-color="#1d4ed8" stop-opacity=".1"/><stop offset="100%" stop-color="#070c16" stop-opacity="0"/></radialGradient>
      <rect width="600" height="900" fill="url(#kilnGlow)"/>
      ${range(30).map((i) => `<circle cx="${(i * 191 + 47) % 600}" cy="${(i * 103 + 29) % 540}" r="${1.1 + (i % 3) * 0.7}" fill="#bae6fd" opacity="${0.14 + (i % 4) * 0.07}"/>`).join("")}
      <path d="M0 580H600V900H0Z" fill="#090f1b" opacity=".82"/>
      <path d="M0 580H600" stroke="#243a58" stroke-width="3" opacity=".55"/>`,
    mark: () => `<g>
      <defs><radialGradient id="piecesAura" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#38bdf8" stop-opacity=".22"/><stop offset="65%" stop-color="#38bdf8" stop-opacity=".06"/><stop offset="100%" stop-color="#38bdf8" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="300" cy="516" rx="176" ry="26" fill="#040810" opacity=".75"/>
      <ellipse cx="290" cy="408" rx="185" ry="155" fill="url(#piecesAura)"/>
      <g>
        <path d="M168 492L224 468L318 474L394 458L438 488L406 520L272 528L182 514Z" fill="#46769e" stroke="#89c4ee" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M168 492L224 468L318 474L286 502L190 506Z" fill="#7ab8e3" opacity=".6"/>
        <path d="M182 514L272 528L406 520L438 488L434 504L402 532L270 538L182 524Z" fill="#b7afa1" stroke="#64748b" stroke-width="2" stroke-linejoin="round"/>
        <path d="M126 510L164 498L178 518L142 526Z" fill="#5e93bf" stroke="#93c5fd" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M432 514L468 504L480 520L446 528Z" fill="#477298" stroke="#93c5fd" stroke-width="2.5" stroke-linejoin="round"/>
      </g>
      <g transform="rotate(-12 300 400)">
        <path d="M382 292C444 288 452 396 380 408" fill="none" stroke="#9e9688" stroke-width="26" stroke-linecap="round"/>
        <path d="M384 294C438 292 444 392 380 404" fill="none" stroke="#cdc5b7" stroke-width="14" stroke-linecap="round"/>
        <path d="M384 292C424 292 436 334 426 368" fill="none" stroke="#7cc4f8" stroke-width="5" stroke-linecap="round" opacity=".55"/>
        <path d="M210 264L218 438C220 472 374 472 376 438L384 264Z" fill="#c7bfb0" stroke="#7c8798" stroke-width="4" stroke-linejoin="round"/>
        <path d="M210 264L218 438C220 462 276 468 292 465C268 412 278 338 258 264Z" fill="#5b9bd5" opacity=".48"/>
        <path d="M212 278C236 322 232 390 250 456" fill="none" stroke="#93d5ff" stroke-width="10" stroke-linecap="round" opacity=".55"/>
        <path d="M336 266L330 456C358 452 374 446 376 436L384 264Z" fill="#475569" opacity=".32"/>
        <ellipse cx="297" cy="264" rx="87" ry="22" fill="#324155" stroke="#d9d2c4" stroke-width="6"/>
        <ellipse cx="297" cy="266" rx="76" ry="15" fill="#172233"/>
        <ellipse cx="297" cy="444" rx="70" ry="24" fill="#d8cfc0" stroke="#8c8374" stroke-width="7"/>
        <ellipse cx="297" cy="445" rx="54" ry="17" fill="#aba293" stroke="#7a7264" stroke-width="3"/>
        <ellipse cx="293" cy="446" rx="18" ry="9" fill="#6f665a" stroke="#574f45" stroke-width="2"/>
        <path d="M281 444C287 439 299 439 305 444" fill="none" stroke="#423b33" stroke-width="2.5" stroke-linecap="round"/>
      </g>
    </g>`,
  },
  // 어두운 밤 작업실 위 붉은 잔열이 배어 나오는 검은 AI 가속기 보드 트레이, 빈 은색 스티커, 끝이 그을린 노란 쪽지(무문자)
  "while-its-warm": {
    font: "sans", bg: ["#1d191a", "#090809"], ink: "#f6efe9", accent: "#e85d3f",
    back: () => `<radialGradient id="heatGlow" cx="50%" cy="44%" r="44%"><stop offset="0%" stop-color="#ea4c23" stop-opacity=".3"/><stop offset="55%" stop-color="#991b1b" stop-opacity=".12"/><stop offset="100%" stop-color="#090809" stop-opacity="0"/></radialGradient>
      <rect width="600" height="900" fill="url(#heatGlow)"/>
      <path d="M0 578H600V900H0Z" fill="#0b090a" opacity=".88"/>
      <path d="M0 578H600M0 640H600M0 715H600" stroke="#292123" stroke-width="2" opacity=".5"/>`,
    mark: () => `<g>
      <ellipse cx="300" cy="522" rx="185" ry="20" fill="#050404" opacity=".8"/>
      <g fill="none" stroke="#f97316" stroke-width="5" stroke-linecap="round" opacity=".24">
        <path d="M210 286C198 256 222 242 212 214"/>
        <path d="M292 276C280 244 306 230 294 202"/>
        <path d="M366 286C354 258 378 242 368 216"/>
      </g>
      <g transform="rotate(-7 300 400)">
        <rect x="116" y="294" width="356" height="204" rx="14" fill="#181b21" stroke="#474d59" stroke-width="7"/>
        <rect x="132" y="310" width="324" height="172" rx="8" fill="#101217" stroke="#2d323d" stroke-width="3"/>
        <rect x="148" y="324" width="218" height="144" rx="6" fill="#231210"/>
        ${range(11).map((i) => `<rect x="${156 + i * 19}" y="328" width="10" height="136" rx="2" fill="#22262e" stroke="#363c48" stroke-width="1.5"/>`).join("")}
        ${range(10).map((i) => `<path d="M${170 + i * 19} 332V460" stroke="#f05a28" stroke-width="4" opacity="${0.34 + (i % 3) * 0.16}"/>`).join("")}
        <rect x="148" y="324" width="218" height="144" rx="6" fill="none" stroke="#ef4444" stroke-width="2.5" opacity=".5"/>
        <rect x="380" y="326" width="62" height="140" rx="5" fill="#1a1e26" stroke="#3b4252" stroke-width="2.5"/>
        <circle cx="411" cy="364" r="19" fill="#111319" stroke="#525b6e" stroke-width="4"/>
        <circle cx="411" cy="364" r="7" fill="#d94826" opacity=".8"/>
        <circle cx="411" cy="428" r="19" fill="#111319" stroke="#525b6e" stroke-width="4"/>
        <circle cx="411" cy="428" r="7" fill="#f97316" opacity=".65"/>
        <g>
          <path d="M124 440L212 440L212 478L124 478Z" fill="#cfd6df" stroke="#94a3b8" stroke-width="2.5"/>
          <path d="M138 440L164 440L148 478L124 478Z" fill="#f8fafc" opacity=".55"/>
          <path d="M196 440L212 440L212 456Z" fill="#64748b"/>
          <path d="M196 440L212 456L196 456Z" fill="#e2e8f0"/>
        </g>
        <g transform="translate(382 252) rotate(11)">
          <path d="M0 0H108V104C94 108 78 96 64 104C44 106 18 104 0 100Z" fill="#f4ca52" stroke="#ca8a04" stroke-width="2.5" stroke-linejoin="round"/>
          <path d="M62 103C78 95 94 107 108 104V72C94 84 82 94 62 103Z" fill="#8c4318" opacity=".88"/>
          <path d="M84 102C94 101 102 105 108 104V86C99 93 92 98 84 102Z" fill="#3f1a08" opacity=".92"/>
        </g>
      </g>
    </g>`,
  },
  // 어두운 야간 사무실 위 세로 직사각형 모니터 프레임, 오른쪽 위 에메랄드 초록 표시등 점 하나(무문자·무숫자), 하단 베젤 유선 헤드셋
  "proof-of-life": {
    font: "sans", bg: ["#111c2b", "#060a12"], ink: "#eaf3f8", accent: "#2dd49c",
    back: () => `<g stroke="#1b2a40" stroke-width="5" opacity=".48">${range(14).map((i) => `<path d="M0 ${48 + i * 38}H94M506 ${48 + i * 38}H600"/>`).join("")}</g>
      <path d="M0 584H600V900H0Z" fill="#070b14" opacity=".86"/>
      <path d="M0 584H600" stroke="#1e2f46" stroke-width="3" opacity=".6"/>`,
    mark: () => `<g>
      <ellipse cx="300" cy="542" rx="140" ry="15" fill="#03060c" opacity=".85"/>
      <rect x="274" y="492" width="52" height="46" rx="4" fill="#1e293b"/>
      <rect x="228" y="528" width="144" height="14" rx="7" fill="#2c3b52"/>
      <rect x="174" y="212" width="252" height="288" rx="18" fill="#243247" stroke="#475c78" stroke-width="7"/>
      <rect x="192" y="230" width="216" height="252" rx="9" fill="#0a1320" stroke="#18273b" stroke-width="3"/>
      <rect x="192" y="230" width="216" height="252" rx="9" fill="#10b981" opacity=".04"/>
      <g fill="none" stroke="#334b68" stroke-width="3.5" stroke-linecap="round" opacity=".7">
        <path d="M222 274V254H242"/>
        <path d="M358 254H378V274"/>
        <path d="M222 436V456H242"/>
        <path d="M358 456H378V436"/>
      </g>
      <circle cx="300" cy="340" r="40" fill="none" stroke="#22364f" stroke-width="3" stroke-dasharray="7 7" opacity=".7"/>
      <circle cx="378" cy="258" r="24" fill="#10b981" opacity=".2"/>
      <circle cx="378" cy="258" r="13" fill="#10b981" opacity=".45"/>
      <circle cx="378" cy="258" r="7.5" fill="#34d399"/>
      <circle cx="376" cy="256" r="2.6" fill="#d1fae5"/>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M372 486C420 518 452 510 472 542" stroke="#1e293b" stroke-width="6"/>
        <path d="M236 492C236 446 376 444 378 492" stroke="#090e17" stroke-width="18" opacity=".65"/>
        <path d="M236 492C236 446 376 444 378 492" stroke="#94a3b8" stroke-width="10"/>
        <path d="M254 468C284 452 332 452 360 468" stroke="#cbd5e1" stroke-width="4" opacity=".6"/>
        <rect x="218" y="476" width="32" height="44" rx="14" fill="#1e293b" stroke="#64748b" stroke-width="4"/>
        <rect x="224" y="484" width="12" height="28" rx="6" fill="#475569"/>
        <rect x="362" y="476" width="32" height="44" rx="14" fill="#1e293b" stroke="#64748b" stroke-width="4"/>
        <rect x="376" y="484" width="12" height="28" rx="6" fill="#475569"/>
        <path d="M366 510C342 524 318 524 294 516" stroke="#cbd5e1" stroke-width="4.5"/>
        <circle cx="290" cy="515" r="5.5" fill="#e2e8f0" stroke="#475569" stroke-width="2"/>
      </g>
    </g>`,
  },
  // 어두운 밤 짙은 안개 나루 끝, 바깥 가장자리가 하얀 빛 알갱이로 흩어지는 1인용 석조 아치 문과 문틈의 옅은 금빛(무문자)
  "not-leaving": {
    font: "serif", bg: ["#161b29", "#070910"], ink: "#f2efe6", accent: "#e5c67a",
    back: () => `<g opacity=".28">
        <ellipse cx="140" cy="520" rx="220" ry="44" fill="#4b5875"/>
        <ellipse cx="470" cy="540" rx="230" ry="48" fill="#3f4b66"/>
        <ellipse cx="300" cy="585" rx="340" ry="52" fill="#2c354c"/>
      </g>
      <path d="M160 546H440L560 900H40Z" fill="#0b0f19" opacity=".82"/>
      <g stroke="#222a3d" stroke-width="2.5" opacity=".55">
        <path d="M140 594H460M118 650H482M94 714H506M68 784H532"/>
      </g>`,
    mark: () => `<g>
      <defs><radialGradient id="archAura" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fde68a" stop-opacity=".22"/><stop offset="55%" stop-color="#fde68a" stop-opacity=".07"/><stop offset="100%" stop-color="#fde68a" stop-opacity="0"/></radialGradient></defs>
      <ellipse cx="300" cy="390" rx="175" ry="180" fill="url(#archAura)"/>
      <path d="M294 534L324 534L368 584L266 584Z" fill="#f5d478" opacity=".18"/>
      <path d="M222 534V332A78 78 0 0 1 378 332V534H344V336A44 44 0 0 0 256 336V534Z" fill="#3a4358" stroke="#64718c" stroke-width="4" stroke-linejoin="round"/>
      <path d="M256 534V336A44 44 0 0 1 344 336V534Z" fill="#090c14"/>
      <path d="M300 296A44 44 0 0 1 344 336V534H306V296Z" fill="#f9e29c" opacity=".92"/>
      <path d="M312 304A36 36 0 0 1 340 336V534H320V304Z" fill="#fffbeb" opacity=".85"/>
      <path d="M256 534V336A44 44 0 0 1 304 293L314 300V534Z" fill="#181f2e" stroke="#475569" stroke-width="3"/>
      <path d="M312 300V534" stroke="#fde68a" stroke-width="4.5" opacity=".95"/>
      <g fill="#f1f5f9">
        ${[
          [214, 318, 4.5, 0.85], [198, 304, 3.2, 0.72], [180, 294, 2.2, 0.52],
          [206, 356, 3.8, 0.78], [188, 368, 2.6, 0.56], [170, 382, 1.8, 0.38],
          [212, 418, 4.0, 0.82], [192, 434, 2.8, 0.58], [174, 448, 2.0, 0.4],
          [214, 476, 3.5, 0.74], [194, 492, 2.4, 0.48],
          [242, 260, 4.2, 0.86], [224, 242, 3.0, 0.65], [208, 228, 2.0, 0.42],
          [300, 244, 4.0, 0.82], [306, 224, 2.8, 0.58], [286, 232, 2.4, 0.52],
          [358, 260, 4.2, 0.86], [376, 244, 3.0, 0.66], [394, 232, 2.0, 0.42],
          [386, 316, 4.6, 0.88], [404, 304, 3.2, 0.72], [424, 292, 2.2, 0.48],
          [392, 366, 4.0, 0.8], [412, 376, 2.8, 0.56], [432, 388, 1.8, 0.38],
          [388, 424, 3.8, 0.78], [408, 438, 2.6, 0.54], [428, 454, 1.8, 0.36],
          [386, 482, 3.4, 0.72], [406, 496, 2.2, 0.46],
        ].map(([x, y, r, o]) => `<circle cx="${x}" cy="${y}" r="${r}" opacity="${o}"/>`).join("")}
      </g>
      <ellipse cx="300" cy="542" rx="185" ry="20" fill="#64748b" opacity=".24"/>
    </g>`,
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
    if (ready.length && !only) await shoot(siteOgHtml(ready), join(OG, "site.jpg"), 1200, 630);
  } finally {
    await b.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e.message);
  process.exit(1);
});
