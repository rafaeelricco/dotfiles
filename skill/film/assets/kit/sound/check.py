# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy", "scipy", "soundfile", "pillow"]
# ///
"""Proves the sounds by measuring them, since whoever makes a film with them may not hear them first.

uv run check.py                       every effect and a 20 second track in each style: heard, not clipped, whole, on time, the same with the same seed,
                                      and a drop in each style that stays as strong when a hit lands on it
uv run check.py --pictures <folder>   also a picture of each family of effects and of the tracks, and the tracks themselves"""
import sys
sys.dont_write_bytecode = True

import argparse
import inspect
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import soundfile

import fx
import look
import mix
import music
from dsp import *

FAMILIES = {
    'air': ['whoosh.soft', 'whoosh.tight', 'whoosh.heavy', 'whoosh.reversed', 'riser', 'downlifter', 'subdrop', 'sweep'],
    'weight': ['impact.thud', 'impact.boom', 'impact.metal', 'impact.glass', 'lamp', 'heart'],
    'hands': ['click', 'key.letter', 'key.space', 'typing', 'button.press', 'button.release', 'pop', 'tick.soft', 'tick.clock', 'counter'],
    'light': ['chime', 'sparkle', 'shimmer'],
    'friction': ['paper', 'page', 'zipper', 'scratch'],
    'current': ['spark', 'neon', 'hum', 'static', 'glitch', 'tapestop'],
    'mechanism': ['shutter', 'switch'],
    'nature': ['water.drop', 'water.splash', 'water.stream', 'bubbles', 'wind', 'fire', 'roomtone'],
}
FORMS = {'house': (2, 4, 8), 'cinematic': (1, 2, 5), 'groove': (2, 4, 8), 'dark': (2, 4, 8)}      # the bars at which build, drop and end start


HITS = ('impact.thud', 'impact.metal', 'impact.boom', 'riser', 'whoosh.tight', 'click')      # what often lands on a drop


def wrong_in(faults):
    return ', '.join(text for text, is_so in faults.items() if is_so) or 'ok'


def effect(name, seeds=(1, 2, 3, 4, 5)):
    """The numbers an effect is judged by, and what is wrong with it."""
    loud, how = fx.nature(*name.split('.'))
    takes = [fx.play(name, seed=s) for s in seeds]
    first, tops = takes[0][0], [np.abs(y).max() for y, _ in takes]
    n = min(len(y) for y, _ in takes)
    off = max((fx.landed(y, how) - land for y, land in takes), key=abs)
    peak = max(truepeak(y) for y, _ in takes)
    ends = float(todb(max(max(np.abs(y[:12]).max(), np.abs(y[-96:]).max()) / top for (y, _), top in zip(takes, tops))))
    zero = float(todb(max(np.abs(y.mean(0)).max() / top for (y, _), top in zip(takes, tops))))
    alike = max(abs(np.corrcoef(first[:n].ravel(), y[:n].ravel())[0, 1]) for y, _ in takes[1:])
    verdict = wrong_in({
        'not as loud as it should be': abs(fx.loudest(first) - loud) > 0.5, 'clips': peak > -0.5, 'clicks at an end': ends > -50, 'leans to one side of zero': zero > -54,
        'misses its moment': abs(off) > 0.005, 'seeds sound the same': alike > 0.97, 'one seed gives two sounds': not np.array_equal(first, fx.play(name, seed=seeds[0])[0]),
    })
    return f'{name:16} {len(first) / SR:5.2f} {loud:5.0f} {peak:6.1f} {ends:6.0f} {zero:6.0f}  {how:5} {1000 * off:5.1f} ms {alike:6.2f}  {verdict}'


