"""Rule-based violin notation adapted from the contribution's notebook 05.

Performance seconds are read only. The score uses integer sixteenths from the first onset.
"""
from collections import defaultdict
from fractions import Fraction
from io import BytesIO
import math
import xml.etree.ElementTree as ET

DIVISIONS = 4


def describe(notes, tempo, meter):
    import numpy as np
    values = np.array([[n['start'], n['end'], n['pitch']] for n in notes])
    bpm, source = (tempo, 'configured') if tempo else estimate_bpm(values[:, 0])
    origin = float(values[0, 0])
    events, shifts = quantize(values, bpm, origin)
    return dict(bpm=bpm, source=source, meter=meter, divisions=DIVISIONS, origin_s=origin,
                median_shift_ms=round(float(np.median(shifts)), 2), events=events,
                columns=['start_tick', 'end_tick', 'midi_pitch'])


def xml(grid):
    buf = BytesIO()
    meter = tuple(map(int, grid['meter'].split('/')))
    write_score(buf, 'Violon', grid['events'], grid['bpm'], meter, 0)
    return buf.getvalue()


def estimate_bpm(starts):
    import numpy as np
    # Fit recent onset intervals so a constant-tempo assumption does not
    # accumulate phase error across the whole recording.
    unique = np.unique(np.round(starts, 3))
    intervals = np.concatenate([unique[k:] - unique[:-k]
                                for k in range(1, min(5, len(unique)))]) if len(unique) > 1 else np.array([])
    intervals = intervals[(intervals >= 0.10) & (intervals <= 2.0)]
    if len(intervals) < 4:
        return 100.0, "fallback"
    bpms = np.arange(55, 181, 0.5)
    ticks = intervals[:, None] * bpms[None, :] / 60 * DIVISIONS
    error = np.mean(np.minimum(np.abs(ticks - np.maximum(1, np.rint(ticks))), 0.5), axis=0)
    # Resolve near-equivalent grids with a mild preference for a middle tempo.
    error += 0.035 * np.abs(np.log2(bpms / 100))
    return float(bpms[np.argmin(error)]), "estimated"


def quantize(values, bpm, origin):
    import numpy as np
    seconds_per_tick = 60 / (bpm * DIVISIONS)
    if len(values) and origin > values[0, 0] + 1e-8:
        raise ValueError("origin_s is after the first note. Use an earlier origin or omit it.")
    ticks = np.rint((values[:, :2] - origin) / seconds_per_tick).astype(int)
    ticks[:, 1] = np.maximum(ticks[:, 1], ticks[:, 0] + 1)
    shifts_ms = np.abs(origin + ticks * seconds_per_tick - values[:, :2]) * 1000
    events = sorted({(int(start), int(end), int(pitch))
                     for (start, end), pitch in zip(ticks, values[:, 2])})
    return events, shifts_ms


def allocate_voices(events):
    groups = defaultdict(list)
    for start, end, pitch in events:
        groups[start, end].append(pitch)
    voices = []
    for (start, end), pitches in sorted(groups.items()):
        for voice in voices:
            if voice[-1][1] <= start:
                voice.append((start, end, pitches))
                break
        else:
            voices.append([(start, end, pitches)])
    return voices or [[]]


def element(parent, tag, value=None, **attrs):
    child = ET.SubElement(parent, tag, {k: str(v) for k, v in attrs.items()})
    if value is not None:
        child.text = str(value)
    return child


