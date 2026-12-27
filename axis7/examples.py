"""Ready-made takes to try « jouer seul » and « jouer à plusieurs » without an instrument.

Every sound is a real recording (URMP, separate tracks of professional musicians, first 30 seconds) with its original
score. Some examples move a track on purpose, by a known delay: they are labelled as such, with the amount, because they
are there to show what DÉCLIC answers when somebody really plays late or early. Nothing is pre-computed: each example is
analysed again like any other recording.
"""
from __future__ import annotations

import base64
import io

from fastapi import APIRouter, HTTPException

from .data import ROOT

router = APIRouter(prefix='/api/exemples', tags=['Exemples'])
FOLDERS = (ROOT/'runtime'/'exemples', ROOT/'runtime'/'demo-ensemble')
HARK = dict(piece='Hark the Herald', reference='Sco_13_Hark_vn_vn_va.mid', tempo=115.9, start=3.11)
DANCE = dict(piece='Dance', reference='Sco_03_Dance_fl_cl.mid', tempo=124.2, start=2.99)
TRACKS = {
    'violon-1': dict(HARK, name='Violon 1', instrument='violon', part='P1', audio='piste_1_violon.wav'),
    'violon-2': dict(HARK, name='Violon 2', instrument='violon', part='P2', audio='piste_2_violon.wav'),
    'alto': dict(HARK, name='Alto', instrument='alto', part='P3', audio='piste_3_alto.wav'),
    'flute': dict(DANCE, name='Flûte', instrument='flute', part='P1', audio='piste_1_flute.wav', alone=(124.3, 3.48)),
    'clarinette': dict(DANCE, name='Clarinette', instrument='clarinette', part='P2', audio='piste_2_clarinette.wav'),
    'saxophone': dict(piece='March', reference='Sco_10_March_tpt_sax.mid', tempo=153.7, start=.77, name='Saxophone', instrument='saxophone', part='P2', audio='URMP_10_March_saxophone_30s.wav'),
}
# id, kind, title, what to notice, [(track, delay in ms, speed)]
LIST = [
    ('violon', 'solo', 'Un violon', 'Vraie prise. La première voix d’un trio.', [('violon-1', 0, 1.)]),
    ('alto', 'solo', 'Un alto', 'Vraie prise. La voix du milieu, plus discrète.', [('alto', 0, 1.)]),
    ('flute', 'solo', 'Une flûte', 'Vraie prise. Une danse avec des notes rapides.', [('flute', 0, 1.)]),
    ('clarinette', 'solo', 'Une clarinette', 'Vraie prise. Elle répond à la flûte.', [('clarinette', 0, 1.)]),
    ('saxophone', 'solo', 'Un saxophone', 'Vraie prise. Une marche avec beaucoup de reprises.', [('saxophone', 0, 1.)]),
    ('violon-en-retard', 'solo', 'Le violon arrive en retard', 'Prise décalée exprès de 0,15 seconde.', [('violon-1', 150, 1.)]),
    ('flute-pressee', 'solo', 'La flûte part trop tôt', 'Prise avancée exprès de 0,14 seconde.', [('flute', -140, 1.)]),
    ('saxophone-ralentit', 'solo', 'Le saxophone ralentit', 'Prise ralentie exprès de 0,8 % : le retard grandit petit à petit.', [('saxophone', 0, .992)]),
    ('trio', 'groupe', 'Un trio à cordes', 'Vraies prises : deux violons et un alto.', [('violon-1', 0, 1.), ('violon-2', 0, 1.), ('alto', 0, 1.)]),
    ('duo', 'groupe', 'Un duo flûte et clarinette', 'Vraies prises d’une danse.', [('flute', 0, 1.), ('clarinette', 0, 1.)]),
    ('trio-second-violon', 'groupe', 'Le second violon traîne', 'Le second violon est décalé exprès de 0,16 seconde.', [('violon-1', 0, 1.), ('violon-2', 160, 1.), ('alto', 0, 1.)]),
    ('duo-flute-pressee', 'groupe', 'La flûte n’attend pas', 'La flûte est avancée exprès de 0,15 seconde.', [('flute', -150, 1.), ('clarinette', 0, 1.)]),
    ('trio-chacun-pour-soi', 'groupe', 'Chacun pour soi', 'Violon 1 avancé de 0,1 seconde, alto retardé de 0,17 seconde.', [('violon-1', -100, 1.), ('violon-2', 0, 1.), ('alto', 170, 1.)]),
    ('trio-tous-en-retard', 'groupe', 'Ensemble, mais en retard', 'Les trois pistes sont retardées exprès de 0,14 seconde.', [('violon-1', 140, 1.), ('violon-2', 140, 1.), ('alto', 140, 1.)]),
]


def _file(name):
    return next((f/name for f in FOLDERS if (f/name).is_file()), None)


def _ready(tracks):
    return all(_file(TRACKS[t]['audio']) and _file(TRACKS[t]['reference']) for t, _, _ in tracks)


def moved(raw, delay_ms, speed):
    """The same recording, later (delay_ms > 0), earlier (< 0) or slower (speed < 1), with its length unchanged."""
    if not delay_ms and speed == 1.:
        return raw
    import numpy as np
    import soundfile as sf
    x, sr = sf.read(io.BytesIO(raw), dtype='float32', always_2d=True)
    x, n = x.mean(axis=1), len(x)
    if speed != 1.:
        x = np.interp(np.arange(n)*speed, np.arange(n), x).astype('float32')
    k = round(delay_ms/1000*sr)
    if k > 0:
        x = np.concatenate([np.zeros(k, 'float32'), x[:n-k]])
    elif k < 0:
        x = np.concatenate([x[-k:], np.zeros(-k, 'float32')])
    out = io.BytesIO()
    sf.write(out, x, sr, format='WAV', subtype='PCM_16')
    return out.getvalue()


@router.get('')
def listing():
    return [dict(id=i, kind=k, title=t, about=a, piece=TRACKS[tr[0][0]]['piece'], changed=any(d or s != 1. for _, d, s in tr), players=[TRACKS[x]['name'] for x, _, _ in tr])
            for i, k, t, a, tr in LIST if _ready(tr)]


@router.get('/{example}')
def one(example: str):
    found = next((e for e in LIST if e[0] == example), None)
    if not found or not _ready(found[4]):
        raise HTTPException(404, 'Cet exemple n’est pas installé sur cet ordinateur.')
    i, kind, title, about, tracks = found
    first = TRACKS[tracks[0][0]]
    tempo, start = first.get('alone', (first['tempo'], first['start'])) if kind == 'solo' else (first['tempo'], first['start'])     # alone, the clock starts on this player's own first note
    return dict(id=i, kind=kind, title=title, about=about, piece=first['piece'], tempo_bpm=tempo, start_s=start, reference_name=first['reference'],
                reference_b64=base64.b64encode(_file(first['reference']).read_bytes()).decode(),
                members=[dict(name=TRACKS[t]['name'], instrument=TRACKS[t]['instrument'], part=TRACKS[t]['part'], delay_ms=d, audio_name=f'{i}-{t}.wav',
                              audio_b64=base64.b64encode(moved(_file(TRACKS[t]['audio']).read_bytes(), d, s)).decode()) for t, d, s in tracks])
