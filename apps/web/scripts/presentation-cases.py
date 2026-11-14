"""Writes the research presentation fixture's still cases (phone and pad, light and dark) as JSON for presentation-shots.mjs.

  python3 scripts/presentation-cases.py RESEARCH_REPO OUT.json [--material]
"""
import json
import sys
from pathlib import Path

research, out = Path(sys.argv[1]), sys.argv[2]
sys.path.insert(0, str(research / "tools/presentation"))
import cases as research_cases  # noqa: E402

result = []
for device in ("phone", "pad"):
    for case in research_cases.cases(device):
        if "-mat-" in case["name"] and "--material" not in sys.argv:
            continue
        result.append(case)
Path(out).write_text(json.dumps(result))
print(len(result), "cases")
