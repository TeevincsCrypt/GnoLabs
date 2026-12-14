"""Calm background music for the GnoLabs demo video, synthesized from scratch.

Soft pad chords with a light plucked arpeggio and airy ticks, at a steady
low level so a voiceover sits on top. Any length.
Usage: python3 bgm.py out.wav <seconds>
"""
import sys

import numpy as np
from scipy.io import wavfile
from scipy.signal import butter, fftconvolve, sosfilt

SR = 48000
DUR = float(sys.argv[2]) if len(sys.argv) > 2 else 300.0
N = int(SR * DUR)
rng = np.random.default_rng(11)
BPM = 88
BEAT = 60 / BPM


def midi(n):
    return 440.0 * 2 ** ((n - 69) / 12)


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

# Pad: Fmaj7 - Am7 - Dm9 - Bbmaj7 - Gm7 - C6, two bars each.
CHORDS = [[53, 57, 60, 64], [57, 60, 64, 67], [50, 57, 60, 64], [46, 53, 57, 62], [55, 58, 62, 65], [48, 55, 57, 64]]
chord_len = BEAT * 8
k = 0
start = 0.0
while start < DUR:
    notes = CHORDS[k % len(CHORDS)]
    n = int((chord_len + 3.0) * SR)
    tt = np.arange(n) / SR
    a, r = int(1.8 * SR), int(3.0 * SR)
    e = np.ones(n)
    e[:a] = np.linspace(0, 1, a)
    e[-r:] = np.linspace(1, 0, r)
    e *= 0.85
    for m in notes:
        f = midi(m + 12)
        for det, pan in ((-0.1, 0.3), (0.1, 0.7)):
            ff = f * 2 ** (det / 12)
            v = (np.sin(2 * np.pi * ff * tt) + 0.22 * np.sin(2 * np.pi * 2 * ff * tt)) * e * 0.03
            place(L, v * (1 - pan), start)
            place(R, v * pan, start)
    k += 1
    start += chord_len


def pluck(f, length=1.1):
    n = int(length * SR)
    tt = np.arange(n) / SR
    return (np.sin(2 * np.pi * f * tt) + 0.3 * np.sin(2 * np.pi * 2 * f * tt) * np.exp(-tt * 12)) * np.exp(-tt * 5.5)


# Arpeggio on eighth notes, thinning out every fourth chord for breathing room.
step = BEAT / 2
i = 0
x = 4.0
pattern = [0, 2, 1, 3, 2, 1, 3, 2]
while x < DUR - 3:
    ci = int(x // chord_len)
    if ci % 4 != 3 or i % 2 == 0:
        chord = CHORDS[ci % len(CHORDS)]
        m = chord[pattern[i % 8]] + 24
        amp = (0.045 if i % 2 == 0 else 0.03) * min(1.0, (x - 4.0) / 4.0)
        p = pluck(midi(m)) * amp
        pan = 0.35 + 0.3 * ((i * 37) % 10) / 10
        place(L, p * (1 - pan), x)
        place(R, p * pan, x)
    i += 1
    x += step

# Airy ticks on the off-beats.
tick_noise = bandpass(rng.standard_normal(int(0.05 * SR)), 6000, 12000)
tick = tick_noise * np.exp(-np.arange(len(tick_noise)) / SR * 80) * 0.03
x = 8.0 + BEAT / 2
while x < DUR - 3:
    place(L, tick * 0.8, x)
    place(R, tick, x + 0.004)
    x += BEAT

# Room reverb.
ir_len = int(1.8 * SR)
ir = rng.standard_normal(ir_len) * np.exp(-np.arange(ir_len) / SR * 3.0)
ir = lowpass(ir, 4500)
ir /= np.sqrt(np.sum(ir ** 2))
L = 0.78 * L + 0.32 * fftconvolve(L, ir)[:N]
R = 0.78 * R + 0.32 * fftconvolve(R, np.roll(ir, 233))[:N]

fade = np.ones(N)
fi, fo = int(1.5 * SR), int(4.0 * SR)
fade[:fi] = np.linspace(0, 1, fi)
fade[-fo:] = np.linspace(1, 0, fo)
mix = np.stack([L, R], axis=1) * fade[:, None]
mix /= np.max(np.abs(mix)) + 1e-9
mix = np.tanh(mix * 1.1) * 0.8
wavfile.write(sys.argv[1] if len(sys.argv) > 1 else "bgm.wav", SR, (mix * 32767).astype(np.int16))
print("ok", DUR, "s")
