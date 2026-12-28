"""Local, single-user Pupitre. Capabilities for transient jobs, explicit archival per learner."""

import importlib.util
import json
import logging
import os
import re
from pathlib import Path
import secrets
import shutil
import subprocess
import sys
import tempfile
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field, ValidationError
from starlette.datastructures import UploadFile

from .. import learning
from ..data import ROOT
from . import score, media, notation, practice, optical, engraving, suivi
from .integrity import KNOWN

router = APIRouter(prefix='/api/atelier',tags=['atelier'])
assets = ROOT/'runtime/atelier'
pool = ThreadPoolExecutor(max_workers=1,thread_name_prefix='atelier')
jobs = {}
lock = threading.RLock()
logger = logging.getLogger('atelier')
TTL = 900
CHORDS = ('C','G','D','A','E','Am','Em','Dm','E7','A7','D7','G7','Cmaj7','Fmaj7','Cadd9')
REQUIRED = {
    'violin':[p for p in KNOWN if p.startswith('violin/')],
    'audio':['audio/oaf_key_release_best.pt'],
    'piano':['hand_landmarker.task','piano/pipeline_config.json','piano/m1_best.pt','piano/m2_best.pt',
             'piano/best_model.pt','piano/prior_best.pt','piano/reach.json'],
    'guitar':['guitar/tipnet_resnet34_v3.pt','guitar/guitar_infer.py','guitar/guitar_core.py','guitar/tipnet.py'],
    'posture':['pose_landmarker_heavy.task','posture/coach.py','posture/extract.py','posture/live.py',
               'posture/seuils.py','posture/deep_opinion.py','posture/data.py','posture/model.py']
}
MODULES = {'violin':['soundfile','torch','torchaudio','scipy','mido'],'audio':['soundfile','torchaudio','mido'],'guitar':['av','cv2','torchvision'],
           'piano':['av','cv2','mediapipe','mido'],'posture':['av','cv2','mediapipe']}


class Options(BaseModel):
    model_config = ConfigDict(extra='forbid',allow_inf_nan=False)
    mode: Literal['audio','guitar','piano','posture']
    instrument: Literal['piano','guitare','violon','batterie']
    title: str = Field(min_length=1,max_length=80)
    points: list[tuple[float,float]] = Field(default_factory=list,max_length=4)
    chord: str | None = None
    bpm: float | None = Field(default=None,ge=20,le=320)
    first: float = Field(default=0,ge=0,le=180)
    written: bool = False
    with_pose: bool = False
    reference_part: str | None = Field(default=None,min_length=1,max_length=80)
    notation_bpm: float | None = Field(default=None,ge=20,le=320)
    meter: Literal['2/4','3/4','4/4','6/8'] = '4/4'
    with_coordination: bool = False
    repeat_id: str | None = Field(default=None,pattern=r'^[a-f0-9]{32}$')
    sent: str | None = Field(default=None,pattern=r'^[a-f0-9]{32}$')          # a large take already sent in pieces


@router.get('/status')
def status(warm:bool=False):
    if warm:
        spare.prepare()      # the page is open: have a process ready before the first recording
    return {'engraving':engraving.available(),'chords': CHORDS,'optical_missing':optical.missing(),'missing': {
        k:[p.split('/')[-1] for p in paths if not (assets/p).is_file()] +
          [m for m in MODULES[k]+['multipart'] if importlib.util.find_spec(m) is None]
        for k,paths in REQUIRED.items()}}


@router.get('/avancement/{token}')
def advance(token:str):
    """How far a single-request analysis is. The page polls it while it waits for the answer."""
    return {'percent':suivi.percent(token)}


def check_profile(learner):
    with learning.connect() as db:
        learning._learner(db,learner)


def expire(token):
    with lock:
        job=jobs.pop(token,None)
    if job and job.get('made'):
        try:
            Path(job['made']).unlink(missing_ok=True)
        except OSError:
            pass                                     # Windows: still being sent. The folder goes with the program.


def _worker_environment():
    return {**os.environ,'OMP_NUM_THREADS':'2','MKL_NUM_THREADS':'2','OPENBLAS_NUM_THREADS':'1','DO_NOT_TRACK':'1'}


