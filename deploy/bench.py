import sys,site,os,secrets,time,statistics,hashlib
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
sys.path.append(site.getusersitepackages())
from deploy.gateway import create
from fastapi.testclient import TestClient
key=secrets.token_urlsafe(32)
os.environ.update(JURY_HOST='jury.test',JURY_PASSWORD=key)
os.environ.pop('SPACE_HOST',None)
with TestClient(create(),base_url='https://jury.test') as c:
    c.auth=('jury',key)
    times=[]
    for i in range(6):
        start=time.perf_counter()
        r=c.get('/api/ensemble/demo',headers={'accept-encoding':'gzip'})
        times.append(round(1000*(time.perf_counter()-start),2))
        assert r.status_code==200 and r.headers['content-encoding']=='gzip'
        digest=hashlib.sha256(r.content).hexdigest()
        if i==0: expected=digest
        assert expected==digest
    print('ms',times,'warm median',statistics.median(times[1:]),digest)
    assert c.get('/api/ensemble/demo',auth=None).status_code==401
