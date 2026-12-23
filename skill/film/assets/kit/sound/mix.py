# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "soundfile", "pillow"]
# ///
"""Makes the sound of a film from its voice, its music and its cues, and measures it.

uv run mix.py <project>   writes out/sound.wav, out/stems/ and the picture out/sound.png

film.json       duration. If wanted: voice [{file, at, gain}], music {file, at, gain, key} for a track that exists, loudness in LUFS
out/cues.json   [[second, name, {options}], ...]. The second is when the sound lands
sound/score.py  def score(m): ... with the m of music.py

In the table asked and lands are seconds, and over is how many dB a cue stands over everything else in the pitches it is best heard in."""
import sys
sys.dont_write_bytecode = True

import argparse
import importlib.util
import inspect
import json
import subprocess
import time
import traceback
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from difflib import get_close_matches
from pathlib import Path
from types import SimpleNamespace

import soundfile

import fx
import look
import music
from dsp import *

CEILING = -1.5                      # dB, the highest the finished wave may reach
WITH_VOICE, ALONE = -16.0, -14.0    # LUFS of a film in which somebody speaks, and of one that music leads
OPEN, UNDER = -3.0, -10.0           # dB from the voice to the music while nobody speaks, and while somebody does
QUIET = -25.0                       # LUFS of the music at which effects keep the loudness they have by nature
SPIKE = -3.0                        # dB, the highest a single effect may reach, so that a click does not push the music down
CLEAR = 4.0                         # dB a cue should stand over everything else. The mix says so when it is more than one short of that


# ---- what goes in
def named(value):
    """film.json may name a file, {file, at, gain}, or a list of them."""
    return [{'file': v} if isinstance(v, str) else v for v in (value if isinstance(value, list) else [value] if value else [])]


def read(path):
    """A file as 48 kHz stereo. What soundfile cannot open goes through ffmpeg."""
    if not path.exists():
        sys.exit(f'film.json names {path}, and there is no such file')
    try:
        y, rate = soundfile.read(path, always_2d=True)
        y = stereo(y[:, 0]) if y.shape[1] == 1 else y[:, :2]
        return y if rate == SR else signal.resample_poly(y, SR, rate, axis=0)
    except soundfile.LibsndfileError:
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True, check=True).stdout
        return np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)


def recorded(clip, folder, say):
    """The samples of {file, at, gain}. Says so when the file was cut off at full scale."""
    y = read(folder / clip['file'])
    top = np.abs(y).max(1) >= 0.999
    run = top[2:] & top[1:-1] & top[:-2]
    if run.any():
        say(f'{clip["file"]} is clipped, first at {np.argmax(run) / SR:.2f} s in the file. Only a better file mends that')
    return y


def speech(clips, folder, n, say):
    """All voice clips on one track at the same loudness, and the seconds in which somebody speaks."""
    out = np.zeros((n, 2))
    for c in clips:
        y = high(recorded(c, folder, say), 70)
        add(out, fade(y, 0.005, 0.02), at(c.get('at', 0)), db(WITH_VOICE - loudness(y) + c.get('gain', 0)))
    e = level(out, 0.02)[::480]
    on = np.flatnonzero(e > max(db(-60), e.max() * db(-32)))
    return out, [(k[0] / 100, k[-1] / 100) for k in np.split(on, np.flatnonzero(np.diff(on) > 35) + 1) if len(k)]


def supplied(track, folder, n, say):
    """A track that exists. A negative at starts inside it. It fades out when it is longer than the film."""
    y, a = recorded(track, folder, say), at(track.get('at', 0))
    out = np.zeros((n, 2))
    longer = len(y) + a > n
    return add(out, fade(y[max(0, -a):max(0, n - a)], 0.02, 1.2 if longer else 0.02), max(0, a))


