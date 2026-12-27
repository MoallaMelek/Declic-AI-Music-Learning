"""Songs: what is heard must be true, what is wrong must be shown, and an unknown recording judges nobody."""
import io
import time
import wave

import numpy as np
import pytest
from fastapi.testclient import TestClient

from axis7.atelier import follow
from axis7.morceaux.library import SONGS

R = 22050


def play(notes, bpm=100, shift=0, lead=1., wrong={}, missing=(), stretch=1., noise=.002, seed=1):
    """A plucked harmonic tone per note: enough to test the logic, not a claim about real rooms."""
    rng = np.random.default_rng(seed)
    beat = 60/bpm
    x = np.zeros(int((lead+(notes[-1][0]+notes[-1][1]+2)*beat*stretch)*R))
    for i, (b, d, m) in enumerate(notes):
        if i in missing:
            continue
        f = 440*2**((wrong.get(i, m)+shift-69)/12)
        a, n = int((lead+b*beat*stretch)*R), int(max(.35, d*beat)*R)
        t = np.arange(n)/R
        tone = sum(np.sin(2*np.pi*f*k*t)*np.exp(-t*(2+k))/k**1.3 for k in range(1, 7) if f*k < 9000)
        fade = np.minimum(1, np.minimum(np.arange(n)/60, np.arange(n)[::-1]/400))
        x[a:a+n] += .2*(tone*fade)[:max(0, len(x)-a)]
    return (x+rng.normal(0, noise, len(x))).astype(np.float32)


@pytest.mark.parametrize('song', sorted(SONGS))
def test_library_is_well_formed(song):
    s = SONGS[song]
    beats = [n[0] for n in s['notes']]
    assert beats == sorted(set(beats)) and all(55 <= n[2] <= 84 and n[1] > 0 for n in s['notes'])
    # every bar is full, and a note crosses a bar line only when it is held for whole bars or into an upbeat
    end = beats[-1]+s['notes'][-1][1]
    assert end % s['meter'] == 0, end
    assert not [n for n in s['notes'] if n[0] % s['meter']+n[1] > s['meter'] and n[1] <= s['meter']]


@pytest.mark.parametrize('how', [dict(), dict(bpm=62, lead=9), dict(bpm=150, shift=2), dict(shift=-12), dict(noise=.02)])
def test_a_right_performance_is_fully_heard_whatever_its_start_speed_or_key(how):
    for song in ('twinkle', 'ode-joie', 'clair-de-lune'):
        notes = SONGS[song]['notes']
        got = follow.follow(play(notes, **how), R, notes)
        assert got['recognised'] and got['heard'] >= .95*got['total'], (song, how, got['heard'], got['total'])


def test_wrong_and_missing_notes_are_the_ones_shown():
    notes = SONGS['twinkle']['notes']
    got = follow.follow(play(notes, wrong={9: 61, 25: 70}, missing=(16,)), R, notes)
    assert got['recognised'] and got['heard'] >= 38
    marks = {m['i']: m['verdict'] for m in got['notes']}
    assert marks[9] != 'played' and marks[25] != 'played' and marks[16] != 'played'


def test_stopping_early_leaves_the_rest_unplayed_and_not_wrong():
    notes = SONGS['twinkle']['notes']
    got = follow.follow(play(notes[:21]), R, notes)
    assert got['recognised'] and got['heard'] >= 19
    assert {m['verdict'] for m in got['notes'][24:]} == {'unplayed'}


def test_noise_silence_and_another_song_judge_nobody():
    notes = SONGS['twinkle']['notes']
    rng = np.random.default_rng(0)
    for x in (rng.normal(0, .05, 20*R), np.zeros(20*R), play(SONGS['frere-jacques']['notes']), play(SONGS['clair-de-lune']['notes'])):
        got = follow.follow(np.float32(x), R, notes)
        assert not got['recognised'] and not got['notes'] and got['reason'] in ('silence', 'quiet', 'unknown')


@pytest.fixture
def client(tmp_path, monkeypatch):
    monkeypatch.setenv('DECLIC_LEARNING_DB', str(tmp_path/'l.sqlite'))
    monkeypatch.setenv('DECLIC_EVENTS_DB', str(tmp_path/'e.sqlite'))
    from axis7.server import app
    return TestClient(app, base_url='http://127.0.0.1')


def wav(x):
    out = io.BytesIO()
    with wave.open(out, 'wb') as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(R)
        w.writeframes((np.clip(x, -1, 1)*32767).astype('<i2').tobytes())
    return out.getvalue()


def wait(client, learner, token):
    for _ in range(600):
        got = client.get(f'/api/atelier/{learner}/jobs/{token}').json()
        if got['state'] in ('ready', 'failed'):
            return got
        time.sleep(.1)
    raise AssertionError('too slow')


