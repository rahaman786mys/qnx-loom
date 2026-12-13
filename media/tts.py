"""Generate the Loom narration with Kokoro and place each line on the cue grid."""
import json
import os
import re
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
QA = Path(r"C:\Users\rhmna\AppData\Local\Temp\opencode\bondra-film-qa")
sys.path.insert(0, str(QA / "speech-libs"))
os.environ["ONNX_PROVIDER"] = "CPUExecutionProvider"

from kokoro_onnx import Kokoro  # noqa: E402

RATE = 24000
DURATION = 152.0


def spoken(line: str) -> str:
    for written, read in {
        "QNX": "Q N X",
        "mkifs": "make ifs",
        "SLM": "S L M",
        "sched_aps": "sched A P S",
        "Apache-2.0": "Apache two point zero",
        "APIs": "A P Is",
    }.items():
        line = re.sub(rf"\b{re.escape(written)}\b", read, line)
    return line


def trim(audio: np.ndarray) -> np.ndarray:
    active = np.flatnonzero(np.abs(audio) > 0.007)
    if len(active) == 0:
        return audio[:1]
    return audio[max(0, active[0] - 720): active[-1] + 960]


def main() -> None:
    cues = json.loads((HERE / "cues.json").read_text(encoding="utf-8"))
    synth = Kokoro(str(QA / "kokoro-v1.0.int8.onnx"), str(QA / "voices-v1.0.bin"))
    mix = np.zeros(int(DURATION * RATE), dtype=np.float32)
    max_db = 0.16

    for index, cue in enumerate(cues):
        text = spoken(cue["text"])
        end = cues[index + 1]["start"] if index + 1 < len(cues) else DURATION
        span = end - cue["start"] - 0.22

        audio = None
        used = None
        for speed in (1.0, 1.05, 1.1, 1.15, 1.2, 1.25, 1.3, 1.35):
            candidate, hz = synth.create(text, voice="af_heart", speed=speed, lang="en-us")
            assert hz == RATE
            candidate = trim(candidate)
            if len(candidate) / RATE <= span:
                audio, used = candidate, speed
                break
        if audio is None:
            raise SystemExit(f"cue too long even at 1.35x: {cue['text']}")

        pos = int(cue["start"] * RATE)
        end_pos = pos + len(audio)
        if end_pos > len(mix):
            raise SystemExit("narration overruns the video")

        ramp = np.linspace(0, 1, int(RATE * 0.012), dtype=np.float32)
        audio[: len(ramp)] *= ramp
        audio[-len(ramp):] *= ramp[::-1]
        rms = np.sqrt(np.mean(audio**2))
        mix[pos:end_pos] += audio * min(max_db / rms, 0.84 / max(np.abs(audio)))

        print(f"{cue['start']:6.2f} – {end_pos / RATE:6.2f} ({used:.2f}x): {cue['text'][:80]}")

    wav = HERE / "narration.wav"
    with wave.open(str(wav), "wb") as handle:
        handle.setparams((1, 2, RATE, 0, "NONE", "not compressed"))
        handle.writeframes((mix.clip(-1, 1) * 32767).astype("<i2").tobytes())

    mp3 = HERE / "narration.mp3"
    subprocess.run(
        ["ffmpeg", "-loglevel", "error", "-y", "-i", str(wav), "-map_metadata", "-1",
         "-c:a", "libmp3lame", "-b:a", "96k", str(mp3)],
        check=True,
    )
    print("wrote", mp3, mp3.stat().st_size)


if __name__ == "__main__":
    main()
