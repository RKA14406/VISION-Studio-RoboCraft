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
# Retain the proven libass styles, without the benchmark company's product or text.
# All filter arguments and drawing commands are fixed. User text enters only validated dialogue.
import textwrap

duration = 1 if kind == "poster" else 5
events = []

def draw(shape, color, depth, animate=False):
    motion = r"\move(0,28,0,-12)" if animate and kind == "reel" else r"\pos(0,0)"
    style = r"{\an7\p1\bord0\shad0\1c&H" + color + "&" + motion + "}"
    events.append(f"Dialogue: {depth},0:00:00.00,0:00:0{duration}.00,Small,,0,0,0,,{style}{shape}")

def caption(key, y, size, columns, style="Main", start="0.00", end=None):
    end = end or f"{duration}.00"
    lines = textwrap.wrap(data[key], width=columns, break_long_words=True, break_on_hyphens=False)
    text = r"\N".join(lines)
    tags = r"{\an5\pos(360," + str(y) + r")\fs" + str(size) + r"\fsp0\q2}"
    events.append(f"Dialogue: 4,0:00:0{start},0:00:0{end},{style},,0,0,0,,{tags}{text}")

# Layered landscape, with the sun moving behind the hills in the short video.
draw("m 46 386 l 674 386 674 866 46 866", "836933", 0)
# Layered vector art stays deterministic and uses the same validated text path.
draw("m 76 420 l 84 420 84 496 76 496", "BEF2DA", 1)
draw("m 93 420 l 98 420 98 470 93 470", "BEF2DA", 1)
draw("m 107 420 l 111 420 111 448 107 448", "BEF2DA", 1)
draw("m 370 555 b 370 398 610 398 610 555 b 610 712 370 712 370 555", "8CE5FF", 1, True)
draw("m 160 532 b 192 493 222 493 251 521 b 268 507 286 510 307 532", "EDEFD6", 1, True)
draw("m 460 585 l 620 585 620 590 460 590 m 490 605 l 644 605 644 610 490 610", "836933", 1)
draw("m 46 520 b 280 480 376 825 674 648 l 674 866 46 866", "9ED6B4", 2)
draw("m 46 784 b 215 690 365 824 674 556 l 674 866 46 866", "59452A", 3)
for x, y, scale in [(130,772,1), (178,769,.67), (526,710,1), (578,680,1.35), (620,635,.78)]:
    w, h = int(24*scale), int(112*scale)
    draw(f"m {x-w} {y} l {x} {y-h} {x+w} {y}", "59452A", 3)
draw("m 46 824 b 220 714 376 900 674 710 l 674 866 46 866", "3D3221", 3)
draw("m 46 56 l 674 56 674 58 46 58 m 46 337 l 674 337 674 339 46 339", "907C50", 1)
draw("m 46 1100 l 674 1100 674 1246 46 1246", "8FF1CE", 0)
title_len = len(data["title"])
caption("title", 196, 110 if title_len <= 7 else 60 if title_len <= 16 else 42, 8 if title_len <= 7 else 16 if title_len <= 16 else 21)
caption("caption", 978, 36, 25)
caption("endCaption", 1173, 30, 29, "Arabic", start="2.50" if kind == "reel" else "0.00")
(output_dir / "caption.ass").write_text(legacy.ASS_HEAD + "\n".join(events) + "\n", encoding="utf-8")
(output_dir / "filters.txt").write_text("drawgrid=w=48:h=48:t=1:c=0x264747@0.28,ass=caption.ass", encoding="utf-8")
