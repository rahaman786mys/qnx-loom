import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
FINAL = Path(r"C:\Users\rhmna\Downloads\qnx-loom-demo.mp4")
TEMP = FINAL.with_name("qnx-loom-demo.tmp.mp4")

command = [
    "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
    "-framerate", "30", "-i", str(HERE / "frames" / "frame-%05d.jpg"),
    "-i", str(HERE / "narration.mp3"),
    "-vf", "tpad=stop_mode=clone:stop_duration=1,fade=t=in:st=0:d=0.5,fade=t=out:st=150:d=2",
    "-c:v", "libx264", "-preset", "slow", "-crf", "19", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart",
    "-metadata", "title=QNX Loom - design, simulate, generate",
    str(TEMP),
]
result = subprocess.run(command, capture_output=True, text=True)
if result.returncode != 0:
    raise SystemExit(result.stderr[-4000:])
TEMP.replace(FINAL)
print("wrote", FINAL, FINAL.stat().st_size)
probe = subprocess.run(
    ["ffprobe", "-v", "error", "-show_entries", "format=duration,size",
     "-of", "default=noprint_wrappers=1", str(FINAL)],
    capture_output=True, text=True,
)
print(probe.stdout)
