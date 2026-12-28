"""Bounded one-job process. Input directory belongs to the server, never to the user."""
from pathlib import Path
import hashlib
import json
import math
import os
import site
import sys
import threading
import time

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0,str(ROOT))
if not (ROOT.parent/'python/python.exe').is_file():      # DeclicProject brings its own Python and needs nothing else
    sys.path.append(site.getusersitepackages())
ASSETS = ROOT / 'runtime/atelier'

from axis7.atelier import media, meter  # noqa: E402


class Refusal(Exception):
    """Said to the learner as it is. `need`: what the page can offer to get past it."""
    def __init__(self, message, need=None):
        super().__init__(message)
        self.need = need


told = dict(stage='Préparation des modèles')
written = [0.]
pen = threading.Lock()


def write():
    with pen:
        tmp = Path('progress.tmp')
        tmp.write_text(json.dumps(told),encoding='utf8')
        written[0] = time.monotonic()
        try:
            os.replace(tmp,'progress.json')
        except PermissionError:
            pass


def progress(stage, **extra):
    percent = told.get('percent')
    told.clear()
    told.update(extra,stage=stage)
    if percent is not None:
        told['percent'] = percent
    write()


def moved(percent):
    told['percent'] = round(percent,1)
    if time.monotonic()-written[0] >= .1:
        write()


def longest_of(options):
    """Seconds analysed from the start of the take. What comes after is left out."""
    if options['mode']!='audio':
        return media.LONGEST['video']
    return media.LONGEST['violin' if options.get('instrument')=='violon' else 'piano']


def seconds_of(options):
    """Length of the recording: a clip of five seconds costs a third of a clip of fifteen."""
    longest = longest_of(options)
    try:
        if options['mode']=='audio':
            import soundfile as sf
            return min(longest,sf.info('clip').duration)
        with media.open_media() as stream:
            return min(longest,media.seconds(stream) or longest)
    except Exception:
        return longest                           # unreadable: the real reader says why, in the learner's words


def plan(options, seconds, loading=False):
    """The steps of this analysis, with their usual cost in seconds on two processor threads (see docs/ATELIER.md)."""
    mode, s = options['mode'], seconds/15
    if mode=='follow':
        return [('follow',1.)]
    if mode=='convert':
        return [('convert',1.)]
    if mode=='optical':
        return [('libs',8.*loading),('page',1.),('staves',4.)] if not options.get('detail') else [('libs',8.*loading),('page',2.),('symbols',20.),('regions',1.)]
    steps = [('libs',9.*loading),('check',1.)]
    if options.get('live'):
        return [*steps,('pose',.8)]              # then the camera shows its own advice, picture by picture
    if mode in ('guitar','piano') and not options.get('points'):
        steps += [('look',(6. if mode=='guitar' else 3.)*s+1.)]
    if mode=='guitar':
        steps += [('frames',2.5*s),('fingers',11.*s)]
    if mode=='audio' and options['instrument']=='violon':
        steps += [('listen',28.*s),('score',.3)]
        if options.get('with_coordination'):
            steps += [('graph',6.)]
    elif mode in ('piano','audio'):
        steps += [('listen',(3.*s if not Path('performance').exists() else .1))]
    if mode=='piano':
        steps += [('hands',14.*s),('fingers',1.5)]
    if mode=='posture' or options.get('with_pose'):
        steps += [('open',2.5),('pose',16.*s),('judge',1.)]
    if options.get('written'):
        steps += [('written',18.)]
    return steps


def upright(frame):
    """Quarter turns (anticlockwise) that put a phone video upright, as the browser shows it."""
    angle = getattr(frame,'rotation',None)
    if angle is None:
        # Older PyAV: the display matrix is there but not decoded. 9 integers, the first two hold the rotation.
        import struct
        data = frame.side_data
        found = [bytes(data[k]) for k in range(len(data)) if getattr(data[k].type,'name','')=='DISPLAYMATRIX']
        if not found:
            return 0
        a,b = struct.unpack('=9i',found[0][:36])[:2]
        angle = -math.degrees(math.atan2(b,a))
    return round(angle/90)%4


