# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "pillow"]
# ///
"""S08 post camera on the 5760x3240 capture (1920x1080 pt at 3x), with the caption and super, to 3840x2160 ProRes 422 HQ.

    uv run apps/promo/post/s08-duo-fold/camera.py [--src DIR] [--out FILE] [--clean]

Reads DIR/frames/NNNN.png and DIR/trace.json (render.mjs --frames --trace ".duo, .duo__rig"). The fold's progress comes from
the rig's translate in the trace. The rect is 1440x810 pt while closed, widens to 1760x990 with fold progress, then drifts to
1800x1012.5 by the last frame. --clean leaves out the caption and super (the stills from overlays.mjs).
"""

import argparse
import json
import math
import re
import subprocess
from pathlib import Path

import numpy as np
from PIL import Image

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent.parent
FFMPEG = "/opt/homebrew/bin/ffmpeg" if Path("/opt/homebrew/bin/ffmpeg").exists() else "ffmpeg"
OUT_W, OUT_H = 3840, 2160
SCALE = 3
CLOSED_W, OPEN_W, END_W = 1440, 1760, 1800
SUPER_FROM = 180


def progress_from_trace(path: Path) -> list[float]:
    xs = []
    for entry in json.loads(path.read_text()):
        rig = next(e for e in entry["els"] if "duo__rig" in e)
        xs.append(float(re.search(r"translate\(([-\d.]+)px", rig).group(1)))
    closed, opened = xs[0], xs[-1]
    return [min(1.0, max(0.0, (x - closed) / (opened - closed))) for x in xs]


def camera(n: int, p: float, landed: int, last: int) -> tuple[float, float, float]:
    if n <= landed:
        width = CLOSED_W + (OPEN_W - CLOSED_W) * p
    else:
        t = (n - landed) / (last - landed)
        width = OPEN_W + (END_W - OPEN_W) * (1 - math.cos(math.pi * t)) / 2
    return 960 + 0.5 * p, 540 + 0.5 * p, width


def load_rgba(path: Path) -> tuple[np.ndarray, np.ndarray]:
    rgba = np.asarray(Image.open(path).convert("RGBA"), dtype=np.float32) / 255
    return rgba[..., :3], rgba[..., 3:]


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--src", default=str(ROOT / "out" / "s08-duo-fold"))
    parser.add_argument("--out", default=None)
    parser.add_argument("--clean", action="store_true")
    args = parser.parse_args()
    src = Path(args.src)
    out = Path(args.out) if args.out else src / ("final-clean.mov" if args.clean else "final.mov")

    progress = progress_from_trace(src / "trace.json")
    last = len(progress) - 1
    landed = next(n for n, p in enumerate(progress) if p >= 1.0)
    overlays = None if args.clean else (load_rgba(src / "caption.png"), load_rgba(src / "super.png"))

    bt709 = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"]
    ffmpeg = subprocess.Popen(
        [FFMPEG, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb48le", "-s", f"{OUT_W}x{OUT_H}", "-framerate", "60", "-i", "-",
         "-vf", "scale=out_color_matrix=bt709:out_range=tv,format=yuv422p10le",
         "-c:v", "prores_ks", "-profile:v", "3", "-vendor", "apl0", *bt709, str(out)],
        stdin=subprocess.PIPE,
    )
    assert ffmpeg.stdin
    rects = []
    for n, p in enumerate(progress):
        img = Image.open(src / "frames" / f"{n:04d}.png").convert("RGB")
        cx, cy, w = camera(n, p, landed, last)
        h = w * OUT_H / OUT_W
        box = ((cx - w / 2) * SCALE, (cy - h / 2) * SCALE, (cx + w / 2) * SCALE, (cy + h / 2) * SCALE)
        if box[0] < 0 or box[1] < 0 or box[2] > img.width or box[3] > img.height:
            raise SystemExit(f"frame {n}: rect {box} leaves the capture")
        rects.append({"frame": n, "progress": round(p, 6), "rect_pt": [round(cx - w / 2, 4), round(cy - h / 2, 4), round(w, 4), round(h, 4)]})
        frame = np.stack([np.asarray(Image.fromarray(np.asarray(img.getchannel(c), dtype=np.float32), "F").resize((OUT_W, OUT_H), Image.LANCZOS, box=box)) for c in "RGB"], axis=-1) / 255
        if overlays:
            for i, (color, alpha) in enumerate(overlays):
                if i == 1 and n < SUPER_FROM:
                    continue
                frame = frame * (1 - alpha) + color * alpha
        ffmpeg.stdin.write((np.clip(frame, 0, 1) * 65535 + 0.5).astype("<u2").tobytes())
        if n % 30 == 0:
            print(f"frame {n}/{last}  progress {p:.4f}  rect {w:.1f}x{h:.1f} pt", flush=True)
    ffmpeg.stdin.close()
    if ffmpeg.wait() != 0:
        raise SystemExit("ffmpeg failed")
    (src / "camera.json").write_text(json.dumps(rects, indent=1))
    print(out)


if __name__ == "__main__":
    main()
