"""Editable text of a read page, and the reviewed MusicXML and MIDI made from it.

One bar is written `G4/4 F#4/8. R/16 C4+E4+G4/2`: note, written alteration, octave, then the value (1 whole,
2 half, 4 quarter, 8, 16, 32) and an optional dot. The same text feeds the page, the keyboard editor and the
export, so what the musician confirms is exactly what is exported. Types and writers are the team's own.
"""
from fractions import Fraction
import re

VALUES = [(Fraction(4, d)*(Fraction(3, 2) if dot else 1), f'{d}{"." if dot else ""}') for d in (1, 2, 4, 8, 16, 32) for dot in (True, False)]
VALUES.sort(reverse=True)
NOTE = r'[A-G](?:##|#|bb|b)?[0-8]'
WORD = re.compile(rf'(R|{NOTE}(?:\+{NOTE}){{0,7}})/(1|2|4|8|16|32)(\.?)')
ALTER = {'##': 2, '#': 1, '': 0, 'b': -1, 'bb': -2}
SIGN = {v: k for k, v in ALTER.items()}
CLEFS = {('G', 2): (2, 4), ('F', 6): (4, 3), ('C', 4): (3, 4), ('C', 6): (4, 4), ('C', 2): (2, 4), ('C', 0): (1, 4)}
MAX_BARS, MAX_SIGNS, MAX_PARTS = 200, 2400, 4


def split(duration):
    """Plain written values adding up to a duration, longest first."""
    out, left = [], Fraction(duration)
    while left > 0:
        value, text = next(((v, t) for v, t in VALUES if v <= left), (None, None))
        if value is None:
            return out or ['32']
        out.append(text)
        left -= value
    return out


def bar_text(events):
    """Two voices of one staff are separated by `//`, the upper one first."""
    lines = []
    for voice in sorted({e.get('voice', 1) for e in events}):
        words = []
        for e in (e for e in events if e.get('voice', 1) == voice):
            head = '+'.join(p['step']+SIGN.get(p['alter'], '')+str(p['octave']) for p in e['pitches']) or 'R'
            values = split(e['duration'])
            words.append(head+'/'+values[0])
            words.extend('R/'+v for v in values[1:])
        lines.append(' '.join(words))
    return ' // '.join(lines)


def parse_line(text, where):
    out = []
    for word in text.split():
        m = WORD.fullmatch(word)
        if not m:
            raise ValueError(f'{where} : « {word[:24]} » n’est pas compris. Exemple : F#4/8, C4+E4/2. ou R/4.')
        duration = Fraction(4, int(m[2]))*(Fraction(3, 2) if m[3] else 1)
        notes = []
        if m[1] != 'R':
            for n in m[1].split('+'):
                step, alter, octave = re.fullmatch(r'([A-G])(##|#|bb|b)?([0-8])', n).groups()
                notes.append((step, ALTER[alter or ''], int(octave)))
            if len(set(notes)) != len(notes):
                raise ValueError(f'{where} : une note est écrite deux fois dans l’accord « {word[:24]} ».')
        out.append((duration, notes))
    return out


def parse_bar(text, where):
    lines = [parse_line(line, where) for line in text.split('//')]
    if len(lines) > 2 or len(lines) == 2 and not all(lines):
        raise ValueError(f'{where} : deux voix au maximum, séparées par « // », et aucune vide.')
    if len({sum((d for d, _ in line), Fraction()) for line in lines}) > 1:
        raise ValueError(f'{where} : les deux voix n’ont pas la même durée.')
    return lines


