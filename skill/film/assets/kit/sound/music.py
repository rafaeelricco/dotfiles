"""Tools to write an original track around a film.

A film's score is <project>/sound/score.py with one function, def score(m). m is made by track() below.
Short way, a finished style that turns where the picture turns:
    m.house([(0, 'intro'), (6.2, 'drop'), (20, 'break'), (28, 'drop'), (41, 'end')], key='E minor')
    key moves the chords of the style. Chords of your own, chords='Em9 Cmaj9 G D/F#', are played as written.
Long way, section by section:
    for s in m.sections([(0, 'intro'), (8, 'drop'), (24, 'end')], bpm=110):
        m.drums(s, kick='x...x...x...x...', clap='....x.......x...')
        m.chords(s, 'Am9 Fmaj9 C G', sound='pad')
A bar has 16 steps. In a drum pattern x is a full hit, o a softer one, g a ghost and . a rest."""
from concurrent.futures import ThreadPoolExecutor
from functools import lru_cache, partial
from inspect import signature
from types import SimpleNamespace

import fx
from dsp import *
from fx import burst, jitter, stack

STEPS = 16


# ---- waves
@lru_cache(None)
def _cycle(top, tilt, odd=False):
    """One turn of a wave with this many overtones, each weaker by h ** -tilt."""
    h = np.arange(1, top + 1)
    s = np.zeros(2049, complex)
    s[1:top + 1] = -2048j * h ** -float(tilt) * (h % 2 if odd else 1) * (1 - ramp(h - 0.55 * top, 0.5 * top))
    c = fft.irfft(s, 4096)
    return np.append(c, c[0])


def _osc(turns, cycle):
    x = (turns % 1) * 4096
    i = x.astype(np.int32)
    return cycle[i] + (x - i) * (cycle[i + 1] - cycle[i])


