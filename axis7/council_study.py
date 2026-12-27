"""Runs docs/PROTOCOLE-CONSEIL.md: every forecaster replayed over a database, causally, then compared. Reads only."""
from __future__ import annotations

import argparse
import json
import sqlite3
from pathlib import Path

import numpy as np

from . import council, learning
from . import multimodal_predictor as mmp

SYSTEMS = ('reseau', 'second', 'formule', 'repere', 'moyenne', 'conseil')


def voices(history, analyses):
    """The council's replay, plus the plain mean of the three delivered models, the comparison announced in the protocol."""
    out = council.voices(history, analyses)[0]
    for r in out:
        there = [r[v] for v in ('reseau', 'second', 'formule') if r[v] is not None]
        r['moyenne'] = sum(there)/len(there) if there else None
    return out


def _auc(y, p):
    order = np.argsort(p, kind='mergesort'); p, y = p[order], y[order]
    ranks = np.empty(len(p)); i = 0
    while i < len(p):
        j = i
        while j+1 < len(p) and p[j+1] == p[i]:
            j += 1
        ranks[i:j+1] = (i+j)/2+1; i = j+1
    pos = y.sum(); neg = len(y)-pos
    return float((ranks[y == 1].sum()-pos*(pos+1)/2)/(pos*neg)) if pos and neg else None


def measures(y, p):
    q = np.clip(p, 1e-6, 1-1e-6); ece = 0.
    for low in np.arange(0, 1, .1):
        inside = (p >= low) & (p < low+.1 if low < .89 else p <= 1)
        if inside.any():
            ece += inside.mean()*abs(p[inside].mean()-y[inside].mean())
    return dict(log_loss=float(-np.mean(y*np.log(q)+(1-y)*np.log(1-q))), brier=float(np.mean((p-y)**2)), auc=_auc(y, p), calibration=float(ece))


def compare(rows, a, b, unit, replicates=2000, seed=20261227):
    """How much lower the loss of a is than the loss of b, resampling whole units (learners, or lessons)."""
    kept = [r for r in rows if r[a] is not None and r[b] is not None]
    y = np.array([r['correct'] for r in kept], float)
    loss = lambda k: -np.log(np.clip(np.where(y == 1, [r[k] for r in kept], 1-np.array([r[k] for r in kept])), 1e-6, 1))
    d = loss(b)-loss(a)
    names, idx = np.unique([r[unit] for r in kept], return_inverse=True)
    s, n = np.bincount(idx, d), np.bincount(idx)
    draw = np.random.default_rng(seed).integers(0, len(names), (replicates, len(names)))
    g = s[draw].sum(1)/n[draw].sum(1)
    return dict(n=len(kept), units=len(names), a=float(loss(a).mean()), b=float(loss(b).mean()), gain=float(d.mean()),
                low=float(np.quantile(g, .025)), high=float(np.quantile(g, .975)), better_units=int((s > 0).sum()))


def read(path):
    conn = sqlite3.connect(f'file:{Path(path).as_posix()}?mode=ro&immutable=1', uri=True); conn.row_factory = sqlite3.Row
    try:
        for (who,) in conn.execute('SELECT id FROM learners ORDER BY id').fetchall():
            history = learning._history(conn, who)
            if len(history) > 20:
                yield who, history, learning.mm_analyses(conn, who)
    finally:
        conn.close()


def run(paths, unit):
    rows = []
    for path in paths:
        for who, history, analyses in read(path):
            got = voices(history, analyses)
            for r in got:
                r['learner'] = f'{Path(path).stem}:{who}'
            rows += got
    everyone = [r for r in rows if all(r[s] is not None for s in SYSTEMS)]
    y = np.array([r['correct'] for r in everyone], float)
    return dict(answers=len(rows), learners=len({r['learner'] for r in rows}), common=len(everyone),
                table={s: measures(y, np.array([r[s] for r in everyone], float)) for s in SYSTEMS},
                conseil_vs={o: compare(rows, 'conseil', o, unit) for o in ('reseau', 'second', 'formule', 'repere', 'moyenne')},
                weights={v: float(np.mean([r['poids'].get(v, 0) for r in everyone])) for v in council.VOICES}), rows


if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('out'); ap.add_argument('unit', choices=('learner', 'session')); ap.add_argument('db', nargs='+')
    a = ap.parse_args(); mmp.load()
    result, _ = run(a.db, a.unit)
    Path(a.out).write_text(json.dumps(dict(version=council.VERSION, K=council.K, share=council.SHARE, **result), ensure_ascii=False, indent=1), encoding='utf-8')
    print(json.dumps(result, indent=1))
