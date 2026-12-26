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
if not MANIFEST_ONLY:
    from PIL import Image, ImageDraw, ImageFont

    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    from gen_covers import make  # noqa: E402  (ComfyUI Z-Image Turbo 호출)
    import gen_covers  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..")
CACHE = os.path.join(HERE, ".cache", "toons")
PUBLIC = os.path.join(ROOT, "public")
MANIFEST = os.path.join(ROOT, "src", "lib", "toons.json")
PW, PH = 768, 1024          # 그리는 크기 (3:4)
OW, OH = 720, 960           # 사이트에 올리는 크기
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
NO_TEXT = "full-bleed single scene, pure artwork, clean uncluttered background"


def prompt_for(spec, scene):
    # 장면에는 이름만 쓰고, 등장한 인물의 외형 고정 시트("이름, 외형")는 문장 뒤에 한 번씩 붙인다.
    notes = []
    for name, sheet in spec["characters"].items():
        tag = "{" + name + "}"
        if tag in scene:
            short, _, look = sheet.partition(", ")
            scene = scene.replace(tag, short)
            notes.append(f"{short} is {look}")
    scene = ". ".join([scene, *notes])
    return f"{spec['style']}, {scene}, {NO_TEXT}"


def font(size):
    font_path = resolve_font_path()
    if font_path:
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
    fnt = font(25)
    lines = wrap(d, text, fnt, OW - 120)
    w, h = text_block(d, lines, fnt, 36)
    x0, y0 = 24, 24
    d.rounded_rectangle([x0, y0, x0 + w + 40, y0 + h + 28], radius=6, fill=(17, 17, 17, 225))
    for i, l in enumerate(lines):
        d.text((x0 + 20, y0 + 14 + i * 36), l, font=fnt, fill=(255, 255, 255))
    return y0 + h + 28


def bubble(img, who, text, slot, top_from):
    """말풍선: 흰 둥근 상자 + 검은 테두리 + 아래로 향한 꼬리. slot 0=왼쪽, 1=오른쪽."""
    d = ImageDraw.Draw(img)
    fnt = font(27)
    lines = wrap(d, text, fnt, int(OW * 0.52))
    w, h = text_block(d, lines, fnt, 38)
    bw, bh = w + 56, h + 36
    x = 28 if slot % 2 == 0 else OW - bw - 28
    y = top_from + 18 + (slot // 2) * (bh + 20) + (24 if slot % 2 else 0)
    shout = text.endswith("!") or text.endswith("!?")
    d.rounded_rectangle([x, y, x + bw, y + bh], radius=min(40, bh // 2), fill="white", outline="black", width=4 if shout else 3)
    # 꼬리
    tx = x + (bw * 0.3 if slot % 2 == 0 else bw * 0.7)
    d.polygon([(tx - 14, y + bh - 3), (tx + 14, y + bh - 3), (tx + (18 if slot % 2 == 0 else -18), y + bh + 30)], fill="white", outline="black")
    d.line([(tx - 13, y + bh - 2), (tx + 13, y + bh - 2)], fill="white", width=5)
    for i, l in enumerate(lines):
        lw = d.textlength(l, font=fnt)
        d.text((x + (bw - lw) / 2, y + 18 + i * 38), l, font=fnt, fill=(10, 10, 10))
    return y + bh + 30


def letter(raw_path, out_path, panel):
    img = Image.open(raw_path).convert("RGB").resize((OW, OH), Image.LANCZOS)
    top = 0
    if panel.get("narr"):
        top = narration(img, panel["narr"])
    for i, (who, text) in enumerate(panel.get("say", [])):
        bubble(img, who, text, i, top)
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    img.save(out_path, "JPEG", quality=84, optimize=True, progressive=True)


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
                gen_covers.W, gen_covers.H = PW, PH
                make(prompt_for(spec, panel["scene"]), random.Random(f"{wid}-{ei}-{pi}").randint(1, 2**31)).save(raw)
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
        if only and only not in sp:
            continue
        work = build(sp, force, letter_only)
        current[work["id"]] = work
        json.dump(list(current.values()), open(MANIFEST, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"완료: {work['title']} {len(work['episodes'])}화, 컷 {sum(len(e['images']) for e in work['episodes'])}장", flush=True)


if __name__ == "__main__":
    main()
