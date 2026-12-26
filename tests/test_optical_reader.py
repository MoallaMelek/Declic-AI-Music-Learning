"""Score reading: bounded inputs, honest status, exact export. No training, no network, no personal data."""
import base64
from fractions import Fraction
import io
import json
import time
import zipfile

import numpy as np
import pytest

from axis7 import mxl
from axis7.atelier import api, optical_reader as reader, optical_score as text
from axis7.multimodal import omr_adapter
from test_learning import env, new_learner  # noqa: F401


def native(monkeypatch=None):
    import os
    os.environ.setdefault('DECLIC_OMR_ROOT', str(api.optical.PRODUCER))
    try:
        return omr_adapter.native_modules()
    except omr_adapter.Unavailable:
        pytest.skip('native score types not installed')


def page(signs, width=1500, sp=16, lean=0., fade=1.):
    """Draw a staff with the reader's own glyphs: (glyph, x, step, stem) items."""
    import cv2
    img = np.full((260, width), 255, np.uint8)
    top = 100
    for i in range(5):
        img[top+i*sp:top+i*sp+2, 60:width-60] = 0
    row = lambda step: top+(8-step)*sp/2

    def put(name, x, y):
        glyph, (ox, oy) = reader.glyphs()[name][0]
        h, w = glyph.shape
        a = img[int(y)+oy:int(y)+oy+h, int(x)+ox:int(x)+ox+w]
        np.minimum(a, (255*(1-glyph)).astype(np.uint8)[:a.shape[0], :a.shape[1]], out=a)
    for item in signs:
        if item[0] == 'bar':
            img[top:top+4*sp+2, item[1]:item[1]+2] = 0
            continue
        name, x, step = item[:3]
        put(name, x, row(step))
        if len(item) > 3:
            y, side = int(row(step)), item[3]
            sx = x+18 if side == 'up' else x
            img[min(y, y-56 if side == 'up' else y+56):max(y, y-56 if side == 'up' else y+56), sx:sx+2] = 0
    if lean:
        h, w = img.shape
        img = cv2.warpAffine(img, cv2.getRotationMatrix2D((w/2, h/2), lean, 1), (w, h), borderValue=255)
    return (255-(255-img.astype(float))*fade).astype(np.uint8)


HEADER = [('clef_G', 75, 2), ('digit_3', 130, 6), ('digit_4', 130, 2)]
BAR = [('head_black', 220, 2, 'up'), ('head_half', 320, 4, 'up'), ('bar', 430), ('head_black', 480, 5, 'down'),
       ('head_black', 580, 3, 'up'), ('rest_quarter', 690, 4), ('bar', 780), ('head_half', 830, 1, 'up'), ('head_black', 960, 0, 'up'), ('bar', 1438)]


def read(image):
    work, staves, _ = reader.prepare(image)
    return reader.read_page(work, staves)


@pytest.mark.parametrize('lean,fade', [(0, 1), (1.2, 1), (-1, .7)])
def test_reads_pitch_rhythm_rest_and_meter(lean, fade):
    out = read(page(HEADER+BAR, lean=lean, fade=fade))
    assert out['meter'] == (3, 4) and out['meter_read']
    bars = out['parts'][0]['measures']
    assert [text.bar_text(b['events']) for b in bars] == ['G4/4 B4/2', 'C5/4 A4/4 R/4', 'F4/2 E4/4']
    assert {b['status'] for b in bars} == {'complete'}


def test_a_bar_that_does_not_add_up_is_never_called_complete():
    signs = [s for s in HEADER+BAR if s != ('head_black', 580, 3, 'up')]
    bars = read(page(signs))['parts'][0]['measures']
    assert bars[0]['status'] == 'complete' and bars[2]['status'] == 'complete'
    assert bars[1]['status'] != 'complete'


def test_blank_noise_and_text_pages_have_no_staff():
    assert reader.prepare(np.full((900, 700), 255, np.uint8))[1] == []
    noise = np.random.default_rng(1).integers(0, 255, (900, 700), np.uint8)
    assert reader.prepare(noise)[1] == []


def test_balance_prefers_abstention_to_an_ambiguous_repair():
    quarter = dict(rest=False, kind='black', flags=0, flag_margin=1., base=Fraction(1), dots=0, stem='up', notes=[])
    # Three quarters in 4/4: one of them could be longer, but nothing says which.
    assert reader.balance([dict(quarter) for _ in range(3)], Fraction(4))[2] == 'to_review'
    assert reader.balance([dict(quarter) for _ in range(4)], Fraction(4))[2] == 'complete'