def _launch(cwd,*wait):
    """One disposable process per job. With --wait it loads its libraries, then waits for the folder to work in."""
    return subprocess.Popen([sys.executable,'-I','-B','-X','utf8',str(Path(__file__).with_name('worker.py')),*wait],
                            cwd=cwd,stdin=subprocess.PIPE,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,
                            creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0),env=_worker_environment())


class Spare:
    """A single process kept ready. It never sees two jobs: it is used once, then replaced."""
    def __init__(self):
        self.lock,self.proc,self.closed=threading.Lock(),None,False

    def prepare(self):
        with self.lock:
            if not self.closed and (self.proc is None or self.proc.poll() is not None):
                try:
                    self.proc=_launch(ROOT,'--wait')
                except OSError:
                    self.proc=None

    def take(self,folder):
        with self.lock:
            proc,self.proc=self.proc,None
        if proc:
            try:
                if proc.poll() is None:
                    proc.stdin.write((json.dumps(str(folder))+'\n').encode('utf8'))
                    proc.stdin.close()
                    return proc
            except OSError:
                pass
            proc.kill()
            proc.wait()
        return _launch(folder)

    def close(self):
        with self.lock:
            proc,self.proc,self.closed=self.proc,None,True
        if proc:
            proc.kill()
            proc.wait()


spare=Spare()
import atexit
atexit.register(spare.close)


def run(token,job,files,options):
    try:
        with tempfile.TemporaryDirectory(prefix='declic-') as directory:
            base = Path(directory)
            for key,data in files.items():
                if isinstance(data,Path):
                    try:
                        os.link(data,base/key)
                    except OSError:                  # another disk, or a file system without links
                        shutil.copyfile(data,base/key)
                else:
                    (base/key).write_bytes(data)
            files.clear()
            (base/'options.json').write_text(json.dumps(options),encoding='utf8')
            if job['cancel'].is_set():
                return
            if options.get('live'):
                job['directory']=base
            job['state']='working'
            start = time.monotonic()
            # Async jobs are polled independently. Keep live sessions on the original budget.
            slow_cpu = os.environ.get('DECLIC_JURY_CPU_BASIC') == '1' and not options.get('live')
            deadline_seconds = 180 if options.get('live') or options['mode'] in ('optical','follow') and not slow_cpu else 900
            with spare.take(base) as proc:
                while proc.poll() is None:
                    if job['cancel'].wait(.08) or time.monotonic()-start>deadline_seconds:
                        proc.kill()
                        proc.wait()
                        if (base/'fallback.json').exists() and not job['cancel'].is_set():
                            break
                        job.update(state='failed',message='Délai dépassé. Essaie une prise plus courte.')
                        return
                    try:
                        job['progress']=json.loads((base/'progress.json').read_text(encoding='utf8'))
                    except (OSError,ValueError):
                        pass
            job.pop('directory',None)
            if proc.returncode and (base/'fallback.json').exists() and not job['cancel'].is_set():
                os.replace(base/'fallback.json',base/'result.json')
            elif proc.returncode:
                progress=json.loads((base/'progress.json').read_text(encoding='utf8'))
                job.update(state='failed',need=progress.get('need'),message=progress.get('message','Lecture impossible. Vérifie le format, le cadrage et les ressources.'))
                logger.warning('Atelier %s exit %s at %s',options['mode'],proc.returncode,progress.get('stage'))
                return
            result=json.loads((base/'result.json').read_text(encoding='utf8'))
            if result.pop('fallback',False):
                result['elapsed_s']=round(time.monotonic()-start,2)
                result['missing'].append('Partition mesurée interrompue. Export en temps joué.')
            if (base/'made').is_file():
                handle,made=tempfile.mkstemp(prefix='made-',dir=parcels.folder())
                os.close(handle)
                shutil.move(base/'made',made)
                job['made']=made
            if options.get('repeat_id'):
                try:
                    previous=stored(job['learner'],options['repeat_id'])
                    result['comparison']=practice.comparison(previous,result)
                except HTTPException:
                    result['comparison']={'state':'removed'}
            if result.get('source_sha256') in practice.URMP_DEMO:
                job['title']='Exemple URMP · '+job['title'][:65]
                result['demonstration']=True
            result.update(learner_id=job['learner'],id=job['id'],created_at=job['created_at'],title=job['title'],
                          schema='declic-atelier-v1',session=job['id'],attempt=1,graded=False)
            if 'after' in job:
                job['after'](result)
            job.update(result=result,state='ready')
    except Exception as exc:
        logger.warning('Atelier failure %s',type(exc).__name__)
        job.update(state='failed',message='Le traitement local a échoué. Réessaie avec un autre extrait.')
    finally:
        job.pop('directory',None)
        job.pop('progress',None)
        spare.prepare()
        timer=threading.Timer(TTL,expire,args=(token,))
        timer.daemon=True
        timer.start()


