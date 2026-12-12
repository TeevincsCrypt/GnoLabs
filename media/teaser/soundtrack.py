"""Original soundtrack for the GnoLabs teaser, synthesized from scratch.

Soft pad chords, a light plucked arpeggio, airy ticks, whooshes on scene
changes, three hits on "build. test. ship." and a chime on the end card.
Usage: python3 soundtrack.py out.wav
"""
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 44100
DUR = 38.0
N = int(SR * DUR)
t = np.arange(N) / SR
rng = np.random.default_rng(7)
BPM = 100
BEAT = 60 / BPM


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


def env_adsr(n, a, d, s, r, sus_len):
    a, d, r = int(a * SR), int(d * SR), int(r * SR)
    sus = max(0, int(sus_len * SR) - a - d)
    e = np.concatenate([
        np.linspace(0, 1, a, endpoint=False),
        np.linspace(1, s, d, endpoint=False),
        np.full(sus, s),
        np.linspace(s, 0, r),
    ])
    return e[:n] if len(e) >= n else np.pad(e, (0, n - len(e)))


def place(buf, sig, start):
    i = int(start * SR)
    if i >= len(buf):
        return
    j = min(len(buf), i + len(sig))
    buf[i:j] += sig[: j - i]


def lowpass(x, f):
    return sosfilt(butter(2, f, "low", fs=SR, output="sos"), x)


def bandpass(x, lo, hi):
    return sosfilt(butter(2, [lo, hi], "band", fs=SR, output="sos"), x)


L = np.zeros(N)
R = np.zeros(N)

# ---- pad: Fmaj7 - Am7 - Dm9 - Bbmaj7, four beats x 3 per chord ----
CHORDS = [[53, 57, 60, 64], [57, 60, 64, 67], [50, 57, 60, 64], [46, 53, 57, 62]]
chord_len = BEAT * 8
k = 0
start = 0.0
while start < DUR:
    notes = CHORDS[k % len(CHORDS)]
    n = int((chord_len + 2.5) * SR)
    tt = np.arange(n) / SR
    e = env_adsr(n, 1.2, 0.8, 0.8, 2.5, chord_len)
    for idx, m in enumerate(notes):
        f = midi(m + 12)
        for det, pan in ((-0.12, 0.3), (0.12, 0.7)):
            ff = f * 2 ** (det / 12)
            v = (np.sin(2 * np.pi * ff * tt) + 0.25 * np.sin(2 * np.pi * 2 * ff * tt) + 0.08 * np.sin(2 * np.pi * 3 * ff * tt)) * e * 0.035
            place(L, v * (1 - pan), start)
            place(R, v * pan, start)
    k += 1
    start += chord_len

# ---- plucked arpeggio (from 5 s to 31.6 s), eighth notes ----
def pluck(f, length=0.9):
    n = int(length * SR)
    tt = np.arange(n) / SR
    e = np.exp(-tt * 6.5)
    return (np.sin(2 * np.pi * f * tt) + 0.35 * np.sin(2 * np.pi * 2 * f * tt) * np.exp(-tt * 12)) * e

