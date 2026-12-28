#!/usr/bin/env python3
"""Batch-generate KakaoPage-style character-centric 2:3 web novel cover illustrations
for all 36 published novels using local ComfyUI:
  - Animagine XL 4.0 + UltimateSDUpscale for 2D fantasy / rofan / wuxia / hunter / steampunk / space / game-fantasy
  - Z-Image Turbo (KakaoPage semi-realistic Korean manhwa digital painting style) for modern drama / romance / mystery / SF / thriller

Raw high-res PNGs are cached in scripts/.cache/covers/raw/<id>.png (gitignored).
Usage:
  /Users/youngmini/ComfyUI-Installs/ComfyUI/standalone-env/bin/python3 scripts/generate_cover_art.py [--only id1,id2] [--force] [--sheet-only]
"""
from __future__ import annotations

import argparse
import json
import os
import random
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

SDXL_NEGATIVE = (
    "lowres, bad anatomy, bad hands, bad fingers, extra digits, fewer digits, missing finger, "
    "text, logo, title, watermark, signature, username, artist name, weibo, weibo logo, weibo username, "
    "chinese text, korean text, english text, corner text, speech bubble, border, frame, book cover frame, "
    "cropped, worst quality, low quality, low score, bad score, average score, blurry, jpeg artifacts"
)

