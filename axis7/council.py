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
