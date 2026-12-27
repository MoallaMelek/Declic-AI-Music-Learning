"""Whose profile is this, and did that person agree?

A profile may carry a personal code. Then nobody opens it, or uses its history, without that code: the server checks it
(axis7.learning._learner), not the page. Using someone's profile in a group also needs their agreement, given for one
group, stored with the exact words they read, and withdrawn at any time: what came from their history is then erased
from the shared report.

What this is not: encryption. The data stays readable on the computer that runs DÉCLIC. A code stops somebody from
using another person's profile through the application.
"""
from __future__ import annotations

import hashlib
import hmac
import json
import os
import secrets
import threading
import time
import uuid
from contextvars import ContextVar
from datetime import datetime, timedelta
from http.cookies import SimpleCookie

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field

router = APIRouter(prefix='/api/identite', tags=['Identité et accord'])
COOKIE, HOURS = 'declic_ouvert', 12
TRIES, PAUSE_MINUTES, AGREEMENT_HOURS = 5, 5, 3
VERSION = 'accord-v1'
SEEN = ['ton niveau et tes derniers résultats aux exercices liés à cette prise', 'le conseil et la chance de réussir calculés pour toi', 'tes décalages sur cette prise']
HIDDEN = ['la liste de tes réponses', 'tes autres enregistrements', 'ton code']
WORDS = dict(ensemble='Ton profil sert à te donner un conseil personnel pour cette prise. La prise s’ajoute à ton parcours.',
             profil='Tes réponses et tes mesures sont gardées sur l’ordinateur qui fait tourner DÉCLIC, pour adapter tes exercices et prévoir ta réussite. Tes enregistrements ne sont pas gardés.')
WITHDRAW = 'Tu peux retirer ton accord quand tu veux dans « Mon profil ». Ce qui vient de ton parcours est alors effacé du bilan du groupe.'

_opened = ContextVar('declic_opened', default=None)     # None: not a web request (tests, tools), nothing to check
_keys, _lock = {}, threading.Lock()                     # key of a browser -> {learner: until}; forgotten when DÉCLIC closes