def compose(music, xml, midi, title, parts, beats, unit, bpm=None):
    """Reviewed score. Bars may be short (pickup, repeat), never longer than the meter, and equal across staves."""
    if unit not in (1, 2, 4, 8, 16) or not 1 <= beats <= 16:
        raise ValueError('Indication de mesure non prise en charge.')
    if not 1 <= len(parts) <= MAX_PARTS:
        raise ValueError(f'Entre 1 et {MAX_PARTS} portées.')
    meter = Fraction(4*beats, unit)
    count = len(parts[0]['measures'])
    if not 1 <= count <= MAX_BARS or any(len(p['measures']) != count for p in parts):
        raise ValueError('Chaque portée doit avoir le même nombre de mesures.')
    piano = len(parts) == 2
    parsed = [[parse_bar(text, f'Mesure {i+1}'+(f', portée {k+1}' if len(parts) > 1 else '')) for i, text in enumerate(p['measures'])]
              for k, p in enumerate(parts)]
    lengths = []
    for i in range(count):
        totals = {sum((d for d, _ in staff[i][0]), Fraction()) for staff in parsed if staff[i][0]}
        if any(t > meter for t in totals):
            raise ValueError(f'Mesure {i+1} : {float(max(totals)):g} temps de noire écrits, {float(meter):g} au maximum en {beats}/{unit}.')
        if len(totals) > 1:
            raise ValueError(f'Mesure {i+1} : les portées n’ont pas la même durée.')
        lengths.append(totals.pop() if totals else meter)
    people = (music.Part('P1', 'Piano'),) if piano else tuple(
        music.Part(f'P{k+1}', p.get('name') or ('Mélodie' if len(parts) == 1 else f'Portée {k+1}')) for k, p in enumerate(parts))
    events, bars, clefs, keys = [], [], [], []
    for k, staff in enumerate(parsed):
        part_id, number = ('P1', k+1) if piano else (f'P{k+1}', 1)
        t = Fraction()
        for i, (lane, signs) in ((i, x) for i, lines in enumerate(staff) for x in enumerate(lines)):
            at = t
            voice = str(2*k+lane+1) if piano else str(lane+1)
            for duration, notes in signs:
                for step, alter, octave in notes or [(None, None, None)]:
                    pitch = {} if step is None else dict(midi_pitch=music.pitch_number(step, octave, alter), step=step, octave=octave, alter=alter)
                    if pitch and not 0 <= pitch['midi_pitch'] <= 127:
                        raise ValueError(f'Mesure {i+1} : hauteur hors limites.')
                    events.append(music.Event(f'r{len(events)}', part_id, str(i+1), number, voice, at, duration, **pitch))
                    if len(events) > MAX_SIGNS:
                        raise ValueError('Partition trop longue. Découpe-la en plusieurs passages.')
                at += duration
            if lane < len(staff[i])-1:
                continue
            if not piano or k == 0:
                bars.append(music.Measure(part_id, str(i+1), t, lengths[i], implicit=lengths[i] < meter))
            t += lengths[i]
        sign, step, octave = parts[k]['clef']
        if (sign, step) not in CLEFS:
            raise ValueError('Clé non prise en charge.')
        clefs.append(music.Clef(0, part_id, number, sign, CLEFS[sign, step][0], octave))
        if not piano or k == 0:
            keys.append(music.KeySignature(0, parts[k]['fifths'], part_id=part_id))
    if not any(e.midi_pitch is not None for e in events):
        raise ValueError('Ajoute au moins une note.')
    score = music.Score(title, people, tuple(events), tempos=(music.Tempo(0, bpm),) if bpm else (),
                        meters=tuple(music.Meter(0, beats, unit, p.part_id) for p in people), keys=tuple(keys), clefs=tuple(clefs),
                        measures=tuple(bars), source_format='optical_reviewed', end_position=t)
    data = xml.write_musicxml(score)

    def timeline(s):
        return sorted((e.part_id, e.staff, e.voice, e.start, e.duration, -1 if e.midi_pitch is None else e.midi_pitch) for e in s.events)
    # Read our own file back: an export that does not say the same thing is never delivered.
    if timeline(xml.read_musicxml(data)) != timeline(score):
        raise ValueError('La relecture du fichier MusicXML ne correspond pas à la saisie.')
    return dict(xml=data.decode('utf8'), midi=midi.write_midi(score), notes=sum(e.midi_pitch is not None for e in events), bars=count,
                short=[i+1 for i, n in enumerate(lengths) if n < meter])
