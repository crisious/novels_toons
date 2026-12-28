#!/usr/bin/env python3
"""Batch-generate clean, text-free 2:3 cover illustrations for all published novels
using local ComfyUI (Z-Image Turbo for atmospheric/literary/mystery/SF +
Animagine XL 4.0 with UltimateSDUpscale for character-centric genre novels).

Raw high-res PNGs are cached in scripts/.cache/covers/raw/<id>.png (gitignored).
Usage:
  /Users/youngmini/ComfyUI-Installs/ComfyUI/standalone-env/bin/python3 scripts/generate_cover_art.py [--only <id>] [--force] [--sheet-only]
"""
from __future__ import annotations

import argparse
import io
import json
import os
import random
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

HOST = os.environ.get("COMFY_URL", "http://127.0.0.1:8188").rstrip("/")
ROOT = Path(__file__).resolve().parent.parent
WORKFLOW_DIR = ROOT / "scripts" / "comfy_workflows"
RAW_DIR = ROOT / "scripts" / ".cache" / "covers" / "raw"
SHEET_PATH = ROOT / "scripts" / ".cache" / "covers" / "raw_contact_sheet.jpg"

# Character-centric genre web novels rendered with Animagine XL 4.0 + UltimateSDUpscale
SDXL_COVERS: dict[str, dict] = {
    "archive-of-ash-crown": {
        "upscale_model": "4x-AnimeSharp.pth",
        "seed": 401002,
        "prompt": (
            "1girl, solo, young female royal archivist with short tied black hair and sharp contemplative eyes, "
            "wearing ink-stained charcoal grey scholar robes with subtle silver trim, holding a glowing amber quill "
            "beside an ornate cracked ash-grey royal crown resting on an ancient stone pedestal, "
            "towering gothic underground library shelves carved into a dark cliff behind her, "
            "drifting silver ash flakes and warm flickering candlelight, atmospheric gothic fantasy mystery, "
            "Korean fantasy web novel cover illustration, painterly anime art, dramatic chiaroscuro lighting, "
            "no text, no title, no typography, no letters, no watermark, masterpiece, high score, great score, absurdres"
        ),
    },
    "cheonma-tea-house": {
        "upscale_model": "4x-UltraSharp.pth",
        "seed": 401003,
        "prompt": (
            "1boy, solo, mature man, calm dignified middle-aged Korean martial arts master with swept-back dark grey-streaked hair "
            "and serene sharp eyes, wearing plain dark slate-black hanbok martial robes, seated on a weathered wooden cliffside porch "
            "gracefully pouring steaming hot tea from a rustic ceramic teapot into a celadon cup, "
            "a wooden sword rack holding wrapped blades beside him, misty pine-covered Zhongnan mountain cliffs in gentle rain behind, "
            "ethereal white steam curling faintly like a lotus flower, serene eastern wuxia ink-wash painterly illustration, "
            "Korean wuxia web novel cover art, atmospheric mist and warm lantern glow, "
            "no text, no title, no typography, no letters, no watermark, masterpiece, high score, great score, absurdres"
        ),
    },
    "divorce-ledger-duchess": {
        "upscale_model": "4x-AnimeSharp.pth",
        "seed": 401001,
        "prompt": (
            "1girl, solo, poised young noblewoman duchess, long chestnut brown hair pinned up with a brass fountain pen, "
            "elegant high-collared deep burgundy Victorian dress with gold embroidery, holding a thick leather accounting ledger to her chest, "
            "faint red ink on fingertips, swirling golden coins and ledger sheets in the air, "
            "rainy European cobblestone city with Gothic clock tower in misty background, warm lantern glow contrasting cool twilight blue sky, "
            "Korean romance fantasy web novel cover illustration, painterly anime art, dramatic rim lighting, "
            "no text, no title, no typography, no letters, no watermark, masterpiece, high score, great score, absurdres"
        ),
    },
    "seoul-abyss-dispatch": {
        "upscale_model": "4x-AnimeSharp.pth",
        "seed": 401004,
        "prompt": (
            "1boy, solo, young Korean male urban rescue specialist in his late twenties with tousled black hair and intense focused expression, "
            "wearing a tactical dark navy jacket under a weathered high-visibility orange rescue safety vest with one wired earpiece, "
            "gripping a glowing bright orange luminous rescue tether descending into a colossal dark dimensional abyss beneath a ruined Seoul subway platform, "
            "dozens of forgotten dark umbrellas mysteriously suspended in the air overhead, misty blue subterranean glow contrasting fiery orange light, "
            "Korean modern fantasy hunter web novel cover illustration, cinematic painterly anime art, dramatic rim lighting, "
            "no text, no title, no typography, no letters, no signs, no watermark, masterpiece, high score, great score, absurdres"
        ),
    },
    "joseon-steam-bureau": {
        "upscale_model": "4x-AnimeSharp.pth",
        "seed": 401005,
        "prompt": (
            "1girl, solo, spirited young Korean woman locomotive engineer with dark hair tied in a loose braid and brass steampunk goggles resting on her forehead, "
            "wearing a crisp indigo short traditional Joseon hanbok jeogori jacket over a dark leather engineer apron, "
            "leaning eagerly out of the cab window of an ornate black-and-brass steam locomotive with warm firebox glow and billowing white steam clouds, "
            "snowy Korean mountain peaks and traditional tiled-roof station in twilight blue-gold sky behind, a tiny brass clockwork puppy beside her on the sill, "
            "Korean steampunk alternate-history light novel cover illustration, vibrant painterly anime art, cinematic adventure lighting, "
            "no text, no title, no typography, no letters, no watermark, masterpiece, high score, great score, absurdres"
        ),
    },
    "lagrange-lighthouse": {
        "upscale_model": "4x-UltraSharp.pth",
        "seed": 401006,
        "prompt": (
            "1girl, solo, quiet young Korean woman space lighthouse keeper with short dark curly hair in a worn muted-blue utilitarian space station jumpsuit, "
            "standing inside a dim cozy observation deck beside a large round porthole window and a small potted green tomato plant with one tiny red fruit, "
            "looking out at the dark cratered far side of the moon and a solitary glowing golden lighthouse beacon ring slowly orbiting in deep starry space, "
            "warm amber interior console glow contrasting serene deep cosmic indigo starfield, "
            "Korean sci-fi mystery web novel cover illustration, Makoto Shinkai inspired painterly anime art, emotional atmospheric lighting, "
            "no text, no title, no typography, no letters, no watermark, masterpiece, high score, great score, absurdres"
        ),
    },
}

