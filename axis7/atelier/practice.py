"""Descriptive coaching on one independent reference. No mastery or model writes."""
from statistics import median

from . import score

# Exact original demonstration files only. This does not identify trimmed or re-encoded audio.
URMP_DEMO = frozenset({
    '30bd2434ae31d174b8b8833e0668141873b8301407940d97e9d070141c3f035a',
    '3a28404c7243571b5056f51745a87d1c8f41f70f3e1a2866881a9b184c1273e3',
})


def assess(output, targets, first, duration):
    if duration is not None:
        inside = [event for event in targets if event[0] < duration]
        output['reference_after_end'] = len(targets)-len(inside)
        targets = inside
    if not targets:
        raise ValueError('Aucune attaque attendue dans cet extrait. Vérifie le départ.')
    if len(targets)>800:
        raise ValueError('Choisis un extrait de 800 notes au maximum.')
    # Preserve a bounded symbolic excerpt. Neither the original file nor any audio is stored.
    output['targets'] = [[float(t),int(p)] for t,p in targets]
    alignment = score.align(targets, output['notes'], first)
    output['alignment'] = alignment
    by_index = errors(output)
    if by_index:
        alignment['absolute_ms'] = median(abs(x) for x in by_index.values())
    if alignment['coverage'] < .5 or len(by_index) < 4:
        output['focus'] = dict(kind='check')
    else:
        # Compare consecutive groups of four distinct onsets, keeping chords intact.
        times = sorted({t for t,_ in targets})
        groups = []
        for start in range(0,len(times),4):
            group = times[start:start+4]
            indices = [i for i,(t,_) in enumerate(targets) if t in group]
            offsets = [abs(by_index[i]) for i in indices if i in by_index]
            if len(offsets)>=3:
                groups.append(dict(start=group[0],last=group[-1],absolute_ms=median(offsets),
                                   matched=len(offsets),expected=len(indices)))
        if groups:
            passage=max(groups,key=lambda g:g['absolute_ms'])
            output['focus']=dict(kind='repeat',**passage)
        else:
            output['focus']=dict(kind='check')
    return targets


def errors(report):
    return {n['target_index']:n['delta_ms'] for n in report['notes'] if 'target_index' in n}


def comparison(previous, current):
    """Same measured passage only. Compare common note IDs to avoid survivor bias."""
    if previous['source_sha256']==current['source_sha256']:
        return dict(state='duplicate')
    if any(r['source_sha256'] in URMP_DEMO for r in (previous,current)):
        return dict(state='example')
    if previous.get('performance_sha256') and previous['performance_sha256']==current.get('performance_sha256'):
        return dict(state='duplicate')
    for key in ('instrument','mode','note_source','reference_sha256','reference_part','tempo_bpm','resources'):
        if previous.get(key)!=current.get(key):
            return dict(state='incompatible')
    if not previous.get('targets') or len(previous['targets'])!=len(current['targets']):
        return dict(state='length')
    def relative(r):
        return [(round(t-r['alignment']['first_s'],5),p) for t,p in r['targets']]
    if relative(previous)!=relative(current):
        return dict(state='incompatible')
    old, new = errors(previous), errors(current)
    common = old.keys() & new.keys()
    result = dict(state='limited',common=len(common),before=len(old),after=len(new),
                  expected=len(current['targets']),previous_at=previous['created_at'])
    if len(common)>=4 and len(common)*2>=result['expected']:
        result.update(state='compared',before_ms=median(abs(old[i]) for i in common),
                      after_ms=median(abs(new[i]) for i in common))
    return result


def reuse(previous, first):
    origin = previous['alignment']['first_s']
    return [(first+(t-origin),p) for t,p in previous['targets']]
