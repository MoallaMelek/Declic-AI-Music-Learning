"""What the MultimodalGRU expects of this learner, and what it did with it. Reading only: no weight, no session, no advice changes.

Everything shown on the Prédiction page is computed here by the delivered network (multimodal_predictor) or read from the
stored cross reports (fusion). Nothing is invented: a value the network cannot give is None, with the reason.
"""
from __future__ import annotations

import json
import math
import threading
from datetime import datetime, timedelta

import numpy as np
from fastapi import APIRouter, HTTPException, Query

from . import council, dl_shadow, learning
from . import learning_catalog as cat
from . import learning_model as elo
from . import multimodal_predictor as mmp

router = APIRouter(prefix='/api/learn', tags=['Prédiction'])
SKILL = {s['id']: s['label'] for s in cat.SKILLS}
MEASURE = 'hauteur-seuil'                 # a measurement, not an exercise with levels to climb
MAX_IF = 12


def _exercise(exercise, level):
    ex = cat.EXERCISE_BY_ID.get(exercise)
    if ex is None or level not in [lv['level'] for lv in ex['levels']]:
        raise HTTPException(404, 'Cet exercice n’existe pas.')
    return ex


def _target(ex, level, at):
    return {'exercise': ex['id'], 'level': level, 'skill': ex['skill'], 'served': None, 'created_at': at.isoformat()}


def _run(arrays):
    """Mean probability of the two trained members, at every position of every sequence."""
    import torch
    with torch.inference_mode():
        args = [torch.as_tensor(np.stack([a[k] for a in arrays])) for k in ('x', 'pi', 'ci', 'diff', 'extra')]
        k = torch.as_tensor(np.stack([a['k'] for a in arrays]))
        out = [torch.sigmoid(m(*args).gather(-1, k[:, :, None])[:, :, 0]).numpy() for m in mmp._state['members']]
    return np.mean(out, 0)


def _encoded(rows):
    st = mmp._state
    e = mmp.encode(rows, st['vocab'], st['K'])
    return dict(e, raw=e['extra'], extra=mmp._normalised(e['extra'], st['norm']).astype(np.float32))


def chances(history, targets, analyses, at):
    """One probability per (exercise, level), as `multimodal_predictor.estimate` would give, in a single pass.

    Only the last row of the sequence differs from one question to the next: the history is encoded once."""
    st = mmp._state
    skills = [s['id'] for s in cat.SKILLS]
    rows, report = mmp.build_rows(history, _target(*targets[0], at), analyses)
    base = _encoded(rows)
    seen, now = {}, mmp._days(at.isoformat())
    for h in history:
        seen[h['skill']] = mmp._days(h['answered_at'])
    batch = []
    for ex, level in targets:
        ci, diff, raw, k = base['ci'].copy(), base['diff'].copy(), base['raw'].copy(), base['k'].copy()
        ci[-1] = st['vocab'].get(f"{ex['id']}@{level}", 0)
        diff[-1, 1] = elo.difficulty(ex['id'], level, None)
        raw[-1, 1] = np.log1p(max(0., now-seen[ex['skill']]) if ex['skill'] in seen else 0.)
        k[-1] = skills.index(ex['skill'])
        batch.append(dict(x=base['x'], pi=base['pi'], ci=ci, diff=diff, k=k, extra=mmp._normalised(raw, st['norm']).astype(np.float32)))
    p = _run(batch)[:, -1]
    known = [f"{ex['id']}@{level}" in st['vocab'] for ex, level in targets]
    return [float(v) if ok else None for v, ok in zip(p, known)], report


def _formula(history, ex, level):
    got = elo.predict(history, ex['skill'], ex['id'], level, None)
    return got.get('p') if got.get('status') == 'ok' else None


def _loss(pairs, i):
    eps = 1e-6
    return -sum(math.log(max(p[i], eps)) if p[0] else math.log(max(1-p[i], eps)) for p in pairs)/len(pairs)


def replay(history, rows):
    """What the council and the network say before each past answer when shown only what came before, and what happened."""
    if not history:
        return None
    done = [dict(p=round(r['conseil'], 4), network=r['reseau'], formula=r['formule'], ok=r['correct'], at=h['answered_at'], exercise=h['exercise'], level=h['level'])
            for h, r in zip(history, rows) if r['conseil'] is not None and r['reseau'] is not None]
    if not done:
        return None
    bands = _bands(done, 'p')
    pairs = [(d['ok'], d['p'], d['network'], d['formula']) for d in done if d['formula'] is not None]
    compared = None
    if len(pairs) >= 30:
        compared = dict(n=len(pairs), conseil=_loss(pairs, 1), network=_loss(pairs, 2), formula=_loss(pairs, 3))
    every = [(d['ok'], d['p'], d['network']) for d in done]
    return dict(n=len(done), bands=bands, network_bands=_bands(done, 'network'), compared=compared, conseil=_loss(every, 1), network=_loss(every, 2),
                last=[dict(d, network=round(d['network'], 4)) for d in done[-60:]])