# 2D Korean web novel / manhwa genre covers rendered with Animagine XL 4.0 + UltimateSDUpscale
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
            "Korean fantasy web novel cover illustration, kakaopage style, painterly anime art, dramatic chiaroscuro lighting, "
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
            "Korean romance fantasy web novel cover illustration, kakaopage style, painterly anime art, dramatic rim lighting, "
            "no text, no title, no typography, no letters, no watermark, masterpiece, high score, great score, absurdres"
        ),
    },
    "cheonma-tea-house": {
        "upscale_model": "4x-UltraSharp.pth",
        "seed": 509203,
        "negative_extra": "1girl, girl, woman, female, feminine, breasts, lipstick, eyelashes, long bangs",
        "prompt": (
            "1boy, solo, male focus, upper body portrait, handsome dignified mature Korean man martial arts grandmaster in his late thirties, "
            "masculine sharp jawline, calm piercing dark eyes, swept-back black hair with subtle silver-grey temples tied in a neat scholar topknot, "
            "wearing deep charcoal-black traditional hanbok martial robes with refined crisp white inner collar, "
            "seated calmly holding a dark iron teapot pouring steaming golden tea into a celadon cup, "
            "luminous mist and white tea steam curling like a lotus petal against twilight misty pine-covered Zhongnan mountain cliffs and warm wooden pavilion lantern glow behind him, "
            "head and shoulders framed cleanly in upper-middle of canvas, darker shadowed robes filling bottom third cleanly, "
            "Korean wuxia web novel illustration, glossy manhwa digital painting, dramatic golden rim lighting, "
            "no text, no title, no typography, no watermark, no signature, no logo, masterpiece, high score, great score, absurdres"
        ),
    },
    "seoul-abyss-dispatch": {
        "upscale_model": "4x-AnimeSharp.pth",
        "seed": 502104,
        "prompt": (
            "1boy, solo, upper body 3/4 portrait, charismatic handsome young Korean hunter rescue specialist in his late twenties, "
            "tousled jet-black hair, fierce determined glowing amber-lit eyes looking directly at viewer, subtle scratch on cheekbone, "
            "wearing a sleek dark navy tactical coat layered with a high-contrast bright orange rescue harness and one sleek earpiece, "
            "gripping a blazing luminous orange dimensional rescue tether coiled around his gloved hand emitting fiery sparks, "
            "colossal glowing sapphire-blue dimensional abyss rift and ruined Seoul subway pillars with mysterious floating black umbrellas drifting behind him, "
            "head and shoulders prominently framed in upper-middle of canvas, dark tactical coat shadowing the bottom third, "
            "Korean modern fantasy hunter web novel cover illustration, kakaopage style, glossy manhwa key art, epic orange and cyan rim lighting, "
            "no text, no title, no typography, no signs, no watermark, no signature, masterpiece, high score, great score, absurdres"
        ),
    },
    "joseon-steam-bureau": {
        "upscale_model": "4x-AnimeSharp.pth",
        "seed": 509205,
        "negative_extra": "glasses, spectacles, eyeglasses, modern suit",
        "prompt": (
            "1girl, solo, upper body portrait, spirited young Korean woman locomotive engineer in her early twenties, "
            "glossy black hair in a neat side braid, bright confident amber-lit eyes looking at viewer, antique brass steampunk goggles pushed up onto her forehead, "
            "wearing a crisp royal-indigo traditional Joseon hanbok jeogori jacket with white dongjeong collar and gold embroidery layered under a dark brown leather engineer apron, "
            "holding a sealed parchment royal dispatch scroll, "
            "right behind her an ornate black-and-brass vintage steam locomotive headlight glowing with warm golden sparks and billowing white steam at a snowy twilight Korean tiled-roof train station, "
            "face and upper body framed cleanly in upper-middle, darker shadowed apron and mist in bottom third, "
            "Korean steampunk alternate-history web novel illustration, glossy manhwa digital painting, vibrant golden-blue cinematic lighting, "
            "no text, no title, no typography, no watermark, no signature, masterpiece, high score, great score, absurdres"
        ),
    },
    "lagrange-lighthouse": {
        "upscale_model": "4x-AnimeSharp.pth",
        "seed": 502106,
        "prompt": (
            "1girl, solo, upper body 3/4 portrait, captivating young Korean woman space lighthouse keeper in her twenties, "
            "short tousled dark hair catching warm golden rim light, deep luminous soulful eyes looking gently toward viewer, "
            "wearing a tailored deep-navy utilitarian space station flight jacket with subtle brass collar clasps over a dark turtleneck, "
            "standing inside a moody high-tech orbital observation deck beside a glowing small green potted tomato plant with one bright red cherry tomato, "
            "a colossal round spacecraft porthole right behind her framing the cratered dark Moon and a radiant golden glowing ring lighthouse beacon orbiting in deep starry indigo space, "
            "face framed clearly in upper-middle of canvas, dark navy jacket shadowing the lower third cleanly, "
            "Korean sci-fi mystery web novel cover illustration, kakaopage style, glossy anime digital painting, cinematic amber and cosmic indigo contrast, "
            "no text, no title, no typography, no watermark, no signature, masterpiece, high score, great score, absurdres"
        ),
    },
    "not-leaving": {
        "upscale_model": "4x-AnimeSharp.pth",
        "seed": 502107,
        "prompt": (
            "1boy, 1girl, upper body portrait, dramatic Korean game fantasy web novel cover illustration in kakaopage style, "
            "in upper-center foreground a charismatic young Korean man with windswept dark hair and earnest fierce eyes in a sleek dark midnight-navy coat reaching out his hand, "
            "right beside him a hauntingly beautiful ethereal silver-haired tutorial guide with luminous pale-gold eyes in a flowing ivory-and-gold fantasy cloak gently dissolving into shimmering golden light motes and digital embers, "
            "behind them a towering ancient stone archway standing over a misty mirror-dark lake under a vast starry twilight-indigo sky spilling warm golden radiance, "
            "both faces framed clearly in the upper half of canvas, darker shadowed coats and mist filling the bottom third cleanly, "
            "glossy Korean manhwa digital painting, epic emotional lighting, luminous golden particles, "
            "no text, no title, no typography, no watermark, no signature, masterpiece, high score, great score, absurdres"
        ),
    },
}