def test_reviewed_text_round_trips_through_native_types():
    music, xml, midi = native()
    part = dict(clef=('G', 2, 0), fifths=2, measures=['F#4/4', 'D4+F#4+A4/2 R/4 Bb4/8 C5/8', 'G4/1'])
    made = text.compose(music, xml, midi, 'Essai', [part], 4, 4, 96)
    score = xml.read_musicxml(made['xml'].encode())
    assert made['short'] == [1] and made['notes'] == 7
    assert [e.midi_pitch for e in score.events if e.midi_pitch] == [66, 62, 66, 69, 70, 72, 67]
    assert score.keys[0].fifths == 2 and score.tempos[0].bpm == 96
    heard = midi.read_midi(made['midi'])
    assert sorted(e.midi_pitch for e in heard.events if e.midi_pitch) == sorted([66, 62, 66, 69, 70, 72, 67])


def test_piano_has_two_staves_in_one_part():
    music, xml, midi = native()
    made = text.compose(music, xml, midi, 'Piano', [dict(clef=('G', 2, 0), fifths=0, measures=['C5/2 E5/2']),
                                                   dict(clef=('F', 6, 0), fifths=0, measures=['C3+G3/1'])], 4, 4)
    score = xml.read_musicxml(made['xml'].encode())
    assert len(score.parts) == 1 and {e.staff for e in score.events} == {1, 2}


@pytest.mark.parametrize('bars,beats,unit', [(['C4/4 X/4'], 4, 4), (['C4/3'], 4, 4), (['C4/1 C4/4'], 4, 4), (['R/1'], 4, 4),
                                             (['C4/4'], 4, 3), (['C4/4'], 0, 4), ([], 4, 4), (['C4+C4/4'], 4, 4), (['C4/4 '*2500], 4, 4)])
def test_refused_entries_explain_themselves(bars, beats, unit):
    music, xml, midi = native()
    with pytest.raises(ValueError) as info:
        text.compose(music, xml, midi, 'x', [dict(clef=('G', 2, 0), fifths=0, measures=bars)], beats, unit)
    assert str(info.value)


def archive(members, compress=zipfile.ZIP_DEFLATED):
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', compress) as z:
        for name, data in members:
            z.writestr(name, data)
    return out.getvalue()


ROOT_FILE = b'<container><rootfiles><rootfile full-path="s.xml"/></rootfiles></container>'
SCORE = b'<?xml version="1.0"?><score-partwise/>'


def test_mxl_reads_utf8_and_utf16():
    assert b'<score-partwise' in mxl.read_mxl(archive([('META-INF/container.xml', ROOT_FILE), ('s.xml', SCORE)]))
    wide = '<?xml version="1.0" encoding="UTF-16"?><score-partwise/>'.encode('utf-16')
    assert mxl.read_mxl(archive([('META-INF/container.xml', ROOT_FILE), ('s.xml', wide)])) == b'<score-partwise/>'


@pytest.mark.parametrize('data', [
    b'PK\x03\x04garbage', b'', b'<xml/>', archive([('s.xml', SCORE)]),
    archive([('META-INF/container.xml', ROOT_FILE)]),
    archive([('META-INF/container.xml', ROOT_FILE), ('../evil', b'x'), ('s.xml', SCORE)]),
    archive([('META-INF/container.xml', ROOT_FILE), ('s.xml', b'<!DOCTYPE a [<!ENTITY b "c">]><a>&b;</a>')]),
    archive([('META-INF/container.xml', ROOT_FILE), ('s.xml', '<!DOCTYPE a [<!ENTITY b "c">]><a>&b;</a>'.encode('utf-16'))]),
    archive([('META-INF/container.xml', ROOT_FILE), ('s.xml', b' '*(mxl.MAX_SCORE+1))]),
    archive([('META-INF/container.xml', ROOT_FILE)]+[(f'{i}.txt', b'') for i in range(40)]+[('s.xml', SCORE)]),
    archive([('META-INF/container.xml', b'<container><rootfiles><rootfile full-path="META-INF/container.xml"/></rootfiles></container>')])])
def test_hostile_archives_are_refused_with_one_error_type(data):
    with pytest.raises(ValueError):
        mxl.read_mxl(data)


