"""Visual inference adapters. Pixels and landmarks are transient."""
import json
import sys
from pathlib import Path
import numpy as np
import torch

from . import meter

ASSETS = Path(__file__).resolve().parents[2] / 'runtime/atelier'


def load(path):
    return torch.load(path, map_location='cpu', weights_only=True)


def chord_checks(notes, table):
    # Same-hand onset groups and signed pitch intervals from O05. Never grade a chord.
    from itertools import combinations
    groups = []
    for hand in ('L','R'):
        last = None
        for row in notes:
            if row.get('detector',0)<.5 or not row['finger'].startswith(hand):
                continue
            t = round(row['start'],2)
            if last is None or t-last>.03000001:
                groups.append([])
            groups[-1].append(row)
            last = t
    for group in groups:
        for a,b in combinations(sorted(group,key=lambda x:x['finger']),2):
            hand,da = a['finger']
            db = b['finger'][1]
            delta = (b['pitch']-a['pitch'])*table['sign'][hand]
            limits = table['range'].get(hand+da+db)
            if da==db and delta:
                reason='same_finger'
            elif limits and delta<limits[1]:
                reason='crossed'
            elif limits and delta>limits[2]:
                reason='reach'
            else:
                continue
            for row in (a,b):
                row['check']=reason


@torch.inference_mode()
def identify(notes, lm):
    from . import fingers as net
    root = ASSETS / 'piano'
    cfg = json.loads((root/'pipeline_config.json').read_text())
    with torch.serialization.safe_globals([np._core.multiarray.scalar, np.dtype,
                                            np.dtypes.Float64DType, np.dtypes.Float32DType]):
        selected = load(root/'best_model.pt')
    models = [net.GRUModel(), net.TCNModel(), net.TransformerModel()]
    for model, name in zip(models[:2], ('m1_best.pt','m2_best.pt')):
        model.load_state_dict(load(root/name)['model_state_dict'], strict=True)
    models[2].load_state_dict(selected['state_dict'], strict=True)
    prior = net.FingerPrior()
    prior.load_state_dict(load(root/'prior_best.pt'), strict=True)
    kcx, black = np.asarray(selected['kcx']), np.asarray(selected['kblack'])
    p = np.array([n['pitch'] for n in notes], dtype=np.int64)
    t = np.array([n['start'] for n in notes], dtype=np.float32)
    dur = np.array([n['end']-n['start'] for n in notes], dtype=np.float32)
    n = len(p)
    context = net.ctx_generic(p,t,dur,np.arange(n),np.zeros(n,int),np.full(n,n),black)
    pitch = torch.from_numpy(p)
    usual = prior.eval()(torch.from_numpy(context), pitch).softmax(1).numpy()
    key = torch.tensor(np.stack([black[p], kcx[p]/52],1), dtype=torch.float32)
    frame = np.rint(t*cfg['fps']).astype(int)
    before, after = cfg['window']
    ensemble = []
    for turn,shift in enumerate(cfg['DET_SHIFTS']):
        meter.current().at((turn+1)/(len(cfg['DET_SHIFTS'])+1))
        idx = frame[:,None] + shift + np.arange(-before, after+1)
        x = lm[np.clip(idx,0,len(lm)-1)].astype(np.float32)
        seen = np.isfinite(x[:,:,:,0,0])
        x[...,0] -= kcx[p,None,None,None]
        x[...,2] *= 10
        x[~seen] = 0
        features = torch.from_numpy(np.nan_to_num(x))
        mask = torch.from_numpy(seen.astype('float32'))
        for model in models:
            out = model.eval()(features, mask, pitch, key)
            ensemble.append(out['logits'].softmax(1).numpy())
    v, finger, conf, prob = net.assess_fingering(np.mean(ensemble,0), usual, cfg['TAU'], cfg['C_MIN'])
    covered = 0
    for i, row in enumerate(notes):
        f = frame[i]
        # Never infer a finger from key context alone.
        hand = int(finger[i])//5
        near = lm[max(0,f-3):f+4,hand,:,0]
        if not (0 <= f < len(lm)) or not np.isfinite(near).any():
            row['verdict'] = 'not_visible'
            continue
        covered += 1
        row.update(finger=selected['classes'][finger[i]], detector=round(float(conf[i]),4),
                   prior=round(float(prob[i]),4), verdict=str(v[i]))
        # What the network of usual fingerings expects here, for the hand that played: thumb to little finger.
        same = {c[1]:float(usual[i][k]) for k,c in enumerate(selected['classes']) if c[0]==row['finger'][0]}
        total = sum(same.values()) or 1.
        row['usual'] = [round(same.get(str(k),0.)/total,3) for k in range(1,6)]
    chord_checks(notes,json.loads((root/'reach.json').read_text()))
    return {'coverage':round(covered/n,3),'visible':covered,
            'confident':sum(r.get('detector',0)>=cfg['C_MIN'] for r in notes)}


