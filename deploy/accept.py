"""Isolated, offline acceptance on a staged deployment, never on a personal store."""
import os,sys,time,site,secrets,statistics,json
from pathlib import Path

root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
sys.path.append(site.getusersitepackages())
start=time.monotonic()
os.environ.pop('SPACE_HOST',None)
os.environ.pop('HF_SPACE_HOST',None)
key=secrets.token_urlsafe(32)
os.environ.update(JURY_PASSWORD=key,JURY_HOST='jury.test')
from deploy.gateway import create
app=create()
from fastapi.testclient import TestClient
import psutil
process=psutil.Process()
origin='https://jury.test'
client=TestClient(app,base_url=origin)
def check(r,status=200):
    assert r.status_code==status,(r.status_code,r.text[:100])
    return r
for path in ['/','/api/learn/learners','/web/labo.html','/api/ensemble/demo']:
    check(client.get(path),401)
client.auth=('jury',key)
check(client.get('/',headers={'Host':'wrong.test'}),421)
learn='/api/learn/learners'
for headers in [{},{'Origin':'https://other.test'}]:
    check(client.post(learn,json={'name':'Test'},headers=headers),403)
client.headers['Origin']=origin
assert check(client.get(learn)).json()['learners']==[]
print('cold s',round(time.monotonic()-start,2),flush=True)
for path in ['/','/api/readiness','/api/science/overview','/web/labo.html','/api/atelier/status']:
    r=check(client.get(path))
    print(path,r.status_code, r.json() if 'atelier' in path else '',flush=True)
check(client.get('/runtime/learning.sqlite'),404)
check(client.get('/openapi.json'),404)
demo='/api/ensemble/demo'
plain=check(client.get(demo,headers={'Accept-Encoding':'identity'}))
packed=check(client.get(demo,headers={'Accept-Encoding':'gzip'}))
assert packed.content==plain.content
print('demo bytes plain/gzip',len(plain.content),packed.headers['content-length'],flush=True)
assert client.post(learn,json={'name':'Test jury'}).status_code in (200,201)
uid=client.get(learn).json()['learners'][0]['id']
base='/api/atelier/'+uid
check(client.post(base+'/scan',content=b'invalid'),415)
print('access, isolation and validation OK',flush=True)
if len(sys.argv)>1:
    file=Path(sys.argv[1])
    violin=file.name!='take.wav'
    options=dict(mode='audio',instrument='violon' if violin else 'piano',title='Essai')
    files={'clip':('take.wav',file.read_bytes())}
    if violin:
        options.update(reference_part='P1',bpm=115.9,first=3.11,with_coordination=True)
        files['reference']=('p.mid',(root/'runtime/demo-ensemble/Sco_13_Hark_vn_vn_va.mid').read_bytes())
    start=time.monotonic()
    token=check(client.post(base+'/jobs',data={'options':json.dumps(options)},files=files),202).json()['token']
    path=base+'/jobs/'+token
    latencies=[]
    peak=cpu=0
    affinity=set()
    while True:
        row=check(client.get(path)).json()
        if row['state']=='ready':break
        assert row['state'] in ('queued','working'),row.get('message')
        now=time.monotonic()
        check(client.get(base+'/history'))
        latencies.append((time.monotonic()-now)*1000)
        try:
            children=process.children(recursive=True)
            if hasattr(process,"cpu_affinity"):
                for child in children:affinity.update(child.cpu_affinity())
            peak=max(peak,sum(p.memory_info().rss for p in [process,*children]))
            cpu=max(cpu,sum(sum(p.cpu_times()[:2]) for p in children))
        except psutil.Error:pass
        time.sleep(.5)
    print('observed child CPUs',sorted(affinity),flush=True)
    result=row['result']
    print('seconds,peak RSS MB,child CPU seconds,median history ms,notes',time.monotonic()-start,peak/1e6,cpu,statistics.median(latencies),len(result['notes']))
    import hashlib
    for field in ('notes','coordination'):
        if field in result:
            print(field,'sha256',hashlib.sha256(json.dumps(result[field],sort_keys=True).encode()).hexdigest())
    if violin:print('GraphNet',result['coordination']['summary']['notes'])
    check(client.post(path+'/archive'))
    for ext in ('mid','musicxml','json'):
        assert len(check(client.get(path+'/export/'+ext)).content)>40
    check(client.delete(path))
    assert len(check(client.get(base+'/history')).json())==1
    print('exports and archive OK')
