"""The council: the MultimodalGRU, helped by the other forecasters of DÉCLIC. No network is trained or changed here.

Four voices speak before each answer, from strictly earlier answers only:
* reseau   the MultimodalGRU (mean of its two delivered members);
* second   the five EnhancedGRU members (mean), when they know the question;
* formule  the reference formula, when it has enough answers;
* repere   the MultimodalGRU's own forecast, anchored on the learner's last answers to this very question type:
           (K * p + right answers) / (K + answers), over the last K. A network that says 76 % and sees 2 right out of 10
           has to come down.
Their weights are the learner's own: every voice starts equal, then a voice that saw the last answer coming gains weight
(Bayesian averaging of experts), and a small share is redistributed each time so that a voice can come back (fixed share,
Herbster & Warmuth 1998). A silent voice keeps its weight. Nothing is fitted on data: K and SHARE were written in
docs/PROTOCOLE-CONSEIL.md before the first evaluation, K being the ten answers DÉCLIC already uses to judge a level.
"""
from __future__ import annotations

import math

VERSION = 'declic-conseil-v1'
VOICES = ('reseau', 'second', 'formule', 'repere')
K = 10
SHARE = .02
EPS = 1e-3


def anchored(p, last):
    """last: the earlier answers (booleans) to the same exercise and level, oldest first."""
    if p is None:
        return None
    last = last[-K:]
    return (K*p+sum(last))/(K+len(last))


class Council:
    """One learner's council, fed answer after answer."""
    def __init__(self):
        self.w = {v: 1/len(VOICES) for v in VOICES}

    def say(self, voices):
        """The council's forecast from the voices that speak (None: silent), and who counted for how much."""
        there = {v: min(1-EPS, max(EPS, p)) for v, p in voices.items() if p is not None}
        if not there:
            return None, {}
        total = sum(self.w[v] for v in there)
        shares = {v: self.w[v]/total for v in there}
        return sum(shares[v]*there[v] for v in there), shares

    def hear(self, voices, correct):
        """The answer is known: the voices that saw it coming gain weight, the silent ones keep theirs."""
        there = {v: min(1-EPS, max(EPS, p)) for v, p in voices.items() if p is not None}
        if not there:
            return
        mass = sum(self.w[v] for v in there)
        gained = {v: self.w[v]*(p if correct else 1-p) for v, p in there.items()}
        total = sum(gained.values())
        for v in there:
            self.w[v] = mass*gained[v]/total
        self.w = {v: (1-SHARE)*x+SHARE/len(VOICES) for v, x in self.w.items()}


def replay(rows):
    """rows, in order: dict(key, correct, reseau, second, formule). Adds repere, conseil, poids to each, causally."""
    council, seen = Council(), {}
    for r in rows:
        r['repere'] = anchored(r['reseau'], seen.get(r['key'], []))
        voices = {v: r[v] for v in VOICES}
        r['conseil'], r['poids'] = council.say(voices)
        council.hear(voices, r['correct'])
        seen.setdefault(r['key'], []).append(bool(r['correct']))
    return council, seen


def log_loss(pairs):
    return -sum(math.log(max(1e-6, p if y else 1-p)) for y, p in pairs)/len(pairs)


# ---------------------------------------------------------------- the voices, read from the delivered models
SAY = {'reseau': 'Ton MultimodalGRU', 'second': 'Les cinq EnhancedGRU', 'formule': 'La formule de référence', 'repere': 'Le MultimodalGRU, recalé sur tes dernières réponses'}


def voices(history, analyses):
    """One row per past answer: what each delivered model says from strictly earlier answers, then the council's view."""
    from datetime import datetime, timedelta
    from . import dl_shadow, prevision, sim_models
    from . import multimodal_predictor as mmp
    if not history:
        return [], Council(), {}
    last = history[-1]
    after = (datetime.fromisoformat(last['answered_at'])+timedelta(seconds=1)).isoformat()
    ready = mmp.load()['status'] == 'ready'
    if ready:
        rows, _ = mmp.build_rows(history, dict(exercise=last['exercise'], level=last['level'], skill=last['skill'], served=None, created_at=after), analyses)
        main = prevision._run([prevision._encoded(rows)])[0][:-1]
    shadow = dl_shadow.load()
    keyed = [dict(key=sim_models.item_key(h['exercise'], h['level'], h['cents']), answered_at=h['answered_at'], skill=h['skill'], y=int(h['correct'])) for h in history]
    five = [sim_models.predict_gru(m, cfg, keyed) for m, cfg in shadow['members']] if shadow['status'] == 'ready' else []
    out = []
    for i, h in enumerate(history):
        known = ready and f"{h['exercise']}@{h['level']}" in mmp._state['vocab']
        speaks = five and keyed[i]['key'] in shadow['vocabulary'] and i >= dl_shadow.MIN_HISTORY
        p = h['prediction']
        out.append(dict(key=(h['exercise'], h['level']), correct=bool(h['correct']), session=h.get('session'), at=h['answered_at'],
                        reseau=float(main[i]) if known else None, second=sum(f[i] for f in five)/len(five) if speaks else None,
                        formule=p.get('p') if p.get('status') == 'ok' else None))
    council, seen = replay(out)
    return out, council, seen


_kept, _lock = {}, __import__('threading').Lock()


def of(who, history, analyses, stored=None):
    """The learner's council after all their answers. Kept in memory; a new answer only adds itself when its four voices
    were stored before it (stored: item id -> voices), otherwise everything is replayed."""
    n, last = len(history), history[-1]['id'] if history else None
    with _lock:
        was = _kept.get(who)
    if was and was['n'] == n and was['last'] == last and was['takes'] == len(analyses):
        return was['got']
    got, new = None, history[was['n']:] if was and was['n'] < n and history[was['n']-1]['id'] == was['last'] and was['takes'] <= len(analyses) else None
    if new and stored and all(h['id'] in stored for h in new):
        rows, council, seen = list(was['got'][0]), Council(), {k: list(v) for k, v in was['got'][2].items()}
        council.w = dict(was['got'][1].w)
        for h in new:
            r = dict(key=(h['exercise'], h['level']), correct=bool(h['correct']), session=h.get('session'), at=h['answered_at'], **{v: stored[h['id']].get(v) for v in VOICES})
            r['conseil'], r['poids'] = council.say({v: r[v] for v in VOICES})
            council.hear({v: r[v] for v in VOICES}, r['correct'])
            seen.setdefault(r['key'], []).append(r['correct'])
            rows.append(r)
        got = rows, council, seen
    got = got or voices(history, analyses)
    with _lock:
        if len(_kept) > 30:
            _kept.clear()
        _kept[who] = dict(n=n, last=last, takes=len(analyses), got=got)
    return got


def ask(history, council, seen, network, exercise, level, skill, at, cents=None):
    """The council's forecast for one question to come. network: the MultimodalGRU's probability for it, or None."""
    from . import dl_shadow
    from . import learning_model as elo
    second = dl_shadow.estimate(history, exercise, level, skill, cents, at, wait=True)
    formula = elo.predict(history, skill, exercise, level, cents)
    said = dict(reseau=network, second=second['p'], formule=formula.get('p') if formula.get('status') == 'ok' else None,
                repere=anchored(network, seen.get((exercise, level), [])))
    p, shares = council.say(said)
    return dict(p=p, voices=said, shares=shares)
