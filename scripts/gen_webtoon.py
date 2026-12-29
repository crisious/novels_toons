"""콘티(scripts/webtoons/*.json)로 웹툰을 만든다: ComfyUI로 컷을 그리고 한글 말풍선·해설을 얹어
public/toons/<작품id>/epNN/NN.jpg 로 저장하고, 사이트가 읽는 목록 src/lib/toons.json 을 쓴다.

사용 (ComfyUI를 켜 둔 상태에서):
  python scripts/gen_webtoon.py                 # 모든 작품, 없는 컷만 그림
  python scripts/gen_webtoon.py --only goblin-laundry # 한 작품만
  python scripts/gen_webtoon.py --letter-only    # 그림은 두고 말풍선만 다시 얹기
  python scripts/gen_webtoon.py --force          # 컷을 전부 다시 그림
  python scripts/gen_webtoon.py --manifest-only  # 그림 없이 콘티대로 toons.json 만 갱신 (Pillow·ComfyUI 불필요)

그린 원본 컷은 scripts/.cache/toons/ 에 남겨 두어 말풍선만 고칠 때 다시 그리지 않는다.
"""
import glob, json, os, random, sys, time

MANIFEST_ONLY = "--manifest-only" in sys.argv
ENGINE = sys.argv[sys.argv.index("--engine") + 1] if "--engine" in sys.argv else "zimage"
if not MANIFEST_ONLY:
    from PIL import Image, ImageDraw, ImageFont

    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from gen_covers import make  # noqa: E402  (ComfyUI Z-Image Turbo 호출)
    import gen_covers  # noqa: E402
    import comfy_runner  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
CACHE = os.path.join(HERE, ".cache", "toons")
PUBLIC = os.path.join(ROOT, "public")
MANIFEST = os.path.join(ROOT, "src", "lib", "toons.json")
PW, PH = 768, 1024          # 그리는 크기 (3:4)
OW, OH = 720, 960           # 사이트에 올리는 크기
JPEG_QUALITY = int(os.environ.get("WEBTOON_JPEG_QUALITY", "82"))
FONT_CANDIDATES = [
    # macOS 한글 시스템 폰트
    "/System/Library/Fonts/AppleSDGothicNeo.ttc",
    "/System/Library/Fonts/Supplemental/AppleGothic.ttf",
    "/Library/Fonts/NanumGothicBold.ttf",
    # Linux Noto / Nanum 한글 폰트
    "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/noto/NotoSansKR-Bold.ttf",
    "/usr/share/fonts/noto-cjk/NotoSansCJK-Bold.ttc",
    "/usr/share/fonts/truetype/nanum/NanumGothicBold.ttf",
    "/usr/share/fonts/truetype/nanum/NanumGothic.ttf",
    # Windows 한글 폰트
    "C:/Windows/Fonts/malgunbd.ttf",
    "C:/Windows/Fonts/malgun.ttf",
]


def resolve_font_path():
    env_font = os.environ.get("WEBTOON_FONT", "").strip()
    if env_font and os.path.exists(env_font):
        return env_font
    return next((f for f in FONT_CANDIDATES if os.path.exists(f)), None)


FONT = resolve_font_path()
NO_TEXT = "full-bleed single scene, pure artwork, no text, no title, no letters, no speech bubble, no watermark"
ANIMAGINE_NEGATIVE = (
    "lowres, bad anatomy, bad hands, bad fingers, extra digits, missing finger, "
    "text, title, letters, typography, speech bubble, comic panel border, split screen, multiple views, "
    "watermark, signature, username, logo, worst quality, low quality, low score, bad score, blurry"
)