class Parcels:
    """Large files arrive in pieces and wait on the disk, a short time, for their analysis. Nothing is kept."""
    PIECE, LARGEST, KEEP, ROOM = 17_000_000, 4_000_000_000, 1800, 2_000_000_000

    def __init__(self):
        self.lock,self.home,self.known=threading.RLock(),None,{}

    def folder(self):
        with self.lock:
            if self.home is None:
                self.home=tempfile.TemporaryDirectory(prefix='declic-envois-',ignore_cleanup_errors=True)
            return self.home.name

    def sweep(self):
        now=time.monotonic()
        for uid in [u for u,p in self.known.items() if now-p['seen']>self.KEEP]:
            self.drop(uid)

    def drop(self,uid):
        with self.lock:
            parcel=self.known.pop(uid,None)
        if parcel:
            try:
                parcel['path'].unlink(missing_ok=True)
            except OSError:
                pass                                 # Windows: still being read. The folder goes with the program.

    def add(self,learner,uid,start,data):
        with self.lock:
            self.sweep()
            parcel=self.known.get(uid)
            if parcel is None:
                if start:
                    raise HTTPException(409,'Cet envoi a expiré. Recommence.')
                if sum(p['learner']==learner for p in self.known.values())>=3:
                    self.drop(min((u for u,p in self.known.items() if p['learner']==learner),key=lambda u:self.known[u]['seen']))
                if len(self.known)>=8:
                    raise HTTPException(429,'Atelier occupé. Réessaie dans un instant.')
                parcel=self.known[uid]=dict(learner=learner,path=Path(self.folder())/uid,size=0,seen=time.monotonic())
                parcel['path'].touch()
            if parcel['learner']!=learner:
                raise HTTPException(404,'Envoi inconnu.')
            if start>parcel['size']:
                raise HTTPException(409,'Il manque un morceau de cet envoi. Recommence.')
            if start+len(data)>self.LARGEST:
                raise HTTPException(413,'Ce fichier dépasse 4 Go. Coupe-le, puis réessaie.')
            if shutil.disk_usage(self.folder()).free<self.ROOM+len(data):
                raise HTTPException(507,'Il ne reste plus assez de place sur l’ordinateur qui fait tourner DÉCLIC.')
            with parcel['path'].open('r+b') as out:  # the same piece twice, after a cut, simply replaces itself
                out.seek(start)
                out.write(data)
                out.truncate()
            parcel.update(size=start+len(data),seen=time.monotonic())
            return parcel['size']

    def take(self,learner,uid):
        with self.lock:
            parcel=self.known.get(uid)
            if not parcel or parcel['learner']!=learner or parcel['size']<12:
                raise HTTPException(404,'Cet envoi a expiré. Recommence.')
            parcel['seen']=time.monotonic()
            return parcel['path']


parcels=Parcels()


@router.put('/{learner}/envoi/{uid}')
async def parcel(learner:str,uid:str,request:Request,debut:Annotated[int,Query(ge=0)]=0):
    from starlette.concurrency import run_in_threadpool
    if not re.fullmatch(r'[a-f0-9]{32}',uid):
        raise HTTPException(422,'Envoi inconnu.')
    await run_in_threadpool(check_profile,learner)
    data=await request.body()
    if not 0<len(data)<=Parcels.PIECE:
        raise HTTPException(413,'Morceau trop grand.')
    return {'size':await run_in_threadpool(parcels.add,learner,uid,debut,data)}


class Wanted(BaseModel):
    model_config=ConfigDict(extra='forbid')
    sent: str=Field(pattern=r'^[a-f0-9]{32}$')
    want: Literal['son','video']
    longest: float=Field(default=60,ge=1,le=180)


