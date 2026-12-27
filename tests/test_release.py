"""Acceptance boundaries for non-graded practice. No external services or fitting."""
from copy import deepcopy
import json
import pytest
from scripts.measure_attacks import measure
from axis7.atelier import api, practice, worker
from test_learning import env, new_learner  # noqa: F401


def report(source,first=1,errors=(.1,.04,.13,.08,.07,.12),length=6):
    r=dict(instrument='piano',mode='audio',note_source='audio',reference_sha256='score',
           tempo_bpm=120,reference_part='P1',resources={'weights':'v1'},created_at='today',
           source_sha256=source,notes=[dict(start=first+i+dt,pitch=60+i) for i,dt in enumerate(errors) if dt is not None])
    practice.assess(r,[(first+i,60+i) for i in range(900)],first,first+length)
    return r


def test_window_precedes_limit_and_focus_uses_played_notes():
    r=report('a')
    assert r['reference_after_end']==894 and r['alignment']['expected']==6
    assert r['focus']['kind']=='repeat'
    assert r['focus']['start']==1 and r['focus']['last']==4
    assert r['notes'][1]['delta_ms']==40
    assert practice.reuse(r,.25)[-1]==(5.25,65)
    assert report('b',errors=(None,None,None,None,.03,.06))['focus']['kind']=='check'
    with pytest.raises(ValueError):
        practice.assess(r,[(10,64)],10,5)


def test_same_recording_cannot_be_progress():
    a=report('a')
    assert practice.comparison(a,report(next(iter(practice.URMP_DEMO))))['state']=='example'
    assert practice.comparison(a,a)['state']=='duplicate'
    assert practice.comparison(a,report('b',length=5))['state']=='length'
    assert practice.comparison(a,dict(report('b'),resources={}))['state']=='incompatible'
    assert practice.comparison(a,dict(report('b'),tempo_bpm=90))['state']=='incompatible'
    assert practice.comparison(a,report('b',errors=(.02,.01)))['state']=='limited'
    b=report('b',first=2,errors=(.02,.01,.01,.03,None,None))
    c=practice.comparison(a,b)
    assert c['state']=='compared' and c['common']==4 and c['after']==4 and c['before']==6
    assert (c['before_ms'],c['after_ms'])==(90,15)
    b['targets'][0][1]+=1
    assert practice.comparison(a,b)['state']=='incompatible'


def test_replay_is_profile_scoped_and_server_owned(env,monkeypatch):
    c,_,_=env
    a,b=new_learner(c,'A'),new_learner(c,'B')
    token,job=api.reserve(a,'Test')
    job.update(state='ready',result=report('a'))
    owner='/api/atelier/'+a
    other='/api/atelier/'+b
    uid=c.post(owner+'/jobs/'+token+'/archive').json()['id']
    api.expire(token)
    opts=dict(instrument='piano',mode='audio',title='Test',repeat_id=uid,first=2,bpm=300)
    files={'clip':('p.wav',b'RIFF1234WAVE')}
    def post(path,params=opts):
        return c.post(path+'/jobs',files=files,data={'options':json.dumps(params)})
    assert post(other).status_code==404
    assert post(owner,dict(opts,instrument='violon')).status_code==422
    assert post(owner,dict(opts,targets=[[1,2]])).status_code==422
    sent=[]
    monkeypatch.setattr(api.pool,'submit',lambda fn,t,j,f,o:sent.append(deepcopy(o)))
    monkeypatch.setattr(api,'status',lambda:{'missing':{'audio':[]}})
    response=post(owner)
    assert response.status_code==202,response.text
    api.expire(response.json()['token'])
    assert sent[0]['bpm']==120 and sent[0]['targets'][0]==(2,60)
    assert c.delete(owner+'/history/'+uid).status_code==200
    assert post(owner).status_code==404


def test_optical_never_archived_or_exported(env,monkeypatch):
    c,_,_=env
    a=new_learner(c,'A')
    base='/api/atelier/'+a
    monkeypatch.setattr(api.optical,'missing',lambda:['omr'])
    assert c.post(base+'/scan?detail=true',content=b'not an image').status_code==503
    monkeypatch.setattr(api.optical,'missing',lambda:[])
    assert c.post(base+'/scan',content=b'not an image').status_code==415
    token,job=api.reserve(a,'Test')
    job.update(state='ready',result={'mode':'optical','review':{'preview':'private'}})
    try:
        assert c.post(base+'/jobs/'+token+'/archive').status_code==422
        assert c.get(base+'/jobs/'+token+'/export/json').status_code==404
        assert c.get(base+'/history').json()==[]
    finally:
        api.expire(token)


def test_unverified_pose_refused(tmp_path,monkeypatch):
    monkeypatch.setattr(worker,'ASSETS',tmp_path)
    from axis7.atelier import integrity
    monkeypatch.setattr(integrity,'KNOWN',{})
    (tmp_path/'pose_landmarker_heavy.task').write_bytes(b'wrong')
    with pytest.raises(worker.Refusal):
        worker.provenance({'mode':'posture'})


def test_measured_attacks_require_same_pitch_and_one_to_one_matches():
    r=dict(notes=[dict(start=1.0,pitch=60),dict(start=2,pitch=54)])
    summary=measure(r,[(1,60),(1.02,60),(2,55)])
    assert summary['paired']==1 and summary['f1']==.4


def test_engraving_never_changes_performance_or_stores_preview(env):
    client,_,_=env
    learner=new_learner(client,'P')
    path='/api/atelier/'+learner
    token,job=api.reserve(learner,'Piano')
    result=report('take')
    for n in result['notes']:
        n.update(end=n['start']+.1,velocity=75)
    job.update(state='ready',result=result)
    try:
        url=path+'/jobs/'+token
        before=client.get(url+'/export/mid').content
        assert before.startswith(b'MThd')
        assert b'senza-misura' in client.get(url+'/export/musicxml').content
        result['engraving']={'xml':'<score-partwise/>','preview':'temporary'}
        assert client.post(url+'/archive').status_code==200
        stored=path+'/history/'+job['id']
        assert 'preview' not in client.get(stored).json()['engraving']
        assert client.get(stored+'/export/musicxml').content==b'<score-partwise/>'
        assert client.get(stored+'/export/mid').content==before
    finally:
        api.expire(token)


def test_every_program_started_in_isolated_mode_finds_the_packages_of_the_user():
    """The launchers use `python -I`, which hides the packages installed for one Windows account only."""
    import re
    from pathlib import Path
    root = Path(__file__).resolve().parents[1]
    started = set()
    for cmd in (root/'deploy').glob('*.cmd'):
        started |= {n.replace('\\', '/').removeprefix('release/') for n in re.findall(r'-I [^\n]*?"([^"]+\.py)"', cmd.read_text(encoding='utf8'))}
    started |= {'deploy/app_host.py', 'axis7/atelier/worker.py'}
    assert {'deploy/local.py', 'deploy/online.py'} <= started, started
    for name in started:
        source = (root/name).read_text(encoding='utf8')
        assert re.search(r'^ *sys\.path\.append\(site\.getusersitepackages\(\)\)', source, re.M), name
