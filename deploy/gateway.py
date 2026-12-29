"""One invited operator per instance. Only run behind TLS with an exact origin."""
import asyncio
import base64
import collections
import hmac
import os
from pathlib import Path
import re
import tempfile
import time

from starlette.responses import PlainTextResponse

from axis7.langue import chosen


def same_site_write(values,origin):
    """A write must come from our own page. Recent browsers may omit Origin on same-origin requests, and then
    state Sec-Fetch-Site instead, a header no other site can set. A wrong or `null` Origin is always refused."""
    stated=values(b'origin')
    if stated:
        return stated==[origin.encode()]
    return values(b'sec-fetch-site')==[b'same-origin']


class Gate:
    def __init__(self, app, host, password):
        if not re.fullmatch(r'[a-z0-9.-]+(:[0-9]+)?',host) or len(password)<32:
            raise ValueError('Configure the external host and a random key of at least 32 characters')
        self.app=app
        self.move(host)
        self.demo_gzip={}      # one copy per language
        self.auth=b'Basic '+base64.b64encode(('jury:'+password).encode())
        self.failures=collections.deque()
        self.writes=collections.deque()
        self.frames=collections.deque()
        self.heavy=asyncio.Semaphore(1)
        self.uploads=asyncio.Semaphore(3)
        self.upload_seconds=120
        self.busy=None

    def move(self,host):
        """Follow a new public name after the tunnel reconnects. The credential does not change."""
        if not re.fullmatch(r'[a-z0-9.-]+(:[0-9]+)?',host):
            raise ValueError('Unexpected host')
        self.host=host
        self.origin=('http://' if re.fullmatch(r'127\.0\.0\.1:[0-9]+',host) else 'https://')+host

    async def __call__(self,scope,receive,send):
        if scope['type']=='lifespan':
            return await self.app(scope,receive,send)
        if scope['type']!='http':
            return await send({'type':'websocket.close','code':1008})
        async def safe(event):
            if event['type']=='http.response.start':
                keep=b'private, no-store'
                # Program files only. Pages, API answers, exports and recordings are never kept by a browser.
                if (event['status'] in (200,206,304) and scope['path'].startswith('/web/')
                        and scope['path'].rsplit('.',1)[-1] in ('js','css','woff2','svg','png','jpg','ico')):
                    query=scope.get('query_string',b'')
                    keep=(b'private, max-age=31536000, immutable' if re.fullmatch(rb'v=[0-9a-f]{12}',query)
                          else b'private, max-age=604800' if scope['path'].endswith('.woff2') else b'private, no-cache')
                elif scope['path'].startswith('/web/') and scope['path'].endswith('.html'):
                    keep=b'private, no-cache'
                event['headers']=[(k,v) for k,v in event.get('headers',[]) if k.lower()!=b'cache-control']+[
                    (b'cache-control',keep),(b'x-content-type-options',b'nosniff'),
                    (b'referrer-policy',b'same-origin'),(b'x-frame-options',b'DENY'),
                    (b'permissions-policy',b'camera=(self), microphone=(self)'),
                    (b'content-security-policy',b"frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'")]
            await send(event)
        def refuse(code):
            extra={'WWW-Authenticate':'Basic realm="DECLIC jury"'} if code==401 else {}
            return PlainTextResponse('Accès limité',code,headers=extra)(scope,receive,safe)
        method,path=scope['method'],scope['path']
        if path=='/healthz' and method=='GET':
            return await PlainTextResponse('ok')(scope,receive,safe)
        headers=scope['headers']
        def values(name):
            return [v for k,v in headers if k==name]
        if values(b'host')!=[self.host.encode()]:
            return await refuse(421)
        if self.host.endswith('.trycloudflare.com') and values(b'x-forwarded-proto')!=[b'https']:
            return await refuse(403)
        now=time.monotonic()
        for window in (self.failures,self.writes,self.frames):
            while window and now-window[0]>=60:
                window.popleft()
        auth=values(b'authorization')
        if len(auth)!=1 or not hmac.compare_digest(auth[0],self.auth):
            if auth:
                if len(self.failures)>=12:
                    return await refuse(429)
                self.failures.append(now)
            return await refuse(401)
        if path.startswith(('/docs','/redoc','/openapi.json')) or path in ('/api/simulate',):
            return await refuse(404)
        if values(b'sec-fetch-site')==[b'cross-site'] and path!='/':
            return await refuse(403)
        if method not in ('GET','HEAD'):
            if not same_site_write(values,self.origin):
                return await refuse(403)
            frames=method=='PUT' and path.startswith('/api/atelier/') and path.endswith('/frame')
            window=self.frames if frames else self.writes
            if len(window)>=(600 if frames else 180):
                return await refuse(429)
            window.append(now)
        clean=[(k,v) for k,v in headers if k not in (b'authorization',b'host',b'origin',b'cookie')]
        # The only cookies the application may read: the key of a profile protected by a personal code, and the language.
        clean+=[(k,v) for k,v in headers if k==b'cookie' and re.fullmatch(rb'declic_(ouvert=[\w-]{20,64}|langue=(en|fr))',v)]
        inner=dict(scope,headers=clean+[(b'host',b'localhost')],scheme='https')
        async def run():
            await self.app(inner,receive,safe)
        # Only the immutable bundled trio input. Never cache a prediction or profile.
        if (method=='GET' and path=='/api/ensemble/demo' and not scope.get('query_string')
                and not values(b'range') and len(values(b'accept-encoding'))==1
                and b'gzip' in [x.strip() for x in values(b'accept-encoding')[0].split(b',')]):
            language=chosen(clean)
            if language in self.demo_gzip:
                from starlette.responses import Response
                return await Response(self.demo_gzip[language],media_type='application/json',
                    headers={'Content-Encoding':'gzip','Vary':'Accept-Encoding'})(scope,receive,safe)
            eligible=False
            async def capture(event):
                nonlocal eligible
                if event['type']=='http.response.start':
                    h=dict(event['headers'])
                    eligible=(event['status']==200 and h.get(b'content-encoding')==b'gzip'
                              and b'set-cookie' not in h and h.get(b'content-type')==b'application/json')
                elif event['type']=='http.response.body' and eligible:
                    if not event.get('more_body') and len(event['body'])<=10_000_000:
                        self.demo_gzip[language]=event['body']
                    eligible=False
                await safe(event)
            return await self.app(inner,receive,capture)
        if method in ('GET','HEAD'):
            return await run()
        admission=method=='POST' and (
            path.rstrip('/') in ('/api/coordination/analyses','/api/ensemble/analyses')
            or re.fullmatch(r'/api/atelier/[^/]+/(jobs|scan|live)/?|/api/morceaux/[^/]+/[^/]+/ecoute/?',path))
        if admission and self.busy and self.busy():
            return await refuse(429)
        limit=self.heavy if admission or path.startswith(('/api/coordination','/api/ensemble')) else self.uploads
        if limit.locked():
            return await refuse(429)
        async with limit:
            # O08BodyLimit consumes these uploads before dispatching the route.
            if not path.startswith(('/api/atelier','/api/morceaux','/api/coordination','/api/ensemble')):
                return await run()
            deadline=time.monotonic()+self.upload_seconds
            expired=False
            complete=False
            async def bounded():
                nonlocal expired,complete
                if complete:
                    return await receive()
                try:
                    msg=await asyncio.wait_for(receive(),max(0,deadline-time.monotonic()))
                except asyncio.TimeoutError:
                    expired=True
                    return {'type':'http.disconnect'}
                complete=not msg.get('more_body',False)
                return msg
            await self.app(inner,bounded,safe)
            if expired:
                return await refuse(408)


