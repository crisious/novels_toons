#!/usr/bin/env node
// 카카오페이지(KakaoPage) 스타일 풀블리드 웹소설 표지 합성기
// ComfyUI 원화(scripts/.cache/covers/raw/<id>.png) 하단에 대형 멀티레이어 타이틀 로고
// (굵은 외곽선 + 메탈릭/주얼 그라데이션 + 글로우 + 장르 오너먼트 + 자동 폭 피팅)를 합성해
// public/covers/<id>.jpg (600×900, progressive JPEG)로 출력한다.
// 사용법: node scripts/design-covers.mjs [--only id1,id2] [--sheet]
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { launch } from "./e2e/cdp.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RAW_DIR = join(ROOT, "scripts", ".cache", "covers", "raw");
const OUT_DIR = join(ROOT, "public", "covers");
const SHEET_OUT = join(ROOT, "scripts", ".cache", "covers", "final_contact_sheet.jpg");
const COMFY_PY = "/Users/youngmini/ComfyUI-Installs/ComfyUI/standalone-env/bin/python3";

const nm = (p) => pathToFileURL(join(ROOT, "node_modules", p)).href;
const GOOGLE_FONTS_URL =
  "https://fonts.googleapis.com/css2?" +
  [
    "family=Black+Han+Sans",
    "family=Do+Hyeon",
    "family=Hahmlet:wght@700;900",
    "family=Noto+Serif+KR:wght@700;900",
    "family=Song+Myung",
  ].join("&") +
  "&display=swap";

const FONTS_HEAD = [
  `<link rel="preconnect" href="https://fonts.googleapis.com">`,
  `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>`,
  `<link rel="stylesheet" href="${GOOGLE_FONTS_URL}">`,
  `<link rel="stylesheet" href="${nm("pretendard/dist/web/static/pretendard.css")}">`,
].join("\n");

const FONT_MAP = {
  blackhan: { family: "'Black Han Sans', 'Pretendard', sans-serif", weight: 400, tracking: "-0.02em", lh: 1.02 },
  dohyeon: { family: "'Do Hyeon', 'Pretendard', sans-serif", weight: 400, tracking: "-0.02em", lh: 1.04 },
  hahmlet: { family: "'Hahmlet', 'Noto Serif KR', serif", weight: 900, tracking: "-0.03em", lh: 1.06 },
  notoserif: { family: "'Noto Serif KR', serif", weight: 900, tracking: "-0.04em", lh: 1.08 },
  songmyung: { family: "'Song Myung', 'Noto Serif KR', serif", weight: 400, tracking: "-0.02em", lh: 1.08 },
};

