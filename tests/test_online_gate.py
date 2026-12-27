"""The published door, attacked. An inert application stands behind it: no model, profile or network."""
import re
import time

import pytest
from starlette.responses import JSONResponse, PlainTextResponse
from starlette.testclient import TestClient

from axis7.data import ROOT
from axis7.o08_security import O08BodyLimit
from deploy.gateway import Gate
from deploy.jury_session import JurySession, content_policy, new_code, normalise

HOST = 'quiet-test-name.trycloudflare.com'
SITE = 'https://'+HOST
seen = []


async def inner(scope, receive, send):
    seen.append(scope)
    if scope['path'] == '/web/a.js':
        return await PlainTextResponse('x', headers={'etag': '"1"'})(scope, receive, send)
    await JSONResponse({'path': scope['path']})(scope, receive, send)


def door(**options):
    code = new_code()
    gate = Gate(O08BodyLimit(inner, max_bytes=1000, prefixes=('/api/atelier',)), HOST, 'k'*48)
    session = JurySession(gate, code, content_policy(ROOT/'web'), **options)
    client = TestClient(session, base_url=SITE, headers={'x-forwarded-proto': 'https'}, follow_redirects=False)
    return session, client, code


def enter(client, code, **headers):
    return client.post('/connexion', data={'code': code}, headers={'origin': SITE, **headers})


def test_strangers_see_only_the_login_page():
    seen.clear()
    _, c, _ = door()
    for path in ('/api/learn/learners', '/web/ds/app.js', '/runtime/learning.sqlite', '/docs', '/openapi.json', '/api/ensemble/demo', '/.git/config'):
        assert c.get(path).status_code == 401, path
        assert c.post(path, headers={'origin': SITE}).status_code == 401, path
    page = c.get('/web/progression.html')
    assert page.status_code == 200 and 'name="code"' in page.text and '/web/' not in page.text
    assert not seen


def test_browser_login_forms_are_accepted_and_foreign_ones_refused():
    _, c, code = door()
    assert enter(c, code).status_code == 303
    c.cookies.clear()
    # Chromium may send no Origin on a same-origin request, only its own statement.
    assert c.post('/connexion', data={'code': code}, headers={'sec-fetch-site': 'same-origin'}).status_code == 303
    for headers in ({}, {'origin': 'https://evil.example'}, {'origin': 'null'}, {'sec-fetch-site': 'cross-site'}, {'sec-fetch-site': 'same-site'},
                    {'origin': 'https://evil.example', 'sec-fetch-site': 'same-origin'}, {'origin': SITE+'.evil.example'}):
        assert c.post('/connexion', data={'code': code}, headers=headers).status_code == 403, headers
    # With `no-referrer`, a real browser would send `Origin: null` and nobody could log in.
    assert c.get('/connexion').headers['referrer-policy'] == 'same-origin'


def test_writes_from_our_pages_work_and_others_do_not():
    _, c, code = door()
    enter(c, code)
    assert c.post('/api/learn/learners', headers={'origin': SITE}).status_code == 200
    assert c.post('/api/learn/learners', headers={'sec-fetch-site': 'same-origin'}).status_code == 200
    for headers in ({}, {'origin': 'https://evil.example'}, {'origin': 'null'}, {'sec-fetch-site': 'cross-site'}):
        assert c.post('/api/learn/learners', headers=headers).status_code == 403, headers


def test_cookie_is_locked_down_and_never_adopted():
    session, c, code = door()
    planted = 'planted-by-an-attacker'
    r = enter(c, code, cookie='__Host-declic='+planted)
    cookie = r.headers['set-cookie']
    assert cookie.startswith('__Host-declic=') and planted not in cookie
    for word in ('HttpOnly', 'Secure', 'SameSite=strict', 'Path=/'):
        assert word in cookie
    assert 'domain' not in cookie.lower()
    token = re.match('__Host-declic=([^;]+)', cookie)[1]
    assert token not in repr(session.sessions)                        # only its hash is kept


def test_guessing_is_slowed_but_cannot_lock_the_owner_out():
    _, c, code = door(per_visitor=4, overall=8)
    codes = [enter(c, 'FAUX', **{'cf-connecting-ip': '1.1.1.1'}).status_code for _ in range(6)]
    assert codes == [401]*4+[429]*2
    codes = [enter(c, 'FAUX', **{'cf-connecting-ip': f'2.2.2.{i}'}).status_code for i in range(6)]
    assert codes == [401]*4+[429]*2                                    # changing address does not reset the global limit
    assert enter(c, code, **{'cf-connecting-ip': '1.1.1.1'}).status_code == 303


def test_code_strength_and_tolerant_typing():
    _, c, code = door()
    assert len(normalise(code)) == 20 and len({new_code() for _ in range(50)}) == 50
    assert enter(c, code.lower().replace('-', ' ')).status_code == 303


def test_revocation_logout_and_expiry(monkeypatch):
    session, c, code = door()
    enter(c, code)
    assert c.get('/api/x').status_code == 200
    session.revoke(new_code())
    assert c.get('/api/x').status_code == 401 and enter(c, code).status_code == 401
    session, c, code = door()
    enter(c, code)
    assert c.post('/deconnexion').status_code == 403 and c.get('/api/x').status_code == 200     # nobody can log you out from elsewhere
    assert c.post('/deconnexion', headers={'origin': SITE}).status_code == 303
    assert c.get('/api/x').status_code == 401
    enter(c, code)
    real = time.monotonic
    monkeypatch.setattr('deploy.jury_session.time.monotonic', lambda: real()+91*60)
    assert c.get('/api/x').status_code == 401


