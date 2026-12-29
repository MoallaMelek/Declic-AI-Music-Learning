"""English or French, never both: the pages, the sentences of the server, and the freshness of the English copy."""
import ast
import hashlib
import json
import re

import pytest
from fastapi.testclient import TestClient

from axis7 import langue
from axis7.data import ROOT
from axis7.server import app

EN, FR = {'cookie': 'declic_langue=en'}, {'cookie': 'declic_langue=fr'}
web = TestClient(app, base_url='http://127.0.0.1')
ACCENTS = re.compile(r'[àâçéèêëîïôùûüœ«»]|\b(?:le|les|des|une|est|sont|pour|avec|dans|sur|tes|ton)\b', re.I)
NAMES = re.compile('DÉCLIC|Déclic|Frère Jacques|Au clair de la lune|Sur le pont d’Avignon|J’ai du bon tabac|Für Elise|Français')


def test_the_english_copy_follows_the_french_pages():
    """After a change in web/: node scripts/anglais/traduire.cjs"""
    recorded = json.loads((ROOT/'scripts/anglais/sources.json').read_text(encoding='utf8'))
    now = {f: hashlib.sha256((ROOT/f).read_bytes().replace(b'\r\n', b'\n')).hexdigest() for f in recorded}
    assert now == recorded
    copies = {p.relative_to(ROOT/'web/en').as_posix() for p in (ROOT/'web/en').rglob('*') if p.is_file()}
    assert copies == {f.removeprefix('web/') for f in recorded if f.startswith('web/')}


@pytest.mark.parametrize('page', sorted(p.name for p in (ROOT/'web/en').glob('*.html')))
def test_one_address_two_languages(page):
    english, french = web.get('/web/'+page, headers=EN), web.get('/web/'+page, headers=FR)
    assert '<html lang="en"' in english.text and '<html lang="fr"' in french.text
    assert english.headers['vary'] == french.headers['vary'] == 'Cookie'
    assert not ACCENTS.search(NAMES.sub('', re.sub(r'<script src.*?</script>|<link.*?>', '', english.text)))
    assert '"/web/ds/app.js' not in english.text and '/web/en/' not in french.text


def test_english_is_the_language_of_a_first_visit(monkeypatch):
    monkeypatch.delenv('DECLIC_LANGUE', raising=False)
    assert langue.chosen([]) == 'en' and langue.chosen([(b'cookie', b'declic_langue=xx')]) == 'en'
    assert langue.chosen([(b'cookie', b'declic_ouvert=abc; declic_langue=fr')]) == 'fr'
    monkeypatch.setenv('DECLIC_LANGUE', 'fr')
    assert langue.chosen([]) == 'fr'


def test_the_server_answers_in_the_language_of_the_page():
    english, french = (web.get('/api/learn/catalog', headers=h).json() for h in (EN, FR))
    assert [s['label'] for s in english['skills']][:2] == ['Pitch', 'Intervals'] and french['skills'][0]['label'] == 'Hauteur'
    assert [e['id'] for e in english['exercises']] == [e['id'] for e in french['exercises']]
    lost = web.get('/api/learn/learners/nobody', headers=EN)
    assert lost.status_code == 404 and lost.json()['detail'] == 'Unknown profile on this computer.'
    assert set(web.get('/api/coordination/status', headers=EN).json()['instruments']) >= {'violon', 'clarinette', 'violoncelle'}      # codes, sent back by the page


@pytest.mark.parametrize('french, english', [
    ('9 jours sans « Même mélodie, ou pas ? », Zoé : c’est normal que ça ait un peu filé.', '9 days without “Same melody, or not?”, Zoé: it’s normal that it slipped a little.'),
    ('0,14 seconde de retard, Zoé, surtout mesure 3.', '0.14 seconds late, Zoé, especially in bar 3.'),
    ('C’était bien sol♯. Nouvel exercice débloqué.', 'Yes, it was G♯. New exercise unlocked.'),
    ("Ce n'est pas le bon code. Il te reste 1 essai.", 'That’s not the right code. You have 1 try left.'),
    ('tierce mineure pris pour quinte juste', 'minor third taken for perfect fifth'),
    ('Zoé, 81 % de tes notes sont au bon moment. Les autres partent tantôt trop tôt, tantôt trop tard, surtout mesure 12.', 'Zoé, 81% of your notes are on time. The others start sometimes too early, sometimes too late, especially in bar 12.'),
])
def test_composed_sentences(french, english):
    assert langue.translate(french) == english


