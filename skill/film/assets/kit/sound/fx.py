"""Original sound effects, made from the way things move, bend and break.

Each function returns stereo samples and the second inside them that the effect is about: the first contact of a hit,
the loudest moment of a pass, the end of a rise. A cue's time is that second, so a sound lands with the picture.
The same seed gives the same samples, another seed the same thing done once more by hand."""
from dsp import *

# loudness of the loudest twentieth of a second in LUFS, and what the landing is:
# hit = first contact, last = strongest contact, which comes after smaller ones, peak = loudest moment, end = where a rise is over,
# rise = half way up its fade in
NATURE = {
    'whoosh': (-19, 'peak'), 'whoosh.heavy': (-16, 'peak'), 'whoosh.reversed': (-19, 'end'), 'riser': (-17, 'end'),
    'downlifter': (-18, 'hit'), 'subdrop': (-15, 'hit'), 'impact': (-13, 'hit'), 'impact.boom': (-11, 'hit'), 'impact.glass': (-16, 'hit'),
    'click': (-24, 'hit'), 'key': (-26, 'hit'), 'button': (-22, 'hit'), 'typing': (-26, 'hit'), 'pop': (-21, 'hit'),
    'tick': (-26, 'hit'), 'counter': (-23, 'last'), 'sparkle': (-24, 'hit'), 'chime': (-20, 'last'), 'shimmer': (-25, 'peak'),
    'paper': (-25, 'peak'), 'page': (-22, 'last'), 'tapestop': (-19, 'last'), 'glitch': (-21, 'hit'), 'static': (-25, 'hit'),
    'hum': (-28, 'rise'), 'spark': (-22, 'hit'), 'neon': (-21, 'last'), 'shutter': (-20, 'last'), 'switch': (-20, 'hit'),
    'lamp': (-15, 'hit'), 'water': (-21, 'hit'), 'water.stream': (-26, 'rise'), 'wind': (-23, 'peak'), 'fire': (-24, 'peak'),
    'roomtone': (-44, 'rise'), 'heart': (-17, 'hit'), 'bubbles': (-23, 'peak'), 'zipper': (-22, 'last'), 'scratch': (-19, 'peak'),
    'sweep': (-20, 'peak'),
}
PRE = 0.003


def nature(name, kind=None):
    return NATURE.get(f'{name}.{kind}', NATURE[name])


def stack(*parts):
    """Adds layers given as (second it starts, samples, dB). dB compares the loudest moments of the layers."""
    n = max(at(s) + len(y) for s, y, _ in parts)
    out = np.zeros((n, 2) if any(y.ndim == 2 for _, y, _ in parts) else n)
    for s, y, gain in parts:
        add(out, unit(y), at(s), db(gain))
    return out


def loud_rms(y):
    """The loudest hundredth of a second, as a gain."""
    return level(y, 0.01).max()


def loudest(y):
    """LUFS of the loudest twentieth of a second."""
    return float(meter(np.concatenate([stereo(y), np.zeros((ns(0.05), 2))]), 0.05, 0.005).max())


def crest(y, p):
    """Makes second p the loudest moment, by holding the rest just under it."""
    w = float(np.clip(len(y) / SR / 40, 0.0015, 0.03))
    away = np.minimum(1, np.abs(np.arange(len(y)) / SR - p) / (5 * w))
    for _ in range(3):
        e = level(weigh(y), w)
        y = times(y, ndimage.uniform_filter1d(np.minimum(1, e[at(p)] * (1 - 0.3 * away) / e), max(3, at(w / 2))))
    return y


def done(y, land, name, kind=None):
    """Removes what is too low to hear, rounds off spikes, cuts the end where nothing is left, and sets the loudness."""
    loud, how = nature(name, kind)
    y, top = stereo(y), db(loud + 13)
    y = high(np.tanh(y * db(loud - loudest(y)) / top), 22)
    if how == 'peak':
        y = crest(y, land)
    y *= db(loud - loudest(y))
    heard = np.flatnonzero(np.abs(y).max(1) > max(1.2e-4, np.abs(y).max() * 6e-4))
    y = fade(y[:min(len(y), heard[-1] + ns(0.02))], 0.001, 0.02)
    return y, landed(y, how) if how in ('peak', 'rise') else land


