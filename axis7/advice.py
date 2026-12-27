"""One personal recommendation: what this take shows, times what this person's history says, times what is within reach.

Written rules, not a trained network. Every candidate exercise gets three marks between 0 and 1, and the total is
    0.5 * jeu + 0.3 * parcours + 0.2 * portee
* jeu       how much the exercise trains what went wrong in THIS take: size of each timing fault x relevance (table EFFECT),
            averaged over the faults with their size as weight, so a growing delay takes over from the other faults;
* parcours  how much this person still misses it: 1 - success rate over their last ten answers (no answer: one half);
* portee    how close their chance of success, given by the council of models, is to 70 %: neither won nor lost in advance.
So the same take gives different advice to two people, and the same person gets different advice when they play later or
earlier. `explore` shows it: it replays the rule on the same take with another delay or another history.
The relevance table and the three weights are teaching hypotheses, not the result of a study.
"""
from __future__ import annotations

import json
from datetime import datetime, timedelta

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, ConfigDict, Field

from . import council, identity, learning, prevision
from . import learning_catalog as cat
from . import multimodal_predictor as mmp

VERSION = 'declic-conseil-personnel-v1'
WEIGHTS = dict(jeu=.5, parcours=.3, portee=.2)
IDEAL = .70
WINDOW = 10
EFFECT = {
    # late: the next note is not ready. Reading ahead and an inner pulse prepare it.
    'retard': {'lecture': .9, 'pulsation': 1., 'rythme-echo': .4},
    # early: the note before is cut short. Copying exact durations teaches to wait.
    'avance': {'rythme-echo': 1., 'pulsation': .8, 'rythmes': .6},
    'regularite': {'pulsation': 1., 'rythme-echo': .8, 'rythmes': .4},
    'reprises': {'rythme-echo': 1., 'pulsation': .8, 'rythmes': .6},
    'rapides': {'rythme-echo': 1., 'rythmes': .7, 'pulsation': .5, 'lecture': .4},
    'sauts': {'intervalles': 1., 'echo': .7, 'melodies': .5, 'lecture': .4},
}
MAX_SHIFT = 250


def steadiness(notes, reach=3):
    """Share of notes within 80 ms of their neighbours' own pace: a tempo that breathes slowly is not an irregular one."""
    import statistics
    v = [n['offset_ms'] for n in notes]
    near = [abs(x-statistics.median(v[max(0, i-reach):i+reach+1])) for i, x in enumerate(v)]
    return sum(d <= 80 for d in near)/len(near)


def severity(finding, summary, crossed):
    """0 to 1: how far beyond the measurement error this fault goes."""
    code = finding['code']
    if code in ('retard', 'avance'):
        v = abs(summary['median_offset_ms'])/200
    elif code == 'regularite':
        v = (1-summary['steady'])*2
    else:
        c = next((c for c in crossed if c['category'] == code), None)
        v = (c['mean_abs_ms']-c['others_mean_abs_ms'])/100 if c and c['mean_abs_ms'] is not None else .3
    return round(min(1., max(.2, v)), 3)


def record_of(history, exercise, level=None):
    rows = [h for h in history if h['exercise'] == exercise and (level is None or h['level'] == level)]
    last = rows[-WINDOW:]
    return dict(answers=len(rows), recent=len(last), right=sum(bool(h['correct']) for h in last), last_at=rows[-1]['answered_at'] if rows else None)


def candidates(history, findings, summary, crossed):
    """(exercise, level, jeu, because) for every exercise open to this person that trains something heard in the take.
    A clean take has nothing to repair: then every open exercise is considered, and the history alone decides."""
    front = learning.frontier(history)
    faults = [(f, severity(f, summary, crossed)) for f in findings if f['code'] in EFFECT]
    size = {f['code']: s for f, s in faults}
    out = []
    for ex in cat.EXERCISES:
        if ex['id'] == prevision.MEASURE:
            continue
        parts = [(f['code'], round(s*EFFECT[f['code']].get(ex['id'], 0.), 3)) for f, s in faults if EFFECT[f['code']].get(ex['id'])]
        if faults and not parts:
            continue
        state = front.get(ex['id']) or {}
        level = state.get('level')
        if level is None:                                     # every level already won: the last one keeps it alive
            level = ex['levels'][-1]['level']
        out.append(dict(ex=ex, level=level, open=bool(state.get('available', True)), jeu=round(sum(size[c]*p for c, p in parts)/sum(size.values()), 3) if size else 0., because=max(parts, key=lambda x: x[1])[0] if parts else None))
    ready = [c for c in out if c['open']]
    return ready or out


def advise(who, history, analyses, findings, summary, crossed, at):
    """Every candidate with its three marks, best first. `analyses` holds this take too, so the network hears the delay."""
    found = candidates(history, findings, summary, crossed)
    ready = mmp.load()['status'] == 'ready'
    network = prevision.chances(history, [(c['ex'], c['level']) for c in found], analyses, at)[0] if ready else [None]*len(found)
    _, group, seen = council.of(who, history, analyses) if who else ([], council.Council(), {})
    rows = []
    for c, p in zip(found, network):
        ex, level = c['ex'], c['level']
        said = council.ask(history, group, seen, p, ex['id'], level, ex['skill'], at.isoformat())
        past = record_of(history, ex['id'])
        need = 1-past['right']/past['recent'] if past['recent'] >= 3 else .5
        reach = max(0., 1-abs(said['p']-IDEAL)/IDEAL) if said['p'] is not None else .5
        marks = dict(jeu=c['jeu'], parcours=round(need, 3), portee=round(reach, 3))
        rows.append(dict(exercise=ex['id'], title=ex['title'], skill=ex['skill'], level=level, because=c['because'], p=said['p'], network=p, record=past, marks=marks,
                         total=round(sum(WEIGHTS[k]*v for k, v in marks.items()), 4), href=f"/web/seance.html?exercise={ex['id']}&level={level}"))
    return sorted(rows, key=lambda r: (-r['total'], r['exercise']))


