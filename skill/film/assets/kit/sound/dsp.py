"""Sound as arrays, 48000 samples a second. Mono is (n,), stereo is (n, 2). Anything random takes a generator from rng()."""
import re
from functools import lru_cache
from itertools import product

import numpy as np
from scipy import fft, interpolate, ndimage, signal

SR = 48000
TAU = 2 * np.pi


def rng(seed=0, k=0):
    return np.random.default_rng([int(seed) & 0x7FFFFFFF, k])


def at(seconds):
    return int(round(seconds * SR))


def ns(seconds):
    """How many samples a sound of this length has, at least one."""
    return max(1, at(seconds))


def tt(seconds):
    return np.arange(ns(seconds)) / SR


def db(x):
    return 10.0 ** (np.asarray(x, float) / 20)


def todb(x, floor=1e-9):
    return 20 * np.log10(np.maximum(np.abs(x), floor))


def stereo(x):
    return x if x.ndim == 2 else np.stack([x, x], 1)


# ---- notes
NOTE = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}


def pitch(name):
    """Half tones from C up to a note without an octave, such as 'F#'."""
    return NOTE[name[0].upper()] + name.count('#') - name[1:].count('b')


def midi(note):
    """'Eb3' is 51 and C4 is 60. A number is already one."""
    if not isinstance(note, str):
        return float(note)
    parts = re.fullmatch(r'([A-Ga-g])([#b]*)(-?\d+)', note.strip())
    if not parts:
        raise ValueError(f'{note!r} is not a note. Write it with its octave, like A4 or Eb3')
    return float(pitch(parts[1] + parts[2]) + 12 * (int(parts[3]) + 1))


def hz(note):
    return 440.0 * 2 ** ((midi(note) - 69) / 12)


def tonic(key):
    """The first note of a key in half tones above C, and whether the key is minor. 'A minor' may also be written Am, and C is C major."""
    parts = re.fullmatch(r'([A-Ga-g][#b]?) *([A-Za-z]*)', str(key).strip())
    kind = {'m': 'minor', 'min': 'minor', 'M': 'major', 'maj': 'major', '': 'major'}.get(parts[2], parts[2].lower()) if parts else None
    if kind not in ('minor', 'major'):
        raise ValueError(f'{key!r} is not a key. Write it like A minor, F# minor or Eb major')
    return pitch(parts[1]) % 12, kind == 'minor'


# ---- levels over time
def ramp(t, a):
    """0 to 1 over a seconds, round at both ends."""
    return 0.5 - 0.5 * np.cos(np.pi * np.clip(t / max(a, 1e-6), 0, 1))


def dies(t, tau, attack=0.0005):
    return ramp(t, attack) * np.exp(-np.maximum(t - attack, 0) / tau)


def curve(t, *points):
    """A gain that runs in straight lines of dB through (second, dB) points."""
    x, y = zip(*points)
    return db(np.interp(t, x, y))


def times(y, gain):
    return y * (gain[:, None] if y.ndim == 2 else gain)


def fade(y, a=0.001, b=0.01):
    """Rounds off both ends, so nothing starts or stops with a step."""
    y, a, b = np.array(y, float), min(ns(a), len(y)), min(ns(b), len(y))
    y[:a] = times(y[:a], ramp(np.arange(a) / a, 1))
    y[len(y) - b:] = times(y[len(y) - b:], ramp(np.arange(b)[::-1] / b, 1))
    return y


def add(out, y, at=0, gain=1.0):
    """Adds y into out from sample at. What falls outside is dropped."""
    a, b = max(0, at), min(len(out), at + len(y))
    if b > a:
        out[a:b] += gain * (stereo(y) if out.ndim == 2 else y)[a - at:b - at]
    return out


# ---- filters
@lru_cache(4096)
def _sos(kind, f, order):
    f = tuple(float(np.clip(v, 8, SR * 0.47)) for v in f)
    return signal.butter(order, f if len(f) > 1 else f[0], kind, fs=SR, output='sos')


def low(x, f, order=2):
    return signal.sosfilt(_sos('lowpass', (f,), order), x, axis=0)


def high(x, f, order=2):
    return signal.sosfilt(_sos('highpass', (f,), order), x, axis=0)


def band(x, a, b, order=2):
    return signal.sosfilt(_sos('bandpass', (a, b), order), x, axis=0)


def bell(x, f, gain, q=1.0):
    """Lifts or lowers the region around f by gain dB."""
    a, w = 10 ** (gain / 40), TAU * f / SR
    k, c = np.sin(w) / (2 * q), -2 * np.cos(w)
    return signal.lfilter(np.array([1 + k * a, c, 1 - k * a]) / (1 + k / a), np.array([1 + k / a, c, 1 - k / a]) / (1 + k / a), x, axis=0)


# ---- noise
def hump(f, top, below=6, above=6):
    """The loudness of pitches f around a top, falling by so many dB an octave on each side."""
    o = np.log2(np.maximum(f, 1) / top)
    return db(-np.where(o < 0, -below * o, above * o) - 3 + 3 * np.exp(-(o / 0.5) ** 2))


