"""Login page and revocable sessions in front of the jury gateway.

The gateway below keeps its own long random credential and never sees the visitor's cookie. Wrong codes are
throttled per visitor and overall, but a correct code always works: a stranger cannot lock the jury out.
"""
import asyncio
import base64
import collections
import hashlib
import hmac
from html.parser import HTMLParser
from pathlib import Path
import re
import secrets
import time
from urllib.parse import parse_qs

from starlette.requests import Request

from axis7.langue import COOKIE as LANGUAGE, LANGUAGES, chosen, translate
from deploy.gateway import same_site_write
from starlette.responses import HTMLResponse, JSONResponse, PlainTextResponse, RedirectResponse

LIFETIME, IDLE, MAX_SESSIONS = 6*3600, 90*60, 24
ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'      # no 0/O, 1/I/L


def new_code():
    """Twenty symbols out of 31, about 99 bits, readable aloud."""
    return '-'.join(''.join(secrets.choice(ALPHABET) for _ in range(5)) for _ in range(4))


def normalise(code):
    return re.sub(r'[^0-9A-Z]', '', code.upper())


class _Inline(HTMLParser):
    def __init__(self):
        super().__init__()
        self.scripts, self.handlers, self.open = [], set(), False

    def handle_starttag(self, tag, attrs):
        self.open = tag == 'script' and not dict(attrs).get('src')
        if self.open:
            self.scripts.append('')
        self.handlers.update(v for k, v in attrs if k.startswith('on') and v)

    def handle_data(self, data):
        if self.open:
            self.scripts[-1] += data

    def handle_endtag(self, tag):
        self.open = False


def content_policy(web):
    """Only our files and the exact inline snippets shipped in our own pages may run."""
    scripts, handlers = set(), set()
    for page in sorted([*Path(web).glob('*.html'), *Path(web).glob('en/*.html')]):
        parser = _Inline()
        # Browsers hash the script after newline normalisation.
        parser.feed(page.read_bytes().decode('utf8').replace('\r\n', '\n'))
        scripts.update(parser.scripts)
        handlers.update(parser.handlers)

    def sha(text):
        return "'sha256-"+base64.b64encode(hashlib.sha256(text.encode('utf8')).digest()).decode()+"'"
    allowed = ' '.join(sorted(sha(t) for t in scripts | handlers))
    return ("default-src 'self'; script-src 'self' 'unsafe-hashes' "+allowed+"; style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data: blob:; media-src 'self' blob: data:; font-src 'self'; connect-src 'self'; worker-src 'self' blob:; "
            "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")


PAGE = (Path(__file__).with_name('login.html')).read_text(encoding='utf8')
# The same page in English: every sentence replaced, and a link to the other language.
ENGLISH = {'<html lang="fr">': '<html lang="en">', 'Ton piano t’attend.': 'Your piano is waiting.', 'Entre ton code pour ouvrir DÉCLIC.': 'Enter your code to open DÉCLIC.',
           'Code d’accès': 'Access code', 'Quatre groupes de cinq caractères, avec ou sans tirets.': 'Four groups of five characters, with or without dashes.',
           '<button>Entrer</button>': '<button>Enter</button>', '<a href="/connexion?langue=en" lang="en">English</a>': '<a href="/connexion?langue=fr" lang="fr">Français</a>'}
PAGES = {'fr': PAGE, 'en': PAGE}
for _french, _english in ENGLISH.items():
    assert _french in PAGE, _french
    PAGES['en'] = PAGES['en'].replace(_french, _english)
STYLE = base64.b64encode(hashlib.sha256(re.search(r'<style>(.*?)</style>', PAGE, re.S)[1].encode()).digest()).decode()
# `same-origin`, not `no-referrer`: with the latter, browsers send `Origin: null` with the login form.
LOGIN_HEADERS = {'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin', 'X-Frame-Options': 'DENY',
                 'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex, nofollow',
                 'Content-Security-Policy': f"default-src 'none'; style-src 'sha256-{STYLE}'; font-src data:; form-action 'self'; "
                                            "frame-ancestors 'none'; base-uri 'none'"}


