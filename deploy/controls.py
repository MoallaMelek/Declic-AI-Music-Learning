import secrets,sys,site
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
sys.path.append(site.getusersitepackages())
from deploy.gateway import Gate
from starlette.testclient import TestClient
from starlette.responses import PlainTextResponse
from axis7.o08_security import O08BodyLimit

async def target(scope,receive,send):
    await PlainTextResponse('ok')(scope,receive,send)

def run():
    secret=secrets.token_urlsafe(32)
    for host,scheme in [('jury.test','https'),('127.0.0.1:8766','http')]:
        origin=scheme+'://'+host
        gate=Gate(O08BodyLimit(target,max_bytes=8,prefixes=('/api/atelier',)),host,secret)
        c=TestClient(gate,base_url=origin)
        assert c.get('/').status_code==401
        for _ in range(12):
            assert c.get('/',auth=('jury','wrong')).status_code==401
        assert c.get('/',auth=('jury','wrong')).status_code==429
        c.auth=('jury',secret)
        assert c.get('/').status_code==200
        assert c.get('/',headers={'host':'other.test'}).status_code==421
        assert c.get('/docs').status_code==404
        assert c.get('/').headers['cache-control']=='private, no-store'
        assert c.post('/api/atelier',headers={'origin':'https://other.test'}).status_code==403
        c.headers['origin']=origin
        gate.busy=lambda:True
        for path in ('/api/atelier/test/jobs','/api/atelier/test/scan','/api/atelier/test/live',
                     '/api/ensemble/analyses','/api/coordination/analyses'):
            assert c.post(path).status_code==429
        assert c.get('/api/atelier/test/history').status_code==200
        assert c.post('/api/atelier/test/jobs/id/finish').status_code==200
        gate.busy=None
        assert c.post('/api/atelier',content=b'12345678').status_code==200
        assert c.post('/api/atelier',content=b'123456789').status_code==413
        assert c.post('/api/atelier',content=iter([b'12345',b'6789'])).status_code==413
        gate.upload_seconds=0
        assert c.post('/api/atelier',content=b'123').status_code==408
        c.close()
    print('Gateway controls passed for HTTPS and loopback')
if __name__=='__main__':run()