class Doors:
    """Reads the browser's key once per request. Pure ASGI, so the value follows the request into its worker thread."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await self.app(scope, receive, send)
        raw = next((v.decode('latin-1') for k, v in scope.get('headers') or [] if k == b'cookie'), '')
        mark = _opened.set(open_for(raw))
        try:
            return await self.app(scope, receive, send)
        finally:
            _opened.reset(mark)


def _key(raw):
    try:
        jar = SimpleCookie(raw)
        return jar[COOKIE].value if COOKIE in jar else None
    except Exception:
        return None


def open_for(raw):
    key, now = _key(raw), time.time()
    with _lock:
        return frozenset(who for who, until in _keys.get(key, {}).items() if until > now)


def ensure(conn):
    conn.execute('''CREATE TABLE IF NOT EXISTS profile_access(learner TEXT PRIMARY KEY REFERENCES learners(id) ON DELETE CASCADE,
        salt TEXT, code_hash TEXT, tries INTEGER NOT NULL DEFAULT 0, locked_until TEXT, simulated INTEGER NOT NULL DEFAULT 0, about TEXT, demo_code TEXT)''')
    conn.execute('''CREATE TABLE IF NOT EXISTS profile_agreements(id TEXT PRIMARY KEY, learner TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
        usage TEXT NOT NULL, host TEXT, words TEXT NOT NULL, version TEXT NOT NULL, given_at TEXT NOT NULL, withdrawn_at TEXT)''')


def access(conn, learner):
    row = conn.execute('SELECT * FROM profile_access WHERE learner=?', (learner,)).fetchone()
    return dict(row) if row else dict(learner=learner, salt=None, code_hash=None, tries=0, locked_until=None, simulated=0, about=None, demo_code=None)


def is_open(row):
    opened = _opened.get()
    return not row['code_hash'] or opened is None or row['learner'] in opened


def check(conn, learner):
    """Called wherever a profile is read or written."""
    if _opened.get() is not None and not is_open(access(conn, learner)):
        raise HTTPException(423, {'code': 'profil_ferme', 'detail': 'Ce profil est protégé par un code. Ouvre-le avec ton code pour continuer.'})


def public(conn, learner):
    a = access(conn, learner)
    return dict(protected=bool(a['code_hash']), opened=is_open(a), simulated=bool(a['simulated']), about=a['about'], demo_code=a['demo_code'] if a['simulated'] else None)


def _hash(code, salt):
    return hashlib.pbkdf2_hmac('sha256', code.encode('utf-8'), bytes.fromhex(salt), 200_000).hex()


def set_code(conn, learner, code, **more):
    salt = secrets.token_hex(16)
    conn.execute('''INSERT INTO profile_access(learner,salt,code_hash,simulated,about,demo_code) VALUES(?,?,?,?,?,?)
                    ON CONFLICT(learner) DO UPDATE SET salt=excluded.salt, code_hash=excluded.code_hash, tries=0, locked_until=NULL''',
                 (learner, salt, _hash(code, salt), int(more.get('simulated', False)), more.get('about'), more.get('demo_code')))


def reset(name):
    """Forgotten code. Only from the command line of the computer that runs DÉCLIC (deploy/local.py --oublier-code)."""
    from . import learning
    with learning.connect(write=True) as conn:
        found = [r['id'] for r in conn.execute('SELECT id FROM learners WHERE lower(name)=lower(?)', (name.strip(),)) if not access(conn, r['id'])['simulated']]
        if len(found) != 1:
            return f'{len(found)} profil au nom de {name} : rien n’a changé.'
        conn.execute('UPDATE profile_access SET salt=NULL, code_hash=NULL, tries=0, locked_until=NULL WHERE learner=?', (found[0],))
    return f'Le code de {name} est enlevé. Ouvre DÉCLIC et choisis-en un nouveau dans « Mon profil ».'


def verify(learner, code):
    """Raises unless this is the person's code. Wrong tries are counted in the database, so a reload does not reset them."""
    from . import learning
    with learning.connect(write=True) as conn:
        if not conn.execute('SELECT 1 FROM learners WHERE id=?', (learner,)).fetchone():
            raise HTTPException(404, 'Profil inconnu sur cet ordinateur.')
        a, now = access(conn, learner), learning._now()
        if not a['code_hash']:
            raise HTTPException(409, {'code': 'sans_code', 'detail': 'Ce profil n’a pas encore de code : je ne peux pas vérifier que c’est bien toi. Ouvre-le, puis crée ton code dans « Mon profil ».'})
        locked = a['locked_until'] and datetime.fromisoformat(a['locked_until']) > now
        good = not locked and hmac.compare_digest(_hash(code, a['salt']), a['code_hash'])
        if good:
            conn.execute('UPDATE profile_access SET tries=0, locked_until=NULL WHERE learner=?', (learner,))
        elif not locked:
            tries = a['tries']+1
            until = learning._iso(now+timedelta(minutes=PAUSE_MINUTES)) if tries >= TRIES else None
            conn.execute('UPDATE profile_access SET tries=?, locked_until=? WHERE learner=?', (0 if until else tries, until, learner))
            locked = bool(until)
    if locked:
        raise HTTPException(429, {'code': 'pause', 'detail': f'Trop d’essais. Attends {PAUSE_MINUTES} minutes avant de recommencer.'})
    if not good:
        left = TRIES-tries
        raise HTTPException(403, {'code': 'mauvais_code', 'detail': f'Ce n’est pas le bon code. Il te reste {left} essai{"s" if left > 1 else ""}.'})


class Strict(BaseModel):
    model_config = ConfigDict(extra='forbid')


CODE = dict(min_length=4, max_length=12, pattern=r'^[0-9A-Za-z]+$')


class Code(Strict):
    code: str = Field(**CODE)


class Agreement(Strict):
    code: str | None = Field(default=None, **CODE)
    accept: bool
    usage: str = Field(default='ensemble', pattern='^(ensemble|profil)$')
    host: str | None = Field(default=None, max_length=80)


@router.post('/{learner}/ouvrir')
def unlock(learner: str, body: Code, response: Response):
    verify(learner, body.code)
    let_in(learner, response)
    return {'opened': learner, 'hours': HOURS}


def let_in(learner, response):
    until, now = time.time()+HOURS*3600, time.time()
    with _lock:
        for k in [k for k, v in _keys.items() if all(t < now for t in v.values())]:
            del _keys[k]
        opened = _opened.get() or ()
        key = secrets.token_urlsafe(32)                  # a fresh key each time: an old copy opens nothing more
        _keys[key] = {**{who: until for who in opened}, learner: until}
    response.set_cookie(COOKIE, key, max_age=HOURS*3600, httponly=True, samesite='strict', path='/', secure=not os.environ.get('JURY_HOST', '127.0.0.1').startswith('127.0.0.1'))


@router.post('/{learner}/fermer')
def close(learner: str):
    with _lock:
        for v in _keys.values():
            if learner in v and learner in (_opened.get() or ()):
                v.pop(learner)
    return {'closed': learner}


@router.post('/{learner}/code')
def protect(learner: str, body: Code, response: Response):
    """Create or change the code. The profile must already be open here."""
    from . import learning
    with learning.connect(write=True) as conn:
        learning._learner(conn, learner)
        if access(conn, learner)['simulated']:
            raise HTTPException(409, 'Le code d’un profil simulé ne change pas : tout le monde peut l’essayer.')
        set_code(conn, learner, body.code)
    let_in(learner, response)
    return {'protected': True}


