"""Read a Pupitre JSON export and the corresponding performance annotation. No app writes."""
import argparse
import json
from math import log2
from pathlib import Path
from statistics import mean, median


def annotation(path, seconds):
    if path.suffix.lower() in ('.mid', '.midi'):
        import mido
        t = 0.
        for message in mido.MidiFile(path):
            t += message.time
            if t >= seconds:
                break
            if message.type == 'note_on' and message.velocity and message.channel != 9:
                yield (t, message.note)
    else:
        for line in path.read_text(encoding='utf-8-sig').splitlines():
            if line.strip():
                onset, frequency, _ = map(float, line.split())
                if 0 <= onset < seconds:
                    yield (onset, round(69+12*log2(frequency/440)))


def measure(report, truth):
    """Pair attacks once per pitch in time order. Durations and offsets are not graded."""
    truth = sorted(truth)
    played = sorted((n['start'],n['pitch']) for n in report['notes'])
    if not played or not truth:
        raise ValueError('Both tracks must contain notes')
    used = set()
    for t,p in truth:
        for i,(s,q) in enumerate(played):
            if i not in used and p == q and abs(t-s) <= .05:
                used.add(i)
                break
    n = len(used)
    result = dict(estimated=len(played), annotated=len(truth), paired=n,
                  precision=n/len(played), recall=n/len(truth), f1=2*n/(len(played)+len(truth)))
    graph = report.get('coordination',{}).get('notes',[])
    if graph:
        # No alignment on the predicted offsets. Hold out unmatched ordinal positions.
        pairs = [(1000*(g['expected_s']-t),g['offset_ms']) for g,(t,p) in zip(graph,truth) if g['midi']==p]
        if pairs:
            errors = [abs(x+d) for x,d in pairs]
            result['same_ordinal_pitch'] = dict(included=len(pairs),total=len(graph),
                nominal_mae_ms=mean(abs(x) for x,_ in pairs), graph_mae_ms=mean(errors),
                graph_median_ms=median(errors))
    return result


if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('report',type=Path)
    parser.add_argument('annotation',type=Path,help='Corresponding MAESTRO MIDI or URMP Notes_*.txt')
    parser.add_argument('seconds',type=float)
    args=parser.parse_args()
    print(json.dumps(measure(json.loads(args.report.read_text(encoding='utf8')),
                             annotation(args.annotation,args.seconds)),indent=2))