def test_an_unknown_sentence_is_left_alone_and_reported(tmp_path, monkeypatch):
    monkeypatch.setenv('DECLIC_LANGUE_TRACE', str(tmp_path/'trace'))
    assert langue.english({'detail': 'Une phrase que personne n’a traduite.'}) == {'detail': 'Une phrase que personne n’a traduite.'}
    assert 'personne' in (tmp_path/'trace').read_text(encoding='utf8')
    assert langue.english({'name': 'la', 'value': 'sol', 'expected': 'sol', 'given': '3'}) == {'name': 'la', 'value': 'sol', 'expected': 'G', 'given': '3'}


@pytest.mark.parametrize('module', ['words', 'coaching', 'identity', 'morceaux/api', 'atelier/media', 'atelier/optical_score'])
def test_every_sentence_said_to_the_learner_has_its_translation(module):
    """Every French sentence written in these modules, blanks filled with something plausible."""
    tree, missing = ast.parse((ROOT/'axis7'/f'{module}.py').read_text(encoding='utf8')), []
    docs = {id(n.body[0].value) for n in ast.walk(tree) if isinstance(n, (ast.Module, ast.FunctionDef, ast.ClassDef)) and n.body and isinstance(n.body[0], ast.Expr)}
    inside = {id(v) for n in ast.walk(tree) if isinstance(n, ast.JoinedStr) for v in n.values}
    for n in ast.walk(tree):
        if isinstance(n, ast.JoinedStr):
            text = ''.join(v.value if isinstance(v, ast.Constant) else '3' for v in n.values)
        elif isinstance(n, ast.Constant) and isinstance(n.value, str) and id(n) not in docs | inside:
            text = re.sub(r'\{\w+\}', '3', n.value)
        else:
            continue
        if ' ' in text.strip() and re.search(r"[à-ÿ’]|\b(?:le|la|tes?|ton|pas)\b", text) and not re.search(r'SELECT|INSERT|UPDATE|DELETE|CREATE|^\^', text):
            said = langue.translate(text)
            if said is None or ACCENTS.search(NAMES.sub('', said)):
                missing.append((text, said))
    assert not missing


def test_the_table_is_english():
    data = json.loads((ROOT/'axis7/langue_en.json').read_text(encoding='utf8'))
    assert not [v for v in [*data['exact'].values(), *(b for _, b in data['patterns'])] if ACCENTS.search(NAMES.sub('', v))]


def test_the_login_page_speaks_both_languages():
    from deploy.jury_session import PAGES
    assert 'Enter your code to open DÉCLIC.' in PAGES['en'] and 'href="/connexion?langue=fr"' in PAGES['en']
    assert 'Entre ton code pour ouvrir DÉCLIC.' in PAGES['fr'] and not ACCENTS.search(NAMES.sub('', re.sub(r'(?s)<style>.*?</style>|<path.*?/>', '', PAGES['en'])))


def test_the_laboratory_does_not_come_back_through_the_copy():
    from axis7.surface import allowed
    assert allowed('/web/en/ds/app.js') and allowed('/web/en/index.html')
    assert not allowed('/web/en/ds/lab-note.js') and not allowed('/web/en/labo.html') and not allowed('/web/en/../../axis7/data.py')


def test_the_choice_made_at_the_door_reaches_the_application():
    from tests.test_online_gate import door, enter, seen
    _, c, code = door()
    assert c.get('/connexion?langue=en', follow_redirects=False).headers['set-cookie'].startswith('declic_langue=en')
    assert 'Enter your code' in c.get('/connexion').text
    enter(c, code)
    seen.clear()
    c.get('/api/x')
    assert (b'cookie', b'declic_langue=en') in seen[-1]['headers']


def test_a_chance_above_ninety_eight_keeps_its_color():
    """80 + (.99 - .66) * 62 is above 100: an invalid color-mix() left the key white on white."""
    assert 'Math.min(100, 80 + (g.p - DEEP) * 62)' in (ROOT/'web/ds/pages/prediction.js').read_text(encoding='utf8')


def test_a_downloaded_score_names_its_parts_in_english():
    xml = '<score-partwise><part-list><score-part id="P1"><part-name>Mélodie</part-name></score-part><score-part id="P2"><part-name>Portée 2</part-name></score-part></part-list></score-partwise>'
    assert langue.english({'musicxml': xml})['musicxml'] == xml.replace('Mélodie', 'Melody').replace('Portée 2', 'Staff 2')


def test_the_example_page_is_in_english_too():
    script = (ROOT/'web/en/ds/pages/atelier.js').read_text(encoding='utf8')
    assert '/web/assets/omr/example.jpg' in script and 'exemple.jpg' not in script and (ROOT/'web/assets/omr/example.jpg').is_file()