ZIMAGE_STYLE = (
    "full-bleed vertical cinematic fine art digital painting, atmospheric painterly illustration, "
    "rich tactile brushwork, dramatic mood lighting, expressive depth of field, "
    "focal subject composed cleanly in the lower two-thirds beneath a calm dark empty background, "
    "{p}, "
    "unlabelled pure photograph-like fine art painting without any written words, blank surfaces, no text, no characters, no letters, no watermark"
)

# Subtle per-cover prompt polish where a warmer/distinct color palette helps the shelf shine
ZIMAGE_OVERRIDES: dict[str, str] = {
    "before-installation": (
        "a crisp twilight-blue Korean riverside embankment road in early winter, on the right side a weathered muted sky-blue corrugated steel shipping container, "
        "in the lower foreground a cute compact white-and-grey sidewalk delivery robot carrying a bright orange triangular safety flag stopped nose-to-wall in front of the container, "
        "its warm twin headlights casting glowing golden pools on the wet asphalt and reflecting off the corrugated blue steel, "
        "a yellow measuring tape case resting near four rusted circular bollard marks on the road, calm snowy dusk indigo sky rising uncluttered in the upper third, "
        "warm wry contemporary Korean drama atmosphere"
    ),
    "midnight-velvet-atelier": (
        "a lush romantic midnight bespoke tailoring atelier glowing with warm golden candlelight and deep crimson-burgundy velvet drapes, "
        "in the foreground a vintage gilded sewing machine, a tailored midnight-velvet jacket on a linen dress form, spools of gold thread and glowing amber glass perfume bottles on a polished mahogany workbench, "
        "near the tall rain-streaked French window in soft silhouette a woman in a sleek black turtleneck sewing quietly with warm rain bokeh outside, "
        "deep velvety burgundy and warm gold atmospheric shadow rising cleanly into the upper third, sensual sophisticated Korean romance mood"
    ),
    "the-fold": (
        "a serene warm-lit late-night Korean apartment living room wooden floor bathed in soft amber window rim light and calm twilight blue shadow, "
        "in the lower-middle foreground a crisp neat stack of three fluffy white cotton bath towels folded cleanly into thirds, "
        "a gentle human hand resting warmly atop the folded corner with a delicate crescent light reflection, "
        "quiet emotional near-future Korean family drama mood, clean calm atmospheric shadow in the upper third"
    ),
    "marks": (
        "inside a nostalgic vintage Korean community auditorium at golden late afternoon, a dramatic diagonal shaft of warm amber sunlight streaming from a high west window through drifting golden dust motes, "
        "in the lower foreground on a worn wooden film cart a matte-white cinema follow-focus marking ring and a coiled brushed-steel measuring tape with faint unlabelled tick marks only, "
        "empty wooden stage seats receding into soft atmospheric dusk shadow in the upper third, poignant Korean cinema drama mood"
    ),
    "struck-through": (
        "a quiet contemplative wooden writing desk bathed in silvery cool moonlight from a dark window beside a soft warm desk lamp halo, "
        "a slightly humidity-rippled pale sage-green blank gridded paper sheet with two bold dark ink horizontal strikethrough lines and completely empty squares, "
        "a freshly sharpened yellow wooden pencil resting diagonally beside an old vintage blank cassette tape in soft shadow, "
        "deep serene midnight-indigo shadow filling the upper portion of the frame, moody literary still life"
    ),
    "no-crocodile": (
        "a misty dark rural mountain reservoir at night with concentric ripples spreading across calm black mirror water around a faint floating mossy log, "
        "a single slightly tilted completely blank rusted metal post planted on the muddy dark bank, "
        "two distant opposing warm amber lights glowing softly across the foggy wooded shore and reflecting in the water, "
        "vast dark foggy night sky with soft pine silhouettes in the upper portion, quiet atmospheric nocturnal landscape"
    ),
    "leftover-bytes": (
        "a moody nighttime electronics repair workbench illuminated by a soft violet ultraviolet desk lamp glow, "
        "a weathered matte-grey retro plastic game cartridge with a completely blank cream patch resting on the wooden desk beside a slender soldering iron tip emitting a single thin curling wisp of pale rosin smoke into the purple light, "
        "dark shadowed workshop wall rising cleanly in the upper portion, nostalgic nocturnal craft still life"
    ),
    "proof-of-life": (
        "a quiet darkened late-night office cubicle in deep navy shadow, "
        "a single vertical rectangular desktop monitor glowing softly blank cyan-grey on a dark desk with one tiny bright emerald-green LED dot in its upper-right bezel corner, "
        "a wired office headset draped naturally across the desk in front of the monitor, "
        "horizontal window blinds casting soft blue-grey streetlamp stripes across the dark empty wall rising above, restrained nocturnal office atmosphere"
    ),
    "the-keeper": (
        "a dramatic one-point perspective down a tall narrow aisle inside a frosty cold-storage food warehouse at icy blue dawn, "
        "towering dark steel racks stacked with plain unprinted brown cardboard boxes receding on both sides toward a pale misty glow at the far end, "
        "in the lower center aisle a single vivid warm-yellow plastic crate standing out against the frost mist, "
        "a small lone figure in a dark winter parka seen from behind standing quietly beside it, misty dim warehouse ceiling rising cleanly above"
    ),
    "the-restorer": (
        "a moody rain-slicked narrow night market back alley reflecting warm amber shop-window glow across wet cobblestones, "
        "an old dark-green umbrella with one slightly bent rib standing propped open beside a cozy wooden repair shop window with warm light inside, "
        "through the rain-beaded glass a tidy wooden workbench holding a tiny translucent crystal memory chip pulsing with one faint crimson light dot, "
        "dark wet eaves and rainy midnight sky rising cleanly overhead with no signs anywhere"
    ),
    "not-leaving": (
        "a hauntingly poetic fantasy twilight scene of a solitary weathered stone archway standing at the far end of a mist-shrouded wooden pier over dark mirror-still water, "
        "the edges of the ancient stone arch gently dissolving into luminous floating white-gold light motes and digital embers drifting upward into the fog, "
        "the tall dark door inside slightly ajar spilling a slender warm golden light beam onto the wet wooden planks, "
        "vast misty midnight-indigo sky creating serene uncluttered space in the upper third, lyrical game-fantasy drama"
    ),
    "the-keeper": (
        "a dramatic perspective down a tall narrow aisle inside a frosty cold-storage food warehouse at icy blue dawn, "
        "towering steel storage racks stacked with plain kraft cardboard boxes receding on both sides toward a glowing pale light at the far end, "
        "in the lower center aisle a single vivid warm-yellow crate standing out against the frost mist, "
        "a small lone figure in a winter parka seen from behind standing quietly beside it, misty frosted ceiling shadow in the upper third, warm-hearted Korean game-drama"
    ),
    "the-restorer": (
        "a moody rain-slicked narrow Korean market back alley at night reflecting warm amber shop-window glow across wet cobblestones, "
        "an old dark-green umbrella with one slightly bent rib standing propped open beside a cozy wooden memory-repair shop window, "
        "through the rain-beaded glass a tidy wooden workbench holding a tiny translucent crystal memory chip pulsing with one faint crimson light dot, "
        "soft rainy night sky and dark eaves rising cleanly in the upper third, emotional sci-fi mystery"
    ),
    "the-second-lion": (
        "the cold misty pale-violet first light of dawn over an open empty city zoo enclosure gate, "
        "in the foreground a dented galvanized metal feed bucket sitting alone on wet pavement beneath a glowing amber streetlamp, "
        "a young zookeeper in a padded jacket and reflective safety vest seen from behind shining a crisp flashlight beam down a misty tree-lined path toward distant apartment silhouettes, "
        "no animals visible, spacious pale dawn-indigo sky rising cleanly in the upper third, wry Korean mystery"
    ),
    "two-shovels": (
        "a silent snow-covered Korean mountain pass curve at deep cerulean blue winter dusk, "
        "in the untouched pristine snow beside the road a single small tray-sized dark circle of melted wet earth with a delicate thin wisp of white steam curling upward into the cold air, "
        "a weathered steel snow shovel planted firmly upright in the snowbank nearby and the warm distant amber headlights of a parked snowplow truck around the snowy pine bend, "
        "quiet starry twilight-blue sky filling the upper third, lyrical winter mystery"
    ),
}


