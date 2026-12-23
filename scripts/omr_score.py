"""Measure automatic reading against exact references. Nothing here corrects, tunes or trains the reader.

Notes are compared inside aligned bars. `vouched` bars are those the application itself calls complete or
deduced: their precision says how far that label can be trusted. `edits` counts the single changes a musician
would make (add, remove or replace one sign).
"""
import argparse
from collections import Counter
from fractions import Fraction
import json
import os
from pathlib import Path
import platform
import re
import statistics
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT/'runtime/producers/omr-original/src')]


def reference(path):
    from omr.music.musicxml import read_musicxml
    # Playback settings of some published files are out of range. They say nothing about the notes.
    return read_musicxml(re.sub(rb'<midi-(instrument|device)\b.*?(</midi-\1>|/>)', b'', Path(path).read_bytes(), flags=re.S))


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


def ref_bars(score):
    """bars[staff][bar] = [(onset in bar, duration, pitch or None)]"""
    spans = [m for m in score.measures if m.part_id == score.parts[0].part_id]
    names = {m.measure: i for i, m in enumerate(spans)}
    staves = sorted({e.staff for e in score.events})
    out = {s: [[] for _ in spans] for s in staves}
    for e in score.events:
        i = names[e.measure]
        out[e.staff][i].append((e.start-spans[i].start, e.duration, (e.step, e.octave, e.alter) if e.step else None))
    return [[sorted(b, key=str) for b in out[s]] for s in staves]


def read_bars(result):
    out = []
    for part in result['parts']:
        out.append([(sorted([(e['start'], e['duration'], (p['step'], p['octave'], p['alter']) if p else None)
                             for e in m['events'] for p in (e['pitches'] or [None])], key=str), m['status']) for m in part['measures']])
    return out


def align(ref, got):
    """Pair bars in order, by content: one missed bar line must not condemn the rest of the page."""
    n, m = len(ref), len(got)

    def cost(a, b):
        return distance([x[1:] for x in a], [x[1:] for x in b])
    table = [[0]*(m+1) for _ in range(n+1)]
    for i in range(n+1):
        for j in range(m+1):
            if not i or not j:
                table[i][j] = sum(len(b) for b in ref[:i])+sum(len(b) for b in got[:j])
            else:
                table[i][j] = min(table[i-1][j-1]+cost(ref[i-1], got[j-1]), table[i-1][j]+len(ref[i-1]), table[i][j-1]+len(got[j-1]))
    pairs, i, j = [], n, m
    while i or j:
        if i and j and table[i][j] == table[i-1][j-1]+cost(ref[i-1], got[j-1]):
            pairs.append((i-1, j-1)); i, j = i-1, j-1
        elif i and table[i][j] == table[i-1][j]+len(ref[i-1]):
            pairs.append((i-1, None)); i -= 1
        else:
            pairs.append((None, j-1)); j -= 1
    return pairs[::-1], table[n][m]