def _bands(done, key):
    bands = []
    for low, high in ((0, .2), (.2, .4), (.4, .6), (.6, .8), (.8, 1.01)):
        inside = [d for d in done if low <= d[key] < high]
        if len(inside) >= 8:                      # fewer answers than that would only show luck
            bands.append(dict(low=low, high=min(high, 1.), n=len(inside), announced=sum(d[key] for d in inside)/len(inside), real=sum(d['ok'] for d in inside)/len(inside)))
    return bands


def _lately(rows):
    """The last ten answers to one question, for the plain sentence under the chance."""
    last = rows[-council.K:]
    return dict(recent=len(last), right=sum(bool(h['correct']) for h in last), last_at=last[-1]['answered_at'] if last else None)


_cache, _lock = {}, threading.Lock()


def _state_of(learner_id):
    with learning.connect() as conn:
        learning._learner(conn, learner_id)
        return learning._history(conn, learner_id), learning.mm_analyses(conn, learner_id)


def _ready():
    state = mmp.load()
    if state['status'] != 'ready':
        raise HTTPException(503, mmp.REASONS.get(state.get('reason'), 'Le réseau n’est pas disponible sur cet ordinateur.'))


@router.get('/learners/{learner_id}/prevision')
def prevision(learner_id: str):
    history, analyses = _state_of(learner_id)
    _ready()
    at = learning._now()
    key = (learner_id, len(history), history[-1]['id'] if history else None, len(analyses), at.isoformat()[:13])
    with _lock:
        if key in _cache:
            return _cache[key]
    targets = [(ex, lv['level']) for ex in cat.EXERCISES if ex['id'] != MEASURE for lv in ex['levels']]
    p, report = chances(history, targets, analyses, at)
    state, front = learning.mastery(history), learning.frontier(history)
    tried = {}
    for h in history:
        tried.setdefault((h['exercise'], h['level']), []).append(h)
    past, group, seen = council.of(learner_id, history, analyses)
    said = [council.ask(history, group, seen, v, ex['id'], lv, ex['skill'], at.isoformat()) for (ex, lv), v in zip(targets, p)]
    grid = [dict(exercise=ex['id'], title=ex['title'], skill=ex['skill'], skill_label=SKILL[ex['skill']], level=lv, p=q['p'], network=v, formula=q['voices']['formule'], voices=q['voices'], shares=q['shares'],
                 label=next(x['label'] for x in ex['levels'] if x['level'] == lv), tried=len(tried.get((ex['id'], lv), [])), **_lately(tried.get((ex['id'], lv), [])),
                 mastered=state[(ex['id'], lv)]['status'] == 'maitrise' or bool(state[(ex['id'], lv)].get('covered_by')),
                 now=(front.get(ex['id']) or {}).get('level') == lv) for (ex, lv), v, q in zip(targets, p, said)]
    plan = [b for b in learning.plan_session(history, 'seance') if b['exercise'] != MEASURE]
    first = plan[0] if plan else dict(exercise='hauteur-comparaison', level=1)
    recent = [a for a in sorted(analyses, key=lambda a: a['at'])][-1:]
    out = dict(next=dict(exercise=first['exercise'], level=first['level']), grid=grid, replay=replay(history, past), council=dict(version=council.VERSION, names=council.SAY, weights=group.w, study=council_results()),
               heard=dict(answers=len(history), last_answer=history[-1]['answered_at'] if history else None,
                          coordination=report['coordination'], recording=recent[0]['at'] if recent else None),
               network=dict(parameters=mmp.PARAMETERS, members=len(mmp.SEEDS), version=mmp._state['version'], trained_on='1 000 élèves simulés',
                            decides=learning.DECISION_POLICY['multimodal_decisions']),
               study=study())
    with _lock:
        _cache.clear() if len(_cache) > 40 else None
        _cache[key] = out
    return out