# KakaoPage semi-realistic Korean manhwa digital painting wrapper for Z-Image Turbo
ZIMAGE_KAKAOPAGE_WRAPPER = (
    "Polished semi-realistic Korean manhwa digital painting, glossy stylized webtoon character portrait illustration, "
    "vibrant cinematic color contrast, expressive detailed eyes, dramatic rim lighting, NOT a photograph, "
    "{p}, "
    "character face and gaze framed cleanly in the upper-middle of the vertical canvas, "
    "darker shadowed clothing and rich atmospheric vignette across the bottom third for clean negative space, "
    "strictly textless pure full-bleed artwork with zero text anywhere, no Hangul, no Korean letters, no English letters, no title, no logo, no watermark, no signature, no frame"
)

ZIMAGE_PROMPTS: dict[str, str] = {
    "before-installation": (
        "upper-body portrait of an attractive earnest young Korean female civil servant in her mid-twenties with neatly tied chestnut-black hair and bright determined eyes, "
        "wearing a tailored camel wool coat over a dark turtleneck and carrying a sleek navy clipboard against her chest, "
        "standing beside a snowy twilight-blue Korean riverside embankment road with a compact cute white-and-orange sidewalk delivery robot glowing its warm golden headlights near a muted blue steel container behind her, "
        "soft falling snow sparks and warm amber streetlight rim light contrasting deep twilight cerulean sky"
    ),
    "gamjajeok": (
        "expressive upper-body dramatic portrait of a fiercely warm, dignified elderly Korean grandmother with silver hair neatly pinned, sharp intelligent eyes brimming with quiet resolve, wearing a quilted plum-burgundy winter vest over a dark wool sweater, "
        "holding a dark phone handset near her ear while golden steam rises from a sizzling cast-iron griddle of crisp golden potato pancakes beside her at a snowy winter Korean mountain night market, "
        "warm glowing amber market lanterns illuminating her face against deep frosty indigo snowstorm shadows behind"
    ),
    "permit-on-the-arm": (
        "upper-body 3/4 portrait of a sharp, charismatic young Korean male industrial safety engineer in his early thirties with damp dark hair and intense focused gaze, "
        "wearing a sleek charcoal technical windbreaker with a high-vis reflective collar and dark lanyard, holding a gleaming translucent clipboard, "
        "standing inside a moody rain-lashed nocturnal smart factory where a towering bright yellow articulated industrial robot arm looms frozen behind him bathed in dramatic crimson emergency-stop light and icy steel-blue shadows, "
        "glowing red alarm reflections and rain streaks catching the rim light"
    ),
    "the-other-24": (
        "emotional upper-body portrait of a handsome determined Korean high-school boy in a dark hooded winter parka standing beside the protective shoulder of his tired weathered delivery-driver father in a navy work jacket, "
        "the boy clutching a crumpled paper shipping receipt glowing gently in the golden dawn sodium-lamp light of a bustling early-morning logistics terminal, "
        "misty cold indigo pre-dawn sky and glowing amber conveyor lights creating dramatic rim lighting and floating dust motes"
    ),
    "retouch": (
        "evocative upper-body portrait of a bright-eyed artistic young Korean female webtoon student in her early twenties with wavy dark hair and a warm cream knit cardigan holding a sharp 4H graphite pencil beside a glowing vintage film lightbox, "
        "behind her in soft golden bokeh the dignified silhouette of an elderly Korean portrait studio master inside a nostalgic crimson-and-amber darkroom filled with warm ruby safelight and floating golden dust motes, "
        "rich cinematic crimson, sepia gold, and deep mahogany twilight palette"
    ),
    "the-fold": (
        "poignant glowing upper-body portrait of a graceful, warm-eyed Korean woman in her late forties wearing a soft ivory knit sweater, "
        "looking gently down toward neatly folded pure-white cotton towels in her hands while an ethereal translucent pearl-white sleek robotic hand mirrors her exact tender folding gesture in soft golden rim light beside her, "
        "warm amber sunset streaming through a serene Korean apartment window contrasting calm twilight-blue indoor shadows"
    ),
    "off": (
        "upper-body portrait of an attractive determined young Korean female hospital nurse in her late twenties with tired yet luminous eyes and dark hair tied loosely back, "
        "wearing a crisp slate-blue hospital scrubs uniform with a stethoscope draped around her neck looking intensely toward the viewer, "
        "standing in a moody midnight hospital ward bathed in glowing emerald-teal medical monitor light and soft warm golden rim light on her face and hair, "
        "drifting golden light motes in the dark corridor behind her"
    ),
    "marks": (
        "cinematic upper-body portrait of a soulful, dignified Korean veteran cinema focus-puller in his fifties with salt-and-pepper hair and sharp passionate eyes, wearing a weathered dark olive film-crew vest, "
        "holding a gleaming matte-white cinema lens focus ring and coiled brass measuring tape while a young female film director stands softly in golden backlight behind him, "
        "a breathtaking diagonal shaft of warm amber late-afternoon sunlight piercing through a vintage auditorium filled with shimmering golden dust motes"
    ),
    "to-no-one": (
        "intense upper-body portrait of a cool, razor-sharp young Korean female public defender attorney in her early thirties with sleek dark hair and piercing intelligent eyes, "
        "wearing a structured dark navy wool coat over a crisp white collar shirt, holding up a sealed translucent evidence pouch containing a faintly glowing dark smartphone, "
        "standing in a dramatic rain-streaked nighttime courthouse glass corridor with cold cobalt-blue moonlight and warm gold courtroom lamp reflections"
    ),
    "a-day-without-guests": (
        "poignant upper-body portrait of a handsome earnest young Korean man in a tailored black mourning suit and white shirt looking upward with quiet awe and emotion, "
        "holding a warmly glowing smartphone in his hand as soft golden rain bokeh and dozens of warm candlelit silhouettes holding umbrellas gather gently behind him outside a glass hall at dawn, "
        "luminous champagne-gold light breaking through deep indigo night rain"
    ),
    "blue-letters-are-guesses": (
        "striking upper-body portrait of an intelligent, poised young Korean female disaster claims investigator in her early thirties with sharp dark eyes and rain-dampened bobbed hair, "
        "wearing a dark slate trench coat holding a sleek glowing tablet that projects ethereal electric-cyan translucent 3D road reconstruction light lines across her cheek, "
        "standing at the entrance of a rain-flooded midnight underpass glowing with cool sapphire-cyan light and distant warm amber reflections"
    ),
    "brine": (
        "pure textless digital character illustration without any words anywhere, "
        "richly atmospheric upper-body portrait of a resolute, graceful Korean woman in her forties wearing a deep charcoal quilted winter coat and woven scarf looking with quiet intensity toward the viewer, "
        "warm glowing crimson-orange persimmon light and rising delicate winter steam illuminating her face inside a frosty snowy Gangwon mountain greenhouse at dawn, "
        "clean uncluttered deep winter midnight-blue snow-covered pine sky filling the upper background behind her head, zero sky lettering"
    ),
    "the-click": (
        "dramatic upper-body portrait of a glamorous, charismatic Korean female voice actress in her early forties with glossy swept-back dark hair and fierce piercing eyes, "
        "wearing a chic black turtleneck with studio monitor headphones resting over one ear, poised closely beside a gleaming vintage silver condenser microphone inside a darkened recording booth, "
        "intense crimson recording-light rim glow contrasting velvety deep indigo shadows and faint shimmering golden soundwave particles"
    ),
    "lot-seven": (
        "sleek upper-body portrait of a cool, broodingly handsome Korean bankruptcy examiner in his mid-thirties with neatly parted dark hair and haunted sharp eyes, "
        "wearing a tailored charcoal overcoat over a black turtleneck, holding a luminous translucent crystal data module pulsing with soft ice-blue light, "
        "standing inside a towering glass-walled nocturnal server room filled with rows of glowing cyan-blue light pillars and floating translucent light motes"
    ),
    "by-mouth": (
        "breathtaking upper-body portrait of a charismatic, soulful Korean female pansori vocalist in her early forties with dramatic swept-back dark hair and eyes shining with fierce artistic passion, "
        "wearing a modern sleek black silk hanbok jacket with subtle antique gold embroidery, poised mid-breath with one hand raised gracefully as luminous golden sound ripples and glowing dust motes swirl around her, "
        "behind her in deep mahogany-gold stage shadow a traditional wooden buk drum and vintage glowing brass gramophone horn"
    ),
    "no-crocodile": (
        "playful yet suspenseful upper-body portrait of a spirited, bright-eyed young Korean woman in her mid-twenties with tousled ponytail and wry determined expression, "
        "wearing an olive-green hooded field jacket holding a glowing amber flashlight beam cutting through eerie emerald-tinted midnight mist, "
        "behind her a mysterious foggy rural mountain reservoir shimmering with concentric ripples and two opposing glowing amber gas-station lights reflected on the dark water"
    ),
    "struck-through": (
        "brooding literary-thriller upper-body portrait of a handsome, introspective Korean novelist in his late thirties with slightly messy dark hair, fine wire-rimmed glasses, and intense searching eyes, "
        "wearing a dark charcoal knit turtleneck beside a moonlit study desk where glowing pale sage manuscript pages and a vintage cassette tape catch warm amber desk-lamp light, "
        "silvery moonlight and drifting translucent ink-ash particles against a deep midnight-indigo window"
    ),
    "one-left": (
        "epic emotional upper-body portrait of a dignified weathered Korean bell-keeper in a heavy dark navy winter coat with snow dusting his shoulders and luminous resolute eyes, "
        "standing beneath an ancient snow-covered wooden pavilion holding a warm glowing amber lantern as a monumental antique jade-patina bronze temple bell hangs majestically right behind him, "
        "falling winter snowflakes catching emerald-gold harmonic light against a deep New Year Eve midnight sky"
    ),
    "the-pieces": (
        "refined upper-body portrait of a serene, strong-willed young Korean female ceramic artist in her thirties with dark hair loosely tied up with a wooden pin and intense gentle eyes, "
        "wearing a deep indigo linen artist apron over a warm dark sweater, carefully cradling a glowing celadon teacup delicately mended with radiant molten-gold seams in both hands, "
        "warm crackling kiln-fire amber glow on one side contrasting a snowy moonlit mountain workshop window behind her"
    ),
    "leftover-bytes": (
        "nostalgic luminous upper-body portrait of a warm, likable young Korean retro-game dev and small-town postal clerk with glasses and bright hopeful eyes, "
        "wearing a dark navy postal cardigan over a hoodie, holding up a glowing vintage matte-grey 8-bit game cartridge emitting swirling violet-neon and golden 8-bit light sparkles, "
        "cozy midnight electronics workbench glowing with ultraviolet purple lamp light and starry coastal night window behind"
    ),
    "while-its-warm": (
        "dynamic upper-body portrait of a sharp, determined young Korean tech engineer in his early thirties wearing a sleek dark charcoal bomber jacket over a hoodie, "
        "holding a glowing high-tech metallic AI accelerator circuit board with a bright warm yellow sticky note edge catching amber light, "
        "standing inside a dramatic dimly lit electronics market workshop packed with glowing server racks radiating warm fiery orange-amber heat glow against cool dark steel shadows"
    ),
    "proof-of-life": (
        "tense neo-noir upper-body portrait of a poised, sharp-eyed Korean female financial fraud investigator in her forties with sleek dark hair and intense concentrated gaze, "
        "wearing a refined dark charcoal blazer with a sleek single-ear headset, illuminated by cool cyan-emerald computer screen glow reflecting in her eyes as a faint holographic portrait grid shimmers beside her in the darkened 11th-floor glass office, "
        "deep midnight city skyline bokeh and glowing emerald LED highlights"
    ),
    "all-is-well": (
        "heartwarming suspenseful upper-body portrait of an earnest, kind-eyed young Korean delivery rider in his late twenties wearing a dark padded winter jacket with a scarf and holding his helmet under one arm, "
        "warm golden porchlight illuminating his face as he looks up a steep snowy Seoul hillside alley glowing with festive warm red-amber windows and deep cobalt winter solstice night sky, "
        "soft falling snowflakes sparkling in warm lantern light"
    ),
    "wind-arrived-first": (
        "dramatic action-mystery upper-body portrait of a courageous, striking young Korean female night port operations chief in her early thirties with wind-swept rain-drenched dark hair and fierce piercing eyes, "
        "wearing a sleek dark navy waterproof storm jacket with reflective maritime stripes and gripping a glowing handheld radio near her shoulder, "
        "massive illuminated port cranes and crashing dark typhoon waves glowing with vivid crimson lighthouse beacon light and electric-blue storm clouds behind her"
    ),
    "the-keeper": (
        "sharp suspenseful upper-body portrait of a clever, charismatic young Korean woman IT specialist in her late twenties with sleek dark hair and bright analytical eyes, "
        "wearing a stylish dark charcoal winter parka, holding a worn hand-drawn grid notebook while translucent glowing golden holographic puzzle crates float near her fingertips, "
        "dramatic frosty icy-blue cold-storage warehouse aisles stretching into mist behind her with a vivid radiant yellow crate glowing down the center"
    ),
    "the-restorer": (
        "enchanting sci-fi mystery upper-body portrait of a captivating, melancholic young Korean woman memory restorer in her thirties with soft dark wavy hair and luminous sorrowful eyes, "
        "wearing a classic dark olive-charcoal coat over a dark artisan vest, holding up a tiny glowing translucent crystal memory chip pulsing with one vivid crimson spark between her fingers, "
        "rain-beaded antique market alley window glowing with warm amber shop light and sapphire midnight rain bokeh behind her"
    ),
    "the-second-lion": (
        "pure textless digital character illustration without any words or signs anywhere, "
        "thrilling dawn-mystery upper-body portrait of an attractive, courageous young Korean female night zookeeper in her late twenties with tied-back dark hair and wide alert eyes, "
        "wearing a dark padded zoo jacket with a subtle reflective safety vest and shining a crisp bright flashlight beam forward through pale violet-indigo dawn mist, "
        "an open wrought-iron zoo gate and misty dark pine canopy filling the clean uncluttered upper background with two faint mesmerizing golden lion eyes gleaming subtly in the distant fog"
    ),
    "two-shovels": (
        "pure textless digital character illustration without any words or letters anywhere, "
        "haunting winter-mystery upper-body portrait of an intelligent, poised young Korean female museum curator in her thirties with dark hair tucked into a warm charcoal wool coat and scarf, "
        "standing on a silent snow-blanketed Korean mountain pass at deep cerulean twilight, snowflakes catching the warm distant amber glow of snowplow headlights curving around frosty pine trees behind her, "
        "tall dark snowy pine boughs and clean uncluttered starry twilight sky behind her head"
    ),
    "midnight-velvet-atelier": (
        "alluring, sumptuous upper-body portrait of a gorgeous sophisticated Korean woman master tailor in her mid-thirties with glossy dark wavy hair loosely pinned and captivating dark eyes, "
        "wearing a sleek off-shoulder midnight-black velvet dress with a gleaming gold measuring tape draped gracefully around her neck and holding a luminous golden sewing needle, "
        "framed inside a luxurious candlelit midnight tailoring atelier draped in deep crimson velvet curtains, glowing amber perfume bottles, and soft rain-streaked French window bokeh behind her"
    ),
    "the-collar": (
        "pure textless digital character illustration without any words anywhere, "
        "dramatic upper-body portrait of a sharp, stylish young Korean female short-drama producer in her early thirties with sleek dark hair and conflicted intense eyes wearing a structured burgundy blazer, "
        "standing in a moody neon-lit Seoul media studio beside a warm glowing smartphone screen while the poised silhouette of a dignified silver-haired Korean actress holding a delicate child crayon drawing appears softly in golden backlight behind her, "
        "crimson studio rim light contrasting deep twilight indigo office glass"
    ),
    "one-line": (
        "pure textless digital character illustration without any words anywhere, "
        "evocative upper-body portrait of an earnest, passionate young Korean indie game developer in his late twenties with tousled dark hair and glowing reflective eyes wearing a dark navy jacket with studio headphones around his neck, "
        "standing inside a moody retro Euljiro loft studio bathed in vivid magenta-cyan flickering neon tube light and warm amber desk glow, "
        "delicate luminous soundwave sparks rising from a single glowing neon filament tube in the atmospheric midnight room behind him"
    ),
    "handmark": (
        "pure textless digital character illustration without any words anywhere, "
        "intense noir-mystery upper-body portrait of a poised, sharp-eyed Korean female literary authenticity examiner in her mid-thirties with neat dark hair and focused gaze wearing a dark wool coat over a turtleneck, "
        "holding a glowing manuscript page up toward warm amber inspection light to examine subtle indented fountain-pen pressure marks while shelves of vintage cassette tapes glow softly in deep midnight-blue basement shadows behind her"
    ),
    "normal-range": (
        "pure textless digital character illustration without any words anywhere, "
        "cinematic disaster-mystery upper-body portrait of a resolute, commanding Korean female dam operations chief in her fifties with rain-dampened short dark hair and steely calm eyes wearing a dark navy waterproof work parka, "
        "standing inside a dramatic storm-lit concrete hydroelectric dam control gallery overlooking torrential rain-lashed dark floodwaters and glowing emerald control-room monitors reflecting green-cyan light across her determined face"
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
    wf["10"]["inputs"]["filename_prefix"] = "novel_cover_kp_zimage"
    return wf


def build_sdxl_wf(prompt: str, seed: int, upscale_model: str, negative_extra: str = "") -> dict:
    wf = json.loads((WORKFLOW_DIR / "cover_sdxl_animagine_upscale.json").read_text(encoding="utf-8"))
    wf["2"]["inputs"]["text"] = prompt
    wf["3"]["inputs"]["text"] = f"{negative_extra}, {SDXL_NEGATIVE}" if negative_extra else SDXL_NEGATIVE
    wf["5"]["inputs"]["seed"] = seed
    wf["7"]["inputs"]["model_name"] = upscale_model
    wf["8"]["inputs"]["seed"] = seed + 1
    wf["9"]["inputs"]["filename_prefix"] = "novel_cover_kp_sdxl"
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
    ap.add_argument("--skip", help="Comma-separated work IDs to skip")
    ap.add_argument("--force", action="store_true", help="Regenerate even if cached")
    ap.add_argument("--sheet-only", action="store_true", help="Only rebuild contact sheet")
    ap.add_argument("--seed-offset", type=int, default=0, help="Add offset to deterministic seeds for rerolls")
    args = ap.parse_args()

    catalog = json.loads((ROOT / "src" / "lib" / "catalog.json").read_text(encoding="utf-8"))
    published_novels = [w for w in catalog if w.get("published") is not False and w.get("kind") == "소설"]

    only_set = set(x.strip() for x in args.only.split(",")) if args.only else None
    skip_set = set(x.strip() for x in args.skip.split(",")) if args.skip else set()
    targets = [w for w in published_novels if (only_set is None or w["id"] in only_set) and w["id"] not in skip_set]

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
        base_prompt = ZIMAGE_PROMPTS[nid]
        full_prompt = ZIMAGE_KAKAOPAGE_WRAPPER.format(p=base_prompt)
        seed = random.Random(f"kakaopage-v3-{nid}").randint(1, 2**31 - 1) + args.seed_offset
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
            raw_bytes = run_prompt_wf(build_sdxl_wf(spec["prompt"], seed, spec["upscale_model"], spec.get("negative_extra", "")))
            dest.write_bytes(raw_bytes)
            print(f"[SDXL    {i:02d}/{len(todo_s):02d}] {nid:28s} {time.time()-t0:5.1f}s  {len(raw_bytes)//1024} KB", flush=True)
        free_memory()

    make_contact_sheet(published_novels, RAW_DIR, SHEET_PATH)
    print("ALL DONE!", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