def shaped(n, gain, g, size=1024):
    """Noise whose colour moves. gain(f, t) is the loudness of every pitch f at every time t, both already lined up as a grid."""
    hop = size // 4
    rows = -(-n // hop) + 4
    f, t = fft.rfftfreq(size, 1 / SR)[None], (np.arange(rows)[:, None] - 1) * hop / SR
    x = (g.standard_normal((rows, size // 2 + 1)) + 1j * g.standard_normal((rows, size // 2 + 1))) * gain(f, np.maximum(t, 0))
    x[:, 0] = 0
    y = fft.irfft(x, size, 1) * (signal.windows.hann(size, False) * np.sqrt(size / 3))
    out = np.zeros((rows + 4) * hop)
    for k in range(4):
        part = y[k::4].ravel()
        out[k * hop:k * hop + len(part)] += part
    return out[3 * hop:3 * hop + n]


def wander(n, rate, g):
    """A slow random curve between -1 and 1 that turns about rate times a second."""
    turns = n / SR * rate
    x = np.linspace(0, turns, int(16 * turns) + 4)
    knots = np.arange(-3, int(turns) + 5)
    return np.interp(np.arange(n) * rate / SR, x, np.tanh(interpolate.make_interp_spline(knots, g.standard_normal(len(knots)))(x)))


def level(x, seconds=0.02):
    """How loud it is around each moment."""
    n = max(3, ns(seconds) | 1)
    p = np.square(x) if x.ndim == 1 else np.square(x).mean(1)
    return np.sqrt(np.maximum(ndimage.uniform_filter1d(ndimage.uniform_filter1d(p, n, mode='constant'), n, mode='constant'), 1e-18))


def steady(x, seconds=0.02):
    """Takes the chance ups and downs out of noise, so that a level drawn over it is the level that is heard."""
    return times(x, 1 / (level(weigh(x), seconds) + 1e-7))


def unit(x, seconds=0.01):
    """Sets the loudest moment to 0 dB, so layers can be balanced by ear numbers."""
    return x / (level(x, seconds).max() + 1e-12)


# ---- filters that change all the time
FRAME, HOP = 2048, 512


def frames(y):
    """The spectrum of every HOP samples of a stereo sound, some at a time: which rows, and rows x ears x pitches."""
    n, w = -(-len(y) // HOP) + 4, np.sqrt(signal.windows.hann(FRAME, False))
    x = np.lib.stride_tricks.sliding_window_view(np.pad(y, ((FRAME - HOP, 2 * FRAME), (0, 0))), FRAME, axis=0)
    for k in range(0, n, 256):
        rows = np.arange(k, min(n, k + 256))
        yield rows, fft.rfft(x[rows * HOP] * w, axis=2)


def moments(y):
    """The second in the middle of each row of frames(y)."""
    return ((np.arange(-(-len(y) // HOP) + 4) + 1) * HOP - FRAME / 2) / SR


def recolour(y, gain):
    """Plays y through a gain for every row and every pitch of frames(y)."""
    out, w = np.zeros((len(y) + 4 * FRAME, 2)), np.sqrt(signal.windows.hann(FRAME, False))[:, None] / 2
    for rows, z in frames(y):
        for r, part in zip(rows, fft.irfft(z * gain[rows][:, None], FRAME, 2).transpose(0, 2, 1) * w):
            out[r * HOP:r * HOP + FRAME] += part
    return out[FRAME - HOP:FRAME - HOP + len(y)]


# ---- bodies
def modes(seconds, f, tau, a, g=None):
    """What a body answers when it is hit once: tones that start together and each die in their own time.
    With g each tone starts at its own place in its swing, as in a body that is not a tuned bar."""
    t = tt(seconds)
    y = np.zeros(len(t))
    for f1, d, a1 in zip(*(np.ravel(v) for v in np.broadcast_arrays(f, tau, a))):
        if 10 < f1 < SR * 0.45:
            s = t[:ns(9 * d)]
            y[:len(s)] += a1 * np.exp(-s / d) * np.sin(TAU * f1 * s + (g.uniform(0, TAU) if g else 0))
    return y * ramp(seconds - t, 0.2 * seconds)


def pulse(ms, g=None, grit=0.0):
    """The push of one contact. A short one is hard and bright, a long one soft and dull. Grit roughens it."""
    n = max(3, int(ms * SR / 1000))
    y = np.sin(np.pi * (np.arange(n) + 0.5) / n) ** 2
    return y if g is None else y * (1 - grit + grit * g.standard_normal(n))


def strike(body, hit):
    return signal.fftconvolve(body, hit)[:len(body)]


def fall(t, start, end, tau):
    """The phase of a tone that drops from start Hz to end Hz."""
    return TAU * (end * t + (start - end) * tau * (1 - np.exp(-t / tau)))


def warm(x, drive=1.0):
    return np.tanh(x * drive) / np.tanh(drive)


# ---- place and room
def pan(x, p=0.0):
    """-1 is left and 1 is right. p can move."""
    a = (np.clip(p, -1, 1) + 1) * np.pi / 4
    return np.stack([x * np.cos(a), x * np.sin(a)], 1) * np.sqrt(2)


# seconds to fall 60 dB, the pitch where the walls start to swallow, metres, how far the tail lags
ROOMS = {
    'close': (0.24, 3500, (2.9, 2.3, 2.4), 0.004),
    'room': (0.5, 3200, (5.6, 4.3, 2.8), 0.012),
    'plate': (1.5, 5200, None, 0.006),
    'hall': (2.8, 2600, (21.0, 14.0, 9.0), 0.035),
}


def _walls(size, n, soak=0.72, ears=0.18):
    """The first reflections in a box, for two ears. Each bounce is a little weaker and duller."""
    size = np.array(size)
    me, it = size * (0.44, 0.37, 0.52), size * (0.44, 0.37, 0.52) + (0.35, 0.8, -0.3)
    k = np.array(list(product(range(-3, 4), repeat=3)))
    out = np.zeros((6, n, 2))
    straight = np.linalg.norm(it - me)
    for flip in product((0, 1), repeat=3):
        bounces = np.abs(2 * k - flip).sum(1)
        at = 2 * k * size + np.where(flip, -it, it)
        for ear in (0, 1):
            d = np.linalg.norm(at - me - np.array([(ear - 0.5) * ears, 0, 0]), axis=1)
            i = ((d - straight) / 343 * SR).astype(int)
            ok = (bounces > 0) & (bounces < 7) & (i >= 0) & (i < n)
            np.add.at(out, (bounces[ok] - 1, i[ok], ear), soak ** bounces[ok] * straight / d[ok])
    return sum(low(out[b], 9000 / (b + 1) ** 0.8, 1) for b in range(6))


@lru_cache(None)
def space(name):
    """What a room answers to a clap, without the clap itself. Its energy is 1."""
    seconds, dull, size, lag = ROOMS[name]
    g, n = rng(41, sum(map(ord, name))), ns(seconds * 1.15)

    def dying(f, t):
        rt = seconds * (0.22 + 0.78 / (1 + (f / dull) ** 1.4)) * (1 - 0.25 * (f < 160))
        return 10 ** (-3 * t / rt) * hump(f, 420, 3.2, 1.7) * ramp(t, lag)
    mid, side = shaped(n, dying, g), high(shaped(n, dying, g), 240)
    tail = np.stack([mid + 0.8 * side, mid - 0.8 * side], 1)
    tail /= np.sqrt(np.square(tail).sum(0).mean())
    if size:
        early = _walls(size, min(n, ns(0.12)))
        tail[:len(early)] += 1.1 * early / np.sqrt(np.square(early).sum(0).mean())
    tail = fade(high(tail, 90), 0, 0.03 * seconds)
    return (tail / np.sqrt(np.square(tail).sum(0).mean())).astype(np.float32)


def room(y, name='close', wet=-14):
    """Puts a sound in a room. wet is how far the room stands under the sound itself, in dB."""
    y, ir = stereo(y), space(name)
    out = np.concatenate([y, np.zeros((len(ir), 2))])
    back = signal.oaconvolve(y, ir, axes=0) if len(y) > 4 * len(ir) else signal.fftconvolve(y, ir, axes=0)
    out[:len(back)] += db(wet) * back
    return out


# ---- measuring
def weigh(y):
    """The filter of ITU-R BS.1770 at 48 kHz: how loud each part is to an ear."""
    y = signal.lfilter([1.53512485958697, -2.69169618940638, 1.19839281085285], [1, -1.69065929318241, 0.73248077421585], stereo(y), axis=0)
    return signal.lfilter([1, -2, 1], [1, -1.99004745483398, 0.99007225036621], y, axis=0)


def meter(y, block=0.4, step=0.1):
    """Loudness of every block in LUFS. Blocks start every step seconds."""
    p = np.concatenate([[0], np.cumsum(np.square(weigh(y)).sum(1))])
    n, h = ns(block), ns(step)
    a = np.arange(0, max(1, len(y) - n + 1), h)
    return -0.691 + 10 * np.log10((p[np.minimum(a + n, len(y))] - p[a]) / n + 1e-12)


def loudness(y):
    """Of the whole, as broadcasters measure it: pauses do not count."""
    b = meter(y)
    p = 10 ** (b[b > -70] / 10)
    if not len(p):
        return -120.0
    return float(10 * np.log10(p[p > 0.1 * p.mean()].mean()))


def spread(y):
    """How far apart the soft and the loud parts are, in LU."""
    b = meter(y, 3.0, 0.1)
    b = b[b > -70]
    b = b[b > 10 * np.log10((10 ** (b / 10)).mean()) - 20] if len(b) else b
    return float(np.percentile(b, 95) - np.percentile(b, 10)) if len(b) > 1 else 0.0


def between(y):
    """The highest value the wave reaches at every sample or on the way to the next one."""
    n = len(y)
    return np.abs(signal.resample_poly(stereo(y), 4, 1, axis=0, window=('kaiser', 6.0))[:4 * n]).reshape(n, 4, 2).max((1, 2))


def truepeak(y):
    return float(todb(between(y).max()))
