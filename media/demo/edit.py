"""Builds the GnoLabs demo video from a raw screen recording.

Cuts and speeds up the recording to fit a narration, frames it under a
chapter header, adds a Piper voiceover, burned-in captions, original
background music (bgm.py), the teaser's opening and end card, and an outro
card with the real mainnet deployment. Writes an MP4, an SRT and the
YouTube chapter list.

Usage: python3 edit.py <workdir>
  <workdir>/src.mp4            the raw recording (1280x720)
  <workdir>/voices/*.onnx      Piper voice (public domain: en_US-norman-medium)
  <workdir>/venv/bin/piper     Piper CLI
  TEASER_FRAMES                teaser frames (render.cjs output), f%05d.png at 30 fps
"""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw
from scipy.io import wavfile
from scipy.signal import resample_poly

W = sys.argv[1]
HERE = os.path.dirname(os.path.abspath(__file__))
TEASER = os.environ.get("TEASER_FRAMES", os.path.join(W, "..", "teaser", "frames"))
VOICE = os.path.join(W, "voices", os.environ.get("VOICE", "en_US-norman-medium") + ".onnx")
FPS = 30
SR = 48000
OUT = os.path.join(W, "out")
os.makedirs(OUT, exist_ok=True)

CHAPTERS = [
    ("intro", "00", "Introduction"),
    ("ws", "01", "The workspace"),
    ("net", "02", "Mainnet and wallet"),
    ("imp", "03", "Import a project"),
    ("loop", "04", "Run the loop"),
    ("ai", "05", "Fix with AI"),
    ("retest", "06", "Retest"),
    ("deploy", "07", "Deploy to mainnet"),
    ("chain", "08", "On chain"),
    ("outro", "09", "Recap"),
]

# kind: src (recording seconds), teaser (teaser seconds), still (outro card).
# Each line is caption text; "say" overrides what the voice reads.
SEGMENTS = [
    dict(kind="teaser", start=0.0, ch="intro", lines=[
        "This is GnoLabs: one workspace to build, test, inspect and deploy Gno.land realms.",
        "Here's a real run, from my own project to Gno.land mainnet."]),
    dict(kind="src", start=4, end=30, speed=2.0, ch="ws", lines=[
        "GnoLabs runs the real gno toolchain, reads realms straight from the chain, and deploys through your own wallet.",
        "The AI proposes changes. You decide what lands."]),
    dict(kind="src", start=30, end=54, speed=1.6, ch="ws", lines=[
        "I open the workspace. The Overview shows live status: the toolchain, the AI assistant and the network.",
        "In Settings, toolchain execution is available on the remote worker."]),
    dict(kind="src", start=54, end=70, speed=1.5, ch="net", lines=[
        "I switch the network to Gno.land mainnet. The latest block and release are read live from the chain."]),
    dict(kind="src", start=70, end=102, speed=2.5, ch="net", lines=[
        "Then I connect Adena. My keys never leave the wallet: GnoLabs only sees my public address."]),
    dict(kind="src", start=102, end=134, speed=1.6, ch="imp", lines=[
        "In GnoForge, I import my own project, a poll realm, from a zip file.",
        "GnoLabs finds the package and puts its path under my own address on mainnet."]),
    dict(kind="src", start=134, end=192, speed=3.0, ch="imp", lines=[
        "Anyone can open a poll with two to six options. Each address votes once, and only the creator can close it.",
        "It ships with five tests."]),
    dict(kind="src", start=192, end=228, speed=1.6, ch="loop", lines=[
        "Run loop validates, formats, compiles, tests and scans the package on the real gno toolchain.",
        "All five tests pass. But the security scan flags one real issue: an input with no size limit."]),
    dict(kind="src", start=228, end=240, speed=1.2, ch="ai", lines=[
        "I open the AI assistant and ask it to fix exactly that finding, and nothing else."]),
    dict(kind="src", start=240, end=362, speed=10.0, ch="ai", badge="sped up", lines=[
        "The assistant knows Gno's crossing functions and the chain's standard libraries."]),
    dict(kind="src", start=362, end=388, speed=1.3, ch="ai", lines=[
        "The answer comes back as a proposal, not an edit.",
        "I review the diff: a length check before parsing. Nothing changes until I apply it, and a snapshot is saved first."]),
    dict(kind="src", start=398, end=452, speed=2.0, ch="retest", lines=[
        "I run the loop again. Five out of five tests still pass, and the security scan is now clean: zero findings."]),
    dict(kind="src", start=452, end=482, speed=1.3, ch="deploy", lines=[
        "Now, deploy. GnoLabs checks that the path is free on mainnet, reads the gas price from the chain, and reruns lint and tests as a final gate.",
        {"cap": "On mainnet I confirm twice: that I authorize the deployment, and that it spends real GNOT.",
         "say": "On mainnet I confirm twice: that I authorize the deployment, and that it spends real funds."}]),
    dict(kind="src", start=482, end=503, speed=1.3, ch="deploy", lines=[
        "Adena shows the transaction, with the memo Deployed with GnoLabs, for my final approval. I approve."]),
    dict(kind="src", start=505, end=528, speed=3.0, ch="deploy", lines=[]),
    dict(kind="src", start=528, end=540, speed=1.0, ch="deploy", lines=[
        "Committed: a real transaction on Gno.land mainnet."]),
    dict(kind="src", start=540, end=566, speed=1.4, ch="chain", lines=[
        "GnoLens reads the package straight from the chain.",
        "Mainnet parks new code until its approver reviews it, so the package is shown honestly as inert, waiting for approval. Nothing here is faked."]),
    dict(kind="still", ch="outro", lines=[
        "Imported, tested, fixed with AI, and deployed to mainnet from my own wallet. All in GnoLabs.",
        {"cap": "Try it at gnolabs.vercel.app", "say": "Try it at gno labs dot vercel dot app."}]),
    dict(kind="teaser", start=34.0, dur=4.0, ch=None, lines=[]),
]

