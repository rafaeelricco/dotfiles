"""The music. m is made by music.py in the kit, which explains its tools."""
import json
from pathlib import Path

T = json.loads((Path(__file__).parents[1] / 'times.json').read_text('utf-8'))


def score(m):
    m.cinematic([(0, 'intro'), (T['hit'], 'drop'), (T['land'] + 0.8, 'end')], key='D major', chords='Dadd9 Bm7 Gmaj9 A')
