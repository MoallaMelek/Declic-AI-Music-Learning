"""The keyboard and the neck are found without a click. Drawn pictures here: nothing private, nothing learned."""
import cv2
import numpy as np
import pytest

from axis7.atelier import fretboard, keyboard

IN_OCTAVE = {1: .905, 3: 2.095, 6: 3.85, 8: 5., 10: 6.15}


def draw_keys(first=21, count=88, white=20, tall=130):
    """A keyboard from above, and the corners a full one would have, in shares of the picture."""
    naturals = [m for m in range(first, first+count) if m % 12 not in IN_OCTAVE]
    start = [m for m in range(21, 109) if m % 12 not in IN_OCTAVE].index(naturals[0])
    picture = np.full((420, len(naturals)*white+200, 3), 120, np.uint8)
    picture[80:140] = 25
    x0, y0 = 100, 140
    picture[y0:y0+tall, x0:x0+len(naturals)*white] = 235
    for i in range(len(naturals)+1):
        cv2.line(picture, (x0+i*white, y0), (x0+i*white, y0+tall), (150,)*3, 1)
    for m in range(first, first+count):
        if m % 12 in IN_OCTAVE:
            u = ((m-24)//12)*7+2+IN_OCTAVE[m % 12]-start
            cv2.rectangle(picture, (int(x0+(u-.29)*white), y0), (int(x0+(u+.29)*white), y0+int(.64*tall)), (30,)*3, -1)
    h, w = picture.shape[:2]
    left, right = x0-start*white, x0+(52-start)*white
    return picture, np.array([[left, y0], [right, y0], [right, y0+tall], [left, y0+tall]])/[w, h]


def tilt(picture, corners, angle):
    h, w = picture.shape[:2]
    M = cv2.getRotationMatrix2D((w/2, h/2), angle, .92)
    seen = cv2.warpAffine(picture, M, (w, h), borderValue=(90, 90, 90))
    return seen, (np.c_[corners*[w, h], np.ones(4)] @ M.T)/[w, h]


def close(found, corners, width=52):
    """Largest gap between two readings of the same keyboard, in white keys, where the keys are."""
    H = cv2.getPerspectiveTransform(np.float32(corners), np.float32([[0, 0], [52, 0], [52, 1], [0, 1]]))
    return np.abs(cv2.perspectiveTransform(np.float32([found]), H)[0]-[[0, 0], [52, 0], [52, 1], [0, 1]]).max(0)


@pytest.mark.parametrize('angle', [0, 7, -7, 180])
def test_a_full_keyboard_is_found_at_the_right_place(angle):
    picture, corners = tilt(*draw_keys(), angle)
    found = keyboard.find(picture)
    assert found and found['certain'] and found['keys'] == 36
    along, across = close(next(iter(found['octaves'].values())), corners)
    assert along < .45 and across < .12


@pytest.mark.parametrize('first,count', [(36, 61), (48, 37)])
def test_a_small_keyboard_leaves_the_octave_to_the_notes(first, count):
    picture, corners = draw_keys(first, count)
    found = keyboard.find(picture)
    assert found and not found['certain']
    assert min(close(c, corners)[0] for c in found['octaves'].values()) < .6


def test_the_heard_notes_choose_the_octave():
    pytest.importorskip('torch')
    from axis7.atelier.vision import octave
    picture, corners = draw_keys(36, 61)
    found = keyboard.find(picture)
    H = cv2.getPerspectiveTransform(np.float32([[0, 0], [52, 0], [52, 1], [0, 1]]), np.float32(corners))
    notes = [dict(pitch=p, start=i*.5) for i, p in enumerate((60, 62, 64, 65, 67))]
    places = {60: 23.5, 62: 24.5, 64: 25.5, 65: 26.5, 67: 27.5}
    tips = [[cv2.perspectiveTransform(np.float32([[[places[n['pitch']], .8]]]), H)[0, 0]] for n in notes]
    chosen = octave(found['octaves'], notes, np.array([n['start'] for n in notes]), tips)
    assert close(chosen, corners)[0] < .6


def draw_neck(angle=-6, dots=True, flip=False):
    """A dark neck from the nut (right) to fret 20, with the usual dots. Returns nut and twelfth fret, low string on top."""
    w, h = 1280, 720
    picture = np.full((h, w, 3), 35, np.uint8)
    nut, scale, y, half = 1180, 1180, 340, 34
    x = lambda n: nut-scale*(1-2**(-n/12))
    cv2.rectangle(picture, (int(x(20)), y-half), (nut, y+half), (70, 60, 55), -1)
    for n in range(21):
        cv2.line(picture, (round(x(n)), y-half), (round(x(n)), y+half), (215,)*3, 3)
    for i in range(6):
        v = round(y-half+(.07+.86*i/5)*2*half)
        cv2.line(picture, (int(x(20))-200, v), (nut+60, v), (150,)*3, 1)
    if dots:
        for n in (3, 5, 7, 9, 15, 17, 19):
            cv2.circle(picture, (round((x(n)+x(n-1))/2), y), 5, (240,)*3, -1)
        for v in (-.5, .5):
            cv2.circle(picture, (round((x(12)+x(11))/2), round(y+v*half)), 5, (240,)*3, -1)
    e = .86*half
    points = np.array([[x(0), y-e], [x(0), y+e], [x(12), y-e], [x(12), y+e]])
    M = cv2.getRotationMatrix2D((w/2, h/2), angle, .95)
    picture = cv2.warpAffine(picture, M, (w, h), borderValue=(35, 35, 35))
    points = np.c_[points, np.ones(4)] @ M.T
    if flip:
        picture, points = np.ascontiguousarray(picture[:, ::-1]), np.c_[w-1-points[:, 0], points[:, 1]]
    return picture, points/[w, h]


@pytest.mark.parametrize('angle,flip', [(0, False), (-6, False), (14, False), (-6, True)])
def test_the_neck_is_found_with_the_right_fret_numbers(angle, flip):
    picture, points = draw_neck(angle, flip=flip)
    found = fretboard.find(picture)
    assert found and found['sure']
    gap = np.abs(np.vstack([found['nut'], found['twelfth']])-points)*[1280, 720]
    assert gap.max() < 9                                   # a third of the first fret space would be 20


def test_neither_is_invented_on_another_picture():
    rng = np.random.default_rng(0)
    noise = cv2.GaussianBlur(rng.integers(0, 255, (480, 854, 3), dtype=np.uint8), (0, 0), 3)
    stripes = np.zeros((480, 854, 3), np.uint8)
    stripes[:, ::20] = stripes[:, 1::20] = 220             # regular bars: neither the 2-3 rhythm nor the law of the frets
    for picture in (noise, stripes, np.full((480, 854, 3), 90, np.uint8)):
        assert keyboard.find(picture) is None
        assert fretboard.find(picture) is None
    assert keyboard.find(draw_neck()[0]) is None
    assert fretboard.find(draw_keys()[0]) is None


def test_a_video_may_come_without_any_point(monkeypatch, tmp_path):
    from axis7.atelier import worker
    steps = dict(worker.plan(dict(mode='piano', instrument='piano', points=[]), 15))
    assert 'look' in steps and 'look' not in dict(worker.plan(dict(mode='piano', instrument='piano', points=[[0, 0]]*4), 15))
    assert worker.Refusal('x', 'points').need == 'points' and worker.Refusal('x').need is None