OUTRO = {
    "rows": [
        ["Package", "gno.land/r/g16utwwqgw496gl85s7kfjsksxx4qy98r9vpr073/poll"],
        ["Deploy tx", "b2541565adf52cba3b4b3390591d793d9e6c029cb957a98bdc706afc6f5d7222"],
        ["Block", "2,242,570 · gnoland-1"],
        ["Memo", "Deployed with GnoLabs"],
    ],
    "note": "Mainnet parks new packages until GPAS approves them; this one was in the review queue when recorded.",
}

LEAD, GAP, TAIL = 0.5, 0.35, 0.9


def run(cmd, **kw):
    subprocess.run(cmd, check=True, **kw)


def say_text(line):
    text = line["say"] if isinstance(line, dict) else line
    return text.replace("Gno.land", "Gno dot land")


def cap_text(line):
    return line["cap"] if isinstance(line, dict) else line


def tts(text, path):
    if not os.path.exists(path):
        run([os.path.join(W, "venv", "bin", "piper"), "-m", VOICE, "-f", path, "--sentence-silence", "0.25"],
            input=text.encode(), stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    sr, x = wavfile.read(path)
    x = x.astype(np.float64) / 32768.0
    if sr != SR:
        x = resample_poly(x, SR, sr)
    return x / (np.max(np.abs(x)) + 1e-9) * 0.7


# 1. Voiceover per line, segment durations.
os.makedirs(os.path.join(OUT, "vo"), exist_ok=True)
for si, s in enumerate(SEGMENTS):
    s["vo"] = [tts(say_text(l), os.path.join(OUT, "vo", f"s{si:02d}l{li}.wav")) for li, l in enumerate(s["lines"])]
    vo_len = sum(len(v) for v in s["vo"]) / SR + GAP * max(0, len(s["vo"]) - 1)
    need = LEAD + vo_len + TAIL if s["vo"] else 0
    if s["kind"] == "src":
        src_len = s["end"] - s["start"]
        s["dur"] = max(need, src_len / s["speed"])
        s["eff_speed"] = max(1.0, src_len / s["dur"])
    elif s["kind"] == "teaser":
        s["dur"] = max(need, s.get("dur", 0), 5.0)
    else:
        s["dur"] = max(need, 8.0)
    s["dur"] = round(s["dur"] * FPS) / FPS

# 2. Still layers.
cards = os.path.join(OUT, "cards")
spec = {"chapters": [{"id": c, "num": n, "title": t} for c, n, t in CHAPTERS], "outro": OUTRO}
with open(os.path.join(OUT, "cards.json"), "w") as f:
    json.dump(spec, f)
npm_root = subprocess.run(["npm", "root", "-g"], capture_output=True, text=True).stdout.strip()
run(["node", os.path.join(HERE, "cards.cjs"), cards, os.path.join(OUT, "cards.json")], env={**os.environ, "NODE_PATH": npm_root})
mask = Image.new("L", (1760, 786), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, 1759, 785], radius=14, fill=255)
mask.save(os.path.join(OUT, "mask.png"))