@router.post('/{learner}/convertir',status_code=202)
def convert(learner:str,body:Wanted):
    """A sound or a video this browser cannot open: a plain WAV or MP4 of its start comes back."""
    check_profile(learner)
    path=parcels.take(learner,body.sent)
    if media.family(media.first_bytes(path)) not in (*media.SOUND,*media.MOVIE):
        raise HTTPException(415,'Je ne reconnais pas ce fichier. Choisis un son ou une vidéo.')
    token,job=reserve(learner,'Conversion')
    job['future']=pool.submit(run,token,job,{'clip':path},dict(mode='convert',title='Conversion',want=body.want,longest=body.longest))
    return {'token':token}


@router.get('/{learner}/jobs/{token}/fichier')
def made(learner:str,token:str):
    from fastapi.responses import FileResponse
    check_profile(learner)
    job=owned(learner,token)
    if job['state']!='ready' or not job.get('made'):
        raise HTTPException(404,'Fichier absent ou expiré.')
    return FileResponse(job['made'],media_type='audio/wav' if job['result']['want']=='son' else 'video/mp4',headers={'Cache-Control':'no-store'})


def owned(learner,token):
    with lock:
        job=jobs.get(token)
        if not job or job['learner']!=learner or job['cancel'].is_set():
            raise HTTPException(404,'Analyse absente ou expirée.')
        return job


def reserve(learner,title):
    with lock:
        if len(jobs)>=12 or sum(j['state'] in ('queued','working') for j in jobs.values())>=3:
            raise HTTPException(429,'Atelier occupé. Réessaie dans un instant.')
        token=secrets.token_urlsafe(24)
        job=dict(state='queued',learner=learner,cancel=threading.Event(),id=secrets.token_hex(16),
                 created_at=datetime.now(timezone.utc).isoformat(),title=title)
        jobs[token]=job
        return token,job


@router.post('/{learner}/live',status_code=202)
def begin_live(learner:str, body:Options):
    check_profile(learner)
    if body.mode!='posture' or not body.title.strip() or body.repeat_id:
        raise HTTPException(422,'Posture uniquement.')
    if status()['missing']['posture']:
        raise HTTPException(503,'Installe le détecteur de posture avant la capture.')
    token,job=reserve(learner,body.title.strip())
    job['live']=True
    job['future']=pool.submit(run,token,job,{},dict(body.model_dump(),live=True))
    return {'token':token}


@router.put('/{learner}/jobs/{token}/frame')
async def live_frame(learner:str,token:str,request:Request):
    # At most one pending frame. No filenames or timestamps supplied by the client.
    job=owned(learner,token)
    data=await request.body()
    if not job.get('live') or not job.get('directory') or job['state']!='working':
        raise HTTPException(409,'Capture indisponible.')
    if len(data)>300000 or not data.startswith(b'\xff\xd8\xff'):
        raise HTTPException(415,'Image JPEG requise.')
    with lock:
        root=job.get('directory')
        if root is None or job['cancel'].is_set():
            raise HTTPException(409,'Capture terminée.')
        try:
            if not (root/'sample.jpg').exists():
                (root/'sample.tmp').write_bytes(data)
                os.replace(root/'sample.tmp',root/'sample.jpg')
        except OSError:
            raise HTTPException(409,'Capture terminée.')
    return job.get('progress',{})


@router.post('/{learner}/jobs/{token}/finish')
def finish_live(learner:str,token:str):
    job=owned(learner,token)
    root=job.get('directory')
    if not job.get('live') or root is None:
        raise HTTPException(409,'Capture terminée.')
    try:
        (root/'finish').touch()
    except OSError:
        raise HTTPException(409,'Capture terminée.')
    return {'ok':True}


def fits(o,kind):
    """Any usual video for the camera tools. The listeners read plain sound: the page, or /convertir, makes it first."""
    if o.mode!='audio':
        return kind in media.MOVIE
    return kind in (('wav','flac','mp3') if o.instrument=='violon' else ('wav','flac'))