def scored(path, seconds, cues, spans):
    """Runs the film's own score. It sounds in m.render(), unless it gives back samples of its own."""
    spec = importlib.util.spec_from_file_location('score', path)
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    m = music.track(seconds, cues, spans)
    try:
        own = module.score(m)
    except ValueError as e:
        lines = [v.lineno for v in traceback.extract_tb(e.__traceback__) if v.filename == str(path)]
        sys.exit(f'sound/score.py, line {lines[-1]}: {e}')
    return m, None if own is None else add(np.zeros((ns(seconds), 2)), np.asarray(own))


def effects(cues, key, seconds, say):
    """Every cue as samples, made side by side. A cue that cannot be made is named and left out."""
    seen, jobs = Counter(), []
    for cue in cues:
        second, name, options = (*cue, {})[:3]
        seen[name] += 1
        if 0 <= second < seconds:
            jobs.append((float(second), name, {'seed': seen[name], **fx.in_key(name, key), **(options or {})}))
        else:
            say(f'{name} lies outside the film', second)

    def make(job):
        second, name, options = job
        try:
            gain = float(options.pop('gain', 0))
            y, land = fx.play(name, **options)
            if not (np.isfinite(gain) and np.isfinite(y).all()):
                raise ValueError('its options give no sound that can be played')
        except Exception as e:
            if name in fx.NAMES or name in fx.KINDS:
                return say(f'{name} was left out: {str(e).partition(") ")[2] if isinstance(e, TypeError) else e}. It takes {options_of(name)}', second)
            return say(f'there is no effect called {name}. The nearest are {", ".join(get_close_matches(name, fx.NAMES, 3, 0))}', second)
        loud, how = fx.nature(*name.split('.'))
        return SimpleNamespace(name=name, second=second, y=y, land=land, start=at(second - land), top=truepeak(y), loud=loud, how=how, gain=gain, heavy=how == 'hit' and loud + gain >= -15.5)
    with ThreadPoolExecutor() as pool:
        return [c for c in pool.map(make, jobs) if c]


# ---- how sounds make room for each other
EDGES = np.geomspace(70, 14000, 25)


def bands(y):
    """Power in each band, a row for every HOP samples."""
    cut = np.round(EDGES / SR * FRAME).astype(int)
    cut[1:] = np.maximum(cut[1:], cut[:-1] + 1)
    out = np.zeros((len(moments(y)), len(EDGES) - 1))
    for rows, z in frames(y):
        p = np.concatenate([np.zeros((len(rows), 1)), np.cumsum((z.real ** 2 + z.imag ** 2).sum(1), 1)], 1)
        out[rows] = (p[:, cut[1:]] - p[:, cut[:-1]]) / (cut[1:] - cut[:-1])
    return out


def clear(under, over, most, release=0.12):
    """Takes under down by at most `most` dB, only where and only while over sounds in the same band. most may differ from row to row."""
    if not under.any() or not over.any():
        return under
    a, b = bands(under), bands(over)
    need = np.clip((10 * np.log10((b + 1e-9) / (a + 1e-9)) + 12) / 18, 0, 1) * (b > 1e-4)
    need = ndimage.maximum_filter1d(need, 3, axis=0)
    for i in range(1, len(need)):
        need[i] = np.maximum(need[i], need[i - 1] * np.exp(-HOP / SR / release))
    need = ndimage.convolve1d(need, [0.25, 0.5, 0.25], axis=1, mode='nearest')
    f, x = np.log(np.maximum(fft.rfftfreq(FRAME, 1 / SR), 20)), np.log(np.sqrt(EDGES[1:] * EDGES[:-1]))
    i = np.clip(np.searchsorted(x, f) - 1, 0, len(x) - 2)
    u = np.clip((f - x[i]) / (x[i + 1] - x[i]), 0, 1)
    return recolour(under, db(-np.reshape(most, (-1, 1)) * (need[:, i] * (1 - u) + need[:, i + 1] * u)))


