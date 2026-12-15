"""No training. Integration checks run only with the local inference kit and URMP demo."""
from io import BytesIO
import json
import statistics
import time
import wave
from xml.etree import ElementTree as ET

import mido
import pytest

from axis7.atelier import api, notation, score
from test_learning import env, new_learner  # noqa: F401

OPTS = dict(mode='audio', instrument='violon', title='Violon 1')
DEMO = api.ROOT/'runtime/demo-ensemble'


def upload(client, owner, data, ref=None, **params):
    files = {'clip': ('take.wav', data)}
    if ref:
        files['reference'] = ('expected.mid', ref)
    return client.post(owner+'/jobs', files=files, data={'options':json.dumps({**OPTS, **params})})


def wait(client, url, owner):
    start = time.monotonic()
    samples = []
    stages = set()
    while time.monotonic()-start < 315:
        state = client.get(url).json()
        stage = state.get('progress', {}).get('stage')
        if stage and stage not in stages:
            stages.add(stage)
            print(stage, round(time.monotonic()-start, 2), flush=True)
        if state['state'] in ('ready','failed'):
            if samples:
                print('wall, history count, median ms, max ms:', round(time.monotonic()-start, 2),
                      len(samples), round(statistics.median(samples),2), round(max(samples),2), flush=True)
            return state
        before = time.monotonic()
        assert client.get(owner+'/history').json() == []
        samples.append(1000*(time.monotonic()-before))
        time.sleep(.55)
    pytest.fail('Worker timeout')


def test_separate_clocks_and_voices():
    notes = [dict(start=.041,end=2.431,pitch=p,velocity=90) for p in (60,64)]
    notes.append(dict(start=.4,end=.93,pitch=67,velocity=70))
    raw = json.dumps(notes)
    grid = notation.describe(notes,120,'4/4')
    assert json.dumps(notes)==raw and grid['origin_s']==.041 and grid['events'][0][0]==0
    root = ET.fromstring(notation.xml(grid))
    assert root.find('.//backup') is not None and root.find('.//chord') is not None
    assert root.find('.//rest') is not None and root.find('.//tie') is not None
    assert root.findtext('.//midi-program')=='41'
    assert notation.describe(notes[:1],None,'6/8')['source']=='fallback'
    assert score.midi(notes)!=score.midi(notes,'violon')


def test_validation(env, monkeypatch, tmp_path):
    c,_,_ = env
    owner='/api/atelier/'+new_learner(c,'A')
    monkeypatch.setattr(api,'assets',tmp_path)
    assert 'musc_urmp_heads (1).pt' in api.status()['missing']['violin']
    assert upload(c,owner,b'not audio at all').status_code==415
    for params,code in [({},503),({'meter':'9/0'},422),({'with_coordination':True},422),
                        ({'instrument':'guitare'},422),({'notation_bpm':-1},422)]:
        assert upload(c,owner,b'RIFF1234WAVE',**params).status_code==code


def installed():
    if api.status()['missing']['violin']:
        pytest.skip('Install the local violin kit')


