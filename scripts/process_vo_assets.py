"""
Standardized Dessert Defense VO audio post-processor.

Trims excess leading/trailing silence (keeping 45ms lead / 65ms trail pads and 5ms edge fades),
normalizes peaks to -1.5 dBFS with a -14 dBFS RMS guard, and writes 24kHz 16-bit mono PCM WAV
files mapped cleanly to TypeScript VoiceLineSlot names.
"""

import argparse
import array
import math
import os
import wave

EVENT_TO_SLOT = {
    "hometap": "homeTap",
    "hometap2": "homeTap2",
    "hometap3": "homeTap3",
    "deploy": "deploy",
    "select": "select",
    "skill1": "skill1",
    "skill2": "skill2",
    "skill3": "skill3",
    "victory": "victory",
}

TARGET_PEAK = 10 ** (-1.5 / 20.0)  # ~0.8414 (-1.5 dBFS)
MAX_RMS = 10 ** (-14.0 / 20.0)     # ~0.1995 (-14 dBFS)
SILENCE_THRESH = 0.012
PAD_LEAD_MS = 45
PAD_TRAIL_MS = 65
FADE_MS = 5


def process_clip(src_path: str, dst_path: str) -> dict:
    with wave.open(src_path, "rb") as wf:
        nchannels = wf.getnchannels()
        sampwidth = wf.getsampwidth()
        framerate = wf.getframerate()
        nframes = wf.getnframes()
        raw_bytes = wf.readframes(nframes)

    if nchannels != 1 or sampwidth != 2:
        raise ValueError(f"Unsupported WAV format in {src_path}: ch={nchannels}, sw={sampwidth}")

    pcm = array.array("h")
    pcm.frombytes(raw_bytes)
    samples = [s / 32768.0 for s in pcm]
    total = len(samples)
    raw_dur = total / framerate

    win = max(1, int(framerate * 0.010))
    active_indices = []
    for start in range(0, total, win):
        chunk = samples[start : start + win]
        c_peak = max(abs(x) for x in chunk)
        c_rms = math.sqrt(sum(x * x for x in chunk) / len(chunk))
        if c_peak >= SILENCE_THRESH or c_rms >= SILENCE_THRESH * 0.5:
            active_indices.append(start)

    if not active_indices:
        raise ValueError(f"Clip appears completely silent: {src_path}")

    lead_pad = int(framerate * PAD_LEAD_MS / 1000.0)
    trail_pad = int(framerate * PAD_TRAIL_MS / 1000.0)
    trim_start = max(0, active_indices[0] - lead_pad)
    trim_end = min(total, active_indices[-1] + win + trail_pad)
    trimmed = samples[trim_start:trim_end]

    t_peak = max(abs(s) for s in trimmed)
    t_rms = math.sqrt(sum(s * s for s in trimmed) / len(trimmed))
    gain = TARGET_PEAK / t_peak if t_peak > 0 else 1.0
    if t_rms * gain > MAX_RMS:
        gain = MAX_RMS / t_rms

    normed = [max(-0.99, min(0.99, s * gain)) for s in trimmed]

    fade_len = min(int(framerate * FADE_MS / 1000.0), len(normed) // 4)
    for i in range(fade_len):
        factor = i / float(fade_len)
        normed[i] *= factor
        normed[-1 - i] *= factor

    out_pcm = array.array("h", [int(round(s * 32767.0)) for s in normed])
    os.makedirs(os.path.dirname(dst_path), exist_ok=True)
    with wave.open(dst_path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(framerate)
        wf.writeframes(out_pcm.tobytes())

    return {
        "raw_dur": raw_dur,
        "out_dur": len(normed) / framerate,
        "out_peak": max(abs(s) for s in normed),
        "out_rms": math.sqrt(sum(s * s for s in normed) / len(normed)),
        "size_bytes": os.path.getsize(dst_path),
        "sr": framerate,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Post-process game-voice-tts WAV outputs into game VO assets")
    parser.add_argument("--src-root", required=True, help="Root output dir passed to TTS.cmd render --output")
    parser.add_argument("--character", required=True, help="Character ID matching game-voice-tts filenames")
    parser.add_argument("--dst-dir", required=True, help="Destination directory under src/assets/audio/vo/<assetId>")
    parser.add_argument("--langs", nargs="+", default=["zh", "ja"], help="Languages to process (default: zh ja)")
    parser.add_argument(
        "--events",
        nargs="+",
        default=list(EVENT_TO_SLOT.keys()),
        help="TTS event names to look up (missing optional events like skill2 are skipped if absent)",
    )
    args = parser.parse_args()

    total_bytes = 0
    count = 0
    for lang in args.langs:
        for evt in args.events:
            src = os.path.join(args.src_root, args.character, lang, f"{args.character}__{lang}__{evt}.wav")
            if not os.path.exists(src):
                continue
            slot = EVENT_TO_SLOT.get(evt, evt)
            dst = os.path.join(args.dst_dir, lang, f"{slot}.wav")
            stats = process_clip(src, dst)
            total_bytes += stats["size_bytes"]
            count += 1
            print(
                f"[{lang}/{slot}.wav] {stats['raw_dur']:.2f}s->{stats['out_dur']:.2f}s | "
                f"peak={stats['out_peak']:.3f} rms={stats['out_rms']:.3f} | "
                f"{stats['size_bytes']} B @ {stats['sr']}Hz"
            )
    print(f"Processed {count} clips ({total_bytes / 1024:.1f} KiB total)")


if __name__ == "__main__":
    main()