def track(style):
    """Twenty seconds of a style, as loud as a film that music leads, and what was measured on them."""
    bpm = inspect.signature(getattr(music, style)).parameters['bpm'].default
    starts = [0, *(k * 240 / bpm for k in FORMS[style])]

    def play():
        m = music.track(20.0)
        getattr(m, style)(list(zip(starts, ('intro', 'build', 'drop', 'end'))))
        y = m.render()
        return times(y, mix.master(y, mix.ALONE)[0])
    y = play()
    off = fx.landed(high(y, 400), 'last', starts[2]) - starts[2]      # the attack, above the slow waves of low drums
    loud, peak, parts = loudness(y), truepeak(y), [loudness(y[fx.at(a):fx.at(b)]) for a, b in zip(starts, (*starts[1:], 20))]
    verdict = wrong_in({
        'not as loud as it should be': abs(loud - mix.ALONE) > 0.2, 'clips': peak > mix.CEILING + 0.05, 'has a hole': bool(mix.holes(y)), 'the drop is not the loudest part': max(parts) != parts[2],
        'the drop misses its moment': abs(off) > 0.005, 'clicks at the end': np.abs(y[-48:]).max() > 0.003, 'one seed gives two tracks': not np.array_equal(y, play()),
    })
    return y, starts, f'{style:16} {bpm:5} {loud:6.1f} {peak:6.1f} {spread(y):6.1f}  {" ".join(f"{v:6.1f}" for v in parts)}  {1000 * off:5.1f} ms  {verdict}'


def hit(style, y, second):
    """How much louder the first 0.4 s of a drop become when a hit lands on it."""
    def start(song, hits=0):
        return float(meter(times(song + hits, mix.master(song + hits, mix.ALONE)[0])[fx.at(second):fx.at(second + 0.4)]).max())
    more = {}
    for name in HITS:
        hits, song = mix.lay(mix.effects([[second, name]], None, 20, print), y)
        more[name] = start(song, hits) - start(y)
    return f'{style:16} ' + '  '.join(f'{v:+12.1f}' for v in more.values()) + '  ' + wrong_in({f'{name} makes the drop smaller': v < -0.3 for name, v in more.items()})


def pictures(folder, tracks):
    folder.mkdir(parents=True, exist_ok=True)
    for family, names in FAMILIES.items():
        takes = [(name, *fx.play(name)) for name in names]
        print(look.sheet([(y, name, land) for name, y, land in takes], folder / f'fx-{family}.png', 4))
    for style, (y, *_) in tracks.items():
        soundfile.write(folder / f'music-{style}.wav', y, SR, subtype='PCM_24')
    print(look.sheet([(y, style, None, starts) for style, (y, starts, _) in tracks.items()], folder / 'music.png', 2, w=900))


if __name__ == '__main__':
    a = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    a.add_argument('--pictures', type=Path)
    a = a.parse_args()
    with ThreadPoolExecutor() as pool:
        effects = list(pool.map(effect, fx.NAMES))
    print(f'{"effect":16} {"sec":>5} {"LUFS":>5} {"peak":>6} {"ends":>6} {"DC":>6}  {"lands":5} {"off":>8} {"alike":>6}', *effects, sep='\n')
    tracks = {style: track(style) for style in FORMS}
    print(f'\n{"track":16} {"bpm":>5} {"LUFS":>6} {"peak":>6} {"range":>6}  {"intro":>6} {"build":>6} {"drop":>6} {"end":>6}  {"drop off":>8}', *(line for *_, line in tracks.values()), sep='\n')
    with ThreadPoolExecutor(2) as pool:
        drops = list(pool.map(lambda style: hit(style, *(lambda y, starts, _: (y, starts[2]))(*tracks[style])), FORMS))
    print(f'\n{"LU on the drop":16} {"  ".join(f"{name:>12}" for name in HITS)}', *drops, sep='\n')
    if a.pictures:
        pictures(a.pictures, tracks)
    lines = effects + [line for *_, line in tracks.values()] + drops
    bad = sum(not line.endswith('  ok') for line in lines)
    print(f'\n{len(effects)} effects and {len(tracks)} tracks with their drops, {bad} with a fault')
    raise SystemExit(bool(bad))
