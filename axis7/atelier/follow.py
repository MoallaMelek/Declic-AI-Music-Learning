"""Follow a known melody in a real room recording: who starts late, plays slower or records a phone is not wrong.

The song is known, so nothing is transcribed. For every expected note we ask one question: is this pitch heard when
the player reaches it? A dynamic program finds the start, the speed and the pauses by itself. Octaves and a constant
transposition are accepted. Fixed signal processing only: no network, no trained weight, no learned threshold.

Three honest outcomes per note: `played`, `other` (another note clearly sounds there) or `unheard`.
When the song itself is not recognised, no note is judged at all.
"""
from fractions import Fraction

import numpy as np

from . import meter

RATE, SIZE, HOP = 22050, 4096, 441          # 186 ms windows every 20 ms
FPS = RATE/HOP
LOW, HIGH = 36, 108
TEMPI = np.geomspace(36, 260, 34)           # beats (quarter notes) per minute
PLAYED = .5
NAMES = ('Do', 'Do♯', 'Ré', 'Mi♭', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'Si♭', 'Si')


def resample(x, rate):
    if rate == RATE:
        return x.astype(np.float32)
    from math import gcd
    from scipy.signal import resample_poly
    g = gcd(int(rate), RATE)
    return resample_poly(x, RATE//g, int(rate)//g).astype(np.float32)


def spectrum(x):
    pad = SIZE//2
    x = np.pad(np.asarray(x, np.float32), pad)
    frames = np.lib.stride_tricks.sliding_window_view(x, SIZE)[::HOP]
    window = np.hanning(SIZE).astype(np.float32)
    out = np.empty((len(frames), SIZE//2+1), np.float32)
    for a in range(0, len(frames), 512):
        out[a:a+512] = np.abs(np.fft.rfft(frames[a:a+512]*window, axis=1))
    return out


def tuning(mag):
    """Common offset of the instrument in semitones: an old piano or a video is rarely at 440 Hz."""
    freqs = np.fft.rfftfreq(SIZE, 1/RATE)
    band = (freqs > 180) & (freqs < 2200)
    loud = mag[:, band]
    peak = (loud[:, 1:-1] > loud[:, :-2]) & (loud[:, 1:-1] >= loud[:, 2:]) & (loud[:, 1:-1] > np.percentile(loud, 97))
    t, b = np.nonzero(peak)
    if len(t) < 30:
        return 0.
    a, c, d = loud[t, b], loud[t, b+1], loud[t, b+2]
    shift = .5*(a-d)/np.minimum(a-2*c+d, -1e-9)
    pitch = 69+12*np.log2((freqs[band][b+1]+np.clip(shift, -.5, .5)*RATE/SIZE)/440)
    turn = np.sum(np.exp(2j*np.pi*pitch)*np.sqrt(c))
    return float(np.angle(turn)/(2*np.pi))


def semitones(mag, offset=0.):
    """Height of a spectral peak above its two valleys, for each semitone: noise and room colour cancel out."""
    freqs = np.fft.rfftfreq(SIZE, 1/RATE)
    level = np.log1p(mag/(np.percentile(mag, 60)+1e-6))
    out = np.zeros((len(mag), HIGH+37-LOW), np.float32)
    for m in range(LOW, HIGH+37):
        f = 440*2**((m+offset-69)/12)
        if f > RATE/2-300:
            break
        def span(a, b):
            i, j = np.searchsorted(freqs, (f*2**(a/12), f*2**(b/12)))
            return level[:, i:max(j, i+1)]
        out[:, m-LOW] = span(-.4, .4).max(1)-.5*(span(-.75, -.45).min(1)+span(.45, .75).min(1))
    return np.maximum(out, 0)


HARMONICS = [(0, 1.), (12, .8), (19, .62), (24, .5), (28, .4), (31, .34), (36, .25)]


GATE = .8        # a phone speaker removes the lowest partial of deep notes: its absence is a hint, not a proof


def chroma(peaks):
    """Twelve pitch classes from harmonic sums, so a fifth above does not pass for the note itself."""
    n = HIGH-LOW
    total = sum(w*peaks[:, s:s+n] for s, w in HARMONICS)
    total = total*(GATE+(1-GATE)*(peaks[:, :n] > .25*np.maximum(peaks.max(1, keepdims=True), 1e-6)))
    out = np.zeros((len(peaks), 12), np.float32)
    for c in range(12):
        rows = [m-LOW for m in range(48, 97) if m % 12 == c]
        out[:, c] = total[:, rows].max(1)
    return out


def features(x):
    mag = spectrum(x)
    peaks = semitones(mag, tuning(mag))
    raw = chroma(peaks)
    # Noise lights every class alike: only what stands above the ordinary class counts.
    raw = np.maximum(0, raw-1.15*np.median(raw, axis=1, keepdims=True))
    top = raw.max(1, keepdims=True)
    floor = .35*np.percentile(top, 95)+1e-6
    share = raw/np.maximum(top, floor)
    # What starts: rise of each class against the 160 ms before.
    smooth = np.apply_along_axis(lambda v: np.convolve(v, np.ones(3)/3, 'same'), 0, raw)
    before = np.max(np.stack([np.roll(smooth, k, 0) for k in range(5, 10)]), 0)
    before[:9] = 0
    rise = np.maximum(0, smooth-before)/floor*.35
    loud = np.log1p(mag[:, 20:900].sum(1))
    puff = np.maximum(0, loud-np.roll(loud, 5))
    puff[:5] = 0
    return dict(share=share, rise=np.minimum(rise, 1), puff=np.minimum(puff/(np.percentile(puff, 98)+1e-6), 1), level=float(np.percentile(np.abs(x), 99)),
                time=lambda t: t/FPS)


def events_of(notes):
    """[(beat, beats, midi)] to onsets: notes printed together are one event."""
    grouped = {}
    for beat, beats, midi in notes:
        grouped.setdefault(Fraction(beat).limit_denominator(96), []).append((float(beats), int(midi)))
    return [dict(beat=float(b), beats=max(x for x, _ in v), pitches=sorted({m for _, m in v})) for b, v in sorted(grouped.items())]


def node_scores(f, pitches, shift, frames):
    classes = sorted({(p+shift) % 12 for p in pitches})
    share = f['share'][:, classes].mean(1)
    onset = .6*f['rise'][:, classes].max(1)+.4*f['puff']
    onset = np.maximum.reduce([onset, np.roll(onset, -1), np.roll(onset, 1)])
    total = np.concatenate([[0], np.cumsum(share)])
    n = len(share)
    t = np.arange(n)
    out = np.empty((n, len(frames)), np.float32)
    for k, length in enumerate(frames):
        a, b = np.minimum(t+2, n), np.minimum(t+2+max(3, int(length)), n)
        out[:, k] = (total[b]-total[a])/np.maximum(b-a, 1)
    return out+.45*onset[:, None]


BIAS, PAUSE, ENTER = .62, .55, 1.6


def align(f, events, shift=0, stride=1, tempi=TEMPI):
    """Best path (event, frame, tempo). Free start and end, steady tempo that may drift, pauses at a price."""
    n = len(f['share'])
    if stride > 1:
        n = n//stride
        view = {k: (f[k][:n*stride].reshape(n, stride, *f[k].shape[1:]).max(1) if k != 'share' else f[k][:n*stride].reshape(n, stride, 12).mean(1)) for k in ('share', 'rise', 'puff')}
    else:
        view = f
    fps = FPS/stride
    per_beat = 60*fps/tempi
    K = len(tempi)
    gaps = [events[i+1]['beat']-events[i]['beat'] for i in range(len(events)-1)]+[events[-1]['beats']]
    previous, history = None, []
    best = (-1e9, 0, 0, 0)
    for i, e in enumerate(events):
        hold = np.minimum(per_beat*min(gaps[i], 2)*.75, .55*fps)
        score = node_scores(view, e['pitches'], shift, hold)-BIAS
        start = np.full((n, K), -ENTER if i else 0., np.float32)-.12*min(i, 8)
        origin = np.full((n, K), -1, np.int32)
        if previous is not None:
            gap = gaps[i-1]
            # A tempo may drift by one step between two notes.
            near = np.stack([previous, np.pad(previous[:, 1:], ((0, 0), (0, 1)), constant_values=-1e9)-.08,
                             np.pad(previous[:, :-1], ((0, 0), (1, 0)), constant_values=-1e9)-.08])
            turn = near.argmax(0)
            carried = near.max(0)
            reach, reach_at = np.maximum.accumulate(carried, 0), None
            for k in range(K):
                exact = gap*per_beat[k]
                lo, hi = max(1, int(exact*.72)), max(2, int(np.ceil(exact*1.38)))
                for d in range(lo, hi+1):
                    cost = 1.7*abs(np.log(d/exact)) if exact > 0 else 0
                    cand = np.full(n, -1e9, np.float32)
                    cand[d:] = carried[:n-d, k]-cost
                    better = cand > start[:, k]
                    start[better, k] = cand[better]
                    origin[better, k] = d
                # A beginner looks for the next key: any longer wait, at a fixed price.
                far = hi+1
                if far < n:
                    wait = np.full(n, -1e9, np.float32)
                    wait[far:] = reach[:n-far, k]-PAUSE
                    better = wait > start[:, k]
                    start[better, k] = wait[better]
                    origin[better, k] = -2
        else:
            carried = turn = None
        now = start+score
        history.append((origin, turn, carried))
        t, k = np.unravel_index(int(now.argmax()), now.shape)
        if now[t, k] > best[0]:
            best = (float(now[t, k]), i, int(t), int(k))
        previous = now
    total, i, t, k = best
    path = []
    while True:
        path.append((i, t*stride, k))
        origin, turn, carried = history[i]
        d = origin[t, k]
        if i == 0 or d == -1:
            break
        if d == -2:
            exact = gaps[i-1]*per_beat[k]
            far = max(2, int(np.ceil(exact*1.38)))+1
            t = int(carried[:t-far+1, k].argmax())
        else:
            t = t-d
        k = int(np.clip(k+(0, 1, -1)[turn[t, k]], 0, K-1))
        i -= 1
    return total, path[::-1]


def judge(f, events, path, shift):
    share, rise = f['share'], f['rise']
    n = len(share)
    out = []
    for j, (i, t, k) in enumerate(path):
        e = events[i]
        end = path[j+1][1] if j+1 < len(path) else t+int(e['beats']*60*FPS/TEMPI[k])
        # The exact attack is the strongest rise close to the planned instant.
        classes = [(p+shift) % 12 for p in e['pitches']]
        a, b = max(0, t-5), min(n, t+7)
        t = a+int((.7*rise[a:b][:, classes].max(1)+.5*f['puff'][a:b]).argmax()) if b > a else t
        stop = min(n, max(t+6, min(end, t+34)))
        window = share[t+1:stop]
        if len(window) < 3:
            break
        level = np.array([np.mean(np.sort(window[:, c])[len(window)//2:]) for c in range(12)])
        fresh = rise[max(0, t-5):t+9].max(0)
        # A pitch may still ring from before while another key is pressed: then the newcomer is what was played.
        rival = max((level[c] for c in range(12) if c not in classes and fresh[c] > .3), default=0.)
        heard = [bool(level[c] >= PLAYED and (fresh[c] > .1 or rival < level[c])) for c in classes]
        verdict = 'played' if sum(heard)*2 >= len(heard) else 'unheard'
        other = None
        if verdict == 'unheard':
            around = {(p+shift) % 12 for x in (i-1, i+1) if 0 <= x < len(events) for p in events[x]['pitches']}
            for c in np.argsort(-level):
                if level[c] < .8:
                    break
                if c not in classes and c not in around and fresh[c] > .25:
                    verdict, other = 'other', int((c-shift) % 12)
                    break
        out.append(dict(i=i, t=round(t/FPS, 3), verdict=verdict, other=other, level=round(float(np.mean(level[classes])), 3)))
    return out


def presence(f, events, path, shift):
    """Share of the sounding time during which the note we believe is being played can really be heard.

    With another song, a flexible path still finds the right pitches here and there, but between them something else plays."""
    good = heard = 0
    for j, (i, t, k) in enumerate(path):
        end = path[j+1][1] if j+1 < len(path) else t+int(events[i]['beats']*60*FPS/TEMPI[k])
        share = f['share'][t+2:end]
        sounding = share.max(1) > .6 if len(share) else np.zeros(0, bool)
        level = share[:, sorted({(p+shift) % 12 for p in events[i]['pitches']})].max(1) if len(share) else sounding
        heard += int(sounding.sum())
        good += int((sounding & (level > .4)).sum())
    return good/max(1, heard)


def pace(events, marks):
    """Speed over the song from the notes really heard: median tempo, drift and evenness."""
    good = [(events[m['i']]['beat'], m['t']) for m in marks if m['verdict'] == 'played']
    steps = [(b, (t2-t1)/(b2-b)) for (b, t1), (b2, t2) in zip(good, good[1:]) if b2 > b and t2 > t1]
    if len(steps) < 5:
        return None
    spb = np.array([s for _, s in steps])
    middle = float(np.median(spb))
    ratio = spb/middle
    calm = ratio[(ratio > .55) & (ratio < 1.8)]
    third = max(2, len(calm)//3)
    drift = float(np.median(calm[-third:])/np.median(calm[:third])) if len(calm) >= 6 else 1.
    return dict(bpm=round(60/middle), uneven=round(float(np.median(np.abs(calm-1))), 3), drift=round(1/drift, 3),
                pauses=int((ratio >= 1.8).sum()))


def follow(x, rate, notes):
    """notes: [(beat, beats, midi)]. Returns the verdicts, or `recognised: False` and no verdict."""
    events = events_of(notes)
    if not 3 <= len(events) <= 400:
        raise ValueError('Choisis un morceau de 3 à 400 notes.')
    x = resample(np.asarray(x, np.float32), rate)
    if len(x) < 2*RATE or not np.isfinite(x).all():
        raise ValueError('Enregistrement trop court. Joue au moins quelques secondes.')
    if np.abs(x).max() < 3e-4:
        return dict(recognised=False, reason='silence', heard=0, total=len(events), notes=[])
    bar = meter.current()
    f = features(x)
    bar.at(.3)
    coarse, scores = TEMPI[::2], []
    for s in range(12):
        scores.append(align(f, events[:48], s, 4, coarse)[0])
        bar.at(.3+.04*(s+1))
    best = int(np.argmax(scores))
    shift = 0 if scores[0] >= .5*scores[best] else best
    # Long songs are followed on a coarser grid; `judge` then finds each exact attack.
    stride = int(np.clip(np.ceil(np.sqrt(len(f['share'])*len(events)/1.6e5)), 1, 4))
    total, path = align(f, events, shift, stride)
    bar.at(.95)
    marks = judge(f, events, path, shift)
    heard = sum(m['verdict'] == 'played' for m in marks)
    # The same rhythm on the eleven other keys shows what chance alone would score with this recording.
    chance = sorted(s for k, s in enumerate(scores) if (k-shift) % 12 not in (0, 5, 7))[-1]/min(len(events), 48)
    strength = total/max(1, len(marks))
    there = presence(f, events, path, shift)
    whole = heard >= (.5 if there > .7 else .6)*len(events) and strength > .2
    opening = path[0][0] == 0 and heard >= max(8, .85*len(marks)) and strength > .42          # stopped before the end
    clear = path[0][0] <= 2 and heard >= max(14, .75*len(marks)) and strength > max(.15, 4.5*chance)     # deep or distant, but unmistakable
    known = heard >= min(5, len(events)) and (whole or opening or clear) and strength > 1.6*chance
    known = known and there > .65 and (shift == 0 or there > .8 and strength > .3)
    result = dict(recognised=bool(known), heard=heard, total=len(events), presence=round(there, 3), shift=int((shift+6) % 12-6), strength=round(float(strength), 3),
                  chance=round(float(chance), 3), level=round(f['level'], 4), seconds=round(len(x)/RATE, 2), notes=[], pace=None)
    if not known:
        result['reason'] = 'quiet' if f['level'] < .01 else 'unknown'
        return result
    by = {m['i']: m for m in marks}
    result['notes'] = [dict(by[i], i=i) if i in by else dict(i=i, t=None, verdict='unplayed', other=None, level=0.) for i in range(len(events))]
    result['pace'] = pace(events, marks)
    result['start'], result['end'] = marks[0]['t'], marks[-1]['t']
    return result