def create():
    space=os.environ.get('HF_SPACE_HOST') or os.environ.get('SPACE_HOST')
    host=space or os.environ['JURY_HOST']
    password=os.environ.pop('JURY_PASSWORD')
    # Never import the personal server before its two databases have been replaced.
    keep=os.environ.get('JURY_DATA')
    data=Path(keep) if keep else Path(tempfile.mkdtemp(prefix='jury-db-'))
    data.mkdir(parents=True,exist_ok=True)
    os.environ.update(DECLIC_LEARNING_DB=str(data/'learning.sqlite'),DECLIC_EVENTS_DB=str(data/'events.sqlite'),
                      DECLIC_OMR_ROOT=str(Path(__file__).resolve().parents[1]/'runtime/producers/omr-original'),
                      DECLIC_SURFACE='app',DO_NOT_TRACK='1',HF_HUB_OFFLINE='1',OMP_NUM_THREADS='2',MKL_NUM_THREADS='2',OPENBLAS_NUM_THREADS='1')
    import atexit,shutil
    if not keep:
        atexit.register(shutil.rmtree,data,ignore_errors=True)
    from axis7.server import app
    from axis7.atelier.api import status
    inventory=status()
    if any(inventory['missing'].values()) or inventory['optical_missing'] or not inventory['engraving']:
        raise RuntimeError('Incomplete jury runtime: '+str(inventory))
    from starlette.middleware.gzip import GZipMiddleware
    gate=Gate(GZipMiddleware(app,minimum_size=4096,compresslevel=2),host,password)
    from axis7.atelier.api import lock,jobs
    def busy():
        with lock:
            return any(job['state'] in ('queued','working') for job in jobs.values())
    gate.busy=busy
    if space:
        from deploy.space_session import SpaceSession
        return SpaceSession(gate,password)
    code=os.environ.pop('JURY_CODE',None)
    if code:
        from deploy.jury_session import JurySession,content_policy
        return JurySession(gate,code,content_policy(Path(__file__).resolve().parents[1]/'web'),
                           keep=[x for x in os.environ.get('JURY_KEEP_PROFILES','').split(',') if x])
    return gate
