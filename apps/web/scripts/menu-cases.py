"""Jobs for menu-shots.mjs: rest shots of the research menu cases (tools/menu/cases.py, phone and pad, light and dark) and
interaction frames on the virtual clock (open, press-drag, close, submenu, lean, context lift).

  python3 scripts/menu-cases.py /Users/adam/.t3/projects/glass/tools/menu > jobs.json
"""
import json
import sys

sys.path.insert(0, sys.argv[1])
from cases import scenes  # noqa: E402

REST = ["menu-simple", "menu-rich", "menu-sections", "menu-small", "menu-medium", "menu-toggles", "menu-subtitle", "menu-disabled", "menu-long", "menu-wide", "at-bottom", "at-topright", "order-fixed", "picker", "context", "context-preview", "sub1", "sub2", "subpicker"]

jobs = []
for device in ("phone", "pad"):
    all_scenes = scenes(device)
    for scheme in ("light", "dark"):
        for name in REST:
            scene = dict(all_scenes[name], device=device, scheme=scheme, backdrop=all_scenes[name].get("backdrop", "aurora"))
            jobs.append({"name": f"rest-{device}-{scheme}-{name}", "scene": scene})

SRC = {"source": True}
TAP = [[0, SRC, "began"], [60, SRC, "ended"]]


def drag(t0, t1, a, b, step=8):
    out = []
    t = t0
    while t <= t1:
        out.append([t, {"from": a, "to": b, "u": (t - t0) / (t1 - t0)}, "moved"])
        t += step
    return out


def scene(device, scheme, name="menu-simple"):
    s = scenes(device)[name]
    return dict(s, device=device, scheme=scheme, backdrop="aurora")


for device in ("phone", "pad"):
    open_at = 270 if device == "phone" else 120
    for scheme in ("light", "dark"):
        times = [0, 40, 80, 120, 160, 200, 280, 400] if (device, scheme) == ("phone", "light") else [40, 120, 200]
        for t in times:
            jobs.append({"name": f"open-{device}-{scheme}-{t:03d}", "scene": scene(device, scheme), "touches": TAP, "at": open_at + t})
        held = [[0, SRC, "began"]] + drag(700, 760, SRC, {"row": "Share"}) + drag(900, 960, {"row": "Share"}, {"row": "Favorite"})
        for t in [780, 840, 1000, 1100]:
            jobs.append({"name": f"drag-{device}-{scheme}-{t}", "scene": scene(device, scheme), "touches": held, "at": t})
        close = TAP + [[1000, {"row": "Share"}, "began"], [1060, {"row": "Share"}, "ended"]]
        for t in [1100, 1150, 1200, 1300]:
            jobs.append({"name": f"close-{device}-{scheme}-{t}", "scene": scene(device, scheme), "touches": close, "at": t})
        sub = TAP + [[1000, {"row": "More"}, "began"], [1060, {"row": "More"}, "ended"]]
        for t in [1100, 1200, 1500]:
            jobs.append({"name": f"sub-{device}-{scheme}-{t}", "scene": scene(device, scheme, "menu-sub"), "touches": sub, "at": t})
        lean = TAP + [[1000, {"panel": [0.5, 0.5]}, "began"]] + drag(1010, 1200, {"panel": [0.5, 0.5]}, {"panel": [0.5, 0], "dy": -150})
        for t in [1100, 1250, 1500]:
            jobs.append({"name": f"lean-{device}-{scheme}-{t}", "scene": scene(device, scheme), "touches": lean, "at": t})
        ctx = [[0, SRC, "began"]]
        for t in [400, 750, 900, 1200]:
            jobs.append({"name": f"ctx-{device}-{scheme}-{t:04d}", "scene": scene(device, scheme, "context"), "touches": ctx, "at": t})

print(json.dumps(jobs, indent=1))