def detector(kind):
    from mediapipe.tasks.python import BaseOptions, vision
    hand = kind == 'hand'
    task = ASSETS / ('hand_landmarker.task' if hand else 'pose_landmarker_heavy.task')
    config = dict(base_options=BaseOptions(model_asset_buffer=task.read_bytes()),
                  running_mode=vision.RunningMode.VIDEO)
    if hand:
        return vision.HandLandmarker.create_from_options(vision.HandLandmarkerOptions(**config, num_hands=2))
    return vision.PoseLandmarker.create_from_options(vision.PoseLandmarkerOptions(**config, num_poses=1))


def detect(model,rgb,t):
    import mediapipe as mp
    return model.detect_for_video(mp.Image(image_format=mp.ImageFormat.SRGB,data=np.ascontiguousarray(rgb)),round(t*1000))


def hands(frames, points, notes):
    import cv2
    H = cv2.getPerspectiveTransform(np.float32(points), np.float32([[0,0],[52,0],[52,1],[0,1]]))
    times, rows, overlay = [], [], []
    with detector('hand') as model:
        for t, rgb in frames:
            result = detect(model,rgb,t)
            row = np.full((2,21,3), np.nan, dtype=np.float32)
            drawn = [None, None]
            for labels, landmarks in zip(result.handedness, result.hand_landmarks):
                # Tasks already uses the delivered notebook's hand order.
                hand = int(labels[0].category_name == 'Right')
                pts = np.array([[m.x,m.y,m.z] for m in landmarks],np.float32)
                xy = cv2.perspectiveTransform(pts[None,:,:2].copy(),H)[0]
                drawn[hand] = pts[:,:2].round(3).tolist()
                row[hand,:,:2] = np.clip(xy,[-10,-10],[62,10])
                row[hand,:,2] = pts[:,2]
            rows.append(row)
            times.append(t)
            if any(drawn) and (not overlay or t-overlay[-1][0] >= .075):
                overlay.append([round(t,3), *([[round(float(a),3) for a in p] for p in d] if d else None for d in drawn)])
    if not times:
        raise ValueError('video')
    times = np.array(times)
    ticks = np.arange(0,times[-1]+.016,1/60)
    nearest = np.searchsorted((times[:-1]+times[1:])/2,ticks)
    lm = np.stack(rows)[nearest].astype(np.float16)
    lm[np.abs(times[nearest]-ticks)>.075] = np.nan
    from . import technique
    meter.current().start('fingers')
    found = identify(notes,lm)
    meter.current().at(1)
    return dict(found, technique=technique.piano(notes), overlay=overlay)


def natural_side(crop, meta):
    """Show the network a hand the way a right-handed player is seen from the front, the nut on the right.

    The delivered crop is mirrored the other way: the network then names the fingers in reverse, the little finger
    next to the nut. On three real videos this side gives the right order and a clearer answer (median peak
    0.72, 0.75, 0.58 before, 0.88, 0.85, 0.83 after). The delivered file is left as it is."""
    x0, y0, scale, flip_x, flip_y = meta
    return np.ascontiguousarray(crop[:,::-1]), (x0, y0, scale, not flip_x, flip_y)


SPREAD = 1.23        # the outer strings are about 36 mm apart at the nut and 45 mm at the twelfth fret


def neck(board, pts):
    """A real neck widens towards the body. The delivered board reads that as perspective, and pushes a finger up to
    half a fret towards the body in the middle of the neck. Same four points, the true outline instead of a rectangle."""
    import cv2
    far = 1-2.**(-board.ref_fret/12)
    src = np.float32([pts['nut_low'],pts['ref_low'],pts['ref_high'],pts['nut_high']])
    H = cv2.getPerspectiveTransform(src,np.float32([[0,-.5],[far,-.5*SPREAD],[far,.5*SPREAD],[0,.5]]))
    back = np.linalg.inv(H)
    wide = lambda u: 1+(SPREAD-1)*u/far

    def to_uv(points):
        p = cv2.perspectiveTransform(np.float32(points).reshape(-1,1,2),H).reshape(-1,2)
        return np.stack([p[:,0],p[:,1]/wide(p[:,0])+.5],1)

    def to_img(uv):
        q = np.float32(uv).reshape(-1,2)
        q = np.stack([q[:,0],(q[:,1]-.5)*wide(q[:,0])],1).astype(np.float32)
        return cv2.perspectiveTransform(q.reshape(-1,1,2),back).reshape(-1,2)
    board.to_uv, board.to_img = to_uv, to_img
    return board