class JurySession:
    def __init__(self, gate, code, policy, per_visitor=6, overall=60, keep=()):
        self.gate, self.code, self.policy = gate, normalise(code).encode(), policy
        if len(self.code) < 16:
            raise ValueError('Access code too short')
        self.sessions = {}
        self.keep = frozenset(keep)
        self.errors = collections.defaultdict(collections.deque)
        self.per_visitor, self.overall = per_visitor, overall
        self.logins = asyncio.Semaphore(8)
        self.log = collections.Counter()

    @property
    def secure(self):
        return self.gate.origin.startswith('https://')

    @property
    def cookie(self):
        return '__Host-declic' if self.secure else 'declic-local'

    def revoke(self, code=None):
        """Close every session. With a new code, the previous one stops working too."""
        self.sessions.clear()
        if code:
            self.code = normalise(code).encode()

    def _visitor(self, req):
        # Only cloudflared reaches the loopback port on the published host, and it always sets this header.
        name = req.headers.get('cf-connecting-ip') if self.secure else None
        return (name or (req.client.host if req.client else ''))[:64]

    def _valid(self, req, now):
        token = req.cookies.get(self.cookie, '')
        key = hashlib.sha256(token.encode('utf8', 'replace')).hexdigest()
        found = self.sessions.get(key)
        if not token or not found:
            return None
        if now >= found['until'] or now-found['seen'] >= IDLE:
            self.sessions.pop(key, None)
            return None
        found['seen'] = now
        return key

    def _page(self, req, code=200, message=''):
        language = chosen(req.scope['headers'])
        message = translate(message) or message if language == 'en' else message
        body = PAGES[language].replace('<!--message-->', f'<p class="error" role="alert">{message}</p>' if message else '')
        return HTMLResponse(body, code, headers=LOGIN_HEADERS)

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await self.gate(scope, receive, send)
        if scope['path'] == '/healthz':
            return await self.gate(scope, receive, send)
        req = Request(scope, receive)

        async def give(response):
            await response(scope, receive, send)
        if req.headers.getlist('host') != [self.gate.host]:
            return await give(PlainTextResponse('Adresse inconnue', 421, headers=LOGIN_HEADERS))
        if self.secure and req.headers.getlist('x-forwarded-proto') != ['https']:
            return await give(PlainTextResponse('Connexion chiffrée requise', 403, headers=LOGIN_HEADERS))
        now, path = time.monotonic(), scope['path']

        def say(text):
            return translate(text) or text if chosen(scope['headers']) == 'en' else text
        if path == '/robots.txt':
            return await give(PlainTextResponse('User-agent: *\nDisallow: /\n', headers=LOGIN_HEADERS))
        if path == '/connexion' and req.method == 'POST':
            return await give(await self._login(req, now))
        if path == '/connexion' and req.method == 'GET' and req.query_params.get('langue') in LANGUAGES:
            response = RedirectResponse('/connexion', 303, headers=LOGIN_HEADERS)
            # The page's own button writes this cookie too, so it stays readable by our scripts. It holds nothing but fr or en.
            response.set_cookie(LANGUAGE, req.query_params['langue'], max_age=365*86400, secure=self.secure, samesite='strict', path='/')
            return await give(response)
        key = self._valid(req, now)
        if path == '/connexion' and req.method == 'GET':
            return await give(RedirectResponse('/web/aujourdhui.html', 303, headers=LOGIN_HEADERS) if key else self._page(req))
        if not key:
            if req.method == 'GET' and (path == '/' or path.endswith('.html')):
                return await give(self._page(req))
            return await give(JSONResponse({'detail': say('Session fermée ou expirée. Recharge la page pour te reconnecter.')}, 401, headers=LOGIN_HEADERS))
        if path == '/deconnexion' and req.method == 'POST':
            if not same_site_write(lambda name: [v for k, v in req.scope['headers'] if k == name], self.gate.origin):
                return await give(PlainTextResponse('Origine refusée', 403, headers=LOGIN_HEADERS))
            self.sessions.pop(key, None)
            response = RedirectResponse('/connexion', 303, headers={**LOGIN_HEADERS, 'Clear-Site-Data': '"cookies", "storage"'})
            response.delete_cookie(self.cookie, path='/', secure=self.secure, httponly=True, samesite='strict')
            return await give(response)
        if req.method == 'DELETE' and path.rstrip('/').removeprefix('/api/learn/learners/') in self.keep:
            return await give(JSONResponse({'detail': say('Ce profil est protégé en ligne. Il se supprime uniquement sur l’ordinateur de son propriétaire.')}, 403, headers=LOGIN_HEADERS))
        if path == '/':
            return await give(RedirectResponse('/web/aujourdhui.html', 303, headers=LOGIN_HEADERS))
        if req.method in ('POST', 'DELETE') and path.startswith('/api/identite/') and path.rstrip('/').endswith('/code') and path.split('/')[3] in self.keep:
            return await give(JSONResponse({'detail': say('Le code de ce profil se change uniquement sur l’ordinateur de son propriétaire.')}, 403, headers=LOGIN_HEADERS))
        headers = [(k, v) for k, v in scope['headers'] if k not in (b'authorization', b'cookie') and not k.startswith(b'cf-')]
        # The session cookie stays here. The application only receives its own key, the one that opens a protected profile.
        if re.fullmatch(r'[\w-]{20,64}', req.cookies.get('declic_ouvert', '')):
            headers.append((b'cookie', b'declic_ouvert='+req.cookies['declic_ouvert'].encode()))
        if req.cookies.get(LANGUAGE) in LANGUAGES:
            headers.append((b'cookie', f'{LANGUAGE}={req.cookies[LANGUAGE]}'.encode()))

        async def secured(event):
            if event['type'] == 'http.response.start':
                kept = [(k, v) for k, v in event.get('headers', []) if k.lower() != b'content-security-policy']
                kept += [(b'content-security-policy', self.policy.encode()), (b'x-robots-tag', b'noindex, nofollow'),
                         (b'cross-origin-opener-policy', b'same-origin'), (b'cross-origin-resource-policy', b'same-origin')]
                if self.secure:
                    kept.append((b'strict-transport-security', b'max-age=86400'))
                event = {**event, 'headers': kept}
            await send(event)
        await self.gate(dict(scope, headers=headers+[(b'authorization', self.gate.auth)]), receive, secured)

    async def _login(self, req, now):
        if not same_site_write(lambda name: [v for k, v in req.scope['headers'] if k == name], self.gate.origin):
            return PlainTextResponse('Origine refusée', 403, headers=LOGIN_HEADERS)
        if req.headers.get('content-type', '').split(';')[0] != 'application/x-www-form-urlencoded':
            return PlainTextResponse('Formulaire attendu', 415, headers=LOGIN_HEADERS)
        if self.logins.locked():
            return self._page(req, 429, 'Trop de connexions en même temps. Réessaie dans un instant.')
        async with self.logins:
            body = bytearray()
            try:
                async with asyncio.timeout(10):
                    async for chunk in req.stream():
                        if len(body)+len(chunk) > 512:
                            return PlainTextResponse('Formulaire trop long', 413, headers=LOGIN_HEADERS)
                        body.extend(chunk)
                form = parse_qs(body.decode('ascii'), max_num_fields=2)
            except (ValueError, TimeoutError):
                return PlainTextResponse('Formulaire illisible', 400, headers=LOGIN_HEADERS)
        if not hmac.compare_digest(normalise(form.get('code', [''])[0]).encode(), self.code):
            self.log['refused'] += 1
            for name in [k for k, v in self.errors.items() if not v or now-v[-1] >= 60]:
                del self.errors[name]
            who = self._visitor(req)
            for window in (self.errors[who], self.errors['*']):
                while window and now-window[0] >= 60:
                    window.popleft()
            if len(self.errors[who]) >= self.per_visitor or len(self.errors['*']) >= self.overall:
                return self._page(req, 429, 'Trop d’essais. Attends une minute avant de recommencer.')
            self.errors[who].append(now)
            self.errors['*'].append(now)
            return self._page(req, 401, 'Code incorrect. Vérifie chaque groupe de cinq caractères.')
        if len(self.sessions) >= MAX_SESSIONS:
            self.sessions.pop(min(self.sessions, key=lambda k: self.sessions[k]['seen']))
        token = secrets.token_urlsafe(32)      # new at every login: a planted cookie is never adopted
        self.sessions[hashlib.sha256(token.encode()).hexdigest()] = dict(until=now+LIFETIME, seen=now)
        self.log['accepted'] += 1
        response = RedirectResponse('/web/aujourdhui.html', 303, headers=LOGIN_HEADERS)
        response.set_cookie(self.cookie, token, max_age=LIFETIME, secure=self.secure, httponly=True, samesite='strict', path='/')
        return response