const PALETTES = {
  "champagne-gold": {
    mainFill: "linear-gradient(180deg, #ffffff 0%, #fff7e6 58%, #e5cda2 100%)",
    accentFill: "linear-gradient(180deg, #fffef5 0%, #fce39f 44%, #e5b354 78%, #b77e28 100%)",
    stroke: "#180d0b",
    rim: "rgba(255, 224, 150, 0.42)",
    glow: "rgba(232, 178, 78, 0.55)",
    scrimRgb: "12, 9, 14",
    tag: "#f3d082",
  },
  "rose-gold": {
    mainFill: "linear-gradient(180deg, #ffffff 0%, #fff0f5 58%, #f1c5d6 100%)",
    accentFill: "linear-gradient(180deg, #fff8fb 0%, #fbcfe0 42%, #ea84ab 78%, #be4a78 100%)",
    stroke: "#220814",
    rim: "rgba(255, 186, 214, 0.45)",
    glow: "rgba(236, 118, 162, 0.58)",
    scrimRgb: "20, 7, 15",
    tag: "#f9b4cf",
  },
  "royal-gold": {
    mainFill: "linear-gradient(180deg, #ffffff 0%, #fff9eb 60%, #e7d8b4 100%)",
    accentFill: "linear-gradient(180deg, #ffffff 0%, #fde68a 38%, #f5b938 74%, #c27b14 100%)",
    stroke: "#0e0c12",
    rim: "rgba(255, 218, 120, 0.45)",
    glow: "rgba(245, 176, 46, 0.56)",
    scrimRgb: "9, 10, 16",
    tag: "#fbd36a",
  },
  "crimson-gold": {
    mainFill: "linear-gradient(180deg, #ffffff 0%, #f8fafc 58%, #d6dde8 100%)",
    accentFill: "linear-gradient(180deg, #fff5f5 0%, #fca5a5 38%, #f43f5e 74%, #be123c 100%)",
    stroke: "#14070b",
    rim: "rgba(255, 130, 145, 0.44)",
    glow: "rgba(244, 63, 94, 0.58)",
    scrimRgb: "14, 7, 11",
    tag: "#fb7185",
  },
  "hunter-blaze": {
    mainFill: "linear-gradient(180deg, #ffffff 0%, #f1f5f9 55%, #cbd5e1 100%)",
    accentFill: "linear-gradient(180deg, #fffef0 0%, #fde047 36%, #fb923c 72%, #ea580c 100%)",
    stroke: "#0b0d15",
    rim: "rgba(255, 195, 70, 0.48)",
    glow: "rgba(249, 115, 22, 0.62)",
    scrimRgb: "8, 10, 17",
    tag: "#fbbf24",
  },
  "cyber-cyan": {
    mainFill: "linear-gradient(180deg, #ffffff 0%, #ecfeff 58%, #bae6fd 100%)",
    accentFill: "linear-gradient(180deg, #f0fdff 0%, #7dd3fc 40%, #38bdf8 74%, #0284c7 100%)",
    stroke: "#06101e",
    rim: "rgba(125, 211, 252, 0.48)",
    glow: "rgba(56, 189, 248, 0.60)",
    scrimRgb: "5, 11, 22",
    tag: "#7dd3fc",
  },
  "emerald-mint": {
    mainFill: "linear-gradient(180deg, #ffffff 0%, #f0fdf4 58%, #cbd5e1 100%)",
    accentFill: "linear-gradient(180deg, #ecfdf5 0%, #6ee7b7 40%, #34d399 74%, #059669 100%)",
    stroke: "#051412",
    rim: "rgba(110, 231, 183, 0.46)",
    glow: "rgba(52, 211, 153, 0.56)",
    scrimRgb: "5, 14, 15",
    tag: "#6ee7b7",
  },
  "neon-violet": {
    mainFill: "linear-gradient(180deg, #ffffff 0%, #f5f3ff 58%, #ddd6fe 100%)",
    accentFill: "linear-gradient(180deg, #faf5ff 0%, #e9d5ff 36%, #c084fc 72%, #9333ea 100%)",
    stroke: "#11071f",
    rim: "rgba(216, 180, 254, 0.48)",
    glow: "rgba(192, 132, 252, 0.62)",
    scrimRgb: "12, 7, 22",
    tag: "#d8b4fe",
  },
  "silver-amber": {
    mainFill: "linear-gradient(180deg, #ffffff 0%, #f8fafc 58%, #cbd5e1 100%)",
    accentFill: "linear-gradient(180deg, #fffbeb 0%, #fde68a 42%, #f59e0b 78%, #d97706 100%)",
    stroke: "#090d16",
    rim: "rgba(251, 191, 36, 0.42)",
    glow: "rgba(245, 158, 11, 0.52)",
    scrimRgb: "8, 11, 18",
    tag: "#fcd34d",
  },
};

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderLineTokens(line, isFillLayer) {
  const txt = line.text;
  const cls = line.accent ? "grad-accent" : "grad-main";
  if (line.highlight && txt.includes(line.highlight)) {
    const idx = txt.indexOf(line.highlight);
    const before = txt.slice(0, idx);
    const hi = txt.slice(idx, idx + line.highlight.length);
    const after = txt.slice(idx + line.highlight.length);
    if (!isFillLayer) {
      return `${esc(before)}<span class="hi-size">${esc(hi)}</span>${esc(after)}`;
    }
    return `<span class="grad-main">${esc(before)}</span><span class="grad-accent hi-size">${esc(hi)}</span><span class="grad-main">${esc(after)}</span>`;
  }
  if (!isFillLayer) return esc(txt);
  return `<span class="${cls}">${esc(txt)}</span>`;
}

function baseFontSizePx(lines) {
  const maxChars = Math.max(...lines.map((l) => l.text.replace(/\s+/g, "").length));
  if (lines.length === 1) {
    if (maxChars <= 2) return 146;
    if (maxChars <= 3) return 126;
    if (maxChars <= 4) return 108;
    if (maxChars <= 5) return 96;
    if (maxChars <= 6) return 86;
    return 78;
  }
  if (maxChars <= 5) return 92;
  if (maxChars <= 7) return 82;
  if (maxChars <= 9) return 72;
  return 66;
}