@router.post('/{learner}/jobs',status_code=202)
async def create(learner:str,request:Request):
    from starlette.concurrency import run_in_threadpool
    await run_in_threadpool(check_profile,learner)
    if importlib.util.find_spec('multipart') is None:
        raise HTTPException(503,'Installe python-multipart pour importer une prise.')
    async with request.form(max_files=3,max_fields=1) as form:
        try:
            o=Options.model_validate_json(form.get('options',''))
        except (ValidationError,TypeError,ValueError):
            raise HTTPException(422,'Paramètres incomplets.')
        files={}
        suffix=None
        for key,item in form.multi_items():
            if key=='options':
                continue
            if key not in ('clip','reference','performance') or not isinstance(item,UploadFile) or key in files:
                raise HTTPException(422,'Fichier inattendu.')
            limit=48_000_000 if key=='clip' else 4_000_000
            data=await item.read(limit+1)
            if not 12<=len(data)<=limit:
                raise HTTPException(422,'Taille du fichier invalide.')
            if key=='clip':
                ok=fits(o,media.family(data[:media.HEAD]))
            else:
                is_midi=data[:4]==b'MThd'
                is_mxl=key=='reference' and data.startswith(b'PK\x03\x04')
                ok=is_midi or is_mxl or (key=='reference' and b'<score-partwise' in data[:4096])
                if key=='reference':
                    suffix='.mid' if is_midi else '.mxl' if is_mxl else '.musicxml'
            if not ok:
                raise HTTPException(415,'Contenu incompatible avec le format demandé.')
            files[key]=data
    if o.sent and 'clip' not in files:
        path=await run_in_threadpool(parcels.take,learner,o.sent)
        if not fits(o,await run_in_threadpool(lambda: media.family(media.first_bytes(path)))):
            raise HTTPException(415,'Contenu incompatible avec le format demandé.')
        files['clip']=path
    if 'clip' not in files or ('performance' in files and o.mode!='piano') or ('reference' in files and o.mode not in ('audio','piano')):
        raise HTTPException(422,'Vérifie les fichiers de cette prise.')
    if o.mode in ('piano','guitar') and (len(o.points) not in (0,4) or any(not 0<=x<=1 for pt in o.points for x in pt)):
        raise HTTPException(422,'Il faut quatre repères, ou aucun : l’instrument est alors repéré tout seul.')
    if o.mode=='guitar' and (o.chord not in (*CHORDS,'observe') or o.instrument!='guitare'):
        raise HTTPException(422,'Accord non pris en charge.')
    if o.written and (o.mode not in ('audio','piano') or o.instrument!='piano'):
        raise HTTPException(422,'Notation réservée au piano.')
    violin = o.mode=='audio' and o.instrument=='violon'
    previous=None
    if o.repeat_id:
        previous=await run_in_threadpool(stored,learner,o.repeat_id)
        if ('reference' in files or not previous.get('targets') or o.mode not in ('audio','piano')
                or previous['instrument']!=o.instrument or previous['mode']!=o.mode):
            raise HTTPException(422,'Choisis la même activité et réutilise uniquement la référence enregistrée.')
    if o.with_coordination and (not violin or ('reference' not in files and not previous)):
        raise HTTPException(422,'GraphNet nécessite une référence indépendante pour le violon.')
    if (o.mode in ('piano','audio') and not violin and o.instrument!='piano') or (o.with_pose and o.mode not in ('piano','guitar')):
        raise HTTPException(422,'Mode incompatible.')
    missing=status()['missing']
    if missing["violin" if violin else o.mode] or (o.mode=='piano' and 'performance' not in files and missing['audio']):
        raise HTTPException(503,'Ressources locales incomplètes pour cette analyse.')
    if not o.title.strip():
        raise HTTPException(422,'Nom de prise requis.')
    token,job=reserve(learner,o.title.strip())
    options=dict(o.model_dump(),suffix=suffix)
    if previous:
        options.update(targets=practice.reuse(previous,o.first),reference_sha256=previous['reference_sha256'],
                       reference_part=previous.get('reference_part'),bpm=previous.get('tempo_bpm'))
    job['future']=pool.submit(run,token,job,files,options)
    return {'token':token}


