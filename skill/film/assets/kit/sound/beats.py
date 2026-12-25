# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy"]
# ///
"""Finds the clock of a finished track, so a picture can be cut to it.

uv run beats.py <project> [song] [bpm]   writes out/beats.json. Without a song it takes the one film.json names under music. Give bpm when the tempo comes out at half or double

When half beats are hit as hard as beats, as with an offbeat bass, the two can be taken for each other, and a warning says so. A time that is known
to be the first beat of a bar settles it: music { file, at, one: 7.845 } in film.json, in seconds of the film.

bpm, steady (one tempo from start to end), beats and bars in seconds of the film, drops (bars where the music comes in much louder), lufs of each bar,
env: low, mid and high at 60 a second, 0 to 1, for a picture that moves with the song"""
import sys
sys.dont_write_bytecode = True

import json
import subprocess
from pathlib import Path

import numpy as np
from scipy import ndimage

from dsp import SR, high, meter, ns, stereo

HOP, WIN, FPS = 480, 1536, 100.0
LATENCY = .0055                                              # the flux peaks this long after the attack


def spectrum(m):
    """10 ms magnitude frames in 48 log bands, 40 Hz - 16 kHz, and the FFT itself for the chroma"""
    x = np.pad(m, (WIN // 2, WIN))
    F = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x, WIN)[::HOP] * np.hanning(WIN)))
    e = np.geomspace(40, 16000, 49)
    f = np.fft.rfftfreq(WIN, 1 / SR)
    B = np.stack([F[:, (f >= a) & (f < b)].sum(1) if ((f >= a) & (f < b)).any() else F[:, np.argmin(abs(f - (a * b) ** .5))] for a, b in zip(e, e[1:])], 1)
    return B, np.sqrt(e[1:] * e[:-1])


def flux(B, c):
    """rise per band in log level: kicks, claps and notes all count alike however loud they are"""
    X = np.log1p(200 * B / (np.quantile(B, .98) + 1e-12))
    d = np.maximum(0, X - np.vstack([X[:2], X[:-2]]))
    norm = lambda v: np.maximum(0, v - ndimage.uniform_filter1d(v, 60)) / (v.std() + 1e-9)
    return norm(d.sum(1)), norm(d[:, c < 130].sum(1))


LEVELS = ((1, 1.0), (2, .8), (4, .5), (.5, .5), (.25, .5))     # beat, eighth, sixteenth, half bar, bar: only the true tempo has them all


def tempo(o, lo=62, hi=188):
    """the pulse whose whole metre has Fourier lines, under a wide bell around 118 bpm"""
    N = 1 << 19                                              # 0.0002 Hz a bin
    F = ndimage.maximum_filter1d(np.abs(np.fft.rfft(o, N)), int(.8 * N / len(o)) | 1)
    E = lambda f: F[np.round(f * N / FPS).astype(int)]
    f = np.arange(lo, hi, .05) / 60
    s = sum(w * E(k * f) for k, w in LEVELS) * np.exp(-.5 * (np.log2(f * 60 / 118) / .7) ** 2)
    return f[s.argmax()] * 60


def comb(o, bpm):
    """tempo and phase of the evenly spaced teeth that catch the most onset, and how far they stand out"""
    t = np.arange(len(o)) / FPS
    best = (0, bpm, 0.0)
    for span, steps, d in ((.012, 49, .008), (.0008, 17, .004), (.0002, 13, .002)):
        for b in best[1] * (1 + np.linspace(-span, span, steps)):
            p = 60 / b
            ph = np.arange(0, p, d)
            k = np.arange(int(t[-1] / p) - 1) * p
            v = np.interp((ph[:, None] + k).ravel(), t, o).reshape(len(ph), -1).mean(1)
            if v.max() > best[0]:
                best = (v.max(), b, ph[v.argmax()], v.max() / (np.median(v) + 1e-9))
    return best[1:]


def track(o, bpm, tight=90.0):
    """Ellis's dynamic programme: the beat chain that catches the most onset while keeping its step near the tempo"""
    p = 60 * FPS / bpm
    lag = np.arange(int(p * .6), int(p * 1.6) + 1)
    pen = -tight * np.log(lag / p) ** 2
    C, prev = o.copy(), np.full(len(o), -1)
    for i in range(lag[-1], len(o)):
        v = C[i - lag] + pen
        k = v.argmax()
        C[i], prev[i] = o[i] + v[k], i - lag[k]
    i = len(o) - int(p) + C[-int(p):].argmax()
    out = []
    while i >= 0:
        out.append(i)
        i = prev[i]
    return np.array(out[::-1]) / FPS


def read(path):
    """Any audio or video file as 48 kHz stereo."""
    p = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-vn', '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True)
    if p.returncode:
        sys.exit(f'{path} cannot be read: {p.stderr.decode(errors="replace").strip()[-300:]}')
    return np.frombuffer(p.stdout, '<f4').reshape(-1, 2).astype(float)


