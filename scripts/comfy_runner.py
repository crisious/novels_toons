#!/usr/bin/env python3
"""Reusable CLI runner for local ComfyUI webtoon & web-novel cover workflows.

Examples:
  # Check server health, models, and required custom nodes
  python3 scripts/comfy_runner.py --health

  # Generate a 2:3 web novel cover with Z-Image Turbo (fast, atmospheric/semi-realistic)
  python3 scripts/comfy_runner.py \
    --workflow cover_z_image_turbo \
    --prompt "full-bleed vertical digital painting, ..." \
    --out public/covers/my-novel.jpg --resize 600x900

  # Generate a 2D anime web novel cover with Animagine XL 4.0 + UltimateSDUpscale
  python3 scripts/comfy_runner.py \
    --workflow cover_sdxl_animagine_upscale \
    --prompt "1girl, solo, fantasy duchess, ..." \
    --out public/covers/my-rofan.jpg --resize 600x900

  # Generate a 3:4 webtoon panel with Animagine XL 4.0 + FaceDetailer
  python3 scripts/comfy_runner.py \
    --workflow webtoon_panel_sdxl_detailer \
    --prompt "1girl, solo, korean webtoon panel, ..." \
    --out scripts/.cache/toons/demo/ep01_01.png

  # Generate a pose/lineart-controlled webtoon panel with ControlNet Union SDXL
  python3 scripts/comfy_runner.py \
    --workflow webtoon_panel_sdxl_controlnet \
    --input-image /path/to/sketch.png \
    --preprocessor DWPreprocessor \
    --control-type openpose \
    --strength 0.8 \
    --prompt "1girl, solo, dynamic pose, korean webtoon panel, ..." \
    --out /tmp/panel_pose.png
"""
from __future__ import annotations

import argparse
import io
import json
import mimetypes
import os
import random
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

HOST = os.environ.get("COMFY_URL", "http://127.0.0.1:8188").rstrip("/")
WORKFLOW_DIR = Path(__file__).resolve().parent / "comfy_workflows"

REQUIRED_NODES = [
    "UNETLoader",
    "CheckpointLoaderSimple",
    "ControlNetLoader",
    "SetUnionControlNetType",
    "ControlNetApplyAdvanced",
    "DWPreprocessor",
    "AnimeLineArtPreprocessor",
    "AIO_Preprocessor",
    "UltimateSDUpscale",
    "UltralyticsDetectorProvider",
    "FaceDetailer",
    "ImageResize+",
    "Power Lora Loader (rgthree)",
    "RMBG",
]


def http_json(path: str, payload: dict | None = None, timeout: int = 60) -> dict | list:
    data = json.dumps(payload).encode("utf-8") if payload is not None else None
    headers = {"Content-Type": "application/json"} if payload is not None else {}
    req = urllib.request.Request(f"{HOST}{path}", data=data, headers=headers)
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def http_bytes(path: str, timeout: int = 120) -> bytes:
    with urllib.request.urlopen(f"{HOST}{path}", timeout=timeout) as resp:
        return resp.read()


