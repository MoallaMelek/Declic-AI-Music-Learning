"""Is this fingering sound? Written rules of beginner methods, not a network's opinion.

Every remark names one rule and, when possible, another finger to try. A remark needs a finger the camera saw clearly:
when in doubt the note is left without a verdict. Checked on two clips of trained pianists (see docs/ATELIER.md).
"""
import math

SURE = .8                    # confidence of the finger detector below which nothing is said
TOGETHER = .045              # seconds: notes struck as one chord
FLOW = .45                   # seconds: two notes closer than this belong to one gesture
BLACK = {1, 3, 6, 8, 10}
# Semitones two fingers of one hand can hold: least, comfortable, most (Parncutt et al., 1997, "MinPrac/MaxRel/MaxPrac").
SPAN = {(1, 2): (-5, 5, 10), (1, 3): (-4, 7, 12), (1, 4): (-3, 9, 14), (1, 5): (-1, 10, 15), (2, 3): (1, 2, 5), (2, 4): (1, 4, 7),
        (2, 5): (2, 6, 10), (3, 4): (1, 2, 4), (3, 5): (1, 4, 7), (4, 5): (1, 2, 5)}
STRETCH = 3                  # semitones added before calling a chord too wide: hands differ


def _outward(hand, a, b):
    """Semitones from a to b, positive towards the little finger."""
    return (b-a) if hand == 'R' else (a-b)


def clash(hand, p1, f1, p2, f2, together):
    """The rule broken by playing p1 with f1 then (or with) p2 with f2, or None."""
    if p1 == p2:
        return None
    if f1 == f2:
        return 'same'
    move = _outward(hand, p1, p2)
    if f1 > f2:
        f1, f2, move = f2, f1, -move
    if together:
        if move < 0 and not (f1 == 1 and move >= -2):
            return 'crossed'
        return 'wide' if move > SPAN[f1, f2][2]+STRETCH else None
    if move > 0:
        return None                              # the finger order follows the keys; a leap is music, not a mistake
    if f1 != 1:
        return 'crossed' if move >= -5 else None      # beyond a fourth the hand jumps, the order no longer matters
    if f2 == 5:
        return 'thumb_five' if move >= -4 else None   # the thumb cannot pass under the little finger
    return None                                  # the thumb passing under, or a finger over it: the normal way


def _cost(hand, p1, f1, p2, f2, together):
    if p1 == p2:
        return 0 if f1 == f2 else .5
    if clash(hand, p1, f1, p2, f2, together):
        return 20
    move = _outward(hand, p1, p2)
    if f1 > f2:
        f1, f2, move = f2, f1, -move
    low, easy, most = SPAN[f1, f2]
    if move < 0:
        return 3+abs(move)*.5                    # a thumb passage: allowed, less simple
    natural = (f2-f1)*1.8
    return abs(move-natural)*.6+max(0, move-easy)+4*max(0, move-most)


def _better(hand, row, others):
    """Another finger that breaks no rule with its neighbours, the simplest first."""
    def total(f):
        thumb = 2.5 if f == 1 and row['pitch'] % 12 in BLACK else 0
        return sum(_cost(hand, p, g, row['pitch'], f, t) if before else _cost(hand, row['pitch'], f, p, g, t) for p, g, t, before in others)+thumb
    now = int(row['finger'][1])
    best = min((f for f in range(1, 6) if f != now), key=total)
    return best if total(best) < 20 and total(best)+4 < total(now) else None


def _passage(hand, run):
    """The simplest fingering of a run of single notes that breaks no rule, staying close to what was played."""
    best = None
    for i, n in enumerate(run):
        now, step = int(n['finger'][1]), []
        for f in range(1, 6):
            own = (2.5 if f == 1 and n['pitch'] % 12 in BLACK else 0)+(0 if f == now else 1.2)
            if n.get('usual'):
                own -= 1.2*math.log(max(n['usual'][f-1], .01))     # what the network of usual fingerings expects here
            if best is None:
                step.append((own, [f]))
            else:
                p = run[i-1]
                step.append(min((c+_cost(hand, p['pitch'], g+1, n['pitch'], f, False)+own, way+[f]) for g, (c, way) in enumerate(best)))
        best = step
    return min(best)


