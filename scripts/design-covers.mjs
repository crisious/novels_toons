#!/usr/bin/env node
// ComfyUI 원화(scripts/.cache/covers/raw/<id>.png) 위에 장르별 한글 웹소설 북커버
// 타이포그래피·편집 디자인을 합성해 public/covers/<id>.jpg (600×900, progressive JPEG)로 만든다.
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
const FONTS = [
  nm("@fontsource/nanum-myeongjo/400.css"),
  nm("@fontsource/nanum-myeongjo/700.css"),
  nm("@fontsource/nanum-myeongjo/800.css"),
  nm("pretendard/dist/web/static/pretendard.css"),
]
  .map((href) => `<link rel="stylesheet" href="${href}">`)
  .join("");

function esc(s) {
  return String(s ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function titleSizePx(displayTitle, style) {
  const lines = displayTitle.split("\n");
  const maxLen = Math.max(...lines.map((l) => l.length));
  if (lines.length === 1) {
    if (maxLen <= 2) return style === "literary" ? 86 : 82;
    if (maxLen <= 3) return style === "literary" ? 76 : 74;
    if (maxLen <= 4) return 66;
    if (maxLen <= 6) return 58;
    return 50;
  }
  if (maxLen <= 5) return 58;
  if (maxLen <= 7) return 52;
  if (maxLen <= 9) return 46;
  return 42;
}

function buildCoverHtml(work, spec, rawPath) {
  const imgUrl = pathToFileURL(rawPath).href;
  const style = spec.style || "literary";
  const pos = spec.titlePos || "top";
  const accent = spec.accent || "#e4c280";
  const isSerif = (spec.font || "serif") === "serif";
  const displayTitle = spec.displayTitle || work.title;
  const kicker = spec.kicker || (work.genres?.[0] || "웹소설");
  const seal = spec.seal || "";
  const titleHtml = displayTitle.split("\n").map(esc).join("<br>");
  const fontSize = titleSizePx(displayTitle, style);

  const hasOrnateFrame = style === "rofan" || style === "fantasy" || style === "wuxia";
  const isGoldTitle = style === "rofan" || style === "wuxia";
  const isAction = style === "action";

  const frameMarkup = hasOrnateFrame
    ? `<div class="frame-outer"></div>
       <div class="frame-inner"></div>
       <div class="corner tl"></div><div class="corner tr"></div>
       <div class="corner bl"></div><div class="corner br"></div>`
    : `<div class="frame-subtle"></div>`;

  const kickerMarkup =
    style === "rofan" || style === "fantasy"
      ? `<div class="kicker-ornate"><i></i><span>${esc(kicker)}</span><i></i></div>`
      : style === "wuxia"
        ? `<div class="kicker-wuxia">${seal ? `<em class="seal">${esc(seal)}</em>` : ""}<span>${esc(kicker)}</span></div>`
        : isAction
          ? `<div class="kicker-pill">${esc(kicker)}</div>`
          : `<div class="kicker-editorial"><i class="bar"></i><span>${esc(kicker)}</span></div>`;

  const authorText = `${esc(work.author)}`;
  const authorSub = style === "rofan" || style === "fantasy" || style === "wuxia" ? "장편소설" : "";

  const contentMarkup =
    pos === "bottom"
      ? `
        ${spec.hideTopMark ? "" : '<div class="top-mark">NOVELS &amp; TOONS ORIGINAL</div>'}
        <div class="block-bottom">
          ${kickerMarkup}
          <h1 class="title ${isGoldTitle ? "gold" : ""}">${titleHtml}</h1>
          <div class="divider"></div>
          <div class="author-row">
            <span class="author-name">${authorText}</span>
            ${authorSub ? `<span class="author-dot">·</span><span class="author-sub">${authorSub}</span>` : ""}
          </div>
        </div>`
      : `
        <div class="block-top">
          ${kickerMarkup}
          <h1 class="title ${isGoldTitle ? "gold" : ""}">${titleHtml}</h1>
          <div class="divider"></div>
        </div>
        <div class="footer-author">
          <span class="author-name">${authorText}</span>
          <span class="author-label">지음</span>
        </div>`;

  return `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
${FONTS}
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 600px; height: 900px; overflow: hidden; background: #0c0e14; }
  .cover {
    position: relative;
    width: 600px;
    height: 900px;
    overflow: hidden;
    font-family: ${isSerif ? "'Nanum Myeongjo', serif" : "'Pretendard', sans-serif"};
    color: #fff;
    --accent: ${accent};
  }
  .art {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center center;
  }
  /* Subtle physical book spine & edge polish */
  .spine {
    position: absolute;
    inset: 0;
    pointer-events: none;
    box-shadow:
      inset 14px 0 24px rgba(0,0,0,0.28),
      inset 3px 0 0 rgba(255,255,255,0.08),
      inset -4px 0 12px rgba(0,0,0,0.18);
  }
  /* Smooth atmospheric vignette tailored to titlePos */
  .vignette {
    position: absolute;
    inset: 0;
    pointer-events: none;
    background: ${
      pos === "bottom"
        ? `linear-gradient(180deg,
            rgba(7, 9, 15, 0.42) 0%,
            rgba(7, 9, 15, 0.08) 14%,
            rgba(7, 9, 15, 0.00) 42%,
            rgba(7, 9, 15, 0.42) 64%,
            rgba(7, 9, 15, 0.80) 82%,
            rgba(7, 9, 15, 0.94) 100%)`
        : `linear-gradient(180deg,
            rgba(7, 9, 15, 0.84) 0%,
            rgba(7, 9, 15, 0.56) 22%,
            rgba(7, 9, 15, 0.14) 44%,
            rgba(7, 9, 15, 0.00) 62%,
            rgba(7, 9, 15, 0.28) 84%,
            rgba(7, 9, 15, 0.72) 100%)`
    };
  }
  .frame-outer {
    position: absolute;
    inset: 18px;
    border: 1px solid rgba(255, 240, 205, 0.34);
    pointer-events: none;
  }
  .frame-inner {
    position: absolute;
    inset: 24px;
    border: 1px solid rgba(255, 240, 205, 0.14);
    pointer-events: none;
  }
  .frame-subtle {
    position: absolute;
    inset: 18px;
    border: 1px solid rgba(255, 255, 255, 0.10);
    pointer-events: none;
  }
  .corner {
    position: absolute;
    width: 14px;
    height: 14px;
    border-color: var(--accent);
    border-style: solid;
    opacity: 0.78;
    pointer-events: none;
  }
  .corner.tl { top: 15px; left: 15px; border-width: 2px 0 0 2px; }
  .corner.tr { top: 15px; right: 15px; border-width: 2px 2px 0 0; }
  .corner.bl { bottom: 15px; left: 15px; border-width: 0 0 2px 2px; }
  .corner.br { bottom: 15px; right: 15px; border-width: 0 2px 2px 0; }

  .top-mark {
    position: absolute;
    top: 30px;
    left: 0;
    right: 0;
    text-align: center;
    font-family: 'Pretendard', sans-serif;
    font-size: 10px;
    font-weight: 600;
    letter-spacing: 0.28em;
    color: rgba(255, 255, 255, 0.65);
    text-shadow: 0 1px 6px rgba(0, 0, 0, 0.75);
  }

  .block-top {
    position: absolute;
    top: 52px;
    left: 44px;
    right: 44px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .block-bottom {
    position: absolute;
    bottom: 42px;
    left: 40px;
    right: 40px;
    text-align: center;
    display: flex;
    flex-direction: column;
    align-items: center;
  }

  .kicker-ornate {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    margin-bottom: 14px;
    font-family: 'Pretendard', sans-serif;
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.22em;
    color: var(--accent);
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.8);
  }
  .kicker-ornate i {
    display: block;
    width: 24px;
    height: 1px;
    background: var(--accent);
    opacity: 0.8;
  }

  .kicker-wuxia {
    display: inline-flex;
    align-items: center;
    gap: 9px;
    margin-bottom: 14px;
    font-family: 'Nanum Myeongjo', serif;
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.18em;
    color: #efe2c6;
    text-shadow: 0 2px 8px rgba(0, 0, 0, 0.85);
  }
  .kicker-wuxia .seal {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-style: normal;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0;
    padding: 3px 6px;
    border-radius: 3px;
    background: rgba(168, 34, 34, 0.92);
    border: 1px solid rgba(255, 224, 194, 0.45);
    color: #fff6eb;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.45);
  }

  .kicker-pill {
    display: inline-flex;
    align-items: center;
    padding: 4px 12px;
    margin-bottom: 14px;
    border-radius: 999px;
    background: rgba(10, 14, 22, 0.62);
    border: 1px solid var(--accent);
    font-family: 'Pretendard', sans-serif;
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.16em;
    color: var(--accent);
    text-shadow: 0 1px 4px rgba(0, 0, 0, 0.7);
  }

  .kicker-editorial {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    margin-bottom: 14px;
    font-family: 'Pretendard', sans-serif;
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.18em;
    color: rgba(240, 244, 250, 0.84);
    text-shadow: 0 1px 8px rgba(0, 0, 0, 0.85);
  }
  .kicker-editorial .bar {
    display: block;
    width: 14px;
    height: 2px;
    background: var(--accent);
  }

  .title {
    font-size: ${fontSize}px;
    font-weight: ${isSerif ? 800 : 900};
    line-height: ${isSerif ? 1.2 : 1.14};
    letter-spacing: ${isSerif ? "-0.03em" : "-0.04em"};
    color: #fbf9f5;
    word-break: keep-all;
    text-shadow:
      0 2px 6px rgba(0, 0, 0, 0.75),
      0 6px 24px rgba(0, 0, 0, 0.68);
  }
  .title.gold {
    background: linear-gradient(180deg, #fffdf7 0%, #f6e4bc 58%, #d6b16a 100%);
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    filter: drop-shadow(0 3px 6px rgba(0, 0, 0, 0.82)) drop-shadow(0 8px 22px rgba(0, 0, 0, 0.62));
    text-shadow: none;
  }

  .divider {
    width: ${hasOrnateFrame ? "52px" : "34px"};
    height: 2px;
    margin-top: 16px;
    background: linear-gradient(90deg, transparent, var(--accent), transparent);
    opacity: 0.9;
  }

  .author-row {
    margin-top: 14px;
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-family: 'Pretendard', sans-serif;
    font-size: 16px;
    font-weight: 600;
    letter-spacing: 0.14em;
    color: rgba(255, 250, 240, 0.92);
    text-shadow: 0 2px 10px rgba(0, 0, 0, 0.9);
  }
  .author-dot { opacity: 0.55; }
  .author-sub {
    font-size: 13px;
    font-weight: 500;
    letter-spacing: 0.12em;
    color: rgba(255, 250, 240, 0.76);
  }

  .footer-author {
    position: absolute;
    bottom: 34px;
    left: 40px;
    right: 40px;
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 7px;
    font-family: 'Pretendard', sans-serif;
    color: rgba(250, 250, 252, 0.92);
    text-shadow: 0 2px 10px rgba(0, 0, 0, 0.92);
  }
  .footer-author .author-name {
    font-size: 17px;
    font-weight: 700;
    letter-spacing: 0.18em;
  }
  .footer-author .author-label {
    font-size: 12px;
    font-weight: 500;
    letter-spacing: 0.1em;
    color: rgba(235, 240, 248, 0.72);
  }
</style>
</head>
<body>
  <div class="cover">
    <img class="art" src="${imgUrl}" alt="">
    <div class="vignette"></div>
    <div class="spine"></div>
    ${frameMarkup}
    ${contentMarkup}
  </div>
</body>
</html>`;
}

function optimizeToProgressiveJpg(pngPath, jpgPath) {
  const py = existsSync(COMFY_PY) ? COMFY_PY : "python3";
  const code = `
from PIL import Image
im = Image.open(${JSON.stringify(pngPath)}).convert("RGB").resize((600, 900), Image.LANCZOS)
im.save(${JSON.stringify(jpgPath)}, "JPEG", quality=86, optimize=True, progressive=True)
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
  const novels = catalog.filter((w) => w.published !== false && w.kind === "소설");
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
      const spec = designs[work.id] || { style: "literary", titlePos: "top" };
      const htmlPath = join(tmpDir, `${work.id}.html`);
      const pngPath = join(tmpDir, `${work.id}.png`);
      const jpgPath = join(OUT_DIR, `${work.id}.jpg`);

      writeFileSync(htmlPath, buildCoverHtml(work, spec, rawPath), "utf8");
      await browser.goto(pathToFileURL(htmlPath).href);
      await browser.evaluate("document.fonts.ready.then(() => true)");
      const fontErr = await browser.evaluate("[...document.fonts].some((f) => f.status === 'error')");
      if (fontErr) throw new Error(`Font failed to load for ${work.id}`);
      const imgErr = await browser.evaluate("[...document.images].some((i) => !i.naturalWidth)");
      if (imgErr) throw new Error(`Raw artwork failed to load for ${work.id}`);

      const { data } = await browser.send("Page.captureScreenshot", { format: "png" });
      writeFileSync(pngPath, Buffer.from(data, "base64"));
      optimizeToProgressiveJpg(pngPath, jpgPath);
      const kb = Math.round(readFileSync(jpgPath).length / 1024);
      console.log(`public/covers/${work.id}.jpg  ${kb} KB  (${spec.style}/${spec.titlePos})`);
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