def duration_pieces(start, end, beat):
    # Split syncopations at beat boundaries when the start is off the beat.
    types = [(16, "whole"), (8, "half"), (4, "quarter"), (2, "eighth"), (1, "16th")]
    options = sorted([(length, kind, False) for length, kind in types] +
                     [(length * 3 // 2, kind, True) for length, kind in types if length >= 2],
                     reverse=True)
    while start < end:
        ceiling = end if start % beat == 0 else min(end, start + beat - start % beat)
        size, kind, dotted = next(option for option in options if option[0] <= ceiling - start)
        yield start, start + size, kind, dotted
        start += size


def add_notes(measure, first, last, pitches, voice, beat, fifths, note_start=None, note_end=None):
    spellings = (("C",0),("D",-1),("D",0),("E",-1),("E",0),("F",0),("G",-1),
                 ("G",0),("A",-1),("A",0),("B",-1),("B",0)) if fifths < 0 else (
                 ("C",0),("C",1),("D",0),("D",1),("E",0),("F",0),("F",1),
                 ("G",0),("G",1),("A",0),("A",1),("B",0))
    for a, b, kind, dotted in duration_pieces(first, last, beat):
        ties = ([] if not pitches else
                [tag for condition, tag in [(a > note_start, "stop"), (b < note_end, "start")] if condition])
        for index, midi in enumerate(pitches or [None]):
            target = element(measure, "note")
            if midi is None:
                element(target, "rest")
            else:
                if index:
                    element(target, "chord")
                pitch = element(target, "pitch")
                step, alter = spellings[midi % 12]
                element(pitch, "step", step)
                if alter:
                    element(pitch, "alter", alter)
                element(pitch, "octave", midi // 12 - 1)
            element(target, "duration", b - a)
            for tie in ties:
                element(target, "tie", type=tie)
            element(target, "voice", voice)
            element(target, "type", kind)
            if dotted:
                element(target, "dot")
            if ties:
                notation = element(target, "notations")
                for tie in ties:
                    element(notation, "tied", type=tie)


def write_score(path, title, events, bpm, meter, fifths):
    numerator, denominator = meter
    if numerator <= 0 or denominator not in (2, 4, 8, 16):
        raise ValueError(f"Unsupported meter: {meter}")
    beat = int(Fraction(DIVISIONS * 4, denominator))
    measure_size = numerator * beat
    voices = allocate_voices(events)
    count = max(1, math.ceil(max((end for _, end, _ in events), default=0) / measure_size))

    root = ET.Element("score-partwise", version="4.0")
    element(root, "movement-title", title)
    part_list = element(root, "part-list")
    score_part = element(part_list, "score-part", id="P1")
    element(score_part, "part-name", "Violin")
    inst = element(score_part, "score-instrument", id="P1-I1")
    element(inst, "instrument-name", "Violin")
    midi_inst = element(score_part, "midi-instrument", id="P1-I1")
    element(midi_inst, "midi-channel", 1)
    element(midi_inst, "midi-program", 41)
    part = element(root, "part", id="P1")
    for bar_index in range(count):
        measure = element(part, "measure", number=bar_index + 1)
        bar_start = bar_index * measure_size
        bar_end = bar_start + measure_size
        if bar_index == 0:
            attrs = element(measure, "attributes")
            element(attrs, "divisions", DIVISIONS)
            element(element(attrs, "key"), "fifths", fifths)
            time = element(attrs, "time")
            element(time, "beats", numerator)
            element(time, "beat-type", denominator)
            clef = element(attrs, "clef")
            element(clef, "sign", "G")
            element(clef, "line", 2)
            direction = element(measure, "direction", placement="above")
            metronome = element(element(direction, "direction-type"), "metronome")
            element(metronome, "beat-unit", "quarter")
            element(metronome, "per-minute", f"{bpm:g}")
            element(direction, "sound", tempo=bpm)

        active_voices = [(idx, [(a,b,p) for a,b,p in voice if a < bar_end and b > bar_start])
                         for idx, voice in enumerate(voices, 1)]
        active_voices = [(idx, notes) for idx, notes in active_voices if notes] or [(1, [])]
        for lane, (idx, notes) in enumerate(active_voices):
            if lane:
                element(element(measure, "backup"), "duration", measure_size)
            cursor = bar_start
            for a,b,pitches in notes:
                start, end = max(a,bar_start), min(b,bar_end)
                add_notes(measure, cursor,start,[],idx,beat,fifths)
                add_notes(measure,start,end,pitches,idx,beat,fifths,a,b)
                cursor = end
            add_notes(measure,cursor,bar_end,[],idx,beat,fifths)
    ET.indent(root, space="  ")
    ET.ElementTree(root).write(path, encoding="utf-8", xml_declaration=True)
    return count, len(voices)