def upload_image(local_path: Path) -> str:
    boundary = f"----ComfyRunner{uuid.uuid4().hex}"
    mime = mimetypes.guess_type(local_path.name)[0] or "image/png"
    file_bytes = local_path.read_bytes()
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="image"; filename="{local_path.name}"\r\n'
        f"Content-Type: {mime}\r\n\r\n"
    ).encode("utf-8") + file_bytes + (
        f"\r\n--{boundary}\r\n"
        f'Content-Disposition: form-data; name="overwrite"\r\n\r\ntrue\r\n'
        f"--{boundary}--\r\n"
    ).encode("utf-8")
    req = urllib.request.Request(
        f"{HOST}/upload/image",
        data=body,
        headers={"Content-Type": f"multipart/form-data; boundary={boundary}"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=60) as resp:
        info = json.loads(resp.read().decode("utf-8"))
    sub = info.get("subfolder")
    return f"{sub}/{info['name']}" if sub else info["name"]


def health_check() -> int:
    stats = http_json("/system_stats")
    sys_info = stats.get("system", {})
    print(f"ComfyUI {sys_info.get('comfyui_version')} | Python {sys_info.get('python_version', '').split()[0]} | PyTorch {sys_info.get('pytorch_version')}")
    for dev in stats.get("devices", []):
        print(f"Device: {dev.get('name')} ({dev.get('type')}) | VRAM free: {dev.get('vram_free', 0) / (1024**3):.1f} / {dev.get('vram_total', 0) / (1024**3):.1f} GiB")

    print("\nInstalled models:")
    for cat in ("checkpoints", "diffusion_models", "text_encoders", "vae", "controlnet", "upscale_models"):
        models = http_json(f"/models/{cat}")
        print(f"  {cat}: {models}")

    obj = http_json("/object_info")
    missing = [n for n in REQUIRED_NODES if n not in obj]
    det_models = (
        obj.get("UltralyticsDetectorProvider", {})
        .get("input", {})
        .get("required", {})
        .get("model_name", [[]])[0]
    )
    print(f"  ultralytics: {det_models}")
    print(f"\nLoaded node classes: {len(obj)} | Missing required nodes: {missing}")
    print(f"Available workflow templates: {[p.stem for p in sorted(WORKFLOW_DIR.glob('*.json'))]}")
    return 0 if not missing else 1


def load_workflow(name_or_path: str) -> dict:
    p = Path(name_or_path)
    if not p.exists():
        p = WORKFLOW_DIR / (name_or_path if name_or_path.endswith(".json") else f"{name_or_path}.json")
    if not p.exists():
        raise FileNotFoundError(f"Workflow template not found: {name_or_path}")
    return json.loads(p.read_text(encoding="utf-8"))


def apply_overrides(wf: dict, args: argparse.Namespace, uploaded_image: str | None) -> dict:
    seed = args.seed if args.seed is not None else random.randint(1, 2**31 - 1)

    # Identify positive / negative CLIPTextEncode node IDs by tracing KSampler connections.
    pos_ids: set[str] = set()
    neg_ids: set[str] = set()
    for node in wf.values():
        ct = node.get("class_type")
        inp = node.get("inputs", {})
        if ct in ("KSampler", "ControlNetApplyAdvanced"):
            if isinstance(inp.get("positive"), list):
                pos_ids.add(str(inp["positive"][0]))
            if isinstance(inp.get("negative"), list):
                neg_ids.add(str(inp["negative"][0]))

    for nid, node in wf.items():
        ct = node.get("class_type")
        inp = node.get("inputs", {})

        if ct == "CLIPTextEncode":
            if args.prompt and (nid in pos_ids or (not pos_ids and nid == "2")):
                inp["text"] = args.prompt
            elif args.negative and nid in neg_ids:
                inp["text"] = args.negative
        elif ct in ("EmptyLatentImage", "EmptySD3LatentImage"):
            if args.width:
                inp["width"] = args.width
            if args.height:
                inp["height"] = args.height
        elif ct == "KSampler":
            inp["seed"] = seed
            if args.steps is not None:
                inp["steps"] = args.steps
            if args.cfg is not None:
                inp["cfg"] = args.cfg
        elif ct in ("FaceDetailer", "UltimateSDUpscale"):
            inp["seed"] = seed + 1
            if args.upscale_by is not None and ct == "UltimateSDUpscale":
                inp["upscale_by"] = args.upscale_by
        elif ct == "UpscaleModelLoader" and args.upscale_model:
            inp["model_name"] = args.upscale_model
        elif ct == "LoadImage" and uploaded_image:
            inp["image"] = uploaded_image
        elif ct == "AIO_Preprocessor" and args.preprocessor:
            inp["preprocessor"] = args.preprocessor
        elif ct == "SetUnionControlNetType" and args.control_type:
            inp["type"] = args.control_type
        elif ct == "ControlNetApplyAdvanced" and args.strength is not None:
            inp["strength"] = args.strength
        elif ct == "RMBG" and args.rmbg_model:
            inp["model"] = args.rmbg_model
        elif ct == "SaveImage" and args.prefix:
            inp["filename_prefix"] = args.prefix

    return wf


def run_workflow(wf: dict, timeout_s: int = 600) -> list[dict]:
    t0 = time.time()
    resp = http_json("/prompt", {"prompt": wf})
    pid = resp["prompt_id"]
    print(f"Queued prompt_id={pid}", flush=True)

    deadline = t0 + timeout_s
    while time.time() < deadline:
        hist = http_json(f"/history/{pid}")
        if pid in hist:
            entry = hist[pid]
            st = entry.get("status", {})
            if st.get("status_str") == "error":
                raise RuntimeError(f"ComfyUI execution failed: {json.dumps(st, ensure_ascii=False)[:1200]}")
            images = []
            for out in entry.get("outputs", {}).values():
                images.extend(out.get("images", []))
            print(f"Completed in {time.time() - t0:.1f}s ({len(images)} image(s))", flush=True)
            return images
        time.sleep(1.5)
    raise TimeoutError(f"Timed out waiting for ComfyUI prompt {pid}")


def save_output(im_meta: dict, out_path: Path, resize: str | None, jpeg_quality: int) -> None:
    q = urllib.parse.urlencode(
        {"filename": im_meta["filename"], "subfolder": im_meta.get("subfolder", ""), "type": im_meta.get("type", "output")}
    )
    raw = http_bytes(f"/view?{q}")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    ext = out_path.suffix.lower()

    if resize or ext in (".jpg", ".jpeg", ".webp"):
        from PIL import Image

        img = Image.open(io.BytesIO(raw))
        if resize:
            w, h = (int(x) for x in resize.lower().split("x"))
            img = img.resize((w, h), Image.LANCZOS)
        if ext in (".jpg", ".jpeg"):
            img.convert("RGB").save(out_path, "JPEG", quality=jpeg_quality, optimize=True, progressive=True)
        elif ext == ".webp":
            img.save(out_path, "WEBP", quality=jpeg_quality)
        else:
            img.save(out_path)
    else:
        out_path.write_bytes(raw)
    print(f"Saved: {out_path} ({out_path.stat().st_size // 1024} KB)", flush=True)


def parse_args() -> argparse.Namespace:
    ap = argparse.ArgumentParser(description="Run local ComfyUI webtoon & web novel cover workflows.")
    ap.add_argument("--health", action="store_true", help="Inspect server status, models, and custom nodes.")
    ap.add_argument("--workflow", help="Workflow template name in scripts/comfy_workflows/ or JSON path.")
    ap.add_argument("--prompt", help="Positive prompt text override.")
    ap.add_argument("--negative", help="Negative prompt text override.")
    ap.add_argument("--seed", type=int, help="Random seed override.")
    ap.add_argument("--width", type=int, help="Output latent width override.")
    ap.add_argument("--height", type=int, help="Output latent height override.")
    ap.add_argument("--steps", type=int, help="KSampler step count override.")
    ap.add_argument("--cfg", type=float, help="KSampler CFG scale override.")
    ap.add_argument("--input-image", help="Local image to upload to ComfyUI input/ for LoadImage.")
    ap.add_argument("--preprocessor", help="AIO_Preprocessor name (e.g. DWPreprocessor, AnimeLineArtPreprocessor, DepthAnythingV2Preprocessor, CannyEdgePreprocessor).")
    ap.add_argument("--control-type", help="SetUnionControlNetType option (openpose, depth, canny/lineart/anime_lineart/mlsd, tile, auto).")
    ap.add_argument("--strength", type=float, help="ControlNetApplyAdvanced strength (0.0-2.0).")
    ap.add_argument("--upscale-model", help="UpscaleModelLoader filename (4x-UltraSharp.pth or 4x-AnimeSharp.pth).")
    ap.add_argument("--upscale-by", type=float, help="UltimateSDUpscale scale factor.")
    ap.add_argument("--rmbg-model", help="RMBG model (INSPYRENET, RMBG-2.0, BEN2).")
    ap.add_argument("--prefix", help="SaveImage filename_prefix override.")
    ap.add_argument("--out", help="Local path to save the first generated image.")
    ap.add_argument("--resize", help="Optional final resize WxH (e.g. 600x900 for covers, 720x960 for panels).")
    ap.add_argument("--quality", type=int, default=84, help="JPEG/WebP quality (default: 84).")
    ap.add_argument("--timeout", type=int, default=600, help="Execution timeout in seconds.")
    return ap.parse_args()


def main() -> int:
    args = parse_args()
    if args.health:
        return health_check()
    if not args.workflow:
        print("Specify --health or --workflow <template>. Run with --help for usage.", file=sys.stderr)
        return 2

    uploaded = upload_image(Path(args.input_image)) if args.input_image else None
    wf = apply_overrides(load_workflow(args.workflow), args, uploaded)
    images = run_workflow(wf, timeout_s=args.timeout)
    if not images:
        print("Warning: workflow produced no output images.", file=sys.stderr)
        return 1
    if args.out:
        save_output(images[0], Path(args.out), args.resize, args.quality)
    else:
        for im in images:
            print("ComfyUI output:", json.dumps(im, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