def _subject_tags(spec, scene):
    """Animagine XL 4.0용 인물 수/성별 선두 태그를 자동 생성해 캐릭터 혼선을 방지한다."""
    boys, girls, non_human = 0, 0, 0
    for name, sheet in spec["characters"].items():
        if "{" + name + "}" in scene:
            low = sheet.lower()
            if any(w in low for w in ("young woman", "woman", "girl", "grandmother", "female")):
                girls += 1
            elif any(w in low for w in ("young man", "man ", "man,", "elderly", "commander", "male", "boy")):
                boys += 1
            else:
                non_human += 1
    parts = []
    if boys == 1 and girls == 0:
        parts.append("1boy, solo, male focus")
    elif girls == 1 and boys == 0:
        parts.append("1girl, solo")
    else:
        if boys:
            parts.append(f"{boys}boy" if boys == 1 else f"{boys}boys")
        if girls:
            parts.append(f"{girls}girl" if girls == 1 else f"{girls}girls")
        if boys + girls >= 2:
            parts.append("multiple people")
        elif boys == 0 and girls == 0:
            parts.append("no humans, scenery focus" if non_human == 0 else "no humans, cute automaton focus")
    return ", ".join(parts)


def prompt_for(spec, scene):
    # 장면에는 이름만 쓰고, 등장한 인물의 외형 고정 시트("이름, 외형")는 문장 뒤에 한 번씩 붙인다.
    tags = _subject_tags(spec, scene) if ENGINE == "animagine" else ""
    notes = []
    for name, sheet in spec["characters"].items():
        tag = "{" + name + "}"
        if tag in scene:
            short, _, look = sheet.partition(", ")
            scene = scene.replace(tag, short)
            notes.append(f"{short}: {look}")
    body = ". ".join([scene, *notes])
    if ENGINE == "animagine":
        return f"{tags}, {spec['style']}, {body}, {NO_TEXT}, masterpiece, high score, great score, absurdres"
    return f"{spec['style']}, {body}, {NO_TEXT}"


def make_animagine(prompt, seed, steps=None, fd_steps=None):
    if steps is None:
        steps = int(os.environ.get("ANIMAGINE_STEPS", "16"))
    if fd_steps is None:
        fd_steps = int(os.environ.get("ANIMAGINE_FD_STEPS", "0"))
    wf = comfy_runner.load_workflow("webtoon_panel_sdxl_detailer")
    wf["4"]["inputs"]["width"] = 720
    wf["4"]["inputs"]["height"] = 960
    wf["5"]["inputs"]["seed"] = seed
    wf["5"]["inputs"]["steps"] = steps
    wf["5"]["inputs"]["cfg"] = 5.0
    wf["2"]["inputs"]["text"] = prompt
    wf["3"]["inputs"]["text"] = ANIMAGINE_NEGATIVE
    if fd_steps > 0:
        wf["8"]["inputs"]["seed"] = seed + 1
        wf["8"]["inputs"]["steps"] = fd_steps
        wf["8"]["inputs"]["denoise"] = 0.38
    else:
        wf = {k: v for k, v in wf.items() if k not in ("7", "8")}
        wf["9"]["inputs"]["images"] = ["6", 0]
    last_err = None
    for attempt in range(3):
        try:
            images = comfy_runner.run_workflow(wf, timeout_s=300)
            if not images:
                raise RuntimeError("Animagine workflow returned no image")
            import io, urllib.parse
            im_meta = images[0]
            q = urllib.parse.urlencode(
                {"filename": im_meta["filename"], "subfolder": im_meta.get("subfolder", ""), "type": im_meta.get("type", "output")}
            )
            return Image.open(io.BytesIO(comfy_runner.http_bytes(f"/view?{q}")))
        except Exception as exc:
            last_err = exc
            print(f"  [retry {attempt + 1}/3] ComfyUI error: {exc}", flush=True)
            time.sleep(3)
    raise last_err


def font(size, bold=True):
    font_path = resolve_font_path()
    if font_path:
        if bold and font_path.endswith("AppleSDGothicNeo.ttc"):
            try:
                return ImageFont.truetype(font_path, size, index=6)
            except OSError:
                pass
        try:
            return ImageFont.truetype(font_path, size)
        except OSError:
            pass
    return ImageFont.load_default()


