"""Offline build check with a synthetic Space hostname, no Hub credentials or network."""
import os,secrets,site,sys
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
sys.path.append(site.getusersitepackages())
if not __debug__ or (root/'.git').exists():raise SystemExit('Use an isolated stage with checks enabled')
host='test-jury.hf.space'
origin='https://'+host
key=secrets.token_urlsafe(32)
os.environ.update(HF_SPACE_HOST=host,JURY_PASSWORD=key)
from deploy.gateway import create
from fastapi.testclient import TestClient
app=create()
with TestClient(app,base_url=origin,follow_redirects=False) as c:
    learn='/api/learn/learners'
    assert c.get('/healthz').status_code==200
    assert c.get('/',headers={'host':'other.test'}).status_code==421
    assert c.get(learn,auth=('jury',key)).status_code==401
    assert c.get('/').headers['cache-control']=='no-store'
    assert c.post('/jury-login',data={'key':key}).status_code==403
    c.headers.update({'origin':origin})
    assert c.post('/jury-login',data={'key':'x'*600}).status_code==413
    assert c.post('/jury-login',data={'key':'wrong'}).status_code==401
    r=c.post('/jury-login',data={'key':key})
    assert r.status_code==303
    assert all(v in r.headers['set-cookie'].lower() for v in ('secure','httponly','samesite=strict','path=/'))
    c.headers.update({'authorization':'Bearer test-only'})
    assert c.get('/web/aujourdhui.html').status_code==200
    assert c.get('/api/readiness').json()['ready']
    assert c.get(learn).json()['learners']==[]
    assert c.post(learn,json={'name':'Test'}).status_code in (200,201)
    assert c.post(learn,json={'name':'Test'},headers={'origin':'https://other.test'}).status_code==403
    assert c.get('/runtime/learning.sqlite').status_code==404
    app.until=0
    assert c.get(learn).status_code==401
print('Offline Space session and readiness OK')