# 3. Video segments.
X264 = ["-c:v", "libx264", "-crf", "17", "-preset", "medium", "-pix_fmt", "yuv420p", "-r", str(FPS), "-an"]
seg_files = []
for si, s in enumerate(SEGMENTS):
    out = os.path.join(OUT, f"seg{si:02d}.mp4")
    seg_files.append(out)
    d = s["dur"]
    if s["kind"] == "src":
        src_len = s["end"] - s["start"]
        hold = max(0.0, d - src_len / s["eff_speed"])
        badge = ""
        if s.get("badge"):
            badge = (",drawtext=fontfile=/usr/share/fonts/opentype/inter/Inter-SemiBold.otf:text='{0}':fontsize=26:fontcolor=white:"
                     "box=1:boxcolor=0x150b14@0.85:boxborderw=14:x=w-tw-40:y=30").format(s["badge"] + " ×" + f"{s['eff_speed']:.0f}")
        fc = (f"[0:v]crop=1280:572:0:108,delogo=x=6:y=512:w=140:h=56,setpts=(PTS-STARTPTS)/{s['eff_speed']:.4f},fps={FPS},"
              f"scale=1760:786:flags=lanczos,tpad=stop_mode=clone:stop_duration={hold:.3f},format=rgba{badge}[v];"
              f"[v][2:v]alphamerge[vr];[1:v][vr]overlay=80:100:format=auto,format=yuv420p[o]")
        run(["ffmpeg", "-v", "error", "-y", "-ss", str(s["start"]), "-t", str(src_len), "-i", os.path.join(W, "src.mp4"),
             "-loop", "1", "-i", os.path.join(cards, f"chapter-{s['ch']}.png"), "-loop", "1", "-i", os.path.join(OUT, "mask.png"),
             "-filter_complex", fc, "-map", "[o]", "-t", f"{d:.3f}", *X264, out])
    elif s["kind"] == "teaser":
        first = int(round(s["start"] * FPS))
        run(["ffmpeg", "-v", "error", "-y", "-framerate", str(FPS), "-start_number", str(first), "-i", os.path.join(TEASER, "f%05d.png"),
             "-vf", "tpad=stop_mode=clone:stop_duration=10", "-t", f"{d:.3f}", *X264, out])
    else:
        run(["ffmpeg", "-v", "error", "-y", "-loop", "1", "-i", os.path.join(cards, "outro.png"),
             "-vf", "fade=in:st=0:d=0.5:color=white", "-t", f"{d:.3f}", *X264, out])
    print(f"seg{si:02d} {s['kind']:6} {d:6.2f}s" + (f" x{s['eff_speed']:.2f}" if s["kind"] == "src" else ""), flush=True)

with open(os.path.join(OUT, "concat.txt"), "w") as f:
    f.writelines(f"file '{p}'\n" for p in seg_files)
run(["ffmpeg", "-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", os.path.join(OUT, "concat.txt"), "-c", "copy", os.path.join(OUT, "video.mp4")])

# 4. Timeline: voiceover, captions, chapters.
total = sum(s["dur"] for s in SEGMENTS)
vo = np.zeros(int(total * SR) + SR)
cues, chapters = [], []
t0 = 0.0
last_ch = None
for s in SEGMENTS:
    if s["ch"] and s["ch"] != last_ch:
        chapters.append((t0, next(t for c, _, t in CHAPTERS if c == s["ch"])))
        last_ch = s["ch"]
    t = t0 + LEAD
    for line, x in zip(s["lines"], s["vo"]):
        i = int(t * SR)
        vo[i:i + len(x)] += x
        cues.append((t, t + len(x) / SR, cap_text(line)))
        t += len(x) / SR + GAP
    t0 += s["dur"]

