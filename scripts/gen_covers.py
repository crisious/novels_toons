"""ComfyUI(Z-Image Turbo)로 작품 표지를 그려 public/covers/<작품id>.jpg 로 저장한다.

사용: ComfyUI를 켜 둔 상태에서  python scripts/gen_covers.py [--only 아이디앞부분] [--force]
그림 설명은 scripts/cover-prompts.json 에 있다. 이미 있는 표지는 --force 없이는 건너뛴다.
"""
import io, json, os, sys, time, random, urllib.request, urllib.parse
from PIL import Image

HOST = os.environ.get("COMFY_URL", "http://127.0.0.1:8188")
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "public", "covers")
W, H = 832, 1248  # 2:3


def workflow(prompt, seed):
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": "z_image_turbo_bf16.safetensors", "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": "qwen_3_4b.safetensors", "type": "lumina2"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": "ae.safetensors"}},
        "4": {"class_type": "ModelSamplingAuraFlow", "inputs": {"model": ["1", 0], "shift": 3}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"clip": ["2", 0], "text": prompt}},
        "6": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["5", 0]}},
        "7": {"class_type": "EmptySD3LatentImage", "inputs": {"width": W, "height": H, "batch_size": 1}},
        "8": {"class_type": "KSampler", "inputs": {"model": ["4", 0], "positive": ["5", 0], "negative": ["6", 0], "latent_image": ["7", 0],
              "seed": seed, "steps": 8, "cfg": 1, "sampler_name": "res_multistep", "scheduler": "simple", "denoise": 1}},
        "9": {"class_type": "VAEDecode", "inputs": {"samples": ["8", 0], "vae": ["3", 0]}},
        "10": {"class_type": "SaveImage", "inputs": {"images": ["9", 0], "filename_prefix": "novel_cover"}},
    }


def call(path, data=None):
    req = urllib.request.Request(HOST + path, data=json.dumps(data).encode() if data else None,
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read()


def make(prompt, seed):
    pid = json.loads(call("/prompt", {"prompt": workflow(prompt, seed)}))["prompt_id"]
    for _ in range(600):
        hist = json.loads(call(f"/history/{pid}"))
        if pid in hist:
            st = hist[pid].get("status", {})
            if st.get("status_str") == "error":
                raise RuntimeError(json.dumps(st)[:500])
            for node in hist[pid]["outputs"].values():
                for im in node.get("images", []):
                    q = urllib.parse.urlencode({"filename": im["filename"], "subfolder": im["subfolder"], "type": im["type"]})
                    return Image.open(io.BytesIO(call(f"/view?{q}")))
        time.sleep(1)
    raise TimeoutError("ComfyUI가 응답하지 않아요")


def main():
    cfg = json.load(open(os.path.join(HERE, "cover-prompts.json"), encoding="utf-8"))
    only = sys.argv[sys.argv.index("--only") + 1] if "--only" in sys.argv else None
    force = "--force" in sys.argv
    os.makedirs(OUT, exist_ok=True)
    for nid, p in cfg["covers"].items():
        if only and not nid.startswith(only) and not nid.endswith(only):
            continue
        dest = os.path.join(OUT, f"{nid}.jpg")
        if os.path.exists(dest) and not force:
            continue
        seed = random.Random(nid).randint(1, 2**31)
        t = time.time()
        img = make(cfg["style"].format(p=p), seed).convert("RGB").resize((600, 900), Image.LANCZOS)
        img.save(dest, "JPEG", quality=84, optimize=True, progressive=True)
        print(f"{nid[-4:]}  {time.time() - t:4.1f}s  {os.path.getsize(dest) // 1024} KB", flush=True)


if __name__ == "__main__":
    main()
