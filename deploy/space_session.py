"""Single-presenter login for a private Space. Never relay Hub credentials upstream."""
import asyncio,collections,hmac,re,secrets,time
from urllib.parse import parse_qs
from starlette.requests import Request
from starlette.responses import HTMLResponse,PlainTextResponse,RedirectResponse

FORM="""<!doctype html><html lang="fr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>DÉCLIC · Jury</title><main><h1>DÉCLIC</h1><form action="/jury-login" method="post">
<label>Accès jury <input type="password" name="key" autocomplete="off" required maxlength="128"></label>
<button>Entrer</button></form></main></html>"""
HEADERS={'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Frame-Options':'DENY',
         'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'"}

class SpaceSession:
    name='__Host-declic'
    def __init__(self,gate,password):
        if not re.fullmatch(r'[a-z0-9-]+\.hf\.space',gate.host) or not re.fullmatch(r'[A-Za-z0-9_-]{32,128}',password):
            raise ValueError('Expected native Space hostname and random URL-safe secret')
        self.gate,self.key=gate,password.encode()
        self.session=None
        self.until=0
        self.errors=collections.deque()

    async def __call__(self,scope,receive,send):
        if scope['type']!='http' or scope['path']=='/healthz':
            return await self.gate(scope,receive,send)
        req=Request(scope,receive)
        def deny(code):
            return PlainTextResponse('Accès limité',code,headers=HEADERS)(scope,receive,send)
        if req.headers.getlist('host')!=[self.gate.host]:return await deny(421)
        now=time.monotonic()
        while self.errors and now-self.errors[0]>=60:self.errors.popleft()
        if scope['path']=='/jury-login' and req.method=='POST':
            if req.headers.getlist('origin')!=[self.gate.origin]:return await deny(403)
            if len(self.errors)>=12:return await deny(429)
            if req.headers.get('content-type')!='application/x-www-form-urlencoded':return await deny(415)
            body=bytearray()
            try:
                async with asyncio.timeout(10):
                    async for chunk in req.stream():
                        if len(body)+len(chunk)>512:return await deny(413)
                        body.extend(chunk)
                form=parse_qs(body.decode('ascii'),max_num_fields=1)
            except (ValueError,TimeoutError):return await deny(400)
            if not hmac.compare_digest(form.get('key',[''])[0].encode(),self.key):
                self.errors.append(now)
                return await deny(401)
            self.session=secrets.token_urlsafe(32)
            self.until=time.monotonic()+5400
            r=RedirectResponse('/web/aujourdhui.html',303,headers=HEADERS)
            r.set_cookie(self.name,self.session,max_age=5400,secure=True,httponly=True,samesite='strict',path='/')
            return await r(scope,receive,send)
        if not self.session or now>=self.until or not hmac.compare_digest(req.cookies.get(self.name,'').encode(),self.session.encode()):
            if req.method=='GET' and scope['path'] in ('/','/web/aujourdhui.html'):
                return await HTMLResponse(FORM,headers=HEADERS)(scope,receive,send)
            return await deny(401)
        headers=[(k,v) for k,v in scope['headers'] if k not in (b'authorization',b'cookie')]
        await self.gate(dict(scope,headers=headers+[(b'authorization',self.gate.auth)]),receive,send)
