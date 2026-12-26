"""No fitting, real profiles, external services or camera access."""
import json
import time
from io import BytesIO
from xml.etree import ElementTree as ET

import mido
import pytest

from axis7.atelier import api, score
from axis7.atelier.worker import performed_midi
from axis7 import learning
from test_learning import env, new_learner  # noqa: F401


def notes():
    return [dict(pitch=p,start=t,end=t+.4,velocity=85) for p,t in [(60,0),(67,0),(61,.6),(60,1)]]


def test_performance_exports_retain_chords_pitch_and_clock():
    data = notes()
    raw = score.midi(data)
    decoded = performed_midi(raw)
    assert len(decoded) == len(data)
    for heard,expected in zip(decoded,data):
        assert heard == pytest.approx(expected,abs=1/1920)
    assert mido.MidiFile(file=BytesIO(raw)).ticks_per_beat == 960
    xml = ET.fromstring(score.musicxml(data))
    assert len(xml.findall('.//note')) == 4
    assert xml.find('.//backup') is not None
    assert xml.find('.//senza-misura') is not None
    assert xml.find('.//alter').text == '1'


def test_alignment_does_not_count_one_attack_twice_or_pair_wrong_pitches():
    data = notes()
    report = score.align([(0,67),(.2,60),(.35,61),(.97,60),(1,60),(1.2,71)],data,0)
    assert report['matched']==4
    assert report['extra']==[]
    assert [m['pitch'] for m in report['missing']]==[60,71]
    assert data[3]['delta_ms']==0 and data[2]['delta_ms']==250


def test_alignment_abstains_outside_tolerance():
    r=score.align([(10,60)],notes(),10)
    assert not r['matched'] and r['median_ms'] is None and r['mad_ms'] is None
    assert len(r['extra'])==4


@pytest.mark.parametrize('kind,changes,code',[
    ('audio',{'mode':'unknown'},422),('audio',{'title':''},422),('audio',{'first':-1},422),
    ('audio',{'with_pose':True},422),('piano',{'points':[[0,1]]},422),
    ('guitar',{'points':[[1,1]]*4,'chord':'Z'},422),('posture',{},503)])
def test_refuse_before_inference(env,kind,changes,code,monkeypatch,tmp_path):
    c,_,_=env
    uid=new_learner(c,'Test')
    monkeypatch.setattr(api,'assets',tmp_path/'missing')
    opt=dict(mode=kind,instrument='piano',title='test')
    opt.update(changes)
    data=b'RIFF1234WAVE' if kind=='audio' else b'1234ftypabcd'
    r=c.post('/api/atelier/'+uid+'/jobs',files={'clip':('x',data)},data={'options':json.dumps(opt)})
    assert r.status_code==code,r.text
    assert c.get('/api/atelier/'+uid+'/history').json()==[]


def test_reject_disguised_upload_and_cross_origin(env):
    c,_,_=env
    uid=new_learner(c,'Test')
    url='/api/atelier/'+uid+'/jobs'
    args=dict(files={'clip':('x.wav',b'<html>bad file</html>')},
              data={'options':json.dumps(dict(mode='audio',instrument='piano',title='test'))})
    assert c.post(url,**args).status_code==415
    assert c.post(url,headers={'origin':'https://other.invalid'},**args).status_code==403
    assert c.post(url,headers={'content-length':'50000000'}).status_code==413


def test_per_profile_archive_export_delete_and_no_grading(env):
    c,_,_=env
    a,b=new_learner(c,'A'),new_learner(c,'B')
    token,job=api.reserve(a,'Test')
    uid=job['id']
    job.update(state='ready',result=dict(id=uid,mode='guitar',title='Test',source_sha256='a'*64,
                                       guitar={'overlay':[[0,[[1,1]]]],'positions':[]}))
    owner,other=('/api/atelier/'+x for x in (a,b))
    path='/jobs/'+token
    try:
        assert c.get(other+path).status_code==404
        assert c.post(other+path+'/archive').status_code==404
        assert c.delete(other+path).status_code==404
        for _ in range(2):
            assert c.post(owner+path+'/archive').json()=={'id':uid}
        assert len(c.get(owner+'/history').json())==1
        assert c.get(other+'/history').json()==[]
        assert len(c.get('/api/learn/learners/'+a+'/export').json()['atelier'])==1
        assert c.get('/api/learn/learners/'+b+'/export').json()['atelier']==[]
        location='/history/'+uid
        assert 'overlay' not in c.get(owner+location).json()['guitar']
        assert c.get(other+location).status_code==404
        assert c.get(other+location+'/export/json').status_code==404
        assert c.delete(other+location).status_code==404
        assert c.get(owner+location+'/export/mid').status_code==404
        with learning.connect() as db:
            for table in ('items','mm_predictions','sessions','dl_predictions'):
                assert db.execute('SELECT count(*) FROM '+table).fetchone()[0]==0
        assert c.delete('/api/learn/learners/'+a).status_code==200
        assert c.get(owner+location).status_code==404
    finally:
        api.expire(token)