def council_results():
    """The three evaluations announced in docs/PROTOCOLE-CONSEIL.md, read from their files."""
    out = []
    for key, label in (('vrai-eleve', 'Le vrai élève'), ('simulateur-A', 'Élèves simulés neufs'), ('simulateur-B', 'Autre simulateur, jamais vu')):
        try:
            d = json.loads((mmp.ART.parent/'conseil'/f'{key}.json').read_text(encoding='utf-8'))
            v = d['conseil_vs']
            out.append(dict(id=key, label=label, answers=v['reseau']['n'], learners=d['learners'], network=v['reseau']['b'], conseil=v['reseau']['a'], gain=v['reseau']['gain'], low=v['reseau']['low'], high=v['reseau']['high'],
                            formula=dict(conseil=v['formule']['a'], formula=v['formule']['b'], low=v['formule']['low'], high=v['formule']['high'], n=v['formule']['n'])))
        except (OSError, ValueError, KeyError):
            continue
    return out


def study():
    """The published benchmark on simulated learners, read from its files."""
    import csv
    try:
        rows = json.loads((mmp.ART/'metrics.json').read_text(encoding='utf-8'))
        mean = {}
        for r in rows:
            mean.setdefault(r['model'], []).append(r['logloss'])
        with open(mmp.ART/'paired_bootstrap.csv', encoding='utf-8') as f:
            gain = next(r for r in csv.DictReader(f) if r['comparator'] == 'Elo')
        loss = {k: sum(v)/len(v) for k, v in mean.items()}
        return dict(answers=rows[0]['n'], learners=int(gain['clusters']), loss=loss, gain=float(gain['logloss_gain']),
                    gain_low=float(gain['ci_low']), gain_high=float(gain['ci_high']), share=float(gain['logloss_gain'])/loss['Elo'])
    except (OSError, ValueError, KeyError, StopIteration):
        return None


@router.get('/learners/{learner_id}/prevision/regards')
def senses(learner_id: str, exercise: str, level: int):
    """The same question asked again with one thing hidden from the network, the way it learned to do without it."""
    ex = _exercise(exercise, level)
    history, analyses = _state_of(learner_id)
    _ready()
    at = learning._now()
    _, group, seen = council.of(learner_id, history, analyses)

    def ask(h, a):
        network = chances(h, [(ex, level)], a, at)[0][0]
        q = council.ask(h, group if h else council.Council(), seen if h else {}, network, exercise, level, ex['skill'], at.isoformat())
        return q['p'], network
    full, no_history, no_take = ask(history, analyses), ask([], analyses), ask(history, [])
    return dict(p=full[0], network=full[1], formula=_formula(history, ex, level), without=dict(history=no_history[0], coordination=no_take[0]))


@router.get('/learners/{learner_id}/prevision/et-si')
def what_if(learner_id: str, exercise: str, level: int, suite: str = Query(default='', pattern=r'^[01]{0,12}$'), jours: int = Query(default=0, ge=0, le=60)):
    """The network's real answer to imagined ones: `suite` is a row of 1 (right) and 0 (wrong), one a minute. Nothing is stored."""
    ex = _exercise(exercise, level)
    history, analyses = _state_of(learner_id)
    _ready()
    start = learning._now()+timedelta(days=jours)
    imagined = [dict(exercise=exercise, level=level, skill=ex['skill'], correct=c == '1', answered_at=(start+timedelta(minutes=i)).isoformat(),
                     created_at=(start+timedelta(minutes=i)).isoformat(), served=None, cents=None) for i, c in enumerate(suite)]
    rows, _ = mmp.build_rows([*history, *imagined], _target(ex, level, start+timedelta(minutes=len(suite))), analyses)
    network = _run([_encoded(rows)])[0][len(history):]
    formula = [_formula([*history, *imagined[:i]], ex, level) for i in range(len(suite)+1)]
    # The council lives each imagined answer too: its voices speak, then the ones that saw it coming gain weight.
    _, group, seen = council.of(learner_id, history, analyses)
    joint, mine = council.Council(), {k: list(v) for k, v in seen.items()}
    joint.w, both = dict(group.w), []
    known = f'{exercise}@{level}' in mmp._state['vocab']
    for i in range(len(suite)+1):
        when = (start+timedelta(minutes=i)).isoformat()
        q = council.ask([*history, *imagined[:i]], joint, mine, float(network[i]) if known else None, exercise, level, ex['skill'], when)
        both.append(q['p'])
        if i < len(suite):
            joint.hear(q['voices'], imagined[i]['correct'])
            mine.setdefault((exercise, level), []).append(imagined[i]['correct'])
    return dict(conseil=both, network=[float(v) for v in network], formula=formula)


