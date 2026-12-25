# /// script
# requires-python = ">=3.11"
# dependencies = ["faster-whisper", "numpy"]
# ///
"""Listens to a finished film for its words: writes down what can be understood over the music and effects, and compares it with what should be said.

film heard <video or sound> <words.json> [--model base.en] [--fetch]
words.json   [[word, start, end], ...] in seconds of the film, as `film cut` writes it
--fetch      lets the model be downloaded once; without it only a model that is already on this computer is used

Exit code 1 when a word is missing, changed or added. Times are only a hint: a transcriber places words up to 0.3 s late."""
import argparse
import json
import re
import subprocess
import sys
from difflib import SequenceMatcher
from pathlib import Path

SURE = 0.5   # below this the model itself doubts a word
NEAR = 0.85  # how alike two spellings are when it is likely the same name
LATE = 0.4   # seconds between plan and hearing that no transcriber error explains

NUMBERS = {w: str(i) for i, w in enumerate('zero one two three four five six seven eight nine ten eleven twelve'.split())}


def bare(word):
    """A word without case, marks and spelling of small numbers, so that 'Three.' equals '3'."""
    w = re.sub(r"[^\w]", '', word.lower().replace('’', "'"))
    return NUMBERS.get(w, w)


def compare(asked, heard):
    """Findings from two lists of (word, start, end[, sure]): (second, text)."""
    asked, heard = ([w for w in q if bare(w[0])] for q in (asked, heard))
    out, say = [], lambda q: ' '.join(w[0].strip() for w in q)
    for kind, a, b, c, d in SequenceMatcher(None, [bare(w[0]) for w in asked], [bare(w[0]) for w in heard], autojunk=False).get_opcodes():
        A, B = asked[a:b], heard[c:d]
        if kind == 'equal':
            out += [(x[1], 'look', f'"{x[0]}" is heard {y[1] - x[1]:+.2f} s from its time') for x, y in zip(A, B) if abs(y[1] - x[1]) > LATE]
            out += [(x[1], 'look', f'"{x[0]}" is hard to understand ({y[3]:.0%} sure)') for x, y in zip(A, B) if len(y) > 3 and y[3] < SURE]
        elif kind == 'replace' and ''.join(bare(w[0]) for w in A) == ''.join(bare(w[0]) for w in B):
            continue   # "every day" and "everyday" sound the same
        elif kind == 'replace' and SequenceMatcher(None, ''.join(bare(w[0]) for w in A), ''.join(bare(w[0]) for w in B)).ratio() > NEAR:
            out.append((A[0][1], 'look', f'"{say(A)}" is heard as "{say(B)}"; normal for an invented name'))
        elif kind == 'insert':
            out.append((B[0][1], 'stop', f'"{say(B)}" is heard but not in the script'))
        else:
            out.append((A[0][1], 'stop', f'"{say(A)}" is ' + (f'heard as "{say(B)}"' if B else 'not heard')))
    return sorted(out)


def listen(file, name, fetch):
    import numpy as np
    from faster_whisper import WhisperModel
    try:
        model = WhisperModel(name, device='cpu', compute_type='int8', local_files_only=not fetch)
    except Exception as e:
        sys.exit(f'the model {name} is not on this computer; ask the user, then add --fetch ({type(e).__name__})')
    r = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(file), '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-f', 'f32le', '-'], capture_output=True)
    if r.returncode or not r.stdout:
        sys.exit(f'ffmpeg could not read the sound of {file}: {r.stderr.decode(errors="replace").strip()[:300]}')
    parts, _ = model.transcribe(np.frombuffer(r.stdout, np.float32), word_timestamps=True, condition_on_previous_text=False)
    return [(w.word.strip(), w.start, w.end, w.probability) for p in parts for w in p.words]


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    p = argparse.ArgumentParser()
    p.add_argument('file', type=Path)
    p.add_argument('words', type=Path)
    p.add_argument('--model', default='base.en')
    p.add_argument('--fetch', action='store_true')
    o = p.parse_args()
    heard = listen(o.file, o.model, o.fetch)
    found = compare([tuple(w) for w in json.loads(o.words.read_text('utf-8'))], heard)
    print('heard:', ' '.join(w[0] for w in heard))
    print(*(f'{kind}  {t:8.3f}  {what}' for t, kind, what in found) if found else ['every word is there'], sep='\n')
    sys.exit(any(kind == 'stop' for _, kind, _ in found))