def test_cancel_and_bounded_queue(env):
    c,_,_=env
    uid=new_learner(c,'Test')
    batch=[api.reserve(uid,'Test') for _ in range(3)]
    try:
        with pytest.raises(api.HTTPException) as exc:
            api.reserve(uid,'overflow')
        assert exc.value.status_code==429
        token,job=batch[0]
        path='/api/atelier/'+uid+'/jobs/'+token
        assert c.post(path+'/archive').status_code==409
        assert c.delete(path).status_code==200
        assert job['cancel'].is_set()
        assert c.get(path).status_code==404
    finally:
        for token,_ in batch:
            api.expire(token)


def test_malformed_container_cannot_create_observations(env):
    c,_,_=env
    uid=new_learner(c,'Test')
    url='/api/atelier/'+uid
    r=c.post(url+'/jobs',files={'clip':('x.wav',b'RIFF1234WAVEbad')},
             data={'options':json.dumps(dict(mode='audio',instrument='piano',title='test'))})
    if r.status_code==503:
        pytest.skip('Audio resources absent')
    path=url+'/jobs/'+r.json()['token']
    try:
        for _ in range(300):
            status=c.get(path).json()
            if status['state']=='failed':
                break
            time.sleep(.1)
        assert status['state']=='failed'
        assert c.get(url+'/history').json()==[]
    finally:
        c.delete(path)


def test_integrity_and_live_handshake(env,tmp_path,monkeypatch):
    from axis7.atelier import worker
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(worker,'ASSETS',tmp_path)
    (tmp_path/'audio').mkdir()
    (tmp_path/'audio/oaf_key_release_best.pt').write_bytes(b'corrupt')
    with pytest.raises(worker.Refusal):
        worker.provenance({'mode':'audio'})
    c,_,_=env
    a,b=new_learner(c,'A'),new_learner(c,'B')
    monkeypatch.setattr(api,'assets',tmp_path)
    assert c.post('/api/atelier/'+a+'/live',json=dict(mode='posture',instrument='piano',title='Test')).status_code==503
    token,job=api.reserve(a,'Test')
    job.update(live=True,state='working',directory=tmp_path)
    try:
        import cv2
        import numpy as np
        raw=cv2.imencode('.jpg',np.full((48,64,3),60,dtype=np.uint8))[1].tobytes()
        suffix='/jobs/'+token
        owner='/api/atelier/'+a+suffix
        other='/api/atelier/'+b+suffix
        assert c.put(other+'/frame',content=raw).status_code==404
        assert c.put(owner+'/frame',content=b'bad').status_code==415
        assert c.put(owner+'/frame',content=raw).status_code==200
        frames=worker.live_frames()
        _,pixels=next(frames)
        assert pixels.shape==(48,64,3)
        assert not (tmp_path/'sample.jpg').exists()
        assert c.post(other+'/finish').status_code==404
        assert c.post(owner+'/finish').status_code==200
        assert list(frames)==[]
    finally:
        api.expire(token)


def test_chord_check_uses_only_visible_confident_fingers():
    from axis7.atelier.vision import chord_checks
    data = notes()
    for row in data:
        row.update(finger='R2',detector=.85)
    data[2].update(start=0,detector=.4)
    chord_checks(data,{'range':{},'sign':{'L':-1,'R':1}})
    assert [n.get('check') for n in data]==['same_finger','same_finger',None,None]


def test_detector_abstains_with_missing_hands():
    import numpy as np
    from axis7.atelier.vision import identify
    if api.status()['missing']['piano']:
        pytest.skip('Piano weights absent')
    data=notes()
    result=identify(data,np.full((100,2,21,3),np.nan))
    assert result['visible']==result['confident']==0
    assert all(r['verdict']=='not_visible' and 'finger' not in r for r in data)