def piano(notes):
    """Adds `rule` and `better` to the notes to change, `sound: True` to the others that were seen. Returns the counts."""
    for row in notes:
        for key in ('rule', 'better', 'sound', 'with', 'try', 'usual_fingers'):
            row.pop(key, None)
    for hand in 'LR':
        seen = sorted((n for n in notes if (n.get('finger') or '').startswith(hand)), key=lambda n: (n['start'], n['pitch']))
        groups = []
        for n in seen:
            if groups and n['start']-groups[-1][0]['start'] <= TOGETHER:
                groups[-1].append(n)
            else:
                groups.append([n])
        sure = lambda n: n.get('detector', 0) >= SURE
        found = []
        for g in groups:
            for i, a in enumerate(g):
                for b in g[i+1:]:
                    if sure(a) and sure(b):
                        why = clash(hand, a['pitch'], int(a['finger'][1]), b['pitch'], int(b['finger'][1]), True)
                        # One finger on two neighbouring keys is a real technique for the thumb; and far apart, one of the two was misread.
                        if why == 'same':
                            why = None
                        if why:
                            found.append((a, b, why, True))
        for g, k in zip(groups, groups[1:]):
            if len(g) == len(k) == 1 and sure(g[0]) and sure(k[0]) and k[0]['start']-g[0]['start'] <= FLOW:
                a, b = g[0], k[0]
                why = clash(hand, a['pitch'], int(a['finger'][1]), b['pitch'], int(b['finger'][1]), False)
                if why == 'same' and (abs(a['pitch']-b['pitch']) > 7 or b['start']-a['end'] > .12):
                    why = None                   # a leap, or a detached note: the finger has time to move
                if why:
                    found.append((a, b, why, False))
        around = {}
        single = [len(g) == 1 for g in groups]
        for gi, g in enumerate(groups):
            for n in g:
                near = [(m['pitch'], int(m['finger'][1]), True, True) for m in g if m is not n and sure(m)]
                for step, before in ((-1, True), (1, False)):
                    if 0 <= gi+step < len(groups) and len(groups[gi+step]) == 1:
                        m = groups[gi+step][0]
                        if sure(m) and abs(m['start']-n['start']) <= FLOW:
                            near.append((m['pitch'], int(m['finger'][1]), False, before))
                around[id(n)] = near
        for a, b, why, together in found:
            if 'rule' in a or 'rule' in b:
                continue                         # one remark per spot: fixing it changes its neighbours too
            options = [(n, _better(hand, n, around[id(n)])) for n in (b, a)]
            row, new = next(((n, f) for n, f in options if f), (b, None))
            other = a if row is b else b
            row['rule'] = why
            row['with'] = dict(pitch=other['pitch'], finger=other['finger'], start=other['start'])
            if new:
                row['better'] = f'{hand}{new}'
        for gi, g in enumerate(groups):
            # In a run of single notes the thumb, the shortest finger, stays off the black keys whenever another one fits.
            n = g[0]
            if (0 < gi < len(groups)-1 and all(single[gi-1:gi+2]) and sure(n) and n['finger'][1] == '1' and n['pitch'] % 12 in BLACK and 'rule' not in n
                    and len(around[id(n)]) == 2 and all(abs(p-n['pitch']) <= 4 for p, *_ in around[id(n)]) and _better(hand, n, around[id(n)])):
                n['rule'], n['better'] = 'thumb_black', f'{hand}{_better(hand, n, around[id(n)])}'
        runs, run = [], []
        for gi, g in enumerate(groups):
            if len(g) > 1 or (run and g[0]['start']-run[-1]['start'] > FLOW):
                runs.append(run)
                run = []
            if len(g) == 1:
                run.append(g[0])
        for run in [*runs, run]:
            for i, n in [(i, n) for i, n in enumerate(run) if 'rule' in n]:
                a, b = max(0, i-2), min(len(run), i+3)
                cost, way = _passage(hand, run[a:b])
                if len(way) > 2 and not any(clash(hand, m['pitch'], f, k['pitch'], g, False) for m, f, k, g in zip(run[a:b], way, run[a+1:b], way[1:])):
                    n['try'] = [[m['pitch'], f] for m, f in zip(run[a:b], way)]
                    if way[i-a] != int(n['finger'][1]):
                        n['better'] = f'{hand}{way[i-a]}'
                        continue
                    # This finger is fine: the one to change is its neighbour's. The remark goes where the hand can act.
                    n.pop('better', None)
                    k = next((k for k in (i-1, i+1) if a <= k < b and 'with' in n and run[k]['start'] == n['with']['start']), None)
                    if k is not None and 'rule' not in run[k] and way[k-a] != int(run[k]['finger'][1]):
                        m = run[k]
                        m.update({'rule': n.pop('rule'), 'try': n.pop('try'), 'better': f'{hand}{way[k-a]}',
                                  'with': dict(pitch=n['pitch'], finger=n['finger'], start=n['start'])})
                        n.pop('with')
        for n in seen:
            if sure(n) and 'rule' not in n:
                n['sound'] = True
                # The network of usual fingerings recommends another finger (its delivered verdict, unchanged). On its own it
                # never says "wrong": a trained pianist also gets a few of these. It is offered as the more usual choice.
                chances, now = n.get('usual'), int(n['finger'][1])
                if chances and n.get('verdict') == 'review_recommended':
                    order = [f for f in sorted(range(1, 6), key=lambda f: -chances[f-1]) if f != now and chances[f-1] > chances[now-1]]
                    if order:
                        n['usual_fingers'] = [f'{hand}{f}' for f in order[:2] if chances[f-1] >= .15 or f == order[0]]
    return dict(judged=sum('rule' in n or bool(n.get('sound')) for n in notes), sound=sum(bool(n.get('sound')) for n in notes), change=sum('rule' in n for n in notes),
                other=sum('usual_fingers' in n for n in notes))


