"""One language at a time: the whole app in English or in French, never both.

The pages and scripts exist twice (`web/` in French, `web/en/` in English, built by outils/anglais). The cookie
`declic_langue` says which one to serve; without it the app opens in English (DECLIC_LANGUE changes that default).
Sentences composed by the server stay in French in the code and in the databases. They are translated here, at the very
last moment, from `langue_en.json`: exact sentences, and sentences with blanks ("{0} notes sur {1}").
A sentence that is missing from the table is reported by `DECLIC_LANGUE_TRACE` and by the tests, never invented.
"""
import json
import os
import re
from functools import lru_cache
from http.cookies import CookieError, SimpleCookie
from pathlib import Path

COOKIE, LANGUAGES = 'declic_langue', ('en', 'fr')
WEB = Path(__file__).resolve().parents[1]/'web'
# Codes the page sends back or tests, and names chosen by people: never translated.
KEEP = {'id', 'instruments', 'value', 'code', 'key', 'kind', 'state', 'stage', 'skill', 'exercise', 'given', 'expected', 'instrument', 'name', 'learner', 'file',
        'filename', 'source_sha256', 'sha256', 'rule', 'rules', 'msg', 'guide', 'feedback_fr', 'tendency', 'mode', 'verdict', 'category', 'musicxml', 'audio'}
SPACES = str.maketrans({'\u00a0': ' ', '\u202f': ' ', "'": '’'})
# ... except the names of notes in an answer, and the musicians of our own examples.
NOTE = re.compile('(?:do|ré|mi|fa|sol|la|si)[♯♭]?')
SHOWN = {'given': NOTE, 'expected': NOTE, 'name': re.compile('Violon [12]|Alto|Flûte|Clarinette')}
ANY = '(?:«[^«»]*»|[^«»])'                # a title between « » is one piece, commas included
FRENCH = re.compile(r"[à-ÿÀ-ß«»œ]|\b(?:le|la|les|des|une|du|est|sont|pour|avec|dans|sur|pas|ton|tes|ta|cette|qui|que|plus|note|mesure)\b", re.I)


def default():
    return 'fr' if os.environ.get('DECLIC_LANGUE') == 'fr' else 'en'


def chosen(headers):
    raw = '; '.join(v.decode('latin-1') for k, v in headers if k == b'cookie')
    try:
        found = SimpleCookie(raw).get(COOKIE)
    except CookieError:
        found = None
    return found.value if found and found.value in LANGUAGES else default()


@lru_cache(1)
def table():
    data = json.loads((Path(__file__).with_name('langue_en.json')).read_text(encoding='utf8'))
    exact = {k.translate(SPACES): v for k, v in data['exact'].items()}
    exact = {k.strip(): v.strip() for k, v in exact.items()} | exact
    patterns = []
    for source, target in data['patterns']:
        parts = re.split(r'\{(\w+)\}', source.translate(SPACES))
        names, rule = [], ''
        for i, part in enumerate(parts):
            if i % 2 and part in names:
                rule += f'(?P=g{part})'
            elif i % 2:
                names.append(part)
                # Two blanks side by side: the second one is an addition that starts with a comma (", surtout mesure 3").
                before, after = i > 1 and not parts[i-1], i+2 < len(parts) and not parts[i+1]
                rule += f'(?P<g{part}>{f"(?:, {ANY}*?)?" if before else f"(?:(?!, ){ANY})*?" if after else f"{ANY}*?"})'
            else:
                rule += re.escape(part)
        patterns.append((sum(map(len, parts[::2])), re.compile(rule, re.S), target))
    return exact, sorted(patterns, key=lambda x: -x[0])


def number(text):
    text = re.sub(r'(?<=\d),(?=\d)', '.', text)
    return re.sub(r'(?<=\d) %', '%', text)


def _fill(target, found):
    def put(m):
        raw = found.group('g'+m[1])
        if m[2] is None:
            return translate(raw) or ', '.join(translate(part) or number(part) for part in raw.split(', '))
        one, many = m[2].split('|')
        return one if raw in ('', '1', '0') else many
    out = re.sub(r'\{(\w+)(?::([^{}]*\|[^{}]*))?\}', put, target)
    # "3 day(s)" -> "3 days"
    return re.sub(r'(\d+) (\w+)\((e?s)\)', lambda m: f'{m[1]} {m[2]}{"" if m[1] == "1" else m[3]}', out)


