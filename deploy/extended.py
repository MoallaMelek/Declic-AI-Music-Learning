"""Local Windows sample bank only. Never copy these extra recordings into the Space."""
import sys,os,site,time,secrets,json,threading
from pathlib import Path
sys.path.append(site.getusersitepackages())
import psutil
root=Path(sys.argv[1]).resolve()
samples=Path(sys.argv[2]).resolve()
sys.path.insert(0,str(root))
os.chdir(root)
p=psutil.Process()
p.cpu_affinity([4,6])
key=secrets.token_urlsafe(32)
host='rehearsal.hf.space'
os.environ.update(HF_SPACE_HOST=host,JURY_PASSWORD=key)
from deploy.gateway import create
from fastapi.testclient import TestClient
origin='https://'+host
app=create()
c=TestClient(app,base_url=origin,headers={'origin':origin})
assert c.post('/jury-login',data={'key':key},follow_redirects=False).status_code==303
learn='/api/learn/learners'
assert c.get(learn).json()['learners']==[]
c.post(learn,json={'name':'Test'}).raise_for_status()
uid=c.get(learn).json()['learners'][0]['id']
base='/api/atelier/'+uid
peak=0
def sample():
    global peak
    while True:
        try:
            children=p.children(recursive=True)
            peak=max(peak,sum(t.memory_info().rss for t in [p,*children]))
        except psutil.Error:pass
        time.sleep(.5)
threading.Thread(target=sample,daemon=True).start()
def run(name):
    if name=='trio':
        demo=c.get('/api/ensemble/demo').json()
        body={k:demo[k] for k in ['piece','tempo_bpm','start_s','reference_name','reference_b64']}
        members=[{k:m[k] for k in ['name','part','audio_b64','instrument']} for m in demo['members']]
        r=c.post('/api/ensemble/analyses',json=dict(body,owner=uid,confirmed=True,members=members))
        r.raise_for_status()
        body=r.json()
        assert body['metrics'] and body['model_sha256'] and len(body['members'])==3
        return {'status':r.status_code,'members':len(body['members']),'events':len(body['events'])}
    if name=='scan':
        clip=next((samples/'pupitre/runtime/producers/omr-original/data').rglob('fur elise.png'))
        r=c.post(base+'/scan',content=clip.read_bytes(),headers={'content-type':'image/png'})
    else:
        files={}
        if name=='written':
            clip=samples/'take.wav'
            opts=dict(mode='audio',instrument='piano',written=True)
        if name=='posture':
            clip=samples/'posture1.mp4'
            opts=dict(mode='posture',instrument='violon')
        if name=='guitar':
            clip=samples/'gdata/acoustic_YourName_11.mp4'
            opts=dict(mode='guitar',instrument='guitare',chord='Am',points=[[x/409,y/230] for x,y in [(290,74),(290,94),(150,73),(150,97)]])
        if name=='hands':
            clip=samples/'scartake.mp4'
            opts=dict(mode='piano',instrument='piano',points=json.loads((samples/'scarlatti.json').read_text())['points'])
            files['performance']=('x.mid',(samples/'scarlatti.mid').read_bytes())
        files['clip']=('sample'+clip.suffix,clip.read_bytes())
        r=c.post(base+'/jobs',files=files,data={'options':json.dumps(dict(opts,title='Rehearsal'))})
    r.raise_for_status()
    path=base+'/jobs/'+r.json()['token']
    try:
        for _ in range(640):
            row=c.get(path).raise_for_status().json()
            if row['state']=='ready':break
            if row['state']=='failed':return {'failed':row.get('message')}
            time.sleep(.5)
        d=row['result']
        if name=='scan':return {k:d['review'][k] for k in ['models','symbols','staves','status']}
        if name=='written':return {'notes':len(d['notes']),'pitches':d.get('engraving',{}).get('pitches')}
        if name=='hands':return {'notes':len(d['notes']),'fingers':sum(bool(n.get('finger')) for n in d['notes'])}
        if name=='posture':return {'samples':len(d['posture']['samples'])}
        return {'positions':len(d['guitar']['positions'])}
    finally:c.delete(path)
for name in (sys.argv[3:] or ['trio','guitar','hands','posture','scan','written']):
    peak=0
    t=time.monotonic()
    try:result=run(name)
    except Exception as exc:result={'error':type(exc).__name__}
    print(name,round(time.monotonic()-t,2),round(peak/1e6),result,flush=True)
