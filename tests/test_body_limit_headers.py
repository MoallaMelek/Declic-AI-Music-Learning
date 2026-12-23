import asyncio
import pytest
from axis7.o08_security import O08BodyLimit

@pytest.mark.parametrize('headers', [[(b'content-length',b'-1')],[(b'content-length',b'1'),(b'content-length',b'2')],[(b'content-length',b'bad')]])
def test_invalid_content_lengths_are_rejected_before_body_read(headers):
    sent=[]
    async def app(*args):raise AssertionError('must not reach app')
    async def receive():raise AssertionError('must not read body')
    async def send(message):sent.append(message)
    asyncio.run(O08BodyLimit(app)({'type':'http','path':'/api/v7/o08/test','headers':headers},receive,send))
    assert sent[0]['status']==400

def test_chunked_body_is_bounded_without_content_length():
    sent=[];chunks=iter([{'type':'http.request','body':b'abc','more_body':True},{'type':'http.request','body':b'def','more_body':False}])
    async def app(*args):raise AssertionError('must not reach app')
    async def receive():return next(chunks)
    async def send(message):sent.append(message)
    asyncio.run(O08BodyLimit(app,max_bytes=5)({'type':'http','path':'/api/v7/o08/test','headers':[]},receive,send))
    assert sent[0]['status']==413


def test_half_a_character_is_a_client_error_everywhere(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    from axis7 import learning
    from axis7.server import app
    monkeypatch.setattr(learning, 'DB', tmp_path/'l.sqlite', raising=False)
    client = TestClient(app, base_url='http://127.0.0.1:8007', raise_server_exceptions=False)
    head = {'content-type': 'application/json'}
    for path in ('/api/learn/learners', '/api/coordination/analyses', '/api/v2/events', '/api/practice/profiles', '/api/v4/forecast'):
        for body in (b'{"name":"\\ud83d","x":"\\ud800"}', b'{"name":1e999}', b'['*3000, b'\xff{'):
            r = client.post(path, content=body, headers=head)
            assert 400 <= r.status_code < 500, (path, body[:20], r.status_code)
            r.json()