def wrap(draw, text, fnt, max_w):
    lines, line = [], ""
    for ch in text:
        test = line + ch
        if draw.textlength(test, font=fnt) > max_w and line:
            # 단어 중간에서 끊지 않도록 마지막 빈칸에서 자른다
            cut = line.rfind(" ")
            if cut > 0:
                lines.append(line[:cut])
                line = line[cut + 1:] + ch
            else:
                lines.append(line)
                line = ch
        else:
            line = test
    if line:
        lines.append(line)
    return lines


def text_block(draw, lines, fnt, lh):
    w = max(draw.textlength(l, font=fnt) for l in lines)
    return w, lh * len(lines)


def narration(img, text):
    d = ImageDraw.Draw(img, "RGBA")
    fnt = font(24, bold=True)
    lines = wrap(d, text, fnt, OW - 96)
    w, h = text_block(d, lines, fnt, 34)
    x0, y0 = 24, 24
    d.rounded_rectangle(
        [x0, y0, x0 + w + 38, y0 + h + 26],
        radius=8,
        fill=(15, 18, 28, 228),
        outline=(255, 255, 255, 55),
        width=2,
    )
    for i, l in enumerate(lines):
        d.text((x0 + 19, y0 + 13 + i * 34), l, font=fnt, fill=(252, 252, 255))
    return y0 + h + 26


