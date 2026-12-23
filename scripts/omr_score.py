"""Compare recognised events with an exact reference. Automatic output only, never a corrected one."""
import json, sys, time
from fractions import Fraction
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT/'runtime/producers/omr-original/src')]


def reference(path):
    from omr.music.musicxml import read_musicxml
    score = read_musicxml(path.read_bytes())
    return score


def distance(a, b):
    line = list(range(len(b)+1))
    for x in a:
        new = [line[0]+1]
        for i, y in enumerate(b):
            new.append(min(new[-1]+1, line[i+1]+1, line[i]+(x != y)))
        line = new
    return line[-1]


def flatten(part):
    out, t = [], Fraction()
    for m in part['measures']:
        for e in m['events']:
            for p in e['pitches'] or [None]:
                out.append((t+e['start'], e['duration'], p and (p['step'], p['octave'], p['alter']), m['status']))
        t += m['total']
    return out


def f1(pred, ref):
    from collections import Counter
    a, b = Counter(pred), Counter(ref)
    hit = sum((a & b).values())
    return hit, len(pred), len(ref)