def http_json(path: str, payload: dict | None = None, timeout: int = 60) -> dict:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    req = urllib.request.Request(f"{HOST}{path}", data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
        return json.loads(raw) if raw.strip() else {}


def http_bytes(path: str, timeout: int = 120) -> bytes:
    with urllib.request.urlopen(f"{HOST}{path}", timeout=timeout) as resp:
        return resp.read()


def free_memory() -> None:
    try:
        http_json("/free", {"unload_models": True, "free_memory": True}, timeout=30)
        print("[MPS] Freed ComfyUI model VRAM", flush=True)
        time.sleep(2.0)
    except Exception as exc:
        print(f"[MPS] /free warning: {exc}", flush=True)


def run_prompt_wf(wf: dict, timeout_s: int = 600) -> bytes:
    pid = http_json("/prompt", {"prompt": wf})["prompt_id"]
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        hist = http_json(f"/history/{pid}")
        if pid in hist:
            entry = hist[pid]
            st = entry.get("status", {})
            if st.get("status_str") == "error":
                raise RuntimeError(json.dumps(st, ensure_ascii=False)[:1000])
            for out in entry.get("outputs", {}).values():
                for im in out.get("images", []):
                    q = urllib.parse.urlencode(
                        {"filename": im["filename"], "subfolder": im.get("subfolder", ""), "type": im.get("type", "output")}
                    )
                    return http_bytes(f"/view?{q}")
            raise RuntimeError(f"No output images for {pid}")
        time.sleep(1.0)
    raise TimeoutError(f"Timed out waiting for {pid}")


def build_zimage_wf(prompt: str, seed: int) -> dict:
    wf = json.loads((WORKFLOW_DIR / "cover_z_image_turbo.json").read_text(encoding="utf-8"))
    wf["5"]["inputs"]["text"] = prompt
    wf["8"]["inputs"]["seed"] = seed
    wf["10"]["inputs"]["filename_prefix"] = "novel_cover_zimage"
    return wf


def build_sdxl_wf(prompt: str, seed: int, upscale_model: str) -> dict:
    wf = json.loads((WORKFLOW_DIR / "cover_sdxl_animagine_upscale.json").read_text(encoding="utf-8"))
    wf["2"]["inputs"]["text"] = prompt
    wf["5"]["inputs"]["seed"] = seed
    wf["7"]["inputs"]["model_name"] = upscale_model
    wf["8"]["inputs"]["seed"] = seed + 1
    wf["9"]["inputs"]["filename_prefix"] = "novel_cover_sdxl"
    return wf


def make_contact_sheet(works: list[dict], src_dir: Path, out_path: Path) -> None:
    cols = 6
    rows = (len(works) + cols - 1) // cols
    tw, th = 240, 360
    pad = 12
    label_h = 26
    sheet = Image.new("RGB", (cols * (tw + pad) + pad, rows * (th + label_h + pad) + pad), (18, 20, 26))
    draw = ImageDraw.Draw(sheet)
    try:
        font = ImageFont.truetype("/System/Library/Fonts/AppleSDGothicNeo.ttc", 14)
    except Exception:
        font = ImageFont.load_default()

    for idx, w in enumerate(works):
        r, c = divmod(idx, cols)
        x = pad + c * (tw + pad)
        y = pad + r * (th + label_h + pad)
        p = src_dir / f"{w['id']}.png"
        if not p.exists():
            p = src_dir / f"{w['id']}.jpg"
        if p.exists():
            im = Image.open(p).convert("RGB").resize((tw, th), Image.LANCZOS)
            sheet.paste(im, (x, y))
        draw.text((x + 4, y + th + 4), f"{idx+1:02d}. {w['id'][:22]}", fill=(230, 235, 245), font=font)

    out_path.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(out_path, "JPEG", quality=86, optimize=True)
    print(f"Saved contact sheet: {out_path} ({out_path.stat().st_size // 1024} KB)", flush=True)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", help="Comma-separated work IDs to generate")
    ap.add_argument("--force", action="store_true", help="Regenerate even if cached")
    ap.add_argument("--sheet-only", action="store_true", help="Only rebuild contact sheet")
    ap.add_argument("--seed-offset", type=int, default=0, help="Add offset to deterministic seeds for rerolls")
    args = ap.parse_args()

    catalog = json.loads((ROOT / "src" / "lib" / "catalog.json").read_text(encoding="utf-8"))
    prompts_cfg = json.loads((ROOT / "scripts" / "cover-prompts.json").read_text(encoding="utf-8"))
    published_novels = [w for w in catalog if w.get("published") is not False and w.get("kind") == "소설"]

    only_set = set(x.strip() for x in args.only.split(",")) if args.only else None
    targets = [w for w in published_novels if (only_set is None or w["id"] in only_set)]

    RAW_DIR.mkdir(parents=True, exist_ok=True)

    if args.sheet_only:
        make_contact_sheet(published_novels, RAW_DIR, SHEET_PATH)
        return 0

    z_targets = [w for w in targets if w["id"] not in SDXL_COVERS]
    s_targets = [w for w in targets if w["id"] in SDXL_COVERS]

    todo_z = [w for w in z_targets if args.force or not (RAW_DIR / f"{w['id']}.png").exists()]
    todo_s = [w for w in s_targets if args.force or not (RAW_DIR / f"{w['id']}.png").exists()]

    print(f"Published novels: {len(published_novels)} | To generate -> Z-Image Turbo: {len(todo_z)}, Animagine XL 4.0: {len(todo_s)}", flush=True)

    # 1. Run Z-Image Turbo batch first (model already warm in MPS VRAM)
    for i, w in enumerate(todo_z, 1):
        nid = w["id"]
        dest = RAW_DIR / f"{nid}.png"
        base_prompt = ZIMAGE_OVERRIDES.get(nid) or prompts_cfg["covers"][nid]
        full_prompt = ZIMAGE_STYLE.format(p=base_prompt)
        seed = random.Random(f"cover-v2-{nid}").randint(1, 2**31 - 1) + args.seed_offset
        t0 = time.time()
        raw_bytes = run_prompt_wf(build_zimage_wf(full_prompt, seed))
        dest.write_bytes(raw_bytes)
        print(f"[Z-Image {i:02d}/{len(todo_z):02d}] {nid:28s} {time.time()-t0:5.1f}s  {len(raw_bytes)//1024} KB", flush=True)

    # 2. Switch cleanly to Animagine XL 4.0 if needed
    if todo_s:
        if todo_z:
            free_memory()
        for i, w in enumerate(todo_s, 1):
            nid = w["id"]
            spec = SDXL_COVERS[nid]
            dest = RAW_DIR / f"{nid}.png"
            seed = spec["seed"] + args.seed_offset
            t0 = time.time()
            raw_bytes = run_prompt_wf(build_sdxl_wf(spec["prompt"], seed, spec["upscale_model"]))
            dest.write_bytes(raw_bytes)
            print(f"[SDXL    {i:02d}/{len(todo_s):02d}] {nid:28s} {time.time()-t0:5.1f}s  {len(raw_bytes)//1024} KB", flush=True)
        free_memory()

    make_contact_sheet(published_novels, RAW_DIR, SHEET_PATH)
    print("ALL DONE!", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