def bubble(img, who, text, slot, top_from, total_bubbles=1):
    """말풍선: 흰 둥근 상자 + 검은 테두리 + 꼬리. 화면 중앙 인물을 가리지 않고 절대 겹치지 않게 배치한다."""
    d = ImageDraw.Draw(img)
    fnt = font(25, bold=True)
    lines = wrap(d, text, fnt, int(OW * 0.50))
    w, h = text_block(d, lines, fnt, 35)
    bw, bh = int(w + 52), int(h + 34)
    margin = 24
    shout = text.endswith("!") or text.endswith("!?")

    # 배치 전략:
    # - 1개 대사: 해설이 있으면 하단 오른쪽, 해설이 없으면 상단 왼쪽
    # - 2개 대사: 첫 대사는 상단 왼쪽(해설 아래), 둘째 대사는 하단 오른쪽 (중앙 얼굴/액션 확보 & 겹침 원천 차단)
    if total_bubbles == 1 and top_from > 0:
        x = OW - bw - margin
        y = OH - bh - 46
        tail_up = True
        tail_left = False
    elif slot == 0:
        x = margin
        y = (top_from + 18) if top_from > 0 else 28
        tail_up = False
        tail_left = True
    else:
        x = OW - bw - margin
        y = OH - bh - 46 - max(0, slot - 1) * (bh + 28)
        tail_up = True
        tail_left = False

    x = max(margin, min(x, OW - bw - margin))
    y = max(24, min(y, OH - bh - 42))
    rad = min(36, bh // 2)
    outline_w = 4 if shout else 3
    d.rounded_rectangle([x, y, x + bw, y + bh], radius=rad, fill="white", outline=(18, 20, 26), width=outline_w)

    tx = x + (bw * 0.30 if tail_left else bw * 0.70)
    if tail_up:
        d.polygon(
            [(tx - 13, y + 3), (tx + 13, y + 3), (tx + (-14 if not tail_left else 14), y - 24)],
            fill="white",
            outline=(18, 20, 26),
        )
        d.line([(tx - 12, y + 2), (tx + 12, y + 2)], fill="white", width=5)
    else:
        d.polygon(
            [(tx - 13, y + bh - 3), (tx + 13, y + bh - 3), (tx + (14 if tail_left else -14), y + bh + 24)],
            fill="white",
            outline=(18, 20, 26),
        )
        d.line([(tx - 12, y + bh - 2), (tx + 12, y + bh - 2)], fill="white", width=5)

    for i, l in enumerate(lines):
        lw = d.textlength(l, font=fnt)
        d.text((x + (bw - lw) / 2, y + 17 + i * 35), l, font=fnt, fill=(14, 16, 22))
    return y + bh + 26


def letter(raw_path, out_path, panel):
    img = Image.open(raw_path).convert("RGB").resize((OW, OH), Image.LANCZOS)
    top = 0
    if panel.get("narr"):
        top = narration(img, panel["narr"])
    says = panel.get("say", [])
    for i, (who, text) in enumerate(says):
        bubble(img, who, text, i, top, total_bubbles=len(says))
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    img.save(out_path, "JPEG", quality=JPEG_QUALITY, optimize=True, progressive=True)


def alt_text(panel):
    """화면 낭독기용 컷 설명: 해설과 대사를 읽는 순서대로 잇는다."""
    says = [f"{who}: {text}" for who, text in panel.get("say", [])]
    return " ".join(([panel["narr"]] if panel.get("narr") else []) + says)


def build(spec_path, force=False, letter_only=False):
    spec = json.load(open(spec_path, encoding="utf-8"))
    slug = os.path.splitext(os.path.basename(spec_path))[0]
    wid = spec["id"]
    # 표지
    cover = os.path.join(PUBLIC, "covers", f"{wid}.jpg")
    if not MANIFEST_ONLY and not letter_only and (force or not os.path.exists(cover)):
        p = prompt_for(spec, spec["cover"]).replace("single full-frame anime-style illustration", "vertical cover artwork, anime-style illustration")
        gen_covers.W, gen_covers.H = 832, 1248
        img = make(p, random.Random(wid).randint(1, 2**31)).convert("RGB").resize((600, 900), Image.LANCZOS)
        img.save(cover, "JPEG", quality=84, optimize=True, progressive=True)
        print(f"[{slug}] 표지", flush=True)
    eps = []
    max_eps = int(os.environ.get("MAX_EPS", "0")) or len(spec["episodes"])
    for ei, ep in enumerate(spec["episodes"][:max_eps], 1):
        images = []
        for pi, panel in enumerate(ep["panels"], 1):
            raw = os.path.join(CACHE, slug, f"ep{ei:02d}_{pi:02d}.png")
            out = os.path.join(PUBLIC, "toons", wid, f"ep{ei:02d}", f"{pi:02d}.jpg")
            if not MANIFEST_ONLY and not letter_only and (force or not os.path.exists(raw)):
                os.makedirs(os.path.dirname(raw), exist_ok=True)
                t = time.time()
                seed = random.Random(f"{wid}-{ei}-{pi}").randint(1, 2**31)
                prompt = prompt_for(spec, panel["scene"])
                if ENGINE == "animagine":
                    make_animagine(prompt, seed).save(raw)
                else:
                    gen_covers.W, gen_covers.H = PW, PH
                    make(prompt, seed).save(raw)
                print(f"[{slug}] {ei}화 {pi}컷 {time.time() - t:4.1f}s", flush=True)
            if not MANIFEST_ONLY and os.path.exists(raw):
                letter(raw, out, panel)
            # 아직 못 그린 컷도 목록에는 남긴다. 빠진 파일은 npm run validate:catalog 가 잡아낸다.
            images.append(f"/toons/{wid}/ep{ei:02d}/{pi:02d}.jpg")
        eps.append({"id": f"{wid}-ep{ei}", "no": ei, "title": ep["title"], "date": ep.get("date") or spec.get("date", ""),
                    "views": 0, "images": images, "alt": [alt_text(p) for p in ep["panels"]]})
    meta = {k: spec[k] for k in ["id", "title", "author", "genres", "adult", "completed", "hue", "synopsis"]}
    return {**meta, "episodes": eps}


def main():
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    force, letter_only = "--force" in sys.argv, "--letter-only" in sys.argv
    specs = sorted(glob.glob(os.path.join(HERE, "webtoons", "*.json")))
    current = {w["id"]: w for w in (json.load(open(MANIFEST, encoding="utf-8")) if os.path.exists(MANIFEST) else [])}
    for sp in specs:
        if only and only not in os.path.basename(sp):
            continue
        work = build(sp, force, letter_only)
        current[work["id"]] = work
        json.dump(list(current.values()), open(MANIFEST, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"완료: {work['title']} {len(work['episodes'])}화, 컷 {sum(len(e['images']) for e in work['episodes'])}장", flush=True)


if __name__ == "__main__":
    main()
