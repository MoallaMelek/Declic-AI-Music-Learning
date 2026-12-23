"""The laboratory is a separate application: absent from the learning app, online and on this computer."""
import re
import pytest
from fastapi.testclient import TestClient
from axis7 import server, surface
from axis7.data import ROOT

WEB = ROOT/'web'
LEARNER = [p.rsplit('/', 1)[1] for p in sorted(surface.PAGES)]
LAB = ['labo', 'modeles', 'living', 'multimodal', 'simulation', 'temporal', 'parcours', 'exercices', 'carnet', 'research', 'o08', 'case-study', 'musical-cloud', 'musical-demo', 'musician']


@pytest.fixture
def client():
    return TestClient(server.app)


def test_the_app_has_no_laboratory(client, monkeypatch):
    monkeypatch.setenv('DECLIC_SURFACE', 'app')
    for page in LAB:
        assert client.get(f'/web/{page}.html').status_code == 404, page
    for path in ('/api/science/overview', '/api/twin/x', '/api/learn/models', '/web/ds/lab.css', '/web/ds/pages/modeles.js', '/docs', '/openapi.json'):
        assert client.get(path).status_code == 404, path
    for page in LEARNER:
        assert client.get(f'/web/{page}').status_code == 200, page


def test_every_file_a_learner_page_needs_is_served_by_the_app(client, monkeypatch):
    monkeypatch.setenv('DECLIC_SURFACE', 'app')
    for page in LEARNER:
        html = (WEB/page).read_text(encoding='utf8')
        for ref in re.findall(r'(?:src|href)="(/[^"#]*)', html):
            assert client.get(ref).status_code == 200, (page, ref)
    for ref in re.findall(r'url\((/web/[^)]+)\)', (WEB/'ds/app.css').read_text(encoding='utf8')):
        assert client.get(ref).status_code == 200, ref


def test_no_learner_page_leads_to_the_laboratory():
    pages = [WEB/p for p in LEARNER]+[p for p in (WEB/'ds').rglob('*.js') if p.name not in ('lab-note.js', 'modeles.js')]
    for path in pages:
        text = re.sub(r'\n  const LAB = .*', '', path.read_text(encoding='utf8')).replace("page === 'labo' ? '/web/labo.html'", '')
        for name in LAB:
            assert f'/web/{name}.html' not in text, (path.name, name)


def test_the_laboratory_opens_on_its_own_page(client, monkeypatch):
    monkeypatch.setenv('DECLIC_SURFACE', 'labo')
    first = client.get('/', follow_redirects=False)
    assert first.status_code == 307 and first.headers['location'] == '/web/labo.html'
    for page in ('labo', 'modeles', 'living', 'multimodal', 'simulation', 'temporal'):
        html = client.get(f'/web/{page}.html')
        assert html.status_code == 200
        if page != 'modeles':
            assert 'aria-label="Navigation du laboratoire"' in html.text and '/web/aujourdhui.html' not in html.text