def frames():
    import numpy as np
    longest = media.LONGEST['video']
    try:
        opened = media.open_media()
    except ValueError as exc:
        raise Refusal(str(exc)) from exc
    with opened as stream:
        if not stream.streams.video:
            raise Refusal('Ce fichier n’a pas d’image. Choisis une vidéo.')
        track = stream.streams.video[0]
        if track.width*track.height > 40_000_000:
            raise Refusal('Cette vidéo dépasse la 8K. Filme en 4K ou en 1080p.')
        if track.codec_context.name not in media.VIDEO:
            raise Refusal('Je ne sais pas lire cette vidéo. Exporte-la en MP4, puis réessaie.')
        track.thread_type = 'AUTO'
        # The networks work on small pictures: a 4K frame is reduced at once, which keeps the points placed in percent.
        shrink = min(1., (2073600/max(1,track.width*track.height))**.5)
        size = (max(2,int(track.width*shrink)//2*2), max(2,int(track.height*shrink)//2*2))
        first = last = turn = None
        whole = media.seconds(stream) or longest
        length = min(longest,whole)
        rate = float(track.average_rate or track.guessed_rate or 30)
        # A long film at 60 or 240 pictures a second: thirty are enough. A short one is read in full.
        space = .0305 if whole>15.5 and rate>33 else .001
        broken = 0
        packets = stream.demux(track)
        while True:
            try:
                decoded = next(packets).decode()
            except StopIteration:
                break
            except (ValueError, OSError):                              # a damaged moment does not lose the whole take
                broken += 1
                if broken > 100:
                    raise Refusal('Cette vidéo est abîmée. Exporte-la de nouveau, puis réessaie.')
                continue
            for frame in decoded:
                if frame.time is None:
                    continue
                if first is None:
                    first = frame.time
                t = frame.time-first
                if t >= longest:
                    return
                if last is not None and t-last<space:
                    continue
                last = t
                meter.current().at(t/length)
                if turn is None:
                    turn = upright(frame)
                picture = frame.reformat(*size,format='rgb24').to_ndarray()
                yield t,picture if not turn else np.ascontiguousarray(np.rot90(picture,turn))
        if first is None:
            raise Refusal('Je n’ai pas pu lire les images de cette vidéo. Exporte-la en MP4, puis réessaie.')


def audio(video):
    import torch
    import numpy as np
    import torchaudio
    if not video:
        import soundfile as sf
        with sf.SoundFile('clip') as f:
            if f.format not in ('WAV','WAVEX','RF64','FLAC') or not 8000<=f.samplerate<=192000:
                raise Refusal('Ce son a un format inhabituel. Exporte-le en WAV ou en MP3, puis réessaie.')
            x = f.read(int(media.LONGEST['piano'])*f.samplerate,dtype='float32',always_2d=True).mean(axis=1)
            sr = f.samplerate
        wav = torch.from_numpy(x)
        if sr != 16000:
            wav = torchaudio.functional.resample(wav,sr,16000)
        return wav,0
    import av
    with media.open_media() as v:
        video_start = next(v.decode(video=0)).time
    with media.open_media() as v:
        if not v.streams.audio or video_start is None:
            raise Refusal('Il faut une piste sonore synchronisée ou un MIDI de la prise.')
        resampler = av.AudioResampler(format='fltp',layout='mono',rate=16000)
        buffer = np.zeros(int(media.LONGEST['video'])*16000,np.float32)
        first = None
        end = 0
        for i,frame in enumerate(v.decode(audio=0)):
            if frame.time is None or i>40000:
                raise Refusal('Synchronisation audio impossible.')
            pos = round((frame.time-video_start)*16000)
            if first is None:
                first = pos
            if pos>=len(buffer):
                break
            for chunk in resampler.resample(frame):
                samples = chunk.to_ndarray().ravel()
                start = round((chunk.time-video_start)*16000) if chunk.time is not None else pos
                stop = min(len(buffer),start+len(samples))
                if stop > max(0,start):
                    buffer[max(start,0):stop] = samples[max(-start,0):stop-start]
                    end = max(end,stop)
        return torch.from_numpy(buffer[:end]),round((first or 0)/16)


def transcribe(video):
    import torch
    from axis7.atelier import oaf
    wav,offset = audio(video)
    if wav.numel()<1600 or not torch.isfinite(wav).all() or wav.abs().max()<1e-4:
        raise Refusal('Je n’entends pas assez de son. Rapproche-toi du micro et recommence.')
    weights = torch.load(ASSETS/'audio/oaf_key_release_best.pt',map_location='cpu',weights_only=True)
    if weights['step'] != 59000:
        raise Refusal('Version du modèle audio non reconnue.')
    model = oaf.OnsetsAndFrames()
    model.load_state_dict(weights['model'],strict=True)
    progress('Détection des notes')
    padded = oaf.fix_length(wav,math.ceil(len(wav)/512)*512)
    with meter.current().layers(model,len(oaf.window_plan(padded.numel()//oaf.HOP)),(.1,1.)):
        probs = oaf.predict_probs(model.eval(),padded,batch_windows=1)
    events = oaf.decode_notes(probs['onset'],probs['frame'],probs['velocity'])
    duration = len(wav)/16000
    notes = [dict(start=round(a,4),end=round(min(b,duration),5),pitch=int(p),velocity=int(v),
                  onset=round(float(probs['onset'][round(a*oaf.FRAME_RATE),int(p)-21]),4))
             for a,b,p,v in events if a<duration]
    # A phone or a noisy room lights single 32 ms frames all over the keyboard. No finger is that quick: those are not notes.
    heard = [n for n in notes if n['end']-n['start']>=.048]
    if len(notes)>=20 and len(heard)<.12*len(notes):
        raise Refusal('Il y a trop de bruit autour de ta musique. Rapproche le micro de l’instrument et recommence.')
    notes = heard
    if not notes:
        raise Refusal('Je n’ai reconnu aucune note. Joue un peu plus fort, sans bruit autour.')
    return notes,offset,round(duration,3)


def performed_midi(data, longest=media.LONGEST['video']):
    from io import BytesIO
    import mido
    f = mido.MidiFile(file=BytesIO(data))
    if f.type==2 or f.ticks_per_beat<=0:
        raise Refusal('MIDI sans horloge commune.')
    active,notes,t = {},[],0.
    for m in f:
        t += m.time
        if t>longest:
            t=longest
            break
        if m.type not in ('note_on','note_off') or m.channel==9 or not 21<=m.note<=108:
            continue
        key = (m.channel,m.note)
        n = active.pop(key,None)
        if n and n['start']<t:
            notes.append(dict(n,end=t))
        if m.type=='note_on' and m.velocity:
            active[key]=dict(pitch=m.note,velocity=m.velocity,start=t)
    notes.extend(dict(n,end=t) for n in active.values() if n['start']<t)
    if not notes:
        raise Refusal('Aucune note de piano au début de ce MIDI.')
    return sorted(notes,key=lambda n:(n['start'],n['pitch']))


def provenance(options):
    from axis7.atelier.integrity import KNOWN, LANDMARKS
    mode = options['mode']
    groups = {'violin'} if mode=='audio' and options.get('instrument')=='violon' else {mode}
    if mode=='piano' and not Path('performance').exists():
        groups.add('audio')
    if options.get('with_pose'):
        groups.add('posture')
    versions = {}
    wanted = sum((ASSETS/n).stat().st_size for n in KNOWN if n.split('/')[0] in groups and (ASSETS/n).exists()) or 1
    read = 0
    for name,expected in KNOWN.items():
        if name.split('/')[0] not in groups:
            continue
        path = ASSETS/name
        if name.startswith('posture/') and not path.exists() and path.suffix!='.py':
            continue
        with path.open('rb') as stream:
            actual = hashlib.file_digest(stream,'sha256').hexdigest()
        read += path.stat().st_size
        meter.current().at(read/wanted)
        if actual!=expected:
            raise Refusal('Fichier du modèle différent de la livraison. Vérifie les ressources locales.')
        if name.endswith('.pt'):
            versions[name] = actual
    for group,task in [('piano','hand_landmarker.task'),('posture','pose_landmarker_heavy.task')]:
        if group in groups:
            with (ASSETS/task).open('rb') as stream:
                versions[task]=hashlib.file_digest(stream,'sha256').hexdigest()
            if versions[task]!=LANDMARKS[task]:
                raise Refusal('Détecteur MediaPipe modifié. Vérifie les ressources avant de reprendre.')
    return versions


def live_frames():
    import cv2
    import numpy as np
    sample = Path('sample.jpg')
    progress('Prêt')
    start = last = time.monotonic()
    while not Path('finish').exists() and time.monotonic()-start < 60:
        if not sample.exists():
            if time.monotonic()-last>10:
                break
            time.sleep(.025)
            continue
        raw = sample.read_bytes()
        sample.unlink()
        rgb = cv2.imdecode(np.frombuffer(raw,np.uint8),cv2.IMREAD_COLOR)
        if rgb is None or rgb.shape[0]*rgb.shape[1]>640*480:
            raise Refusal('Image webcam illisible.')
        last = time.monotonic()
        yield last-start,cv2.cvtColor(rgb,cv2.COLOR_BGR2RGB)


def live_feedback(info):
    progress('Direct',feedback=info)


def compare_coordination(output, reference):
    from axis7 import coordination_service as graph
    progress('Coordination avec GraphNet')
    meter.current().start('graph')
    try:
        # Keep the original bytes and clock. Never feed transcribed notes back as targets.
        if Path('clip').stat().st_size > graph.MAX_AUDIO_BYTES or output['duration_s'] < 4:
            raise graph.Refused('format','GraphNet demande au moins 4 s et au plus 12 Mo.')
        result = graph.analyze(Path('clip').read_bytes(),'violon',reference)
        output['coordination']=result
        output['models']['coordination']='GraphNet'
    except graph.Refused as exc:
        output['missing'].append('GraphNet · '+exc.detail)
    except (ImportError, OSError, RuntimeError, ValueError, KeyError):
        output['missing'].append('GraphNet indisponible. La transcription reste exploitable.')


def follow_song(options):
    import numpy as np
    import soundfile as sf
    from axis7.atelier import follow
    try:
        info = sf.info('clip')
        x, rate = sf.read('clip', dtype='float32', always_2d=True, frames=int(180*info.samplerate))
    except (RuntimeError, ValueError) as exc:
        raise Refusal('Enregistrement illisible. Recommence la prise.') from exc
    if not 8000 <= rate <= 96000:
        raise Refusal('Enregistrement illisible. Recommence la prise.')
    progress('Écoute de ton morceau')
    meter.current().start('follow')
    try:
        found = follow.follow(np.nan_to_num(x.mean(1)), rate, options['notes'])
    except ValueError as exc:
        raise Refusal(str(exc)) from exc
    return dict(found, mode='follow', source_sha256=hashlib.sha256(Path('clip').read_bytes()).hexdigest())


def fingerprint():
    with open('clip','rb') as stream:
        return hashlib.file_digest(stream,'sha256').hexdigest()


def convert(options):
    """One file the page cannot open itself becomes a small MP4 or a WAV, the start only."""
    progress('Conversion de ton fichier')
    bar = meter.current()
    bar.start('convert')
    try:
        if options['want']=='son':
            kept, whole = media.sound('made', options['longest'], done=bar.at)
        else:
            kept, whole = media.film('made', min(options['longest'], media.LONGEST['video']), upright, done=bar.at)
    except ValueError as exc:
        raise Refusal(str(exc)) from exc
    return dict(mode='convert', want=options['want'], seconds=round(kept,2), whole=round(whole,2))


def analyse(options):
    if options['mode']=='optical':
        from axis7.atelier import optical
        try:
            if options.get('detail'):
                return dict(mode='optical',review=optical.analyze(progress,options.get('page')))
            return dict(mode='optical',reading=optical.read(progress,options.get('page')))
        except ValueError as exc:
            raise Refusal(str(exc) if not options.get('detail') else 'Page illisible ou ressources incompatibles. Vérifie le cadrage et les modèles OMR.') from exc
        except OSError as exc:
            raise Refusal('Page illisible ou ressources incompatibles. Vérifie le cadrage et les modèles OMR.') from exc
    from axis7.atelier import score
    if options['mode'] != 'audio':
        from axis7.atelier import vision
    kind, step = options['mode'], meter.current().start
    step('check')
    output = dict(mode=kind,instrument=options['instrument'],units={'start':'s','end':'s','pitch':'MIDI','delta_ms':'ms'},
                  source_sha256='live' if options.get('live') else fingerprint(),missing=[],models={})
    output['resources']=provenance(options)
    points = options.get('points')
    if points:
        import cv2
        import numpy as np
        poly = np.float32(points)
        if kind=='guitar':
            poly = poly[[0,2,3,1]]
        if not cv2.isContourConvex(poly) or cv2.contourArea(poly)<.015:
            raise Refusal('Zone trop petite ou croisée. Reprends les quatre points dans l’ordre.')
        output['points']=points
    places = keys = None
    if not points and kind in ('piano','guitar'):
        progress('Repérage du clavier' if kind=='piano' else 'Repérage du manche')
        step('look')
        if kind=='piano':
            keys = vision.keyboard(frames())
            if not keys:
                raise Refusal('Je ne trouve pas le clavier tout seul. Filme-le d’au-dessus, avec toutes les touches bien éclairées, ou montre-le-moi sur l’image.','points')
        else:
            places = vision.necks(frames())
            if not places:
                raise Refusal('Je ne trouve pas le manche tout seul. Montre-le en entier, de la tête à la caisse, bien éclairé, ou montre-le-moi sur l’image.','points')
            output['points'], output['found'] = places[0].round(5).tolist(), dict(sure=places[2])
    if kind=='guitar':
        progress('Lecture vidéo')
        step('frames')
        output['guitar']=vision.guitar(frames(),points or output['points'],options['chord'],places and places[1])
        output['missing'].append('Confiance guitare non étalonnée.')
        output['models']['guitar']='TipNet ResNet34 v3'
    if kind in ('piano','audio'):
        progress('Écoute des notes')
        step('listen')
        if Path('performance').exists():
            data = Path('performance').read_bytes()
            notes = performed_midi(data)
            output.update(note_source='midi',performance_sha256=hashlib.sha256(data).hexdigest())
        elif options['instrument']=='violon':
            from axis7.atelier import violin, notation
            try:
                notes,duration,elapsed,device = violin.transcribe('clip',ASSETS/'violin',progress)
            except ValueError as exc:
                raise Refusal(str(exc)) from exc
            output.update(note_source='audio',duration_s=duration,inference_s=elapsed)
            output['models']['audio']='MUSC · têtes URMP · '+device.upper()
            output['musc_revision']='17e198cad1f355c566a26a6d58ee0559fd198ffa'
            output['units'].update(inference_s='s',duration_s='s',velocity='MIDI, estimée')
            progress('Écriture de la partition')
            step('score')
            output['notation']=notation.describe(notes,options.get('notation_bpm'),options.get('meter','4/4'))
        else:
            notes,delta,duration = transcribe(kind=='piano')
            output.update(note_source='audio',av_offset_ms=delta,duration_s=duration)
            output['models']['audio']='Onsets and Frames · 59000'
        if len(notes)>800:                       # a dense take is kept up to its 800th note, never refused
            notes = notes[:800]
            output['missing'].append('Seules les 800 premières notes sont gardées.')
        output['notes']=notes
        if Path('reference').exists() or options.get('targets'):
            from axis7.atelier import practice
            from axis7.coordination_service import read_score,notes_from_score,Refused
            try:
                if options.get('targets'):
                    ref=options['targets']
                    output.update(reference_part=options['reference_part'],reference_sha256=options['reference_sha256'],
                                  reused=True)
                else:
                    data=Path('reference').read_bytes()
                    # Compressed MusicXML is checked after bounded in-memory decompression.
                    if options['suffix']!='.mxl' and (b'<!ENTITY' in data.upper() or b'\x00' in data and not data.startswith(b'MThd')):
                        raise Refusal('Référence non prise en charge.')
                    parsed=read_score('partition'+options['suffix'],data)
                    part,ref=notes_from_score(parsed,options.get('reference_part'),options['bpm'],options['first'])
                    output.update(reference_part=part,reference_sha256=hashlib.sha256(data).hexdigest())
                output['tempo_bpm']=options['bpm']
                ref=practice.assess(output,ref,options['first'],output.get('duration_s',media.LONGEST['video']))
            except Refused as exc:
                raise Refusal(exc.detail[:350]) from exc
            except ValueError as exc:
                raise Refusal(str(exc)) from exc
            if options.get('with_coordination'):
                compare_coordination(output,ref)
        else:
            output['missing'].append('Sans partition de référence, les écarts de jeu ne sont pas évalués.')
        if kind=='piano':
            progress('Suivi des mains')
            step('hands')
            output['piano']=vision.hands(frames(),points,notes,keys and keys['octaves'])
            if keys:
                output['points'], output['found'] = output['piano']['points'], dict(sure=True)
            del output['piano']['points']
            if not output['piano']['visible']:
                output['missing'].append('Aucune main exploitable près des attaques. Vérifie le cadrage et la synchronisation.')
            output['models']['piano']='O05 M1 + M2 + M3 sélectionné · prior · 60 Hz'
    if kind=='posture' or options.get('with_pose'):
        progress('Suivi de la posture')
        step('open')
        try:
            if options.get('live'):
                output['posture']=vision.posture(live_frames(),options['instrument'],live_feedback)
                if not output['posture']['frames']:
                    raise Refusal('Aucune image reçue.')
            else:
                output['posture']=vision.posture(frames(),options['instrument'])
            output['models']['posture']='O06 Coach + KP2 sans image' if output['posture']['neural_available'] else 'O06 Coach'
        except Exception:
            if kind=='posture':
                raise
            output['missing'].append('Posture indisponible sur cette prise.')
    return output


LIBRARIES = ('numpy','cv2','torch','torchaudio','scipy.signal')
MODULES = 1900               # Python files these libraries bring in: the bar follows the ones already loaded


def begin(loading):
    """The folder is known: from here the page can see the work advance, even while the libraries are still loading."""
    options=json.loads(Path('options.json').read_text(encoding='utf8'))
    light = options['mode'] in ('follow','convert') or options['mode']=='optical' and not options.get('detail')
    bar = meter.Meter(plan(options,0 if light else seconds_of(options),loading and not light),moved)
    progress('Préparation des modèles')
    return options,light,bar


def watch(bar, over):
    bar.start('libs')
    while not over.wait(.12):
        bar.at(len(sys.modules)/MODULES)


def main(ready=None):
    started = time.monotonic()
    os.environ.setdefault('OPENCV_IO_MAX_IMAGE_PIXELS','2073600')
    options,light,bar = ready or begin('torch' not in sys.modules)
    if not light and 'torch' not in sys.modules:
        over = threading.Event()
        threading.Thread(target=watch,args=(bar,over),daemon=True).start()
        try:
            load_libraries()
        finally:
            over.set()
    with meter.use(bar):
        work(options,started)


def work(options, started):
    if options['mode'] in ('follow','convert') or options['mode']=='optical' and not options.get('detail'):
        # Neither the page reader nor the song listener needs a neural network: do not pay for loading one.
        output=follow_song(options) if options['mode']=='follow' else convert(options) if options['mode']=='convert' else analyse(options)
        output['elapsed_s']=round(time.monotonic()-started,2)
        Path('result.json').write_text(json.dumps(output,allow_nan=False),encoding='utf8')
        return
    import torch
    torch.set_num_threads(2)
    with torch.inference_mode():
        output = analyse(options)
        if options.get('written') and output.get('notes'):
            from axis7.atelier import score, engraving
            progress('Écriture pour piano · MIDI2ScoreTransformer')
            meter.current().start('written')
            Path('partial').write_text(json.dumps(dict(output,fallback=True),allow_nan=False),encoding='utf8')
            os.replace('partial','fallback.json')
            try:
                output['engraving']=engraving.convert(score.midi(output['notes']))
                output['models']['notation']='MIDI2ScoreTransformer · partition à relire'
            except Exception:
                output['missing'].append('Notation mesurée indisponible. Le MusicXML conserve les temps joués.')
    output['elapsed_s']=round(time.monotonic()-started,2)
    Path('result.json').write_text(json.dumps(output,allow_nan=False),encoding='utf8')


def load_libraries():
    import importlib
    for name in LIBRARIES:
        importlib.import_module(name)
    sys.modules['torch'].set_num_threads(2)


def arrived():
    """Something to read on the pipe, or a closed pipe. Never a blocking read here: on Windows, a pending read on the
    standard input holds back every library that opens its own runtime, and the whole loading waits with it."""
    if os.name=='nt':
        import _winapi
        import msvcrt
        try:
            return _winapi.PeekNamedPipe(msvcrt.get_osfhandle(sys.stdin.fileno()),0)[0]>0
        except OSError:
            return True
    import select
    return bool(select.select([sys.stdin],[],[],0)[0])


def wait_for_folder():
    """Load the heavy libraries while waiting for one folder. A closed pipe means nobody needs us."""
    over, lock, got = threading.Event(), threading.Lock(), {}

    def receive(loading):
        line=sys.stdin.readline()
        got['line']=line
        if line.strip():
            os.chdir(json.loads(line))
            got['ready']=begin(loading)

    def early():
        """The learner is quicker than the loading: show it advance."""
        while not over.wait(.1):
            if arrived():
                with lock:
                    if over.is_set():
                        return
                    receive(True)
                if 'ready' in got:
                    watch(got['ready'][2],over)
                return
    threading.Thread(target=early,daemon=True).start()
    try:
        load_libraries()
    except ImportError:
        pass                                     # said in the learner's words by the analysis itself
    with lock:
        over.set()
    if 'line' not in got:
        receive(False)
    if 'ready' not in got:
        sys.exit(0)
    return got['ready']


if __name__=='__main__':
    ready = None
    if sys.argv[1:]==['--wait']:
        os.environ.setdefault('OPENCV_IO_MAX_IMAGE_PIXELS','2073600')
        ready = wait_for_folder()
    try:
        main(ready)
        os._exit(0)      # the answer is written: leaving the libraries to tidy up kept the learner waiting for seconds
    except Refusal as exc:
        progress('refused',message=str(exc),**({'need':exc.need} if exc.need else {}))
        sys.exit(2)
    except (FileNotFoundError, ImportError):
        progress('refused',message='Ressource locale manquante. Vérifie les modules de l’atelier.')
        raise
