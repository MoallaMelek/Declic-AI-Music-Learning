"""The two small computations a learner's result rests on in the browser, run with the page's own code."""
import json, shutil, subprocess
import pytest
from axis7.data import ROOT

pytestmark = pytest.mark.skipif(shutil.which('node') is None, reason='Node.js is not installed')


def run(file, name, call):
    source = (ROOT/'web/ds'/file).read_text(encoding='utf8')
    start = source.index(f'  function {name}(')
    body = source[start:source.index('\n  }\n', start)+4]
    out = subprocess.run(['node', '-e', f'{body}\nconsole.log(JSON.stringify({call}))'], capture_output=True, text=True, encoding='utf8', timeout=30)
    assert out.returncode == 0, out.stderr
    return json.loads(out.stdout)


def steady(offsets):
    return run('timing.js', 'steady', f'steady({json.dumps([dict(midi=60, offset_ms=o) for o in offsets])}, 80)')


def test_a_tempo_that_breathes_is_not_a_wrong_note():
    slow = [-200+8*i for i in range(50)]                       # starts 200 ms early, ends 200 ms late, always even
    r = steady(slow)
    assert sum(abs(o) <= 80 for o in slow) < 25 and r['ok'] == 50
    assert r['range'] > 300 and r['end'] > r['start']


def test_a_single_misplaced_note_is_still_found():
    r = steady([0]*12+[190]+[0]*12)
    assert r['ok'] == 24 and round(r['list'][12]['offset_ms']) == 190 and r['range'] <= 120
    scattered = [((-1)**i)*150 for i in range(30)]
    assert steady(scattered)['ok'] < 10                       # nervous playing is not forgiven


def single(notes):
    return run('notes.js', 'single', f'single({json.dumps(notes)})')


def note(start, pitch, length=.4, onset=.97):
    return dict(start=start, end=start+length, pitch=pitch, onset=onset)


def test_resonances_are_removed_from_a_melody_and_nothing_is_added():
    tune = [note(i*.5, p) for i, p in enumerate((60, 60, 67, 67, 69, 69, 67))]
    ghosts = [note(.51, 72, .06, .7), note(1.7, 31, .06, .6), note(2.0, 81, .1, .7)]
    r = single(sorted(tune+ghosts, key=lambda n: n['start']))
    assert [n['pitch'] for n in r['notes']] == [60, 60, 67, 67, 69, 69, 67] and r['likely']


def test_chords_keep_the_complete_list_by_default():
    chords = [note(i*.5, p) for i in range(8) for p in (60, 64, 67)]
    assert single(chords)['likely'] is False