function buildOrnamentMarkup(spec) {
  const kind = spec.ornament || "clean";
  const kicker = esc(spec.kicker || "웹소설");
  if (kind === "diamond") {
    return `<div class="kicker kicker-diamond">
      <span class="line-l"></span>
      <span class="star">✦</span>
      <span class="k-txt">${kicker}</span>
      <span class="star">✦</span>
      <span class="line-r"></span>
    </div>`;
  }
  if (kind === "seal") {
    return `<div class="kicker kicker-seal">
      ${spec.seal ? `<em class="seal">${esc(spec.seal)}</em>` : ""}
      <span class="k-txt">${kicker}</span>
      <span class="slash-bar"></span>
    </div>`;
  }
  if (kind === "slash") {
    return `<div class="kicker kicker-slash">
      <span class="bolt"></span>
      <span class="k-txt">${kicker}</span>
      <span class="bolt"></span>
    </div>`;
  }
  if (kind === "cyber") {
    return `<div class="kicker kicker-cyber">
      <span class="bracket">[</span>
      <span class="k-txt">${kicker}</span>
      <span class="bracket">]</span>
    </div>`;
  }
  return `<div class="kicker kicker-clean">
    <span class="bar"></span>
    <span class="k-txt">${kicker}</span>
    <span class="bar"></span>
  </div>`;
}