def test_host_and_transport_are_exact():
    _, c, code = door()
    enter(c, code)
    for host in ('evil.example', HOST+'.evil.example', '127.0.0.1', HOST+':80'):
        assert c.get('/api/x', headers={'host': host}).status_code == 421, host
    assert c.get('/api/x', headers={'x-forwarded-proto': 'http'}).status_code == 403
    assert c.get('/api/x', headers={'x-forwarded-host': 'evil.example'}).status_code == 200
    assert dict(seen[-1]['headers'])[b'host'] == b'localhost'


def test_application_never_receives_credentials_or_visitor_address():
    seen.clear()
    _, c, code = door()
    enter(c, code)
    c.get('/api/x', headers={'authorization': 'Bearer abc', 'cf-connecting-ip': '9.9.9.9', 'cf-ipcountry': 'TN'})
    names = {k for k, _ in seen[-1]['headers']}
    assert not names & {b'authorization', b'cookie', b'cf-connecting-ip', b'cf-ipcountry'}


def test_protected_profile_survives():
    _, c, code = door(keep=['moi'])
    enter(c, code)
    for path in ('/api/learn/learners/moi', '/api/learn/learners/moi/'):
        assert c.delete(path, headers={'origin': SITE}).status_code == 403
    assert c.delete('/api/learn/learners/autre', headers={'origin': SITE}).status_code == 200


def test_headers_and_caching():
    _, c, code = door()
    enter(c, code)
    api, script = c.get('/api/x'), c.get('/web/a.js?v=0123456789ab')
    assert api.headers['cache-control'] == 'private, no-store'
    assert script.headers['cache-control'] == 'private, max-age=31536000, immutable'
    assert c.get('/web/a.js?v=2').headers['cache-control'] == 'private, no-cache'
    for name, value in (('x-frame-options', 'DENY'), ('x-content-type-options', 'nosniff'), ('strict-transport-security', 'max-age=86400'),
                        ('cross-origin-opener-policy', 'same-origin'), ('x-robots-tag', 'noindex, nofollow')):
        assert api.headers[name] == value
    policy = api.headers['content-security-policy']
    assert "script-src 'self'" in policy and "'unsafe-inline'" not in policy.split('script-src')[1].split(';')[0] and "object-src 'none'" in policy


@pytest.mark.parametrize('body,kind,status', [(b'code='+b'A'*600, 'application/x-www-form-urlencoded', 413), (b'{}', 'application/json', 415),
                                              (b'code=\xff\xfe', 'application/x-www-form-urlencoded', 400), (b'a=1&b=2&c=3&d=4', 'application/x-www-form-urlencoded', 400)])
def test_malformed_logins(body, kind, status):
    _, c, _ = door()
    assert c.post('/connexion', content=body, headers={'origin': SITE, 'content-type': kind}).status_code == status


def test_every_inline_script_of_our_pages_is_allowed_and_nothing_else():
    import base64
    import hashlib
    policy = content_policy(ROOT/'web')
    for page in (ROOT/'web').glob('*.html'):
        text = page.read_bytes().decode('utf8').replace('\r\n', '\n')
        for script in re.findall(r'<script(?![^>]*\bsrc=)[^>]*>(.*?)</script>', text, re.S):
            assert base64.b64encode(hashlib.sha256(script.encode()).digest()).decode() in policy, page.name
    assert base64.b64encode(hashlib.sha256(b'alert(1)').digest()).decode() not in policy


def test_progress_is_copied_while_in_use_and_old_copies_leave(tmp_path):
    import os
    import sqlite3
    from deploy.online import save_copy
    data, kept = tmp_path/'donnees', tmp_path/'sauvegardes'
    data.mkdir()
    assert save_copy(data, kept) is None
    live = sqlite3.connect(data/'learning.sqlite')
    live.execute('PRAGMA journal_mode=WAL')
    live.execute('CREATE TABLE t(x)')
    live.execute('INSERT INTO t VALUES(1)')
    live.commit()
    first = save_copy(data, kept)
    assert sqlite3.connect(first).execute('SELECT x FROM t').fetchall() == [(1,)]
    assert save_copy(data, kept) is None                # nothing new, no new copy
    for k in range(10):
        (kept/f'progres-2026-01-{k+1:02}-00h0000.sqlite').write_bytes(b'')
    os.utime(first, (1, 1))
    live.execute('INSERT INTO t VALUES(2)')
    live.commit()
    for p in kept.glob('progres-2026-01-*'):
        os.utime(p, (1, 1))
    save_copy(data, kept, keep=3)
    assert len(list(kept.glob('progres-*.sqlite'))) == 3 and not (kept/'en-cours.tmp').exists()
    live.close()


def test_the_application_receives_only_the_key_of_a_protected_profile():
    """The session cookie stops at the door; a kept profile's code cannot be changed from outside."""
    _, c, code = door(keep=['moi'])
    enter(c, code)
    c.cookies.set('declic_ouvert', 'k'*43)
    seen.clear()
    c.get('/api/learn/learners')
    assert [v for k, v in seen[-1]['headers'] if k == b'cookie'] == [b'declic_ouvert='+b'k'*43]
    c.cookies.set('declic_ouvert', 'trop court')
    seen.clear()
    c.get('/api/learn/learners')
    assert not [v for k, v in seen[-1]['headers'] if k == b'cookie']
    for verb in ('POST', 'DELETE'):
        assert c.request(verb, '/api/identite/moi/code', headers={'origin': SITE}).status_code == 403
        assert c.request(verb, '/api/identite/autre/code', headers={'origin': SITE}).status_code == 200
