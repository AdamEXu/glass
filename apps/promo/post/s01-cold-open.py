# /// script
# requires-python = ">=3.10"
# dependencies = ["numpy", "opencv-python-headless"]
# ///
"""S01 push-in: 1.00 to 1.04 across the shot on the DPR 3 capture, then down to 3840x2160 ProRes 422 HQ.

    uv run apps/promo/post/s01-cold-open.py [--src DIR] [--out FILE] [--frames N]

Reads DIR/frames/NNNN.png (5760x3240, render.mjs --from 40 --frames): film frame n is scene frame n + 40. Each frame is warped at capture size (an upsample of at most 4%,
so Lanczos needs no antialiasing), then ffmpeg's Lanczos takes it down 1.5x, where the kernel does widen.
"""

import argparse
import subprocess
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
FFMPEG = "/opt/homebrew/bin/ffmpeg" if Path("/opt/homebrew/bin/ffmpeg").exists() else "ffmpeg"
PUSH = 1.04
ANCHOR = (0.42, 0.66)
OUT_W, OUT_H = 3840, 2160


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--src", default=str(ROOT / "out" / "s01-cold-open"))
    parser.add_argument("--out", default=None)
    parser.add_argument("--frames", type=int, default=240)
    parser.add_argument("--first", type=int, default=40)
    args = parser.parse_args()
    src = Path(args.src)
    out = Path(args.out) if args.out else src / "final.mov"

    first = cv2.imread(str(src / "frames" / f"{args.first:04d}.png"), cv2.IMREAD_COLOR)
    if first is None:
        raise SystemExit(f"no frames in {src / 'frames'}")
    h, w = first.shape[:2]
    bt709 = ["-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-color_range", "tv"]
    ffmpeg = subprocess.Popen(
        [FFMPEG, "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr48le", "-s", f"{w}x{h}", "-framerate", "60", "-i", "-",
         "-vf", f"scale={OUT_W}:{OUT_H}:flags=lanczos+accurate_rnd+full_chroma_int:out_color_matrix=bt709:out_range=tv,format=yuv422p10le,setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709:range=tv",
         "-c:v", "prores_ks", "-profile:v", "3", "-vendor", "apl0", *bt709, str(out)],
        stdin=subprocess.PIPE,
    )
    assert ffmpeg.stdin
    last = args.frames - 1
    for n in range(args.frames):
        img = first if n == 0 else cv2.imread(str(src / "frames" / f"{n + args.first:04d}.png"), cv2.IMREAD_COLOR)
        if img is None or img.shape[:2] != (h, w):
            raise SystemExit(f"frame {n} missing or the wrong size")
        s = PUSH ** (n / last)
        x0 = ANCHOR[0] * w * (1 - 1 / s)
        y0 = ANCHOR[1] * h * (1 - 1 / s)
        deep = img.astype(np.uint16) * 257
        if n:
            m = np.array([[1 / s, 0, x0], [0, 1 / s, y0]], dtype=np.float64)
            deep = cv2.warpAffine(deep, m, (w, h), flags=cv2.INTER_LANCZOS4 | cv2.WARP_INVERSE_MAP, borderMode=cv2.BORDER_REPLICATE)
        ffmpeg.stdin.write(deep.tobytes())
        if n % 30 == 0:
            print(f"frame {n}/{last}  scale {s:.4f}", flush=True)
    ffmpeg.stdin.close()
    if ffmpeg.wait() != 0:
        raise SystemExit("ffmpeg failed")
    print(out)


if __name__ == "__main__":
    main()
