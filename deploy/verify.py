"""Verify a fresh isolated session from an enrolled device. Only use your own approved WAV."""
import argparse,getpass,json,re,statistics,time
from pathlib import Path
import httpx

def exercise(client,wav):
    if wav.stat().st_size>48_000_000:raise ValueError('Clip exceeds 48 MB')
    data=wav.read_bytes()
    if data[:4]!=b'RIFF' or data[8:12]!=b'WAVE':raise ValueError('WAV required')
    learn='/api/learn/learners'
    if client.get(learn).raise_for_status().json()['learners']:raise ValueError('Use a fresh demo instance')
    client.post(learn,json={'name':'Demo'}).raise_for_status()
    uid=client.get(learn).raise_for_status().json()['learners'][0]['id']
    base='/api/atelier/'+uid
    start=time.monotonic()
    r=client.post(base+'/jobs',data={'options':json.dumps(dict(mode='audio',instrument='piano',title='Demo'))},
                  files={'clip':('demo.wav',data,'audio/wav')})
    r.raise_for_status()
    job=base+'/jobs/'+r.json()['token']
    latencies=[]
    while time.monotonic()-start<240:
        row=client.get(job).raise_for_status().json()
        if row['state']=='ready':break
        if row['state'] not in ('queued','working'):raise RuntimeError('Inference did not finish')
        t=time.monotonic()
        client.get(base+'/history').raise_for_status()
        latencies.append((time.monotonic()-t)*1000)
        time.sleep(.75)
    else:raise TimeoutError('Job deadline')
    notes=len(row['result']['notes'])
    if not notes:raise ValueError('No piano notes detected')
    elapsed=time.monotonic()-start
    for ext in ['mid','musicxml','json']:
        if len(client.get(job+'/export/'+ext).raise_for_status().content)<=40:raise ValueError(ext)
    client.delete(job).raise_for_status()
    print(json.dumps(dict(notes=notes,elapsed_s=round(elapsed,2),history_samples=len(latencies),
         median_history_ms=round(statistics.median(latencies),2) if latencies else None,exports=3)),flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('hostname')
    parser.add_argument('wav',type=Path)
    a=parser.parse_args()
    if not re.fullmatch(r'[a-z0-9-]+\.[a-z0-9-]+\.ts\.net',a.hostname):parser.error('Expected exact private DNS name')
    origin='https://'+a.hostname
    with httpx.Client(base_url=origin,headers={'origin':origin},trust_env=False,timeout=90,follow_redirects=False) as c:
        if c.get('/').status_code!=401:raise SystemExit('Authentication challenge missing')
        c.auth=('jury',getpass.getpass('Temporary jury key: '))
        if not c.get('/api/readiness').raise_for_status().json()['ready']:raise SystemExit('Not ready')
        exercise(c,a.wav)