@router.get('/sessions/{session_id}/pari')
def bet(session_id: str):
    """After a lesson: how many right answers the network expected, from what it stored before each one, and how many there were."""
    with learning.connect() as conn:
        s = learning._session(conn, session_id)
        rows = conn.execute("""SELECT COALESCE(c.p, m.p) AS p, i.correct FROM mm_predictions m JOIN items i ON i.id=m.item_id LEFT JOIN council_predictions c ON c.item_id=i.id
                               WHERE i.session=? AND i.answered_at IS NOT NULL AND i.exercise<>? AND m.status='ok' AND m.computed_at<i.answered_at""", (session_id, MEASURE)).fetchall()
    if s['kind'] == 'evaluation' or len(rows) < 4:
        return dict(n=len(rows), expected=None, got=None)
    return dict(n=len(rows), expected=round(sum(r['p'] for r in rows), 2), got=sum(r['correct'] for r in rows))


@router.get('/learners/{learner_id}/bilans')
def reports(learner_id: str):
    """Every cross report of this learner, newest first: alone on a score, or their own part in a group."""
    from . import fusion
    out = []
    with learning.connect() as conn:
        learning._learner(conn, learner_id)
        for r in conn.execute('SELECT * FROM coordination_analyses WHERE learner=? ORDER BY created_at DESC LIMIT 12', (learner_id,)):
            got = fusion.stored(conn, r['id'])
            if got:
                out.append(dict(kind='seul', id=r['id'], at=r['created_at'], piece=r['piece'], instrument=r['instrument'], attempt=r['attempt'],
                                summary=json.loads(r['summary']), report=got))
        if conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ensemble_analyses'").fetchone():
            for r in conn.execute('SELECT * FROM ensemble_analyses WHERE owner=? ORDER BY created_at DESC LIMIT 6', (learner_id,)):
                full = json.loads(r['report'])
                out.append(dict(kind='ensemble', id=r['id'], at=r['created_at'], piece=r['piece'], conclusion=full.get('conclusion'),
                                members=[dict(name=m['name'], instrument=m['instrument'], report=(full.get('members') or {}).get(m['key'])) for m in json.loads(r['members'])]))
    return sorted(out, key=lambda x: x['at'], reverse=True)


@router.get('/equipe')
def team():
    """The networks and readers working in DÉCLIC, and whether each one is really there on this computer."""
    from . import scientific_integration as science
    from .atelier import engraving, optical
    from .atelier.integrity import KNOWN
    from .atelier.vision import ASSETS
    there = lambda group, *more: all((ASSETS/n).is_file() for n in [*(k for k in KNOWN if k.startswith(group+'/') and k.endswith('.pt')), *more])
    shadow = all((dl_shadow.MODEL_ROOT/m/'model.pt').is_file() for m in dl_shadow.MEMBERS)
    main = all((mmp.ART/f'MultimodalGRU_{s}'/'best.pt').is_file() for s in mmp.SEEDS)
    rows = [
        ('prediction', 'MultimodalGRU', 'Prédit ta réussite avant chaque question', 'Deux réseaux entraînés, 23 969 réglages chacun', None, main),
        ('ombre', 'EnhancedGRU', 'Donne un second avis, enregistré à côté', 'Cinq réseaux', None, shadow),
        ('coordination', 'GraphNet', 'Mesure si tu joues trop tôt, trop tard ou juste', 'Réseau de graphe', '/web/coordination.html', bool(science.coordination_status().get('executable'))),
        ('ecoute', 'Onsets and Frames', 'Écrit les notes de ton piano', 'Réseau audio', '/web/atelier.html?mode=audio', there('audio')),
        ('violon', 'MUSC', 'Écrit les notes de ton violon', 'Réseau audio', '/web/atelier.html?mode=audio&instrument=violon', there('violin')),
        ('mains', 'BiGRU, TCN et Transformer', 'Voit quel doigt joue quelle note', 'Trois réseaux qui votent', '/web/atelier.html?mode=piano', there('piano', 'hand_landmarker.task')),
        ('guitare', 'TipNet', 'Repère tes doigts sur le manche', 'Réseau d’images', '/web/atelier.html?mode=guitar', there('guitar')),
        ('posture', 'Coach et KP2', 'Regarde ta posture', 'Règles et réseau', '/web/atelier.html?mode=posture', there('posture', 'pose_landmarker_heavy.task')),
        ('partition', 'Lecteur de partitions', 'Lit une page prise en photo', 'Vision, avec un réseau en second regard', '/web/atelier.html?mode=scan', not optical.missing()),
        ('ecriture', 'MIDI2ScoreTransformer', 'Dessine la partition de ce que tu joues', 'Réseau de type Transformer', '/web/atelier.html?mode=audio', bool(engraving.available())),
    ]
    return [dict(id=i, name=n, does=d, kind=k, href=h, ready=ok) for i, n, d, k, h, ok in rows]
