"""Fixed Phase 5 rendering adapter. Receives bounded text and an allocated directory."""
import importlib.util
import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
LEGACY = ROOT / "research" / "phase-5.0" / "benchmarks" / "media" / "run.py"

input_path, output_dir, kind = sys.argv[1:]
output_dir = Path(output_dir).resolve()
input_path = Path(input_path).resolve()
assert input_path == output_dir / "input.json" and kind in {"poster", "reel"}
data = json.loads(input_path.read_text(encoding="utf-8"))
assert set(data) == {"title", "caption", "endCaption"}
assert all(1 <= len(value) <= 65 and not any(ord(c) < 32 or c in "{}" or c == chr(92)
           for c in value) for value in data.values())
module = importlib.util.spec_from_file_location("vision_media", LEGACY)
legacy = importlib.util.module_from_spec(module)
module.loader.exec_module(legacy)
legacy.COMMON[1] = ("Main", 360, 159, data["title"])
legacy.ARABIC_ONE, legacy.ARABIC_TWO = data["caption"], data["endCaption"]
legacy.make_ass(output_dir / "caption.ass", 1 if kind == "poster" else 5)
(output_dir / "filters.txt").write_text(legacy.ART + ",ass=caption.ass", encoding="utf-8")