@router.delete('/{learner}/code')
def unprotect(learner: str):
    from . import learning
    with learning.connect(write=True) as conn:
        learning._learner(conn, learner)
        if access(conn, learner)['simulated']:
            raise HTTPException(409, 'Le code d’un profil simulé ne change pas : tout le monde peut l’essayer.')
        conn.execute('UPDATE profile_access SET salt=NULL, code_hash=NULL, tries=0, locked_until=NULL WHERE learner=?', (learner,))
    return {'protected': False}


@router.get('/termes')
def terms(usage: str = 'ensemble'):
    return dict(version=VERSION, usage=usage, purpose=WORDS.get(usage, WORDS['ensemble']), seen=SEEN, hidden=HIDDEN, withdraw=WITHDRAW)


@router.post('/{learner}/accord')
def agree(learner: str, body: Agreement):
    """The person proves who they are, reads the terms and accepts. This opens nothing else than what the terms say."""
    from . import learning
    if not body.accept:
        raise HTTPException(422, {'code': 'refus', 'detail': 'Sans ton accord, ton profil n’est pas utilisé. Tu peux jouer quand même, avec un conseil général.'})
    if body.usage == 'profil':
        with learning.connect() as conn:
            learning._learner(conn, learner)
    else:
        if not body.code:
            raise HTTPException(422, {'code': 'code', 'detail': 'Entre ton code pour confirmer que c’est bien toi.'})
        verify(learner, body.code)
    aid, now = 'accord-'+uuid.uuid4().hex, learning._iso(learning._now())
    with learning.connect(write=True) as conn:
        conn.execute('INSERT INTO profile_agreements VALUES(?,?,?,?,?,?,?,NULL)', (aid, learner, body.usage, body.host, json.dumps(terms(body.usage), ensure_ascii=False), VERSION, now))
    return {'accord': aid, 'given_at': now, 'hours': AGREEMENT_HOURS}


def agreed(conn, learner, host, agreement):
    """Is this a live agreement of this very person, for this very group?"""
    from . import learning
    row = conn.execute('SELECT * FROM profile_agreements WHERE id=?', (agreement or '',)).fetchone()
    return bool(row and row['learner'] == learner and row['host'] == host and row['usage'] == 'ensemble' and not row['withdrawn_at']
                and learning._now()-datetime.fromisoformat(row['given_at']) < timedelta(hours=AGREEMENT_HOURS))


@router.get('/{learner}/accords')
def agreements(learner: str):
    from . import learning
    with learning.connect() as conn:
        learning._learner(conn, learner)
        rows = conn.execute('SELECT a.*, l.name AS host_name FROM profile_agreements a LEFT JOIN learners l ON l.id=a.host WHERE a.learner=? ORDER BY a.given_at DESC LIMIT 40', (learner,)).fetchall()
    return [dict(id=r['id'], usage=r['usage'], host=r['host_name'], given_at=r['given_at'], withdrawn_at=r['withdrawn_at'], words=json.loads(r['words'])['purpose']) for r in rows]


@router.post('/{learner}/accords/{agreement}/retirer')
def withdraw(learner: str, agreement: str):
    """The agreement stops, and every group report made with it loses what came from this person's history."""
    from . import learning
    with learning.connect(write=True) as conn:
        learning._learner(conn, learner)
        n = conn.execute('UPDATE profile_agreements SET withdrawn_at=? WHERE id=? AND learner=? AND withdrawn_at IS NULL', (learning._iso(learning._now()), agreement, learner)).rowcount
        if not n:
            raise HTTPException(404, 'Cet accord n’existe pas, ou il est déjà retiré.')
        cleaned = 0
        if conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ensemble_analyses'").fetchone():
            for r in conn.execute('SELECT id, members, report FROM ensemble_analyses').fetchall():
                members, report, hit = json.loads(r['members']), json.loads(r['report']), False
                for m in members:
                    if m.get('accord') == agreement:
                        m.update(learner=None, accord=None); hit = True
                        forget(report['members'].get(m['key']))
                if hit:
                    conn.execute('UPDATE ensemble_analyses SET members=?, report=? WHERE id=?', (json.dumps(members, ensure_ascii=False), json.dumps(report, ensure_ascii=False), r['id']))
                    cleaned += 1
    return {'withdrawn': agreement, 'reports_cleaned': cleaned}


def forget(part):
    """Remove from one musician's part of a group report everything that came from their profile."""
    if part:
        part.update(recommendation=None, history_note=None, history_answers=None, profile=False, conseil=None, mots=None)