function buildCoverHtml(work, spec, rawPath) {
  const imgUrl = pathToFileURL(rawPath).href;
  const fontSpec = FONT_MAP[spec.font] || FONT_MAP.blackhan;
  const pal = PALETTES[spec.palette] || PALETTES["royal-gold"];
  const lines = spec.lines || [{ text: work.title, accent: true }];
  const basePx = baseFontSizePx(lines);
  const skew = Number(spec.skew || 0);
  const isSerif = ["songmyung", "notoserif", "hahmlet"].includes(spec.font);
  const strokePx = isSerif
    ? lines.length === 1 && basePx >= 115
      ? 13
      : 10
    : lines.length === 1 && basePx >= 115
      ? 15
      : 12;

  const linesMarkup = lines
    .map((line) => {
      const sc = Number(line.scale || 1);
      const px = Math.round(basePx * sc);
      return `<div class="logo-line" style="font-size:${px}px">
        <span class="logo-stroke" aria-hidden="true">${renderLineTokens(line, false)}</span>
        <span class="logo-fill">${renderLineTokens(line, true)}</span>
      </div>`;
    })
    .join("\n");

  const ornament = buildOrnamentMarkup(spec);
  const slashSvg =
    spec.ornament === "slash" || spec.ornament === "seal"
      ? `<svg class="bg-slash" viewBox="0 0 600 180" preserveAspectRatio="none" aria-hidden="true">
          <defs>
            <linearGradient id="slg" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stop-color="${pal.tag}" stop-opacity="0"/>
              <stop offset="35%" stop-color="${pal.tag}" stop-opacity="0.34"/>
              <stop offset="70%" stop-color="${pal.tag}" stop-opacity="0.18"/>
              <stop offset="100%" stop-color="${pal.tag}" stop-opacity="0"/>
            </linearGradient>
          </defs>
          <path d="M20 135 L580 55 L560 88 L40 152 Z" fill="url(#slg)"/>
        </svg>`
      : "";

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
${FONTS_HEAD}
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 600px; height: 900px; overflow: hidden; background: #090b10; }
  .cover {
    position: relative;
    width: 600px;
    height: 900px;
    overflow: hidden;
    color: #ffffff;
    --main-fill: ${pal.mainFill};
    --accent-fill: ${pal.accentFill};
    --stroke: ${pal.stroke};
    --glow: ${pal.glow};
    --rim: ${pal.rim};
    --tag: ${pal.tag};
  }
  .art {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center top;
  }
  /* Full-bleed KakaoPage bottom scrim: bright unobstructed character above, deep lush anchor below */
  .scrim {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      radial-gradient(ellipse 92% 40% at 50% 94%, rgba(${pal.scrimRgb}, 0.90) 0%, rgba(${pal.scrimRgb}, 0.56) 52%, rgba(${pal.scrimRgb}, 0) 100%),
      linear-gradient(180deg,
        rgba(${pal.scrimRgb}, 0.08) 0%,
        rgba(${pal.scrimRgb}, 0.00) 20%,
        rgba(${pal.scrimRgb}, 0.00) 52%,
        rgba(${pal.scrimRgb}, 0.34) 68%,
        rgba(${pal.scrimRgb}, 0.78) 84%,
        rgba(${pal.scrimRgb}, 0.96) 100%);
  }
  /* Subtle bottom ambient glow matching genre palette */
  .aura {
    position: absolute;
    left: 50%;
    bottom: 64px;
    width: 480px;
    height: 150px;
    transform: translateX(-50%);
    background: radial-gradient(ellipse at center, var(--glow) 0%, transparent 72%);
    opacity: 0.45;
    filter: blur(18px);
    pointer-events: none;
  }
  .bg-slash {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 64px;
    width: 600px;
    height: 180px;
    pointer-events: none;
    filter: blur(1px);
  }
  .bottom-zone {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 24px;
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 0 26px;
  }
  .kicker {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    margin-bottom: 14px;
    font-family: 'Pretendard', sans-serif;
    font-size: 13px;
    font-weight: 800;
    letter-spacing: 0.2em;
    color: var(--tag);
    text-shadow: 0 2px 10px rgba(0,0,0,0.95), 0 0 12px var(--glow);
  }
  .kicker-diamond .line-l {
    width: 34px;
    height: 1.5px;
    background: linear-gradient(90deg, transparent, var(--tag));
  }
  .kicker-diamond .line-r {
    width: 34px;
    height: 1.5px;
    background: linear-gradient(90deg, var(--tag), transparent);
  }
  .kicker-diamond .star {
    font-size: 12px;
    line-height: 1;
    color: #fff6d6;
  }
  .kicker-seal .seal {
    font-style: normal;
    font-family: 'Noto Serif KR', serif;
    font-size: 12px;
    font-weight: 900;
    letter-spacing: 0;
    padding: 2px 7px;
    border-radius: 3px;
    background: linear-gradient(180deg, #dc2626 0%, #991b1b 100%);
    border: 1px solid rgba(255, 224, 180, 0.7);
    color: #fff7ed;
    box-shadow: 0 2px 10px rgba(0, 0, 0, 0.65);
  }
  .kicker-seal .slash-bar {
    width: 28px;
    height: 2px;
    background: linear-gradient(90deg, var(--tag), transparent);
  }
  .kicker-slash .bolt {
    width: 20px;
    height: 3px;
    transform: skewX(-24deg);
    background: var(--tag);
    box-shadow: 0 0 10px var(--glow);
  }
  .kicker-cyber .bracket {
    font-weight: 900;
    opacity: 0.85;
  }
  .kicker-clean .bar {
    width: 18px;
    height: 2px;
    border-radius: 999px;
    background: var(--tag);
    box-shadow: 0 0 8px var(--glow);
  }

  .logo-wrap {
    display: flex;
    flex-direction: column;
    align-items: center;
    transform-origin: center bottom;
    ${skew ? `transform: skewX(${skew}deg);` : ""}
  }
  .logo-box {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 2px;
    font-family: ${fontSpec.family};
    font-weight: ${fontSpec.weight};
    letter-spacing: ${fontSpec.tracking};
    line-height: ${fontSpec.lh};
  }
  .logo-line {
    position: relative;
    display: inline-block;
    white-space: nowrap;
    text-align: center;
  }
  .hi-size {
    font-size: 1.09em;
  }
  /* Back stroke + heavy 3D shadow + outer genre glow (never erodes letterforms!) */
  .logo-stroke {
    display: inline-block;
    color: var(--stroke);
    -webkit-text-stroke: ${strokePx}px var(--stroke);
    paint-order: stroke fill;
    filter:
      drop-shadow(0 5px 0 rgba(0, 0, 0, 0.88))
      drop-shadow(0 10px 18px rgba(0, 0, 0, 0.82))
      drop-shadow(0 0 18px var(--glow));
  }
  /* Front crisp metallic / jewel gradient fill */
  .logo-fill {
    position: absolute;
    inset: 0;
    display: inline-block;
    filter: drop-shadow(0 1px 0 var(--rim));
  }
  .grad-main {
    background: var(--main-fill);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }
  .grad-accent {
    background: var(--accent-fill);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
  }

  .author-bar {
    margin-top: 12px;
    display: inline-flex;
    align-items: center;
    gap: 10px;
    font-family: 'Pretendard', sans-serif;
    font-size: 16px;
    font-weight: 700;
    letter-spacing: 0.2em;
    color: rgba(255, 252, 245, 0.94);
    text-shadow: 0 2px 10px rgba(0, 0, 0, 0.98), 0 0 4px rgba(0, 0, 0, 0.9);
  }
  .author-bar i {
    display: block;
    width: 16px;
    height: 1px;
    background: var(--tag);
    opacity: 0.72;
  }
</style>
</head>
<body>
  <div class="cover">
    <img class="art" src="${imgUrl}" alt="">
    <div class="scrim"></div>
    <div class="aura"></div>
    ${slashSvg}
    <div class="bottom-zone">
      ${ornament}
      <div class="logo-wrap" id="logoWrap" data-skew="${skew}">
        <div class="logo-box" id="logoBox">
          ${linesMarkup}
        </div>
      </div>
      <div class="author-bar">
        <i></i><span>${esc(work.author)}</span><i></i>
      </div>
    </div>
  </div>
</body>
</html>`;
}

function optimizeToProgressiveJpg(pngPath, jpgPath) {
  const py = existsSync(COMFY_PY) ? COMFY_PY : "python3";
  const code = `
from PIL import Image
im = Image.open(${JSON.stringify(pngPath)}).convert("RGB").resize((600, 900), Image.LANCZOS)
im.save(${JSON.stringify(jpgPath)}, "JPEG", quality=87, optimize=True, progressive=True)
`;
  const res = spawnSync(py, ["-c", code], { encoding: "utf8" });
  if (res.status !== 0) {
    throw new Error(`Pillow JPEG conversion failed: ${res.stderr}`);
  }
}

function makeContactSheet(works) {
  const py = existsSync(COMFY_PY) ? COMFY_PY : "python3";
  const ids = works.map((w) => w.id);
  const code = `
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
ids = ${JSON.stringify(ids)}
out_dir = Path(${JSON.stringify(OUT_DIR)})
sheet_out = Path(${JSON.stringify(SHEET_OUT)})
cols = 6
rows = (len(ids) + cols - 1) // cols
tw, th, pad, lh = 240, 360, 12, 24
sheet = Image.new("RGB", (cols * (tw + pad) + pad, rows * (th + lh + pad) + pad), (18, 20, 26))
draw = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype("/System/Library/Fonts/AppleSDGothicNeo.ttc", 14)
except Exception:
    font = ImageFont.load_default()
for idx, nid in enumerate(ids):
    r, c = divmod(idx, cols)
    x = pad + c * (tw + pad)
    y = pad + r * (th + lh + pad)
    p = out_dir / f"{nid}.jpg"
    if p.exists():
        im = Image.open(p).convert("RGB").resize((tw, th), Image.LANCZOS)
        sheet.paste(im, (x, y))
    draw.text((x + 4, y + th + 4), f"{idx+1:02d}. {nid[:22]}", fill=(230, 235, 245), font=font)
sheet_out.parent.mkdir(parents=True, exist_ok=True)
sheet.save(sheet_out, "JPEG", quality=88, optimize=True)
print(f"Saved final contact sheet: {sheet_out} ({sheet_out.stat().st_size // 1024} KB)")
`;
  const res = spawnSync(py, ["-c", code], { stdio: "inherit" });
  if (res.status !== 0) throw new Error("Failed to build final contact sheet");
}

async function main(argv) {
  const onlyArg = argv.includes("--only") ? argv[argv.indexOf("--only") + 1] : null;
  const onlySet = onlyArg ? new Set(onlyArg.split(",").map((s) => s.trim())) : null;
  const wantSheet = argv.includes("--sheet");

  const catalog = JSON.parse(readFileSync(join(ROOT, "src", "lib", "catalog.json"), "utf8"));
  const designs = JSON.parse(readFileSync(join(ROOT, "scripts", "cover-designs.json"), "utf8"));
  const novels = catalog.filter((w) => w.published !== false && (w.kind === "소설" || designs[w.id]));
  const targets = novels.filter((w) => !onlySet || onlySet.has(w.id));

  mkdirSync(OUT_DIR, { recursive: true });
  const tmpDir = mkdtempSync(join(tmpdir(), "design-covers-"));
  const browser = await launch({ width: 600, height: 900 });

  try {
    await browser.send("Emulation.setDeviceMetricsOverride", {
      width: 600,
      height: 900,
      deviceScaleFactor: 2,
      mobile: false,
    });

    for (const work of targets) {
      const rawPath = join(RAW_DIR, `${work.id}.png`);
      if (!existsSync(rawPath)) {
        console.log(`skip (missing raw): ${work.id}`);
        continue;
      }
      const spec = designs[work.id] || { style: "drama", font: "hahmlet", palette: "royal-gold" };
      const htmlPath = join(tmpDir, `${work.id}.html`);
      const pngPath = join(tmpDir, `${work.id}.png`);
      const jpgPath = join(OUT_DIR, `${work.id}.jpg`);

      writeFileSync(htmlPath, buildCoverHtml(work, spec, rawPath), "utf8");
      await browser.goto(pathToFileURL(htmlPath).href);
      await browser.evaluate("document.fonts.ready.then(() => true)");
      const fontErr = await browser.evaluate("[...document.fonts].some((f) => f.status === 'error')");
      if (fontErr) throw new Error(`Font failed to load for ${work.id}`);
      const loadedCount = await browser.evaluate("[...document.fonts].filter((f) => f.status === 'loaded').length");
      if (loadedCount === 0) throw new Error(`No fonts loaded for ${work.id}`);
      const imgErr = await browser.evaluate("[...document.images].some((i) => !i.naturalWidth)");
      if (imgErr) throw new Error(`Raw artwork failed to load for ${work.id}`);

      // Dynamically fit logo font sizes in real layout (never CSS scale overlap!) so every title
      // fills ~78%-88% cover width cleanly while staying safely inside the bottom 36% zone
      const fitInfo = await browser.evaluate(`(() => {
        const box = document.getElementById("logoBox");
        const lineEls = [...box.querySelectorAll(".logo-line")];
        const origSizes = lineEls.map((el) => parseFloat(getComputedStyle(el).fontSize));
        const maxW = 532;
        const minW = 456;
        const maxH = 216;
        let rect = box.getBoundingClientRect();
        let s = 1;
        if (rect.width > maxW) s = Math.min(s, maxW / rect.width);
        else if (rect.width < minW) s = Math.min(minW / rect.width, maxH / Math.max(rect.height, 1), 1.38);
        if (rect.height * s > maxH) s = maxH / rect.height;
        if (Math.abs(s - 1) > 0.01) {
          lineEls.forEach((el, i) => {
            el.style.fontSize = Math.round(origSizes[i] * s) + "px";
          });
        }
        // Final clamp pass in case font metrics shifted slightly after rounding
        rect = box.getBoundingClientRect();
        if (rect.width > maxW || rect.height > maxH) {
          const s2 = Math.min(maxW / rect.width, maxH / rect.height);
          lineEls.forEach((el) => {
            el.style.fontSize = Math.floor(parseFloat(el.style.fontSize) * s2) + "px";
          });
          s *= s2;
          rect = box.getBoundingClientRect();
        }
        return { w: Math.round(rect.width), h: Math.round(rect.height), s: Number(s.toFixed(2)) };
      })()`);

      const { data } = await browser.send("Page.captureScreenshot", { format: "png" });
      writeFileSync(pngPath, Buffer.from(data, "base64"));
      optimizeToProgressiveJpg(pngPath, jpgPath);
      const kb = Math.round(readFileSync(jpgPath).length / 1024);
      console.log(
        `public/covers/${work.id}.jpg  ${kb} KB  (${spec.font}/${spec.palette}, logo ${fitInfo.w}x${fitInfo.h}, s=${fitInfo.s})`,
      );
    }
  } finally {
    await browser.close();
    rmSync(tmpDir, { recursive: true, force: true });
  }

  if (wantSheet || !onlySet) {
    makeContactSheet(novels);
  }
}

main(process.argv.slice(2)).catch((e) => {
  console.error(e);
  process.exit(1);
});
