"""The Prédiction page shows the delivered network's own numbers, reads only, and never lets the future leak into the past."""
import json
from datetime import timedelta

import pytest

from axis7 import learning, prevision, server, surface
from axis7 import learning_catalog as cat
from axis7 import multimodal_predictor as mmp
from axis7.data import ROOT
from test_learning import env, new_learner, play  # noqa: F401

pytestmark = pytest.mark.skipif(mmp.load()['status'] != 'ready', reason='MultimodalGRU absent')


def practised(env, n=12):
    client, _, db = env
    who = new_learner(client)
    s = client.post(f'/api/learn/learners/{who}/sessions', json={'kind': 'ciblee', 'exercise': 'hauteur-comparaison', 'level': 1}).json()['session']
    play(client, db, s['id'], correct=lambda i, item: i % 3 != 0, limit=n)
    return client, who, db


def rows(db):
    import sqlite3
    with sqlite3.connect(db) as c:
        names = [r[0] for r in c.execute("SELECT name FROM sqlite_master WHERE type='table'")]
        return {n: c.execute(f'SELECT count(*) FROM "{n}"').fetchone()[0] for n in names}


def test_the_fast_pass_gives_the_networks_own_probabilities(env):
    client, who, _ = practised(env)
    history, analyses = prevision._state_of(who)
    assert len(history) >= 8
    at = learning._now()
    targets = [(ex, lv['level']) for ex in cat.EXERCISES for lv in ex['levels']]
    fast, _ = prevision.chances(history, targets, analyses, at)
    for (ex, lv), p in list(zip(targets, fast))[::5]:
        assert p == pytest.approx(mmp.estimate(history, prevision._target(ex, lv, at), analyses)['p'], abs=1e-6)


def test_the_page_reads_and_writes_nothing(env):
    client, who, db = practised(env)
    before = rows(db)
    d = client.get(f'/api/learn/learners/{who}/prevision').json()
    assert len(d['grid']) == 52 and all(0 < g['p'] < 1 for g in d['grid'])
    assert client.get(f'/api/learn/learners/{who}/prevision/et-si?exercise=intervalles&level=1&suite=1101&jours=3').status_code == 200
    assert client.get(f'/api/learn/learners/{who}/prevision/regards?exercise=intervalles&level=1').status_code == 200
    assert client.get(f'/api/learn/learners/{who}/bilans').json() == []
    assert rows(db) == before


def test_imagined_answers_go_through_the_real_network(env):
    client, who, _ = practised(env)
    got = client.get(f'/api/learn/learners/{who}/prevision/et-si?exercise=echo&level=1&suite=111').json()
    assert len(got['network']) == len(got['formula']) == 4
    assert got['network'][-1] > got['network'][0]
    history, analyses = prevision._state_of(who)
    start = learning._now()
    ex = cat.EXERCISE_BY_ID['echo']
    dream = [dict(exercise='echo', level=1, skill=ex['skill'], correct=True, answered_at=(start+timedelta(minutes=i)).isoformat(), created_at=(start+timedelta(minutes=i)).isoformat(), served=None) for i in range(3)]
    want = mmp.estimate([*history, *dream], prevision._target(ex, 1, start+timedelta(minutes=3)), analyses)['p']
    assert got['network'][-1] == pytest.approx(want, abs=2e-3)


def test_the_replay_never_sees_what_comes_next(env):
    client, who, _ = practised(env)
    history, analyses = prevision._state_of(who)
    replay = lambda h: prevision.replay(h, prevision.council.voices(h, analyses)[0])['last']
    whole, part = replay(history), replay(history[:6])
    assert [d['p'] for d in whole[:6]] == pytest.approx([d['p'] for d in part], abs=1e-4)
    turned = [dict(h, correct=not h['correct']) if i == 5 else h for i, h in enumerate(history)]
    assert replay(turned)[5]['p'] == whole[5]['p'] and replay(turned)[5]['network'] == whole[5]['network']


def test_a_new_learner_gets_an_honest_answer(env):
    client = env[0]
    who = new_learner(client, 'Nouveau')
    d = client.get(f'/api/learn/learners/{who}/prevision').json()
    assert d['replay'] is None and d['heard']['answers'] == 0 and all(g['formula'] is None for g in d['grid'])


def test_wrong_requests_are_refused(env):
    client = env[0]
    who = new_learner(client)
    base = f'/api/learn/learners/{who}/prevision'
    assert client.get(f'{base}/et-si?exercise=inconnu&level=1').status_code == 404
    assert client.get(f'{base}/et-si?exercise=echo&level=1&suite=12').status_code == 422
    assert client.get('/api/learn/learners/personne/prevision').status_code == 404


def test_the_team_is_listed_with_its_real_state(env):
    team = env[0].get('/api/learn/equipe').json()
    assert len({t['id'] for t in team}) == len(team) == 10 and all(isinstance(t['ready'], bool) for t in team)
    for t in team:
        assert t['href'] is None or surface.allowed(t['href'].split('?')[0])


def test_the_chance_is_shown_in_lessons_but_never_in_a_measurement():
    s = (ROOT/'web/ds/pages/session.js').read_text(encoding='utf8')
    assert 'const chance = assessment ? {node: null, shown: () => false} : DS.foresee.before(item.primary)' in s
    assert 'estimate_shown: Boolean(chance.shown())' in s
    assert 'DS.foresee.cross(a.fusion' in (ROOT/'web/ds/pages/coordination.js').read_text(encoding='utf8')


def test_the_bet_of_a_lesson_uses_what_was_stored_before_each_answer(env):
    client, who, db = practised(env, None)
    import sqlite3
    with sqlite3.connect(db) as c:
        sid = c.execute('SELECT id FROM sessions WHERE learner=?', (who,)).fetchone()[0]
        stored = c.execute("SELECT sum(m.p), count(*), sum(i.correct) FROM council_predictions m JOIN items i ON i.id=m.item_id WHERE i.session=?", (sid,)).fetchone()
    b = client.get(f'/api/learn/sessions/{sid}/pari').json()
    assert b == dict(n=stored[1], expected=round(stored[0], 2), got=stored[2])
    assert client.get('/api/learn/sessions/absente/pari').status_code == 404