@router.post('/{learner}/scan',status_code=202)
async def scan(learner:str,request:Request,detail:bool=False,page:Annotated[int|None,Query(ge=1,le=500)]=None):
    from starlette.concurrency import run_in_threadpool
    await run_in_threadpool(check_profile,learner)
    if detail and optical.missing():
        raise HTTPException(503,'Ressources de reconnaissance optique absentes.')
    data=bytearray()
    async for chunk in request.stream():
        if len(data)+len(chunk)>48_000_000:
            raise HTTPException(413,'Ce fichier dépasse 48 Mo. Envoie une seule page.')
        data.extend(chunk)
    if media.family(bytes(data[:media.HEAD])) not in (*media.PICTURES,*media.DOCUMENTS):
        raise HTTPException(415,'Choisis une photo, une image ou un PDF.')
    token,job=reserve(learner,'Lecture de partition')
    job['future']=pool.submit(run,token,job,{'clip':data},dict(mode='optical',title=job['title'],detail=detail,page=page))
    return {'token':token}


@router.get('/{learner}/jobs/{token}')
def poll(learner:str,token:str,response:Response):
    response.headers['Cache-Control']='no-store'
    check_profile(learner)
    job=owned(learner,token)
    return {k:job[k] for k in ('state','progress','message','need','result') if job.get(k) is not None}


@router.delete('/{learner}/jobs/{token}')
def cancel(learner:str,token:str):
    with lock:
        job=owned(learner,token)
        job['cancel'].set()
        if 'future' in job:
            job['future'].cancel()
        expire(token)
    return {'ok':True}


class ReviewedPart(BaseModel):
    model_config=ConfigDict(extra='forbid')
    clef: tuple[Literal['G','F','C'],int,int]
    fifths: int=Field(ge=-7,le=7)
    measures: list[str]=Field(min_length=1,max_length=200)


class ReviewedScore(BaseModel):
    model_config=ConfigDict(extra='forbid')
    title: str=Field(default='Partition relue',min_length=1,max_length=80)
    beats: int=Field(ge=1,le=16)
    unit: int
    bpm: float | None=Field(default=None,ge=20,le=320)
    parts: list[ReviewedPart]=Field(min_length=1,max_length=4)
    confirmed: bool=False


@router.post('/{learner}/jobs/{token}/review')
def review_score(learner:str,token:str,body:ReviewedScore):
    """The musician's confirmed text becomes MusicXML and MIDI. Nothing is stored and no skill changes."""
    import base64
    check_profile(learner)
    job=owned(learner,token)
    if job['state']!='ready' or job['result']['mode']!='optical':
        raise HTTPException(409,'Lecture optique terminée requise.')
    if not body.confirmed:
        raise HTTPException(422,'Confirme d’abord que tu as relu la partition.')
    if sum(len(m) for p in body.parts for m in p.measures)>60000 or any(len(m)>1200 for p in body.parts for m in p.measures):
        raise HTTPException(422,'Partition trop longue. Découpe-la en plusieurs passages.')
    from ..multimodal import omr_adapter
    from .optical_score import compose
    os.environ.setdefault('DECLIC_OMR_ROOT',str(optical.PRODUCER))
    music,xml,midi=omr_adapter.native_modules()
    try:
        made=compose(music,xml,midi,body.title.strip() or 'Partition relue',
                     [dict(clef=p.clef,fifths=p.fifths,measures=p.measures) for p in body.parts],body.beats,body.unit,body.bpm)
    except ValueError as exc:
        raise HTTPException(422,str(exc)) from exc
    return dict(made,midi=base64.b64encode(made['midi']).decode())


@router.post('/{learner}/jobs/{token}/archive')
def archive(learner:str,token:str,chord:str|None=None):
    job=owned(learner,token)
    if job['state']!='ready':
        raise HTTPException(409,'Analyse non terminée.')
    report=job['result']
    if report['mode'] in ('optical','follow','convert'):
        raise HTTPException(422,'Cette lecture provisoire reste temporaire.')
    with learning.connect(write=True) as db:
        learning._learner(db,learner)
        # Never save video overlays, landmarks, filenames or media.
        saved=dict(report)
        saved['learner_id']=learner
        if 'engraving' in saved:
            saved['engraving']={k:v for k,v in saved['engraving'].items() if k!='preview'}
        if 'guitar' in saved:
            saved['guitar']={k:v for k,v in saved['guitar'].items() if k not in ('overlay','neck')}
            # The learner may have chosen the chord after watching: only the verdict they were shown is kept.
            every=saved['guitar'].get('judge') or {}
            if chord in every:
                saved['guitar']['chord']=chord
            saved['guitar']['judge']={k:v for k,v in every.items() if k==saved['guitar'].get('chord')}
        if 'piano' in saved:
            saved['piano']={k:v for k,v in saved['piano'].items() if k!='overlay'}
        if 'posture' in saved:
            saved['posture']={k:v for k,v in saved['posture'].items() if k not in ('overlay','rules')}
        db.execute('''INSERT INTO atelier(id,learner,created_at,title,mode,source_sha256,report)
                      VALUES(?,?,?,?,?,?,?) ON CONFLICT(id) DO NOTHING''',
                   (job['id'],learner,job['created_at'],job['title'],report['mode'],report['source_sha256'],json.dumps(saved)))
    return {'id':job['id']}


