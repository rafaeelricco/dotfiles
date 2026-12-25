# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "soundfile", "pillow"]
# ///
"""Pictures of sound, for whoever cannot hear it: the wave above, time against pitch below, brighter is louder.

uv run look.py a.wav b.wav [-o out.png] [--cols 4]"""
import sys
sys.dont_write_bytecode = True

import argparse
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

from dsp import SR, todb

LOW, HIGH = 30, 20000
INK = np.array([(8, 8, 12), (34, 20, 74), (104, 30, 110), (186, 52, 86), (238, 116, 48), (252, 206, 92), (255, 255, 236)], float)


def spectrum(x, start, width, rows, w):
    """Power per pixel column and log-spaced row. Low rows use a long window and high rows a short one, as an ear does."""
    f, out = np.geomspace(LOW, HIGH, rows + 1), np.zeros((rows, w))
    for n, a, b in ((8192, 0, 160), (4096, 160, 500), (2048, 500, 2000), (1024, 2000, 6000), (512, 6000, 1e9)):
        at = (start + (np.arange(w) + 0.5) * width / w).astype(int) + 4096 - n // 2
        cut = np.stack([x[i:i + n] for i in at]) * np.hanning(n)
        p = np.abs(np.fft.rfft(cut, 8192)) ** 2 / (np.hanning(n) ** 2).sum()
        c, k = np.concatenate([np.zeros((w, 1)), np.cumsum(p, 1)], 1), f / SR * 8192
        lo, hi = np.floor(k[:-1]).astype(int), np.maximum(np.ceil(k[1:]).astype(int), np.floor(k[:-1]).astype(int) + 1)
        use = (f[:-1] >= a) & (f[:-1] < b)
        out[use] = ((c[:, hi] - c[:, lo]) / (hi - lo) * np.sqrt(f[:-1] * f[1:])).T[use]
    return out


def panel(y, label='', land=None, marks=(), start=0, w=420, h=210, seconds=None, span=75, top=None):
    """One sound. Labels on the left are Hz, ticks below are time from start, green is where it lands. White is its loudest pitch, or top dB."""
    y = y if y.ndim == 2 else np.stack([y, y], 1)
    seconds = seconds or len(y) / SR
    n, wave = int(seconds * SR), 56
    x = np.pad(y[:n].mean(1), (4096, 4096 + max(0, n - len(y)) + 8192))
    side = np.pad((y[:n, 0] - y[:n, 1]) / 2, (4096, 4096 + max(0, n - len(y)) + 8192))
    p = spectrum(x, 0, n, h, w) + spectrum(side, 0, n, h, w)
    v = np.clip(1 + 10 * np.log10(p / (10 ** (top / 10) if top else p.max() + 1e-20) + 1e-12) / span, 0, 1)[::-1] * (len(INK) - 1)
    i = np.minimum(v.astype(int), len(INK) - 2)
    im = Image.new('RGB', (w + 34, h + wave + 30), (24, 24, 28))
    im.paste(Image.fromarray((INK[i] + (INK[i + 1] - INK[i]) * (v - i)[..., None]).astype(np.uint8)), (34, wave + 16))
    d, high = ImageDraw.Draw(im), np.abs(y).max() + 1e-12
    edge = np.linspace(0, n, w + 1).astype(int)
    for k in range(w):
        s = y[edge[k]:max(edge[k] + 1, edge[k + 1])]
        if len(s):
            d.line((34 + k, 16 + wave / 2 - s.max() / high * wave / 2, 34 + k, 16 + wave / 2 - s.min() / high * wave / 2), fill=(120, 190, 255))
    for f in (100, 1000, 10000):
        r = wave + 16 + h - h * np.log(f / LOW) / np.log(HIGH / LOW)
        d.line((30, r, 34, r), fill=(200, 200, 200))
        d.text((2, r - 6), {100: '100', 1000: '1k', 10000: '10k'}[f], fill=(200, 200, 200))
    step = next(s for s in (.01, .02, .05, .1, .2, .5, 1, 2, 5, 10, 20, 60) if seconds / s <= 8)
    for k in range(int(seconds / step + 1e-6) + 1):
        c = 34 + k * step / seconds * w
        d.line((c, h + wave + 16, c, h + wave + 20), fill=(200, 200, 200))
        d.text((c + 2, h + wave + 17), f'{start + k * step:g}', fill=(170, 170, 170))
    for m in ([] if land is None else [land]) + list(marks):
        c = 34 + m / seconds * w
        d.line((c, 16, c, 16 + wave + h), fill=(90, 255, 130) if m == land else (90, 140, 110))
    d.text((36, 2), f'{label}   {todb(high):.1f} dB', fill=(255, 255, 255))
    return im


def sheet(sounds, path, cols=4, **size):
    """sounds is [(samples, label), ...], each with a landing, marks and a start time if it has them"""
    with ThreadPoolExecutor() as pool:
        ims = list(pool.map(lambda sound: panel(*sound, **size), sounds))
    cols = min(cols, len(ims))
    w, h = ims[0].size
    out = Image.new('RGB', (cols * (w + 6), -(-len(ims) // cols) * (h + 6)), (0, 0, 0))
    for i, im in enumerate(ims):
        out.paste(im, (i % cols * (w + 6), i // cols * (h + 6)))
    out.save(path)
    return path


if __name__ == '__main__':
    import soundfile as sf
    from scipy.signal import resample_poly
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('files', nargs='+')
    a.add_argument('-o', '--out', default='sound.png')
    a.add_argument('--cols', type=int, default=4)
    a.add_argument('--width', type=int, default=420)
    a = a.parse_args()
    sounds = []
    for f in a.files:
        y, rate = sf.read(f, always_2d=True)
        sounds.append((y[:, :2] if rate == SR else resample_poly(y[:, :2], SR, rate, axis=0), Path(f).stem, None))
    print(sheet([(y if y.shape[1] == 2 else np.repeat(y, 2, 1), n, l) for y, n, l in sounds], a.out, a.cols, w=a.width))
