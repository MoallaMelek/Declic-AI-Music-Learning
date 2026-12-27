"""Council of models, personal advice, personal words: causal, bounded, and really different from one person to another."""
import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from axis7 import advice, council, learning, words
from axis7 import learning_catalog as cat

ROOT = Path(__file__).resolve().parents[1]
T0 = datetime(2026, 12, 1, 18, tzinfo=timezone.utc)


def row(key, ok, **p):
    return dict(key=key, correct=ok, reseau=.6, second=None, formule=None) | p


def past(exercise, level, answers, start=0):
    return [dict(id=f'{exercise}{start+i}', session='s', exercise=exercise, level=level, skill=cat.EXERCISE_BY_ID[exercise]['skill'], correct=bool(a), answered_at=(T0+timedelta(minutes=start+i)).isoformat(),
                 created_at=(T0+timedelta(minutes=start+i, seconds=-20)).isoformat(), cents=None, served=None, prediction={'status': 'abstained'}, response_ms=4000, result=None) for i, a in enumerate(answers)]


def test_the_council_is_causal_and_stays_between_its_voices():
    rows = [row(('a', 1), i % 3 > 0, second=.7, formule=.3+.05*(i % 5)) for i in range(40)]
    council.replay(rows)
    other = [dict(r) for r in rows]
    for r in other[25:]:
        r['correct'] = not r['correct']
    council.replay(other)
    assert [r['conseil'] for r in rows[:26]] == [r['conseil'] for r in other[:26]]      # the future never leaks
    for r in rows:
        said = [r[v] for v in council.VOICES if r[v] is not None]
        assert min(said)-1e-9 <= r['conseil'] <= max(said)+1e-9 and sum(r['poids'].values()) == pytest.approx(1)


def test_a_voice_that_sees_right_gains_weight_and_a_silent_one_loses_nothing():
    c = council.Council()
    for _ in range(10):
        c.hear(dict(reseau=.9, second=None, formule=.1, repere=.5), True)
    assert c.w['reseau'] > .6 > c.w['repere'] > c.w['formule'] and .2 < c.w['second'] < .3
    assert sum(c.w.values()) == pytest.approx(1)
    assert c.say(dict(reseau=None, second=None, formule=None, repere=None)) == (None, {})


def test_the_anchor_brings_an_overconfident_network_back_to_earth():
    assert council.anchored(.76, []) == .76
    assert council.anchored(.76, [False]*10) == pytest.approx(.38)
    assert council.anchored(None, [True]) is None


def test_published_results_follow_the_protocol_and_pass_its_rule():
    protocol = (ROOT/'docs/PROTOCOLE-CONSEIL.md').read_text(encoding='utf-8')
    assert 'K = 10' in protocol and '0,02' in protocol and council.K == 10 and council.SHARE == .02
    for name in ('vrai-eleve', 'simulateur-A', 'simulateur-B'):
        d = json.loads((ROOT/f'artifacts/conseil/{name}.json').read_text(encoding='utf-8'))
        assert (d['version'], d['K'], d['share']) == (council.VERSION, council.K, council.SHARE)
        v = d['conseil_vs']['reseau']
        assert v['a'] < v['b'] and v['low'] > 0


def take(delay, spread=0):
    return dict(id='coord-x', at=(T0+timedelta(days=2)).isoformat(), name='Test', instrument='violon', piece='Air', relative=None,
                notes=[dict(expected_s=round(.5*i, 3), midi=60+(i % 3), offset_ms=delay+spread*(-1)**i, measure=str(1+i//4)) for i in range(32)])


def best(delay, history):
    return advice.study(take(delay), 'x' if history else None, 'Test', history, [])


def test_advice_depends_on_the_history():
    weak = past('pulsation', 1, [0, 1, 0, 0, 1, 0, 0, 1, 0, 0])
    strong = past('pulsation', 1, [1]*10)+past('lecture', 1, [0]*8, 20)
    a, b = best(150, weak), best(150, strong)
    assert a['choice']['exercise'] == 'pulsation' and b['choice']['exercise'] == 'lecture'
    assert 'attendu' == a['words']['mood'] and '3 bonnes réponses sur tes 10 dernières' in a['words']['link']


def test_advice_depends_on_the_delay():
    history = past('pulsation', 1, [1]*10)+past('lecture', 1, [0, 1, 0, 0, 1, 0, 0, 0], 20)+past('rythmes', 1, [1]*10, 40)
    late, early = best(180, history), best(-180, history)
    assert late['faults'] == ['retard', 'regularite'][:len(late['faults'])] and early['faults'][0] == 'avance'
    assert late['choice']['exercise'] != early['choice']['exercise']
    assert '0,18 seconde' in late['words']['fact'] and '0,18 seconde' in early['words']['fact']
    small, big = best(60, history), best(240, history)
    assert big['choice']['marks']['jeu'] > small['choice']['marks']['jeu']


def test_total_is_the_written_rule():
    got = best(150, past('pulsation', 1, [1, 0]*6))
    for c in [got['choice'], *got['others']]:
        assert c['total'] == pytest.approx(sum(advice.WEIGHTS[k]*v for k, v in c['marks'].items()), abs=1e-3)
    assert sum(advice.WEIGHTS.values()) == pytest.approx(1) and got['choice']['total'] >= got['others'][0]['total']


def test_without_a_profile_nothing_personal_is_said():
    got = best(150, [])
    assert not got['personal'] and 'Je ne connais pas ton parcours' in got['words']['link']


def test_words_state_only_facts():
    now = T0+timedelta(days=1)
    say = lambda correct, answers, **k: words.after_answer('i', 'Youssef', 'intervalles', 2, correct, k.get('error'), k.get('ms'), past('intervalles', 2, answers), now)
    assert say(True, [1, 0]) is None
    assert '3 erreurs' in say(True, [1, 0, 0, 0])['text'] or '3 essais' in say(True, [1, 0, 0, 0])['text']
    assert say(False, [1, 1, 0], ms=300) is None                                        # a click is not an answer to comment on
    h = past('intervalles', 2, [0, 0])
    for x in h:
        x['result'] = {'error_key': 'Quinte juste pris pour Quarte juste'}
    got = words.after_answer('i', 'Youssef', 'intervalles', 2, False, 'Quinte juste pris pour Quarte juste', 4000, h, now)
    assert got['kind'] == 'confusion' and '3' in got['text'] and 'quinte juste' in got['text'] and 'quarte juste' in got['text']
    assert words.after_answer('i', 'Youssef', 'intervalles', 2, False, 'Quinte juste pris pour Quarte juste', 4000, h, now, ['confusion']) is None
    assert words.today('Youssef', [], now) == []


def test_titles_are_those_of_the_interface():
    js = (ROOT/'web/ds/app.js').read_text(encoding='utf-8')
    block = js[js.index('const TITLES = {'):js.index('const titleOf')]
    found = {k or q: v for q, k, v in re.findall(r"(?:'([\w-]+)'|(\w+)): '([^']+)'", block)}
    assert found == words.TITLES