def landed(y, how, near=None):
    """Finds the landing from the samples alone, in seconds. With near it searches no further than a seventh of a second around that second."""
    w = float(np.clip(len(y) / SR / 40, 0.0015, 0.03))
    if how == 'rise':
        e = level(y, 0.03)
        return float(np.argmax(e > 0.5 * np.median(e[e > 0.3 * e.max()]))) / SR
    if how == 'hit':
        e = level(y, 0.0004)
        return float(np.argmax(e > db(-13) * e.max())) / SR

    def best(score, first=0):
        """The sample with the highest score. The scores start at sample first."""
        a = 0 if near is None else int(np.clip(at(near - 0.14) - first, 0, len(score) - 1))
        b = len(score) if near is None else max(a + 1, at(near + 0.14) - first)
        return a + int(np.argmax(score[a:b])) + first
    if how == 'peak':
        return best(level(weigh(y), w)) / SR
    e = level(weigh(y), 0.0015)
    if how == 'last':
        slow, k = level(weigh(y), 0.004), at(0.005)
        i = best(slow[2 * k:] - slow[:-2 * k])
        return float(i + np.argmax(e[i:i + 2 * k] > (e[i] + e[i:i + 2 * k].max()) / 2)) / SR
    p, k = np.cumsum(np.square(weigh(y)).sum(1)), at(0.02)
    i = best(5 * p[k:-k] - p[:-2 * k] - 4 * p[2 * k:], k)
    return float(i - k + np.flatnonzero(e[i - k:i + k] > 0.5 * e[max(0, i - 2 * k):i - k // 2].mean())[-1]) / SR


def jitter(g, x, by=0.03):
    """The same number, a little off, as a hand would give it."""
    return x * np.exp(by * g.standard_normal(np.shape(x)))


def grains(seconds, spots, make):
    """Places make(i) at each second in spots."""
    out = np.zeros((ns(seconds), 2))
    for i, s in enumerate(spots):
        add(out, make(i), at(s))
    return out


def poisson(rate, seconds, g):
    """Moments that come by chance. rate(s) is how many a second there are around second s."""
    seconds = max(0, seconds)
    most = max(rate(s) for s in np.linspace(0, seconds, 200))
    s = np.sort(g.uniform(0, seconds, g.poisson(most * seconds)))
    return s[g.uniform(0, most, len(s)) < np.array([rate(v) for v in s])] if len(s) else s


def burst(seconds, tau, a, b, g, attack=0.0004, order=1):
    """A puff of noise between a and b Hz."""
    return band(g.standard_normal(ns(seconds)), a, b, order) * dies(tt(seconds), tau, attack)


# ---- air
# seconds, place of the peak, pitch of the air before, at and after the peak, dB of weight below and of breath above
PASS = {
    'soft': (0.9, 0.54, 230, 700, 150, -7, -27),
    'tight': (0.38, 0.52, 560, 1500, 460, -14, -22),
    'heavy': (1.3, 0.55, 120, 380, 75, 3, -32),
}


def whoosh(kind='soft', seconds=None, move=0.55, seed=1):
    """Something passes. move is how far it travels from left to right, negative for the other way. reversed grows instead, and lands where it stops."""
    g = rng(seed, 1)
    if kind == 'reversed':
        return _reversed(seconds or jitter(g, 1.1, 0.04), move, g)
    long, spot, before, top, after, weight, breath = PASS[kind]
    long = seconds or jitter(g, long, 0.04)
    n, p = ns(long), spot * long
    t = np.arange(n) / SR
    before, top, after = jitter(g, np.array([before, top, after]), 0.07)

    def speed(t):
        """1 where it is nearest. A pass is pointed with wide skirts, because loudness goes with one over the distance."""
        return 1 / (1 + ((t - p) / np.where(t < p, 0.3 * p, 0.27 * (long - p))) ** 2)

    def air(f, t):
        u = speed(t)
        far = np.where(t < p, before, after)
        return hump(f, far * (top / far) ** u, 5, 10 + 9 * (1 - u)) + db(breath) * hump(f, 5200, 5, 9) * u ** 3

    def weigh_down(f, t):
        return hump(f, 60 + 70 * speed(t), 9, 8)
    u, size = speed(t), 512 if long < 0.6 else 1024
    calm = np.exp(-((t - p) / (0.05 * long)) ** 2)
    rough = 1 - (0.34 if kind == 'heavy' else 0.24) * (1 + 0.65 * wander(n, 13, g) + 0.35 * wander(n, 37, g)) * (1 - calm)
    side = high(shaped(n, air, g, size), 260)
    mid = steady(shaped(n, air, g, size)) + db(weight) * steady(shaped(n, weigh_down, g, 2048), 0.04)
    y = pan(mid, move * np.tanh((t - p) / (0.3 * long))) + 0.3 * np.stack([side, -side], 1) / (level(weigh(side)) + 1e-7)[:, None]
    y = times(steady(y, 0.012 if long < 0.6 else 0.03), u ** 1.5 * rough * ramp(t, 0.15 * long) * ramp(long - t, 0.3 * long))
    return done(room(y, 'room', -18), p, 'whoosh', kind)


def _reversed(long, move, g):
    """A tail played backwards: the highs come last, and it stops where it lands."""
    n = ns(long)
    t = np.arange(n) / SR

    def tail(f, t):
        return 10 ** (-3 * np.maximum(long - t, 0) / (long * (0.35 + 1.3 / (1 + (f / 1500) ** 0.9)))) * hump(f, 420, 5, 4.8)
    mid, side = shaped(n, tail, g), high(shaped(n, tail, g), 260) * 0.5
    y = pan(mid, move * (t / long - 1) * 0.6) + np.stack([side, -side], 1)
    y = times(steady(y, 0.03), db(-38 * (1 - t / long) ** 1.15) * ramp(t, 0.2 * long))
    y = np.concatenate([fade(y, 0, 0.012), np.zeros((ns(0.05), 2))])
    return done(room(y, 'plate', -21), long - 0.006, 'whoosh', 'reversed')


def riser(seconds=2.0, tone=0.5, note='A3', seed=1):
    """Climbs, then stops. tone goes from only air at 0 to only pitch at 1."""
    g, n = rng(seed, 2), ns(seconds)
    t = np.arange(n) / SR
    q = t / seconds

    def air(f, t):
        q = t / seconds
        return hump(f, 260 * 12 ** (q ** 1.5), 6, 11 - 4 * q)
    mid, side = steady(shaped(n, air, g)), high(steady(shaped(n, air, g)), 300)
    turn = np.cumsum(5 + 15 * q ** 2.2) / SR
    beat = 1 - (0.15 + 0.4 * q ** 2) * (0.5 - 0.5 * np.cos(TAU * (turn - turn[-1]))) ** 1.6
    rise = hz(note) * 2 ** (q ** 1.8)
    voices = np.zeros((n, 2))
    for k, cents in enumerate(np.linspace(-13, 13, 6)):
        w = np.cumsum(rise * 2 ** (cents / 1200) * (1 + 0.0015 * wander(n, 3, g))) / SR
        w += g.uniform(-0.18, 0.18) - w[-1]     # they drift apart backwards from the end, so none cancels another there
        voices += pan(sum(np.sin(TAU * h * w) / h ** (2.1 - 1.0 * q) for h in range(1, 9)), (-1) ** k * 0.75 * (0.3 + 0.7 * q))
    y = (1 - tone) * (np.stack([mid, mid], 1) + 0.75 * times(np.stack([side, -side], 1), q)) + 1.1 * tone * unit(voices, 0.05)
    y = times(y, db(-36 * (1 - q) ** 1.35) * beat * ramp(t, 0.25 * seconds))
    y = np.concatenate([fade(y, 0, 0.008), np.zeros((ns(0.02), 2))])
    return done(high(room(y, 'plate', -17), 110), seconds - 0.004, 'riser')


def downlifter(seconds=1.8, tone=0.4, note='A4', seed=1):
    """Starts at full strength and falls away, the other half of a riser."""
    g, n = rng(seed, 3), ns(seconds)
    t = np.arange(n) / SR
    q = t / seconds

    def air(f, t):
        return hump(f, 3900 * 0.04 ** ((t / seconds) ** 0.6), 6, 7 + 14 * t / seconds)
    mid, side = steady(shaped(n, air, g)), steady(shaped(n, air, g))
    slide = np.cumsum(hz(note) * 2 ** (-1.6 * q ** 0.8)) / SR
    voices = np.zeros((n, 2))
    for k, cents in enumerate(np.linspace(-14, 14, 4)):
        voices += pan(sum(np.sin(TAU * h * slide * 2 ** (cents / 1200)) / h ** 1.9 for h in range(1, 7)), (-1) ** k * 0.7)
    beat = 1 - 0.32 * q ** 0.3 * (0.5 - 0.5 * np.cos(TAU * np.cumsum(15 - 11 * q ** 0.6) / SR))
    y = (1 - tone) * (np.stack([mid, mid], 1) + 0.6 * np.stack([side, -side], 1)) + 1.1 * tone * unit(voices, 0.05)
    y = times(y, beat * dies(t, 0.3 * seconds, 0.003) * ramp(seconds - t, 0.6 * seconds))
    return done(room(np.concatenate([np.zeros((at(PRE), 2)), y]), 'hall', -13), PRE, 'downlifter')


def subdrop(seconds=1.6, note='F1', seed=1):
    """The floor gives way. The overtones let a phone hear it too."""
    g = rng(seed, 4)
    t = tt(seconds)
    end = jitter(g, hz(note), 0.012)
    w = fall(t, end * jitter(g, 2.35, 0.06), end, jitter(g, 0.17, 0.12) * seconds)
    y = warm(np.sin(w) + 0.16 * np.sin(2 * w + 0.4), 1.9) + 0.09 * np.sin(3 * w) * np.exp(-t / (0.2 * seconds))
    y = low(y, 420) * dies(t, 0.42 * seconds, 0.006) * ramp(seconds - t, 0.45 * seconds)
    return done(room(stack((PRE, y, 0), (PRE, burst(0.09, 0.018, 40, 300, g), -13)), 'room', -22), PRE, 'subdrop')


# ---- weight
def impact(kind='thud', size=1.0, note=None, seed=1):
    """Two things meet: a soft thud, a deep boom, struck metal, breaking glass. size above 1 is bigger and lower. note is where a thud or a boom settles."""
    g = rng(seed, 5)
    y = {'thud': lambda: _thud(size, g, note or 'D2'), 'boom': lambda: _boom(size, g, note or 'E1'), 'metal': lambda: _metal(size, g), 'glass': lambda: _glass(size, g)}[kind]()
    return done(y, PRE, 'impact', kind)


def _skin(g, start, end, drop, tau, seconds, size=1.0, off=0.02):
    """A heavy thing giving way: a low tone that falls as it lets go, with a duller second one. off is how far the end may miss its pitch."""
    t = tt(seconds * size)
    start, end = jitter(g, start, 0.03) / size, jitter(g, end, off) / size
    y = np.sin(fall(t, start, end, drop)) * dies(t, tau * size, 0.0012)
    y = warm(y + 0.24 * np.sin(fall(t, start * 2.1, end * 2.27, drop)) * dies(t, tau * 0.45, 0.001), 1.35)
    return y * ramp(t[-1] - t, 0.4 * seconds * size)


def _thud(size, g, note):
    wood = strike(modes(0.12, jitter(g, np.array([168, 287, 421, 660, 1040]) / size, 0.05), [0.034, 0.024, 0.017, 0.011, 0.007], [1, 0.8, 0.6, 0.4, 0.25]), pulse(1.6, g, 0.3))
    y = stack((PRE, _skin(g, 2.4 * hz(note), hz(note), 0.017, 0.075, 0.5, size, 0.004), 0), (PRE, burst(0.16, 0.014, 90, 2200, g, 0.0012), -7), (PRE, wood, -3))
    return room(y, 'room', -14)


def _boom(size, g, note):
    n = ns(2.6 * size)
    t = np.arange(n) / SR
    rumble = shaped(n, lambda f, t: hump(f, (78 - 22 * ramp(t, 0.6)) / size, 9, 8), g, 4096) * (1 + 0.45 * wander(n, 9, g)) * dies(t, 0.5 * size, 0.03)
    dirt = [shaped(n, lambda f, t: hump(f, 140 + 900 * np.exp(-t / 0.12), 4, 7), g) * dies(t, 0.26 * size, 0.004) for _ in range(2)]
    y = stack((PRE, _skin(g, 2.8 * hz(note), hz(note), 0.055, 0.3, 2.0, size, 0.004), -2), (PRE, burst(0.1, 0.012, 300, 4200, g, 0.0008), -12), (PRE, pan(rumble * ramp(2.6 * size - t, size)), 0), (PRE, times(np.stack(dirt, 1), ramp(2.6 * size - t, size)), -4))
    return room(y, 'hall', -11)


def _metal(size, g):
    m, k = np.meshgrid(np.arange(1, 13), np.arange(1, 10))
    f = np.sort((52 / size * (m ** 2 + 1.63 * k ** 2) ** 0.95).ravel())
    f = jitter(g, f[(f > 140) & (f < 9500)], 0.02)
    tau = 0.5 * size / (1 + (f / 900) ** 0.9) * g.uniform(0.35, 1.5, len(f))
    a = g.uniform(0.2, 1, len(f)) * (f / 300) ** 0.3 * (1 + (f / 1500) ** 2) ** -0.5
    ear = [modes(2.2 * size, np.concatenate([f, f * 1.0031]), np.tile(tau, 2), np.concatenate([a, a]) * g.uniform(0.3, 1, 2 * len(f))) for _ in range(2)]
    ring = np.stack([strike(0.8 * ear[c] + 0.2 * ear[1 - c], pulse(0.6, g, 0.25)) for c in (0, 1)], 1)
    crash = np.stack([band(g.standard_normal(ns(0.5)), 700, 6000, 1) * dies(tt(0.5), 0.055, 0.0004) for _ in range(2)], 1)
    shake = PRE + np.cumsum(g.uniform(0.012, 0.05, 5))
    y = stack((PRE, ring, 0), *((s, ring[at(0.001 * i):], -7 - 3 * i) for i, s in enumerate(shake)), (PRE, crash, -9), (PRE, _skin(g, 136, 62, 0.02, 0.1, 0.6, size), -5))
    return low(room(y, 'plate', -15), 9500, 1)


def _shard(g, tau):
    """One splinter of glass ringing on its own."""
    f = 1900 * 4 ** g.uniform()
    ratio = np.array([1, g.uniform(1.5, 1.8), g.uniform(2.3, 2.8), g.uniform(3.6, 4.3)])
    return unit(strike(modes(9 * tau, f * ratio, tau * np.array([1, 0.7, 0.45, 0.3]), [1, 0.55, 0.4, 0.2]), pulse(0.16, g, 0.4)), 0.002)


def _glass(size, g):
    pane = strike(modes(0.4, jitter(g, np.array([830, 1370, 2140, 2980, 3890, 5230, 6710]) / size, 0.05), [0.04, 0.034, 0.03, 0.028, 0.024, 0.018, 0.012], [0.6, 0.9, 1, 0.9, 0.7, 0.5, 0.4]), pulse(0.25, g, 0.4))
    s = poisson(lambda s: 150 * np.exp(-s / 0.1) + 60 * np.exp(-((s - 0.42) / 0.2) ** 2), 1.1, g)
    a = db(-8 - 15 * g.uniform(0, 1, len(s))) * np.exp(-s / 0.7)
    y = grains(1.6, PRE + 0.012 + s, lambda i: pan(a[i] * _shard(g, g.uniform(0.008, 0.045)), g.uniform(-0.8, 0.8)))
    for part, gain in ((burst(0.12, 0.010, 1300, 11000, g), 0), (pane, -4), (_skin(g, 330, 170, 0.01, 0.03, 0.2), -18)):
        add(y, unit(part, 0.002), at(PRE), db(gain))
    return low(room(y, 'room', -13), 12000, 1)


# ---- hands
def _tap(g, f, tau, a, ms, grit=0.3):
    """A small body struck once. f in Hz, tau in milliseconds. Plastic, wood and thin steel ring in crowds of tones, not in single ones."""
    f, tau, a = (np.array(v, float)[:, None] for v in (f, tau, a))
    crowd = np.array([[1, 0.75, 0.75, 0.6, 0.6]])
    f = jitter(g, f, 0.03) * np.exp(0.13 * g.standard_normal((len(f), 5)) * (crowd < 1))
    tau = tau / 1000 * np.exp(0.25 * g.standard_normal(f.shape))
    return strike(modes(8 * tau.max(), f, tau, a * crowd * np.exp(0.4 * g.standard_normal(f.shape)), g), pulse(ms, g, grit))


def _snap(g, up=1.0):
    """Two leaves of a small contact meeting a moment apart."""
    shell = np.array([1180, 2310, 3420, 5150, 7300]) * up, [5, 4, 3, 2, 1.4], [0.8, 1, 0.75, 0.4, 0.2]
    return stack((0, _tap(g, *shell, 0.22), 0), (g.uniform(0.0011, 0.0019), _tap(g, *shell, 0.22), -5),
                 (0, _tap(g, np.array([215, 395, 640]) * up, [13, 9, 7], [1, 0.8, 0.5], 1.3), -8), (0, burst(0.03, 0.0022, 1500, 9000, g, 0.0002), -6))


def click(seed=1):
    """A mouse button, down and up again."""
    g = rng(seed, 6)
    return done(room(stack((PRE, _snap(g), 0), (PRE + g.uniform(0.078, 0.104), _snap(g, 1.16), -7)), 'close', -20), PRE, 'click')


def _key(g, heavy=0.0):
    """A cap goes down, meets the plate, trembles once and comes back up."""
    k = 1 - 0.32 * heavy
    down = stack((0, _tap(g, np.array([228, 410, 575]) * k, [14, 11, 8], [1, 0.8, 0.5], 2.2), -8), (0, _tap(g, np.array([1080, 1790, 2610, 3900, 5400]) * k, [9, 8, 6, 4, 3], [0.8, 1, 0.8, 0.5, 0.25], 0.3), 0),
                 (0, burst(0.04, 0.004, 1300, 7500, g, 0.0003), -5), (g.uniform(0.007, 0.011), _tap(g, np.array([1350, 2300, 3500]) * k, [6, 5, 3], [1, 0.8, 0.4], 0.3), -8))
    up = stack((0, _tap(g, np.array([420, 890, 1700, 2900]) * k, [10, 8, 6, 4], [0.6, 1, 0.9, 0.5], 0.4), 0), (0, burst(0.03, 0.003, 1500, 7500, g, 0.0003), -7))
    parts = [(0, down, 0), (g.uniform(0.07, 0.1), up, -8)]
    if heavy:
        parts += [(0, _skin(g, 150, 96, 0.01, 0.03, 0.16), -4), (0.013, _tap(g, [780, 1500, 2300], [9, 7, 5], [1, 0.8, 0.5], 0.5), -6)]
    return stack(*parts)


def key(kind='letter', seed=1):
    """One key of a keyboard: letter, or the longer and lower space."""
    return done(room(stack((PRE, _key(rng(seed, 7), float(kind == 'space')), 0)), 'close', -18), PRE, 'key')


def typing(count=14, seconds=1.7, times=None, seed=1):
    """Many keys, the first one on the cue. times sets each key by hand, as seconds of the film or of the sound: only the gaps between them count."""
    g = rng(seed, 8)
    if times is None:
        gap = np.exp(0.33 * g.standard_normal(max(1, count - 1))) * np.where(g.uniform(size=max(1, count - 1)) < 0.16, 2.1, 1)
        times = np.concatenate([[0], np.cumsum(gap) / gap.sum() * seconds])[:count]
    times = np.sort(np.array(times, float)) - min(times)
    space = [i > 1 and i < len(times) - 1 and times[i + 1] - times[i] > 1.7 * (times[-1] - times[0]) / max(1, len(times) - 1) for i in range(len(times))]
    y = grains(times[-1] + 0.4, PRE + times, lambda i: pan(unit(_key(g, 0.8 * space[i])) * db(0 if i == 0 else g.uniform(-5, 0)), g.uniform(-0.28, 0.28)))
    return done(room(y, 'close', -17), PRE, 'typing')


def button(kind='press', seed=1):
    """A larger button under a finger. press goes down, release comes back lighter and higher."""
    g = rng(seed, 9)
    if kind == 'release':
        y = stack((PRE, _tap(g, [355, 610, 930, 1580], [15, 12, 9, 6], [0.8, 1, 0.6, 0.35], 0.9), 0), (PRE, _tap(g, [2300, 3700], [4, 3], [1, 0.4], 0.3), -5), (PRE, burst(0.03, 0.004, 900, 6500, g), -9))
    else:
        y = stack((PRE, _skin(g, 190, 118, 0.012, 0.03, 0.2), 0), (PRE, _tap(g, [246, 420, 690, 1130], [20, 15, 10, 7], [1, 0.8, 0.5, 0.3], 1.8), -1),
                  (PRE, _tap(g, [1720, 2650, 3900], [6, 5, 3], [1, 0.6, 0.3], 0.3), -4), (PRE, burst(0.05, 0.006, 500, 6000, g, 0.0006), -9))
    return done(room(y, 'close', -17), PRE, 'button', kind)


def pop(size=0.5, seed=1):
    """A bubble or a stopper letting go: a small space opens and its note jumps up. size 0 is tiny, 1 is a bottle."""
    g = rng(seed, 10)
    f = jitter(g, 1050 * 0.29 ** size, 0.05)
    t = tt(0.3)
    glide = np.cumsum(f * (0.62 + 0.62 * (1 - np.exp(-t / (0.007 + 0.016 * size))))) / SR
    tau = 0.016 + 0.028 * size
    body = np.sin(TAU * glide) * dies(t, tau, 0.0016) + 0.2 * np.sin(2 * TAU * glide + 0.6) * dies(t, 0.55 * tau, 0.001) + 0.07 * np.sin(3.1 * TAU * glide) * dies(t, 0.3 * tau)
    lips = burst(0.04, 0.0028, 700, 6500, g, 0.0003)
    puff = burst(0.12, 0.018, 0.8 * f, 3.2 * f, g, 0.002)
    return done(room(stack((PRE, body, 0), (PRE, lips, -8), (PRE + 0.001, puff, -12)), 'close', -17), PRE, 'pop')


def tick(kind='soft', seed=1):
    """One small step: soft like a fingernail on wood, or a clock."""
    g = rng(seed, 11)
    if kind == 'clock':
        steel = [2900, 4300, 6100], [13, 9, 6], [1, 0.6, 0.3]
        y = stack((PRE, _tap(g, *steel, 0.2), 0), (PRE + g.uniform(0.004, 0.006), _tap(g, *steel, 0.2), -6), (PRE, burst(0.03, 0.004, 1600, 8000, g, 0.0002), -7), (PRE, _tap(g, [470, 860, 1490], [14, 10, 7], [1, 0.8, 0.5], 0.8), -6))
    else:
        h = g.uniform(500, 700)
        y = stack((PRE, _tap(g, [h, 2.83 * h, 4.6 * h], [11, 6, 3], [1, 0.42, 0.16], 0.5), 0), (PRE, burst(0.03, 0.0028, 900, 6500, g), -7))
    return done(room(y, 'close', -18), PRE, 'tick', kind)


def counter(seconds=1.4, count=22, times=None, seed=1):
    """A number runs up, slows down and stops on a last, larger tick. times sets each tick by hand, as seconds of the film or of the sound.
    The usual spacing is that of a value easing out with a square."""
    g = rng(seed, 12)
    s = np.sort(np.array(times, float)) - min(times) if times is not None else seconds * (1 - np.sqrt(1 - np.arange(1, count + 1) / count))
    s, q = s + PRE, np.linspace(0, 1, len(s))

    def one(i):
        h = 560 * 2 ** (0.5 * q[i])
        return pan(unit(_tap(g, [h, 2.83 * h, 4.4 * h], [9, 5, 3], [1, 0.4, 0.15], 0.5)) * db(-13 + 6 * q[i] + g.uniform(-1, 1)), 0.25 * np.sin(2.4 * i))
    y = grains(s[-1] + 0.4, s[:-1], one)
    last = stack((0, _tap(g, [523, 1480, 2380], [26, 13, 7], [1, 0.45, 0.2], 0.7), 0), (0, _skin(g, 170, 128, 0.01, 0.035, 0.2), -4), (0, burst(0.02, 0.003, 900, 6000, g), -12))
    add(y, last, at(s[-1]), 1 / level(last, 0.01).max())
    return done(room(y, 'close', -17), s[-1] + 0.002, 'counter')


# ---- small bright things
def _bar(g, f, seconds, bright=0.5):
    """A metal bar on felt: the note, two far overtones that leave quickly, and a second note close by that makes it live."""
    tau = 0.55 * seconds * (880 / f) ** 0.35
    ring = modes(seconds, f * np.array([1, 1.0011, 2.003, 2.756, 5.404]), tau * np.array([1, 0.7, 0.35, 0.26, 0.06]), [1, 0.25, 0.14, 0.4 * bright, 0.42 * bright])
    return strike(ring, pulse(0.14))


def chime(notes=('G5', 'D6', 'G6'), gap=0.09, seed=1):
    """Notes on struck bars, the last one the loudest."""
    g = rng(seed, 13)
    s = PRE + gap * np.arange(len(notes)) + np.concatenate([g.uniform(-0.004, 0.004, len(notes) - 1), [0]]).clip(-PRE / 2)
    y = np.zeros((at(s[-1]) + ns(2.6), 2))
    for i, note in enumerate(notes):
        last = i == len(notes) - 1
        add(y, pan(unit(_bar(g, hz(note), 2.4, 0.55)), 0 if last else 0.5 * (-1) ** i), at(s[i]), db(0 if last else -7))
    return done(room(y, 'hall', -13), s[-1] + 0.002, 'chime')


PENTA = np.array([0, 2, 4, 7, 9])


def sparkle(seconds=1.0, note='C7', seed=1):
    """Glints: one clear one, then smaller ones falling away around it, all from one key."""
    g = rng(seed, 14)
    s = np.concatenate([[0], np.sort(seconds * g.uniform(0.02, 1, 17) ** 1.25)])
    steps = np.concatenate([[7], PENTA[g.integers(0, 5, 17)] + 12 * g.integers(-1, 2, 17)])

    def one(i):
        f = hz(midi(note) + steps[i])
        return pan(unit(_bar(g, f, 1.0 if i == 0 else g.uniform(0.25, 0.6), 0.7), 0.004) * db(0 if i == 0 else -7 - 13 * s[i] / seconds - g.uniform(0, 6)), 0 if i == 0 else g.uniform(-0.85, 0.85))
    y = grains(seconds + 1.0, PRE + s, one)
    return done(room(y, 'plate', -11), PRE, 'sparkle')


def shimmer(seconds=2.8, notes=('C5', 'G5', 'D6', 'E6'), seed=1):
    """Light moving over something: a held chord that glitters, swells and leaves."""
    g, n = rng(seed, 15), ns(seconds)
    t, p = np.arange(n) / SR, 0.45 * seconds
    y = np.zeros((n, 2))
    for i, note in enumerate(notes):
        for h, a in ((1, 0), (2.003, -9), (3.01, -17)):
            glow = (0.5 + 0.5 * wander(n, 5 + 2 * h, g)) ** 1.6
            y += pan(np.sin(TAU * hz(note) * h * t + g.uniform(0, 6) + 0.6 * wander(n, 1.2, g)) * glow, 0.8 * (-1) ** (i + int(h))) * db(a - 1.5 * i)
    s = poisson(lambda s: 26, seconds, g)
    glints = grains(seconds, s, lambda i: pan(unit(_bar(g, hz(midi(notes[g.integers(len(notes))]) + 12), 0.35, 0.6), 0.004) * db(-g.uniform(0, 12)), g.uniform(-0.9, 0.9)))
    air = np.stack([shaped(n, lambda f, t: hump(f, 6200, 9, 9), g) for _ in range(2)], 1)
    y = unit(y, 0.05) + db(-9) * unit(glints, 0.02) + db(-24) * unit(air, 0.05)
    y = times(y, np.where(t < p, ramp(t, p) ** 1.5, ramp(seconds - t, seconds - p) ** 1.5))
    return done(room(y, 'hall', -10), p, 'shimmer')


# ---- paper
def _crackle(seconds, rate, g, a, b, ms=1.2, heavy=0.75):
    """Many tiny breaks. rate(s) is how many a second. Most are faint and a few are not, as in paper, fire and vinyl."""
    out = np.zeros((ns(seconds), 2))
    for k in range(8):
        s = poisson(lambda s: rate(s) / 8, seconds, g)
        x, f = np.zeros(len(out)), a * (b / a) ** ((k + g.uniform()) / 8)
        x[np.minimum((s * SR).astype(int), len(out) - 1)] = np.exp(heavy * g.standard_normal(len(s))) * g.choice([-1, 1], len(s))
        size = ms * (2200 / f) ** 0.4 / 1000
        out += pan(strike(x, unit(burst(8 * size, size, 0.6 * f, 1.7 * f, g, 0.0001))), g.uniform(-0.6, 0.6))
    return out


def paper(seconds=0.7, seed=1):
    """A sheet is moved under a hand."""
    g, n = rng(seed, 16), ns(seconds)
    t, p = np.arange(n) / SR, g.uniform(0.4, 0.5) * seconds
    move = np.exp(-((t - p) / np.where(t < p, 0.5 * p, 0.5 * (seconds - p))) ** 2)
    hand = move * (0.72 + 0.28 * wander(n, 11, g))
    slide = np.stack([shaped(n, lambda f, t: hump(f, 2300 + 1500 * np.exp(-((t - p) / (0.3 * seconds)) ** 2), 5, 5), g, 512) for _ in range(2)], 1)
    folds = _crackle(seconds, lambda s: 60 + 420 * np.interp(s, t, hand) ** 1.5, g, 900, 8500)
    y = unit(times(slide, hand), 0.02) + db(-1) * unit(times(folds, hand ** 0.6), 0.02)
    return done(low(room(y, 'close', -15), 8500, 1), p, 'paper')


def page(seed=1):
    """A page is lifted, swings over and lies down."""
    g = rng(seed, 17)
    p, long = jitter(g, 0.4, 0.05), 0.85
    n = ns(long)
    t = np.arange(n) / SR
    lift = np.exp(-((t - 0.3 * p) / 0.055) ** 2)
    swing = np.where(t < p, np.exp(-((t - p) / 0.1) ** 2), np.exp(-(t - p) / 0.03))
    rub = np.stack([shaped(n, lambda f, t: hump(f, 3600 - 1700 * ramp(t, p), 5, 6), g, 512) for _ in range(2)], 1)
    air = pan(shaped(n, lambda f, t: hump(f, 420 + 900 * np.exp(-((t - p) / 0.07) ** 2), 5, 8), g, 512))
    folds = _crackle(long, lambda s: 30 + 260 * np.interp(s, t, lift) + 380 * np.exp(-((s - p) / 0.02) ** 2) + 90 * (s > p) * np.exp(-(s - p) / 0.1), g, 900, 8000)
    slap = stack((0, burst(0.12, 0.011, 700, 7000, g, 0.0008), 0), (0, _skin(g, 190, 104, 0.012, 0.028, 0.16), -12), (0, _tap(g, [410, 760, 1330], [12, 9, 6], [1, 0.8, 0.5], 1.4), -9))
    y = db(-14) * unit(times(rub, lift + 0.55 * swing), 0.02) + db(-10) * unit(times(air, swing), 0.02) + db(-9) * unit(folds, 0.004)
    add(y, unit(slap, 0.004), at(p))
    return done(room(times(y, ramp(long - t, 0.3)), 'close', -14), p + 0.001, 'page')


# ---- current
def _arc(seconds, g, start=900, end=140, mains=60):
    """Air breaking down at the top of every half wave."""
    n = ns(seconds)
    top = np.abs(np.sin(TAU * mains * np.arange(n) / SR)) ** 5
    x = _crackle(seconds, lambda s: 5 * top[min(n - 1, int(s * SR))] * start * (end / start) ** (s / seconds), g, 1300, 8200, 0.5, 1.1)
    return x + 0.35 * times(np.stack([band(g.standard_normal(n), 1400, 7000, 1) for _ in range(2)], 1), top)


def _buzz(n, g, mains=60, sharp=0.5):
    """The hum of a coil: twice the mains and its multiples, never quite still."""
    t = np.arange(n) / SR
    w = TAU * 2 * mains * t + 0.12 * wander(n, 2, g)
    y = sum(a * np.sin(h * w + g.uniform(0, 6)) * (1 + 0.25 * wander(n, 4, g)) for h, a in ((0.5, 0.35), (1, 1), (2, 0.5), (3, 0.42 * sharp), (4, 0.3 * sharp), (5, 0.26 * sharp), (7, 0.16 * sharp), (9, 0.1 * sharp)))
    return y + 0.16 * sharp * band(g.standard_normal(n), 900, 4200, 1) * np.maximum(0, np.sin(w)) ** 3


def spark(seconds=0.32, seed=1):
    """A short electric arc."""
    g = rng(seed, 18)
    y = times(_arc(seconds, g), dies(tt(seconds), 0.3 * seconds, 0.0003))
    y = stack((PRE, y, -3), (PRE, pan(burst(0.06, 0.004, 900, 8000, g, 0.0002)), 0), (PRE, pan(_tap(g, [320, 700], [9, 6], [1, 0.7], 0.6)), -9))
    return done(low(room(y, 'close', -15), 10000, 1), PRE, 'spark')


def hum(seconds=2.5, mains=60, seed=1):
    """A transformer or a tired lamp, for as long as it is on."""
    g, n = rng(seed, 19), ns(seconds)
    y = steady(_buzz(n, g, mains), 0.05) * ramp(tt(seconds), 0.08) * ramp(seconds - tt(seconds), 0.12)
    return done(room(y, 'close', -14), 0.04, 'hum')


def neon(seconds=2.2, seed=1):
    """A tube tries, flickers, and stays on with a hum for some seconds."""
    g = rng(seed, 20)
    s = np.cumsum([0.0, g.uniform(0.1, 0.16), g.uniform(0.05, 0.09), g.uniform(0.16, 0.24), g.uniform(0.06, 0.1)]) + PRE
    on = s[-1]
    y = np.zeros((at(on) + ns(seconds), 2))

    def flick(i, long):
        glass = _tap(g, [1950, 3120, 4870], [42, 30, 18], [1, 0.7, 0.35], 0.3)
        return stack((0, times(_arc(long, g, 1100, 300), dies(tt(long), 0.45 * long, 0.0003)), -2), (0, pan(burst(0.04, 0.003, 900, 8000, g, 0.0002)), 0), (0, pan(glass), -13), (0, pan(_tap(g, [260, 520], [14, 9], [1, 0.6], 1.0)), -7))
    for i, a in enumerate((-9, -14, -6, -11)):
        add(y, flick(i, g.uniform(0.03, 0.07)), at(s[i]), db(a))
    add(y, flick(4, 0.16), at(on))
    n = ns(seconds)
    t = np.arange(n) / SR
    glow = steady(_buzz(n, g, sharp=0.8), 0.05) * curve(t, (0, -16), (0.05, -13), (0.4, -17), (seconds, -22)) * ramp(t, 0.02) * ramp(seconds - t, 0.5 * seconds)
    add(y, pan(glow * db(todb(loud_rms(y))), 0), at(on))
    return done(low(room(y, 'room', -17), 10000, 1), on, 'neon')


# ---- mechanisms
def shutter(seed=1):
    """A camera: the mirror goes up, the curtain runs, the mirror falls and the next frame is wound on. It lands on the curtain."""
    g = rng(seed, 21)
    p = 0.05

    def blade(up=1.0):
        return stack((0, _tap(g, np.array([1350, 2250, 3300, 4700, 6600]) * up, [9, 8, 6, 5, 3], [0.8, 1, 0.9, 0.5, 0.25], 0.3), 0), (0, burst(0.05, 0.007, 1500, 9000, g, 0.0003), -2), (g.uniform(0.004, 0.007), _tap(g, np.array([1500, 2700, 4100]) * up, [6, 5, 4], [1, 0.8, 0.4], 0.3), -6))
    mirror = stack((0, _tap(g, [430, 760, 1290, 2200], [14, 11, 8, 6], [0.8, 1, 0.8, 0.6], 0.6), 0), (0, burst(0.04, 0.006, 900, 6500, g), -4))
    long = 0.16
    t = tt(long)
    gear = band(g.standard_normal(ns(long)), 1500, 5200, 1) * (0.35 + 0.65 * np.maximum(0, np.sin(TAU * np.cumsum(260 + 60 * ramp(t, long)) / SR)) ** 3) * ramp(t, 0.02) * ramp(long - t, 0.05)
    gap = jitter(g, 0.058, 0.06)
    y = stack((0.004, mirror, -8), (p, blade(), 0), (p, _skin(g, 240, 150, 0.01, 0.022, 0.12), -15), (p + gap, blade(0.9), -4), (p + gap + 0.026, mirror, -7), (p + gap + 0.05, gear, -20))
    return done(room(y, 'close', -15), p, 'shutter')


def switch(seed=1):
    """A light switch on a wall: the rocker snaps over and the box behind it answers."""
    g = rng(seed, 22)
    snap = _tap(g, [1260, 2050, 3150, 4600], [8, 6, 5, 3], [1, 0.9, 0.6, 0.3], 0.35)
    y = stack((PRE, snap, 0), (PRE + g.uniform(0.004, 0.006), snap, -8), (PRE, _tap(g, [182, 296, 470, 720], [13, 11, 9, 7], [1, 0.9, 0.7, 0.5], 1.2), -8), (PRE, burst(0.05, 0.006, 1200, 8000, g, 0.0002), -3))
    return done(room(y, 'room', -13), PRE, 'switch')


def lamp(seconds=1.6, seed=1):
    """A big stage lamp is switched on: the breaker, the weight behind it, a hum that settles and a filament that ticks as it warms."""
    g, n = rng(seed, 23), ns(seconds)
    t = np.arange(n) / SR
    clunk = stack((0, _tap(g, [236, 388, 610, 940, 1500], [38, 30, 22, 14, 8], [1, 0.9, 0.7, 0.45, 0.25], 1.0), 0), (g.uniform(0.007, 0.01), _tap(g, [420, 760, 1320], [22, 15, 9], [1, 0.7, 0.4], 0.7), -7), (0, burst(0.06, 0.006, 400, 5000, g), -10))
    glow = steady(_buzz(n, g, sharp=0.45), 0.05) * curve(t, (0, -30), (0.09, 0), (0.5, -7), (seconds, -30)) * ramp(seconds - t, 0.4 * seconds)
    ticks = grains(seconds, 0.15 + poisson(lambda s: 9 * np.exp(-s / 0.4), seconds - 0.3, g), lambda i: pan(unit(_tap(g, [3300, 5100], [9, 5], [1, 0.4], 0.2), 0.002) * db(-g.uniform(0, 10)), g.uniform(-0.4, 0.4)))
    y = stack((PRE, _skin(g, 124, 54, 0.026, 0.15, 0.9), -2), (PRE, clunk, 0), (PRE, glow, -17), (PRE, ticks, -27) if ticks.any() else (PRE, glow, -60))
    return done(room(y, 'hall', -13), PRE, 'lamp')


# ---- weather, water, fire, body
def _bubble(g, f, tau, rise=2.2):
    """A pocket of air in water rings at a note set by its size, and goes up as it nears the surface."""
    t = tt(7 * tau)
    return np.sin(TAU * np.cumsum(f * (1 + rise * t / (7 * tau)) ** 0.9) / SR) * dies(t, tau, 0.0022) * ramp(t[-1] - t, tau)


def water(kind='drop', seconds=None, seed=1):
    """One drop, a splash, or a stream that runs for some seconds."""
    g = rng(seed, 24)
    if kind == 'drop':
        f = jitter(g, 520, 0.12)
        after = [(PRE + s, _bubble(g, f * g.uniform(1.4, 2.8), g.uniform(0.008, 0.018), g.uniform(0.6, 1.4)), -7 - 45 * s - g.uniform(0, 6)) for s in 0.03 + np.sort(g.uniform(0, 0.25, 6))]
        y = stack((PRE, burst(0.02, 0.0018, 1500, 8000, g, 0.0003), -5), (PRE, _tap(g, [380, 900], [5, 3], [1, 0.6], 1.0), -8), (PRE + 0.007, _bubble(g, f, 0.028, 1.3), 0), *after)
        return done(room(y, 'hall', -17), PRE, 'water', kind)
    if kind == 'splash':
        long = seconds or 1.3
        n, k = ns(long), long / 1.3
        t = np.arange(n) / SR
        sheet = np.stack([shaped(n, lambda f, t: hump(f, 700 + 2600 * np.exp(-t / (0.12 * k)), 4, 6), g, 512) for _ in range(2)], 1)
        sheet = times(sheet, dies(t, 0.09 * k, 0.002) + 0.2 * ramp(t, 0.3 * k) * np.exp(-np.maximum(t - 0.3 * k, 0) / (0.13 * k)) * (1 + 0.5 * wander(n, 22, g)))
        s = 0.02 + poisson(lambda s: 160 * np.exp(-s / (0.12 * k)) + 90 * np.exp(-((s / k - 0.36) / 0.16) ** 2), long - 0.2 * k, g)
        a = -4 - 14 * g.uniform(size=len(s)) - 7 * s / k
        drops = grains(long, s, lambda i: pan(unit(_bubble(g, 330 * 10 ** (g.uniform() ** 0.8), g.uniform(0.006, 0.02), g.uniform(0.4, 1.6)), 0.003) * db(a[i]), g.uniform(-0.7, 0.7)))
        gulp = _bubble(g, 150, 0.06, 1.1)
        y = stack((PRE, sheet, 0), (PRE, times(drops, ramp(long - t, 0.3 * k)), -2), (PRE + 0.03, gulp, -9), (PRE, _skin(g, 210, 96, 0.02, 0.05, 0.3), -8), (PRE, burst(0.03, 0.003, 800, 7000, g, 0.0003), -3))
        return done(room(y, 'room', -14), PRE, 'water', kind)
    long = seconds or 3.0
    n = ns(long)
    t = np.arange(n) / SR
    bed = np.stack([shaped(n, lambda f, t: hump(f, 1500, 5, 5), g) for _ in range(2)], 1)
    s = poisson(lambda s: 210, long, g)
    drops = grains(long, s, lambda i: pan(_bubble(g, 420 * 9 ** g.uniform(), g.uniform(0.004, 0.014), g.uniform(0.2, 1.4)) * np.exp(0.7 * g.standard_normal()), g.uniform(-0.8, 0.8)))
    y = times(steady(unit(bed, 0.05) + 1.3 * unit(drops, 0.05), 0.05), ramp(t, 0.12) * ramp(long - t, 0.2))
    return done(room(y, 'room', -16), 0.06, 'water', kind)


def wind(seconds=4.0, seed=1):
    """A gust: a low push and a few whistling edges that slide with its strength."""
    g, n = rng(seed, 25), ns(seconds)
    t, p = np.arange(n) / SR, g.uniform(0.44, 0.54) * seconds
    gust = np.exp(-((t - p) / (0.3 * seconds)) ** 2) * (0.8 + 0.2 * wander(n, 1.6, g))
    gust /= np.interp(p, t, gust)
    y = np.zeros((n, 2))
    for f0, narrow, a in ((190, 14, -4), (355, 46, 1), (610, 60, 0), (1130, 60, -8)):
        slide = f0 * 2 ** (0.8 * gust - 0.5 + 0.3 * wander(n, 1.3, g))
        edge = steady(shaped(n, lambda f, t: db(-narrow * np.abs(np.log2(np.maximum(f, 1) / np.interp(t, np.arange(n) / SR, slide))) ** 1.2), g, 4096), 0.1)
        y += pan(edge * (0.6 + 0.4 * wander(n, 1.7, g)), 0.7 * wander(n, 0.4, g)) * db(a)
    push = np.stack([shaped(n, lambda f, t: hump(f, 85, 6, 7), g, 4096) for _ in range(2)], 1)
    y = unit(y, 0.1) + 0.8 * unit(push, 0.1)
    y = times(steady(y, 0.08), np.clip(gust, 0.02, 1.2) ** 1.7 * ramp(t, 0.15 * seconds) * ramp(seconds - t, 0.2 * seconds))
    return done(y, p, 'wind')


def fire(seconds=4.0, seed=1):
    """Wood burning close by, with a crack now and then."""
    g, n = rng(seed, 26), ns(seconds)
    t, p = np.arange(n) / SR, min(0.35, 0.2 * seconds)
    roar = np.stack([shaped(n, lambda f, t: hump(f, 125, 5, 6), g, 2048) for _ in range(2)], 1)
    roar = times(roar, 1 + 0.5 * wander(n, 6, g))
    hiss = np.stack([shaped(n, lambda f, t: hump(f, 3800, 4, 6), g) for _ in range(2)], 1)
    fizz = _crackle(seconds, lambda s: 42 * (1 + 0.8 * np.sin(1.7 * s + seed)), g, 1100, 7500, 0.9, 1.2)

    def crack():
        return stack((0, _tap(g, np.array([520, 980, 1700, 2900]) * g.uniform(0.75, 1.5), [9, 7, 5, 3], [0.8, 1, 0.8, 0.4], 0.5), 0), (0, burst(0.03, g.uniform(0.002, 0.005), 700, 7500, g, 0.0002), -2), (g.uniform(0.006, 0.02), burst(0.02, 0.002, 1200, 8000, g, 0.0002), -8))
    s = np.concatenate([[p], poisson(lambda s: 6.5 * (s > 0.05), seconds - 0.2, g)])
    s = s[(s == p) | (np.abs(s - p) > 0.06)]
    pops = grains(seconds, s, lambda i: pan(crack() * db(0 if i == 0 else -5 - g.exponential(6)), g.uniform(-0.5, 0.5) * (i > 0)))
    y = db(-17) * unit(roar, 0.05) + db(-37) * unit(hiss, 0.05) + db(-14) * unit(fizz, 0.005) + unit(pops, 0.003)
    y = times(y, ramp(t, 0.6 * p) * ramp(seconds - t, 0.15 * seconds))
    return done(room(y, 'close', -18), p + 0.001, 'fire')


def roomtone(seconds=5.0, seed=1):
    """An empty room with nobody in it, to lie under a silence."""
    g, n = rng(seed, 27), ns(seconds)
    t = np.arange(n) / SR
    mid = shaped(n, lambda f, t: hump(f, 95, 6, 7.5), g, 4096) * (1 + 0.1 * wander(n, 0.6, g))
    side = high(shaped(n, lambda f, t: hump(f, 160, 5, 7.5), g, 4096), 140) * 0.7
    y = np.stack([mid + side, mid - side], 1) + 0.09 * unit(_buzz(n, g, sharp=0.1), 0.1)[:, None] * mid.std()
    return done(times(steady(y, 0.05), ramp(t, 0.2) * ramp(seconds - t, 0.4)), 0.1, 'roomtone')


def heart(beats=2, bpm=62, seed=1):
    """Two valves closing, heard through a chest."""
    g = rng(seed, 28)

    def valve(start, end, tau, loud):
        t = tt(0.3)
        y = np.sin(fall(t, start, end, 0.03)) * dies(t, tau, 0.006) + 0.7 * np.sin(fall(t, 2.1 * start, 2 * end, 0.02)) * dies(t, 0.7 * tau, 0.004)
        return db(loud) * unit(warm(y + 0.9 * unit(band(g.standard_normal(len(t)), 70, 260, 1)) * dies(t, 0.7 * tau, 0.006), 1.8))
    y = np.zeros(ns(60 / bpm * beats + 0.3))
    for b in range(beats):
        s = 60 / bpm * b * (1 + 0.01 * g.standard_normal()) + PRE
        add(y, valve(jitter(g, 88), 53, 0.055, 0), at(s))
        add(y, valve(jitter(g, 108), 70, 0.036, -5), at(s + 0.3 * (62 / bpm) ** 0.5))
    return done(room(low(y, 420), 'close', -18), PRE, 'heart')


def bubbles(seconds=1.6, seed=1):
    """A string of bubbles through water, the largest near the start."""
    g = rng(seed, 29)
    p = 0.12 * seconds
    s = np.concatenate([[p], np.sort(seconds * g.uniform(0, 0.85, int(17 * seconds)))])
    big = np.where(s < p, 0.45, np.exp(-(s - p) / (0.55 * seconds)))

    def one(i):
        f = jitter(g, 230 if i == 0 else 300 + 1100 * (1 - big[i] * g.uniform(0.4, 1)), 0.08)
        return pan(unit(_bubble(g, f, 0.032 * (300 / f) ** 0.5, g.uniform(1.4, 3.2)), 0.004) * db(0 if i == 0 else -7 - 12 * g.uniform() - 5 * (1 - big[i])), 0 if i == 0 else g.uniform(-0.6, 0.6))
    fizz = _crackle(seconds + 0.2, lambda v: 70 * np.exp(-v / seconds), g, 1500, 7000, 0.6, 1.0)
    glug = shaped(ns(seconds + 0.2), lambda f, t: hump(f, 210, 6, 7), g, 2048) * level(grains(seconds + 0.2, s, one), 0.03)
    y = unit(grains(seconds + 0.2, s, one)) + db(-24) * unit(fizz, 0.003) + db(-12) * unit(pan(glug))
    return done(low(room(y, 'close', -12), 7000, 1), p + 0.012, 'bubbles')


# ---- things that rub
def zipper(seconds=0.55, seed=1):
    """A zip is pulled shut until the slider meets its stop."""
    g, n = rng(seed, 30), ns(seconds)
    t = np.arange(n) / SR
    pull = 0.5 + 0.5 * ramp(t, 0.8 * seconds) + 0.12 * wander(n, 6, g) + 0.06 * wander(n, 45, g)
    turn = np.cumsum(470 * pull) / SR
    x = np.zeros(n)
    tooth = np.flatnonzero(np.diff(np.floor(turn))) + 1
    x[tooth] = g.uniform(0.6, 1, len(tooth))
    steel = strike(x, _tap(g, [2150, 3280, 4700, 6900], [1.6, 1.2, 0.9, 0.7], [0.7, 0.9, 0.6, 0.3], 0.25))
    tape = strike(x, _tap(g, [390, 840, 1450], [3.5, 2.5, 2], [1, 0.8, 0.6], 0.9))
    cloth = shaped(n, lambda f, t: hump(f, 950 * 2.6 ** np.interp(t, np.arange(n) / SR, pull), 9, 7), g, 512)
    y = (unit(steel, 0.02) + db(-1) * unit(tape, 0.02) + db(-2) * unit(cloth, 0.02)) * pull ** 1.6 * ramp(t, 0.12 * seconds) * ramp(seconds - t, 0.012)
    stop = stack((0, _tap(g, [980, 1720, 2680, 4100], [9, 7, 5, 4], [0.8, 1, 0.7, 0.4], 0.4), 0), (0, burst(0.03, 0.003, 1200, 8000, g, 0.0002), -5), (0, _tap(g, [260, 440], [14, 10], [1, 0.7], 1.2), -7))
    return done(room(stack((0, pan(y, -0.25 + 0.4 * t / seconds), -6), (seconds, pan(stop, 0.15), 0)), 'close', -16), seconds, 'zipper')


def _read(source, place):
    """Samples of source at places that need not be whole numbers."""
    i = np.clip(place, 1, len(source) - 3)
    k = i.astype(int)
    u = i - k
    a, b, c, d = source[k - 1], source[k], source[k + 1], source[k + 2]
    return b + 0.5 * u * (c - a + u * (2 * a - 5 * b + 4 * c - d + u * (3 * (b - c) + d - a)))


def scratch(strokes=3, seed=1):
    """A hand stops a record and rubs it, the first stroke the strongest."""
    g = rng(seed, 31)
    t = tt(1.4)
    w = np.cumsum(168 * (1 + 0.012 * wander(len(t), 5, g))) / SR
    voice = sum(np.sin(TAU * h * w + g.uniform(0, 6)) * (hump(168 * h, 640, 5, 9) + 0.7 * hump(168 * h, 1350, 9, 12) + 0.3 * hump(168 * h, 2700, 12, 14)) for h in range(1, 26))
    disc = unit(voice, 0.05) + 0.5 * unit(shaped(len(t), lambda f, t: hump(f, 1900, 5, 6), g), 0.05)
    long = np.array([jitter(g, v, 0.08) for v in ([0.15, 0.17, 0.12, 0.13, 0.11, 0.12] * 3)[:strokes]])
    n = ns(long.sum() + 0.05)
    s, speed, start = np.arange(n) / SR, np.zeros(n), 0.0
    for i, d in enumerate(long):
        u = np.clip((s - start) / d, 0, 1)
        speed += (-1) ** i * [2.3, 1.6, 2.0, 1.5, 1.9, 1.5][i % 6] * np.sin(np.pi * u) ** 0.8 * np.where(u < 0.5, 1, 0.92)
        start += d
    y = _read(disc, 0.25 * SR + np.cumsum(speed)) * np.minimum(1, np.abs(speed)) ** 0.8
    rub = shaped(n, lambda f, t: hump(f, 700 + 1500 * np.interp(t, s, np.abs(speed)) / 2, 4, 6), g, 512) * np.abs(speed) ** 1.4
    y = unit(low(y, 7000, 1), 0.02) + db(-13) * unit(rub, 0.02)
    y = np.concatenate([np.zeros(at(PRE)), y * np.where(s < long[0], 1, 0.72)])
    return done(room(y, 'close', -19), PRE + 0.5 * long[0], 'scratch')


# ---- machines
def tapestop(seconds=0.75, notes=('A3', 'E4', 'A4', 'C#5'), seed=1):
    """A tape with a chord on it is held until it stands still with a knock."""
    g, n = rng(seed, 32), ns(seconds)
    q = np.arange(n) / n
    speed = (1 - q) ** 1.35 * (1 + 0.02 * wander(n, 9, g) * q)
    t = tt(seconds + 0.3)
    chord = sum(np.sin(TAU * h * hz(note) * (1 + 0.0016 * d) * t + g.uniform(0, 6)) / h ** 1.7 for note in notes for d in (-1, 1) for h in range(1, 8))
    tape = unit(low(chord, 3200, 1), 0.05) + 0.05 * band(g.standard_normal(len(t)), 900, 7000, 1)
    y = _read(tape, 0.02 * SR + np.cumsum(speed)) * speed ** 0.7 * ramp(np.arange(n) / SR, 0.07) * ramp((n - np.arange(n)) / SR, 0.03)
    clunk = stack((0, _tap(g, [210, 360, 580, 990], [16, 13, 9, 6], [1, 0.9, 0.6, 0.3], 1.3), 0), (0, burst(0.03, 0.004, 500, 4000, g), -11))
    return done(room(stack((0, y, 0), (seconds - 0.001, clunk, -2)), 'close', -18), seconds, 'tapestop')


def glitch(seconds=0.42, seed=1):
    """A picture tears: short slices of broken signal with holes between them."""
    g = rng(seed, 33)
    y, s = np.zeros((ns(seconds + 0.08), 2)), 0.0
    f = 110 * 2 ** (g.integers(0, 12) / 12)
    while s < seconds:
        long = g.choice([1, 1, 2, 2, 3]) / 60
        n = ns(long)
        t, kind = np.arange(n) / SR, g.integers(0, 4) if s else 1
        if kind == 0:
            x = np.sign(np.sin(TAU * f * g.choice([2, 4, 6, 8]) * t)) * np.sign(np.sin(TAU * f * 1.5 * t + 1))
        elif kind == 1:
            hold = int(g.choice([6, 9, 14]))
            x = np.repeat(np.round(3 * g.standard_normal(n // hold + 1)) / 3, hold)[:n]
        elif kind == 2:
            tiny = band(g.standard_normal(ns(g.choice([1, 2]) / 240)), 500, 5000, 1)
            x = np.resize(tiny * ramp(np.arange(len(tiny)), 20), n)
        else:
            x = np.sin(TAU * f * 4 * t + 5 * np.sin(TAU * f * g.choice([1, 3, 7]) * t))
        x = fade(unit(x, 0.004), 0.0006, 0.0015) * db(0 if s == 0 else -3 - 7 * s / seconds - g.uniform(0, 4))
        add(y, np.stack([x, np.roll(x, g.integers(0, 60))], 1) * (g.uniform(0.45, 1, 2) if s else 1), at(PRE + s))
        s += long + (g.choice([0, 0, 1, 1, 2]) / 60 if s > 0.03 else 0)
    y = low(high(y, 90), 6800, 2)
    add(y, unit(_skin(g, 160, 74, 0.012, 0.05, 0.3)) * 0.8, at(PRE))
    return done(room(y, 'close', -20), PRE, 'glitch')


def static(seconds=0.8, seed=1):
    """A set with no station: hiss that never stays the same, crackle, and the hum of the mains under it."""
    g, n = rng(seed, 34), ns(seconds)
    t = np.arange(n) / SR
    tune = 1500 * 2 ** (0.8 * wander(n, 7, g))
    hiss = np.stack([shaped(n, lambda f, t: hump(f, np.interp(t, np.arange(n) / SR, tune), 3.5, 5) + 0.25 * hump(f, 5200, 6, 8), g, 512) for _ in range(2)], 1)
    jump = np.repeat(db(g.uniform(-8, 0, n // 1600 + 1)), 1600)[:n]
    jump[:at(0.05)] = 1
    y = unit(times(hiss, ndimage.uniform_filter1d(jump, 160)), 0.02) + db(-6) * unit(_crackle(seconds, lambda s: 160, g, 800, 7000, 0.7, 1.0), 0.003) + db(-11) * unit(_buzz(n, g, sharp=1.0), 0.03)[:, None]
    y = np.concatenate([np.zeros((at(PRE), 2)), times(y, ramp(t, 0.003) * ramp(seconds - t, 0.03))])
    return done(low(room(y, 'close', -20), 9000, 1), PRE, 'static')


def sweep(seconds=1.7, note='F#3', seed=1):
    """A large machine from no real place passes: a deep chord whose colour opens and closes. It slides up to its note and away again."""
    g, n = rng(seed, 35), ns(seconds)
    t, p = np.arange(n) / SR, 0.62 * seconds
    u = np.exp(-((t - p) / np.where(t < p, 0.42 * p, 0.55 * (seconds - p))) ** 2)
    y = np.zeros((n, 2))
    turn = 0.35 * (u - 1)
    for k, (step, cents) in enumerate(((0, -9), (0, 8), (7, 5), (12, -6), (19, 7))):
        f = hz(midi(note) + step) * 2 ** (cents / 1200 + turn)
        w = np.cumsum(f) / SR + 0.02 * np.sin(TAU * 27 * t) * u
        mouth = [330 * 7 ** u, 900 * 4.2 ** u]
        voice = sum(np.sin(TAU * h * w + g.uniform(0, 6)) * sum(np.exp(-(np.log2(h * f / m) / 0.42) ** 2) * a for m, a in zip(mouth, (1, 0.5))) for h in range(1, 28))
        y += pan(voice, 0.7 * (-1) ** k)
    air = np.stack([shaped(n, lambda f, t: hump(f, 500 * 6 ** np.exp(-((t - p) / (0.3 * seconds)) ** 2), 7, 9), g) for _ in range(2)], 1)
    deep = np.sin(TAU * np.cumsum(hz(midi(note) - 12) * 2 ** turn) / SR)
    y = unit(y, 0.05) + db(-13) * unit(air, 0.05) + db(-7) * deep[:, None]
    y = times(steady(y, 0.03), (0.04 + 0.96 * u ** 1.9) * ramp(t, 0.3 * seconds) * ramp(seconds - t, 0.3 * seconds))
    return done(room(y, 'plate', -14), p, 'sweep')


# the option that carries a note, and what it is in a key: the first note, the first or the fifth, whichever is not too deep, or the first of the major key
# with the same notes, for a chord that has a major third in it
TUNED = {
    'riser': ('note', 'A3', 'first'), 'downlifter': ('note', 'A4', 'first'), 'sweep': ('note', 'F#3', 'first'), 'chime': ('notes', ('G5', 'D6', 'G6'), 'first'),
    'subdrop': ('note', 'F1', 'low'), 'impact.boom': ('note', 'E1', 'low'), 'impact.thud': ('note', 'D2', 'low'),
    'sparkle': ('note', 'C7', 'major'), 'shimmer': ('notes', ('C5', 'G5', 'D6', 'E6'), 'major'), 'tapestop': ('notes', ('A3', 'E4', 'A4', 'C#5'), 'major'),
}


def in_key(name, key):
    """The options that put an effect into the key of the music. Nothing for a sound without a note."""
    if not key or name not in TUNED:
        return {}
    option, born, kind = TUNED[name]
    notes = [midi(v) for v in (born if option == 'notes' else [born])]
    home, minor = tonic(key)
    up = home + 3 * (kind == 'major' and minor) - notes[0]
    shift = next(v for v in ((up + 1) % 12 - 1, (up + 8) % 12 - 1) if v < 6) if kind == 'low' else (up + 5) % 12 - 5
    return {option: tuple(v + shift for v in notes) if option == 'notes' else notes[0] + shift}


KINDS = {
    'whoosh': ('soft', 'tight', 'heavy', 'reversed'), 'impact': ('thud', 'boom', 'metal', 'glass'), 'key': ('letter', 'space'),
    'button': ('press', 'release'), 'tick': ('soft', 'clock'), 'water': ('drop', 'splash', 'stream'),
}
NAMES = [f'{n}.{k}' if k else n for n in NATURE if '.' not in n for k in KINDS.get(n, ('',))]


def play(name, gain=0.0, pan=0.0, pitch=0.0, **options):
    """Renders a cue by its name, such as 'whoosh.soft'. gain in dB, pan from -1 to 1 and pitch in half tones work on every effect."""
    f, _, kind = name.partition('.')
    if f not in NATURE or (kind and kind not in KINDS.get(f, ())):
        raise KeyError(name)
    if isinstance(options.get('notes'), str):
        options['notes'] = options['notes'].split()
    y, land = globals()[f](**({'kind': kind} if kind else {}), **options)
    if pitch:
        k = 2 ** (pitch / 12)
        y, land = signal.resample_poly(y, 1000, round(1000 * k), axis=0), land / k
    pan = float(np.clip(pan, -1, 1))
    y = y * db(gain) * np.sqrt([1 - pan, 1 + pan])
    how = nature(f, kind)[1]
    return y, landed(y, how) if how == 'peak' and (pitch or pan) else land