@lru_cache(8192)
def translate(text):
    """The English sentence, or None when the table does not know it."""
    clean = text.translate(SPACES)
    exact, patterns = table()
    if clean in exact:
        return exact[clean]
    if clean != clean.strip():
        inner = translate(clean.strip())
        return inner and clean[:len(clean)-len(clean.lstrip())]+inner+clean[len(clean.rstrip()):]
    small = clean[:1].lower()+clean[1:]
    if small != clean and small in exact:
        return exact[small][:1].upper()+exact[small][1:]
    if not re.search(r'[A-Za-zÀ-ÿ]{2}', clean):
        return None
    seconds = re.fullmatch(r'(\d+),(\d+) secondes?', clean)
    if seconds:
        return f'{seconds[1]}.{seconds[2]} seconds'
    for cut in re.finditer(r'(?<=[.!?»]) +', clean):
        left, right = translate(clean[:cut.start()]), translate(clean[cut.end():])
        if left and right:
            return f'{left} {right}'
    for length, rule, target in patterns:
        found = rule.fullmatch(clean)
        # A pattern that is almost only blanks must not swallow a sentence it does not know.
        if found and (length > 8 or all(translate(g) or not FRENCH.search(g) for g in found.groups())):
            return _fill(target, found)
    return None


def _trace(where, text):
    path = os.environ.get('DECLIC_LANGUE_TRACE')
    if path and FRENCH.search(text):
        with open(path, 'a', encoding='utf8') as f:
            f.write(json.dumps([where, text], ensure_ascii=False)+'\n')


def score(text):
    """A MusicXML file: only the name of each part is a sentence of ours."""
    return re.sub(r'(?<=<part-name>)[^<]+(?=</part-name>)', lambda m: translate(m[0]) or m[0], text)


def english(value, key=''):
    if isinstance(value, dict):
        return {k: english(v, k) for k, v in value.items()}
    if isinstance(value, list):
        return [english(v, key) for v in value]
    if key == 'musicxml' and isinstance(value, str):
        return score(value)
    if not isinstance(value, str) or not 1 < len(value) < 3000 or key in KEEP and not (key in SHOWN and SHOWN[key].fullmatch(value)):
        return value
    done = translate(value)
    if done is None:
        _trace(key, value)
        return value
    return done


class Langue:
    """Serves the English copy of a page, and translates the JSON answers, when the visitor reads English."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] != 'http':
            return await self.app(scope, receive, send)
        path, language = scope['path'], chosen(scope['headers'])
        if path.endswith('.html') or path == '/':
            page = 'index.html' if path == '/' else path.removeprefix('/web/')
            lab = path == '/' and os.environ.get('DECLIC_SURFACE') == 'labo'
            if language == 'en' and not lab and '/' not in page and (WEB/'en'/page).is_file():
                scope = {**scope, 'path': '/web/en/'+page, 'raw_path': b'/web/en/'+page.encode()}

            async def page_send(event):
                if event['type'] == 'http.response.start':
                    event = {**event, 'headers': [*event.get('headers', []), (b'vary', b'Cookie')]}
                await send(event)
            return await self.app(scope, receive, page_send)
        if language != 'en' or not path.startswith('/api/'):
            return await self.app(scope, receive, send)
        start, body, xml = None, bytearray(), False

        async def answer(event):
            nonlocal start, xml
            if event['type'] == 'http.response.start':
                kind = next((v for k, v in event.get('headers', []) if k.lower() == b'content-type'), b'')
                if not kind.startswith(b'application/json') and b'xml' not in kind:
                    return await send(event)
                start, xml = event, b'json' not in kind
                return
            if start is None or event['type'] != 'http.response.body':
                return await send(event)
            body.extend(event.get('body', b''))
            if event.get('more_body'):
                return
            data = bytes(body)
            try:
                data = (score(data.decode('utf8')) if xml else
                        json.dumps(english(json.loads(data)), ensure_ascii=False, separators=(',', ':'))).encode('utf8')
            except ValueError:
                pass
            headers = [(k, v) for k, v in start.get('headers', []) if k.lower() != b'content-length']
            await send({**start, 'headers': [*headers, (b'content-length', str(len(data)).encode())]})
            await send({'type': 'http.response.body', 'body': data})
        await self.app(scope, receive, answer)