def clock(y, hint=None, one=None):
    """hint: a tempo in bpm, when the track could be read at half or double (slow songs, drum and bass)"""
    m = y.mean(1)
    B, c = spectrum(m)
    o, low = flux(B, c)
    o = ndimage.gaussian_filter1d(o + 1.5 * low, 1.0)
    bpm, ph, clear = comb(o, tempo(o, *((hint * .94, hint * 1.06) if hint else (62, 188))))
    steady = bool(clear > 2.2)                               # a produced track has one tempo: use the grid, not the jitter
    if one is not None and steady:
        ph = (one + LATENCY) % (60 / bpm)
    teeth = lambda p: np.interp(np.arange(p, len(o) / FPS, 60 / bpm), np.arange(len(o)) / FPS, o).mean()
    rival = float(teeth((ph + 30 / bpm) % (60 / bpm)) / (teeth(ph) + 1e-9))
    b = ph + 60 / bpm * np.arange(int((len(m) / SR - ph) * bpm / 60) + 1) if steady else track(o, bpm)
    b = b - LATENCY
    b = b[b > -.02].clip(0)
    ix = np.minimum((b * FPS).astype(int), len(B) - 1)
    # the bar: chords change and the kick is strongest on one beat in four
    ch = chroma(m)
    d = np.array([1 - np.dot(u, v) for u, v in zip(beatmean(ch, ix)[:-1], beatmean(ch, ix)[1:])])
    d = np.r_[0, d][: len(b)]
    lo = np.array([low[max(0, i - 2): i + 5].max() for i in ix])
    s = [np.median(d[j::4]) / (d.std() + 1e-9) + .35 * lo[j::4].mean() / (lo.mean() + 1e-9) for j in range(4)]
    j = int(np.argmax(s)) if one is None else int(np.argmin(abs(b - one))) % 4
    bars = b[j::4]
    L = meter(y, .4, .1)
    lb = np.array([L[int(a * 10): max(int(a * 10) + 1, int(z * 10) - 3)].mean() for a, z in zip(bars, np.r_[bars[1:], len(m) / SR]) if int(a * 10) < len(L)])
    up = np.array([0, 0] + [lb[i] - lb[i - 2: i].mean() if lb[i: i + 4].mean() > np.quantile(lb, .9) - 2.5 else 0 for i in range(2, len(lb) - 1)] + [0])
    drops = [round(float(bars[i]), 3) for i in range(len(up)) if up[i] > 2.5 and up[i] == up[max(0, i - 3): i + 4].max()]
    T = np.arange(int(len(m) / SR * 60)) / 60
    env = {}
    for n, (a, z) in dict(low=(20, 130), mid=(300, 3000), high=(5000, 16000)).items():
        v = B[:, (c >= a) & (c < z)].sum(1)
        v = v / (np.quantile(v, .985) + 1e-9)
        env[n] = np.round(np.interp(T, np.arange(len(v)) / FPS, v).clip(0, 1), 3).tolist()
    return dict(bpm=round(float(bpm), 3), steady=steady, clear=round(float(clear), 1), rival=round(rival, 2), beats=np.round(b, 4).tolist(), bars=np.round(bars, 4).tolist(), lufs=np.round(lb, 1).tolist(),
                drops=drops, seconds=round(len(m) / SR, 3), env=dict(fps=60, **env))


def chroma(m):
    x = np.pad(high(m, 90), (4096, 8192))
    F = np.abs(np.fft.rfft(np.lib.stride_tricks.sliding_window_view(x, 8192)[::HOP] * np.hanning(8192)))
    f = np.fft.rfftfreq(8192, 1 / SR)
    on = (f > 100) & (f < 2000)
    p = np.round(12 * np.log2(f[on] / 440)).astype(int) % 12
    return np.stack([F[:, on][:, p == k].sum(1) for k in range(12)], 1)


def beatmean(X, ix):
    Y = np.stack([X[a: max(a + 1, z)].mean(0) for a, z in zip(ix, np.r_[ix[1:], len(X)])])
    return Y / (np.linalg.norm(Y, axis=1, keepdims=True) + 1e-9)


def main(folder, song=None, bpm=None):
    folder = Path(folder).resolve()
    film = json.loads((folder / 'film.json').read_text('utf-8-sig'))
    named = film.get('music')
    named = named[0] if isinstance(named, list) and named else named or {}
    named = {'file': named} if isinstance(named, str) else named
    if not (song or named.get('file')):
        sys.exit('film.json names no track under music; name one there or give the file')
    path, at = (Path(song), 0.0) if song else (folder / named['file'], float(named.get('at', 0)))
    if not path.exists():
        sys.exit(f'there is no {path}')
    found = clock(read(path), float(bpm) if bpm else None, None if named.get('one') is None else float(named['one']) - at)
    late = lambda v: [round(t + at, 4) for t in v]
    found |= {k: late(found[k]) for k in ('beats', 'bars', 'drops')} | {'at': at}
    out = folder / 'out' / 'beats.json'
    out.parent.mkdir(exist_ok=True)
    out.write_text(json.dumps(found), 'utf-8')
    print(out)
    print(f"{found['bpm']} beats a minute{'' if found['steady'] else ', not steady: use the list of beats and not a grid'}, {len(found['beats'])} beats, first bar at {found['bars'][0]:.3f} s")
    if found['rival'] > 0.55 and named.get('one') is None:
        print('warning: half beats are hit nearly as hard as beats, so all times may be half a beat off. Compare them with a word or a hit you know, and give music.one')
    print('drops', *(f'{t:.3f}' for t in found['drops'])) if found['drops'] else print('no bar comes in much louder than the ones before it')


if __name__ == '__main__':
    main(*sys.argv[1:4])
