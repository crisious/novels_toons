---
name: comfyui-webtoon-cover
description: Generate web novel covers and webtoon episode panels using the local ComfyUI server (http://127.0.0.1:8188) on Apple Silicon MPS. Covers model selection (Z-Image Turbo vs Animagine XL 4.0 SDXL), ControlNet Union pose/lineart guidance, FaceDetailer, UltimateSDUpscale, background cutouts (RMBG), MCP integration, and novels_toons catalog asset export.
---

# ComfyUI Webtoon & Web Novel Cover Production Skill

Use this skill whenever generating, upscaling, refining, or cutting out images for **web novel covers** (`public/covers/<id>.jpg`) or **webtoon episodes** (`public/toons/<id>/epNN/NN.jpg`) in `novels_toons` against the local ComfyUI server (`http://127.0.0.1:8188`).

## 1. Environment & Installed Assets

- **Server**: `http://127.0.0.1:8188` (ComfyUI Desktop on macOS Apple Silicon `mps`, 64GB unified memory)
- **Shared models**: `/Users/youngmini/ComfyUI-Shared/models/`
- **Outputs / Inputs**: `/Users/youngmini/ComfyUI-Shared/output/` and `/Users/youngmini/ComfyUI-Shared/input/`
- **MCP Server (for bots/agents)**: `/Users/youngmini/.local/bin/comfy-mcp-local` (wraps official `comfy-mcp` + `comfy-cli` with `COMFY_LOCAL_URL=http://127.0.0.1:8188`).
  Register on an Orca bot with:
  ```sh
  orca bot tools add "/Users/youngmini/.local/bin/comfy-mcp-local" --name comfy-mcp
  ```

### Model Selection Matrix

| Use Case | Primary Model | Recommended Resolution | Sampler / Steps / CFG |
| :--- | :--- | :--- | :--- |
| **Atmospheric / Semi-realistic / Still-life Web Novel Cover** | `diffusion_models/z_image_turbo_bf16.safetensors` + `text_encoders/qwen_3_4b.safetensors` (`lumina2`) + `vae/ae.safetensors` | `832x1248` (2:3) -> export `600x900` JPG | `res_multistep` / `simple`, 8 steps, CFG 1.0, `ModelSamplingAuraFlow(shift=3)` |
| **2D Anime / Rofan / Light-Novel Cover** | `checkpoints/animagine-xl-4.0-opt.safetensors` | `832x1216` (2:3) -> upscale 1.5x -> export `600x900` JPG | `euler_ancestral` / `normal`, 22–26 steps, CFG 5.0 |
| **Webtoon Episode Panel (3:4)** | `checkpoints/animagine-xl-4.0-opt.safetensors` (or Z-Image Turbo via `scripts/gen_webtoon.py`) | `896x1152` (SDXL) or `768x1024` (Z-Image) -> export `720x960` JPG | `euler_ancestral` / `normal`, 20–24 steps, CFG 5.0 |
| **Pose / Lineart / Depth Control (SDXL)** | `controlnet/controlnet-union-sdxl-promax.safetensors` | Match base SDXL panel size | `SetUnionControlNetType` + `ControlNetApplyAdvanced` (`strength: 0.65–0.85`, `end_percent: 0.85`) |
| **Cover Upscale (Semi-realistic / Painterly)** | `upscale_models/4x-UltraSharp.pth` | `UltimateSDUpscale` (`upscale_by: 1.5`, `denoise: 0.25–0.32`) | 12–16 steps, `tile_width/height: 768` |
| **Webtoon Lineart / Cel-shading Upscale** | `upscale_models/4x-AnimeSharp.pth` | `UltimateSDUpscale` (`upscale_by: 1.5`, `denoise: 0.22–0.30`) | 12–16 steps, `tile_width/height: 768` |
| **Character Face / Hand Repair** | `ultralytics/bbox/face_yolov8m.pt`, `hand_yolov8n.pt` | `FaceDetailer` (`guide_size: 512`, `max_size: 1024`) | `denoise: 0.35–0.45`, 14–18 steps |
| **Background Removal (Cutout / Layering)** | `ComfyUI-RMBG` (`RMBG`: `INSPYRENET`, `RMBG-2.0`, `BEN2`) | `process_res: 1024`, `background: "Alpha"` | Single pass, outputs transparent PNG |

## 2. Existing Project Pipelines (Respect First)

Before creating ad-hoc workflows, check whether the task belongs to the existing batch generators in `novels_toons`:
- **Batch novel covers**: `scripts/cover-prompts.json` + `python3 scripts/gen_covers.py [--only <id>] [--force]` -> writes `public/covers/<id>.jpg` (`600x900`, progressive JPEG quality 84).
- **Batch webtoon episodes + Korean speech bubbles**: `scripts/webtoons/<slug>.json` + `python3 scripts/gen_webtoon.py [--only <slug>] [--letter-only] [--force]` -> caches raw panels in `scripts/.cache/toons/`, renders Korean narration/bubbles with Pillow, writes `public/toons/<id>/epNN/NN.jpg` (`720x960`) and updates `src/lib/toons.json`.
- **Catalog validation**: After updating covers or webtoon panels, always run `npm run validate:catalog`.

## 3. Reusable Workflow Templates & CLI Runner

Templates live in `scripts/comfy_workflows/` and can be executed directly with `scripts/comfy_runner.py` (or passed to `comfy-mcp` `run_workflow`):

1. **Health check**:
   ```sh
   python3 scripts/comfy_runner.py --health
   ```
2. **Fast Z-Image Turbo novel cover**:
   ```sh
   python3 scripts/comfy_runner.py \
     --workflow cover_z_image_turbo \
     --prompt "<english visual prompt, no text, no typography>" \
     --out public/covers/<work-id>.jpg --resize 600x900
   ```
3. **2D Animagine XL 4.0 cover + high-res tiled upscale**:
   ```sh
   python3 scripts/comfy_runner.py \
     --workflow cover_sdxl_animagine_upscale \
     --upscale-model 4x-AnimeSharp.pth \
     --prompt "1girl, solo, <scene>, clean sky at top for title, no text, masterpiece, high score, great score, absurdres" \
     --out public/covers/<work-id>.jpg --resize 600x900
   ```
4. **Webtoon 3:4 panel + automatic FaceDetailer**:
   ```sh
   python3 scripts/comfy_runner.py \
     --workflow webtoon_panel_sdxl_detailer \
     --prompt "1girl, solo, korean webtoon panel, clean lineart, soft cel shading, <character sheet + scene>, no text, no speech bubble, masterpiece, high score, great score, absurdres" \
     --out scripts/.cache/toons/<slug>/ep01_01.png
   ```
5. **ControlNet Union SDXL pose / lineart / depth panel**:
   - Pose (`openpose`): `--preprocessor DWPreprocessor --control-type openpose`
   - Anime sketch / lineart: `--preprocessor AnimeLineArtPreprocessor --control-type canny/lineart/anime_lineart/mlsd`
   - Depth layout: `--preprocessor DepthAnythingV2Preprocessor --control-type depth`
   - Canny edges: `--preprocessor CannyEdgePreprocessor --control-type canny/lineart/anime_lineart/mlsd`
   ```sh
   python3 scripts/comfy_runner.py \
     --workflow webtoon_panel_sdxl_controlnet \
     --input-image /path/to/reference.png \
     --preprocessor DWPreprocessor \
     --control-type openpose \
     --strength 0.75 \
     --prompt "<prompt>" \
     --out /path/to/panel.png
   ```
6. **Transparent character/asset cutout (누끼)**:
   ```sh
   python3 scripts/comfy_runner.py \
     --workflow cutout_rmbg \
     --input-image /path/to/panel.png \
     --rmbg-model INSPYRENET \
     --out /path/to/character_alpha.png
   ```

## 4. Prompting & Apple Silicon MPS Best Practices

- **No baked-in text**: Always include `no text, no title, no typography, no speech bubble` in covers and raw webtoon panels. Add Korean titles/narration/bubbles afterward using Pillow (`scripts/gen_webtoon.py`) or graphic overlays.
- **Character consistency**: Keep a canonical character sheet (`scripts/webtoons/*.json` `"characters"`) and inject the exact same hair, eyes, and outfit description into every panel prompt.
- **Animagine XL 4.0 quality tags**: Put subject count first (`1girl, solo`), style (`korean webtoon panel, clean lineart, soft cel shading`), scene/outfit details, and finish with `masterpiece, high score, great score, absurdres`. Keep CFG around `4.5–5.5`.
- **Memory hygiene on 64GB MPS**: Keep `batch_size: 1`. When switching between Z-Image Turbo (~18GB) and Animagine XL 4.0 + ControlNet (~9GB), call `POST http://127.0.0.1:8188/free` (`{"unload_models": true, "free_memory": true}`) or MCP `free_memory` if memory pressure rises.