def measure(folder):
    import cv2
    import psutil
    from axis7.atelier import optical_reader as reader, optical_score as text
    from axis7.multimodal import omr_adapter
    os.environ.setdefault('DECLIC_OMR_ROOT', str(ROOT/'runtime/producers/omr-original'))
    music, xml, midi = omr_adapter.native_modules()
    t, times, rows, peak = Counter(), [], [], 0
    for png in sorted(Path(folder).glob('*.png')):
        score = reference(png.with_suffix('.musicxml'))
        gray = cv2.imread(str(png), 0)
        start = time.perf_counter()
        page, staves, _ = reader.prepare(gray)
        result = reader.read_page(page, staves)
        times.append(time.perf_counter()-start)
        peak = max(peak, psutil.Process().memory_info().rss)
        wanted, got = ref_bars(score), read_bars(result)
        t['pages'] += 1
        head = result['parts'][0]['headers'][0] if result['parts'] else None
        if head:
            clef = score.clefs[0]
            line = {('G', 2): 2, ('F', 6): 4, ('C', 4): 3, ('C', 6): 4, ('C', 2): 2, ('C', 0): 1}.get((head['clef']['sign'], head['clef']['step']))
            t['clef'] += (head['clef']['sign'], line, head['clef'].get('octave', 0)) == (clef.sign, clef.line, clef.octave_change)
            t['key'] += head['fifths'] == (score.keys[0].fifths if score.keys else 0)
            t['meter'] += result['meter'] == (score.meters[0].beats, score.meters[0].beat_type)
        page_edits = 0
        for s in range(max(len(wanted), len(got))):
            a = wanted[s] if s < len(wanted) else []
            b = got[s] if s < len(got) else []
            pairs, edits = align(a, [x[0] for x in b])
            page_edits += edits
            for i, j in pairs:
                ref, seen = (a[i] if i is not None else []), (b[j][0] if j is not None else [])
                notes, heard = [x for x in ref if x[2]], [x for x in seen if x[2]]
                t['bars'] += i is not None
                t['bars_read'] += j is not None
                t['bars_exact'] += i is not None and j is not None and ref == seen
                if j is not None and b[j][1] in ('complete', 'deduced'):
                    t['vouched'] += 1
                    t['vouched_exact'] += i is not None and ref == seen
                t['ref_notes'] += len(notes); t['read_notes'] += len(heard)
                t['ref_signs'] += len(ref)
                for name, key in (('pitch', lambda x: x[2][:2]), ('spelled', lambda x: x[2]), ('pitch_onset', lambda x: (x[0], x[2])),
                                  ('pitch_duration', lambda x: (x[1], x[2])), ('all', lambda x: x)):
                    t[name] += sum((Counter(map(key, notes)) & Counter(map(key, heard))).values())
                r1, r2 = Counter(x[1] for x in ref if not x[2]), Counter(x[1] for x in seen if not x[2])
                t['ref_rests'] += sum(r1.values()); t['read_rests'] += sum(r2.values()); t['rests'] += sum((r1 & r2).values())
        t['edits'] += page_edits
        t['perfect_pages'] += page_edits == 0
        # The export must be valid and say what was read.
        if result['parts'] and len({len(p['measures']) for p in result['parts']}) == 1 and len(result['parts']) <= 4:
            try:
                text.compose(music, xml, midi, 'x', [dict(clef=(p['headers'][0]['clef']['sign'], p['headers'][0]['clef']['step'], p['headers'][0]['clef'].get('octave', 0)),
                             fifths=p['headers'][0]['fifths'], measures=[text.bar_text(m['events']) for m in p['measures']]) for p in result['parts']], *result['meter'])
                t['exports'] += 1
            except ValueError:
                pass
        rows.append(dict(item=png.stem, edits=page_edits, signs=sum(len(b) for s in wanted for b in s), seconds=round(times[-1], 2)))
    share = lambda a, b: round(t[a]/t[b], 4) if t[b] else None
    return dict(folder=Path(folder).name, pages=t['pages'], reference_notes=t['ref_notes'], reference_bars=t['bars'],
                note_precision=share('pitch', 'read_notes'), note_recall=share('pitch', 'ref_notes'), spelling_recall=share('spelled', 'ref_notes'),
                onset_recall=share('pitch_onset', 'ref_notes'), duration_recall=share('pitch_duration', 'ref_notes'), note_exact_recall=share('all', 'ref_notes'),
                rest_precision=share('rests', 'read_rests'), rest_recall=share('rests', 'ref_rests'), reference_rests=t['ref_rests'],
                bars_exact=share('bars_exact', 'bars'), bars_vouched=share('vouched', 'bars_read'), vouched_precision=share('vouched_exact', 'vouched'),
                clef=share('clef', 'pages'), key=share('key', 'pages'), meter=share('meter', 'pages'),
                edits_per_100_signs=round(100*t['edits']/max(1, t['ref_signs']), 2), perfect_pages=t['perfect_pages'], valid_exports=t['exports'],
                seconds_median=round(statistics.median(times), 2), seconds_max=round(max(times), 2), peak_mb=round(peak/1e6)), rows


if __name__ == '__main__':
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument('folders', nargs='+', type=Path)
    p.add_argument('--out', type=Path)
    a = p.parse_args()
    reports = []
    for f in a.folders:
        summary, rows = measure(f)
        reports.append(dict(summary, items=rows))
        print(json.dumps(summary, ensure_ascii=False))
    if a.out:
        a.out.write_text(json.dumps(dict(machine=platform.processor() or platform.machine(), date=time.strftime('%Y-%m-%d'), reports=reports), ensure_ascii=False, indent=1), encoding='utf8')