def behind(d):
    """Where the fingertip is between two frets: 0 against the fret nearer the head, 1 against the one that makes the note."""
    x = -12*float(np.log2(1-min(d['u'],.98)))
    return round(x-(d['fret']-1),2)


def guitar(frames, points, chord):
    folder = ASSETS/'guitar'
    sys.path.insert(0,str(folder))
    import guitar_infer as gi
    model = gi.load_model(folder/'tipnet_resnet34_v3.pt','cpu')
    crops, metas, times = [], [], []
    for t,rgb in frames:
        if times and t-times[-1]<.095:
            continue
        if not times:
            pts = dict(zip(gi.POINT_KEYS, np.asarray(points)*[rgb.shape[1],rgb.shape[0]]))
            board = neck(gi.make_board(pts), pts)
        crop, meta = natural_side(*gi.crop_for(board,rgb[:,:,::-1].copy(),gi.CROP_FRET))
        crops.append(crop)
        metas.append(meta)
        times.append(t)
    if not crops:
        raise ValueError('video')
    meter.current().start('fingers')
    with meter.current().layers(model,-(-len(crops)//32)):
        predictions, conf = gi.predict(model,crops,'cpu')
    # A heatmap has an argmax even on an empty image. Abstain on featureless crops.
    blank = all(float(np.std(crop))<2.0 for crop in crops)
    heatmap = round(float(np.median(conf[:,1:])),4)
    samples, overlay = [], []
    for loc,meta,t in zip(predictions,metas,times):
        full = gi.uncrop(loc,meta)
        tips = {k:tuple(map(float,full[k])) for k in range(1,5)}
        samples.append(dict(t=t,dets=gi.map_fingers(board,tips)))
        overlay.append([round(t,3), (full[1:5]/[rgb.shape[1],rgb.shape[0]]).round(4).tolist()])
    positions = []
    for grip in gi.segment_grips(samples,win=5,min_len=3):
        decision = gi.judge_grip(grip['dets'],chord=chord) if chord in gi.CHORDS and not gi.geometry_warnings(pts) else {'verdict':'UNCERTAIN'}
        positions.append(dict(start=round(float(grip['t0']),2),end=round(float(grip['t1']),2),
                              hint=decision['verdict'],
                              shape=[dict(finger=int(d['finger']),string=int(d['string']),fret=int(d['fret']),back=behind(d)) for d in grip['dets']],
                              fingers=[
                                  dict(finger=gi.FINGER_NAMES[d['finger']],string=gi.STRING_NAMES[d['string']],fret=int(d['fret']))
                                  for d in grip['dets']]))
    if blank:
        positions,overlay = [],[]
    from . import technique
    return dict(chord=chord, positions=positions, **technique.guitar(positions,{**gi.CHORDS,**technique.MORE_CHORDS}),frames=len(times),overlay=overlay,
                median_heatmap_peak=heatmap,blank=blank,
                geometry_ok=not gi.geometry_warnings(pts), confidence=None,
                coverage=round(sum(x['end']-x['start'] for x in positions)/max(.1,times[-1]),3))


def visible(xy, vis):
    """The 17 points of the body in shares of the picture; a point the camera cannot see is left out."""
    return [[round(float(x),3),round(float(y),3)] if v>=.35 and -.05<=x<=1.05 and -.05<=y<=1.05 else None for (x,y),v in zip(xy,vis)]


def parts_of(r):
    """The parts of the body the coach is correcting on this picture. Empty: nothing wrong."""
    found = []
    for key,level,_ in r.get('items') or []:
        part = next((p for p in ('back','head','sh','arms','pos') if key.startswith(p)),None)
        if level and part and part not in found:
            found.append(part)
    return found


def posture(frames, instrument, feedback=None):
    folder = ASSETS/'posture'
    sys.path.insert(0,str(folder))
    from coach import Coach
    from extract import COCO_FROM_MP
    from deep_opinion import DeepOpinion
    coach = Coach(instrument)
    coach.auto_delay = 1.5
    opinion = None
    if all((folder/name).is_file() for name in ('reseaux_5graines.pt','vocab.json','geo_mu.npy','geo_sd.npy','final.json')):
        opinion = DeepOpinion(folder)
    samples, seen, count, previous = [],0,0,-1
    hidden, assumed, guides, kept, live = None, False, {}, [], feedback is not None
    with detector('pose') as model:
        meter.current().start('pose')
        for t,rgb in frames:
            if t-previous<.09:
                continue
            previous = t
            count += 1
            pose = detect(model,rgb,t)
            if not pose.pose_landmarks:
                if feedback:
                    feedback({'message':'Recule pour montrer la tête, les épaules, les hanches et les genoux.'})
                continue
            seen += 1
            landmarks = [pose.pose_landmarks[0][i] for i in COCO_FROM_MP]
            xy = np.array([[p.x,p.y] for p in landmarks])
            vis = np.array([p.visibility for p in landmarks])
            world = np.array([[p.x,p.y,p.z] for p in (pose.pose_world_landmarks[0][i] for i in COCO_FROM_MP)])
            h,w = rgb.shape[:2]
            r = coach.step(xy,vis,w,h,t,world)
            if not live:
                kept.append((xy,vis,w,h,t,world))
            if not r['ok']:
                continue
            if r['stage']!='coach':
                guides[r['msg']] = guides.get(r['msg'],0)+1
            # Knees out of the picture: the delivered coach waits for its `k` key ("yes, seated"). Nobody can press it
            # on a recording, so after a moment the player is taken as seated, and the page says so.
            if 'genoux' in (r.get('instr') or ''):
                hidden = t if hidden is None else hidden
                if t-hidden>=(1.5 if live else .5):
                    coach.seated_override = assumed = True
            else:
                hidden = None
            if feedback:
                bad = parts_of(r)
                feedback({'message':r['msg'], 'stage': r['stage'], 'points':visible(xy,vis),
                          'state': None if r['stage']!='coach' else 'bad' if bad else 'ok', 'parts':bad})
            if live and r['stage']=='coach' and r['score'] is not None and (not samples or t-samples[-1]['start']>=.5):
                pred = opinion.predict(xy,vis,w,h,instrument) if opinion else None
                samples.append(dict(start=round(t,2),rule=r['msg'],partial=bool(r.get('partial')),
                                    neural=pred[0] if pred else None,confidence=round(pred[1],3) if pred else None))
    general, overlay, rules = False, [], []
    if not live:
        meter.current().start('judge')
    if kept:
        # A recording is judged from its first second, once the reference measured above is known. Too short, or never
        # still enough, to measure one: the delivered coach has a mode for that (`no_calib`, `image_mode`), the general
        # rules alone, without comparing the player with herself.
        general = coach.ref is None
        again = Coach(instrument)
        again.auto, again.seated_override = False, assumed or general or coach.seated_override
        if general:
            again.image_mode, again.no_calib = True, True
        else:
            again.refs, again.ref, again.group = dict(coach.refs), coach.ref, coach.group
        # The coach needs a few pictures to settle (which way the player faces, smoothed angles). It gets the opening
        # second once for nothing, so that the first judged picture is not an artefact of its own start.
        for xy,vis,w,h,t,world in [k for k in kept if k[4]-kept[0][4]<1.5]:
            again.step(xy,vis,w,h,t-1.6,world)
        for xy,vis,w,h,t,world in kept:
            r = again.step(xy,vis,w,h,t,world)
            judged = bool(r['ok'] and r['stage']=='coach' and r['score'] is not None)
            bad = parts_of(r) if judged else []
            if judged and r['msg'] not in rules:
                rules.append(r['msg'])
            overlay.append([round(t,3), visible(xy,vis), 'bad' if bad else 'ok' if judged else None, bad,
                            rules.index(r['msg']) if judged else None])
            if judged and (not samples or t-samples[-1]['start']>=.5):
                pred = opinion.predict(xy,vis,w,h,instrument) if opinion else None
                samples.append(dict(start=round(t,2),rule=r['msg'],partial=bool(r.get('partial')),
                                    neural=pred[0] if pred else None,confidence=round(pred[1],3) if pred else None))
        assumed, general = assumed or general, general and bool(samples)
    return dict(general_rules=general, overlay=overlay, rules=rules, samples=samples, frames=count, seen=seen, coverage=round(seen/max(1,count),3),
                calibrated=bool(coach.ref), neural_available=opinion is not None,
                seated_assumed=assumed and bool(samples), guide=max(guides,key=guides.get) if guides else None)
