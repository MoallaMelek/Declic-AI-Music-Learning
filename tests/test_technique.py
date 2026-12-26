"""The written fingering rules: standard fingerings pass, beginner mistakes are named with another finger to take."""
import json
import threading

import numpy as np
import pytest

from axis7.atelier import api, technique, vision
from test_learning import env, new_learner  # noqa: F401


def play(line, hand='R', step=.25, detector=.95):
    """line: [(pitch, finger)], or lists of pairs for a chord."""
    out = []
    for i, group in enumerate(line):
        for pitch, finger in group if isinstance(group, list) else [group]:
            out.append(dict(pitch=pitch, finger=f'{hand}{finger}', detector=detector, start=i*step, end=(i+1)*step))
    return out


C_UP = [60, 62, 64, 65, 67, 69, 71, 72]


@pytest.mark.parametrize('hand,fingers', [('R', [1, 2, 3, 1, 2, 3, 4, 5]), ('L', [5, 4, 3, 2, 1, 3, 2, 1])])
def test_the_standard_c_major_scale_is_sound_both_ways(hand, fingers):
    for line in (list(zip(C_UP, fingers)), list(zip(C_UP, fingers))[::-1]):
        notes = play(line, hand)
        assert technique.piano(notes) == dict(judged=8, sound=8, change=0, other=0)


def test_ordinary_chords_are_sound():
    notes = play([[(60, 1), (64, 3), (67, 5)], [(59, 1), (62, 2), (67, 5)], [(60, 1), (72, 5)]])
    assert technique.piano(notes)['change'] == 0


@pytest.mark.parametrize('line,rule', [([(60, 2), (62, 2), (64, 3)], 'same'), ([(60, 1), (62, 2), (64, 4), (65, 3), (67, 5)], 'crossed'),
                                       ([(65, 3), (67, 5), (69, 1), (71, 2)], 'thumb_five')])
def test_a_beginner_mistake_names_the_note_and_another_finger(line, rule):
    notes = play(line)
    technique.piano(notes)
    told = [n for n in notes if 'rule' in n]
    assert [n['rule'] for n in told] == [rule]
    assert told[0]['better'] != told[0]['finger']
    # Taking the advice, with the short passage shown, leaves nothing to correct.
    fixed = [(n['pitch'], int(n['finger'][1])) for n in notes]
    at = [p for p, _ in fixed].index(told[0]['try'][0][0])
    fixed[at:at+len(told[0]['try'])] = [tuple(x) for x in told[0]['try']]
    again = play(fixed)
    assert technique.piano(again)['change'] == 0


def test_nothing_is_said_about_a_finger_the_camera_did_not_see_well():
    notes = play([(60, 2), (62, 2), (64, 2)], detector=.6)
    assert technique.piano(notes) == dict(judged=0, sound=0, change=0, other=0)


def test_a_repeated_note_or_a_detached_leap_is_not_a_mistake():
    assert technique.piano(play([(60, 3), (60, 3), (60, 3)]))['change'] == 0
    assert technique.piano(play([(48, 2), (60, 2)]))['change'] == 0


def test_the_network_alone_never_says_wrong():
    notes = play([(60, 1), (62, 2), (64, 3)])
    notes[1].update(usual=[.02, .1, .8, .05, .03], verdict='review_recommended')
    assert technique.piano(notes) == dict(judged=3, sound=3, change=0, other=1)
    assert notes[1]['usual_fingers'] == ['R3']


AM = dict(tab=[-1, 0, 2, 2, 1, 0], fingers=[{(2, 2): 2, (3, 2): 3, (4, 1): 1}])
EM = dict(tab=[0, 2, 2, 0, 0, 0], fingers=[{(1, 2): 2, (2, 2): 3}])
TABLE = {'Am': AM, 'Em': EM, **technique.MORE_CHORDS}


def held(*cells):
    return [dict(finger=f, string=s, fret=k) for f, s, k in cells]


