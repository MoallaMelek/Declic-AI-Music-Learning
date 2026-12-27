"""Whose profile is it, and did that person agree: checked by the server, never by the page alone."""
import importlib
import json

import pytest
from fastapi.testclient import TestClient

from test_learning import env, new_learner  # noqa: F401  (env is a fixture)
from axis7 import identity, learning, simulated


@pytest.fixture
def client(env):
    client, *_ = env if isinstance(env, tuple) else (env,)
    return client


def other(client):
    return TestClient(client.app)


def protect(client, who, code='4711'):
    assert client.post(f'/api/identite/{who}/code', json={'code': code}).status_code == 200


def test_a_protected_profile_opens_only_with_its_code(client):
    a = new_learner(client, 'A')
    assert other(client).get(f'/api/learn/learners/{a}/progress').status_code == 200       # no code: as before
    protect(client, a)
    assert client.get(f'/api/learn/learners/{a}/progress').status_code == 200              # still open where the code was made
    stranger = other(client)
    for path in (f'/api/learn/learners/{a}', f'/api/learn/learners/{a}/progress', f'/api/learn/learners/{a}/export', f'/api/coordination/learners/{a}/analyses', f'/api/identite/{a}/accords', f'/api/learn/learners/{a}/mots'):
        got = stranger.get(path)
        assert got.status_code == 423 and got.json()['detail']['code'] == 'profil_ferme', path
    assert stranger.delete(f'/api/learn/learners/{a}').status_code == 423
    assert stranger.post(f'/api/identite/{a}/code', json={'code': '0000'}).status_code == 423
    listed = next(l for l in stranger.get('/api/learn/learners').json()['learners'] if l['id'] == a)
    assert listed['protected'] and not listed['opened'] and listed['answers'] is None and listed['last_activity'] is None
    assert stranger.post(f'/api/identite/{a}/ouvrir', json={'code': '4711'}).status_code == 200
    assert stranger.get(f'/api/learn/learners/{a}/progress').status_code == 200
    stranger.post(f'/api/identite/{a}/fermer')
    assert stranger.get(f'/api/learn/learners/{a}/progress').status_code == 423


def test_sessions_of_a_protected_profile_are_closed_too(client):
    a = new_learner(client, 'A')
    sid = client.post(f'/api/learn/learners/{a}/sessions', json={'kind': 'ciblee', 'exercise': 'lecture', 'level': 1}).json()['session']['id']
    protect(client, a)
    assert other(client).get(f'/api/learn/sessions/{sid}').status_code == 423
    assert other(client).post(f'/api/learn/sessions/{sid}/next').status_code == 423


def test_guessing_is_stopped(client):
    a = new_learner(client, 'A')
    protect(client, a)
    stranger = other(client)
    codes = [stranger.post(f'/api/identite/{a}/ouvrir', json={'code': f'000{i}'}).status_code for i in range(5)]
    assert codes == [403]*4+[429]
    assert stranger.post(f'/api/identite/{a}/ouvrir', json={'code': '4711'}).status_code == 429     # even the right one waits


def test_the_code_is_never_stored_nor_sent(client):
    a = new_learner(client, 'A')
    protect(client, a, 'secret99')
    with learning.connect() as conn:
        stored = json.dumps([dict(r) for r in conn.execute('SELECT * FROM profile_access')])
    assert 'secret99' not in stored and 'secret99' not in client.get('/api/learn/learners').text


def test_agreement_needs_the_person_and_covers_one_group(client):
    host, guest = new_learner(client, 'Hôte'), new_learner(client, 'Invité')
    ask = lambda c, **k: c.post(f'/api/identite/{guest}/accord', json=dict(accept=True, host=host) | k)
    assert ask(client, code='4711').json()['detail']['code'] == 'sans_code'
    protect(client, guest)
    c = other(client)
    assert ask(c).json()['detail']['code'] == 'code'
    assert ask(c, code='0000').status_code == 403
    assert ask(c, code='4711', accept=False).json()['detail']['code'] == 'refus'
    deal = ask(c, code='4711').json()['accord']
    assert c.get(f'/api/learn/learners/{guest}/progress').status_code == 423                # agreeing does not open the profile
    with learning.connect() as conn:
        assert identity.agreed(conn, guest, host, deal)
        assert not identity.agreed(conn, guest, guest, deal) and not identity.agreed(conn, host, host, deal) and not identity.agreed(conn, guest, host, None)
    assert client.post(f'/api/identite/{guest}/accords/{deal}/retirer').status_code == 200
    with learning.connect() as conn:
        assert not identity.agreed(conn, guest, host, deal)


