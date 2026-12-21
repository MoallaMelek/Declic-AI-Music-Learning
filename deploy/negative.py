"""Offline integration tests against temporary profiles in a detached native stage."""
import io,json,os,secrets,site,sys,time,wave
from pathlib import Path
root=Path(sys.argv[1]).resolve()
if (root/'.git').exists() or not __debug__:raise SystemExit('Use an isolated stage and enable assertions')
sys.path.insert(0,str(root))
sys.path.append(site.getusersitepackages())
os.chdir(root)
host='jury-check.hf.space'
origin='https://'+host
key=secrets.token_urlsafe(32)
os.environ.update(HF_SPACE_HOST=host,JURY_PASSWORD=key,DECLIC_JURY_CPU_BASIC='1')
from deploy.gateway import create
from fastapi.testclient import TestClient
with TestClient(create(),base_url=origin,headers={'origin':origin}) as c:
    assert c.post('/jury-login',data={'key':key},follow_redirects=False).status_code==303
    learn='/api/learn/learners'
    for name in ['A-test','B-test']:c.post(learn,json={'name':name}).raise_for_status()
    a,b=[x['id'] for x in c.get(learn).json()['learners']]
    base='/api/atelier/'+a
    buf=io.BytesIO()
    with wave.open(buf,'wb') as f:
        f.setparams((1,2,16000,0,'NONE',''))
        f.writeframes(bytes(32000*5))
    def submit(data):
        return c.post(base+'/jobs',files={'clip':('sample.wav',data)},data={'options':json.dumps(dict(mode='audio',instrument='piano',title='Control'))})
    assert submit(b'invalid file format').status_code==415
    r=submit(buf.getvalue())
    assert r.status_code==202
    token=r.json()['token']
    path=base+'/jobs/'+token
    assert c.get('/api/atelier/'+b+'/jobs/'+token).status_code==404
    assert c.post('/api/ensemble/analyses',json={}).status_code==429
    assert c.get(base+'/history').status_code==200
    assert c.post(path+'/archive').status_code==409
    print('Invalid format, ownership, busy, history and premature archive checks passed',flush=True)
    for _ in range(150):
        row=c.get(path).json()
        if row['state'] not in ('working','queued'):break
        time.sleep(.5)
    assert row['state']=='failed' and 'result' not in row,row['state']
    assert c.delete(path).status_code==200 and c.get(path).status_code==404
    print('Silent input rejected, deleted token unavailable',flush=True)
