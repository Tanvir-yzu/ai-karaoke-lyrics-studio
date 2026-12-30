"""Check stream parity and decode both outputs from the last smoke test."""
import json
import math
from pathlib import Path
import re
import subprocess


def probe(path):
    return json.loads(subprocess.check_output([
        "ffprobe", "-v", "error", "-show_streams", "-show_format", "-of", "json", path
    ]))


def verify():
    lines = Path(".local/motion-run.log").read_text(encoding="utf8", errors="replace")
    events = [json.loads(x[12:]) for x in lines.splitlines() if x.startswith("Motion test ")]
    paths = [next(x for x in events if x.startswith(key) and ".mp4" in x).split(" ", 1)[1].rsplit(" ", 1)[0]
             for key in ("Native ", "HF ")]
    source = float(probe(".local/motion.wav")["format"]["duration"])
    for path in paths:
        streams = probe(path)["streams"]
        video = next(x for x in streams if x["codec_type"] == "video")
        sound = next(x for x in streams if x["codec_type"] == "audio")
        assert (video["width"], video["height"], video["r_frame_rate"]) == (1280, 720, "30/1")
        assert int(video["nb_frames"]) == math.ceil(source * 30)
        assert abs(float(sound["duration"]) - source) < 0.025
        assert abs(float(video["duration"]) - source) <= 1 / 30 + 1e-6
        subprocess.run(["ffmpeg","-v","error","-xerror","-i",path,"-f","null","-"],check=True)
        print(path, video["nb_frames"], video["duration"], sound["duration"])
    log = subprocess.run(["ffmpeg","-i",paths[0],"-i",paths[1],"-filter_complex",
                          "[0:v][1:v]ssim","-an","-f","null","-"], check=True, capture_output=True).stderr
    similarity = float(re.search(rb"All:([0-9.]+)", log).group(1))
    print("Mean SSIM", similarity)
    assert similarity > 0.95


if __name__ == "__main__":
    verify()