def test_scan_review_and_ownership_through_the_api(env):  # noqa: F811
    import cv2
    native()
    c, _, _ = env
    a, b = new_learner(c, 'A'), new_learner(c, 'B')
    base = '/api/atelier/'+a
    ok, png = cv2.imencode('.png', page(HEADER+BAR))
    token = c.post(base+'/scan', content=png.tobytes()).json()['token']
    for _ in range(120):
        job = c.get(f'{base}/jobs/{token}').json()
        if job['state'] not in ('queued', 'working'):
            break
        time.sleep(.25)
    assert job['state'] == 'ready', job
    reading = job['result']['reading']
    assert reading['status'] == {'complete': 3} and len(reading['parts'][0]['measures'][0]['corners']) == 4
    body = dict(beats=3, unit=4, bpm=90, confirmed=False, title='Relue', parts=[dict(
        clef=reading['parts'][0]['clef'], fifths=reading['parts'][0]['fifths'], measures=[m['text'] for m in reading['parts'][0]['measures']])])
    url = f'{base}/jobs/{token}/review'
    assert c.post(url, json=body).status_code == 422                                     # not confirmed
    body['confirmed'] = True
    assert c.post(f'/api/atelier/{b}/jobs/{token}/review', json=body).status_code == 404   # another profile
    done = c.post(url, json=body)
    assert done.status_code == 200 and done.json()['notes'] == 6
    assert base64.b64decode(done.json()['midi'])[:4] == b'MThd'
    # The export is accepted by the practice and coordination reader.
    parts = c.post('/api/coordination/reference', json=dict(reference_name='relue.musicxml', reference_b64=base64.b64encode(done.json()['xml'].encode()).decode()))
    assert parts.status_code == 200 and parts.json()['parts'][0]['notes'] == 6
    assert c.get(base+'/history').json() == []                                            # reading never enters the history
    assert c.post(f'{base}/jobs/{token}/archive').status_code == 422
    assert c.delete(f'{base}/jobs/{token}').status_code == 200


def test_unreadable_page_says_what_to_do(env):  # noqa: F811
    import cv2
    c, _, _ = env
    base = '/api/atelier/'+new_learner(c, 'A')
    ok, png = cv2.imencode('.png', np.full((400, 400), 255, np.uint8))
    token = c.post(base+'/scan', content=png.tobytes()).json()['token']
    for _ in range(80):
        job = c.get(f'{base}/jobs/{token}').json()
        if job['state'] not in ('queued', 'working'):
            break
        time.sleep(.25)
    assert job['state'] == 'failed' and 'lignes de musique' in job['message']


TWO = [('head_half', 220, 7, 'up'), ('head_black', 220, 2, 'down'), ('head_black', 320, 1, 'down'), ('head_black', 420, 6, 'up'), ('head_black', 420, 3, 'down'), ('bar', 520)]


@pytest.mark.parametrize('lean,fade', [(0, 1), (1, .8)])
def test_two_voices_are_told_apart_by_their_stems(lean, fade):
    bar = read(page(HEADER+TWO+BAR[-2:], lean=lean, fade=fade))['parts'][0]['measures'][0]
    assert text.bar_text(bar['events']) == 'E5/2 D5/4 // G4/4 F4/4 A4/4'
    assert bar['status'] == 'complete' and bar['voices'] and bar['total'] == 3


def test_voices_that_disagree_go_to_review():
    bar = read(page(HEADER+[s for s in TWO if s[1] != 320]+BAR[-2:]))['parts'][0]['measures'][0]
    assert bar['voices'] and bar['status'] == 'to_review'


def test_one_head_with_two_stems_belongs_to_both_voices():
    bar = read(page(HEADER+[('head_black', 220, 4, 'up'), ('head_black', 220, 4, 'down')]+[s for s in TWO if s[1] > 220 and s[0] != 'bar']
                    + [('head_black', 320, 6, 'up'), ('bar', 520)]+BAR[-2:]))['parts'][0]['measures'][0]
    assert text.bar_text(bar['events']) == 'B4/4 D5/4 D5/4 // B4/4 F4/4 A4/4'


def test_two_voices_round_trip_and_refuse_unequal_lengths():
    music, xml, midi = native()
    part = [dict(clef=('G', 2, 0), fifths=0, measures=['E5/2 D5/4 // G4/4 F4/4 A4/4', 'C5/2.'])]
    out = text.compose(music, xml, midi, 'x', part, 3, 4)
    assert out['notes'] == 6 and out['xml'].count('<voice>2</voice>') == 3
    for bad in ('E5/2 D5/4 // G4/4', 'E5/2. //', 'C5/2. // C4/2. // C3/2.'):
        with pytest.raises(ValueError):
            text.compose(music, xml, midi, 'x', [dict(part[0], measures=[bad])], 3, 4)


@pytest.mark.parametrize('turn', [None, 'ROTATE_90', 'ROTATE_180', 'ROTATE_270'])
def test_a_photo_is_turned_upright_and_a_right_one_is_left_alone(turn):
    from pathlib import Path
    from PIL import Image
    from axis7.atelier import optical, optical_reader
    page = Image.open(Path(__file__).resolve().parents[1]/'web/assets/omr/exemple.jpg').convert('RGB')
    back = {None: None, 'ROTATE_90': 'ROTATE_270', 'ROTATE_180': 'ROTATE_180', 'ROTATE_270': 'ROTATE_90'}[turn]
    given = page if turn is None else page.transpose(getattr(Image.Transpose, turn))
    image, prepared, evidence, done = optical.set_upright(given, optical_reader)
    assert done == back and image.size == page.size and prepared[1] and evidence >= optical.CLEAR_CLEF