def _take(conn, analysis, member):
    """The notes and the owner of one stored take: alone (coord-…) or one musician of a group (ens-…)."""
    if analysis.startswith('ens-'):
        row = conn.execute('SELECT * FROM ensemble_analyses WHERE id=?', (analysis,)).fetchone() if conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='ensemble_analyses'").fetchone() else None
        if row:
            learning._learner(conn, row['owner'])
            m = next((m for m in json.loads(row['members']) if m['key'] == member), None)
            if m:
                return dict(id=f"{row['id']}:{m['key']}", owner=m.get('learner'), host=row['owner'], notes=m['notes'], at=row['created_at'], name=m['name'], instrument=m['instrument'], piece=row['piece'], relative=m.get('relative'))
    else:
        row = conn.execute('SELECT * FROM coordination_analyses WHERE id=?', (analysis,)).fetchone()
        if row:
            who = learning._learner(conn, row['learner'])
            return dict(id=row['id'], owner=row['learner'], host=row['learner'], notes=json.loads(row['notes']), at=row['created_at'], name=who['name'], instrument=row['instrument'], piece=row['piece'], relative=None)
    raise HTTPException(404, 'Cette prise n’existe plus.')


def study(take, who, name, history, analyses, shift=0, previous=None):
    """The whole chain on one take: faults, candidates, choice, words. `shift` adds the same delay to every note."""
    from . import coordination_service as coord, fusion, words
    notes = sorted(({**n, 'offset_ms': n['offset_ms']+shift} for n in take['notes']), key=lambda n: n['expected_s'])
    summary = dict(coord.summarize([n['offset_ms'] for n in notes]), steady=steadiness(notes))
    at = datetime.fromisoformat(take['at'])+timedelta(seconds=1)
    rep = fusion.build({'id': take['id'], 'learner': who or '-', 'created_at': take['at'], 'notes': notes, 'summary': summary, 'reference': {'kind': 'partition'}}, [], [])
    if rep['focus']['code'] == 'abstention':
        return dict(version=VERSION, status='abstention', why=rep['focus']['explanation'], summary=summary)
    own = [a for a in analyses if a['at'] < take['at'] and a['id'] != take['id']]+[dict(id=take['id'], at=take['at'], offsets=[n['offset_ms'] for n in notes], source='cette prise')]
    findings = list(rep['findings'])
    rel = take.get('relative') or {}
    if rel.get('significant') and not any(f['code'] in ('retard', 'avance') for f in findings):
        late = rel['median_ms']+0 > 0
        findings.append(dict(code='retard' if late else 'avance', label='Décalé par rapport aux autres', evidence='', source=['ensemble']))
        summary = {**summary, 'median_offset_ms': rel['median_ms'] if abs(rel['median_ms']) > abs(summary['median_offset_ms']) else summary['median_offset_ms']}
    ranked = advise(who, history, own if who else [], findings, summary, rep['cross'], at)
    best = ranked[0]
    out = dict(version=VERSION, status='ok', faults=[f['code'] for f in findings], choice=best, others=ranked[1:4], weights=WEIGHTS, ideal=IDEAL, answers=len(history),
               personal=bool(who), steady=summary['steady'], delay_ms=round(summary['median_offset_ms'], 1), within=summary['within_tolerance'], shift=shift)
    out['words'] = words.for_take(name, take, notes, summary, rep, best, history if who else None, previous, shift)
    return out


class Try(BaseModel):
    model_config = ConfigDict(extra='forbid')
    analysis: str = Field(min_length=5, max_length=80)
    member: str | None = Field(default=None, max_length=12)
    history: str | None = Field(default=None, max_length=80)        # whose history: a profile, or none
    shift_ms: int = Field(default=0, ge=-MAX_SHIFT, le=MAX_SHIFT)


router = APIRouter(prefix='/api/conseil', tags=['Conseil personnel'])


@router.post('/essai')
def explore(body: Try):
    """The same take, recalculated with another delay or another history. Nothing is stored."""
    with learning.connect() as conn:
        take = _take(conn, body.analysis, body.member)
        history, analyses, name = [], [], take['name']
        if body.history:
            a = identity.access(conn, body.history)
            if not (a['simulated'] or body.history == take['owner']):
                raise HTTPException(403, {'code': 'accord', 'detail': 'Ce profil n’a pas donné son accord pour cette prise.'})
            row = conn.execute('SELECT name FROM learners WHERE id=?', (body.history,)).fetchone()
            if not row:
                raise HTTPException(404, 'Profil inconnu sur cet ordinateur.')
            name = row['name']
            history = learning._history(conn, body.history, before=take['at'])
            analyses = learning.mm_analyses(conn, body.history)
    return study(take, body.history, name, history, analyses, body.shift_ms)
