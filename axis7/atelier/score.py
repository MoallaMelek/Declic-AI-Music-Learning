"""Performance exports and one-to-one alignment on a common clock."""
from collections import defaultdict
from io import BytesIO
from statistics import median
from xml.etree import ElementTree as ET


def midi(notes, instrument='piano'):
    import mido
    performance = mido.MidiFile(type=0, ticks_per_beat=960)
    track = performance.add_track()
    track.append(mido.MetaMessage('set_tempo', tempo=500000))
    if instrument == 'violon':
        track.append(mido.Message('program_change', program=40))
    events = []
    for n in notes:
        t = round(n['start'] * 1920)
        events.extend([(t, 1, n['pitch'], n['velocity']),
                       (max(t + 1, round(n['end'] * 1920)), 0, n['pitch'], 0)])
    previous = 0
    for tick, on, pitch, velocity in sorted(events):
        track.append(mido.Message('note_on' if on else 'note_off', note=pitch,
                                  velocity=velocity, time=tick - previous))
        previous = tick
    buf = BytesIO()
    performance.save(file=buf)
    return buf.getvalue()


def musicxml(notes):
    """Unmetered performance sketch. Split overlapping notes into monophonic voices."""
    root = ET.Element('score-partwise', version='4.0')
    add = ET.SubElement
    part = add(add(root, 'part-list'), 'score-part', id='P1')
    add(part, 'part-name').text = 'Piano (estimation)'
    bar = add(add(root, 'part', id='P1'), 'measure', number='1', implicit='yes')
    attrs = add(bar, 'attributes')
    add(attrs, 'divisions').text = '960'
    add(add(attrs, 'time'), 'senza-misura')
    add(bar, 'sound', tempo='120')
    voices = []
    for n in notes:
        start = round(n['start'] * 1920)
        end = max(start+1, round(n['end'] * 1920))
        lane = next((v for v in voices if v[-1][1] <= start), None)
        if lane is None:
            lane = []
            voices.append(lane)
        lane.append((start,end,n['pitch']))
    cursor = 0
    for voice, lane in enumerate(voices, 1):
        if cursor:
            add(add(bar,'backup'),'duration').text = str(cursor)
            cursor = 0
        for start,end,p in lane:
            if cursor < start:
                add(add(bar,'forward'),'duration').text = str(start-cursor)
            note = add(bar,'note')
            pitch = add(note,'pitch')
            add(pitch,'step').text = 'CCDDEFFGGAAB'[p % 12]
            if p % 12 in (1,3,6,8,10):
                add(pitch,'alter').text = '1'
            add(pitch,'octave').text = str(p//12-1)
            add(note,'duration').text = str(end-start)
            add(note,'voice').text = str(voice)
            cursor = end
    return ET.tostring(root, encoding='utf-8', xml_declaration=True)


def align(reference, notes, start):
    """Known first beat + fixed tempo. Maximize matches then minimize onset error per pitch."""
    targets, played = defaultdict(list), defaultdict(list)
    for i,(t,p) in enumerate(reference):
        targets[p].append((i,t))
    for j,n in enumerate(notes):
        played[n['pitch']].append((j,n['start']))
    pairs = []
    for p, expected in targets.items():
        observed = played[p]
        # Dynamic program, backtrace retained as bytes. No many-to-one matches.
        prev = [(0,0)] * (len(observed)+1)
        trace = []
        for _,t in expected:
            row = [(0,0)]
            steps = bytearray()
            for j,(_,s) in enumerate(observed):
                opts = [prev[j+1],row[-1]]
                delta = abs(t-s)
                if delta <= .250:
                    m,e = prev[j]
                    opts.append((m+1,e-delta))
                best = max(opts)
                row.append(best)
                steps.append(opts.index(best))
            prev = row
            trace.append(steps)
        a,b = len(expected),len(observed)
        while a and b:
            op = trace[a-1][b-1]
            if op == 2:
                i,t = expected[a-1]
                j,s = observed[b-1]
                pairs.append((i,j,round((s-t)*1000)))
            a -= op != 1
            b -= op != 0
    matched = {i for i,j,d in pairs}
    heard = {j for i,j,d in pairs}
    delta = [d for i,j,d in pairs]
    for i,j,d in pairs:
        notes[j]['delta_ms'] = d
        notes[j]['target_index'] = i
    center = median(delta) if delta else None
    return dict(first_s=start, tolerance_ms=250, matched=len(delta), expected=len(reference),
                coverage=round(len(delta)/len(reference),3),
                missing=[dict(start=round(t,3),pitch=p) for i,(t,p) in enumerate(reference) if i not in matched],
                extra=[j for j in range(len(notes)) if j not in heard],
                median_ms=center,
                mad_ms=median([abs(d-center) for d in delta]) if len(delta)>=3 else None)
