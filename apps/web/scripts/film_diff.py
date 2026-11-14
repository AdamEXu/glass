"""Frame-by-frame difference between two films of scripts/tabbar-film.mjs (same frame names): per frame MAE, max and pixels
off by more than 4 levels, then the worst frame. PNGs with an embedded ICC profile are converted to sRGB first.

  uv run --with numpy --with pillow scripts/film_diff.py A_DIR B_DIR
"""
import io
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageCms

SRGB = ImageCms.createProfile("sRGB")


def load(path: Path) -> np.ndarray:
    image = Image.open(path)
    icc = image.info.get("icc_profile")
    if icc:
        image = ImageCms.profileToProfile(image.convert("RGB"), ImageCms.ImageCmsProfile(io.BytesIO(icc)), SRGB)
    return np.asarray(image.convert("RGB"), dtype=np.int16)


a, b = (Path(p) for p in sys.argv[1:3])
rows = []
for path in sorted(a.glob("*.png")):
    other = b / path.name
    if not other.exists():
        continue
    d = np.abs(load(path) - load(other)).max(axis=2)
    rows.append((path.stem, d.mean(), int(d.max()), int((d > 4).sum())))
identical = sum(1 for r in rows if r[2] == 0)
print(f"{len(rows)} frames, {identical} identical, {sum(1 for r in rows if r[3] == 0)} with no pixel off by more than 4")
for name, mae, top, over in rows:
    if over:
        print(f"  {name} MAE {mae:.3f} max {top} >4 {over}")
worst = max(rows, key=lambda r: r[1])
print(f"worst {worst[0]} MAE {worst[1]:.3f} max {worst[2]} >4 {worst[3]}")

trace_a, trace_b = a / "trace.json", b / "trace.json"
if trace_a.exists() and trace_b.exists():
    import json

    ta, tb = json.loads(trace_a.read_text()), json.loads(trace_b.read_text())
    differing = [i for i, (x, y) in enumerate(zip(ta, tb)) if x != y]
    print(f"trace: {len(ta)} vs {len(tb)} frames, {len(differing)} differ" + (f" (first {differing[0]})" if differing else ""))
    if differing:
        i = differing[0]
        for x, y in zip(ta[i], tb[i]):
            if x != y:
                print("  A", x[:300])
                print("  B", y[:300])
                break
        if len(ta[i]) != len(tb[i]):
            print(f"  element counts {len(ta[i])} vs {len(tb[i])}")