def step_back(n, spans, depth):
    """A gain that is depth dB lower while somebody speaks. It goes down before the first word and comes back slowly."""
    t = np.arange(n // 480 + 2) / 100
    down = np.zeros(len(t))
    for a, b in spans:
        down = np.maximum(down, ramp(t - a + 0.22, 0.2) * (1 - ramp(t - b - 0.3, 1.1)))
    return db(depth * np.interp(np.arange(n) / SR, t, down))


def struck(song, second):
    """How many dB the music itself jumps up at this second."""
    a = at(second)
    e = todb(level(np.pad(song[max(0, a - at(0.2)):a + at(0.05)], ((max(0, at(0.2) - a), 0), (0, 0))), 0.01))
    return float(e[at(0.17):].max() - np.median(e[at(0.05):at(0.16)]))


def gives(song, cues):
    """How many dB the music may give way in each row of bands: 7 under a small sound, 4 under a heavy hit and where a rise stops.
    If the music itself strikes at that moment it keeps its strength, or a hit on a drop would make the drop smaller.
    A small sound needs its room on an ordinary beat too, so only a stroke out of near silence, as on a drop, counts against it."""
    t = moments(song)
    out = np.full(len(t), 7.0)
    for c in cues:
        most, beat, drop = (4, 3, 8) if c.heavy or c.how == 'end' else (7, 9, 12)
        least = most * (1 - np.clip((c.jump - beat) / (drop - beat), 0, 1))
        out = np.minimum(out, np.where(t < c.second - 0.05, 7, least + (7 - least) * ramp(t - c.second - 0.4, 1)))
    return out


def tuck(y, bed):
    """Holds a cue back for the instants in which it would pile up on a peak of the music. The limiter would take the music down for it."""
    top = max(np.abs(bed).max(), db(SPIKE))
    free = (np.where(y * bed > 0, top - np.abs(bed), top + np.abs(bed)) / np.maximum(np.abs(y), 1e-9)).min(1)
    k = at(0.002)
    return times(y, ndimage.uniform_filter1d(ndimage.minimum_filter1d(np.clip(free, 0, 1), 2 * k + 1), k))


def cut_out(c, own, whole):
    """The moment a cue lands: its own samples, and the same stretch of a longer sound."""
    long = at({'end': 0.12, 'peak': 0.12, 'rise': 0.4}.get(c.how, 0.08))
    a = max(0, at(c.second) - {'end': long, 'peak': long // 2}.get(c.how, at(0.004)))
    x, y = np.zeros((long, 2)), np.zeros((long, 2))
    return add(x, own, c.start - a), add(y, whole[a:a + long])


def heard(own, rest):
    """dB by which a sound stands over the rest in the bands it is best heard in."""
    if not own.any():
        return -40.0
    w = np.hanning(len(own))[:, None]
    p, q = (np.square(np.abs(fft.rfft(v * w, 8192, axis=0))).sum(1) for v in (own, rest))
    cut = np.searchsorted(fft.rfftfreq(8192, 1 / SR), np.geomspace(100, 13000, 22))
    p, q = np.add.reduceat(p, cut)[:-1], np.add.reduceat(q, cut)[:-1]
    q = q + 0.05 * np.concatenate([[0], q[:-1]]) + 0.01 * np.concatenate([q[1:], [0]]) + 1e-3      # a loud band also hides its neighbours
    best = np.sort(np.where(p > p.max() * 1e-2, 10 * np.log10(p / q + 1e-9), -60))[-3:]
    return float(np.clip(best[best > -60].mean(), -40, 40)) if best[-1] > -60 else -40.0


def set_level(c, bed):
    """How loud a cue is, and how many dB louder it could be. Over quiet music it keeps its nature, about 6 dB over it.
    Over dense music it blends in, but not so far that it is lost."""
    a = max(0, at(c.second) - at({'end': 0.35, 'peak': 0.2}.get(c.how, 0.05)))
    here = bed[a:a + at(0.4)]
    around = max(QUIET, float(meter(here).max())) if here.any() else QUIET
    dense = min(1, (around - QUIET) / 11)
    lift = around + 6 * (1 - dense) + (c.loud + 19) * (1 - 0.2 * dense) - c.loud if c.name != 'roomtone' else 0.0
    if here.any() and c.name != 'roomtone':
        lift += float(np.clip(CLEAR - 1 - heard(*cut_out(c, c.y * db(lift), bed)), 0, 5))
    most = SPIKE - c.top
    return c.y * db(min(lift + c.gain, most)), most - lift - c.gain


def moved(c, song, rest):
    """The second nearest to a hidden cue at which it would stand clear, if there is one within half a second."""
    for by in sorted((k * 0.02 for k in range(-25, 26) if abs(k) > 1), key=abs):
        there = SimpleNamespace(**{**vars(c), 'second': c.second + by, 'start': c.start + at(by)})
        if not 0 <= there.second < len(song) / SR:
            continue
        y, a = set_level(there, song)[0], max(0, at(there.second - 0.3))
        near = song[a:a + at(0.6)]
        given = clear(near, add(np.zeros_like(near), y, there.start - a), 7) - near
        if heard(*cut_out(there, y, add(rest.copy(), given, a))) > CLEAR + 1:
            return there.second


def sinks(c, own, rest):
    """The second after its landing from which a long sound is hidden, by 3 dB over a whole second, though it is not dying away."""
    long = at(0.25)
    parts = [(a, own[a - c.start:a - c.start + long]) for a in range(max(0, at(c.second)), min(len(rest), c.start + len(own)) - long, long)]
    loud = [np.square(p).mean() for _, p in parts]
    over = [(a, np.clip(heard(p, rest[a:a + long]), -10, 10)) for (a, p), v in zip(parts, loud) if v > 0.1 * max(loud)]
    return next((over[i][0] / SR for i in range(len(over) - 3) if np.mean([v for _, v in over[i:i + 4]]) < -3), None)


def lay(cues, song):
    """Every cue at its level, all of them on one track, and the music that has made room for them."""
    n, hits = len(song), np.zeros_like(song)
    for c in cues:
        (y, c.spare), c.jump, left = set_level(c, song), struck(song, c.second), (n - c.start) / SR
        if len(y) / SR > left:      # a tail that outlasts the film is let go, not chopped
            y = times(y, ramp(left - tt(len(y) / SR), min(0.4, 0.7 * (left - c.land))))
        if c.heavy or c.jump > 9:
            y = tuck(y, add(np.zeros_like(y), song[max(0, c.start):max(0, c.start) + len(y)], max(0, -c.start)))
        c.own = y
        add(hits, y, c.start)
    return hits, clear(song, hits, gives(song, cues))


# ---- the whole
def limit(peak):
    """The gain that keeps a wave with these peaks under the ceiling. It gives way before a peak and lets go slowly after it."""
    size = 48
    need = np.minimum(1, db(CEILING - 0.05) / np.maximum(peak, 1e-9))
    g = todb(ndimage.minimum_filter1d(np.minimum.reduceat(need, np.arange(0, len(need), size)), 7))
    fast, slow, quick, long = np.exp(-size / SR / 0.05), np.exp(-size / SR / 0.35), 0.0, 0.0
    for i, v in enumerate(g):
        quick, long = min(v, quick * fast), min(0.4 * v, long * slow)
        g[i] = min(quick, long)
    g = ndimage.uniform_filter1d(ndimage.uniform_filter1d(ndimage.minimum_filter1d(g, 5), 3), 3)
    return db(np.interp(np.arange(len(need)), np.arange(len(g)) * size + size / 2, g))


def master(mix, target):
    """One gain over the whole film that makes it as loud as target with no peak above the ceiling, and how far it had to hold back, in dB."""
    peak, gain = between(mix), 1.0
    for _ in range(4):
        g = limit(peak * gain)
        off = target - loudness(times(mix, g * gain)) if target is not None and mix.any() else 0
        if abs(off) < 0.05:
            break
        gain *= db(off)
    gain *= db(min(0, CEILING - truepeak(times(mix, g * gain))))
    return fade(g * gain, 0.005, 0.02), np.abs(todb(g))


def make(folder):
    began, notes = time.time(), []

    def say(text, second=None):
        notes.append((-1.0 if second is None else second, f'  {text}' if second is None else f'  {second:.2f} s  {text}'))
    if not (folder / 'film.json').exists():
        sys.exit(f'{folder} has no film.json')
    film, asked, score = json.loads((folder / 'film.json').read_text('utf-8-sig')), folder / 'out' / 'cues.json', folder / 'sound' / 'score.py'
    cues = sorted(json.loads(asked.read_text('utf-8-sig')) if asked.exists() else [], key=lambda c: c[0])
    seconds, n, tracks = film['duration'], ns(film['duration']), named(film.get('music'))
    voice, spans = speech(named(film.get('voice')), folder, n, say)
    song, key, extra, m = np.zeros((n, 2)), None, 0.0, None
    if not (spans or cues or tracks or score.exists()):
        sys.exit(f'{folder} has nothing to hear yet: no voice and no music in film.json, no sound/score.py, no out/cues.json')
    if tracks:
        song, key, extra = supplied(tracks[0], folder, n, say), tracks[0].get('key'), tracks[0].get('gain', 0.0)
        if score.exists():
            say('sound/score.py is not used, because film.json names a track under music')
    elif score.exists():
        m, song = scored(score, seconds, cues, spans)
        key = m.key
        for note in m.warnings:
            say(note)
    try:
        key and tonic(key)
    except ValueError as e:
        sys.exit(f'the music: {e}')
    with ThreadPoolExecutor(2) as pool:
        made = pool.submit(effects, cues, key, seconds, say)
        song = pool.submit(m.render).result() if song is None else song
        made = made.result()

    talks, plays = bool(spans), bool(song.any())
    if plays:
        song = song * db((WITH_VOICE + OPEN if talks else ALONE) - loudness(song) + extra)
        song = times(song, step_back(n, spans, UNDER - OPEN))
    bed, (hits, song) = song, lay(made, song)
    whole = voice + bed + hits
    song = clear(song, voice, 6.0)
    hits = clear(hits, voice, 4.0)

    g, held = master(voice + song + hits, film.get('loudness', WITH_VOICE if talks else ALONE if plays else None))
    stems = {'voice': times(voice, g), 'music': times(song, g), 'effects': times(hits, g)}
    out = sum(stems.values())
    if not np.isfinite(out).all():
        sys.exit('nothing was written: the mix holds samples that are not numbers. A score or a file under music or voice brings them in')
    (folder / 'out' / 'stems').mkdir(parents=True, exist_ok=True)
    soundfile.write(folder / 'out' / 'sound.wav', out, SR, subtype='PCM_24')
    for name, y in stems.items():
        soundfile.write(folder / 'out' / 'stems' / f'{name}.wav', y, SR, subtype='PCM_24')
    picture(out, made, folder / 'out' / 'sound.png')
    print(folder / 'out' / 'sound.wav')
    report(out, stems, made, [times(c.own, np.interp(c.start + np.arange(len(c.own)), np.arange(n), g)) for c in made], spans, held, say,
           lambda c: moved(c, bed, add(whole.copy(), c.own, c.start, -1)))
    print('\n'.join(['warnings', *(text for _, text in sorted(notes, key=lambda v: v[0]))]) if notes else 'no warnings')
    print(f'{time.time() - began:.1f} s')


# ---- what came out
def holes(y):
    """Silences longer than half a second before the last sound."""
    on = np.append(0, np.flatnonzero(level(y, 0.02)[::480] > db(-60)))
    return [(on[i] / 100, on[i + 1] / 100) for i in np.flatnonzero(np.diff(on) > 50)]


def picture(y, cues, path):
    """The whole film in rows of 20 seconds, with a line where each cue lands."""
    rows = [(y[a * SR:(a + 20) * SR], f'{a} to {min(a + 20, len(y) / SR):g} s', None, [c.second - a for c in cues if a <= c.second < a + 20], a) for a in range(0, -(-len(y) // SR), 20)]
    look.sheet(rows, path, 1, w=1800, h=230, seconds=min(20, len(y) / SR), top=52)


def advice(c, over, spans, elsewhere):
    """What to do about a cue that something else hides."""
    more = c.gain + CLEAR - over
    if any(a - 0.05 < c.second < b for a, b in spans):
        return 'Somebody speaks there, move it between the words'
    if c.heavy and c.jump > 3:
        return 'The music strikes at the same moment and carries the hit by itself. Leave it out, or take impact.metal or impact.boom'
    if more - c.gain <= c.spare:
        return f'Give it a gain of {np.ceil(more):.0f}'
    better = elsewhere(c)
    return f'There is room for it at {better:.2f} s' if better else 'There is no room for it near by. Leave it out, or take a larger sound'


def report(out, stems, made, own, spans, held, say, elsewhere):
    """Prints what was measured on the finished samples, and says what a listener would trip over."""
    seconds, worst = len(out) / SR, int(np.argmax(held))
    print(f'{seconds:.2f} s  {loudness(out):.1f} LUFS  peak {truepeak(out):.1f} dB  range {spread(out):.1f} LU  held back {held[worst]:.1f} dB at most')
    print('  '.join(f'{k} {loudness(v):.1f}' for k, v in stems.items() if v.any()) + '   LUFS on their own')
    cells = []
    for c, y in zip(made, own):
        rest = add(out.copy(), y, c.start, -1)
        over, lands, left = heard(*cut_out(c, y, rest)), c.start / SR + fx.landed(c.y, c.how, c.land), seconds - c.second
        cells.append(f'{c.second:8.3f} {lands:8.3f} {over:+4.0f}  {c.name:16}')
        if abs(lands - c.second) > 0.005:
            say(f'{c.name} lands {1000 * (lands - c.second):+.0f} ms off', c.second)
        if over < CLEAR - 1 and c.name != 'roomtone':
            say(f'{c.name} can hardly be heard. ' + advice(c, over, spans, elsewhere), c.second)
        elif 'seconds' in options_of(c.name) and (gone := sinks(c, y, rest)):
            say(f'{c.name} is hidden from {gone:.1f} s on. Let it end there, or start it elsewhere', c.second)
        if c.start < min(-at(0.05), -0.3 * at(c.land)):
            say(f'{c.name} loses its beginning, it would have to start {-c.start / SR:.2f} s before the film. ' + ('Give it fewer seconds' if 'seconds' in options_of(c.name) else 'Move it later'), c.second)
        if left < min(0.25, len(c.y) / SR - c.land):
            say(f'{c.name} has only {left:.2f} s before the film ends', c.second)
    if cells:
        k = -(-len(cells) // 3)
        print('   asked    lands over  cue             ' * -(-len(cells) // k))
        print('\n'.join(''.join(cells[i::k]) for i in range(k)))
    for a, b in holes(out):
        say(f'silence up to {b:.2f} s. Let a tail ring over it, or lay a roomtone cue under it', a)
    for name in ('music', 'voice'):
        y = stems[name]
        if y.any() and level(y[-at(0.08):-at(0.02)], 0.01).mean() > db(loudness(y) - 14):
            say(f'the {name} is still loud where the film ends' + (', give the score an end section' if name == 'music' else ''))
    if held[worst] > 8:
        say(f'everything is held back by {held[worst]:.0f} dB. Something there is too loud, lower its gain', worst / SR)


def options_of(name):
    """What can be set on an effect, with the value it has when nothing is said."""
    options = inspect.signature(getattr(fx, name.partition('.')[0])).parameters.items()
    return ', '.join(f'{k}={v.default!r}' for k, v in options if k not in ('kind', 'seed')) or 'no options of its own'


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('project', type=Path)
    make(a.parse_args().project.resolve())