# ---------------------------------------------------------------- guitar
# Common first chords the delivered table leaves out, same writing: {(string, fret): finger}, low E string is 0.
MORE_CHORDS = {'Fmaj7': dict(tab=[-1, -1, 3, 2, 1, 0], fingers=[{(2, 3): 3, (3, 2): 2, (4, 1): 1}]),
               'Cadd9': dict(tab=[-1, 3, 2, 0, 3, 3], fingers=[{(1, 3): 2, (2, 2): 1, (4, 3): 3, (5, 3): 4}])}


def _shape(chord, shift):
    """Every accepted fingering of a chord, `shift` frets higher (a capo, or the same shape further up)."""
    return [{(s, f+shift): finger for (s, f), finger in way.items()} for way in chord['fingers']]


def compare(fingers, chord, shift=0):
    """One held position against one chord. fingers: [dict(finger 1-4, string 0-5, fret, back)]. The closest accepted way wins."""
    best = None
    for way in _shape(chord, shift):
        cells, used, rows = dict(way), set(), []
        for i, d in enumerate(fingers):
            want = cells.pop((d['string'], d['fret']), None)
            if want is not None:
                used.add(i)
                rows.append(dict(string=d['string'], fret=d['fret'], state='right', finger=d['finger'], want=want, back=d.get('back')))
        for (s, f), want in sorted(cells.items(), key=lambda c: c[1]):
            # The finger meant for this place is looked for first, then the nearest one that is still free.
            free = [(0 if d['finger'] == want else 1, abs(d['string']-s)+abs(d['fret']-f), i) for i, d in enumerate(fingers) if i not in used]
            near = min(((far+own, i) for own, far, i in free if far <= 2 and far+own <= 3), default=None)
            if near is None:
                rows.append(dict(string=s, fret=f, state='missing', finger=None, want=want))
            else:
                used.add(near[1])
                d = fingers[near[1]]
                rows.append(dict(string=s, fret=f, state='move', finger=d['finger'], want=want, at=[d['string'], d['fret']]))
        score = sum(r['state'] == 'right' for r in rows)
        order = sum(r['state'] == 'right' and r['finger'] == r['want'] for r in rows)
        spare = [dict(string=d['string'], fret=d['fret'], finger=d['finger']) for i, d in enumerate(fingers) if i not in used]
        if best is None or (score, order) > (best['right'], best['order']):
            best = dict(right=score, total=len(rows), order=order, rows=rows, spare=spare, shift=shift)
    return best


