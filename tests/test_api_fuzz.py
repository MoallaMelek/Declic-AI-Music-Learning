"""Malformed requests on every route: a clear refusal, never an internal error, never a path of this computer."""
import re

from test_learning import env  # noqa: F401

BODIES = [{}, {'json': {}}] + [{'content': c, 'headers': {'content-type': 'application/json'}} for c in (
    b'{"name":"\\ud83d","x":"\\ud800"}', b'['*3000, b'{"name":1e999,"limit":-99999999999999999999}', b'\xff{')]


def test_no_route_breaks_or_talks_about_this_computer(env):  # noqa: F811
    from fastapi.testclient import TestClient
    from axis7.server import app
    client = TestClient(app, raise_server_exceptions=False, base_url='http://127.0.0.1:8007')
    sent = 0
    for path, methods in client.get('/openapi.json').json()['paths'].items():
        url = re.sub(r'\{[^}]*\}', '..%2f..%2fx', path)
        for method in methods:
            for body in BODIES if method != 'get' else BODIES[:1]:
                r = client.request(method.upper(), url, **body)
                sent += 1
                assert r.status_code < 500 or r.status_code == 503, (method, path, r.status_code)
                assert not re.search(r'[A-Z]:\\\\+Users|/sessions/|/home/|Traceback|site-packages', r.text), (method, path)
    assert sent > 200