def test_a_song_is_played_kept_exported_and_deleted_with_the_profile(client):
    me = client.post('/api/learn/learners', json={'name': 'Essai'}).json()['id']
    shelf = client.get(f'/api/morceaux/{me}').json()
    assert {s['id'] for s in shelf['songs']} == set(SONGS) and not shelf['recent']
    body = wav(play(SONGS['twinkle']['notes']))
    token = client.post(f'/api/morceaux/{me}/twinkle/ecoute', content=body).json()['token']
    got = wait(client, me, token)
    assert got['state'] == 'ready', got
    assert got['result']['recognised'] and got['result']['heard'] >= 40
    noise = client.post(f'/api/morceaux/{me}/twinkle/ecoute', content=wav(np.random.default_rng(0).normal(0, .05, 9*R))).json()['token']
    assert not wait(client, me, noise)['result']['recognised']
    first = [True]*41+[False]
    assert client.post(f'/api/morceaux/{me}/twinkle/apprentissage', json={'first_try': first, 'with': 'clavier'}).json()['heard'] == 41
    assert client.post(f'/api/morceaux/{me}/twinkle/apprentissage', json={'first_try': first[:9], 'with': 'clavier'}).status_code == 422
    shelf = client.get(f'/api/morceaux/{me}').json()
    assert len(shelf['recent']) == 2                       # the noise left no trace
    assert next(s for s in shelf['songs'] if s['id'] == 'twinkle')['best']['apprend'] == dict(heard=41, total=42, times=1)
    assert len(client.get(f'/api/learn/learners/{me}/export').json()['morceaux']['essais']) == 2
    other = client.post('/api/learn/learners', json={'name': 'Autre'}).json()['id']
    assert client.get(f'/api/atelier/{other}/jobs/{token}').status_code == 404
    assert not client.get(f'/api/morceaux/{other}').json()['recent']


MXL = '''<?xml version="1.0"?><score-partwise version="3.1"><part-list><score-part id="P1"><part-name>Piano</part-name></score-part></part-list><part id="P1">
<measure number="1"><attributes><divisions>1</divisions><key><fifths>0</fifths></key><time><beats>3</beats><beat-type>4</beat-type></time><staves>2</staves>
<clef number="1"><sign>G</sign><line>2</line></clef><clef number="2"><sign>F</sign><line>4</line></clef></attributes>
<note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<note><chord/><pitch><step>E</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<note><pitch><step>G</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<note><pitch><step>A</step><octave>4</octave></pitch><duration>1</duration><voice>1</voice><type>quarter</type><staff>1</staff></note>
<backup><duration>3</duration></backup>
<note><pitch><step>C</step><octave>3</octave></pitch><duration>3</duration><voice>2</voice><type>half</type><dot/><staff>2</staff></note>
</measure></part></score-partwise>'''


def test_a_score_becomes_its_melody_and_belongs_to_one_learner(client):
    from axis7 import coordination_service
    try:
        coordination_service.read_score('valse.musicxml', MXL.encode())
    except coordination_service.Refused as exc:
        if exc.code == 'lecteur_indisponible':
            pytest.skip('le lecteur MusicXML est livré avec les gros modèles, hors de Git')
    me = client.post('/api/learn/learners', json={'name': 'Essai'}).json()['id']
    other = client.post('/api/learn/learners', json={'name': 'Autre'}).json()['id']
    made = client.post(f'/api/morceaux/{me}?titre=Ma%20valse&tempo=100', content=MXL.encode())
    assert made.status_code == 201, made.text
    song = made.json()
    assert song['notes'] == [[0, 1, 64], [1, 1, 67], [2, 1, 69]] and song['meter'] == 3 and song['bpm'] == 100
    assert client.post(f'/api/morceaux/{me}?titre=Ma%20valse&tempo=100', content=MXL.encode()).json()['id'] == song['id']
    assert client.post(f'/api/morceaux/{other}/{song["id"]}/ecoute', content=wav(np.zeros(R))).status_code == 404
    assert client.delete(f'/api/morceaux/{other}/{song["id"]}').status_code == 404
    assert client.post(f'/api/morceaux/{me}?titre=x', content=b'<!DOCTYPE a [<!ENTITY b "c">]><score-partwise>'+b' '*50).status_code == 415
    assert client.post(f'/api/morceaux/{me}?titre=x', content=b'%PDF'+b'0'*50).status_code == 415
    assert client.delete(f'/api/morceaux/{me}/{song["id"]}').status_code == 200
    assert client.delete(f'/api/morceaux/{me}/twinkle').status_code == 404
