"""Writes the research navigation or list fixture's still cases as JSON for nav-shots.mjs, without touching the research repo.

  python3 scripts/nav-cases.py RESEARCH_REPO navigation|list OUT.json
"""
import json
import sys
from pathlib import Path

research, kind, out = Path(sys.argv[1]), sys.argv[2], sys.argv[3]
tools = research / "tools" / kind
sys.path.insert(0, str(tools))
source = (tools / "cases.py").read_text()
if kind == "navigation":
    source = source[: source.rindex("main()")]
scope = {"__file__": str(tools / "cases.py"), "__name__": "cases"}
exec(compile(source, str(tools / "cases.py"), "exec"), scope)
if kind == "navigation":
    result = scope["cases"]()
else:
    result = [c for device in scope["DEVICES"] for c in scope["cases"](device)]
Path(out).write_text(json.dumps(result))
print(len(result), "cases")
