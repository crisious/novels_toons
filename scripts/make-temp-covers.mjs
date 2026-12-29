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
  // 어두운 밤 안개 낀 저수지 수면의 동그란 물결, 흙둑 위 비스듬히 박힌 빈 철제 표지판, 멀리 마주 비치는 두 불빛 반사(무문자)
  "no-crocodile": {
    font: "serif", bg: ["#13222b", "#060b10"], ink: "#eef5f2", accent: "#e8b85a",
    back: () => `<defs>
        <radialGradient id="ncGlowL" cx="22%" cy="35%" r="26%"><stop offset="0%" stop-color="#f5c96b" stop-opacity=".28"/><stop offset="100%" stop-color="#060b10" stop-opacity="0"/></radialGradient>
        <radialGradient id="ncGlowR" cx="56%" cy="35%" r="24%"><stop offset="0%" stop-color="#f5c96b" stop-opacity=".26"/><stop offset="100%" stop-color="#060b10" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#ncGlowL)"/>
      <rect width="600" height="900" fill="url(#ncGlowR)"/>
      ${range(28).map((i) => `<circle cx="${(i * 197 + 31) % 600}" cy="${(i * 71 + 18) % 240}" r="${1 + (i % 3) * 0.5}" fill="#dbeafe" opacity="${0.12 + (i % 4) * 0.06}"/>`).join("")}
      <path d="M0 326Q110 296 220 318T440 308Q520 298 600 322V380H0Z" fill="#0d1820"/>
      <rect x="0" y="366" width="600" height="534" fill="#09131a"/>
      <g opacity=".26">
        <ellipse cx="145" cy="364" rx="210" ry="28" fill="#647d8c"/>
        <ellipse cx="455" cy="372" rx="220" ry="30" fill="#526a78"/>
        <ellipse cx="300" cy="404" rx="340" ry="32" fill="#3b5260"/>
      </g>
      <circle cx="136" cy="348" r="11" fill="#fde68a" opacity=".28"/>
      <circle cx="136" cy="348" r="4.8" fill="#fef3c7" opacity=".94"/>
      <circle cx="326" cy="348" r="11" fill="#fde68a" opacity=".28"/>
      <circle cx="326" cy="348" r="4.8" fill="#fef3c7" opacity=".94"/>
      <g fill="#f6c967">
        ${range(9).map((i) => `<rect x="${126 - i * 1.4}" y="${376 + i * 16}" width="${20 + i * 2.8}" height="${4 - i * 0.25}" rx="2" opacity="${0.46 - i * 0.042}"/>`).join("")}
        ${range(9).map((i) => `<rect x="${316 - i * 1.4}" y="${376 + i * 16}" width="${20 + i * 2.8}" height="${4 - i * 0.25}" rx="2" opacity="${0.44 - i * 0.04}"/>`).join("")}
      </g>`,
    mark: () => `<g>
      <g fill="none" stroke="#8fb3c4" stroke-linecap="round">
        <ellipse cx="242" cy="462" rx="158" ry="38" stroke-width="2.5" opacity=".24"/>
        <ellipse cx="242" cy="462" rx="122" ry="28" stroke-width="3" opacity=".38"/>
        <ellipse cx="242" cy="462" rx="86" ry="19" stroke-width="3.5" opacity=".54"/>
        <ellipse cx="242" cy="462" rx="50" ry="11" stroke-width="3" opacity=".68"/>
      </g>
      <path d="M198 463Q224 452 254 456Q276 458 290 464Q264 470 232 469Q208 469 198 463Z" fill="#17242c" stroke="#456070" stroke-width="2"/>
      <path d="M214 459Q240 455 266 460" fill="none" stroke="#7c9aa8" stroke-width="2" opacity=".45"/>
      <path d="M332 544Q384 494 454 496Q502 498 544 532V564H324Z" fill="#181f24" stroke="#2c3942" stroke-width="2.5"/>
      <path d="M350 546Q406 508 474 514Q508 518 534 544Z" fill="#11171c"/>
      <g stroke="#2c3e45" stroke-width="3" stroke-linecap="round" opacity=".8">
        <path d="M372 520Q368 498 360 486M384 514Q386 492 392 480M484 512Q492 492 500 482M496 516Q506 500 512 490"/>
      </g>
      <g transform="rotate(8 430 492)">
        <rect x="424" y="346" width="13" height="172" rx="3" fill="#475569" stroke="#1e293b" stroke-width="2"/>
        <rect x="427" y="348" width="3.5" height="166" fill="#94a3b8" opacity=".45"/>
        <rect x="358" y="250" width="146" height="106" rx="10" fill="#cbd5e1" stroke="#475569" stroke-width="6"/>
        <rect x="366" y="258" width="130" height="90" rx="6" fill="#dce4ec" stroke="#94a3b8" stroke-width="2.5"/>
        <path d="M366 258H496V282L366 320Z" fill="#f8fafc" opacity=".35"/>
        <circle cx="431" cy="270" r="3.5" fill="#64748b"/>
        <circle cx="431" cy="336" r="3.5" fill="#64748b"/>
      </g>
      <ellipse cx="268" cy="512" rx="170" ry="18" fill="#647d8c" opacity=".16"/>
    </g>`,
  },
  // 어두운 밤 은은한 창빛을 받는 살짝 물결친 연두색 원고지 한 장(빈 칸 선과 짙은 볼펜 두 줄만)과 막 깎은 노란 연필(무문자)
  "struck-through": {
    font: "serif", bg: ["#161c24", "#080b10"], ink: "#f3f6ec", accent: "#e8c44a",
    back: () => `<defs>
        <linearGradient id="stWin" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#dbeafe" stop-opacity=".18"/><stop offset="60%" stop-color="#93c5fd" stop-opacity=".05"/><stop offset="100%" stop-color="#080b10" stop-opacity="0"/></linearGradient>
      </defs>
      <polygon points="0,0 380,0 560,640 0,520" fill="url(#stWin)"/>
      <path d="M0 572H600V900H0Z" fill="#0b0f15" opacity=".88"/>
      <path d="M0 572H600" stroke="#222c38" stroke-width="3" opacity=".6"/>`,
    mark: () => `<g>
      <ellipse cx="300" cy="524" rx="188" ry="20" fill="#04060a" opacity=".78"/>
      <g transform="rotate(-6 296 382)">
        <path d="M138 242Q218 232 298 244T458 240Q464 312 456 384T462 518Q380 528 298 516T136 520Q130 448 138 380T138 242Z" fill="#cfe2c6" stroke="#6d8a67" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M138 242Q218 232 298 244T458 240L456 330Q378 318 298 332T136 322Z" fill="#e6f2de" opacity=".46"/>
        <path d="M136 384Q218 398 298 382T458 388L460 448Q378 438 298 450T136 442Z" fill="#9fb996" opacity=".26"/>
        <g fill="none" stroke="#62855c" stroke-width="1.8" opacity=".55">
          ${range(8).map((r) => `<path d="M158 ${268 + r * 30}Q228 ${262 + r * 30} 298 ${270 + r * 30}T438 ${266 + r * 30}"/>`).join("")}
          ${range(8).map((r) => `<path d="M158 ${288 + r * 30}Q228 ${282 + r * 30} 298 ${290 + r * 30}T438 ${286 + r * 30}"/>`).join("")}
          ${range(8).map((r) => range(11).map((c) => `<path d="M${158 + c * 28} ${268 + r * 30}V${288 + r * 30}"/>`).join("")).join("")}
        </g>
        <g fill="none" stroke="#182a4f" stroke-linecap="round">
          <path d="M168 334Q246 329 312 336T422 332" stroke-width="4.5" opacity=".92"/>
          <path d="M166 342Q248 338 314 344T424 340" stroke-width="4.5" opacity=".92"/>
          <path d="M168 394Q232 390 296 396T388 393" stroke-width="4.2" opacity=".86"/>
          <path d="M166 402Q234 398 298 404T390 401" stroke-width="4.2" opacity=".86"/>
        </g>
      </g>
      <g transform="translate(338 432) rotate(-32)">
        <ellipse cx="4" cy="18" rx="132" ry="10" fill="#09100a" opacity=".28"/>
        <polygon points="-134,0 -92,-12 -92,12" fill="#e8c89b" stroke="#8a6a3f" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="-134,0 -116,-5.2 -116,5.2" fill="#1e242b"/>
        <rect x="-92" y="-12" width="186" height="24" fill="#f2c438" stroke="#9c7310" stroke-width="2"/>
        <rect x="-92" y="-12" width="186" height="7" fill="#fde073" opacity=".8"/>
        <rect x="-92" y="5" width="186" height="7" fill="#c79516" opacity=".75"/>
        <rect x="94" y="-12" width="22" height="24" fill="#cbd5e1" stroke="#64748b" stroke-width="2"/>
        <path d="M101 -12V12M109 -12V12" stroke="#64748b" stroke-width="1.8"/>
        <rect x="116" y="-11" width="20" height="22" rx="4" fill="#e58a8a" stroke="#9f4f4f" stroke-width="2"/>
      </g>
    </g>`,
  },
  // 어두운 밤 작업대 위 은은한 보라색 자외선 불빛을 받는 회색 8비트 게임 카트리지(무문자 라벨)와 납땜 인두 끝 송진 연기 한 줄기(무문자)
  "leftover-bytes": {
    font: "sans", bg: ["#1a1728", "#08070e"], ink: "#f2effa", accent: "#a855f7",
    back: () => `<defs>
        <radialGradient id="lbUv" cx="42%" cy="40%" r="48%"><stop offset="0%" stop-color="#a855f7" stop-opacity=".34"/><stop offset="52%" stop-color="#6d28d9" stop-opacity=".14"/><stop offset="100%" stop-color="#08070e" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#lbUv)"/>
      <path d="M0 572H600V900H0Z" fill="#0b0912" opacity=".9"/>
      <path d="M0 572H600M0 648H600" stroke="#28203c" stroke-width="2.5" opacity=".55"/>`,
    mark: () => `<g>
      <ellipse cx="252" cy="522" rx="132" ry="18" fill="#040308" opacity=".82"/>
      <ellipse cx="430" cy="526" rx="74" ry="12" fill="#040308" opacity=".75"/>
      <g transform="rotate(-4 246 392)">
        <rect x="136" y="256" width="220" height="252" rx="14" fill="#6d7280" stroke="#a78bfa" stroke-width="4"/>
        <rect x="144" y="264" width="204" height="236" rx="10" fill="#5b606e"/>
        <path d="M144 264H348V296H144Z" fill="#7c8294" opacity=".55"/>
        <g stroke="#393d4a" stroke-width="4.5" stroke-linecap="round">
          ${range(5).map((i) => `<path d="M158 ${272 + i * 7}H226"/>`).join("")}
        </g>
        <rect x="166" y="324" width="160" height="148" rx="8" fill="#464a56" stroke="#313440" stroke-width="3"/>
        <rect x="174" y="332" width="144" height="132" rx="5" fill="#e6e1d3" stroke="#9ca3af" stroke-width="2"/>
        <rect x="174" y="332" width="144" height="28" rx="3" fill="#4c3d7a" opacity=".85"/>
        <rect x="174" y="364" width="144" height="7" fill="#a855f7" opacity=".7"/>
        <path d="M174 332H318V392L174 446Z" fill="#f5f3ff" opacity=".2"/>
        <rect x="168" y="486" width="156" height="22" rx="3" fill="#2c303a" stroke="#454a59" stroke-width="2"/>
        ${range(10).map((i) => `<rect x="${178 + i * 14}" y="492" width="8" height="14" rx="1" fill="#d4a64a" opacity=".75"/>`).join("")}
      </g>
      <g>
        <path d="M396 420C382 384 424 358 402 318C384 286 422 258 408 226" fill="none" stroke="#e9d5ff" stroke-width="14" stroke-linecap="round" opacity=".18"/>
        <path d="M396 420C382 384 424 358 402 318C384 286 422 258 408 226" fill="none" stroke="#f3e8ff" stroke-width="4.5" stroke-linecap="round" opacity=".72"/>
        <circle cx="396" cy="422" r="14" fill="#fb923c" opacity=".28"/>
        <circle cx="396" cy="422" r="5" fill="#fdba74" opacity=".9"/>
        <g transform="translate(396 422) rotate(36)">
          <polygon points="0,0 24,-6 24,6" fill="#cbd5e1" stroke="#64748b" stroke-width="1.8" stroke-linejoin="round"/>
          <rect x="24" y="-7" width="64" height="14" rx="3" fill="#94a3b8" stroke="#475569" stroke-width="2"/>
          <rect x="88" y="-13" width="84" height="26" rx="9" fill="#2b243f" stroke="#7c3aed" stroke-width="2.5"/>
          <rect x="102" y="-13" width="10" height="26" fill="#a855f7" opacity=".55"/>
        </g>
      </g>
    </g>`,
  },
  // 어두운 폭풍우 밤 빗줄기 속 항만 물웅덩이에 길게 반사된 붉은 크레인 경고등과 파란·흰 가닥이 꼬인 고박 줄(무문자)
  "wind-arrived-first": {
    font: "sans", bg: ["#111924", "#06090e"], ink: "#eef3f8", accent: "#ef4444",
    back: () => `<defs>
        <radialGradient id="waRed" cx="44%" cy="28%" r="42%"><stop offset="0%" stop-color="#ef4444" stop-opacity=".36"/><stop offset="50%" stop-color="#991b1b" stop-opacity=".14"/><stop offset="100%" stop-color="#06090e" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#waRed)"/>
      <path d="M0 374H600V900H0Z" fill="#090f17"/>
      <path d="M0 374H600" stroke="#1e2d3f" stroke-width="2.5" opacity=".7"/>
      <g stroke="#202e40" stroke-width="5" opacity=".8">
        <path d="M126 374L188 188H352L292 374M164 258H326M146 314H310"/>
        <path d="M188 188L310 314M326 258L146 314M188 188H434"/>
      </g>
      <g stroke="#94b4d4" stroke-width="2.2" stroke-linecap="round" opacity=".32">
        ${range(56).map((i) => `<path d="M${(i * 173 + 23) % 640} ${(i * 97) % 860}l-26 62"/>`).join("")}
      </g>`,
    mark: () => `<g>
      <circle cx="272" cy="242" r="46" fill="#ef4444" opacity=".18"/>
      <circle cx="272" cy="242" r="22" fill="#ef4444" opacity=".42"/>
      <circle cx="272" cy="242" r="9.5" fill="#f87171"/>
      <circle cx="272" cy="242" r="4" fill="#fee2e2"/>
      <path d="M116 456Q144 402 252 396Q368 390 448 430Q496 456 462 496Q416 544 274 544Q154 544 120 500Q104 478 116 456Z" fill="#050910" stroke="#22344a" stroke-width="3.5"/>
      <path d="M138 456Q166 414 256 408Q354 402 426 436Q462 456 436 488Q396 528 274 528Q172 528 142 492Q128 474 138 456Z" fill="#0c1522"/>
      <g fill="#ef4444">
        <ellipse cx="272" cy="466" rx="28" ry="62" opacity=".24"/>
        ${range(10).map((i) => `<rect x="${254 - (i % 3) * 6}" y="${408 + i * 12}" width="${36 + (i % 3) * 12}" height="${5.5 - i * 0.25}" rx="3" opacity="${0.78 - i * 0.055}"/>`).join("")}
        ${range(8).map((i) => `<rect x="${264 - (i % 2) * 3}" y="${412 + i * 14}" width="${16 + (i % 2) * 6}" height="3" rx="1.5" fill="#fca5a5" opacity="${0.65 - i * 0.06}"/>`).join("")}
      </g>
      <g fill="none" stroke="#6484a6" stroke-width="2" opacity=".45">
        <ellipse cx="206" cy="466" rx="26" ry="7"/>
        <ellipse cx="348" cy="444" rx="20" ry="5.5"/>
      </g>
      <g fill="none" stroke-linecap="round">
        <path d="M112 528C196 508 262 526 346 496C414 472 458 452 508 424" stroke="#04070c" stroke-width="26" opacity=".75"/>
        <path d="M112 528C196 508 262 526 346 496C414 472 458 452 508 424" stroke="#1e40af" stroke-width="19"/>
        <path d="M112 528C196 508 262 526 346 496C414 472 458 452 508 424" stroke="#3b82f6" stroke-width="15" stroke-dasharray="22 22"/>
        <path d="M112 528C196 508 262 526 346 496C414 472 458 452 508 424" stroke="#e2e8f0" stroke-width="15" stroke-dasharray="20 24" stroke-dashoffset="22"/>
        <path d="M112 526C196 506 262 524 346 494C414 470 458 450 508 422" stroke="#f8fafc" stroke-width="3.5" stroke-dasharray="14 30" stroke-dashoffset="24" opacity=".75"/>
      </g>
    </g>`,
  },
  // 어두운 녹음 부스 밤 배경 위, 작은 붉은 큐 사인 불빛 아래 팝필터가 달린 스탠드 마이크와 왼쪽 아래 모서리가 부드럽게 접힌 빈 대본 한 장(무문자)
  "the-click": {
    font: "serif", bg: ["#1a1620", "#08070c"], ink: "#f7f1ec", accent: "#ef4444",
    back: () => `<defs>
        <radialGradient id="tcCue" cx="56%" cy="27%" r="42%"><stop offset="0%" stop-color="#ef4444" stop-opacity=".34"/><stop offset="48%" stop-color="#991b1b" stop-opacity=".13"/><stop offset="100%" stop-color="#08070c" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#tcCue)"/>
      <g fill="#120f17" stroke="#262030" stroke-width="2" opacity=".65">
        ${range(10).map((i) => `<polygon points="0,${110 + i * 44} 58,${132 + i * 44} 0,${154 + i * 44}"/><polygon points="600,${110 + i * 44} 542,${132 + i * 44} 600,${154 + i * 44}"/>`).join("")}
      </g>
      <path d="M0 538H600V900H0Z" fill="#0d0b11" opacity=".92"/>
      <path d="M0 538H600" stroke="#2c2434" stroke-width="3" opacity=".75"/>`,
    mark: () => `<g>
      <ellipse cx="222" cy="540" rx="82" ry="12" fill="#040307" opacity=".82"/>
      <ellipse cx="386" cy="536" rx="112" ry="14" fill="#040307" opacity=".78"/>
      <g>
        <rect x="296" y="218" width="96" height="32" rx="10" fill="#18141e" stroke="#3c3347" stroke-width="3"/>
        <circle cx="344" cy="234" r="34" fill="#ef4444" opacity=".2"/>
        <circle cx="344" cy="234" r="15" fill="#ef4444" opacity=".48"/>
        <rect x="322" y="227" width="44" height="14" rx="7" fill="#f87171"/>
        <rect x="328" y="230" width="32" height="7" rx="3.5" fill="#fee2e2" opacity=".85"/>
      </g>
      <g>
        <path d="M168 538H276" stroke="#323846" stroke-width="14" stroke-linecap="round"/>
        <path d="M222 368V536" stroke="#475569" stroke-width="10" stroke-linecap="round"/>
        <path d="M219 372V534" stroke="#94a3b8" stroke-width="2.5" opacity=".45"/>
        <path d="M192 316C192 364 252 364 252 316" fill="none" stroke="#64748b" stroke-width="6" stroke-linecap="round"/>
        <rect x="200" y="252" width="44" height="84" rx="22" fill="#2c3340" stroke="#94a3b8" stroke-width="3.5"/>
        <path d="M202 288H242" stroke="#1e242e" stroke-width="4"/>
        <g stroke="#64748b" stroke-width="2" opacity=".75">
          <path d="M208 264H236M205 272H239M205 280H239"/>
        </g>
        <path d="M235 258C242 268 242 308 235 326" fill="none" stroke="#fca5a5" stroke-width="3" stroke-linecap="round" opacity=".55"/>
        <path d="M222 412C246 412 266 392 276 350" fill="none" stroke="#334155" stroke-width="7" stroke-linecap="round"/>
        <circle cx="282" cy="306" r="46" fill="#0e1017" fill-opacity=".76" stroke="#94a3b8" stroke-width="6"/>
        <circle cx="282" cy="306" r="38" fill="none" stroke="#475569" stroke-width="2" stroke-dasharray="4 4"/>
        <g stroke="#334155" stroke-width="1.4" opacity=".75">
          ${range(7).map((i) => `<path d="M${252 + i * 10} 270V342M246 ${276 + i * 10}H318"/>`).join("")}
        </g>
        <path d="M308 272A44 44 0 0 1 322 324" fill="none" stroke="#f87171" stroke-width="3" stroke-linecap="round" opacity=".5"/>
      </g>
      <g>
        <path d="M286 472L356 402L494 426L454 534L322 518Z" fill="#e8e2d5" stroke="#9b9284" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M356 402L494 426L478 468L340 442Z" fill="#f7f3eb" opacity=".55"/>
        <path d="M322 518L454 534L464 510L334 494Z" fill="#cfc6b6" opacity=".45"/>
        <path d="M286 472L322 518L344 484Z" fill="#0d0b11" opacity=".28"/>
        <path d="M286 472Q308 462 336 474Q326 498 322 518Z" fill="#f5efe4" stroke="#8f8678" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M294 473Q312 468 330 476" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity=".7"/>
      </g>
    </g>`,
  },
  // 어두운 밤 무대 바닥 배경 위, 가죽에 잔 실금이 간 오래된 판소리 북과 그 위에 얹힌 검은 SP 음반(동심원 음구와 빈 중앙 원), 옆의 작은 붉은 점 하나(무문자)
  "by-mouth": {
    font: "serif", bg: ["#191620", "#08070c"], ink: "#f6efe4", accent: "#e09f4c",
    back: () => `<defs>
        <radialGradient id="bmSpot" cx="46%" cy="38%" r="48%"><stop offset="0%" stop-color="#e2a856" stop-opacity=".24"/><stop offset="55%" stop-color="#7c4a1d" stop-opacity=".09"/><stop offset="100%" stop-color="#08070c" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#bmSpot)"/>
      <path d="M0 492H600V900H0Z" fill="#0c0a10"/>
      <g stroke="#1f1a26" stroke-width="2.5" opacity=".7">
        <path d="M0 492H600M0 546H600M0 612H600M0 692H600"/>
        <path d="M160 492L70 900M300 492V900M440 492L530 900"/>
      </g>`,
    mark: () => `<g>
      <ellipse cx="272" cy="526" rx="158" ry="26" fill="#040306" opacity=".84"/>
      <g>
        <path d="M138 386C138 320 198 292 272 292C346 292 406 320 406 386L392 478C384 514 334 532 272 532C210 532 160 514 152 478Z" fill="#3a2319" stroke="#6b4430" stroke-width="4.5"/>
        <path d="M144 416C184 446 360 446 400 416L392 478C384 512 334 530 272 530C210 530 160 512 152 478Z" fill="#271610" opacity=".75"/>
        <path d="M146 378C194 406 350 406 398 378" fill="none" stroke="#85563b" stroke-width="3" opacity=".6"/>
        <ellipse cx="272" cy="366" rx="132" ry="70" fill="#dfd2bc" stroke="#785038" stroke-width="8"/>
        <ellipse cx="272" cy="366" rx="118" ry="60" fill="#d3c2a6" stroke="#b39c7d" stroke-width="2.5"/>
        <ellipse cx="256" cy="358" rx="86" ry="38" fill="#efe5d2" opacity=".48"/>
        <g fill="#c9954c">
          ${range(10).map((i) => {
            const a = (i * 22 + 12) * Math.PI / 180;
            const x = (272 + Math.cos(a) * 124).toFixed(1);
            const y = (388 + Math.sin(a) * 56).toFixed(1);
            return `<circle cx="${x}" cy="${y}" r="4.2"/>`;
          }).join("")}
        </g>
        <g fill="none" stroke="#5c4738" stroke-linecap="round" stroke-linejoin="round" opacity=".72">
          <path d="M174 374L198 380L214 392L234 396" stroke-width="2.2"/>
          <path d="M198 380L208 366L222 362" stroke-width="1.5"/>
          <path d="M214 392L206 406" stroke-width="1.4"/>
          <path d="M188 352L204 358" stroke-width="1.2" opacity=".6"/>
        </g>
      </g>
      <g transform="translate(318 320) rotate(9)">
        <ellipse cx="6" cy="14" rx="116" ry="58" fill="#09070c" opacity=".55"/>
        <ellipse cx="0" cy="0" rx="114" ry="56" fill="#13151b" stroke="#475166" stroke-width="3.5"/>
        <g fill="none" stroke="#2d3444" stroke-width="1.6">
          <ellipse cx="0" cy="0" rx="102" ry="49"/>
          <ellipse cx="0" cy="0" rx="90" ry="43"/>
          <ellipse cx="0" cy="0" rx="78" ry="37"/>
          <ellipse cx="0" cy="0" rx="66" ry="31"/>
          <ellipse cx="0" cy="0" rx="54" ry="25"/>
        </g>
        <path d="M-92 -20A104 50 0 0 1 18 -48" fill="none" stroke="#94a3b8" stroke-width="4" stroke-linecap="round" opacity=".28"/>
        <path d="M28 46A104 50 0 0 0 98 14" fill="none" stroke="#e2a856" stroke-width="3.5" stroke-linecap="round" opacity=".25"/>
        <ellipse cx="0" cy="0" rx="34" ry="17" fill="#c98f46" stroke="#855824" stroke-width="2.5"/>
        <ellipse cx="0" cy="0" rx="26" ry="12.5" fill="#dfb06a" opacity=".55"/>
        <ellipse cx="0" cy="0" rx="5.5" ry="3" fill="#0c0a10"/>
      </g>
      <g>
        <circle cx="472" cy="494" r="24" fill="#ef4444" opacity=".2"/>
        <circle cx="472" cy="494" r="14" fill="#ef4444" opacity=".42"/>
        <circle cx="472" cy="494" r="8.5" fill="#ef4444"/>
        <circle cx="469.5" cy="491.5" r="2.6" fill="#fecaca"/>
      </g>
    </g>`,
  },
  // 어두운 밤 희미한 푸른 모니터 빛을 받는 회색 쥐 인형 하나(한쪽 귀가 닳아 부드럽고 매끈하며 발바닥에 빈 흰 원형 스티커만 부착, 무문자·무숫자)
  "lot-seven": {
    font: "sans", bg: ["#111a2b", "#05080f"], ink: "#ebf3fa", accent: "#60a5fa",
    back: () => `<defs>
        <radialGradient id="lsMon" cx="22%" cy="32%" r="58%"><stop offset="0%" stop-color="#60a5fa" stop-opacity=".34"/><stop offset="50%" stop-color="#1d4ed8" stop-opacity=".12"/><stop offset="100%" stop-color="#05080f" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#lsMon)"/>
      <path d="M0 536H600V900H0Z" fill="#080d17"/>
      <path d="M0 536H600" stroke="#1e304a" stroke-width="3" opacity=".7"/>
      <rect x="0" y="190" width="44" height="230" rx="6" fill="#1e3a5f" opacity=".35"/>
      <rect x="0" y="206" width="24" height="198" rx="4" fill="#93c5fd" opacity=".24"/>`,
    mark: () => `<g>
      <ellipse cx="304" cy="528" rx="134" ry="20" fill="#03050a" opacity=".84"/>
      <path d="M366 492C434 494 468 462 456 426C446 398 416 402 414 422" fill="none" stroke="#64748b" stroke-width="11" stroke-linecap="round"/>
      <path d="M366 492C434 494 468 462 456 426" fill="none" stroke="#93c5fd" stroke-width="2.5" stroke-linecap="round" opacity=".35"/>
      <g>
        <circle cx="222" cy="272" r="52" fill="#7c8798" stroke="#94a3b8" stroke-width="3.5"/>
        <circle cx="222" cy="272" r="34" fill="#9aa5b6"/>
        <path d="M182 254A46 46 0 0 1 244 228" fill="none" stroke="#dbeafe" stroke-width="6" stroke-linecap="round" opacity=".72"/>
        <ellipse cx="212" cy="260" rx="20" ry="12" transform="rotate(-24 212 260)" fill="#e0f2fe" opacity=".35"/>
      </g>
      <g>
        <circle cx="384" cy="274" r="52" fill="#5e6878" stroke="#7c8798" stroke-width="4" stroke-dasharray="9 6"/>
        <circle cx="384" cy="274" r="33" fill="#495362"/>
      </g>
      <path d="M214 416C204 476 232 522 302 522C372 522 398 476 388 416C380 368 352 346 302 346C252 346 222 368 214 416Z" fill="#687385" stroke="#475569" stroke-width="3.5"/>
      <ellipse cx="302" cy="442" rx="52" ry="56" fill="#7f8b9d" opacity=".68"/>
      <path d="M222 392C210 434 218 480 248 508" fill="none" stroke="#93c5fd" stroke-width="6" stroke-linecap="round" opacity=".45"/>
      <path d="M302 396V492" stroke="#475569" stroke-width="2" stroke-dasharray="6 6" opacity=".55"/>
      <ellipse cx="302" cy="316" rx="76" ry="66" fill="#748092" stroke="#475569" stroke-width="3.5"/>
      <path d="M234 294A68 58 0 0 1 294 252" fill="none" stroke="#bfdbfe" stroke-width="5" stroke-linecap="round" opacity=".48"/>
      <ellipse cx="294" cy="340" rx="34" ry="22" fill="#8d99ab"/>
      <circle cx="272" cy="310" r="6.5" fill="#0f172a"/>
      <circle cx="270" cy="308" r="2.2" fill="#e0f2fe"/>
      <circle cx="328" cy="310" r="6.5" fill="#0f172a"/>
      <circle cx="326" cy="308" r="2.2" fill="#e0f2fe"/>
      <ellipse cx="294" cy="336" rx="9" ry="6.5" fill="#334155"/>
      <path d="M286 348Q294 354 302 348" fill="none" stroke="#334155" stroke-width="2.5" stroke-linecap="round"/>
      <ellipse cx="222" cy="436" rx="22" ry="34" transform="rotate(24 222 436)" fill="#647082" stroke="#475569" stroke-width="3"/>
      <ellipse cx="382" cy="436" rx="22" ry="34" transform="rotate(-24 382 436)" fill="#596475" stroke="#475569" stroke-width="3"/>
      <g>
        <ellipse cx="242" cy="500" rx="34" ry="44" transform="rotate(-14 242 500)" fill="#7a8699" stroke="#475569" stroke-width="3.5"/>
        <ellipse cx="242" cy="502" rx="22" ry="30" transform="rotate(-14 242 502)" fill="#94a3b8" opacity=".65"/>
      </g>
      <g>
        <ellipse cx="358" cy="498" rx="36" ry="46" transform="rotate(14 358 498)" fill="#6e7a8c" stroke="#475569" stroke-width="3.5"/>
        <ellipse cx="358" cy="500" rx="24" ry="32" transform="rotate(14 358 500)" fill="#8895a8" opacity=".65"/>
        <circle cx="360" cy="500" r="21" fill="#f8fafc" stroke="#cbd5e1" stroke-width="2.5"/>
        <path d="M375 486A21 21 0 0 1 380 499L370 495Z" fill="#cbd5e1"/>
      </g>
    </g>`,
  },
  // 어두운 겨울밤 조명 꺼진 종각 배경 위, 짙은 청동 종 실루엣과 종 어깨 쪽의 작은 초록 센서 불빛, 옆 나무 기둥에 두 번 감겨 매듭지어진 굵은 당목 밧줄(무문자·무숫자)
  "one-left": {
    font: "serif", bg: ["#101824", "#05080f"], ink: "#eef3f8", accent: "#34d399",
    back: () => `<defs>
        <radialGradient id="olMoon" cx="38%" cy="30%" r="50%"><stop offset="0%" stop-color="#38bdf8" stop-opacity=".14"/><stop offset="60%" stop-color="#0f172a" stop-opacity=".06"/><stop offset="100%" stop-color="#05080f" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#olMoon)"/>
      ${range(36).map((i) => `<circle cx="${(i * 181 + 29) % 600}" cy="${(i * 79 + 17) % 340}" r="${1 + (i % 3) * 0.5}" fill="#e2e8f0" opacity="${0.14 + (i % 4) * 0.06}"/>`).join("")}
      <path d="M0 176L88 212H512L600 176V138H0Z" fill="#090d14"/>
      <path d="M0 212H600" stroke="#1e293b" stroke-width="5"/>
      <path d="M0 544H600V900H0Z" fill="#080c13"/>
      <path d="M0 544H600" stroke="#1c2635" stroke-width="3"/>`,
    mark: () => `<g>
      <rect x="442" y="196" width="46" height="364" fill="#1b1512" stroke="#2f241f" stroke-width="3"/>
      <path d="M452 200V556M470 200V556" stroke="#29201c" stroke-width="2" opacity=".6"/>
      <g>
        <rect x="256" y="210" width="24" height="34" rx="4" fill="#182224" stroke="#364a4d" stroke-width="2.5"/>
        <path d="M244 256C244 234 292 234 292 256" fill="none" stroke="#2d3e40" stroke-width="11" stroke-linecap="round"/>
        <path d="M188 286C198 258 232 252 268 252C304 252 338 258 348 286L376 472C378 486 368 496 354 498L298 502L292 492L284 502L182 498C168 496 158 486 160 472Z" fill="#192526" stroke="#3a5254" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M196 286C204 264 234 258 268 258C244 274 226 346 218 492L182 492C170 490 164 482 166 470Z" fill="#2c4245" opacity=".45"/>
        <path d="M186 312H350M182 326H354M168 454H368M166 468H370" stroke="#395254" stroke-width="2.5" opacity=".65"/>
        <circle cx="268" cy="396" r="24" fill="none" stroke="#354b4d" stroke-width="3" opacity=".65"/>
        <circle cx="268" cy="396" r="10" fill="#253638"/>
        <rect x="316" y="286" width="22" height="16" rx="4" fill="#0d131a" stroke="#475569" stroke-width="2"/>
        <circle cx="327" cy="294" r="22" fill="#34d399" opacity=".2"/>
        <circle cx="327" cy="294" r="11" fill="#34d399" opacity=".48"/>
        <circle cx="327" cy="294" r="5" fill="#6ee7b7"/>
        <circle cx="325.5" cy="292.5" r="1.8" fill="#ecfdf5"/>
      </g>
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path d="M364 416C394 420 416 418 442 414" stroke="#8f7351" stroke-width="11"/>
        <path d="M364 416C394 420 416 418 442 414" stroke="#bfa077" stroke-width="3" stroke-dasharray="7 7" opacity=".75"/>
        <path d="M434 404C454 396 478 396 496 404C496 414 454 422 434 414" stroke="#7d6243" stroke-width="13"/>
        <path d="M434 404C454 396 478 396 496 404" stroke="#c7a980" stroke-width="3.5" stroke-dasharray="8 8" opacity=".8"/>
        <path d="M434 426C454 418 478 418 496 426C496 436 454 444 434 436" stroke="#7d6243" stroke-width="13"/>
        <path d="M434 426C454 418 478 418 496 426" stroke="#c7a980" stroke-width="3.5" stroke-dasharray="8 8" opacity=".8"/>
        <path d="M454 444C446 474 442 496 434 516M470 444C476 476 484 500 494 522" stroke="#8a6e4d" stroke-width="10"/>
        <path d="M454 444C446 474 442 496 434 516M470 444C476 476 484 500 494 522" stroke="#c7a980" stroke-width="2.5" stroke-dasharray="6 7" opacity=".7"/>
        <ellipse cx="463" cy="436" rx="18" ry="13" fill="#9c7e59" stroke="#59442c" stroke-width="3"/>
        <path d="M451 432C459 428 469 434 475 440" stroke="#d4ba92" stroke-width="3" opacity=".8"/>
      </g>
    </g>`,
  },
  // 어두운 밤 촬영장 배경 위, 한 줄기 비스듬한 따뜻한 금빛 서향 빛이 스치는 손때로 닳은 흰 원형 포커스 마킹 링과 회색 금속 줄자(눈금 선만 표현, 무문자·무숫자)
  marks: {
    font: "serif", bg: ["#161820", "#07080d"], ink: "#f6f2e8", accent: "#eab354",
    back: () => `<defs>
        <linearGradient id="mkBeam" x1="0" y1="0" x2=".9" y2="1"><stop offset="0%" stop-color="#f5c96b" stop-opacity=".34"/><stop offset="55%" stop-color="#e8a848" stop-opacity=".13"/><stop offset="100%" stop-color="#07080d" stop-opacity="0"/></linearGradient>
        <radialGradient id="mkGlow" cx="44%" cy="42%" r="44%"><stop offset="0%" stop-color="#f6c768" stop-opacity=".22"/><stop offset="100%" stop-color="#07080d" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#mkGlow)"/>
      <polygon points="0,78 232,0 524,548 164,618" fill="url(#mkBeam)"/>
      <polygon points="0,152 138,0 398,554 96,590" fill="#fde68a" opacity=".06"/>
      ${range(22).map((i) => `<circle cx="${90 + (i * 157) % 340}" cy="${120 + (i * 89) % 410}" r="${1 + (i % 3) * 0.55}" fill="#fef3c7" opacity="${0.16 + (i % 4) * 0.08}"/>`).join("")}
      <path d="M0 544H600V900H0Z" fill="#0b0c12"/>
      <g stroke="#1c1f29" stroke-width="2.5" opacity=".7">
        <path d="M0 544H600M0 604H600M0 678H600M0 768H600"/>
        <path d="M150 544L60 900M300 544V900M450 544L540 900"/>
      </g>`,
    mark: () => `<g>
      <ellipse cx="268" cy="524" rx="166" ry="22" fill="#040508" opacity=".84"/>
      <ellipse cx="430" cy="528" rx="74" ry="14" fill="#040508" opacity=".8"/>
      <g>
        <circle cx="264" cy="364" r="126" fill="#181b24" stroke="#394052" stroke-width="6"/>
        <circle cx="264" cy="364" r="118" fill="none" stroke="#f0ebe0" stroke-width="32"/>
        <path d="M174 282A122 122 0 0 1 344 274" fill="none" stroke="#fff8e6" stroke-width="10" stroke-linecap="round" opacity=".62"/>
        <path d="M358 314A118 118 0 0 1 352 426" fill="none" stroke="#d4c7ad" stroke-width="24" stroke-linecap="round" opacity=".55"/>
        <path d="M366 342C374 358 374 384 364 402" fill="none" stroke="#b9a98e" stroke-width="7" stroke-linecap="round" opacity=".75"/>
        <circle cx="264" cy="364" r="102" fill="#11141c" stroke="#2c3342" stroke-width="5"/>
        <circle cx="264" cy="364" r="88" fill="none" stroke="#242a38" stroke-width="10" stroke-dasharray="6 6"/>
        <circle cx="264" cy="364" r="70" fill="#0b0d14" stroke="#343c4d" stroke-width="3"/>
        <circle cx="264" cy="364" r="46" fill="#131824" stroke="#262e3e" stroke-width="2.5"/>
        <path d="M236 336A42 42 0 0 1 286 326" fill="none" stroke="#f6c768" stroke-width="4" stroke-linecap="round" opacity=".42"/>
        <g stroke="#2a2d36" stroke-linecap="round">
          ${[-135, -72, -16, 32, 86].map((deg, idx) => `<path d="${ray(264, 364, 105, idx === 2 ? 129 : 124, deg)}" stroke-width="${idx === 2 ? 5.5 : 4}"/>`).join("")}
          ${[-112, -94, -46, 8, 58].map((deg) => `<path d="${ray(264, 364, 106, 117, deg)}" stroke-width="2.2" opacity=".55"/>`).join("")}
        </g>
        <path d="${ray(264, 364, 104, 132, -16)}" stroke="#d97706" stroke-width="3.5" stroke-linecap="round" opacity=".85"/>
      </g>
      <g>
        <path d="M388 476C328 510 226 520 120 486L130 456C228 486 322 478 378 448Z" fill="#9ca3af" stroke="#4b5563" stroke-width="3" stroke-linejoin="round"/>
        <path d="M384 466C326 498 226 508 124 476" fill="none" stroke="#e5e7eb" stroke-width="3.5" opacity=".55"/>
        <path d="M126 455L114 487L102 483L110 457Z" fill="#cbd5e1" stroke="#475569" stroke-width="2.5" stroke-linejoin="round"/>
        <g stroke="#1f2937" stroke-linecap="round">
          ${range(19).map((i) => {
            const t = i / 18;
            const x = 136 + t * 234;
            const yTop = 458 + Math.sin(t * Math.PI) * 26 - t * 6;
            const len = i % 5 === 0 ? 15 : i % 2 === 0 ? 10 : 6.5;
            return `<path d="M${x.toFixed(1)} ${yTop.toFixed(1)}L${(x - 2.5).toFixed(1)} ${(yTop + len).toFixed(1)}" stroke-width="${i % 5 === 0 ? 2.6 : 1.6}"/>`;
          }).join("")}
        </g>
        <g transform="translate(376 410) rotate(-8)">
          <rect x="0" y="0" width="112" height="104" rx="22" fill="#4b5563" stroke="#9ca3af" stroke-width="4.5"/>
          <rect x="10" y="10" width="92" height="84" rx="15" fill="#374151" stroke="#6b7280" stroke-width="2.5"/>
          <path d="M14 22A16 16 0 0 1 30 10H88" fill="none" stroke="#fde68a" stroke-width="4" stroke-linecap="round" opacity=".55"/>
          <circle cx="56" cy="52" r="22" fill="#252b36" stroke="#9ca3af" stroke-width="3.5"/>
          <circle cx="56" cy="52" r="8" fill="#6b7280"/>
          <rect x="8" y="64" width="14" height="24" rx="4" fill="#1f2937"/>
        </g>
      </g>
    </g>`,
  },
  // 어두운 겨울밤 아스팔트 주차장 한가운데 양쪽 날개를 활짝 들어 올린 5톤 윙바디 트럭 한 대(트럭 천장 전등만 환하게 켜져 내부 이사 담요와 상자 제단 실루엣이 비침, 번호판·문자 금지)
  "a-day-without-guests": {
    font: "serif", bg: ["#101622", "#06090f"], ink: "#f5f1e8", accent: "#f7c966",
    back: () => `<defs>
        <radialGradient id="dgLamp" cx="50%" cy="43%" r="44%"><stop offset="0%" stop-color="#fde08d" stop-opacity=".32"/><stop offset="48%" stop-color="#d98a2b" stop-opacity=".12"/><stop offset="100%" stop-color="#06090f" stop-opacity="0"/></radialGradient>
        <linearGradient id="dgSpill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#fcd36b" stop-opacity=".34"/><stop offset="100%" stop-color="#06090f" stop-opacity="0"/></linearGradient>
      </defs>
      <rect width="600" height="900" fill="url(#dgLamp)"/>
      ${range(30).map((i) => `<circle cx="${(i * 193 + 23) % 600}" cy="${(i * 67 + 14) % 240}" r="${1 + (i % 3) * 0.45}" fill="#dbeafe" opacity="${0.14 + (i % 4) * 0.06}"/>`).join("")}
      <path d="M0 392H600V900H0Z" fill="#090d14"/>
      <path d="M0 392H600" stroke="#182233" stroke-width="2.5"/>
      <g stroke="#1b2638" stroke-width="3" opacity=".55">
        <path d="M136 474L16 640M464 474L584 640M0 538H600"/>
      </g>
      <polygon points="190,456 410,456 508,588 92,588" fill="url(#dgSpill)"/>`,
    mark: () => `<g>
      <ellipse cx="300" cy="518" rx="164" ry="18" fill="#03050a" opacity=".88"/>
      <g>
        <path d="M188 292L88 232L96 254L188 310Z" fill="#2c374a" stroke="#64748b" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M188 302L94 244" stroke="#94a3b8" stroke-width="2" opacity=".45"/>
        <path d="M186 352L130 272" stroke="#94a3b8" stroke-width="4.5" stroke-linecap="round"/>
        <path d="M412 292L512 232L504 254L412 310Z" fill="#2c374a" stroke="#64748b" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M412 302L506 244" stroke="#94a3b8" stroke-width="2" opacity=".45"/>
        <path d="M414 352L470 272" stroke="#94a3b8" stroke-width="4.5" stroke-linecap="round"/>
      </g>
      <g>
        <rect x="184" y="286" width="232" height="174" rx="6" fill="#1e2736" stroke="#52627a" stroke-width="4.5"/>
        <rect x="196" y="298" width="208" height="150" rx="3" fill="#2d2012"/>
        <polygon points="196,298 404,298 404,448 196,448" fill="#f7c863" opacity=".32"/>
        <polygon points="222,298 378,298 404,448 196,448" fill="#fde68a" opacity=".28"/>
        <rect x="256" y="302" width="88" height="10" rx="5" fill="#fffbeb"/>
        <ellipse cx="300" cy="312" rx="62" ry="14" fill="#fef08a" opacity=".45"/>
        <path d="M196 426L218 406H382L404 426V448H196Z" fill="#2c3b52" stroke="#475c78" stroke-width="2"/>
        <g stroke="#3d506d" stroke-width="1.8" opacity=".65">
          <path d="M222 414H378M212 424H388M204 434H396M258 408L244 446M300 408V446M342 408L356 446"/>
        </g>
        <rect x="262" y="376" width="76" height="44" rx="2" fill="#8b6640" stroke="#5c4023" stroke-width="2.5"/>
        <path d="M262 396H338" stroke="#6d4e2d" stroke-width="2"/>
        <rect x="278" y="336" width="44" height="40" rx="2" fill="#1b1f27" stroke="#e2d9c8" stroke-width="3"/>
        <rect x="284" y="342" width="32" height="28" fill="#3a332a"/>
        <path d="M286 364Q295 352 300 356Q305 352 314 364" fill="none" stroke="#d4c4a8" stroke-width="2.5" stroke-linecap="round"/>
        <rect x="218" y="392" width="34" height="30" rx="2" fill="#735334" stroke="#4c351e" stroke-width="2"/>
        <rect x="348" y="394" width="34" height="28" rx="2" fill="#6b4d30" stroke="#4c351e" stroke-width="2"/>
        <path d="M196 312V448M404 312V448" stroke="#64748b" stroke-width="3"/>
      </g>
      <g>
        <rect x="176" y="458" width="248" height="24" rx="4" fill="#1b2330" stroke="#475569" stroke-width="3"/>
        <rect x="190" y="464" width="26" height="10" rx="3" fill="#991b1b"/>
        <rect x="384" y="464" width="26" height="10" rx="3" fill="#991b1b"/>
        <rect x="196" y="480" width="22" height="36" rx="5" fill="#0d1118" stroke="#334155" stroke-width="2.5"/>
        <rect x="220" y="480" width="22" height="36" rx="5" fill="#0d1118" stroke="#334155" stroke-width="2.5"/>
        <rect x="358" y="480" width="22" height="36" rx="5" fill="#0d1118" stroke="#334155" stroke-width="2.5"/>
        <rect x="382" y="480" width="22" height="36" rx="5" fill="#0d1118" stroke="#334155" stroke-width="2.5"/>
        <polygon points="184,516 196,506 196,516" fill="#d97706" opacity=".85"/>
        <polygon points="416,516 404,506 404,516" fill="#d97706" opacity=".85"/>
      </g>
    </g>`,
  },
  // 어두운 밤 비 젖은 지하차도 콘크리트 벽면과 얕은 검은 수면 반사 위, 벽면에 나란히 그어진 두 수위선(아래쪽 매트한 검은 측정선과 그보다 높게 빛나는 파란 추정선, 무문자·무숫자·무기호)
  "blue-letters-are-guesses": {
    font: "sans", bg: ["#0f1826", "#050911"], ink: "#eaf2fa", accent: "#38bdf8",
    back: () => `<defs>
        <radialGradient id="blGlow" cx="50%" cy="38%" r="46%"><stop offset="0%" stop-color="#38bdf8" stop-opacity=".24"/><stop offset="55%" stop-color="#0369a1" stop-opacity=".09"/><stop offset="100%" stop-color="#050911" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#blGlow)"/>
      <path d="M0 198L94 236H506L600 198V0H0Z" fill="#080d16"/>
      <rect x="0" y="478" width="600" height="422" fill="#050910"/>
      <g stroke="#7ea2c4" stroke-width="1.8" stroke-linecap="round" opacity=".24">
        ${range(48).map((i) => `<path d="M${(i * 167 + 19) % 620} ${(i * 83 + 11) % 520}l-12 36"/>`).join("")}
      </g>`,
    mark: () => `<g>
      <rect x="86" y="232" width="428" height="246" rx="4" fill="#2c3849" stroke="#475870" stroke-width="4"/>
      <rect x="90" y="236" width="420" height="238" fill="#273344"/>
      <g stroke="#1b2533" stroke-width="3" opacity=".75">
        <path d="M196 236V474M300 236V474M404 236V474"/>
      </g>
      <g stroke="#3c4c63" stroke-width="2" opacity=".4">
        <path d="M90 296H510M90 356H510M90 416H510"/>
      </g>
      <rect x="90" y="344" width="420" height="130" fill="#17202e" opacity=".46"/>
      <rect x="90" y="414" width="420" height="60" fill="#0f1621" opacity=".52"/>
      <g stroke="#647c99" stroke-width="2" stroke-linecap="round" opacity=".22">
        ${[124, 158, 228, 266, 336, 378, 444, 476].map((x, i) => `<path d="M${x} ${246 + (i % 3) * 18}V${420 + (i % 2) * 38}"/>`).join("")}
      </g>
      <g>
        <rect x="90" y="330" width="420" height="26" fill="#38bdf8" opacity=".16"/>
        <path d="M90 343H510" stroke="#0ea5e9" stroke-width="14" opacity=".32"/>
        <path d="M90 343H510" stroke="#38bdf8" stroke-width="6.5"/>
        <path d="M90 343H510" stroke="#e0f2fe" stroke-width="2.2" opacity=".9"/>
        <g stroke="#7dd3fc" stroke-width="2.5" stroke-linecap="round" opacity=".75">
          <path d="M126 334V352M154 338V348M182 338V348"/>
        </g>
      </g>
      <g>
        <rect x="90" y="406" width="420" height="17" fill="#526278" opacity=".45"/>
        <path d="M90 414.5H510" stroke="#090d14" stroke-width="8"/>
        <g stroke="#090d14" stroke-width="2.5" stroke-linecap="round">
          <path d="M126 406V423M154 410V419M182 410V419"/>
        </g>
      </g>
      <path d="M86 478H514" stroke="#64748b" stroke-width="3" opacity=".7"/>
      <g>
        <rect x="90" y="480" width="420" height="72" fill="#070c14"/>
        <ellipse cx="300" cy="512" rx="188" ry="22" fill="#0ea5e9" opacity=".18"/>
        ${range(6).map((i) => `<rect x="${108 + (i % 2) * 18}" y="${488 + i * 10}" width="${384 - (i % 2) * 36}" height="${4 - i * 0.35}" rx="2" fill="#38bdf8" opacity="${0.52 - i * 0.07}"/>`).join("")}
        ${range(4).map((i) => `<rect x="${148 + i * 24}" y="${492 + i * 12}" width="${240 - i * 32}" height="2" rx="1" fill="#bae6fd" opacity="${0.42 - i * 0.08}"/>`).join("")}
      </g>
    </g>`,
  },
  // 서리 내린 어두운 겨울밤 마당 배경 위, 테두리 한쪽이 살짝 찌그러진 넓은 은회색 알루미늄 다라이와 그 안에 담긴 따뜻하게 빛나는 붉은 홍시 한 알(무문자)
  brine: {
    font: "serif", bg: ["#151924", "#07090f"], ink: "#f7efe6", accent: "#f97316",
    back: () => `<defs>
        <radialGradient id="brPers" cx="48%" cy="42%" r="40%"><stop offset="0%" stop-color="#f97316" stop-opacity=".3"/><stop offset="52%" stop-color="#c2410c" stop-opacity=".1"/><stop offset="100%" stop-color="#07090f" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#brPers)"/>
      ${range(38).map((i) => `<circle cx="${(i * 187 + 31) % 600}" cy="${(i * 91 + 19) % 440}" r="${1 + (i % 3) * 0.55}" fill="#e0f2fe" opacity="${0.14 + (i % 4) * 0.06}"/>`).join("")}
      <path d="M0 484H600V900H0Z" fill="#0b1019"/>
      <path d="M0 484H600" stroke="#253347" stroke-width="2.5" opacity=".7"/>
      <g fill="#cbd5e1" opacity=".12">
        <ellipse cx="148" cy="542" rx="112" ry="18"/>
        <ellipse cx="456" cy="554" rx="126" ry="20"/>
        <ellipse cx="300" cy="616" rx="220" ry="24"/>
      </g>
      ${range(28).map((i) => `<circle cx="${(i * 211 + 43) % 600}" cy="${496 + (i * 47) % 180}" r="${1.2 + (i % 3) * 0.5}" fill="#f0f9ff" opacity="${0.22 + (i % 3) * 0.12}"/>`).join("")}`,
    mark: () => `<g>
      <defs>
        <radialGradient id="brFruit" cx="42%" cy="38%" r="58%"><stop offset="0%" stop-color="#fdba74"/><stop offset="35%" stop-color="#ea580c"/><stop offset="78%" stop-color="#b91c1c"/><stop offset="100%" stop-color="#7c1d12"/></radialGradient>
        <radialGradient id="brFruitGlow" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="#fb923c" stop-opacity=".42"/><stop offset="55%" stop-color="#ea580c" stop-opacity=".14"/><stop offset="100%" stop-color="#ea580c" stop-opacity="0"/></radialGradient>
        <radialGradient id="brInnerGlow" cx="48%" cy="54%" r="52%"><stop offset="0%" stop-color="#fb923c" stop-opacity=".42"/><stop offset="65%" stop-color="#9a3412" stop-opacity=".12"/><stop offset="100%" stop-color="#1e293b" stop-opacity="0"/></radialGradient>
      </defs>
      <ellipse cx="300" cy="516" rx="176" ry="24" fill="#03050a" opacity=".88"/>
      <g>
        <path d="M114 374L154 484C166 510 226 526 300 526C374 526 434 510 446 484L478 378C466 368 456 360 456 348Z" fill="#64748b" stroke="#94a3b8" stroke-width="4" stroke-linejoin="round"/>
        <path d="M126 406C166 434 426 434 468 408L456 444C420 470 178 470 140 444Z" fill="#475569" opacity=".68"/>
        <path d="M144 456C180 482 420 482 456 456L446 484C434 510 374 526 300 526C226 526 166 510 154 484Z" fill="#334155" opacity=".78"/>
        <path d="M168 394L194 498" stroke="#cbd5e1" stroke-width="10" stroke-linecap="round" opacity=".28"/>
        <path d="M438 386C432 406 426 426 424 446" fill="none" stroke="#1e293b" stroke-width="6" stroke-linecap="round" opacity=".48"/>
        <path d="M446 390C440 408 434 426 432 444" fill="none" stroke="#e2e8f0" stroke-width="2.5" stroke-linecap="round" opacity=".45"/>
        <path d="M114 374C114 334 198 308 300 308C366 308 424 320 458 340C454 354 464 366 478 378C466 412 388 438 300 438C198 438 114 410 114 374Z" fill="#8b99ab" stroke="#cbd5e1" stroke-width="7" stroke-linejoin="round"/>
        <path d="M128 374C128 342 204 320 300 320C360 320 412 330 444 347C440 360 448 370 462 380C450 404 382 426 300 426C204 426 128 402 128 374Z" fill="#3b4759" stroke="#64748b" stroke-width="2.5"/>
        <ellipse cx="294" cy="378" rx="142" ry="44" fill="url(#brInnerGlow)"/>
        <path d="M148 344C192 322 256 314 324 316" fill="none" stroke="#f8fafc" stroke-width="4" stroke-linecap="round" opacity=".62"/>
      </g>
      <g>
        <ellipse cx="294" cy="404" rx="64" ry="16" fill="#1b100b" opacity=".68"/>
        <circle cx="294" cy="360" r="108" fill="url(#brFruitGlow)"/>
        <path d="M238 362C238 326 262 308 294 308C326 308 350 326 350 362C350 392 326 408 294 408C262 408 238 392 238 362Z" fill="url(#brFruit)" stroke="#9a3412" stroke-width="2.5"/>
        <ellipse cx="272" cy="342" rx="18" ry="11" transform="rotate(-24 272 342)" fill="#ffedd5" opacity=".46"/>
        <path d="M294 318C278 308 262 310 256 320C270 322 282 324 294 322C306 324 318 322 332 320C326 310 310 308 294 318Z" fill="#3f2718" stroke="#24150c" stroke-width="2" stroke-linejoin="round"/>
        <path d="M294 318C284 324 278 332 280 338C288 332 292 326 294 322C296 326 300 332 308 338C310 332 304 324 294 318Z" fill="#523320" stroke="#24150c" stroke-width="1.8" stroke-linejoin="round"/>
        <path d="M294 318V304" stroke="#452817" stroke-width="5" stroke-linecap="round"/>
      </g>
    </g>`,
  },
  // 어두운 새벽 짙은 차콜·남색 배경 위, 상단을 어두운 쇠집게로 집은 구겨진 흰 송장 종이 뭉치와 굵은 무광 검은 마커 줄, 단 한 줄의 따뜻한 노란 형광펜 띠(무문자)
  "the-other-24": {
    font: "sans", bg: ["#151b26", "#07090f"], ink: "#f3f6fa", accent: "#facc15",
    back: () => `<defs>
        <radialGradient id="o24Glow" cx="50%" cy="40%" r="48%"><stop offset="0%" stop-color="#3b4d6b" stop-opacity=".28"/><stop offset="55%" stop-color="#1e293b" stop-opacity=".1"/><stop offset="100%" stop-color="#07090f" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#o24Glow)"/>
      ${range(30).map((i) => `<circle cx="${(i * 183 + 29) % 600}" cy="${(i * 97 + 17) % 520}" r="${1 + (i % 3) * 0.5}" fill="#cbd5e1" opacity="${0.1 + (i % 4) * 0.05}"/>`).join("")}
      <path d="M0 574H600V900H0Z" fill="#090c13" opacity=".9"/>
      <path d="M0 574H600M0 644H600" stroke="#1f293a" stroke-width="2.5" opacity=".55"/>`,
    mark: () => `<g>
      <ellipse cx="302" cy="534" rx="164" ry="18" fill="#03050a" opacity=".84"/>
      <g transform="rotate(-4 300 392)">
        <path d="M168 272L444 264L454 516L176 524Z" fill="#94a3b8" opacity=".42"/>
        <path d="M158 278L434 270L442 522L164 528Z" fill="#cbd5e1" stroke="#64748b" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M172 266Q240 272 304 266T428 270L434 388Q426 446 436 516Q368 510 302 520T166 514Q174 446 164 382Z" fill="#edf1f5" stroke="#94a3b8" stroke-width="3" stroke-linejoin="round"/>
        <path d="M172 266Q240 272 304 266T428 270L432 346Q360 338 296 350T168 340Z" fill="#f8fafc" opacity=".62"/>
        <path d="M168 416Q244 432 316 414T434 426L436 516Q368 510 302 520T166 514Z" fill="#d5dce5" opacity=".46"/>
        <path d="M196 322L242 356L218 412M392 314L358 362L404 424" fill="none" stroke="#b8c3d0" stroke-width="2" opacity=".55"/>
        <path d="M190 308H410M190 388H410M190 462H410" stroke="#9aa7b8" stroke-width="1.6" opacity=".5"/>
        <g fill="none" stroke="#0d1017" stroke-linecap="round">
          <path d="M196 328Q254 323 314 330T398 326" stroke-width="16" opacity=".95"/>
          <path d="M198 356Q268 352 332 358T406 354" stroke-width="14" opacity=".94"/>
          <path d="M196 408Q260 404 328 410T384 406" stroke-width="15" opacity=".95"/>
          <path d="M198 482Q252 478 312 484T392 480" stroke-width="14" opacity=".93"/>
        </g>
        <g>
          <path d="M192 438Q264 433 334 440T408 436" fill="none" stroke="#fde047" stroke-width="22" stroke-linecap="round" opacity=".32"/>
          <path d="M196 438Q264 434 334 440T404 436" fill="none" stroke="#facc15" stroke-width="14" stroke-linecap="round" opacity=".94"/>
          <path d="M204 436Q266 433 332 438T396 435" fill="none" stroke="#fef9c3" stroke-width="4" stroke-linecap="round" opacity=".75"/>
        </g>
        <g>
          <path d="M266 254C266 218 286 212 300 212C314 212 334 218 334 254" fill="none" stroke="#94a3b8" stroke-width="6.5" stroke-linecap="round"/>
          <path d="M276 254C276 226 290 222 300 222C310 222 324 226 324 254" fill="none" stroke="#cbd5e1" stroke-width="3" stroke-linecap="round" opacity=".7"/>
          <path d="M250 250H350L342 292H258Z" fill="#1e2430" stroke="#475569" stroke-width="3.5" stroke-linejoin="round"/>
          <path d="M258 292H342" stroke="#64748b" stroke-width="5" stroke-linecap="round"/>
          <path d="M256 260H344" stroke="#94a3b8" stroke-width="2" opacity=".45"/>
        </g>
      </g>
    </g>`,
  },
  // 짙은 한밤 남색 배경 위, 반투명 지퍼 비닐봉투 안에 밀봉된 꺼진 무광 검은 휴대폰과 비스듬히 스치는 차가운 가로등 반사광(무문자)
  "to-no-one": {
    font: "serif", bg: ["#10192b", "#050811"], ink: "#eef3fa", accent: "#93c5fd",
    back: () => `<defs>
        <linearGradient id="tnoBeam" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#bfdbfe" stop-opacity=".18"/><stop offset="48%" stop-color="#60a5fa" stop-opacity=".06"/><stop offset="100%" stop-color="#050811" stop-opacity="0"/></linearGradient>
      </defs>
      <polygon points="0,0 320,0 560,640 120,640" fill="url(#tnoBeam)"/>
      <path d="M0 572H600V900H0Z" fill="#070b14" opacity=".9"/>
      <path d="M0 572H600" stroke="#1b2942" stroke-width="2.5" opacity=".6"/>`,
    mark: () => `<g>
      <defs>
        <linearGradient id="tnoGlint" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#e0f2fe" stop-opacity="0"/><stop offset="42%" stop-color="#e0f2fe" stop-opacity=".34"/><stop offset="50%" stop-color="#ffffff" stop-opacity=".55"/><stop offset="58%" stop-color="#93c5fd" stop-opacity=".22"/><stop offset="100%" stop-color="#93c5fd" stop-opacity="0"/></linearGradient>
        <linearGradient id="tnoBag" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#cbd5e1" stop-opacity=".16"/><stop offset="50%" stop-color="#94a3b8" stop-opacity=".07"/><stop offset="100%" stop-color="#e2e8f0" stop-opacity=".14"/></linearGradient>
      </defs>
      <ellipse cx="302" cy="542" rx="146" ry="15" fill="#02040a" opacity=".86"/>
      <g transform="rotate(4 300 384)">
        <rect x="172" y="218" width="256" height="324" rx="12" fill="url(#tnoBag)" stroke="#64748b" stroke-width="3" stroke-opacity=".68"/>
        <path d="M180 218V542M420 218V542" stroke="#94a3b8" stroke-width="2" stroke-dasharray="6 5" opacity=".32"/>
        <rect x="174" y="246" width="252" height="14" fill="#94a3b8" fill-opacity=".2"/>
        <path d="M174 249H426" stroke="#e2e8f0" stroke-width="3" opacity=".68"/>
        <path d="M174 256H426" stroke="#60a5fa" stroke-width="2.5" opacity=".72"/>
        <path d="M174 261H426" stroke="#cbd5e1" stroke-width="1.5" opacity=".45"/>
        <g>
          <rect x="218" y="278" width="164" height="238" rx="22" fill="#171e2a" stroke="#39465c" stroke-width="4"/>
          <rect x="226" y="286" width="148" height="222" rx="15" fill="#070a10" stroke="#1e2736" stroke-width="2"/>
          <rect x="278" y="294" width="44" height="5" rx="2.5" fill="#1b2330"/>
          <polygon points="226,356 374,286 374,334 226,406" fill="url(#tnoGlint)"/>
          <polygon points="226,418 374,348 374,366 226,436" fill="#bfdbfe" opacity=".1"/>
        </g>
        <path d="M182 288L220 326M418 312L376 352M186 484L234 452M414 472L366 438" stroke="#e2e8f0" stroke-width="2" stroke-linecap="round" opacity=".24"/>
        <polygon points="172,334 428,232 428,278 172,382" fill="url(#tnoGlint)" opacity=".75"/>
        <path d="M176 534H424" stroke="#cbd5e1" stroke-width="2.5" opacity=".38"/>
      </g>
    </g>`,
  },
  // 어두운 따뜻한 남색 밤 거실 바닥 위, 부드러운 테두리 조명을 받아 반듯하게 세 겹으로 접혀 쌓인 흰 수건 더미와 접힌 쪽 모서리를 누르는 손 실루엣(왼손 엄지 아래 작은 초승달 흔적, 무문자)
  "the-fold": {
    font: "serif", bg: ["#181f30", "#080b14"], ink: "#f6f2eb", accent: "#98d4a2",
    back: () => `<defs>
        <radialGradient id="tfHalo" cx="50%" cy="44%" r="48%"><stop offset="0%" stop-color="#f3e5c8" stop-opacity=".22"/><stop offset="52%" stop-color="#94a8c9" stop-opacity=".08"/><stop offset="100%" stop-color="#080b14" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#tfHalo)"/>
      <path d="M0 518H600V900H0Z" fill="#0c111d"/>
      <g stroke="#1e273b" stroke-width="2.5" opacity=".65">
        <path d="M0 518H600M0 572H600M0 638H600M0 718H600"/>
        <path d="M140 518L40 900M300 518V900M460 518L560 900"/>
      </g>`,
    mark: () => `<g>
      <ellipse cx="308" cy="528" rx="188" ry="22" fill="#04060c" opacity=".86"/>
      <g>
        <rect x="156" y="458" width="304" height="60" rx="22" fill="#bfc5ce" stroke="#7d8799" stroke-width="3"/>
        <path d="M168 488H448" stroke="#9aa3b2" stroke-width="3" opacity=".7"/>
        <path d="M174 472H442" stroke="#e2e6ec" stroke-width="2.5" opacity=".6"/>
        <rect x="152" y="400" width="308" height="62" rx="22" fill="#d4d8df" stroke="#8f98a8" stroke-width="3"/>
        <path d="M164 431H448" stroke="#aeb6c4" stroke-width="3" opacity=".7"/>
        <path d="M172 414H442" stroke="#f1f3f7" stroke-width="3" opacity=".72"/>
        <path d="M158 344Q304 334 452 344Q466 346 466 368Q466 404 446 406H168Q146 404 146 372Q146 346 158 344Z" fill="#eeeae2" stroke="#fff9ee" stroke-width="3.5"/>
        <path d="M162 375H450" stroke="#c7c3ba" stroke-width="3" opacity=".72"/>
        <path d="M168 356Q304 348 442 356" fill="none" stroke="#ffffff" stroke-width="3.5" stroke-linecap="round" opacity=".88"/>
        <path d="M148 358C144 378 148 394 164 402M152 414C148 434 152 450 168 458M156 472C152 492 156 508 172 516" fill="none" stroke="#f8f4ea" stroke-width="3" stroke-linecap="round" opacity=".55"/>
      </g>
      <g>
        <path d="M196 348Q254 358 312 348Q292 368 232 368Q198 368 196 348Z" fill="#64748b" opacity=".28"/>
        <path d="M-12 246L176 286C206 292 238 294 268 308C294 320 318 332 332 346C338 352 332 360 320 360C302 360 282 350 264 346C276 356 288 364 282 372C274 380 252 370 232 362C212 354 190 356 164 346L-12 310Z" fill="#171f2e" stroke="#f3e5c8" stroke-width="3" stroke-linejoin="round"/>
        <path d="M-12 246L174 286C204 292 238 294 268 308C294 320 318 332 330 345" fill="none" stroke="#fef3c7" stroke-width="3.5" stroke-linecap="round" opacity=".75"/>
        <path d="M214 336C222 329 235 329 243 336C235 334 224 334 214 336Z" fill="#e6d0b3" opacity=".82"/>
      </g>
    </g>`,
  },
  // 어두운 밤 병실 배경 위, 천장의 무광 흰 원형 센서 원반 중앙에 켜진 작은 초록 LED 점 하나와 흔들림 없이 멈춰 선 투명 수액 점적통·수액 줄(무문자·무눈금)
  off: {
    font: "sans", bg: ["#101824", "#050911"], ink: "#edf5f2", accent: "#34d399",
    back: () => `<defs>
        <radialGradient id="offLed" cx="50%" cy="28%" r="42%"><stop offset="0%" stop-color="#34d399" stop-opacity=".28"/><stop offset="48%" stop-color="#059669" stop-opacity=".1"/><stop offset="100%" stop-color="#050911" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#offLed)"/>
      <g fill="#0c131f" stroke="#182436" stroke-width="2" opacity=".72">
        <path d="M0 160Q26 380 12 620T28 900H0Z"/>
        <path d="M600 160Q574 380 588 620T572 900H600Z"/>
      </g>
      <path d="M0 248H600" stroke="#1a2638" stroke-width="2" opacity=".55"/>`,
    mark: () => `<g>
      <g>
        <ellipse cx="300" cy="252" rx="116" ry="30" fill="#050911" opacity=".68"/>
        <ellipse cx="300" cy="248" rx="108" ry="26" fill="#cbd5e1" stroke="#64748b" stroke-width="3.5"/>
        <ellipse cx="300" cy="245" rx="94" ry="20" fill="#e8eef4" stroke="#94a3b8" stroke-width="2"/>
        <ellipse cx="300" cy="245" rx="54" ry="11" fill="none" stroke="#94a3b8" stroke-width="1.8" opacity=".6"/>
        <circle cx="300" cy="245" r="26" fill="#34d399" opacity=".24"/>
        <circle cx="300" cy="245" r="12" fill="#34d399" opacity=".52"/>
        <circle cx="300" cy="245" r="5.5" fill="#34d399"/>
        <circle cx="299" cy="244" r="2.2" fill="#ecfdf5"/>
      </g>
      <g>
        <path d="M300 286V328" stroke="#64748b" stroke-width="6" stroke-linecap="round"/>
        <rect x="284" y="324" width="32" height="16" rx="4" fill="#334155" stroke="#94a3b8" stroke-width="2"/>
        <path d="M270 340H330V458C330 472 318 480 310 484H290C282 480 270 472 270 458Z" fill="#94a3b8" fill-opacity=".12" stroke="#cbd5e1" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M272 414Q300 420 328 414V458C328 470 318 478 310 482H290C282 478 272 470 272 458Z" fill="#a7f3d0" fill-opacity=".16"/>
        <path d="M274 414Q300 420 326 414" fill="none" stroke="#d1fae5" stroke-width="2.5" opacity=".78"/>
        <path d="M294 340V364L300 370L306 364V340Z" fill="#cbd5e1" fill-opacity=".45"/>
        <path d="M300 374C295 384 294 390 300 394C306 390 305 384 300 374Z" fill="#e2f8f0" stroke="#6ee7b7" stroke-width="1.5" opacity=".92"/>
        <path d="M280 352V454" stroke="#f8fafc" stroke-width="3.5" stroke-linecap="round" opacity=".52"/>
        <path d="M320 356V444" stroke="#34d399" stroke-width="2" stroke-linecap="round" opacity=".32"/>
        <rect x="288" y="484" width="24" height="14" rx="3" fill="#334155" stroke="#94a3b8" stroke-width="2"/>
        <path d="M300 498V552" stroke="#cbd5e1" stroke-width="5.5" stroke-linecap="round" opacity=".78"/>
        <path d="M298.5 498V552" stroke="#f8fafc" stroke-width="1.8" stroke-linecap="round" opacity=".82"/>
      </g>
    </g>`,
  },
  // 어두운 겨울밤 하천 둑길 배경 위, 오른편의 낡은 하늘색 컨테이너 철판 벽 실루엣과 그 앞에 코를 대고 멈춰 선 작은 주황 삼각 깃발 배달 로봇, 어두운 아스팔트 위 네 개의 옅은 녹슨 원형 볼라드 밑동 자국과 노란 줄자 본체(무문자)
  "before-installation": {
    font: "sans", bg: ["#111b2b", "#060a12"], ink: "#eef4fa", accent: "#f97316",
    back: () => `<defs>
        <radialGradient id="biLamp" cx="30%" cy="28%" r="48%"><stop offset="0%" stop-color="#f59e0b" stop-opacity=".18"/><stop offset="52%" stop-color="#38bdf8" stop-opacity=".08"/><stop offset="100%" stop-color="#060a12" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#biLamp)"/>
      ${range(30).map((i) => `<circle cx="${(i * 193 + 23) % 600}" cy="${(i * 79 + 15) % 290}" r="${1 + (i % 3) * 0.5}" fill="#dbeafe" opacity="${0.12 + (i % 4) * 0.05}"/>`).join("")}
      <path d="M0 356Q140 340 270 352L600 346V468H0Z" fill="#09111d"/>
      <g stroke="#294059" stroke-width="2" opacity=".32">
        <path d="M26 392H170M48 416H148M18 442H124"/>
      </g>
      <path d="M0 456H600V900H0Z" fill="#0c1018"/>
      <path d="M0 456H600" stroke="#223044" stroke-width="3" opacity=".7"/>
      <path d="M0 540H600" stroke="#182231" stroke-width="2" opacity=".55"/>`,
    mark: () => `<g>
      <g>
        <rect x="352" y="232" width="186" height="248" rx="4" fill="#3a5d75" stroke="#648ba6" stroke-width="4"/>
        <rect x="360" y="242" width="174" height="232" fill="#2c495e"/>
        <g stroke="#1c3242" stroke-width="8">
          ${range(8).map((i) => `<path d="M${376 + i * 22} 244V472"/>`).join("")}
        </g>
        <g stroke="#6c9ab8" stroke-width="2.5" opacity=".48">
          ${range(8).map((i) => `<path d="M${381 + i * 22} 246V470"/>`).join("")}
        </g>
        <rect x="352" y="458" width="186" height="22" fill="#273a4a" stroke="#1b2936" stroke-width="2"/>
        <path d="M356 462C390 454 440 468 532 456V478H356Z" fill="#5c3a28" opacity=".42"/>
        <path d="M352 232V480" stroke="#93bdd9" stroke-width="3.5" opacity=".55"/>
      </g>
      <g>
        <polygon points="334,424 354,404 354,458 334,442" fill="#fde68a" opacity=".28"/>
        <ellipse cx="268" cy="482" rx="68" ry="12" fill="#03050a" opacity=".82"/>
        <path d="M222 394V262" stroke="#94a3b8" stroke-width="4.5" stroke-linecap="round"/>
        <polygon points="224,264 278,282 224,302" fill="#f97316" stroke="#fed7aa" stroke-width="2" stroke-linejoin="round"/>
        <polygon points="224,264 260,276 224,288" fill="#fb923c" opacity=".65"/>
        <rect x="206" y="392" width="128" height="72" rx="16" fill="#cbd5e1" stroke="#64748b" stroke-width="3.5"/>
        <rect x="216" y="402" width="108" height="44" rx="10" fill="#1e293b" stroke="#475569" stroke-width="2"/>
        <path d="M214 396H326" stroke="#f8fafc" stroke-width="3" stroke-linecap="round" opacity=".65"/>
        <rect x="328" y="418" width="10" height="20" rx="4" fill="#fef08a" stroke="#f59e0b" stroke-width="2"/>
        <circle cx="333" cy="428" r="14" fill="#facc15" opacity=".22"/>
        <circle cx="236" cy="468" r="16" fill="#0f172a" stroke="#475569" stroke-width="4"/>
        <circle cx="236" cy="468" r="6" fill="#94a3b8"/>
        <circle cx="304" cy="468" r="16" fill="#0f172a" stroke="#475569" stroke-width="4"/>
        <circle cx="304" cy="468" r="6" fill="#94a3b8"/>
      </g>
      <g>
        ${[138, 224, 314, 404].map((x, i) => `<g transform="translate(${x} ${512 + (i % 2) * 8})">
          <ellipse cx="0" cy="0" rx="22" ry="8" fill="#1b1817" stroke="#6b4231" stroke-width="3.2" opacity=".78"/>
          <ellipse cx="0" cy="0" rx="13" ry="4.5" fill="#2c221d" stroke="#8a563e" stroke-width="1.6" opacity=".65"/>
        </g>`).join("")}
      </g>
      <g transform="translate(120 486) rotate(-8)">
        <ellipse cx="38" cy="46" rx="46" ry="8" fill="#04060b" opacity=".82"/>
        <path d="M74 34H132" stroke="#d4d4d8" stroke-width="10" stroke-linecap="round"/>
        <path d="M74 34H130" stroke="#f4f4f5" stroke-width="6" stroke-linecap="round"/>
        <g stroke="#334155" stroke-width="1.8">
          <path d="M88 30V38M98 31V37M108 30V38M118 31V37"/>
        </g>
        <path d="M132 28V42" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>
        <rect x="6" y="4" width="72" height="44" rx="14" fill="#eab308" stroke="#a16207" stroke-width="3"/>
        <path d="M16 10H68" stroke="#fef08a" stroke-width="3" stroke-linecap="round" opacity=".72"/>
        <rect x="20" y="16" width="38" height="22" rx="8" fill="#1e242d" stroke="#475569" stroke-width="2"/>
        <circle cx="39" cy="27" r="5" fill="#eab308" opacity=".85"/>
        <path d="M6 22V34" stroke="#1e242d" stroke-width="6" stroke-linecap="round"/>
      </g>
    </g>`,
  },
  // 어두운 겨울밤 장터 배경 위, 은은한 가스 불빛이 테두리에 감도는 둥근 검은 무쇠 철판과 그 위에서 노릇하게 익어 가는 감자적 한 장, 나무 좌판 위에 나란히 놓인 낡은 양철 강판과 꺼진 검은 휴대폰 실루엣(무문자)
  gamjajeok: {
    font: "serif", bg: ["#18151d", "#07080d"], ink: "#f7efe4", accent: "#f59e0b",
    back: () => `<defs>
        <radialGradient id="gjFlame" cx="50%" cy="40%" r="46%"><stop offset="0%" stop-color="#f97316" stop-opacity=".26"/><stop offset="48%" stop-color="#38bdf8" stop-opacity=".12"/><stop offset="100%" stop-color="#07080d" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#gjFlame)"/>
      ${range(34).map((i) => `<circle cx="${(i * 181 + 37) % 600}" cy="${(i * 89 + 21) % 360}" r="${1 + (i % 3) * 0.55}" fill="#e2e8f0" opacity="${0.14 + (i % 4) * 0.06}"/>`).join("")}
      <path d="M0 448H600V900H0Z" fill="#1c1411"/>
      <g stroke="#2d201a" stroke-width="2.5" opacity=".75">
        <path d="M0 448H600M0 494H600M0 546H600M0 608H600M0 682H600"/>
      </g>`,
    mark: () => `<g>
      <defs>
        <radialGradient id="gjPancake" cx="46%" cy="42%" r="54%"><stop offset="0%" stop-color="#f5d07a"/><stop offset="56%" stop-color="#d49035"/><stop offset="86%" stop-color="#9a5618"/><stop offset="100%" stop-color="#6b3810"/></radialGradient>
      </defs>
      <g fill="none" stroke="#f8fafc" stroke-linecap="round" opacity=".16">
        <path d="M236 286C222 254 248 232 234 202" stroke-width="8"/>
        <path d="M302 276C288 242 316 220 300 188" stroke-width="10"/>
        <path d="M366 288C354 256 378 236 364 206" stroke-width="7"/>
      </g>
      <g>
        <ellipse cx="300" cy="408" rx="174" ry="62" fill="#f97316" opacity=".18"/>
        <ellipse cx="300" cy="406" rx="160" ry="52" fill="#38bdf8" opacity=".2"/>
        ${range(16).map((i) => {
          const a = (i * Math.PI * 2) / 16;
          const x = (300 + Math.cos(a) * 148).toFixed(1);
          const y = (402 + Math.sin(a) * 44).toFixed(1);
          return `<circle cx="${x}" cy="${y}" r="6.5" fill="${i % 2 === 0 ? "#60a5fa" : "#fb923c"}" opacity=".55"/>`;
        }).join("")}
        <ellipse cx="300" cy="396" rx="164" ry="58" fill="#14171e" stroke="#363d4a" stroke-width="5"/>
        <path d="M126 382C112 382 110 398 128 400M474 382C488 382 490 398 472 400" fill="none" stroke="#475569" stroke-width="9" stroke-linecap="round"/>
        <ellipse cx="300" cy="382" rx="154" ry="54" fill="#202530" stroke="#475162" stroke-width="4.5"/>
        <ellipse cx="300" cy="382" rx="140" ry="46" fill="#181c24"/>
        <path d="M192 374C196 346 252 336 306 338C362 340 412 354 410 382C408 408 358 422 296 420C234 418 188 400 192 374Z" fill="url(#gjPancake)" stroke="#7c3f12" stroke-width="2.5"/>
        <ellipse cx="268" cy="368" rx="46" ry="16" fill="#fde68a" opacity=".22"/>
        <g fill="#7c3f12" opacity=".48">
          <ellipse cx="238" cy="376" rx="14" ry="6"/>
          <ellipse cx="332" cy="364" rx="18" ry="7"/>
          <ellipse cx="358" cy="392" rx="15" ry="6"/>
          <ellipse cx="284" cy="398" rx="20" ry="6"/>
          <ellipse cx="220" cy="392" rx="11" ry="4.5"/>
        </g>
        <path d="M214 358Q294 342 382 362" fill="none" stroke="#fef3c7" stroke-width="2.5" stroke-linecap="round" opacity=".35"/>
      </g>
      <g transform="translate(132 458) rotate(-7)">
        <ellipse cx="64" cy="64" rx="68" ry="14" fill="#080504" opacity=".78"/>
        <path d="M12 24C2 24 0 46 14 48" fill="none" stroke="#94a3b8" stroke-width="6" stroke-linecap="round"/>
        <rect x="14" y="10" width="112" height="58" rx="10" fill="#7c8796" stroke="#cbd5e1" stroke-width="3.5"/>
        <rect x="24" y="18" width="92" height="42" rx="5" fill="#5e6875" stroke="#94a3b8" stroke-width="1.8"/>
        <g fill="#1e2530">
          ${range(4).map((r) => range(7).map((c) => `<circle cx="${34 + c * 12}" cy="${25 + r * 9.5}" r="2.2"/>`).join("")).join("")}
        </g>
        <path d="M20 14H120" stroke="#f1f5f9" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>
      </g>
      <g transform="translate(342 464) rotate(8)">
        <ellipse cx="60" cy="64" rx="64" ry="12" fill="#080504" opacity=".82"/>
        <rect x="8" y="8" width="108" height="58" rx="12" fill="#181e28" stroke="#475569" stroke-width="3.5"/>
        <rect x="16" y="14" width="92" height="46" rx="7" fill="#070a10" stroke="#252f40" stroke-width="1.8"/>
        <polygon points="16,42 74,14 96,14 28,60 16,60" fill="#cbd5e1" opacity=".14"/>
      </g>
    </g>`,
  },
  // 어두운 밤 사진관 암실 배경과 은은한 붉은 안전등 잔광 위, 부드럽게 빛나는 사각 라이트박스 유리판에 놓인 명암 반전 4×5 필름 네거티브 프레임 실루엣(추상 빛줄기만 표현), 그 곁의 뾰족한 나무 연필 한 자루와 작은 둥근 루페(무문자)
  retouch: {
    font: "serif", bg: ["#1d1015", "#080508"], ink: "#f7ecec", accent: "#ef4444",
    back: () => `<defs>
        <radialGradient id="rtSafe" cx="24%" cy="22%" r="48%"><stop offset="0%" stop-color="#ef4444" stop-opacity=".36"/><stop offset="48%" stop-color="#991b1b" stop-opacity=".14"/><stop offset="100%" stop-color="#080508" stop-opacity="0"/></radialGradient>
        <radialGradient id="rtBoxGlow" cx="50%" cy="44%" r="42%"><stop offset="0%" stop-color="#fef3c7" stop-opacity=".22"/><stop offset="58%" stop-color="#e2e8f0" stop-opacity=".06"/><stop offset="100%" stop-color="#080508" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#rtSafe)"/>
      <rect width="600" height="900" fill="url(#rtBoxGlow)"/>
      <circle cx="136" cy="186" r="24" fill="#ef4444" opacity=".2"/>
      <circle cx="136" cy="186" r="10" fill="#f87171" opacity=".75"/>
      <path d="M0 508H600V900H0Z" fill="#0c080a"/>
      <path d="M0 508H600" stroke="#2f1c22" stroke-width="2.5" opacity=".75"/>`,
    mark: () => `<g>
      <ellipse cx="294" cy="494" rx="184" ry="22" fill="#040204" opacity=".88"/>
      <g transform="rotate(-4 294 374)">
        <rect x="134" y="254" width="320" height="232" rx="14" fill="#262128" stroke="#524654" stroke-width="5"/>
        <rect x="150" y="270" width="288" height="200" rx="8" fill="#efe9dc" stroke="#d6cfc2" stroke-width="3"/>
        <rect x="156" y="276" width="276" height="188" rx="5" fill="#faf6ee" opacity=".72"/>
        <g transform="rotate(3 294 370)">
          <rect x="196" y="290" width="196" height="158" rx="4" fill="#17191f" stroke="#363a45" stroke-width="3"/>
          <path d="M372 290L392 290L392 308L382 304L376 298Z" fill="#faf6ee"/>
          <rect x="210" y="304" width="168" height="130" fill="#0d0f14" stroke="#474d5c" stroke-width="1.8"/>
          <g fill="none" stroke-linecap="round">
            <path d="M236 392C250 338 282 318 308 324C334 330 352 356 350 398" stroke="#cbd5e1" stroke-width="12" opacity=".2"/>
            <path d="M248 394C260 348 286 330 308 334C328 338 342 358 340 396" stroke="#f8fafc" stroke-width="4.5" opacity=".72"/>
            <path d="M262 362C278 352 310 352 326 362" stroke="#ffffff" stroke-width="2.6" opacity=".88"/>
            <path d="M266 374C282 366 308 366 322 374" stroke="#e2e8f0" stroke-width="2" opacity=".76"/>
            <path d="M270 385C284 379 304 379 318 385" stroke="#cbd5e1" stroke-width="1.8" opacity=".62"/>
            <path d="M238 416Q294 402 350 418" stroke="#94a3b8" stroke-width="3" opacity=".42"/>
          </g>
        </g>
      </g>
      <g transform="translate(268 492) rotate(-14)">
        <ellipse cx="0" cy="14" rx="126" ry="8" fill="#050304" opacity=".55"/>
        <polygon points="-132,0 -88,-9.5 -88,9.5" fill="#e5c399" stroke="#85633e" stroke-width="1.8" stroke-linejoin="round"/>
        <polygon points="-132,0 -114,-4 -114,4" fill="#181c24"/>
        <rect x="-88" y="-9.5" width="194" height="19" rx="2" fill="#4f635c" stroke="#2c3a35" stroke-width="2"/>
        <rect x="-88" y="-9.5" width="194" height="5.5" fill="#7c968d" opacity=".68"/>
        <rect x="106" y="-9.5" width="14" height="19" rx="2" fill="#334155" stroke="#1e293b" stroke-width="1.8"/>
      </g>
      <g transform="translate(432 478)">
        <ellipse cx="0" cy="48" rx="48" ry="13" fill="#040204" opacity=".82"/>
        <path d="M-36 10L-44 42C-44 50 -24 56 0 56C24 56 44 50 44 42L36 10Z" fill="#e2e8f0" fill-opacity=".22" stroke="#cbd5e1" stroke-width="2.5" stroke-opacity=".68"/>
        <path d="M-30 -24H30L36 12C36 20 20 26 0 26C-20 26 -36 20 -36 12Z" fill="#1e2129" stroke="#525b6e" stroke-width="3"/>
        <ellipse cx="0" cy="-24" rx="30" ry="12" fill="#2d323e" stroke="#7c879c" stroke-width="3"/>
        <ellipse cx="0" cy="-24" rx="22" ry="8" fill="#94a3b8" fill-opacity=".35" stroke="#e2e8f0" stroke-width="1.8"/>
        <path d="M-14 -26A18 6 0 0 1 12 -27" fill="none" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity=".75"/>
      </g>
    </g>`,
  },
  // 비 젖은 어두운 밤 공장 배경 위, 차분한 노란색 로봇 관절 실루엣 아래 손때 묻은 투명 커버 안에서 붉게 빛나는 원형 비상정지 버튼, 하얀 빈 클립보드 종이 한 장과 어두운 바닥의 미세한 은빛 가루 점들(무문자)
  "permit-on-the-arm": {
    font: "sans", bg: ["#111824", "#06090f"], ink: "#eef3f8", accent: "#ef4444",
    back: () => `<defs>
        <radialGradient id="paRed" cx="42%" cy="46%" r="38%"><stop offset="0%" stop-color="#ef4444" stop-opacity=".34"/><stop offset="48%" stop-color="#991b1b" stop-opacity=".12"/><stop offset="100%" stop-color="#06090f" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#paRed)"/>
      <g stroke="#1d2a3d" stroke-width="3" opacity=".62">
        <path d="M0 204H600M0 326H600M148 0V474M452 0V474"/>
      </g>
      <g stroke="#93b4d8" stroke-width="1.8" stroke-linecap="round" opacity=".26">
        ${range(48).map((i) => `<path d="M${(i * 167 + 19) % 620} ${(i * 89 + 13) % 520}l-16 44"/>`).join("")}
      </g>
      <path d="M0 476H600V900H0Z" fill="#080d15"/>
      <path d="M0 476H600" stroke="#223146" stroke-width="3" opacity=".7"/>`,
    mark: () => `<g>
      <g>
        <path d="M88 214L204 236L294 294L266 332L182 280L88 262Z" fill="#b38424" stroke="#e0b24a" stroke-width="3.5" stroke-linejoin="round"/>
        <path d="M292 292L374 246L398 282L312 332Z" fill="#9a6f1d" stroke="#d4a640" stroke-width="3" stroke-linejoin="round"/>
        <circle cx="288" cy="312" r="32" fill="#232c3b" stroke="#64748b" stroke-width="4.5"/>
        <circle cx="288" cy="312" r="17" fill="#c99728" stroke="#475569" stroke-width="3"/>
        <circle cx="288" cy="312" r="6" fill="#0f172a"/>
        <path d="M168 278C206 322 254 342 308 326" fill="none" stroke="#141b26" stroke-width="11" stroke-linecap="round"/>
        <path d="M168 278C206 322 254 342 308 326" fill="none" stroke="#334155" stroke-width="3" stroke-dasharray="6 6" stroke-linecap="round"/>
      </g>
      <g>
        <ellipse cx="222" cy="494" rx="88" ry="14" fill="#03050a" opacity=".84"/>
        <rect x="150" y="346" width="144" height="146" rx="14" fill="#222a38" stroke="#475569" stroke-width="4"/>
        <rect x="164" y="360" width="116" height="118" rx="8" fill="#c89a2b" stroke="#856217" stroke-width="2.5"/>
        <circle cx="222" cy="419" r="56" fill="#ef4444" opacity=".24"/>
        <circle cx="222" cy="419" r="40" fill="#991b1b" stroke="#450a0a" stroke-width="4"/>
        <circle cx="222" cy="416" r="34" fill="#ef4444" stroke="#fca5a5" stroke-width="2.5"/>
        <ellipse cx="212" cy="404" rx="14" ry="8" transform="rotate(-24 212 404)" fill="#fee2e2" opacity=".48"/>
        <rect x="142" y="338" width="160" height="162" rx="16" fill="#e2e8f0" fill-opacity=".12" stroke="#cbd5e1" stroke-width="3.5" stroke-opacity=".55"/>
        <path d="M150 344H294" stroke="#f8fafc" stroke-width="4" stroke-linecap="round" opacity=".45"/>
        <path d="M154 374L216 342M234 494L296 456" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round" opacity=".22"/>
        <ellipse cx="238" cy="442" rx="22" ry="14" fill="#cbd5e1" opacity=".1"/>
      </g>
      <g transform="translate(332 344) rotate(7)">
        <ellipse cx="76" cy="176" rx="76" ry="12" fill="#03050a" opacity=".8"/>
        <rect x="6" y="14" width="140" height="164" rx="10" fill="#2c3442" stroke="#526075" stroke-width="3.5"/>
        <path d="M18 30H134V164Q102 160 76 165T18 162Z" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="2" stroke-linejoin="round"/>
        <path d="M18 30H134V66L18 94Z" fill="#ffffff" opacity=".42"/>
        <rect x="46" y="4" width="60" height="24" rx="6" fill="#64748b" stroke="#94a3b8" stroke-width="2.5"/>
        <rect x="58" y="10" width="36" height="8" rx="4" fill="#1e293b"/>
      </g>
      <g fill="#e2e8f0">
        ${[
          [116, 514, 2.2, 0.72], [134, 524, 1.5, 0.55], [156, 518, 2.6, 0.85],
          [178, 532, 1.8, 0.68], [202, 520, 2.4, 0.8], [224, 536, 1.4, 0.52],
          [246, 516, 2.8, 0.9], [268, 528, 1.9, 0.75], [286, 518, 2.5, 0.88],
          [304, 534, 1.6, 0.62], [322, 522, 2.2, 0.78], [344, 538, 1.5, 0.54],
          [258, 506, 1.6, 0.66], [276, 504, 2.1, 0.82], [294, 508, 1.7, 0.7],
          [188, 508, 1.4, 0.5], [312, 512, 1.5, 0.58], [362, 526, 1.4, 0.48],
        ].map(([x, y, r, o]) => `<circle cx="${x}" cy="${y}" r="${r}" opacity="${o}"/>`).join("")}
      </g>
    </g>`,
  },
  // 어두운 겨울밤 스튜디오 배경 위, 부드러운 푸른빛 세로 화면 잔광을 등진 짙은 검은 코트 라펠 깃 실루엣, 손끝에서 떠도는 작은 흰 실밥 한 올, 모서리가 살짝 접힌 종이 귀퉁이와 붉은 크레용 선 흔적(무문자)
  "the-collar": {
    font: "serif", bg: ["#121a2b", "#050811"], ink: "#f3f6fa", accent: "#e04f4f",
    back: () => `<defs>
        <radialGradient id="tcScreenGlow" cx="46%" cy="40%" r="48%"><stop offset="0%" stop-color="#60a5fa" stop-opacity=".34"/><stop offset="48%" stop-color="#2563eb" stop-opacity=".13"/><stop offset="100%" stop-color="#050811" stop-opacity="0"/></radialGradient>
        <linearGradient id="tcPanelGrad" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#93c5fd" stop-opacity=".38"/><stop offset="60%" stop-color="#3b82f6" stop-opacity=".18"/><stop offset="100%" stop-color="#1e3a8a" stop-opacity=".06"/></linearGradient>
      </defs>
      <rect width="600" height="900" fill="url(#tcScreenGlow)"/>
      ${range(32).map((i) => `<circle cx="${(i * 187 + 29) % 600}" cy="${(i * 93 + 17) % 520}" r="${1 + (i % 3) * 0.55}" fill="#dbeafe" opacity="${0.1 + (i % 4) * 0.05}"/>`).join("")}
      <path d="M0 554H600V900H0Z" fill="#070a12" opacity=".9"/>
      <path d="M0 554H600" stroke="#1e2d44" stroke-width="2.5" opacity=".65"/>`,
    mark: () => `<g>
      <rect x="206" y="218" width="166" height="276" rx="14" fill="#0d1729" stroke="#3b5a84" stroke-width="3.5"/>
      <rect x="216" y="228" width="146" height="256" rx="8" fill="url(#tcPanelGrad)"/>
      <path d="M226 244H352M226 312H352M226 382H352" stroke="#bfdbfe" stroke-width="1.4" opacity=".16"/>
      <g>
        <path d="M108 538L136 392C146 346 184 316 232 304L268 378L318 304C366 316 404 346 414 392L442 538Z" fill="#0d111a" stroke="#60a5fa" stroke-width="2.6" stroke-opacity=".58" stroke-linejoin="round"/>
        <path d="M232 304L202 350L234 374L214 396L275 496L268 378Z" fill="#182030" stroke="#93c5fd" stroke-width="2.4" stroke-opacity=".68" stroke-linejoin="round"/>
        <path d="M318 304L348 350L316 374L336 396L275 496L282 378Z" fill="#141b29" stroke="#7ea6d9" stroke-width="2.4" stroke-opacity=".58" stroke-linejoin="round"/>
        <path d="M236 306Q275 322 314 306L298 376L275 414L252 376Z" fill="#070a10" stroke="#334155" stroke-width="2"/>
        <path d="M232 304L202 350L234 374M318 304L348 350L316 374" fill="none" stroke="#dbeafe" stroke-width="2.2" stroke-linecap="round" opacity=".55"/>
        <path d="M138 394C152 350 186 322 230 310" fill="none" stroke="#93c5fd" stroke-width="3" stroke-linecap="round" opacity=".46"/>
      </g>
      <g>
        <path d="M466 300C436 308 408 320 388 336C380 342 384 352 396 348C416 342 442 336 472 334Z" fill="#1e2432" stroke="#93c5fd" stroke-width="2.2" stroke-opacity=".55" stroke-linejoin="round"/>
        <path d="M388 336C374 328 360 338 346 330C336 324 338 308 326 302C316 297 306 304 298 296" fill="none" stroke="#ffffff" stroke-width="3.2" stroke-linecap="round" opacity=".92"/>
        <path d="M346 330C336 324 338 308 326 302" fill="none" stroke="#bfdbfe" stroke-width="7" stroke-linecap="round" opacity=".24"/>
      </g>
      <g transform="translate(332 426) rotate(-7)">
        <ellipse cx="78" cy="116" rx="82" ry="12" fill="#03050a" opacity=".78"/>
        <path d="M10 18H134L154 42V112H10Z" fill="#ece6d8" stroke="#9aa3b2" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M134 18L154 42H134Z" fill="#cbd5e1" stroke="#7c8799" stroke-width="2" stroke-linejoin="round"/>
        <path d="M134 42L122 50L154 42Z" fill="#0f172a" opacity=".2"/>
        <path d="M30 82C46 66 72 60 98 68C112 72 126 66 138 58" fill="none" stroke="#dc2626" stroke-width="11" stroke-linecap="round" opacity=".88"/>
        <path d="M34 84C52 70 76 64 100 72C114 76 126 70 136 62" fill="none" stroke="#f87171" stroke-width="4" stroke-linecap="round" stroke-dasharray="9 6" opacity=".62"/>
        <path d="M40 94C62 84 90 82 118 88" fill="none" stroke="#b91c1c" stroke-width="6.5" stroke-linecap="round" opacity=".74"/>
      </g>
    </g>`,
  },
  // 어두운 비 젖은 을지로 밤 벽면 배경 위, 붉은 주황빛으로 은은하게 빛나는 추상 곡선 유리관 네온 고리 하나, 그 아래 어두운 나무 책상에 놓인 낡은 은색 휴대용 녹음기 실루엣과 반달 모양 귤껍질 두 조각(무문자)
  "one-line": {
    font: "sans", bg: ["#171421", "#07070d"], ink: "#f9f1ea", accent: "#ff5c33",
    back: () => `<defs>
        <radialGradient id="olNeon" cx="50%" cy="32%" r="48%"><stop offset="0%" stop-color="#ff5722" stop-opacity=".36"/><stop offset="48%" stop-color="#c2410c" stop-opacity=".14"/><stop offset="100%" stop-color="#07070d" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#olNeon)"/>
      <g stroke="#242030" stroke-width="2" opacity=".55">
        ${range(8).map((r) => `<path d="M0 ${140 + r * 42}H600"/>`).join("")}
        ${range(6).map((c) => `<path d="M${64 + c * 96} 140V434"/>`).join("")}
      </g>
      <g stroke="#94a3b8" stroke-width="1.7" stroke-linecap="round" opacity=".22">
        ${range(44).map((i) => `<path d="M${(i * 173 + 19) % 620} ${(i * 89 + 11) % 460}l-14 40"/>`).join("")}
      </g>
      <path d="M0 446H600V900H0Z" fill="#181210"/>
      <g stroke="#291f1a" stroke-width="2.5" opacity=".75">
        <path d="M0 446H600M0 494H600M0 552H600M0 624H600"/>
      </g>`,
    mark: () => `<g>
      <g>
        <path d="M188 292V244M412 292V244" stroke="#1e2430" stroke-width="8" stroke-linecap="round"/>
        <rect x="176" y="236" width="24" height="14" rx="4" fill="#2e3545"/>
        <rect x="400" y="236" width="24" height="14" rx="4" fill="#2e3545"/>
        <path d="M168 308C168 256 238 242 298 272C358 302 432 288 432 324C432 366 356 376 296 346C236 316 168 354 168 308Z" fill="none" stroke="#ff3d00" stroke-width="28" stroke-linecap="round" opacity=".2"/>
        <path d="M168 308C168 256 238 242 298 272C358 302 432 288 432 324C432 366 356 376 296 346C236 316 168 354 168 308Z" fill="none" stroke="#ff5e2b" stroke-width="14" stroke-linecap="round" opacity=".52"/>
        <path d="M168 308C168 256 238 242 298 272C358 302 432 288 432 324C432 366 356 376 296 346C236 316 168 354 168 308Z" fill="none" stroke="#ff7a3d" stroke-width="7.5" stroke-linecap="round"/>
        <path d="M168 308C168 256 238 242 298 272C358 302 432 288 432 324C432 366 356 376 296 346C236 316 168 354 168 308Z" fill="none" stroke="#ffedd5" stroke-width="2.6" stroke-linecap="round" opacity=".92"/>
      </g>
      <g transform="translate(132 414) rotate(-8)">
        <ellipse cx="96" cy="116" rx="104" ry="15" fill="#060404" opacity=".82"/>
        <rect x="6" y="24" width="180" height="90" rx="14" fill="#9ea6b2" stroke="#d4dbe4" stroke-width="3"/>
        <rect x="14" y="32" width="164" height="74" rx="9" fill="#7d8694" stroke="#525b68" stroke-width="2"/>
        <rect x="26" y="12" width="44" height="16" rx="5" fill="#525b68" stroke="#94a3b8" stroke-width="2"/>
        <g stroke="#334155" stroke-width="2">
          <path d="M34 15V25M42 15V25M50 15V25M58 15V25"/>
        </g>
        <rect x="26" y="42" width="70" height="30" rx="4" fill="#18202c" stroke="#475569" stroke-width="2"/>
        <path d="M32 57H90" stroke="#fb923c" stroke-width="2" opacity=".32"/>
        <circle cx="48" cy="88" r="9.5" fill="#dc2626" stroke="#450a0a" stroke-width="2.5"/>
        <circle cx="76" cy="88" r="8" fill="#334155" stroke="#cbd5e1" stroke-width="2"/>
        <g fill="#262f3d">
          ${range(4).map((r) => range(5).map((c) => `<circle cx="${116 + c * 11}" cy="${48 + r * 11}" r="2.3"/>`).join("")).join("")}
        </g>
        <path d="M18 34H170" stroke="#f8fafc" stroke-width="2.5" stroke-linecap="round" opacity=".48"/>
      </g>
      <g>
        <ellipse cx="412" cy="524" rx="74" ry="12" fill="#060404" opacity=".78"/>
        <g transform="translate(362 466) rotate(12)">
          <path d="M0 32C14 4 58 2 76 28C56 22 24 24 0 32Z" fill="#f97316" stroke="#c2410c" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M6 30C22 18 52 17 70 27C52 24 26 25 6 30Z" fill="#fde68a" opacity=".82"/>
        </g>
        <g transform="translate(408 494) rotate(-18)">
          <path d="M0 30C14 4 56 2 74 26C54 20 22 22 0 30Z" fill="#ea580c" stroke="#9a3412" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M6 28C22 16 50 15 68 25C50 22 24 23 6 28Z" fill="#fef3c7" opacity=".78"/>
        </g>
      </g>
    </g>`,
  },
  // 어두운 창 없는 밤 책상 배경과 낮은 스탠드 조명 아래, 두꺼운 원고지 뭉치 실루엣, 잔잔한 파형 곡선 위에 얹힌 둥근 황동 루페, 검정·회색·짙은 붉은색 색연필 세 자루와 어두운 카세트테이프 실루엣(무문자)
  handmark: {
    font: "serif", bg: ["#1a1614", "#080706"], ink: "#f7efe3", accent: "#d9a441",
    back: () => `<defs>
        <radialGradient id="hmLamp" cx="34%" cy="24%" r="54%"><stop offset="0%" stop-color="#f5c66c" stop-opacity=".3"/><stop offset="48%" stop-color="#b45309" stop-opacity=".1"/><stop offset="100%" stop-color="#080706" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#hmLamp)"/>
      <path d="M0 468H600V900H0Z" fill="#120f0d"/>
      <path d="M0 468H600" stroke="#2c241e" stroke-width="3" opacity=".75"/>`,
    mark: () => `<g>
      <ellipse cx="272" cy="524" rx="184" ry="20" fill="#040303" opacity=".84"/>
      <g transform="rotate(-5 268 386)">
        <rect x="116" y="294" width="270" height="206" rx="6" fill="#9c9384" stroke="#5c5347" stroke-width="2.5"/>
        <rect x="122" y="280" width="270" height="206" rx="6" fill="#bab1a0" stroke="#6f6659" stroke-width="2.5"/>
        <rect x="128" y="266" width="270" height="206" rx="6" fill="#e8dfd0" stroke="#9e9483" stroke-width="3"/>
        <g stroke="#9fb39c" stroke-width="1.4" opacity=".46">
          ${range(6).map((r) => `<path d="M148 ${292 + r * 28}H378"/>`).join("")}
        </g>
        <path d="M150 374Q172 356 192 374T232 374T272 362T314 374T358 370" fill="none" stroke="#334155" stroke-width="3" stroke-linecap="round" opacity=".72"/>
      </g>
      <g transform="translate(352 246) rotate(9)">
        <ellipse cx="66" cy="82" rx="70" ry="11" fill="#050404" opacity=".68"/>
        <rect x="4" y="4" width="124" height="76" rx="9" fill="#1d2129" stroke="#475569" stroke-width="3"/>
        <rect x="16" y="14" width="100" height="22" rx="3" fill="#d6cec0" opacity=".85"/>
        <rect x="26" y="40" width="80" height="22" rx="6" fill="#0c0f15" stroke="#3b4557" stroke-width="2"/>
        <circle cx="46" cy="51" r="8" fill="#1e2634" stroke="#94a3b8" stroke-width="2"/>
        <circle cx="86" cy="51" r="8" fill="#1e2634" stroke="#94a3b8" stroke-width="2"/>
        <path d="M22 72H110" stroke="#334155" stroke-width="3" stroke-linecap="round"/>
      </g>
      <g transform="translate(248 368)">
        <ellipse cx="6" cy="48" rx="66" ry="18" fill="#0c0a08" opacity=".45"/>
        <circle cx="0" cy="0" r="56" fill="#f7eedc" fill-opacity=".22" stroke="#c8963e" stroke-width="11"/>
        <circle cx="0" cy="0" r="48" fill="none" stroke="#f3d082" stroke-width="3" opacity=".75"/>
        <path d="M-36 4Q-22 -14 -8 4T20 -6T38 4" fill="none" stroke="#1e293b" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M-28 -26A36 36 0 0 1 20 -30" fill="none" stroke="#ffffff" stroke-width="4" stroke-linecap="round" opacity=".65"/>
        <path d="M40 40L72 72" stroke="#a67527" stroke-width="14" stroke-linecap="round"/>
        <path d="M40 40L72 72" stroke="#e5b85c" stroke-width="5" stroke-linecap="round" opacity=".7"/>
      </g>
      <g transform="translate(342 478) rotate(-24)">
        ${[
          { y: -22, body: "#1f242d", hi: "#475569", tip: "#11141a" },
          { y: 0, body: "#8c94a3", hi: "#cbd5e1", tip: "#64748b" },
          { y: 22, body: "#991b1b", hi: "#dc2626", tip: "#7f1d1d" },
        ].map(({ y, body, hi, tip }) => `<g transform="translate(0 ${y})">
          <polygon points="-108,0 -80,-7 -80,7" fill="#e5c79e" stroke="#7c5d37" stroke-width="1.4" stroke-linejoin="round"/>
          <polygon points="-108,0 -96,-3.2 -96,3.2" fill="${tip}"/>
          <rect x="-80" y="-7" width="166" height="14" rx="2" fill="${body}" stroke="#121010" stroke-width="1.6"/>
          <rect x="-80" y="-7" width="166" height="4" fill="${hi}" opacity=".55"/>
        </g>`).join("")}
      </g>
    </g>`,
  },
  // 어두운 비 오는 밤 댐 통합운영실·콘크리트 벽면 배경 위, 어두운 콘크리트 표면에 퍼지는 동심원 미세 진동 파문, 차분한 초록색 작은 상태 점들, 그 가운데 선명하게 켜진 따뜻한 호박/노란색 가로 경고 막대 하나(무문자)
  "normal-range": {
    font: "sans", bg: ["#0d171e", "#04080c"], ink: "#edf5f2", accent: "#f5b82e",
    back: () => `<defs>
        <radialGradient id="nrAmber" cx="50%" cy="42%" r="44%"><stop offset="0%" stop-color="#f59e0b" stop-opacity=".28"/><stop offset="52%" stop-color="#b45309" stop-opacity=".1"/><stop offset="100%" stop-color="#04080c" stop-opacity="0"/></radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#nrAmber)"/>
      <g stroke="#7ca6be" stroke-width="1.7" stroke-linecap="round" opacity=".24">
        ${range(48).map((i) => `<path d="M${(i * 167 + 23) % 620} ${(i * 83 + 11) % 520}l-14 42"/>`).join("")}
      </g>
      <path d="M0 544H600V900H0Z" fill="#060c11" opacity=".92"/>
      <path d="M0 544H600" stroke="#1c2f3d" stroke-width="3" opacity=".75"/>`,
    mark: () => `<g>
      <rect x="96" y="226" width="408" height="304" rx="14" fill="#142029" stroke="#2d4354" stroke-width="4.5"/>
      <rect x="110" y="240" width="380" height="276" rx="8" fill="#101a22" stroke="#1e3140" stroke-width="2"/>
      <g stroke="#1b2c39" stroke-width="2.2" opacity=".75">
        <path d="M236 240V516M364 240V516M110 332H490M110 424H490"/>
      </g>
      <g fill="none" stroke="#6488a0" stroke-linecap="round">
        <circle cx="300" cy="378" r="134" stroke-width="2" opacity=".18"/>
        <circle cx="300" cy="378" r="102" stroke-width="2.4" opacity=".28"/>
        <circle cx="300" cy="378" r="72" stroke-width="2.8" opacity=".4"/>
        <circle cx="300" cy="378" r="44" stroke-width="2.5" opacity=".48"/>
      </g>
      <g>
        ${[148, 198, 248, 300, 352, 402, 452].map((x) => `<g>
          <circle cx="${x}" cy="276" r="10" fill="#10b981" opacity=".18"/>
          <circle cx="${x}" cy="276" r="4.5" fill="#34d399"/>
          <circle cx="${x}" cy="480" r="10" fill="#10b981" opacity=".16"/>
          <circle cx="${x}" cy="480" r="4.2" fill="#34d399" opacity=".88"/>
        </g>`).join("")}
      </g>
      <g>
        <rect x="148" y="352" width="304" height="52" rx="16" fill="#f59e0b" opacity=".24"/>
        <rect x="164" y="362" width="272" height="32" rx="10" fill="#f59e0b" opacity=".52"/>
        <rect x="174" y="368" width="252" height="20" rx="7" fill="#fbbf24" stroke="#fef08a" stroke-width="2"/>
        <rect x="188" y="373" width="224" height="6" rx="3" fill="#fef9c3" opacity=".88"/>
      </g>
    </g>`,
  },
  // 어두운 밤 극장 객석 배경 위, 좁고 따뜻한 영사기 빛줄기 아래 놓인 붉은 벨벳 빈 좌석 실루엣, 누런 우동 국물 원형 얼룩이 번진 접힌 흰 종이 냅킨과 얇은 검은 볼펜(무문자)
  background: {
    font: "serif", bg: ["#16111a", "#060409"], ink: "#f7efe6", accent: "#e09a43",
    back: () => `<defs>
        <linearGradient id="bgBeam" x1="0.12" y1="0" x2="0.62" y2="1">
          <stop offset="0%" stop-color="#fde68a" stop-opacity=".28"/>
          <stop offset="46%" stop-color="#f59e0b" stop-opacity=".14"/>
          <stop offset="100%" stop-color="#060409" stop-opacity="0"/>
        </linearGradient>
        <radialGradient id="bgGlow" cx="46%" cy="38%" r="46%">
          <stop offset="0%" stop-color="#f59e0b" stop-opacity=".22"/>
          <stop offset="60%" stop-color="#7f1d1d" stop-opacity=".1"/>
          <stop offset="100%" stop-color="#060409" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#bgGlow)"/>
      <g fill="#120b14" opacity=".86">
        ${[16, 134, 252, 370, 488].map((x) => `<rect x="${x}" y="276" width="96" height="128" rx="18"/>`).join("")}
        ${[-28, 92, 212, 332, 452, 572].map((x) => `<rect x="${x}" y="350" width="102" height="148" rx="20"/>`).join("")}
      </g>
      <polygon points="74,0 164,0 478,610 184,610" fill="url(#bgBeam)"/>
      <g fill="#fef3c7">
        ${range(28).map((i) => `<circle cx="${130 + ((i * 83) % 280)}" cy="${60 + ((i * 57) % 420)}" r="${1 + (i % 3) * 0.6}" opacity="${0.14 + (i % 4) * 0.08}"/>`).join("")}
      </g>
      <path d="M0 538H600V900H0Z" fill="#07050a" opacity=".92"/>
      <path d="M0 538H600" stroke="#241825" stroke-width="2.5" opacity=".7"/>`,
    mark: () => `<g>
      <ellipse cx="272" cy="536" rx="164" ry="18" fill="#030205" opacity=".86"/>
      <g>
        <rect x="174" y="458" width="18" height="72" rx="5" fill="#18121c" stroke="#3c2a3a" stroke-width="2"/>
        <rect x="348" y="458" width="18" height="72" rx="5" fill="#18121c" stroke="#3c2a3a" stroke-width="2"/>
        <rect x="164" y="232" width="212" height="222" rx="34" fill="#6b1420" stroke="#a62839" stroke-width="3.5"/>
        <rect x="180" y="246" width="180" height="194" rx="24" fill="#881928"/>
        <path d="M188 260C226 242 314 242 352 260" fill="none" stroke="#f5b87a" stroke-width="4" stroke-linecap="round" opacity=".42"/>
        <path d="M226 254V430M314 254V430" stroke="#530e18" stroke-width="3.5" opacity=".55"/>
        <rect x="168" y="408" width="204" height="58" rx="18" fill="#520f19" stroke="#992334" stroke-width="3"/>
        <path d="M188 422H352" stroke="#d96b6b" stroke-width="3" stroke-linecap="round" opacity=".36"/>
        <rect x="136" y="348" width="38" height="122" rx="14" fill="#3a0d16" stroke="#7c1d2b" stroke-width="3"/>
        <rect x="366" y="348" width="38" height="122" rx="14" fill="#3a0d16" stroke="#7c1d2b" stroke-width="3"/>
        <path d="M144 358H166M374 358H396" stroke="#eab377" stroke-width="2.5" stroke-linecap="round" opacity=".45"/>
      </g>
      <g transform="translate(310 412) rotate(-9)">
        <ellipse cx="86" cy="116" rx="94" ry="14" fill="#030205" opacity=".82"/>
        <path d="M12 24L154 14L170 104L24 114Z" fill="#ebe3d5" stroke="#a89f91" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M18 68L162 58" stroke="#cfc4b2" stroke-width="2.2" opacity=".85"/>
        <path d="M88 18L98 109" stroke="#d8cebe" stroke-width="1.8" opacity=".65"/>
        <circle cx="96" cy="64" r="34" fill="#c98a2b" opacity=".24"/>
        <circle cx="96" cy="64" r="27" fill="none" stroke="#b9771c" stroke-width="5.5" opacity=".52"/>
        <ellipse cx="99" cy="66" rx="22" ry="19" fill="#d99a32" opacity=".28"/>
        <circle cx="116" cy="50" r="8" fill="#c48120" opacity=".26"/>
        <circle cx="72" cy="76" r="5" fill="#b46f16" opacity=".24"/>
        <g transform="translate(86 82) rotate(24)">
          <rect x="-82" y="-5" width="150" height="10" rx="5" fill="#171921" stroke="#475569" stroke-width="1.6"/>
          <path d="M-66 -2H48" stroke="#94a3b8" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>
          <polygon points="68,-4.5 84,0 68,4.5" fill="#cbd5e1"/>
          <polygon points="80,-1.2 86,0 80,1.2" fill="#0f172a"/>
          <rect x="-66" y="-8.5" width="44" height="3.5" rx="1.5" fill="#64748b"/>
        </g>
      </g>
    </g>`,
  },
  // 어두운 푸른빛 포렌식 밤 배경 위, 사방으로 미세하게 갈라진 반투명 유리 격자 조각들 사이로 비치는 비 젖은 아스팔트와 외로운 호박색 오토바이 전조등 점, 아래 놓인 무표시 크라프트 서류 봉투(무문자)
  "no-master": {
    font: "sans", bg: ["#0d192b", "#04070e"], ink: "#eef4fb", accent: "#f59e0b",
    back: () => `<defs>
        <radialGradient id="nmHeadlight" cx="50%" cy="38%" r="42%">
          <stop offset="0%" stop-color="#fbbf24" stop-opacity=".42"/>
          <stop offset="35%" stop-color="#d97706" stop-opacity=".16"/>
          <stop offset="100%" stop-color="#04070e" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="nmBlueWash" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity=".16"/>
          <stop offset="55%" stop-color="#1d4ed8" stop-opacity=".08"/>
          <stop offset="100%" stop-color="#04070e" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect width="600" height="900" fill="url(#nmBlueWash)"/>
      <rect width="600" height="900" fill="url(#nmHeadlight)"/>
      <path d="M0 442H600V900H0Z" fill="#070d17" opacity=".92"/>
      <path d="M0 442H600" stroke="#1e3550" stroke-width="2.5" opacity=".7"/>
      <g stroke="#fbbf24" stroke-linecap="round" opacity=".28">
        <path d="M294 452H306M286 468H314M276 486H324M290 506H310M282 526H318" stroke-width="3.5"/>
      </g>
      <g stroke="#93c5fd" stroke-width="1.5" stroke-linecap="round" opacity=".22">
        ${range(44).map((i) => `<path d="M${(i * 169 + 17) % 620} ${(i * 89 + 13) % 440}l-12 36"/>`).join("")}
      </g>`,
    mark: () => `<g>
      <g>
        <rect x="116" y="222" width="368" height="224" rx="10" fill="#0b1728" fill-opacity=".55" stroke="#60a5fa" stroke-width="2.4" stroke-opacity=".48"/>
        <g stroke="#60a5fa" stroke-width="1.2" opacity=".22">
          ${[176, 238, 300, 362, 424].map((x) => `<path d="M${x} 222V446"/>`).join("")}
          ${[266, 312, 358, 404].map((y) => `<path d="M116 ${y}H484"/>`).join("")}
        </g>
        <g fill="#93c5fd" opacity=".09">
          <polygon points="300,342 154,222 262,222"/>
          <polygon points="300,342 388,222 484,264"/>
          <polygon points="300,342 484,370 402,446"/>
          <polygon points="300,342 116,386 218,446"/>
        </g>
        <g fill="none" stroke="#bae6fd" stroke-linecap="round" stroke-linejoin="round" opacity=".72">
          <path d="M300 342L242 274L154 222" stroke-width="2.2"/>
          <path d="M300 342L318 268L262 222" stroke-width="1.8"/>
          <path d="M300 342L364 282L456 222" stroke-width="2.3"/>
          <path d="M300 342L404 328L484 294" stroke-width="1.9"/>
          <path d="M300 342L394 378L484 424" stroke-width="2.1"/>
          <path d="M300 342L334 402L362 446" stroke-width="1.7"/>
          <path d="M300 342L240 398L178 446" stroke-width="2"/>
          <path d="M300 342L196 346L116 322" stroke-width="1.9"/>
          <path d="M242 274L318 268L364 282L404 328L394 378L334 402L240 398L196 346Z" stroke-width="1.3" opacity=".52"/>
          <path d="M196 346L146 392M364 282L418 262M240 398L278 432" stroke-width="1.2" opacity=".48"/>
        </g>
        <circle cx="300" cy="342" r="46" fill="#f59e0b" opacity=".22"/>
        <circle cx="300" cy="342" r="24" fill="#fbbf24" opacity=".45"/>
        <circle cx="300" cy="342" r="10.5" fill="#fef3c7"/>
        <circle cx="300" cy="342" r="5" fill="#ffffff"/>
      </g>
      <g transform="translate(174 424) rotate(-3)">
        <ellipse cx="128" cy="112" rx="136" ry="15" fill="#02050a" opacity=".86"/>
        <rect x="6" y="10" width="244" height="102" rx="5" fill="#b48a5a" stroke="#785630" stroke-width="3"/>
        <rect x="10" y="14" width="236" height="94" rx="3" fill="#c09665" opacity=".7"/>
        <path d="M6 14L128 66L250 14" fill="#a67c4c" stroke="#6f4e2a" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M6 108L98 56M250 108L158 56" stroke="#8b663c" stroke-width="2" opacity=".55"/>
        <circle cx="128" cy="66" r="7.5" fill="#8b5e34" stroke="#5c3b1e" stroke-width="2"/>
        <path d="M12 16H244" stroke="#e3c59d" stroke-width="2" stroke-linecap="round" opacity=".45"/>
      </g>
    </g>`,
  },
  // 어두운 숯빛 녹음실 밤 배경 위, 은은한 텅스텐 조명 아래 통기타 울림구멍과 여섯 줄 실루엣, 그 위로 매끄럽게 이어지다가 한 곳에서만 부드럽게 솟아오르는 0.4초 들숨 파형 한 줄기(무문자)
  breath: {
    font: "serif", bg: ["#161418", "#070608"], ink: "#f6efe5", accent: "#e8a85c",
    back: () => `<defs>
        <radialGradient id="brLamp" cx="50%" cy="38%" r="50%">
          <stop offset="0%" stop-color="#f5b96b" stop-opacity=".28"/>
          <stop offset="52%" stop-color="#9a5b25" stop-opacity=".11"/>
          <stop offset="100%" stop-color="#070608" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="brBody" cx="50%" cy="46%" r="54%">
          <stop offset="0%" stop-color="#3c2618"/>
          <stop offset="72%" stop-color="#1c120d"/>
          <stop offset="100%" stop-color="#0e0907"/>
        </radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#brLamp)"/>
      <g stroke="#242029" stroke-width="2" opacity=".45">
        ${range(10).map((r) => `<path d="M0 ${80 + r * 54}H600"/>`).join("")}
        ${range(7).map((c) => `<path d="M${48 + c * 84} 0V560"/>`).join("")}
      </g>
      <path d="M0 554H600V900H0Z" fill="#09080a" opacity=".9"/>`,
    mark: () => `<g>
      <path d="M98 334C102 272 154 236 226 236H374C446 236 498 272 502 334C506 378 486 414 478 446C494 486 496 522 486 550H114C104 522 106 486 122 446C114 414 94 378 98 334Z" fill="url(#brBody)" stroke="#5b3d28" stroke-width="3" opacity=".94"/>
      <rect x="242" y="216" width="116" height="72" rx="4" fill="#18110c" stroke="#4a3120" stroke-width="2.5"/>
      <path d="M242 246H358M242 272H358" stroke="#6f4e37" stroke-width="2" opacity=".7"/>
      <circle cx="300" cy="382" r="106" fill="none" stroke="#8a5a32" stroke-width="5" opacity=".7"/>
      <circle cx="300" cy="382" r="97" fill="none" stroke="#d9a45b" stroke-width="2.4" opacity=".72"/>
      <circle cx="300" cy="382" r="90" fill="none" stroke="#6f4727" stroke-width="3.5" opacity=".68"/>
      <circle cx="300" cy="382" r="84" fill="#070506" stroke="#2d1d14" stroke-width="3"/>
      <rect x="218" y="496" width="164" height="32" rx="7" fill="#17100c" stroke="#533724" stroke-width="2.5"/>
      <rect x="242" y="504" width="116" height="5" rx="2.5" fill="#d6c5ae" opacity=".75"/>
      <g>
        ${[
          { x: 255, w: 3.4, c: "#c9965b" },
          { x: 273, w: 3, c: "#d4a46a" },
          { x: 291, w: 2.6, c: "#dfb37b" },
          { x: 309, w: 2.2, c: "#e8c493" },
          { x: 327, w: 1.8, c: "#efe0c8" },
          { x: 345, w: 1.5, c: "#f7efe4" },
        ].map(({ x, w, c }) => `<path d="M${x} 222V514" stroke="${c}" stroke-width="${w}" opacity=".76"/>`).join("")}
      </g>
      <g>
        <path d="M96 384H284C302 384 312 382 322 366C330 352 336 318 346 318C356 318 362 368 370 398C376 416 382 406 390 390C398 378 408 384 422 384H504" fill="none" stroke="#f59e0b" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" opacity=".18"/>
        <path d="M96 384H284C302 384 312 382 322 366C330 352 336 318 346 318C356 318 362 368 370 398C376 416 382 406 390 390C398 378 408 384 422 384H504" fill="none" stroke="#fbbf24" stroke-width="7.5" stroke-linecap="round" stroke-linejoin="round" opacity=".52"/>
        <path d="M96 384H284C302 384 312 382 322 366C330 352 336 318 346 318C356 318 362 368 370 398C376 416 382 406 390 390C398 378 408 384 422 384H504" fill="none" stroke="#fef3c7" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </g>`,
  },
  // 비 내리는 어두운 밤 편집국 책상 배경 위, 낮은 스탠드 빛이 닿는 연한 종이 한 장 한가운데를 가로지른 굵은 검은 먹색 가림 막대 하나와 대각선으로 놓인 뚜껑 닫힌 검은 유성 마커(무문자)
  "sentence-outside": {
    font: "serif", bg: ["#101622", "#06080f"], ink: "#f1f5f9", accent: "#94a3b8",
    back: () => `<defs>
        <radialGradient id="soLamp" cx="38%" cy="28%" r="54%">
          <stop offset="0%" stop-color="#f3e2be" stop-opacity=".26"/>
          <stop offset="50%" stop-color="#94a3b8" stop-opacity=".09"/>
          <stop offset="100%" stop-color="#06080f" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#soLamp)"/>
      <g stroke="#94a3b8" stroke-width="1.6" stroke-linecap="round" opacity=".24">
        ${range(46).map((i) => `<path d="M${(i * 179 + 21) % 620} ${(i * 83 + 9) % 440}l-14 42"/>`).join("")}
      </g>
      <path d="M0 448H600V900H0Z" fill="#0d1119" opacity=".92"/>
      <path d="M0 448H600" stroke="#242e40" stroke-width="3" opacity=".75"/>`,
    mark: () => `<g>
      <ellipse cx="292" cy="526" rx="184" ry="18" fill="#03050a" opacity=".84"/>
      <g transform="rotate(-4 282 372)">
        <rect x="136" y="232" width="286" height="278" rx="4" fill="#d9d3c7" stroke="#858c99" stroke-width="2.5"/>
        <rect x="142" y="226" width="286" height="278" rx="4" fill="#eee8dc" stroke="#a6adba" stroke-width="2.5"/>
        <path d="M142 226H428V312L142 374Z" fill="#ffffff" opacity=".32"/>
        <path d="M174 282H388M174 304H364M174 326H396" stroke="#c8c1b4" stroke-width="5.5" stroke-linecap="round" opacity=".68"/>
        <path d="M174 416H376M174 438H394M174 460H326" stroke="#c8c1b4" stroke-width="5.5" stroke-linecap="round" opacity=".68"/>
        <path d="M164 358L406 354L408 386L162 390Z" fill="#0b0d12"/>
        <path d="M168 362L402 359" stroke="#2a3140" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>
      </g>
      <g transform="translate(384 448) rotate(-38)">
        <ellipse cx="6" cy="20" rx="126" ry="14" fill="#03050a" opacity=".72"/>
        <rect x="-116" y="-13" width="166" height="26" rx="6" fill="#171b24" stroke="#475569" stroke-width="2.2"/>
        <rect x="-106" y="-9" width="146" height="6" rx="3" fill="#475569" opacity=".48"/>
        <rect x="-126" y="-10" width="14" height="20" rx="4" fill="#0f1218" stroke="#334155" stroke-width="2"/>
        <rect x="50" y="-14" width="70" height="28" rx="6" fill="#0e1118" stroke="#64748b" stroke-width="2.4"/>
        <path d="M50 -14V14" stroke="#94a3b8" stroke-width="2.4" opacity=".82"/>
        <rect x="58" y="-10" width="52" height="5.5" rx="2.5" fill="#64748b" opacity=".45"/>
        <path d="M56 -14H106Q114 -14 114 -20H72" fill="none" stroke="#94a3b8" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
    </g>`,
  },
  // 어두운 밤 녹음 부스·편집실 유리 반사 배경 위, 스탠드에 세워진 콘덴서 마이크 실루엣과 가느다란 음향 파형 한 줄기, 그 위 은은하게 빛나는 작은 초록 표시등 점 하나와 어두운 붉은 점 하나(무문자)
  "green-before-ten": {
    font: "sans", bg: ["#0d171c", "#05090d"], ink: "#eef6f4", accent: "#22c55e",
    back: () => `<defs>
        <radialGradient id="gbtGreen" cx="58%" cy="29%" r="44%">
          <stop offset="0%" stop-color="#22c55e" stop-opacity=".28"/>
          <stop offset="50%" stop-color="#15803d" stop-opacity=".1"/>
          <stop offset="100%" stop-color="#05090d" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="gbtGlass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#94a3b8" stop-opacity=".12"/>
          <stop offset="48%" stop-color="#94a3b8" stop-opacity=".02"/>
          <stop offset="100%" stop-color="#64748b" stop-opacity=".08"/>
        </linearGradient>
      </defs>
      <rect width="600" height="900" fill="url(#gbtGreen)"/>
      <g fill="#0a1116" stroke="#182630" stroke-width="2" opacity=".7">
        ${range(11).map((i) => `<rect x="0" y="${92 + i * 40}" width="54" height="24" rx="2"/><rect x="546" y="${92 + i * 40}" width="54" height="24" rx="2"/>`).join("")}
      </g>
      <rect x="74" y="138" width="452" height="414" rx="10" fill="url(#gbtGlass)" stroke="#1e2f3c" stroke-width="3.5"/>
      <path d="M126 140L214 550M162 140L250 550" stroke="#cbd5e1" stroke-width="18" opacity=".04"/>
      <path d="M402 140L482 550" stroke="#cbd5e1" stroke-width="10" opacity=".035"/>
      <path d="M0 552H600V900H0Z" fill="#070c11" opacity=".94"/>
      <path d="M0 552H600" stroke="#1f313e" stroke-width="3" opacity=".75"/>`,
    mark: () => `<g>
      <ellipse cx="300" cy="542" rx="92" ry="12" fill="#020508" opacity=".88"/>
      <g>
        <rect x="230" y="220" width="140" height="34" rx="12" fill="#0d151c" stroke="#293b49" stroke-width="3"/>
        <circle cx="268" cy="237" r="10" fill="#7f1d1d" opacity=".42"/>
        <circle cx="268" cy="237" r="5.2" fill="#991b1b" opacity=".85"/>
        <circle cx="266.5" cy="235.5" r="1.6" fill="#fca5a5" opacity=".35"/>
        <circle cx="334" cy="237" r="32" fill="#22c55e" opacity=".18"/>
        <circle cx="334" cy="237" r="16" fill="#22c55e" opacity=".42"/>
        <circle cx="334" cy="237" r="7.5" fill="#4ade80"/>
        <circle cx="332" cy="235" r="2.6" fill="#dcfce7"/>
      </g>
      <g>
        <path d="M96 382H164C178 382 184 374 192 362C200 350 206 398 214 398C222 398 228 370 236 376C244 382 252 384 264 382H336C348 382 356 368 364 344C372 320 378 418 386 418C394 418 400 354 408 366C416 378 424 388 436 382H504" fill="none" stroke="#22c55e" stroke-width="14" stroke-linecap="round" stroke-linejoin="round" opacity=".16"/>
        <path d="M96 382H164C178 382 184 374 192 362C200 350 206 398 214 398C222 398 228 370 236 376C244 382 252 384 264 382H336C348 382 356 368 364 344C372 320 378 418 386 418C394 418 400 354 408 366C416 378 424 388 436 382H504" fill="none" stroke="#4ade80" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round" opacity=".55"/>
        <path d="M96 382H164C178 382 184 374 192 362C200 350 206 398 214 398C222 398 228 370 236 376C244 382 252 384 264 382H336C348 382 356 368 364 344C372 320 378 418 386 418C394 418 400 354 408 366C416 378 424 388 436 382H504" fill="none" stroke="#dcfce7" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <g>
        <path d="M238 542H362" stroke="#1e293b" stroke-width="14" stroke-linecap="round"/>
        <path d="M254 538H346" stroke="#334155" stroke-width="4" stroke-linecap="round"/>
        <path d="M300 412V538" stroke="#334155" stroke-width="11" stroke-linecap="round"/>
        <path d="M297 416V536" stroke="#64748b" stroke-width="2.5" opacity=".5"/>
        <path d="M262 346C262 410 338 410 338 346" fill="none" stroke="#475569" stroke-width="6.5" stroke-linecap="round"/>
        <path d="M262 360H276M324 360H338" stroke="#64748b" stroke-width="4" stroke-linecap="round"/>
        <rect x="276" y="280" width="48" height="106" rx="24" fill="#17212b" stroke="#64748b" stroke-width="3.5"/>
        <path d="M278 326H322" stroke="#0b1117" stroke-width="4.5"/>
        <g stroke="#475569" stroke-width="2.2" opacity=".8">
          <path d="M286 294H314M282 303H318M281 312H319M282 320H318"/>
        </g>
        <path d="M316 288C322 300 322 350 316 376" fill="none" stroke="#86efac" stroke-width="3" stroke-linecap="round" opacity=".55"/>
        <circle cx="300" cy="396" r="7" fill="#334155" stroke="#64748b" stroke-width="2"/>
      </g>
    </g>`,
  },
  // 비 내리는 어두운 밤 복지관 창가 책상 배경 위, 따뜻한 스탠드 불빛 아래 놓인 백지 귀퉁이와 둥근 나무 손잡이 고무 도장, 뚜껑 열린 붉은 인주함과 종이 위 선명하게 번진 붉은 원형 인영 하나(무문자)
  "the-last-confirmation": {
    font: "serif", bg: ["#131824", "#06080f"], ink: "#f6efe7", accent: "#dc2626",
    back: () => `<defs>
        <radialGradient id="tlcLamp" cx="34%" cy="32%" r="58%">
          <stop offset="0%" stop-color="#f6d598" stop-opacity=".3"/>
          <stop offset="48%" stop-color="#b47b3a" stop-opacity=".11"/>
          <stop offset="100%" stop-color="#06080f" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#tlcLamp)"/>
      <g stroke="#1f2a3d" stroke-width="4" opacity=".65">
        <path d="M0 248H600M218 0V430M438 0V430"/>
      </g>
      <g stroke="#93b4d8" stroke-width="1.8" stroke-linecap="round" opacity=".26">
        ${range(48).map((i) => `<path d="M${(i * 181 + 19) % 620} ${(i * 79 + 11) % 420}l-14 44"/>`).join("")}
      </g>
      <path d="M0 428H600V900H0Z" fill="#121014" opacity=".94"/>
      <path d="M0 428H600" stroke="#2c2422" stroke-width="3.5" opacity=".8"/>`,
    mark: () => `<g>
      <ellipse cx="268" cy="524" rx="188" ry="20" fill="#040407" opacity=".84"/>
      <g transform="rotate(-6 244 398)">
        <path d="M104 282L344 268L368 504L116 518Z" fill="#d9d1c3" stroke="#8b8274" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M112 276L352 262L376 498L124 512Z" fill="#f3ede1" stroke="#aba293" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M112 276L352 262L362 356L118 398Z" fill="#fffaf0" opacity=".48"/>
        <g transform="translate(232 414)">
          <circle cx="0" cy="0" r="48" fill="#dc2626" opacity=".14"/>
          <circle cx="1" cy="-1" r="40" fill="none" stroke="#dc2626" stroke-width="8.5" opacity=".78"/>
          <circle cx="-1" cy="1" r="35" fill="none" stroke="#b91c1c" stroke-width="4.5" stroke-dasharray="18 5 26 4 14 6" opacity=".9"/>
          <circle cx="0" cy="0" r="26" fill="#dc2626" opacity=".16"/>
          <circle cx="2" cy="1" r="19" fill="none" stroke="#b91c1c" stroke-width="3.5" opacity=".72"/>
          <circle cx="-2" cy="-1" r="11" fill="#b91c1c" opacity=".55"/>
        </g>
      </g>
      <g transform="translate(432 454)">
        <ellipse cx="0" cy="36" rx="64" ry="22" fill="#040407" opacity=".78"/>
        <ellipse cx="14" cy="-26" rx="52" ry="26" fill="#1e2430" stroke="#475569" stroke-width="3.5" transform="rotate(-18 14 -26)"/>
        <ellipse cx="14" cy="-26" rx="42" ry="19" fill="#11161f" transform="rotate(-18 14 -26)"/>
        <path d="M-56 6V26C-56 42 56 42 56 26V6Z" fill="#1b202b" stroke="#475569" stroke-width="3"/>
        <ellipse cx="0" cy="6" rx="56" ry="22" fill="#2a3140" stroke="#64748b" stroke-width="3"/>
        <ellipse cx="0" cy="6" rx="45" ry="16" fill="#b91c1c"/>
        <ellipse cx="-6" cy="4" rx="34" ry="11" fill="#dc2626"/>
        <ellipse cx="-12" cy="2" rx="18" ry="5" fill="#f87171" opacity=".45"/>
      </g>
      <g transform="translate(362 346) rotate(14)">
        <ellipse cx="8" cy="108" rx="48" ry="14" fill="#040407" opacity=".55"/>
        <circle cx="0" cy="-58" r="36" fill="#8b5a34" stroke="#4a2c17" stroke-width="3"/>
        <ellipse cx="-10" cy="-68" rx="13" ry="9" fill="#c08a5a" opacity=".55"/>
        <path d="M-16 -28L-24 44H24L16 -28Z" fill="#7c4e2b" stroke="#4a2c17" stroke-width="3" stroke-linejoin="round"/>
        <path d="M-7 -26L-11 42" stroke="#b57d4e" stroke-width="4" opacity=".42"/>
        <rect x="-38" y="42" width="76" height="24" rx="6" fill="#6b4223" stroke="#3f2412" stroke-width="3"/>
        <rect x="-42" y="64" width="84" height="16" rx="4" fill="#272226" stroke="#524950" stroke-width="2.5"/>
        <rect x="-42" y="76" width="84" height="6" rx="2" fill="#b91c1c" opacity=".88"/>
      </g>
    </g>`,
  },
  // 어두운 밤 서점과 창고 그림자 배경 위, 따뜻한 황색 스탠드 불빛 아래 펼쳐진 낡은 양장본의 크림색 책장 사이에 놓인 작은 마른 들꽃 실루엣 하나와 옆에 놓인 책등 조각, 은은한 청록빛 위치 신호 점 하나(무문자)
  "the-spine": {
    font: "serif", bg: ["#171412", "#070606"], ink: "#f5eee2", accent: "#2dd4bf",
    back: () => `<defs>
        <radialGradient id="tsLamp" cx="46%" cy="36%" r="54%">
          <stop offset="0%" stop-color="#f5c66c" stop-opacity=".3"/>
          <stop offset="50%" stop-color="#9a6423" stop-opacity=".11"/>
          <stop offset="100%" stop-color="#070606" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="600" height="900" fill="url(#tsLamp)"/>
      <g fill="#121010" stroke="#26201c" stroke-width="2" opacity=".7">
        <path d="M0 170H268M0 282H268"/>
        ${[16, 44, 70, 102, 128, 160, 188, 220].map((x, i) => `<rect x="${x}" y="${86 + (i % 3) * 10}" width="${20 + (i % 2) * 6}" height="${84 - (i % 3) * 10}" rx="2"/>`).join("")}
      </g>
      <g stroke="#20252c" stroke-width="3.5" opacity=".55">
        <path d="M352 40V430M484 40V430M352 156H600M352 296H600"/>
        <path d="M352 156L484 296M484 156L352 296"/>
      </g>
      <path d="M0 434H600V900H0Z" fill="#0f0c0a" opacity=".94"/>
      <path d="M0 434H600" stroke="#2c231c" stroke-width="3" opacity=".75"/>`,
    mark: () => `<g>
      <ellipse cx="282" cy="520" rx="188" ry="20" fill="#040302" opacity=".86"/>
      <g transform="rotate(-4 274 390)">
        <path d="M98 312L272 326L450 306L466 496L274 514L88 498Z" fill="#3b261b" stroke="#624231" stroke-width="4" stroke-linejoin="round"/>
        <path d="M108 300C166 290 230 296 272 324V496C228 474 166 472 102 486Z" fill="#e6dac3" stroke="#a69376" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M116 292C170 284 232 290 272 320V488C230 468 170 466 110 478Z" fill="#f3ead8" stroke="#baa789" stroke-width="2" stroke-linejoin="round"/>
        <path d="M440 296C382 288 314 294 272 324V496C316 474 380 470 448 484Z" fill="#dfd2b8" stroke="#9e8b6f" stroke-width="2.5" stroke-linejoin="round"/>
        <path d="M432 288C378 280 314 288 272 320V488C316 466 376 464 440 476Z" fill="#efe4cf" stroke="#b5a182" stroke-width="2" stroke-linejoin="round"/>
        <path d="M272 320V492" stroke="#857054" stroke-width="3.5" opacity=".75"/>
        <path d="M254 320V484M290 320V484" stroke="#b59d7a" stroke-width="8" opacity=".16"/>
        <g transform="translate(332 388) rotate(16)">
          <path d="M-8 62C-6 26 -2 -8 6 -48" fill="none" stroke="#6e543a" stroke-width="3.4" stroke-linecap="round"/>
          <path d="M-3 24C-20 14 -28 2 -32 -8C-18 -6 -8 4 -2 18Z" fill="#7c5f42" opacity=".88"/>
          <path d="M0 6C16 -4 26 -14 30 -24C16 -22 6 -12 0 2Z" fill="#73583c" opacity=".85"/>
          <g transform="translate(6 -50)" fill="#8f5b4a" stroke="#5c392d" stroke-width="1.2">
            <ellipse cx="0" cy="-12" rx="5.5" ry="11"/>
            <ellipse cx="11" cy="-3" rx="10" ry="5" transform="rotate(-18 11 -3)"/>
            <ellipse cx="-11" cy="-3" rx="10" ry="5" transform="rotate(18 -11 -3)"/>
            <ellipse cx="7" cy="9" rx="5" ry="9" transform="rotate(-34 7 9)"/>
            <ellipse cx="-7" cy="9" rx="5" ry="9" transform="rotate(34 -7 9)"/>
            <circle cx="0" cy="0" r="4.5" fill="#c89a5b" stroke="none"/>
          </g>
        </g>
        <g transform="translate(262 430)">
          <circle cx="0" cy="0" r="24" fill="#2dd4bf" opacity=".16"/>
          <circle cx="0" cy="0" r="14" fill="none" stroke="#2dd4bf" stroke-width="2" opacity=".48"/>
          <circle cx="0" cy="0" r="7.5" fill="#2dd4bf" opacity=".45"/>
          <circle cx="0" cy="0" r="4.2" fill="#5eead4"/>
          <circle cx="-1" cy="-1" r="1.6" fill="#f0fdfa"/>
        </g>
      </g>
      <g transform="translate(476 410) rotate(9)">
        <ellipse cx="4" cy="112" rx="28" ry="10" fill="#040302" opacity=".78"/>
        <rect x="-18" y="-92" width="38" height="198" rx="6" fill="#4b3224" stroke="#7d5841" stroke-width="3"/>
        <path d="M-18 -92L-14 -74L-18 -56L-14 -38L-18 -20L-14 -2L-18 16L-14 34L-18 52L-14 70L-18 88L-14 106" fill="none" stroke="#c8b89d" stroke-width="2.2" opacity=".7"/>
        <g stroke="#9b7252" stroke-width="4" stroke-linecap="round" opacity=".75">
          <path d="M-12 -52H14M-12 -14H14M-12 24H14M-12 62H14"/>
        </g>
        <rect x="6" y="-86" width="8" height="186" rx="3" fill="#6b4834" opacity=".45"/>
      </g>
    </g>`,
  },
  // 어두운 여름밤 골짜기 배경 위, 갈라진 논둑 사이 작은 흙 물꼬 틈으로 은빛 밤물이 흘러들기 시작하고, 먼 능선 너머 하얀 수증기 기둥과 희미한 지평선 빛 아래 수면에 비친 작은 붉은 경광 점 하나(무문자)
  "the-headgate": {
    font: "serif", bg: ["#0d1624", "#04080f"], ink: "#ecf3fa", accent: "#ef4444",
    back: () => `<defs>
        <radialGradient id="thHorizon" cx="56%" cy="34%" r="48%">
          <stop offset="0%" stop-color="#cbd5e1" stop-opacity=".28"/>
          <stop offset="48%" stop-color="#64748b" stop-opacity=".11"/>
          <stop offset="100%" stop-color="#04080f" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="thSteam" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stop-color="#f1f5f9" stop-opacity=".45"/>
          <stop offset="55%" stop-color="#cbd5e1" stop-opacity=".18"/>
          <stop offset="100%" stop-color="#94a3b8" stop-opacity="0"/>
        </linearGradient>
        <linearGradient id="thWaterFade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#2c4a6b" stop-opacity=".85"/>
          <stop offset="58%" stop-color="#172c44" stop-opacity=".75"/>
          <stop offset="100%" stop-color="#060c14" stop-opacity="0"/>
        </linearGradient>
      </defs>
      <rect width="600" height="900" fill="url(#thHorizon)"/>
      ${[
        [48, 56, 1.3], [118, 92, 1.1], [174, 42, 1.6], [238, 114, 1.2], [296, 68, 1.4],
        [458, 74, 1.5], [526, 48, 1.2], [562, 128, 1.1], [86, 162, 1.2], [212, 184, 1.0],
        [492, 176, 1.3], [326, 132, 1.0], [142, 134, 1.4], [548, 206, 1.1],
      ].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="#e2e8f0" opacity=".28"/>`).join("")}
      <path d="M352 332C342 268 358 214 346 146C372 152 396 160 418 144C410 214 428 268 418 332Z" fill="url(#thSteam)"/>
      <path d="M368 332C362 274 374 224 366 166C382 172 394 176 404 166C400 224 410 274 404 332Z" fill="url(#thSteam)" opacity=".78"/>
      <path d="M0 326Q130 278 264 304T504 290L600 312V404H0Z" fill="#0d1724"/>
      <path d="M0 356Q168 318 320 338T600 326V430H0Z" fill="#09111c"/>
      <rect x="0" y="388" width="600" height="512" fill="#060c14"/>`,
    mark: () => `<g>
      <circle cx="384" cy="346" r="18" fill="#ef4444" opacity=".22"/>
      <circle cx="384" cy="346" r="8" fill="#ef4444" opacity=".5"/>
      <circle cx="384" cy="346" r="3.8" fill="#fca5a5"/>
      <path d="M250 388L350 388L532 610L68 610Z" fill="url(#thWaterFade)"/>
      <path d="M272 388L328 388L438 586L162 586Z" fill="#3a5e82" opacity=".46"/>
      <path d="M286 388L314 388L372 564L228 564Z" fill="#9cc0e2" opacity=".32"/>
      <g fill="none" stroke="#cbd5e1" stroke-linecap="round">
        <path d="M292 404C294 422 282 440 274 460" stroke-width="2.6" opacity=".62"/>
        <path d="M308 402C312 424 322 444 334 468" stroke-width="2.4" opacity=".56"/>
        <path d="M262 478Q300 470 338 478" stroke-width="2.5" opacity=".5"/>
        <path d="M226 506Q300 494 374 506" stroke-width="2.8" opacity=".44"/>
        <path d="M196 534Q300 520 404 534" stroke-width="2.4" opacity=".34"/>
      </g>
      <g>
        <ellipse cx="322" cy="482" rx="16" ry="28" fill="#ef4444" opacity=".22"/>
        <rect x="312" y="464" width="20" height="4.5" rx="2.2" fill="#ef4444" opacity=".78"/>
        <rect x="315" y="476" width="14" height="4" rx="2" fill="#f87171" opacity=".88"/>
        <rect x="318" y="488" width="9" height="3.2" rx="1.6" fill="#fca5a5" opacity=".76"/>
        <rect x="316" y="499" width="12" height="3" rx="1.5" fill="#ef4444" opacity=".52"/>
      </g>
      <g>
        <path d="M0 392Q128 380 256 384L274 420L244 452Q120 462 0 472Z" fill="#241e1b" stroke="#473c35" stroke-width="3" stroke-linejoin="round"/>
        <path d="M600 392Q472 380 344 384L326 420L356 452Q480 462 600 472Z" fill="#241e1b" stroke="#473c35" stroke-width="3" stroke-linejoin="round"/>
        <path d="M0 426Q126 416 248 416L244 452Q120 462 0 472Z" fill="#171311" opacity=".8"/>
        <path d="M600 426Q474 416 352 416L356 452Q480 462 600 472Z" fill="#171311" opacity=".8"/>
        <g fill="none" stroke="#0d0a09" stroke-width="2.4" stroke-linecap="round" opacity=".85">
          <path d="M78 398L96 420L84 446"/>
          <path d="M142 392L158 416L146 438"/>
          <path d="M212 388L228 410"/>
          <path d="M522 398L504 420L516 446"/>
          <path d="M456 392L440 416L450 438"/>
          <path d="M386 388L372 410"/>
        </g>
      </g>
      <path d="M254 414Q300 406 346 414" fill="none" stroke="#e2e8f0" stroke-width="3.2" stroke-linecap="round" opacity=".64"/>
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