def test_cross_report_requires_same_audio_and_owner(env):
    import hashlib
    c,_,_=env
    owner,other=new_learner(c,'A'),new_learner(c,'B')
    sha=hashlib.sha256(b'file-a').hexdigest()
    with learning.connect(write=True) as db:
        db.execute('INSERT INTO coordination_analyses VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
                   ('take',owner,'today','piano','Test',1,'ref','{}',json.dumps({'sha256':sha}),'[]','{}','model','schema'))
        for key,uid,digest in [('one',owner,sha),('two',other,sha),('three',owner,'different')]:
            db.execute('INSERT INTO atelier VALUES (?,?,?,?,?,?,?)',(key,uid,'today','Test','audio',digest,'{}'))
    url='/history?take=take'
    assert [r['id'] for r in c.get('/api/atelier/'+owner+url).json()]==['one']
    assert c.get('/api/atelier/'+other+url).status_code==404


def test_the_guitar_crop_is_shown_the_natural_way_and_points_still_come_back():
    import numpy as np
    from axis7.atelier.vision import natural_side
    crop = np.zeros((4, 8, 3), np.uint8)
    crop[1, 2] = 255
    turned, meta = natural_side(crop, (10., 20., 2., True, False))
    assert turned[1, 5].all() and meta == (10., 20., 2., False, False)
    again, back = natural_side(turned, meta)
    assert (again == crop).all() and back[3] is True


@pytest.mark.parametrize('size,turned', [((3840, 2160), 0), ((1280, 720), 0), ((720, 1280), 90)])
def test_4k_and_sideways_phone_videos_are_read_upright(tmp_path, monkeypatch, size, turned):
    """A 4K clip used to be refused, and a phone held upright used to be analysed lying down."""
    from fractions import Fraction
    import av
    import numpy as np
    from axis7.atelier import worker
    monkeypatch.chdir(tmp_path)
    monkeypatch.setattr(worker, 'progress', lambda *a, **k: None)
    w, h = size
    picture = np.zeros((h, w, 3), np.uint8)
    picture[:h//4] = 255                                   # white at the top of the stored picture
    with av.open('clip', 'w', format='mp4') as out:
        track = out.add_stream('mpeg4', rate=25)
        track.width, track.height, track.pix_fmt = w, h, 'yuv420p'
        for i in range(3):
            frame = av.VideoFrame.from_ndarray(picture, format='rgb24').reformat(format='yuv420p')
            frame.pts, frame.time_base = i, Fraction(1, 25)
            for packet in track.encode(frame):
                out.mux(packet)
        for packet in track.encode(None):
            out.mux(packet)
    if turned:
        monkeypatch.setattr(worker, 'upright', lambda frame: turned//90)
    got = [x for _, x in worker.frames()]
    assert len(got) == 3 and got[0].size <= 3*2073600
    if turned:
        assert got[0].shape[:2] == (w, h) and got[0][:, :10].mean() > 200 and got[0][:, -10:].mean() < 60
    else:
        assert got[0][:10].mean() > 200 and got[0][-10:].mean() < 60


def test_rotation_is_read_with_old_and_new_pyav():
    import struct
    from types import SimpleNamespace as N
    from axis7.atelier.worker import upright

    class Matrix:
        type = N(name='DISPLAYMATRIX')

        def __init__(self, a, b):
            self.raw = struct.pack('=9i', a, b, 0, -b, a, 0, 0, 0, 1 << 30)

        def __bytes__(self):
            return self.raw
    assert [upright(N(rotation=r)) for r in (0, 90, -90, 180)] == [0, 1, 3, 2]
    one = 65536
    assert [upright(N(side_data=[Matrix(*m)])) for m in ((one, 0), (0, -one), (0, one), (-one, 0))] == [0, 1, 3, 2]
    assert upright(N(side_data=[])) == 0


def test_the_skeleton_names_what_is_wrong_and_is_never_kept():
    import inspect
    import numpy as np
    from axis7.atelier import api
    from axis7.atelier.vision import parts_of, visible
    assert parts_of({}) == [] and parts_of({'items': []}) == []
    assert parts_of({'items': [('backfwd', 2, 'x'), ('sh', 1, 'y'), ('backside', 1, 'z'), ('head', 0, 'w')]}) == ['back', 'sh']
    assert visible(np.array([[.5, .25], [.5, .5], [1.4, .5]]), np.array([.9, .1, .9])) == [[.5, .25], None, None]
    # body landmarks belong to the moment: a saved take never holds them
    assert "k not in ('overlay','rules')" in inspect.getsource(api.archive)