def test_real_urmp(env):
    installed()
    if not (DEMO/'demo.json').exists():
        pytest.skip('Local URMP demo required')
    c,_,_ = env
    owner, other = ['/api/atelier/'+new_learner(c,x) for x in ('A','B')]
    meta=json.loads((DEMO/'demo.json').read_text(encoding='utf8'))
    data=(DEMO/meta['members'][0]['audio_name']).read_bytes()
    ref=(DEMO/meta['reference_name']).read_bytes()
    response=upload(c,owner,data,ref,reference_part='P1',first=meta['start_s'],bpm=meta['tempo_bpm'],
                    with_coordination=True,notation_bpm=meta['tempo_bpm'])
    assert response.status_code==202,response.text
    token=response.json()['token']
    path='/jobs/'+token
    try:
        assert c.get(other+path).status_code==404
        state=wait(c,owner+path,owner)
        assert state['state']=='ready',state.get('message')
        r=state['result']
        print(len(r['notes']),r['inference_s'],r['elapsed_s'],r['missing'],r['alignment']['matched'],
              r['alignment']['expected'],r['alignment']['median_ms'],r['notation']['median_shift_ms'],
              r.get('coordination',{}).get('summary'),flush=True)
        assert r['alignment']['matched']>0 and not r['graded']
        assert r['demonstration'] and r['title'].startswith('Exemple URMP')
        assert r['models']['audio'].endswith(('CPU','CUDA'))
        assert r['coordination']['audio']['sha256']==r['source_sha256']
        assert r['reference_part']=='P1' and r['notation']['events'][0][0]==0
        saved='/history/'+c.post(owner+path+'/archive').json()['id']
        assert c.get(other+saved).status_code==404
        exports={}
        for ext in ('musicxml','mid','json'):
            suffix='/export/'+ext
            assert c.get(other+saved+suffix).status_code==404
            exports[ext]=c.get(owner+saved+suffix).content
            assert exports[ext]==c.get(owner+path+suffix).content
        xml=ET.fromstring(exports['musicxml'])
        assert len(xml.findall('.//measure'))>1
        assert json.loads(exports['json'])['notes']==r['notes']
        messages=list(mido.MidiFile(file=BytesIO(exports['mid'])))
        assert any(m.type=='program_change' and m.program==40 for m in messages)
        t=0
        onsets=[]
        for m in messages:
            t+=m.time
            if m.type=='note_on':
                onsets.append(t)
        assert onsets==pytest.approx([n['start'] for n in r['notes']],abs=.00027)
        assert c.delete(other+saved).status_code==404
        assert c.delete(owner+saved).status_code==200
        assert c.get(owner+saved).status_code==404
    finally:
        api.expire(token)


def test_silent_and_corrupt(env):
    installed()
    c,_,_ = env
    owner='/api/atelier/'+new_learner(c,'A')
    buf=BytesIO()
    with wave.open(buf,'wb') as f:
        f.setparams((1,2,16000,0,'NONE',''))
        f.writeframes(bytes(32000))
    for data,reason in [(buf.getvalue(),'silencieux'),(b'RIFF1234WAVEbad','illisible')]:
        token=upload(c,owner,data).json()['token']
        try:
            state=wait(c,owner+'/jobs/'+token,owner)
            assert state['state']=='failed' and reason in state['message']
        finally:
            api.expire(token)


def test_same_audio_different_part_is_not_same_reference(env):
    from axis7 import learning
    c,_,_ = env
    owner=new_learner(c,'A')
    ref=dict(part='P1',sha256='expected',tempo_bpm=120,start_s=1)
    with learning.connect(write=True) as db:
        db.execute('INSERT INTO coordination_analyses VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
                   ('take',owner,'today','violon','Test',1,'expected',json.dumps(ref),
                    json.dumps({'sha256':'clip'}),'[]','{}','model','schema'))
        for part in ('P1','P2'):
            report=dict(instrument='violon',reference_sha256='expected',reference_part=part,
                        tempo_bpm=120,alignment={'matched':4,'first_s':1})
            db.execute('INSERT INTO atelier VALUES (?,?,?,?,?,?,?)',
                       (part,owner,'today','Test','audio','clip',json.dumps(report)))
    rows=c.get('/api/atelier/'+owner+'/history?take=take').json()
    assert {r['id']:r['same_reference'] for r in rows}=={'P1':True,'P2':False}


def test_missing_graph_preserves_transcription(tmp_path,monkeypatch):
    from axis7.atelier import worker
    from axis7 import coordination_service as graph
    import soundfile as sf
    import numpy as np
    monkeypatch.chdir(tmp_path)
    sf.write('clip',np.ones(64000)*.1,16000,format='WAV')
    def unavailable(*args):
        raise graph.Refused('modele_indisponible','Absent')
    monkeypatch.setattr(graph,'analyze',unavailable)
    report=dict(notes=[{'start':.123}],duration_s=4,missing=[])
    worker.compare_coordination(report,[(.1,61)])
    assert report['notes'][0]['start']==.123 and 'coordination' not in report
    assert 'Absent' in report['missing'][0]


@pytest.mark.parametrize('fmt',['WAV','FLAC','MP3'])
def test_decode_stereo(tmp_path,fmt):
    import numpy as np
    import soundfile as sf
    from axis7.atelier.violin import decode
    if fmt not in sf.available_formats():
        pytest.skip('Unsupported libsndfile')
    path=tmp_path/'clip'
    x=.4*np.sin(2*np.pi*440*np.arange(24000)/24000)
    sf.write(path,np.column_stack((x,x)),24000,format=fmt)
    assert len(decode(path))==44100