def test_a_group_cannot_use_a_history_without_agreement(client):
    host, guest = new_learner(client, 'Hôte'), new_learner(client, 'Invité')
    part = dict(instrument='violon', audio_b64='AAAA')
    body = dict(owner=host, piece='x', reference_name='x.mid', reference_b64='AAAA', confirmed=True,
                members=[dict(part, name='Hôte', part='P1', learner=host), dict(part, name='Invité', part='P2', learner=guest)])
    got = client.post('/api/ensemble/analyses', json=body)
    assert got.status_code == 403 and got.json()['detail']['code'] == 'accord'


def test_withdrawing_erases_what_came_from_the_history(client):
    host, guest = new_learner(client, 'Hôte'), new_learner(client, 'Invité')
    protect(client, guest)
    deal = client.post(f'/api/identite/{guest}/accord', json=dict(accept=True, host=host, code='4711')).json()['accord']
    from axis7 import ensemble_service as ens
    members = [dict(key='m1', name='Hôte', learner=host, accord=None, notes=[]), dict(key='m2', name='Invité', learner=guest, accord=deal, notes=[])]
    personal = lambda: dict(recommendation={'x': 1}, history_note='7 sur 10', history_answers=40, profile=True, conseil={'words': 'privé'}, focus={'code': 'retard'})
    with learning.connect(write=True) as conn:
        ens._ensure(conn)
        conn.execute('INSERT INTO ensemble_analyses VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)', ('ens-t', host, learning._iso(learning._now()), 'p', 2, 1, 's', '{}', json.dumps(members), '[]', '{}',
                     json.dumps(dict(conclusion={}, members=dict(m1=personal(), m2=personal()))), None, ens.SCHEMA))
    assert client.post(f'/api/identite/{guest}/accords/{deal}/retirer').json()['reports_cleaned'] == 1
    with learning.connect() as conn:
        r = conn.execute("SELECT * FROM ensemble_analyses WHERE id='ens-t'").fetchone()
    parts = json.loads(r['report'])['members']
    assert parts['m1']['conseil'] and not parts['m2']['conseil'] and not parts['m2']['history_note'] and 'privé' not in json.dumps(parts['m2'])
    assert json.loads(r['members'])[1]['learner'] is None


def test_simulated_profiles_are_added_once_labelled_and_protected(client):
    me = new_learner(client, 'Moi')
    assert simulated.pending() and simulated.install() == ['Ahmed', 'Molka', 'Youssef'] and simulated.install() == [] and not simulated.pending()
    found = {l['name']: l for l in other(client).get('/api/learn/learners').json()['learners']}
    assert set(found) == {'Moi', 'Ahmed', 'Molka', 'Youssef'} and not found['Moi']['simulated']
    for n in simulated.WHO:
        assert found[n]['simulated'] and found[n]['protected'] and not found[n]['opened'] and found[n]['answers'] > 300 and found[n]['demo_code']
    y = found['Youssef']['id']
    with learning.connect() as conn:
        assert conn.execute("SELECT COUNT(*) FROM items i JOIN council_predictions c ON c.item_id=i.id WHERE i.learner=? AND c.computed_at>=i.answered_at", (y,)).fetchone()[0] == 0
    c = other(client)
    c.post(f'/api/identite/{y}/ouvrir', json={'code': found['Youssef']['demo_code']})
    assert c.delete(f'/api/learn/learners/{y}').status_code == 200
    assert simulated.install() == [] and client.get(f'/api/learn/learners/{me}').status_code == 200


def test_an_exercise_meant_for_somebody_else_asks_who_will_do_it():
    """Played from Youssef's profile, Ahmed's exercise must not silently count for Youssef."""
    from axis7.data import ROOT
    people, page = ((ROOT/'web/ds'/n).read_text(encoding='utf-8') for n in ('people.js', 'pages/ensemble.js'))
    assert 'member ? e => handOver(e, member, c.choice.href)' in people and 'if (!await unlock(l)) return' in people
    assert 'DS.people.letter(c, {member: x})' in page and page.count('rec.href') == page.count('DS.people.handOver(e, x, rec.href)')+1
