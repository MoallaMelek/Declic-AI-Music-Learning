"""The waiting bar follows real work: it only moves when something is done, never backwards, and 100 belongs to the result."""
import json
import re
import subprocess
import sys
import time
from pathlib import Path

import pytest

from axis7.atelier import meter, suivi, worker

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT/'web'


def test_the_bar_moves_with_the_work_and_never_backwards():
    seen = []
    bar = meter.Meter([('a', 1), ('b', 3)], seen.append)
    bar.start('a'); bar.at(.5); bar.at(.2); bar.start('b'); bar.at(.5); bar.start('a'); bar.at(1)
    assert seen == [12.5, 25., 62.5]
    bar.start('b'); bar.at(1); bar.at(7)
    assert bar.percent == 99.


def test_a_network_moves_the_bar_at_every_layer():
    torch = pytest.importorskip('torch')
    seen, net = [], torch.nn.Sequential(*[torch.nn.Linear(2, 2) for _ in range(4)])
    bar = meter.Meter([('net', 1)], seen.append)
    bar.start('net')
    with bar.layers(net, calls=2):
        net(torch.zeros(1, 2)); assert seen == [12.5, 25., 37.5, 50.]
        net(torch.zeros(1, 2))
    net(torch.zeros(1, 2))
    assert len(seen) == 8 and not any(m._forward_hooks for m in net)


@pytest.mark.parametrize('options', [dict(mode='guitar', instrument='guitare'), dict(mode='piano', instrument='piano'), dict(mode='posture', instrument='piano'),
                                     dict(mode='audio', instrument='violon', with_coordination=True), dict(mode='audio', instrument='piano', written=True),
                                     dict(mode='optical'), dict(mode='optical', detail=True), dict(mode='follow'), dict(mode='posture', instrument='piano', live=True)])
def test_every_section_has_its_steps(options, tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    steps = worker.plan(options, 10.)
    assert len({k for k, _ in steps}) == len(steps) and all(w >= 0 for _, w in steps)
    source = (ROOT/'axis7/atelier/worker.py').read_text(encoding='utf8')+''.join((ROOT/f'axis7/atelier/{n}.py').read_text(encoding='utf8') for n in ('vision', 'optical'))
    for name, _ in steps:
        assert re.search(rf"(start|step)\('{name}'\)", source), name


def test_a_single_request_can_be_followed_and_leaves_nothing_behind():
    token = 'a'*32
    with suivi.follow(token, [('x', 1)]):
        meter.current().start('x'); meter.current().at(.4)
        assert suivi.percent(token) == 40.
    assert suivi.percent(token) is None and meter.current().percent == 0
    with suivi.follow('../../etc', [('x', 1)]):
        meter.current().at(1)
    assert not suivi._running


def test_a_worker_asked_before_it_is_ready_still_shows_where_it_is(tmp_path):
    """The learner is quicker than the libraries: the folder arrives while they load."""
    import shutil
    shutil.copy(WEB/'assets/omr/exemple.jpg', tmp_path/'clip')
    (tmp_path/'options.json').write_text(json.dumps(dict(mode='optical')))
    proc = subprocess.Popen([sys.executable, '-I', '-B', '-X', 'utf8', str(ROOT/'axis7/atelier/worker.py'), '--wait'], cwd=ROOT, stdin=subprocess.PIPE)
    proc.stdin.write((json.dumps(str(tmp_path))+'\n').encode()); proc.stdin.close()
    values, end = [], time.monotonic()+90
    while proc.poll() is None and time.monotonic() < end:
        try:
            values.append(json.loads((tmp_path/'progress.json').read_text()).get('percent', 0))
        except (OSError, ValueError):
            pass
        time.sleep(.02)
    assert proc.wait(5) == 0 and (tmp_path/'result.json').exists()
    assert values == sorted(values) and len(set(values)) > 3


def test_a_worker_nobody_needs_leaves(tmp_path):
    proc = subprocess.Popen([sys.executable, '-I', '-B', '-X', 'utf8', str(ROOT/'axis7/atelier/worker.py'), '--wait'], cwd=ROOT, stdin=subprocess.PIPE)
    proc.stdin.close()
    assert proc.wait(90) == 0


def test_every_waiting_page_loads_the_bar_and_the_games():
    for page in ('atelier', 'coordination', 'ensemble', 'jouer'):
        html = (WEB/f'{page}.html').read_text(encoding='utf8')
        assert html.index('/web/ds/recorder.js') < html.index('/web/ds/games.js') < html.index('/web/ds/pages/')
    games = (WEB/'ds/games.js').read_text(encoding='utf8')
    names = re.findall(r"\{id: '(\w+)', name:", games)
    assert len(names) == len(set(names)) >= 10
    for word in ('Piano', 'Guitare', 'Violon', 'Batterie'):
        assert f"rule: '{word}" in games
    # No bar that moves by itself is left in the workshop.
    for page in ('atelier', 'coordination', 'ensemble', 'play'):
        assert "h('progress'" not in (WEB/f'ds/pages/{page}.js').read_text(encoding='utf8').replace('"', "'")