def _swarm(f, n, cents, cycle, g, wide=0.8, shake=0.0):
    """The same note from several players a little apart. shake is how far each moves around the note, as a share of its pitch."""
    t = np.arange(n) / SR
    y = np.zeros((n, 2))
    for k, c in enumerate(cents):
        turns = f * 2 ** (c / 1200) * t + g.uniform()
        if shake:
            rate = g.uniform(4.8, 5.8)
            turns = turns + f * shake * ramp(t - 0.2, 0.6) * np.sin(TAU * rate * t + g.uniform(0, 6)) / (TAU * rate)
        y += pan(_osc(turns, cycle), wide * (k / max(1, len(cents) - 1) * 2 - 1) * (-1) ** (k // 2))
    return y / np.sqrt(len(cents))


def _held(n, attack, release):
    """A level for a note of n samples that is let go at the end."""
    t = np.arange(n) / SR
    return ramp(t, attack) * ramp(n / SR - t, release)


# ---- instruments: note (60 is C4), seconds it is held, loudness 0 to 1, seed. Each may ring on after it is let go.
def pad(note, seconds, loud, seed):
    g, f, n = rng(seed, int(note)), hz(note), ns(seconds + 0.7)
    y = _swarm(f, n, (-11, -4, 0, 5, 12), _cycle(max(3, int(min(40, 8000 / f))), 1.2), g)
    return times(y, _held(n, min(0.35, 0.4 * seconds), 0.75)) * loud


def strings(note, seconds, loud, seed):
    g, f, n = rng(seed, int(note) + 200), hz(note), ns(seconds + 0.9)
    y = _swarm(f, n, (-9, -5, -2, 2, 6, 10), _cycle(max(4, int(min(60, 10000 / f))), 1.1), g, 0.9, 0.006)
    bow = np.stack([band(g.standard_normal(n), 1800, 5200, 1) for _ in range(2)], 1) * 0.03
    y = bell(bell(bell(low(y + bow, 4200, 1), 310, 4, 1.2), 720, 3, 1.4), 2300, 2.5, 1.0)
    t = np.arange(n) / SR
    return times(y, _held(n, min(0.7, 0.5 * seconds), 0.9) * (0.75 + 0.25 * ramp(t, 0.7 * seconds))) * loud


def bow(note, seconds, loud, seed):
    """Many players, one short stroke each."""
    g, f, n = rng(seed, int(note) + 300), hz(note), ns(0.5)
    t = np.arange(n) / SR
    wave = _swarm(f, n, (-8, -4, 0, 4, 9), _cycle(max(4, int(min(50, 9000 / f))), 1.0), g, 0.8)
    y = low(wave, 1100) + times(low(wave, 5000) - low(wave, 1100), np.exp(-t / 0.05)) + 0.12 * pan(burst(0.5, 0.02, 1500, 5000, g, 0.006))
    return times(bell(y, 330, 4, 1.2), ramp(t, 0.014) * np.exp(-np.maximum(t - 0.05, 0) / (0.05 + 0.12 * loud)) * ramp(0.5 - t, 0.2)) * loud


def piano(note, seconds, loud, seed):
    """A felt hammer on two strings. The overtones run a little sharp, as they do in stiff wire."""
    g, f = rng(seed, int(note) + 400), hz(note)
    h = np.arange(1, max(3, int(min(24, 8500 / f))) + 1)
    pitch = h * f * np.sqrt(1 + 0.00033 * h ** 2)
    a = np.abs(np.sin(np.pi * h / 8.3)) * np.exp(-h / (2.2 + 4.5 * loud)) + 1e-4
    tau = 2.4 * (262 / f) ** 0.55 / (1 + 0.2 * (h - 1) ** 1.15)
    long = min(seconds + 0.5, 6.0)
    few = min(6, len(h))
    ring = modes(long, np.concatenate([pitch, pitch[:few] * 1.0005]), np.concatenate([tau * 0.45, tau[:few] * 1.7]), np.concatenate([a, 0.45 * a[:few]]))
    knock = strike(modes(0.12, [92, 178, 310, 560], [0.03, 0.022, 0.014, 0.008], [1, 0.8, 0.4, 0.2], g), pulse(3, g, 0.3))
    y = strike(ring, pulse(1.1 - 0.7 * loud))
    y = y / (np.abs(y).max() + 1e-9)
    y[:len(knock)] += 0.09 * knock / np.abs(knock).max() * ramp(0.12 - tt(0.12), 0.05)
    t = tt(long)
    return pan(y * np.where(t < seconds, 1, np.exp(-np.maximum(t - seconds, 0) / 0.09)) * ramp(long - t, 0.1), (note - 62) / 60) * loud


def keys(note, seconds, loud, seed):
    """An electric piano: a struck fork, a short bell on top, a slow sway from side to side."""
    g, f = rng(seed, int(note) + 600), hz(note)
    n = ns(seconds + 0.25)
    t = np.arange(n) / SR
    w = TAU * f * t
    body = np.sin(w + (0.5 + 1.7 * loud) * np.exp(-t / 0.5) * np.sin(w)) + 0.22 * np.sin(2 * w) * np.exp(-t / 0.4)
    fork = 0.2 * loud * np.sin(min(14.2, 9000 / f) * w) * np.exp(-t / 0.05) + 0.16 * np.sin(4.02 * w) * np.exp(-t / 0.2)
    y = (body + fork) * np.exp(-t / (1.3 * (262 / f) ** 0.4)) * ramp(t, 0.0025) * ramp(n / SR - t, 0.22)
    return pan(y, 0.3 * np.sin(TAU * 4.1 * t + g.uniform(0, 6))) * loud


def pluck(note, seconds, loud, seed):
    """A damped string: the high overtones leave first."""
    g, f = rng(seed, int(note) + 800), hz(note)
    h = np.arange(1, max(3, int(min(22, 8000 / f))) + 1)
    long = min(0.9, seconds + 0.45)
    ring = modes(long, h * f, 1 / (3.2 + 3.4 * h ** 1.15 / (0.45 + loud)), h ** -0.8 * np.abs(np.sin(np.pi * h * 0.23)) ** 0.6)
    return pan(strike(ring, pulse(0.3, g, 0.2)), g.uniform(-0.25, 0.25)) * loud


def mallet(note, seconds, loud, seed):
    """A wooden bar over a tube."""
    g, f = rng(seed, int(note) + 1000), hz(note)
    ring = modes(1.1, f * np.array([1, 1.002, 3.94, 9.7]), 0.3 * (400 / f) ** 0.5 * np.array([1, 0.8, 0.24, 0.07]), [1, 0.3, 0.32 * loud, 0.14 * loud])
    y = strike(ring, pulse(0.35, g, 0.15))
    y[:ns(0.02)] += 0.12 * burst(0.02, 0.003, 700, 4500, g)
    return pan(y / np.abs(y).max(), g.uniform(-0.35, 0.35)) * loud


def glass(note, seconds, loud, seed):
    y = fx._bar(rng(seed, int(note) + 1200), hz(note), 2.2, 0.6)
    return pan(y / np.abs(y).max(), 0.5 * (-1) ** int(note)) * loud


def lead(note, seconds, loud, seed):
    g, f, n = rng(seed, int(note) + 1400), hz(note), ns(seconds + 0.18)
    y = _swarm(f, n, (-5, 5), _cycle(max(3, int(min(30, 6500 / f))), 1.45), g, 0.35, 0.005) + 0.35 * _swarm(f / 2, n, (0,), _cycle(3, 2.0), g)
    return times(y, _held(n, 0.018, 0.16)) * loud


def bass(note, seconds, loud, seed):
    """Round and short of breath, with enough overtones for small speakers."""
    n = ns(seconds + 0.06)
    t = np.arange(n) / SR
    w = fall(t, hz(note) * 1.5, hz(note), 0.008)
    y = np.sin(w) + 0.34 * np.sin(2 * w) * np.exp(-t / 0.25) + 0.2 * np.sin(3 * w) * np.exp(-t / 0.11) + 0.1 * np.sin(5 * w) * np.exp(-t / 0.05)
    return warm(y, 1.5) * _held(n, 0.007, np.clip(0.4 * seconds, 0.055, 0.9)) * np.exp(-t / 1.6) * loud


def reese(note, seconds, loud, seed):
    """Two saws that grind against each other over a plain low tone."""
    g, f, n = rng(seed, int(note) + 1600), hz(note), ns(seconds + 0.05)
    t = np.arange(n) / SR
    y = _swarm(f, n, (-14, 13, -4), _cycle(max(6, int(min(60, 5000 / f))), 1.0), g, 0.5)
    y = high(low(y, 900), 95) + 0.9 * np.sin(TAU * f * t)[:, None]
    return times(warm(y, 1.3), _held(n, 0.004, np.clip(0.4 * seconds, 0.045, 0.9))) * loud


SOUNDS = {f.__name__: f for f in (pad, strings, bow, piano, keys, pluck, mallet, glass, lead, bass, reese)}


# ---- drums: loudness 0 to 1, seed
def kick(loud, seed, note='G1'):
    g, t, f = rng(seed, 1), tt(0.42), hz(note)
    y = np.sin(fall(t, 232, f, 0.023) + 0.3) * dies(t, 0.105, 0.0008)
    y = warm(y + 0.2 * np.sin(2 * fall(t, 232, f, 0.023)) * dies(t, 0.05), 1.5) * ramp(t[-1] - t, 0.15)
    y[:ns(0.03)] += 0.2 * loud * low(burst(0.03, 0.0022, 1200, 7000, g, 0.0002), 6000)
    return y * loud


def snare(loud, seed):
    g, t = rng(seed, 2), tt(0.32)
    skin = np.sin(fall(t, 330, 186, 0.012)) * dies(t, 0.055) + 0.6 * np.sin(fall(t, 520, 331, 0.01)) * dies(t, 0.035)
    wires = shaped(len(t), lambda f, t: hump(f, 2600 + 1800 * np.exp(-t / 0.03), 5, 5), g, 512) * dies(t, 0.075, 0.0008)
    return stack((0, skin, -3), (0, wires, 0)) * loud


def clap(loud, seed):
    g, t = rng(seed, 3), tt(0.4)
    hands = np.zeros((len(t), 2))
    for k, s in enumerate((0, 0.0095, 0.019, 0.0275)):
        d = tt(0.012) if k < 3 else tt(0.36)
        for c in (0, 1):
            add(hands[:, c], band(g.standard_normal(len(d)), 850, 3600, 1) * dies(d, 0.004 if k < 3 else 0.075, 0.0006) * (0.7 if k < 3 else 1), at(s + g.uniform(0, 0.0015)))
    return fx.unit(hands) * loud


def hat(loud, seed, long=0.032):
    g, t = rng(seed, 4), tt(min(0.6, 9 * long))
    metal = sum(np.sign(np.sin(TAU * f * t + g.uniform(0, 6))) for f in jitter(g, np.array([417, 611, 743, 1108, 1583, 1987]), 0.01))
    y = band(0.35 * metal + g.standard_normal(len(t)), 6800, 13500) * dies(t, long * (0.85 + 0.3 * loud), 0.0006)
    return pan(low(y, 12500, 1), 0.18) * loud / 1.2


def openhat(loud, seed):
    return hat(loud, seed, 0.12)


def shaker(loud, seed):
    g, t = rng(seed, 5), tt(0.12)
    return pan(shaped(len(t), lambda f, t: hump(f, 6300, 7, 8), g, 256) * (dies(t, 0.022, 0.014) + 0.35 * dies(np.maximum(t - 0.045, 0), 0.012, 0.01)) * ramp(0.12 - t, 0.03), -0.35) * loud


def rim(loud, seed):
    g = rng(seed, 6)
    return pan(fx.unit(fx._tap(g, [420, 1720, 2540], [13, 9, 6], [0.8, 1, 0.5], 0.25)), 0.3) * loud


def snap(loud, seed):
    g, t = rng(seed, 7), tt(0.14)
    return pan(stack((0, band(g.standard_normal(len(t)), 1500, 4200) * dies(t, 0.013, 0.0006), 0), (0, fx._tap(g, [1330, 2210], [11, 8], [1, 0.7], 0.3), -4)), -0.12) * loud


def tom(loud, seed, note=43):
    g, t = rng(seed, 8), tt(0.75)
    f = hz(note)
    y = np.sin(fall(t, 1.75 * f, f, 0.035)) * dies(t, 0.17, 0.0012) + 0.35 * np.sin(fall(t, 2.6 * f, 1.52 * f, 0.03)) * dies(t, 0.07)
    return stack((0, warm(y, 1.3) * ramp(0.75 - t, 0.3), 0), (0, low(burst(0.08, 0.012, 200, 3500, g), 3000), -13)) * loud


def crash(loud, seed):
    g, n = rng(seed, 9), ns(3.2)
    t = np.arange(n) / SR

    def ring(f, t):
        return hump(f, 5200, 4.5, 6) * 10 ** (-3 * t / (5.5 / (1 + (f / 5000) ** 0.7)))
    y = np.stack([shaped(n, ring, g) for _ in range(2)], 1)
    return times(high(y, 700), dies(t, 9, 0.002) * ramp(3.2 - t, 1.5)) * loud / 3


DRUMS = {f.__name__: f for f in (kick, snare, clap, hat, openhat, shaker, rim, snap, tom, crash)}
VELOCITY = {'x': 1.0, 'o': 0.6, 'g': 0.32}


@lru_cache(4096)
def _drum(name, loud, take, note=None):
    y = stereo(DRUMS[name](loud, take, note) if note is not None else DRUMS[name](loud, take))
    return (fade(y, 0, 0.015) * _even(name, True)).astype(np.float32), 0


@lru_cache(4096)
def _note(sound, note, seconds, loud, take):
    return (stereo(SOUNDS[sound](note, seconds, loud, take)) * _even(sound, False)).astype(np.float32), 0


@lru_cache(256)
def _effect(name, seed, options):
    y, land = fx.play(name, seed=seed, **dict(options))
    return y * db(-14 - fx.nature(*(name.split('.') + [None])[:2])[0]), land


@lru_cache(None)
def _even(name, drum):
    """Brings every instrument to the same loudness, so that a level in dB means the same for all."""
    y = DRUMS[name](1.0, 1) if drum else SOUNDS[name](40 if name in ('bass', 'reese') else 64, 0.6, 0.8, 1)
    return db(-14 - fx.loudest(y))


# ---- harmony
SHAPES = {
    '': (0, 4, 7), 'm': (0, 3, 7), '5': (0, 7), '6': (0, 4, 7, 9), 'm6': (0, 3, 7, 9), '7': (0, 4, 7, 10), 'maj7': (0, 4, 7, 11), 'm7': (0, 3, 7, 10),
    '9': (0, 4, 7, 10, 14), 'maj9': (0, 4, 7, 11, 14), 'm9': (0, 3, 7, 10, 14), 'add9': (0, 4, 7, 14), 'madd9': (0, 3, 7, 14), 'sus2': (0, 2, 7), 'sus4': (0, 5, 7),
    '7sus4': (0, 5, 7, 10), 'm11': (0, 3, 7, 10, 14, 17), 'dim': (0, 3, 6), 'dim7': (0, 3, 6, 9), 'aug': (0, 4, 8), 'm7b5': (0, 3, 6, 10),
}


def chord(name):
    """'Fmaj9/A' becomes its root, its lowest note and its tones, as half tones above C."""
    top, _, under = name.partition('/')
    cut = 2 if top[1:2] in ('#', 'b') else 1
    root, shape = pitch(top[:cut]) % 12, SHAPES.get(top[cut:])
    if shape is None:
        raise ValueError(f'{name} is not a chord this file knows. After the note it takes nothing or one of{" ".join(SHAPES)}')
    return SimpleNamespace(root=root, low=pitch(under) % 12 if under else root, tones=[(root + v) % 12 for v in shape], shape=shape)


def _moved(names, up):
    """The same chords so many half tones higher."""
    return re.sub(r'(^|[\s|/])([A-G][#b]?)', lambda v: v[1] + 'C C# D Eb E F F# G Ab A Bb B'.split()[(pitch(v[2]) + up) % 12], names)


def _home(names):
    """The key of a row of chords that begins at home."""
    first = names.replace('|', ' ').split()[0]
    return f'{re.match("[A-G][#b]?", first)[0]} {"minor" if 3 in chord(first).shape else "major"}'


def voicing(c, last=None, middle=61, most=4):
    """Puts a chord where the hands already are: the arrangement of its tones that moves the least from the last one
    and has no two neighbours grinding against each other low down."""
    tones = c.tones[1:] if len(c.tones) > most else c.tones
    best, cost = None, 1e9
    for k in range(len(tones)):
        close = [tones[k]]
        for p in tones[k + 1:] + tones[:k]:
            close.append(close[-1] + ((p - close[-1]) % 12 or 12))
        for v in (close, sorted([close[-2] - 12, *close[:-2], close[-1]]) if len(close) > 3 else close):
            for octave in (36, 48, 60):
                w = [p + octave for p in v]
                gaps = [(b - a, a) for a, b in zip(w, w[1:])]
                away = abs(np.mean(w) - middle) * (0.6 if last else 1) + sum(min(abs(a - b) for b in last or w) for a in w)
                away += sum(10 * (d == 1) + 0.5 * max(0, 54 - a) * (d < 5) for d, a in gaps) + 3 * max(0, 48 - w[0]) + 0.4 * max(0, w[-1] - w[0] - 16)
                if away < cost:
                    best, cost = w, away
    return best


def ladder(c, lowest):
    """The tones of a chord from lowest upwards. A chord of five leaves its root to the bass."""
    tones = c.tones[1:] if len(c.tones) > 4 else c.tones
    return [p for p in range(int(lowest), int(lowest) + 40) if p % 12 in tones]


# ---- the track
# LUFS of a part on its own, room, dB of the room under it, echo in beats, dB of the echo under it, how deep a kick pushes it down
PARTS = {
    'drums': (-16, 'room', -21, 0, 0, 0), 'bass': (-19, None, 0, 0, 0, 0.75), 'pad': (-24, 'hall', -9, 0, 0, 0.6), 'chords': (-21, 'plate', -13, 0.75, -13, 0.4),
    'arp': (-24, 'plate', -13, 0.75, -10, 0.25), 'lead': (-22, 'plate', -11, 0.75, -11, 0.2), 'strings': (-21, 'hall', -9, 0, 0, 0.3), 'piano': (-20, 'hall', -13, 0, 0, 0.1),
    'air': (-25, 'hall', -15, 0, 0, 0.1),
}


def _filtered(y, hz_at, edge=0.35):
    """A low-pass whose corner moves. hz_at(second) is the corner in Hz. edge is how much it sings at the corner."""
    corner = hz_at(moments(y))[:, None]
    r = np.maximum(fft.rfftfreq(FRAME, 1 / SR), 1) / corner
    return recolour(y, (1 + r ** 6) ** -0.5 * (1 + edge * np.exp(-(np.log2(r) / 0.22) ** 2) * (corner < 9000)))


def _echo(y, seconds, repeats=4, keep=0.55):
    """Repeats that hop from side to side and get duller."""
    out, d = np.zeros((len(y) + repeats * at(seconds), 2)), at(seconds)
    x = low(high(y, 260), 4200, 1)
    for k in range(1, repeats + 1):
        x = low(x, 3800, 1)
        side = x[:, ::-1] if k % 2 else x
        add(out, side * ([1, 0.45] if k % 2 else [0.45, 1]) * keep ** (k - 1), k * d)
    return out[:len(y)]


def track(seconds, cues=(), voice=(), seed=1):
    """The m of a score: a beat that fits the film, players, and what happens between sections. Nothing sounds before render()."""
    n = ns(seconds)
    m = SimpleNamespace(seconds=seconds, cues=list(cues), voice=list(voice), key=None, bpm=120.0, pump=1.0, levels={}, warnings=[])
    events, kicks, corners, holes, stops, hands, close = [], [], {}, [], [], {}, []
    g = rng(seed, 99)

    def put(part, sound, second, gain=0.0):
        """Samples, or a renderer and its arguments, which then run side by side with the others."""
        events.append((part, sound, second, float(db(gain))))

    # ---- time
    def sections(plan, bpm=120, swing=0.5):
        """Cuts the film at the moments in plan, [(second, kind), ...]. Every section starts on a downbeat and on its moment: the tempo
        near bpm is taken that bends least, and m.warnings says so when it had to bend."""
        starts = [start for start, _ in plan]
        if starts != sorted(set(starts)) or starts[0] < 0 or starts[-1] >= seconds:
            raise ValueError(f'the sections start at {", ".join(f"{v:g}" for v in starts)} s. Each has to start after the one before it, and all of them within the {seconds:g} s of the film')
        ends = starts[1:] + [seconds]
        longs = [(b - a, kind) for (a, kind), b in zip(plan, ends)]

        def fit(long, tempo):
            """Whole bars if they fit, else a half bar, else a single beat more or less."""
            whole = long * tempo / 60
            return min(((100 * np.log(b / whole)) ** 2 + odd, b) for odd, k in ((0, 4), (5, 2), (18, 1)) for b in [max(1, round(whole / k) * k)])
        m.bpm = tempo = float(min(bpm * np.linspace(0.94, 1.06, 121), key=lambda v: sum(fit(long, v)[0] for long, kind in longs if kind != 'end') + 0.15 * (100 * np.log(v / bpm)) ** 2))
        out, beat, bent, even = [], 60 / tempo, 0, [plan[0][0]]
        for i, ((start, kind), end, (long, _)) in enumerate(zip(plan, ends, longs)):
            beats = long / beat if kind == 'end' else fit(long, tempo)[1]
            if kind != 'end':
                beat = long / beats
                bent, even = max(bent, abs(beat * tempo / 60 - 1)), even + [even[-1] + beats * 60 / tempo]
            out.append(SimpleNamespace(kind=kind, start=start, end=end, seconds=long, beat=beat, beats=beats, bars=beats / 4, steps=int(4 * beats + 1e-6), first=i == 0, again=kind in [k for _, k in plan[:i]],
                                       next=plan[i + 1][1] if i + 1 < len(plan) else None, quiet=max(start + 0.4, end - 1.8) if kind == 'end' else end + 9,
                                       at=lambda step, start=start, beat=beat: start + (step + (2 * swing - 1) * (int(step) % 2)) * beat / 4))
        if bent > 0.025:
            m.warnings.append(f'the beat of the music bends by up to {100 * bent:.0f} % to meet the sections. It runs even at {tempo:.0f} bpm when they start at {", ".join(f"{v:.2f}" for v in even[:len(plan)])} s')
        if out[-1].kind == 'end':
            close.append(True)
        return out

    def talk(s):
        """The share of a section in which somebody speaks."""
        return sum(max(0, min(b, s.end) - max(a, s.start)) for a, b in m.voice) / max(s.seconds, 1e-6)

    def changes(s, names, bars=1):
        """Which chord sounds at which steps. 'Am F C G' is one a bar, 'Am | F G' puts two in the second bar. bars stretches all of it. An end keeps the first."""
        groups = [v.split() for v in names.split('|')] if '|' in names else [[v] for v in names.split()]
        if s.kind == 'end':
            return [(0, s.steps, chord(groups[0][0]))]
        out, step = [], 0.0
        while step < s.steps:
            for here in groups:
                for name in here:
                    long = STEPS * bars / len(here)
                    if step < s.steps:
                        out.append((int(step), int(min(long, s.steps - step)), chord(name)))
                    step += long
        return out

    def held(s, step, steps):
        return max(0.05, min(steps * s.beat / 4 * 0.95, s.quiet - s.at(step)))

    # ---- players
    def play(sound, notes, second, long, loud=0.8, to=None, gain=0.0):
        """One or more notes, as numbers or as names such as 'A4'."""
        for i, v in enumerate(notes if isinstance(notes, (list, tuple)) else [notes]):
            put(to or HOME.get(sound, 'chords'), (_note, sound, midi(v), round(float(long), 2), round(20 * loud) / 20, 1 + i), second, gain)

    def drums(s, gain=0.0, first=0, last=None, **patterns):
        """drums(s, kick='x...x...x...x...', hat='..x...x.'). A pattern may be any number of steps long and repeats. first and last are steps."""
        for name, pattern in patterns.items():
            pattern = pattern.replace(' ', '')
            for step in range(first, s.steps if last is None else min(last, s.steps)):
                v = VELOCITY.get(pattern[(step - first) % len(pattern)])
                if v and name == 'kick':
                    kicks.append(s.at(step))
                    put('drums', (_drum, name, v, step % 4, bottom()), s.at(step), gain)
                elif v:
                    put('drums', (_drum, name, v, step % 4, bottom() + 12 if name == 'tom' else None), max(0, s.at(step) + g.uniform(-0.002, 0.003)), gain + DRUM_LEVEL[name] + g.uniform(-1, 0.6))

    def bottom():
        """The note the kick settles on: the first or the fifth of the key, whichever lies where a kick has its weight."""
        home = tonic(m.key)[0] if m.key else 7
        return next(v for v in range(29, 36) if v % 12 in (home, (home + 7) % 12))

    def chords(s, names, rhythm=None, sound='pad', to=None, bars=1, hold=None, loud=0.8, gain=0.0, middle=61, most=4):
        """Chords on a rhythm like '..x..x..', or held when there is none. hold is how many steps a hit lasts."""
        to = to or HOME.get(sound, 'chords')
        for step, long, c in changes(s, names, bars):
            hands[to] = v = voicing(c, hands.get(to), middle, most)
            r = (rhythm or 'x').replace(' ', '')
            hits = [(k, VELOCITY[r[(step + k) % len(r)]]) for k in range(long if rhythm else 1) if r[(step + k) % len(r)] in VELOCITY]
            for (k, weight), after in zip(hits, [k for k, _ in hits[1:]] + [long]):
                for i, note in enumerate(v):
                    play(sound, note, s.at(step + k) + 0.004 * i * g.uniform(), held(s, step + k, min(hold or 999, after - k)), loud * weight, to, gain)

    def bass(s, names, pattern='1' + '-' * 15, sound='bass', to='bass', bars=1, loud=0.85, gain=0.0, lowest=31):
        """1 is the lowest note of the chord, 5 its fifth, 8 the octave, - holds on, . rests."""
        r = pattern.replace(' ', '')
        for step, long, c in changes(s, names, bars):
            fifth = (c.root - c.low) % 12 + (c.shape[2] if len(c.shape) > 2 else 7)
            degree = {'1': 0, '5': fifth % 12, '8': 12}
            for k in range(1 if s.kind == 'end' else long):
                p = r[(step + k) % len(r)]
                if p in degree:
                    stay = long if s.kind == 'end' else next((j for j in range(1, long - k) if r[(step + k + j) % len(r)] != '-'), long - k)
                    play(sound, lowest + (c.low - lowest) % 12 + degree[p], s.at(step + k), held(s, step + k, stay), loud, to, gain)

    def arp(s, names, pattern='1324', sound='pluck', to='arp', bars=1, hold=1.5, loud=0.7, gain=0.0, lowest=67, first=0, last=None):
        """Walks over the tones of each chord, counted from 1 at the first one above lowest. . rests. first and last are the steps between which it plays."""
        r = pattern.replace(' ', '')
        for step, long, c in changes(s, names, bars):
            rungs = ladder(c, lowest)
            for k in range(max(0, first - step), long if last is None else min(long, last - step)):
                p = r[(step + k) % len(r)]
                if p != '.':
                    play(sound, rungs[int(p) - 1], s.at(step + k), held(s, step + k, hold), loud * (1 if k % 4 == 0 else 0.8) * g.uniform(0.9, 1), to, gain)

    def tune(s, line, sound='lead', to=None, loud=0.8, gain=0.0, first=0):
        """A melody written as note/steps, such as 'E5/4 D5/2 ./2 C5/8'."""
        step = first
        for word in line.split():
            note, _, long = word.partition('/')
            if note != '.' and step < s.steps:
                play(sound, note, s.at(step), held(s, step, float(long or 1)), loud, to, gain)
            step += float(long or 1)

    # ---- between the sections
    def effect(name, second, gain=0.0, to='air', **options):
        """Any sound of fx.py in the key of the track, landing at second."""
        put(to, (_effect, name, int(g.integers(1e6)), tuple(sorted({**fx.in_key(name, m.key), **options}.items()))), second, gain)

    def rise(second, long=2.0, gain=0.0):
        """Tension that stops at second."""
        effect('riser', second, gain - 4, seconds=float(long))
        effect('whoosh.reversed', second, gain - 7, seconds=float(min(1.6, long)))

    def roll(s, beats=4, gain=0.0):
        """A snare that runs into the end of a section, twice as fast in its second half."""
        steps = int(4 * beats)
        for k in (*range(0, steps // 2, 2), *range(steps // 2, steps)):
            put('drums', (_drum, 'snare', 0.6, k % 4, None), s.at(s.steps - steps + k), gain + DRUM_LEVEL['snare'] - 13 + 9 * k / steps)

    def fill(s, pattern='ssTt', gain=0.0, end=None):
        """A few drums at the end of a section, or before step end, that lead over to what comes next: s snare, c clap, T high tom, t low tom, . rest."""
        for k, p in enumerate(pattern):
            if p != '.':
                name, note = {'s': ('snare', None), 'c': ('clap', None), 'T': ('tom', bottom() + 19), 't': ('tom', bottom() + 12)}[p]
                put('drums', (_drum, name, round(0.5 + 0.4 * k / len(pattern), 1), k % 4, note), s.at((end or s.steps) - len(pattern) + k), gain + DRUM_LEVEL[name] - 4)

    def land(second, gain=0.0):
        """What marks the start of something large."""
        put('drums', (_drum, 'crash', 1.0, 1), second, gain + DRUM_LEVEL['crash'])
        effect('impact.boom', second, gain - 9)
        effect('downlifter', second, gain - 13)

    def breath(second, long=0.5):
        """Everything but rises and tails holds its breath just before second."""
        holes.append((second - long, second))

    def open(part, start, end, low_hz, high_hz):
        """Opens the filter on a part from low_hz to high_hz between two moments. Outside it stays where it is."""
        corners.setdefault(part, []).extend([(start, low_hz), (end - 0.001, high_hz)])

    def stop(second, long=0.8):
        """The whole track slows down like a held tape and stands still at second."""
        stops.append((second, long))

    # ---- all together
    def render():
        """Plays every note, balances the parts, gives them their rooms, lets the kick push the rest down and adds it all up at about -14 LUFS."""
        t = np.arange(n + ns(1)) / SR
        push = np.zeros(len(t))
        if kicks:
            k = np.array(sorted(kicks))
            i = np.searchsorted(k, t + 0.004, 'right') - 1
            since = np.where(i >= 0, t + 0.004 - k[np.maximum(i, 0)], 9)
            push = m.pump * ndimage.uniform_filter1d(np.clip(1 - since / (0.85 * 60 / m.bpm), 0, 1) ** 1.5, at(0.006))
        gate = np.ones(len(t))
        for a, b in holes:
            gate *= 1 - ramp(t - a, 0.03) * (1 - ramp(t - b + 0.004, 0.004))

        def dress(name):
            loud, where, wet, beats, back, deep = PARTS.get(name, PARTS['chords'])
            y = np.zeros((len(t), 2))
            for part, sound, second, gain in events:
                if part == name:
                    note, lands = made[sound] if isinstance(sound, tuple) else (sound, 0)
                    add(y, note, at(second - lands), gain)
            if name in corners:
                x, v = zip(*sorted(corners[name]))
                y = _filtered(y, lambda s: np.exp(np.interp(s, x, np.log(v))))
            y = y * db(np.clip(m.levels.get(name, loud) - loudness(y), -60, 40))
            y = times(y, (gate if name != 'air' else 1) * (1 - deep * push))
            if beats:
                y = y + db(back) * _echo(y, beats * 60 / m.bpm)
            return room(y, where, wet)[:len(t)] if where else y
        with ThreadPoolExecutor() as pool:
            jobs = list(dict.fromkeys(sound for _, sound, *_ in events if isinstance(sound, tuple)))
            made = dict(zip(jobs, pool.map(lambda job: job[0](*job[1:]), jobs)))
        with ThreadPoolExecutor(4) as pool:
            total = sum(pool.map(dress, dict.fromkeys(part for part, *_ in events)), np.zeros((len(t), 2)))
        for second, long in stops:
            a, b = at(second - long), at(second)
            speed = (1 - np.arange(b - a) / (b - a)) ** 1.3
            total[a:b] = np.stack([fx._read(total[a:b + 4, c], np.cumsum(speed)) for c in (0, 1)], 1) * (speed ** 0.4)[:, None]
            total[b:] *= ramp(t[b:] - second - 0.05, 0.2)[:, None]
        middle, side = total.mean(1), high((total[:, 0] - total[:, 1]) / 2, 130)
        y = high(np.stack([middle + side, middle - side], 1), 28)
        y = 1.6 * np.tanh(y * db(-14 - loudness(y)) / 1.6)
        return times(y, ramp(seconds - t, 0.7 if close else 0.02))[:n]

    m.__dict__.update({f.__name__: f for f in (put, sections, talk, changes, play, drums, chords, bass, arp, tune, effect, rise, roll, fill, land, breath, open, stop, render)})
    m.__dict__.update({f.__name__: partial(f, m) for f in STYLES})
    return m


DRUM_LEVEL = {'snare': -5, 'clap': -5, 'hat': -19, 'openhat': -17, 'shaker': -21, 'rim': -15, 'snap': -9, 'tom': -4, 'crash': -11}
HOME = {'pad': 'pad', 'strings': 'strings', 'bow': 'strings', 'piano': 'piano', 'lead': 'lead', 'glass': 'arp', 'pluck': 'arp', 'mallet': 'arp', 'bass': 'bass', 'reese': 'bass'}
SECTIONS = ('intro', 'build', 'drop', 'break', 'end')


# ---- finished styles
def _form(seconds, bpm):
    """Sections for a film that names none, in whole bars with about three seconds for the end."""
    bars = max(1, round((seconds - 3.2) * bpm / 240))
    bar = min(max((seconds - 3.2) / bars, 228 / bpm), 252 / bpm)
    if bars * bar > seconds - 1.5:
        return [(0, 'end')]
    shares = {'drop': 0} if bars < 5 else {'intro': 0, 'drop': 0.3} if bars < 10 else {'intro': 0, 'build': 0.2, 'drop': 0.35}
    starts = [(share, kind) for kind, share in shares.items()] if bars < 16 else [(0, 'intro'), (0.13, 'build'), (0.25, 'drop'), (0.52, 'break'), (0.64, 'drop')]
    whole = 2 if bars > 7 else 1
    return [(whole * round(share * bars / whole) * bar, kind) for share, kind in starts] + [(bars * bar, 'end')]


def _begin(m, style, plan, key, chords, bpm, swing=0.5):
    """The sections of a film and the chords in them. The style's own chords move to the key asked for, others stay as they were written."""
    def first(k):
        """The first note of the minor key with the same notes."""
        home, minor = tonic(k)
        return home - 3 * (not minor)
    m.key, plan = key or _home(chords), plan or _form(m.seconds, bpm)
    if chords == signature(style).parameters['chords'].default:
        chords = _moved(chords, first(m.key) - first(_home(chords)))
    odd = [kind for _, kind in plan if kind not in SECTIONS]
    if odd:
        raise ValueError(f'{odd[0]!r} is not a section, use one of {", ".join(SECTIONS)}')
    return chords, m.sections(plan, bpm, swing)


def _later(s):
    """The step at which a melody joins a drop: half way into the first one, at once in the next, so that the last peak is the largest."""
    return 0 if s.again else min(64, s.steps // 64 * 32)


def _rounds(s):
    """The stretches of eight bars in which a melody goes through a drop, as (first step, last step, whether it is every other one).
    Every other one has a melody that answers the first, so that a long drop does not go in circles. A rest of less than four bars joins the last."""
    starts = [_later(s), *range(_later(s) + 128, s.steps - 63, 128)]
    return [(a, b, k % 2 == 1) for k, (a, b) in enumerate(zip(starts, [*starts[1:], s.steps]))]


def _turns(m, s, beats, fill):
    """What leads out of a section into a larger one, and what marks its arrival."""
    if s.kind == 'drop' and not s.first:
        m.land(s.start)
    if s.next == 'drop' and s.kind != 'drop':
        m.rise(s.end, min(beats * s.beat, s.seconds))
        m.breath(s.end, s.beat)
    elif s.next in ('build', 'break'):
        m.effect('whoosh.reversed', s.end, -12)
    for first, *_ in _rounds(s)[1:] if s.kind == 'drop' else []:
        m.fill(s, fill, end=first)
        m.effect('whoosh.reversed', s.at(first), -12)
        m.drums(s, crash='o', first=first, last=first + 1)
    if s.kind == 'drop' and s.next and s.beats >= 8:
        m.fill(s, fill)


def house(m, plan=None, key=None, chords='Am9 Fmaj9 Dm9 Em7', bpm=123):
    """Warm house: a round bass between the kicks, electric piano off the beat, everything breathing with the kick."""
    hook = '4..5..4.3..4....4..5..7.5..4....'
    chords, parts = _begin(m, house, plan, key, chords, bpm, 0.54)
    for s in parts:
        if s.kind == 'end':
            m.chords(s, chords, sound='keys', loud=0.9, gain=2)
            m.chords(s, chords)
            m.bass(s, chords)
            m.drums(s, kick='x', crash='o', last=1)
            continue
        full, soft = s.kind == 'drop', s.kind in ('intro', 'break')
        m.chords(s, chords, 'x.....x...x.....' if soft else 'x..x..x...x..x..', 'keys', hold=3 if soft else 2.2, loud=0.85 if full else 0.6, gain=0 if full else -3)
        m.chords(s, chords, gain=0 if full else 1)
        if s.kind == 'intro':
            m.open('chords', s.start, s.end, 420, 1800)
            m.drums(s, shaker='g.o.g.o.', gain=-3)
            m.drums(s, kick='x...', first=s.steps // 32 * 16, gain=-5)
        if s.kind == 'build':
            m.open('chords', s.start, s.end, 900, 9000)
            m.drums(s, kick='x...', shaker='gogogogo', hat='..o.', gain=-2)
            m.bass(s, chords, '1-..', gain=-4)
            m.roll(s, min(8, s.beats // 2))
        if s.kind == 'break':
            m.open('chords', s.start, s.end, 1100, 7000)
            m.drums(s, shaker='g.o.g.o.', gain=-3)
            m.arp(s, chords, hook, gain=-1)
            m.roll(s, 4)
        if full:
            m.open('chords', s.start, s.end, 12000, 12000)
            m.drums(s, kick='x...', clap='....x...', openhat='..x.', hat='g.g.g.g.g.g.g.gg', shaker='go', rim='...o..o....o..g.')
            m.bass(s, chords, '..1-..1-..1-.81-')
            if m.talk(s) < 0.4:
                for first, last, other in _rounds(s):
                    m.arp(s, chords, '7...5.7.....4...6...5.4.....2...' if other else hook, 'mallet' if other else 'pluck', first=first, last=last)
                if s.again:
                    m.arp(s, chords, hook, 'glass', loud=0.5, lowest=79, gain=-4)
        _turns(m, s, 8, 'c.ss')


def cinematic(m, plan=None, key=None, chords='Dm9 Bbmaj9 Fadd9 Cadd9', bpm=74):
    """Slow and wide: felt piano first, then strings, low drums and a floor under them."""
    chords, parts = _begin(m, cinematic, plan, key, chords, bpm)
    for s in parts:
        if s.kind == 'end':
            m.chords(s, chords, sound='piano', loud=0.9, middle=57, gain=1)
            m.chords(s, chords, sound='strings', gain=-1, most=3)
            m.bass(s, chords, gain=1)
            m.effect('impact.boom', s.start, -4)
            m.drums(s, tom='x', last=1)
            continue
        full, large = s.kind == 'drop', s.kind in ('build', 'drop')
        m.arp(s, chords, '1...4...5...4...' if s.kind == 'break' else '1.3.4.5.6.5.4.3.', 'piano', 'piano', hold=6, loud=0.75 if full else 0.55, lowest=57, gain=0 if full else -2)
        m.chords(s, chords, middle=57, gain=-1)
        if s.kind != 'break':
            m.bass(s, chords, gain=0 if full else -5)
        if large:
            m.chords(s, chords, sound='strings', middle=64, most=3, loud=0.9, gain=0 if full else -6)
            m.bass(s, chords, '1.1.5.1.1.5.1.5.' if full else '1...1...1...1.5.', 'bow', 'strings', loud=0.8, lowest=43, gain=-3 if full else -9)
            m.drums(s, tom='x.....o.x.......' if full else 'o.......g.......', gain=0 if full else -5)
            m.drums(s, rim='g.', gain=-4)
            m.open('strings', s.start, s.end, 12000 if full else 700, 12000 if full else 9000)
        if full:
            m.drums(s, kick='x.......', gain=-3)
            if m.talk(s) < 0.4:
                for lowest, gain in ((69, 0), (81, -5))[:1 + s.again]:
                    m.arp(s, chords, '3.......4.......4.......3.......', 'strings', 'lead', hold=8, loud=0.9, lowest=lowest, gain=gain)
        if s.kind == 'break':
            m.arp(s, chords, '..3.....2.......', 'glass', hold=8, lowest=81, loud=0.6)
        _turns(m, s, 4, 'T.t.T.tt')


def groove(m, plan=None, key=None, chords='Cadd9 G6/B Am7 Fmaj9', bpm=110):
    """Bright and light on its feet: wooden bars, finger snaps, a bass that answers the kick."""
    chords, parts = _begin(m, groove, plan, key, chords, bpm, 0.55)
    for s in parts:
        if s.kind == 'end':
            m.chords(s, chords, sound='mallet', middle=73, loud=0.9, gain=2)
            m.chords(s, chords, sound='glass', middle=79, loud=0.6, gain=-4)
            m.chords(s, chords)
            m.bass(s, chords)
            m.drums(s, kick='x', snap='x', crash='g', last=1)
            continue
        full = s.kind == 'drop'
        m.arp(s, chords, '1...3...5...3...' if s.kind == 'break' else '1.34.5.43.4.5.6.', 'mallet', hold=2, loud=0.8 if full else 0.6, gain=0 if full else -1)
        m.chords(s, chords, gain=-3 if full else 0)
        if s.kind in ('intro', 'build'):
            m.drums(s, snap='....x...', shaker='g.o.', gain=-3)
        if s.kind == 'build':
            m.drums(s, kick='x.......', gain=-4)
            m.bass(s, chords, '1--.....', gain=-3)
            m.open('pad', s.start, s.end, 700, 8000)
            m.roll(s, 2, -3)
        if full:
            m.open('pad', s.start, s.end, 9000, 9000)
            m.drums(s, kick='x.....x.x.....o.', snap='....x.......x..g', clap='....o...', hat='..o.', shaker='go', openhat='..............o.')
            m.bass(s, chords, '1--..1..1--.5.8.')
            m.chords(s, chords, '..x..x....x..x..', 'pluck', 'chords', hold=1.6, middle=66, loud=0.75)
            if m.talk(s) < 0.4:
                for first, last, other in _rounds(s):
                    m.arp(s, chords, '3.4.5...7.....5.4.......2.3.....' if other else '5.....4.3...2.......3.4.5.......', 'keys' if other else 'glass', 'arp', hold=3, lowest=76, loud=0.55, first=first, last=last, gain=-2)
                if s.again:
                    m.arp(s, chords, '1.34.5.43.4.5.6.', 'pluck', loud=0.6, lowest=79, gain=-4)
        if s.kind == 'break':
            m.chords(s, chords, sound='keys', loud=0.55, gain=-2)
            m.drums(s, shaker='g.o.', gain=-3)
        _turns(m, s, 4, 's.Tt')


def dark(m, plan=None, key=None, chords='Fm9 Fm9 Dbmaj7 Cm7', bpm=128):
    """Dark electronic: a bass that runs between hard kicks, a filter that keeps moving, metal in the distance."""
    chords, parts = _begin(m, dark, plan, key, chords, bpm)
    for s in parts:
        if s.kind == 'end':
            m.chords(s, chords, middle=54)
            m.bass(s, chords, sound='reese')
            m.effect('impact.boom', s.start, -3)
            m.drums(s, kick='x', crash='o', last=1)
            continue
        full, bar = s.kind == 'drop', 4 * s.beat
        m.chords(s, chords, middle=55, gain=0 if full else 2)
        m.arp(s, chords, '1.3.4.3.5.4.3.2.', hold=1, loud=0.75, lowest=60, gain=0 if full else -2)
        if s.kind in ('intro', 'break'):
            m.open('arp', s.start, s.end, 380, 2400)
            m.open('pad', s.start, s.end, 500, 2500)
            m.drums(s, rim='...g..g....g..g.', gain=-2)
            m.effect('impact.metal', s.start + 0.02 * s.first, -20)
            if s.kind == 'intro':
                m.drums(s, kick='x...', first=s.steps // 32 * 16, gain=-5)
        if s.kind == 'build':
            m.open('arp', s.start, s.end, 1200, 9000)
            m.drums(s, kick='x...', hat='..o.')
            m.bass(s, chords, '.1', 'reese', gain=-5)
            m.roll(s, min(8, s.beats // 2))
        if full:
            for k in range(int(np.ceil(s.bars / 4))):
                a, b = s.start + 4 * k * bar, min(s.end, s.start + 4 * (k + 1) * bar)
                for part, shut, wide in (('arp', 1700, 6500), ('bass', 420, 2600)):
                    m.open(part, a, (a + b) / 2, shut, wide)
                    m.open(part, (a + b) / 2, b, wide, shut)
                if k and b - a > bar:
                    m.effect('impact.metal', a, -19)
            m.drums(s, kick='x...', clap='....x...', openhat='..x.', hat='go', rim='...x..x....x..o.')
            m.bass(s, chords, '.111.111.111.181', 'reese')
            if m.talk(s) < 0.4:
                for first, last, other in _rounds(s):
                    m.arp(s, chords, '5...4...3.......4...3...2.......' if other else '3.......4...3...2...............', 'strings' if other else 'lead', 'lead', hold=5, lowest=67, loud=0.8, first=first, last=last)
                if s.again:
                    m.arp(s, chords, '1.3.4.3.5.4.3.2.', 'glass', hold=1, loud=0.5, lowest=72, gain=-6)
        _turns(m, s, 8, 'ssTt')


STYLES = (house, cinematic, groove, dark)