def recognise(fingers, chords, low=0, high=9):
    """The chord these fingers make, complete or missing one finger. A chord of two fingers is only named in full."""
    found = []
    for name, chord in chords.items():
        for shift in range(low, high+1):
            got = compare(fingers, chord, shift)
            if got['right'] == got['total'] or got['total'] >= 3 and got['right'] == got['total']-1:
                found.append((got['right'] == got['total'], got['total'], got['order'], -shift, name, got))
    if not found:
        return None
    found.sort(key=lambda x: x[:4], reverse=True)
    if len(found) > 1 and not found[0][0] and found[0][:4] == found[1][:4]:
        return None                              # two unfinished chords fit as well: naming one would be a guess
    return dict(found[0][5], chord=found[0][4])


def _decide(got, shape, tab, shift):
    """right, unsure or wrong for one held position, and the fingers resting where a string should stay free.

    Same three answers as the delivered judge. A finger that is hidden or in the air never makes a position wrong:
    the camera cannot see whether it presses."""
    touch = [d for d in got['spare'] if tab[d['string']] == 0 or tab[d['string']] > 0 and d['fret'] > tab[d['string']]+shift]
    if any(r['state'] == 'move' for r in got['rows']) or got['right'] == 0 and len(shape) >= 2:
        return 'wrong', touch
    return ('right' if got['right'] == got['total'] and not touch else 'unsure'), touch


def overall(verdicts):
    """The delivered rule: wrong from 30 % of wrong positions, right from 50 % of right ones, otherwise unsure."""
    n = max(1, len(verdicts))
    return 'wrong' if verdicts.count('wrong')/n >= .3 else 'right' if verdicts.count('right')/n >= .5 else 'unsure'


def judge(positions, chord):
    """Every held position against the chord the learner chose."""
    # A capo keeps the same place during the whole clip: the shift that explains most of the held time is used everywhere.
    votes = {}
    for p in positions:
        for shift in range(10):
            got = compare(p['shape'], chord, shift)
            if got['right'] == got['total'] >= 2:
                votes[shift] = votes.get(shift, 0)+p['end']-p['start']
    shift = max(votes, key=lambda s: (votes[s], -s)) if votes else 0
    at = []
    for p in positions:
        got = compare(p['shape'], chord, shift)
        verdict, touch = _decide(got, p['shape'], chord['tab'], shift)
        at.append(dict(verdict=verdict, right=got['right'], total=got['total'], rows=got['rows'], spare=got['spare'], touch=touch))
    return dict(shift=shift, overall=overall([a['verdict'] for a in at]), at=at)


def guitar(positions, chords):
    """Judges the held positions against each known chord. The page shows one only once the learner has chosen it.

    `looks`: the chord whose fingers are all there, three at least. A suggestion, never a verdict."""
    held = {}
    for p in positions:
        got = recognise(p['shape'], chords)
        p['looks'] = got['chord'] if got and got['right'] == got['total'] >= 3 else None
        if p['looks']:
            held[p['looks']] = held.get(p['looks'], 0)+p['end']-p['start']
    return dict(looks=max(held, key=held.get) if held else None, judge={name: judge(positions, chord) for name, chord in chords.items()})