def one(*cells, start=0, end=2):
    return dict(shape=held(*cells), start=start, end=end)


F = ((1, 4, 5), (2, 3, 6), (3, 2, 7))          # Fmaj7 with a capo on the fourth fret


def test_guitar_suggests_a_chord_but_the_verdict_belongs_to_the_chosen_one():
    at = [one(*F)]
    out = technique.guitar(at, TABLE)
    assert out['looks'] == at[0]['looks'] == 'Fmaj7'
    assert 'verdict' not in at[0] and set(out['judge']) == set(TABLE)
    assert (out['judge']['Fmaj7']['shift'], out['judge']['Fmaj7']['overall']) == (4, 'right')
    assert out['judge']['Am']['overall'] == 'wrong'


def test_guitar_says_which_finger_to_move_and_where():
    got = technique.judge([one((1, 4, 1), (2, 2, 2), (3, 3, 3))], AM)['at'][0]
    row = next(r for r in got['rows'] if r['state'] == 'move')
    assert got['verdict'] == 'wrong'
    assert (row['finger'], row['at'], (row['string'], row['fret'])) == (3, [3, 3], (3, 2))


def test_a_hidden_finger_or_one_near_an_open_string_is_unsure_never_wrong():
    hidden = technique.judge([one((1, 4, 1), (2, 2, 2))], AM)['at'][0]
    assert (hidden['verdict'], hidden['right']) == ('unsure', 2)
    near = technique.judge([one((1, 4, 1), (2, 2, 2), (3, 3, 2), (4, 5, 3))], AM)['at'][0]
    assert (near['verdict'], near['right'], [d['finger'] for d in near['touch']]) == ('unsure', 3, [4])


def test_the_overall_verdict_follows_the_delivered_rule():
    assert technique.overall(['right', 'unsure']) == 'right'
    assert technique.overall(['right', 'right', 'wrong']) == 'wrong'
    assert technique.overall(['right', 'unsure', 'unsure']) == 'unsure'
    assert technique.overall([]) == 'unsure'


def test_guitar_does_not_guess():
    out = technique.guitar([one((1, 0, 3))], TABLE)
    assert out['looks'] is None


def test_the_corrected_neck_keeps_the_four_points_and_goes_both_ways():
    pts = dict(nut_low=[900, 100], nut_high=[900, 136], ref_low=[300, 95.5], ref_high=[300, 140.5])
    board = vision.neck(type('Board', (), dict(ref_fret=12))(), {k: np.float32(v) for k, v in pts.items()})
    assert board.to_uv(list(pts.values())) == pytest.approx(np.array([[0, 0], [0, 1], [.5, 0], [.5, 1]]), abs=1e-3)
    uv = [[.1, .2], [.3, .9], [.45, .5]]
    assert board.to_uv(board.to_img(uv)) == pytest.approx(np.array(uv), abs=1e-3)


def test_saved_analysis_keeps_the_verdict_but_no_landmarks(env):
    who = new_learner(env[0])
    api.jobs['t'*16] = dict(id='t'*16, learner=who, state='ready', cancel=threading.Event(), created_at='2026-12-26T21:00:00+00:00', title='Mains',
                            result=dict(mode='piano', source_sha256='0'*64, piano=dict(overlay=[[0, []]], technique=dict(judged=1)), guitar=dict(overlay=[1], chord='observe', judge=dict(C=1, Am=2))))
    try:
        api.archive(who, 't'*16, 'Am')
    finally:
        api.jobs.pop('t'*16)
    from axis7 import learning
    with learning.connect() as db:
        saved = json.loads(db.execute('SELECT report FROM atelier WHERE id=?', ('t'*16,)).fetchone()[0])
    assert saved['piano'] == dict(technique=dict(judged=1)) and saved['guitar'] == dict(chord='Am', judge=dict(Am=2))
