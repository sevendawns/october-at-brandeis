"""Join the real-time takes from record.mjs. Requires FFmpeg and an installed pack.
The only audio sources are the two existing campus recordings. No frame interpolation.
"""

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

root = Path(__file__).resolve().parents[1]
p = argparse.ArgumentParser()
p.add_argument("directory", type=Path, help="Output folder from node qa/record.mjs")
args = p.parse_args()
dest = args.directory
manifest = json.loads((dest / "takes.json").read_text("utf-8"))
assert manifest["errors"] == [] and len(manifest["takes"]) == 8
index = json.loads((root / "campus.lock.json").read_text("utf-8"))
with (root / "content" / index["file"]).open("rb") as archive:
    archive.seek(len(b"OCTOBER AT BRANDEIS\nCAMPUS PACK 1\n"))
    for key, size, sha in index["entries"]:
        if key in ("sound/west-steps.mp3", "sound/snow-glass.mp3"):
            data = archive.read(size)
            if hashlib.sha256(data).hexdigest() != sha:
                raise ValueError(key)
            (dest / Path(key).name).write_bytes(data)
        else:
            archive.seek(size, 1)

credits = [
    "-metadata",
    "title=October at Brandeis | A walk in two seasons",
    "-metadata",
    "artist=October at Brandeis contributors",
    "-metadata",
    "comment=Independent, unofficial campus reconstruction. Music excerpts: The West Steps and Snow Beyond the Glass. Piano: Salamander Grand Piano by Alexander Holm https://github.com/Tonejs/audio/blob/master/salamander/README CC BY 3.0 https://creativecommons.org/licenses/by/3.0/ - transposed, shaped, filtered and mixed. VSCO 2 CE by Versilian Studios, CC0. Featured art includes Light of Reason by Chris Burden. Underlying artwork and university marks excluded. See ASSET-LICENSE.md and CREDITS.md.",
]


def ff(*cmd):
    subprocess.run(
        ["ffmpeg", "-nostdin", "-hide_banner", "-loglevel", "error", "-y", *cmd],
        cwd=dest,
        check=True,
    )


# The VP9 recorder includes warmup and has variable timestamps. The WebCodecs
# path already trimmed each take and verified the camera at each exposure.
camera60 = all(row["file"].endswith(".h264") for row in manifest["takes"])
inputs, graph = [], []
for i, row in enumerate(manifest["takes"]):
    if not (dest / row["file"]).is_file() or Path(row["file"]).name != row["file"]:
        raise ValueError("Expected a local shot in the capture folder")
    if camera60:
        count = round(row["seconds"] * 60)
        if len(row["camFrames"]) != count or len(row["outputPTS"]) != count:
            raise ValueError("Incomplete recording: " + row["file"])
        inputs.extend(["-r", "60", "-f", "h264", "-threads", "2", "-i", row["file"]])
        graph.append(f"[{i}:v]settb=1/60,setpts=N,setsar=1[v{i}]")
    elif row["file"].endswith(".webm"):
        inputs.extend(["-threads", "2", "-i", row["file"]])
        graph.append(
            f"[{i}:v]trim=start={0.9 if i == 0 else 0.06}:duration={5 if i == 0 else row['seconds']},"
            f"setpts=PTS-STARTPTS,fps=30,setsar=1[v{i}]"
        )
    else:
        raise ValueError("Record all eight shots with the same capture mode")
graph.append("".join(f"[v{i}]" for i in range(8)) + "concat=n=8:v=1:a=0[v]")
graph += [
    "[8:a]atrim=duration=36.55,asetpts=PTS-STARTPTS,afade=t=in:d=0.4[a0]",
    "[9:a]atrim=duration=15.05,asetpts=PTS-STARTPTS[a1]",
    "[a0][a1]acrossfade=d=1.1,afade=t=out:st=47.5:d=3[a]",
]
ff(
    *inputs,
    "-i",
    "west-steps.mp3",
    "-i",
    "snow-glass.mp3",
    "-filter_complex_threads",
    "3",
    "-filter_complex",
    ";".join(graph),
    "-map",
    "[v]",
    "-map",
    "[a]",
    "-map_metadata",
    "-1",
    "-c:v",
    "libx264",
    "-crf",
    "16.5" if camera60 else "17",
    "-preset",
    "slow" if camera60 else "medium",
    "-threads",
    "9" if camera60 else "7",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-b:a",
    "192k",
    *credits,
    "-movflags",
    "+faststart",
    "tour.mp4",
)
if camera60:
    actual = subprocess.check_output(
        [
            "ffprobe", "-v", "error", "-select_streams", "v:0",
            "-show_entries", "stream=nb_frames,avg_frame_rate", "-of", "json", "tour.mp4",
        ],
        cwd=dest,
    )
    video = json.loads(actual)["streams"][0]
    expected = sum(len(row["camFrames"]) for row in manifest["takes"])
    if int(video["nb_frames"]) != expected or video["avg_frame_rate"] != "60/1":
        raise ValueError("Frame count or cadence changed in the final encode")
ff(
    "-ss",
    "30.4",
    "-t",
    "4.2",
    "-i",
    "tour.mp4",
    "-an",
    "-map_metadata",
    "-1",
    "-vf",
    "fps=9,scale=480:-2:flags=lanczos,split[l][r];[l]palettegen=max_colors=160[p];[r][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle",
    "-loop",
    "0",
    "walk.gif",
)
