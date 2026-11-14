"""Per-image MAE / max / pixels off by more than 4 levels between two capture
directories of scripts/glass-static.mjs (same file names), over the whole frame
and over the glass (boxes.json, 14 pt past the shapes). PNGs with an embedded
ICC profile (real Chrome on a P3 display) are converted to sRGB first.

  uv run --with numpy --with pillow scripts/static_diff.py BEFORE_DIR AFTER_DIR [--heat OUT_DIR]

--heat writes a 4x-amplified |difference| image per case.
"""
import io
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageCms

SRGB = ImageCms.createProfile("sRGB")


def load(path: Path) -> np.ndarray:
    image = Image.open(path)
    icc = image.info.get("icc_profile")
    if icc:
        source = ImageCms.ImageCmsProfile(io.BytesIO(icc))
        image = ImageCms.profileToProfile(image.convert("RGB"), source, SRGB, renderingIntent=ImageCms.Intent.RELATIVE_COLORIMETRIC)
    return np.asarray(image.convert("RGB"), dtype=np.int16)


args = sys.argv[1:]
heat = Path(args[args.index("--heat") + 1]) if "--heat" in args else None
before, after = (Path(a) for a in args[:2])
if heat:
    heat.mkdir(parents=True, exist_ok=True)
boxes = json.loads((after / "boxes.json").read_text()) if (after / "boxes.json").exists() else {}
print(f"{'case':24} {'MAE':>7} {'max':>5} {'>4':>8} {'glass MAE':>10}")
for path in sorted(before.glob("*.png")):
    other = after / path.name
    if not other.exists():
        continue
    a, b = load(path), load(other)
    diff = np.abs(a - b)
    glass = ""
    if path.stem in boxes:
        box = boxes[path.stem]
        scale = a.shape[1] / (box[4] if len(box) > 4 else 402)
        x0, y0, x1, y1 = (round(v * scale) for v in box[:4])
        glass = f"{diff[y0:y1, x0:x1].mean():10.3f}"
    print(f"{path.stem:24} {diff.mean():7.3f} {diff.max():5d} {int((diff.max(axis=2) > 4).sum()):8d} {glass}")
    if heat:
        Image.fromarray(np.clip(diff * 4, 0, 255).astype(np.uint8)).save(heat / path.name)