# 5. Music, ducked under the voice.
bgm_path = os.path.join(OUT, "bgm.wav")
run([sys.executable, os.path.join(HERE, "bgm.py"), bgm_path, f"{total + 1:.2f}"])
_, m = wavfile.read(bgm_path)
m = m.astype(np.float64) / 32768.0
n = len(vo)
m = m[:n] if len(m) >= n else np.pad(m, ((0, n - len(m)), (0, 0)))
loud = np.concatenate([[0], np.cumsum(np.abs(vo) > 0.02)])
win = int(0.05 * SR)
idx = np.arange(n)
active = (loud[np.minimum(idx + win, n)] - loud[np.maximum(idx - win, 0)]) > 0
target = np.where(active, 0.11, 0.30)
gain = np.empty(n)
g = target[0]
a_dn, a_up = 1 / (0.25 * SR), 1 / (0.8 * SR)
for k in range(0, n, 480):  # 10 ms steps
    tg = target[k]
    g += (tg - g) * min(1.0, (a_dn if tg < g else a_up) * 480)
    gain[k:k + 480] = g
mix = m * gain[:, None] + vo[:, None] * 0.9
mix /= np.max(np.abs(mix)) + 1e-9
wavfile.write(os.path.join(OUT, "mix.wav"), SR, (mix * 0.95 * 32767).astype(np.int16))


# 6. Captions (ASS burned in, SRT for YouTube).
def ts_ass(x):
    return f"{int(x // 3600)}:{int(x % 3600 // 60):02d}:{x % 60:05.2f}"


def ts_srt(x):
    ms = int(round(x * 1000))
    return f"{ms // 3600000:02d}:{ms % 3600000 // 60000:02d}:{ms % 60000 // 1000:02d},{ms % 1000:03d}"


ass = ["[Script Info]", "ScriptType: v4.00+", "PlayResX: 1920", "PlayResY: 1080", "WrapStyle: 0", "",
       "[V4+ Styles]",
       "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
       "Style: Cap,Inter Medium,40,&H00140B15,&H00140B15,&H00FFFFFF,&H00000000,0,0,0,0,100,100,0,0,1,0,0,2,220,220,52,1",
       "Style: CapLight,Inter Medium,40,&H00140B15,&H00140B15,&H00F2F4F7,&HB0F2F4F7,0,0,0,0,100,100,0,0,3,18,0,2,220,220,52,1",
       "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text"]
srt = []
t0 = 0.0
seg_bounds = []
for s in SEGMENTS:
    seg_bounds.append((t0, t0 + s["dur"], s["kind"]))
    t0 += s["dur"]
for i, (a, b, text) in enumerate(cues, 1):
    kind = next(k for (x, y, k) in seg_bounds if x <= a < y)
    style = "Cap" if kind == "src" else "CapLight"  # boxed captions over full-frame teaser/outro
    ass.append(f"Dialogue: 0,{ts_ass(a)},{ts_ass(b + 0.15)},{style},,0,0,0,,{text}")
    srt += [str(i), f"{ts_srt(a)} --> {ts_srt(b + 0.15)}", text, ""]
with open(os.path.join(OUT, "captions.ass"), "w") as f:
    f.write("\n".join(ass) + "\n")
with open(os.path.join(OUT, "gnolabs-demo.srt"), "w") as f:
    f.write("\n".join(srt))
with open(os.path.join(OUT, "chapters.txt"), "w") as f:
    f.writelines(f"{int(t // 60)}:{int(t % 60):02d} {name}\n" for t, name in chapters)

# 7. Final encode: captions burned in, loudness for YouTube.
run(["ffmpeg", "-v", "error", "-y", "-i", os.path.join(OUT, "video.mp4"), "-i", os.path.join(OUT, "mix.wav"),
     "-vf", f"subtitles={os.path.join(OUT, 'captions.ass')},fade=in:st=0:d=0.6,fade=out:st={total - 1.2:.2f}:d=1.2",
     "-af", f"loudnorm=I=-14:TP=-1.5:LRA=11,afade=out:st={total - 1.5:.2f}:d=1.5",
     "-c:v", "libx264", "-crf", "18", "-preset", "slow", "-pix_fmt", "yuv420p", "-r", str(FPS),
     "-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-movflags", "+faststart", "-shortest",
     os.path.join(OUT, "gnolabs-demo.mp4")])
print(f"done: {total:.1f}s, {len(cues)} captions, chapters:")
print(open(os.path.join(OUT, "chapters.txt")).read())
