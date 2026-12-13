import subprocess
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = Path(r"C:\Users\rhmna\Downloads\qnx-loom-demo.mp4")
if OUT.exists():
    raise SystemExit(f"refusing to overwrite {OUT}")

command = [
    "ffmpeg", "-hide_banner", "-loglevel", "error", "-y",
    "-framerate", "30", "-i", str(HERE / "frames" / "frame-%05d.jpg"),
    "-i", str(HERE / "narration.mp3"),
    "-vf", "tpad=stop_mode=clone:stop_duration=1,fade=t=in:st=0:d=0.5,fade=t=out:st=150:d=2",
    "-c:v", "libx264", "-preset", "slow", "-crf", "19", "-pix_fmt", "yuv420p",
    "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart",
    "-metadata", "title=QNX Loom - design, simulate, generate",
    str(OUT),
]
result = subprocess.run(command, capture_output=True, text=True)
if result.returncode != 0:
    raise SystemExit(result.stderr[-4000:])
print("wrote", OUT, OUT.stat().st_size)

probe = subprocess.run(
    ["ffprobe", "-v", "error", "-show_entries",
     "format=duration,size:stream=codec_name,width,height,r_frame_rate,channels,sample_rate",
     "-of", "default=noprint_wrappers=1", str(OUT)],
    capture_output=True, text=True,
)
print(probe.stdout)
