"""Regenerate the bundled audio files in public/.

    public/captcha/1.mp3 ... 10.mp3   soft chime, then the number spoken twice
    public/sounds/celebrate.mp3       default reveal sound (used when no sound is uploaded)

The voice comes from Kokoro-82M (Apache-2.0) through kokoro-onnx (MIT).
You only need this script if you want to change the voice or wording.

Setup (Python 3.10+):
    pip install kokoro-onnx soundfile imageio-ffmpeg numpy
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/kokoro-v1.0.onnx
    curl -LO https://github.com/thewh1teagle/kokoro-onnx/releases/download/model-files-v1.0/voices-v1.0.bin

Run from the project root:
    python scripts/generate-audio.py --models /path/to/model/files
"""

from __future__ import annotations

import argparse
import subprocess
import tempfile
from pathlib import Path

import imageio_ffmpeg
import numpy as np
import soundfile as sf
from kokoro_onnx import Kokoro

WORDS = ["One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten"]
ROOT = Path(__file__).resolve().parent.parent


def silence(seconds: float, sr: int) -> np.ndarray:
    return np.zeros(int(seconds * sr), dtype=np.float32)


def tone(freq: float, seconds: float, sr: int, decay: float, harmonics=(1.0, 0.35, 0.12)) -> np.ndarray:
    t = np.arange(int(seconds * sr)) / sr
    wave = sum(amp * np.sin(2 * np.pi * freq * (i + 1) * t) for i, amp in enumerate(harmonics))
    attack = np.minimum(1.0, t / 0.006)
    return (wave * attack * np.exp(-t * decay)).astype(np.float32)


def mix_at(base: np.ndarray, clip: np.ndarray, start: float, sr: int) -> np.ndarray:
    offset = int(start * sr)
    end = offset + len(clip)
    if end > len(base):
        base = np.concatenate([base, np.zeros(end - len(base), dtype=np.float32)])
    base[offset:end] += clip
    return base


def chime(sr: int) -> np.ndarray:
    out = np.zeros(int(0.45 * sr), dtype=np.float32)
    out = mix_at(out, tone(987.77, 0.42, sr, decay=9.0) * 0.5, 0.0, sr)  # B5
    out = mix_at(out, tone(1318.5, 0.42, sr, decay=9.0) * 0.45, 0.09, sr)  # E6
    return out


def celebrate(sr: int) -> np.ndarray:
    notes = [523.25, 659.25, 783.99, 1046.5]  # C5 E5 G5 C6
    out = np.zeros(int(2.2 * sr), dtype=np.float32)
    for i, freq in enumerate(notes):
        out = mix_at(out, tone(freq, 1.6, sr, decay=3.2) * 0.42, i * 0.085, sr)
    # Final chord with a little shimmer on top.
    for freq in (523.25, 659.25, 783.99, 1046.5, 2093.0):
        out = mix_at(out, tone(freq, 1.8, sr, decay=2.4) * 0.22, 0.42, sr)
    # Two cheap echoes for some space.
    wet = out.copy()
    for delay, gain in ((0.11, 0.28), (0.23, 0.14)):
        wet = mix_at(wet, out * gain, delay, sr)
    fade = np.linspace(1.0, 0.0, int(0.35 * sr), dtype=np.float32)
    wet[-len(fade):] *= fade
    return wet


def trim(samples: np.ndarray, threshold: float = 0.003) -> np.ndarray:
    idx = np.where(np.abs(samples) > threshold)[0]
    if idx.size == 0:
        return samples
    pad = 720
    return samples[max(0, idx[0] - pad) : min(len(samples), idx[-1] + pad)]


def normalize(samples: np.ndarray, peak: float = 0.89) -> np.ndarray:
    top = float(np.max(np.abs(samples))) or 1.0
    return (samples / top * peak).astype(np.float32)


def write_mp3(samples: np.ndarray, sr: int, target: Path, bitrate: str = "64k") -> None:
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "clip.wav"
        sf.write(wav, samples, sr, subtype="PCM_16")
        subprocess.run(
            [
                imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error",
                "-i", str(wav), "-ac", "1", "-codec:a", "libmp3lame", "-b:a", bitrate,
                "-map_metadata", "-1", str(target),
            ],
            check=True,
        )


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--models", type=Path, default=Path("."), help="folder with kokoro-v1.0.onnx and voices-v1.0.bin")
    parser.add_argument("--voice", default="af_bella")
    parser.add_argument("--speed", type=float, default=0.92)
    args = parser.parse_args()

    kokoro = Kokoro(str(args.models / "kokoro-v1.0.onnx"), str(args.models / "voices-v1.0.bin"))

    for number, word in enumerate(WORDS, start=1):
        spoken, sr = kokoro.create(f"{word}.", voice=args.voice, speed=args.speed, lang="en-us")
        spoken = normalize(trim(np.asarray(spoken, dtype=np.float32)), peak=0.92)
        clip = np.concatenate([
            silence(0.08, sr),
            normalize(chime(sr), peak=0.45),
            silence(0.12, sr),
            spoken,
            silence(0.55, sr),
            spoken,
            silence(0.15, sr),
        ])
        write_mp3(clip, sr, ROOT / "public" / "captcha" / f"{number}.mp3")
        print(f"captcha/{number}.mp3 ({word})")

    sr = 44100
    write_mp3(normalize(celebrate(sr), peak=0.85), sr, ROOT / "public" / "sounds" / "celebrate.mp3", bitrate="96k")
    print("sounds/celebrate.mp3")


if __name__ == "__main__":
    main()