step = BEAT / 2
i = 0
x = 5.0
while x < 31.6:
    chord = CHORDS[int(x // chord_len) % len(CHORDS)]
    pattern = [0, 2, 1, 3, 2, 1, 3, 2]
    m = chord[pattern[i % 8]] + 24
    amp = 0.06 if i % 2 == 0 else 0.04
    ramp = min(1.0, (x - 5.0) / 3.0)
    p = pluck(midi(m)) * amp * ramp
    pan = 0.35 + 0.3 * ((i * 37) % 10) / 10
    place(L, p * (1 - pan), x)
    place(R, p * pan, x)
    i += 1
    x += step

# ---- airy ticks on the off-beats (10 s to 31.6 s) ----
tick_noise = bandpass(rng.standard_normal(int(0.06 * SR)), 6000, 12000)
tick = tick_noise * np.exp(-np.arange(len(tick_noise)) / SR * 70) * 0.05
x = 10.0 + BEAT / 2
while x < 31.6:
    place(L, tick * 0.8, x)
    place(R, tick, x + 0.004)
    x += BEAT

# ---- soft pulse (low sine thump) on beats, 14.8 s to 31.6 s ----
def thump(f0=70, length=0.35, amp=0.12):
    n = int(length * SR)
    tt = np.arange(n) / SR
    f = f0 * (1 + 1.2 * np.exp(-tt * 30))
    ph = 2 * np.pi * np.cumsum(f) / SR
    return np.sin(ph) * np.exp(-tt * 11) * amp

x = 14.8
while x < 31.6:
    th = thump()
    place(L, th, x)
    place(R, th, x)
    x += BEAT * 2

# ---- whooshes on scene changes ----
def whoosh(length=1.0, amp=0.09):
    n = int(length * SR)
    noise = rng.standard_normal(n)
    tt = np.arange(n) / n
    out = np.zeros(n)
    # sweep a band upwards in chunks
    chunks = 24
    for c in range(chunks):
        a, b = c * n // chunks, (c + 1) * n // chunks
        lo = 400 + 3000 * (c / chunks)
        out[a:b] = bandpass(noise[a:b], lo, lo * 2.2)
    e = np.sin(np.pi * tt) ** 2
    return out * e * amp

for at in (5.0, 9.8, 14.8, 20.0, 23.6, 28.6, 31.6):
    w = whoosh()
    place(L, w, at - 0.55)
    place(R, w[::-1] * 0.0 + w, at - 0.53)

# ---- "build. test. ship." hits ----
for j, at in enumerate((31.9, 32.25, 32.6)):
    th = thump(f0=55 + 10 * j, length=0.6, amp=0.22)
    place(L, th, at)
    place(R, th, at)
    b = pluck(midi(72 + [0, 4, 7][j]), 1.4) * 0.07
    place(L, b, at)
    place(R, b, at + 0.01)

# ---- end card: low swell and a chime chord ----
n = int(4.0 * SR)
tt = np.arange(n) / SR
boom = np.sin(2 * np.pi * (45 + 25 * np.exp(-tt * 3)) * tt) * np.exp(-tt * 1.6) * 0.22
place(L, boom, 34.0)
place(R, boom, 34.0)
for j, m in enumerate((77, 81, 84, 88)):
    c = pluck(midi(m), 3.5) * 0.05
    place(L, c * (0.6 if j % 2 else 0.4), 34.05 + j * 0.06)
    place(R, c * (0.4 if j % 2 else 0.6), 34.05 + j * 0.06)

# ---- room: short reverb from decaying noise ----
ir_len = int(1.6 * SR)
ir = rng.standard_normal(ir_len) * np.exp(-np.arange(ir_len) / SR * 3.2)
ir = lowpass(ir, 5000)
ir /= np.sqrt(np.sum(ir ** 2))
wetL = fftconvolve(L, ir)[:N]
wetR = fftconvolve(R, ir[::-1] * 0 + np.roll(ir, 211))[:N]
L = 0.78 * L + 0.32 * wetL
R = 0.78 * R + 0.32 * wetR

# ---- master: fade in/out, normalise, gentle limit ----
fade = np.ones(N)
fi, fo = int(0.4 * SR), int(2.0 * SR)
fade[:fi] = np.linspace(0, 1, fi)
fade[-fo:] = np.linspace(1, 0, fo)
mix = np.stack([L, R], axis=1) * fade[:, None]
mix /= np.max(np.abs(mix)) + 1e-9
mix = np.tanh(mix * 1.15) * 0.85
wavfile.write(sys.argv[1] if len(sys.argv) > 1 else "soundtrack.wav", SR, (mix * 32767).astype(np.int16))
print("ok", DUR, "s")