@router.get('/{learner}/history')
def history(learner:str,response:Response,take:str|None=None):
    response.headers['Cache-Control']='no-store'
    with learning.connect() as db:
        learning._learner(db,learner)
        args=[learner]
        query="""SELECT id,title,created_at,mode,
                 json_extract(report,'$.instrument') AS instrument,
                 json_array_length(report,'$.notes') AS note_count,
                 json_extract(report,'$.alignment.matched') AS matched,
                 json_extract(report,'$.reference_sha256') AS hash,
                 json_extract(report,'$.reference_part') AS part,
                 json_extract(report,'$.tempo_bpm') AS bpm,
                 json_extract(report,'$.alignment.first_s') AS onset
                 FROM atelier WHERE learner=?"""
        if take:
            row=db.execute('SELECT audio,reference,instrument FROM coordination_analyses WHERE id=? AND learner=?',(take,learner)).fetchone()
            if not row:
                raise HTTPException(404,'Prise inconnue.')
            query+=' AND source_sha256=?'
            args.append(json.loads(row['audio'])['sha256'])
        rows=[]
        for record in db.execute(query+' ORDER BY created_at DESC LIMIT 100',args):
            item={k:record[k] for k in ('id','title','created_at','mode','instrument','note_count','matched')}
            if take:
                ref=json.loads(row['reference'])
                item['same_reference']=bool(record['hash'] and record['instrument']==row['instrument']
                    and record['hash']==ref.get('sha256') and record['part']==ref.get('part')
                    and record['bpm']==ref.get('tempo_bpm') and record['onset']==ref.get('start_s'))
            rows.append(item)
        return rows


def stored(learner,uid):
    with learning.connect() as db:
        row=db.execute('SELECT report FROM atelier WHERE learner=? AND id=?',(learner,uid)).fetchone()
        if not row:
            raise HTTPException(404,'Observation introuvable.')
        return json.loads(row['report'])


@router.get('/{learner}/history/{uid}')
def detail(learner:str,uid:str,response:Response):
    response.headers['Cache-Control']='no-store'
    return stored(learner,uid)


@router.delete('/{learner}/history/{uid}')
def remove(learner:str,uid:str):
    with learning.connect(write=True) as db:
        if not db.execute('DELETE FROM atelier WHERE learner=? AND id=?',(learner,uid)).rowcount:
            raise HTTPException(404,'Observation introuvable.')
    return {'ok':True}


@router.get('/{learner}/{source}/{uid}/export/{ext}')
def export(learner:str,source:Literal['history','jobs'],uid:str,ext:Literal['mid','musicxml','json']):
    check_profile(learner)
    report=stored(learner,uid) if source=='history' else owned(learner,uid).get('result')
    if not report or report.get('mode') in ('optical','follow','convert') or (ext!='json' and not report.get('notes')):
        raise HTTPException(404,'Export indisponible.')
    payload={'mid':lambda:score.midi(report['notes'],report.get('instrument')),
             'musicxml':lambda:report['engraving']['xml'].encode('utf8') if 'engraving' in report else
                               notation.xml(report['notation']) if 'notation' in report else score.musicxml(report['notes']),
             'json':lambda:json.dumps(report,ensure_ascii=False).encode()}[ext]()
    return Response(payload,media_type='application/octet-stream',headers={
        'Cache-Control':'no-store','Content-Disposition':f'attachment; filename="declic.{ext}"'})
