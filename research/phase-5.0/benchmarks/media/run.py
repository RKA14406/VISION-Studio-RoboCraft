"""Render synthetic bilingual poster and reel with the existing local FFmpeg build."""

import argparse
import json
import math
import platform
import shutil
import statistics
import subprocess
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from time import perf_counter

ARTIFACTS = Path(__file__).resolve().parent
ART = ",".join([
    "drawgrid=w=48:h=48:t=1:c=0x264747@0.28",
    "drawbox=x=39:y=258:w=642:h=700:c=0x426861:t=1",
    "drawbox=x=45:y=264:w=630:h=688:c=0x173d38:t=fill",
    "drawbox=x=105:y=350:w=506:h=524:c=0x24514a:t=fill",
    "drawbox=x=225:y=822:w=278:h=18:c=0x122d29:t=fill",
    "drawbox=x=274:y=405:w=172:h=398:c=0x273b36:t=fill",
    "drawbox=x=282:y=392:w=153:h=24:c=0xbed4ab:t=fill",
    "drawbox=x=288:y=421:w=139:h=355:c=0x446e5c:t=fill",
    "drawbox=x=298:y=458:w=8:h=103:c=0x7eac85:t=fill",
    "drawbox=x=274:y=530:w=172:h=161:c=0xe5c285:t=fill",
    "drawbox=x=274:y=672:w=172:h=19:c=0xb88b54:t=fill",
    "drawbox=x=41:y=982:w=638:h=1:c=0x436860:t=fill",
    "drawbox=x=44:y=1090:w=628:h=104:c=0xbcd9a7:t=fill",
])

ASS_HEAD = """[Script Info]
ScriptType: v4.00+
PlayResX: 720
PlayResY: 1280
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Main,Arial,65,&H00E4F7F2,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1
Style: Small,Arial,23,&H00BED8BD,&H00FFFFFF,&H00000000,&H00000000,0,0,0,0,100,100,2,0,1,0,0,5,0,0,0,1
Style: Arabic,Arial,42,&H00363B18,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1
Style: Label,Arial,24,&H003A4720,&H00FFFFFF,&H00000000,&H00000000,-1,0,0,0,100,100,1,0,1,0,0,5,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
COMMON = [
    ("Small", 360, 76, "S U M M I T   /   R O A S T E R Y"),
    ("Main", 360, 159, "Cold brew"),
    ("Small", 360, 217, "F I C T I O N A L   P R O D U C T   S A M P L E"),
    ("Label", 360, 587, "S U M M I T"),
    ("Label", 360, 632, "C O F F E E"),
    ("Small", 360, 1037, "S Y N T H E T I C   M E D I A   F I X T U R E"),
]
ARABIC_ONE = "قهوة باردة، بطعم غني"
ARABIC_TWO = "جرّبها اليوم وسنجهّز طلبك"


def make_ass(path, duration):
    events = []
    def add(start, end, style, x, y, text):
        position = "{"+chr(92)+f"pos({x},{y})"+"}"
        events.append(f"Dialogue: 0,0:00:{start:05.2f},0:00:{end:05.2f},{style},,0,0,0,,{position}{text}")
    for item in COMMON:
        add(0, duration, *item)
    add(0, duration if duration == 1 else 2.5, "Arabic", 360, 1142, ARABIC_ONE)
    if duration > 1:
        add(2.5, duration, "Arabic", 360, 1142, ARABIC_TWO)
    path.write_text(ASS_HEAD+"\n".join(events)+"\n", encoding="utf-8")


def run(args, work):
    start = perf_counter()
    result = subprocess.run(args, cwd=work, check=True, capture_output=True, text=True, encoding="utf-8", errors="replace")
    return round((perf_counter()-start)*1000, 2), result.stdout


def stats(values):
    ordered = sorted(values)
    return {"durations_ms": values, "p50_ms": statistics.median(values),
            "p95_ms": ordered[math.ceil(.95*len(ordered))-1]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=ARTIFACTS)
    parser.add_argument("--runs", type=int, default=7)
    args = parser.parse_args()
    if not 3 <= args.runs <= 20:
        parser.error("--runs must be between 3 and 20")
    out = args.out.resolve()
    out.mkdir(parents=True, exist_ok=True)
    with TemporaryDirectory(prefix="robocraft-phase5-media-") as tmp:
        work = Path(tmp)
        _, version = run(["ffmpeg", "-version"], work)
        make_ass(work/"poster.ass", 1)
        make_ass(work/"reel.ass", 5)
        common = ["ffmpeg","-nostdin","-v","error","-y","-filter_threads","2","-f","lavfi",
                  "-i","color=c=0x102c29:s=720x1280:r=24"]
        poster = common + ["-vf",ART+",ass=poster.ass","-frames:v","1","-threads","2","-update","1","poster.png"]
        reel = common + ["-vf",ART+",ass=reel.ass,fade=t=in:d=0.28,fade=t=out:st=4.75:d=0.25",
                         "-t","5","-c:v","libx264","-preset","veryfast","-threads","2","-crf","21",
                         "-pix_fmt","yuv420p","-movflags","+faststart","reel.mp4"]
        data = {"date": date.today().isoformat(), "environment": platform.platform(),
                "hardware": platform.processor(), "ffmpeg": version.splitlines()[0],
                "build_features": [x for x in ["libass","libfribidi","libharfbuzz","libx264"]
                                   if "--enable-"+x in version],
                "execution_status": "OFFLINE_REAL", "sample_size_per_operation": args.runs,
                "cost_usd": 0, "tokens": 0, "failures": 0,
                "method": "Subprocess wall time includes FFmpeg launch and encode. CPU, two filter and encoder threads."}
        for bench, command, file in [("B09",poster,"poster.png"),("B10",reel,"reel.mp4")]:
            times = [run(command,work)[0] for _ in range(args.runs)]
            _, probe = run(["ffprobe","-v","error","-show_entries",
                            "stream=codec_name,width,height,duration,r_frame_rate:format=duration,size","-of","json",file],work)
            data[bench] = {**stats(times),"success_rate":1.0,"artifact":file,"probe":json.loads(probe)}
            shutil.copyfile(work/file,out/file)
        run(["ffmpeg","-nostdin","-v","error","-i","reel.mp4","-f","null","-"],work)
        (out/"measurements.json").write_text(json.dumps(data,indent=2)+"\n",encoding="utf-8")
        print(json.dumps(data,indent=2))


if __name__ == "__main__":
    main()
