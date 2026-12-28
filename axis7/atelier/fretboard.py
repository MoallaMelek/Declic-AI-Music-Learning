"""Find the neck of a guitar in one picture. Plain geometry: no network, nothing learned.

Frets are the only dozen parallel bars whose spacing shrinks by 2^(-1/12) each time. That law gives the place of every
fret but not its number, since it looks the same from any fret: the dots of the neck (3, 5, 7, 9, 12…) and the nut do."""
import cv2
import numpy as np

WIDE = 1280
RATIO = 2**(-1/12)
DOTS = (3, 5, 7, 9, 12, 15, 17, 19, 21)


def _segments(gray):
    lines = cv2.createLineSegmentDetector(cv2.LSD_REFINE_STD).detect(gray)[0]
    return np.zeros((0, 4)) if lines is None else lines.reshape(-1, 4).astype(float)     # (n, 1, 4) or (n, 4): it changed with OpenCV


def _ladder(seg, angle):
    """Short bars across the direction `angle`, side by side: (along, across, half length) of the largest family."""
    c, s = np.cos(angle), np.sin(angle)
    a, b = seg[:, :2], seg[:, 2:]
    mid, d = (a+b)/2, b-a
    size = np.hypot(*d.T)
    lean = np.abs(d @ [c, s])/np.maximum(size, 1e-6)
    ok = (lean < .3) & (size > 12)
    if ok.sum() < 10:
        return None
    t, n, size = mid[ok] @ [c, s], mid[ok] @ [-s, c], size[ok]
    best = None
    order = np.argsort(-size)[:160]
    for i in order:                                                    # bars centred on one line, of close lengths
        for tilt in (-.06, -.03, 0, .03, .06):
            near = (np.abs(n-n[i]-tilt*(t-t[i])) < .22*size[i]) & (size > .55*size[i]) & (size < 1.5*size[i])
            if near.sum() < 8:
                continue
            places = np.unique(np.round(t[near]/3))
            gain = len(places)*size[i]**.25
            if best is None or gain > best[0]:
                best = (gain, near)
    if best is None:
        return None
    near = best[1]
    full = np.flatnonzero(ok)[near]
    return t[near], a[full], b[full]


def _angles(seg):
    """Directions of the long lines: strings and edges of the neck."""
    d = seg[:, 2:]-seg[:, :2]
    size = np.hypot(*d.T)
    turn = np.degrees(np.arctan2(d[:, 1], d[:, 0])) % 180
    bins = np.bincount((turn/2).astype(int) % 90, np.where(size > 25, size, 0), 90)
    soft = bins+np.roll(bins, 1)+np.roll(bins, -1)
    out = []
    for k in np.argsort(-soft):
        if soft[k] > .1*soft.max() and all(min(abs(k-j), 90-abs(k-j)) > 3 for j in out):
            out.append(k)
        if len(out) == 6:
            break
    return [np.radians(2*k+1) for k in out]


def _law(t):
    """Longest run of bars that follows the law. Returns {index: t}: the index grows towards the body, 0 is anywhere."""
    t = np.sort(t)
    best = {}
    for way in (1, -1):
        x = np.sort(way*t)                                             # spacing shrinks when x grows
        for i in range(len(x)-3):
            for j in range(i+1, min(i+4, len(x)-2)):
                gap = x[j]-x[i]
                if gap < 6:
                    continue
                got = {0: x[i], 1: x[j]}
                for step in (1, -1):
                    index, miss = (1, 0) if step > 0 else (0, 0)
                    while miss < 4 and -24 < index < 25:
                        index += step
                        near = sorted(got, key=lambda k: abs(k-index))[:6]
                        k = np.array(near, float)
                        y = np.array([got[q] for q in near])
                        p = RATIO**(k-index)
                        if len(near) > 3:                              # the law, with a free scale: follows perspective too
                            b, a = np.polyfit(p, y, 1)
                        else:
                            b = (y[k.argmax()]-y[k.argmin()])/(p[k.argmax()]-p[k.argmin()])
                            a = y.mean()-b*p.mean()
                        guess, size = a+b, abs(b)*(1-RATIO)
                        if size < 4:
                            break
                        q = int(np.argmin(np.abs(x-guess)))
                        if abs(x[q]-guess) < .16*size and x[q] not in got.values():
                            got[index] = x[q]
                            miss = 0
                        else:
                            miss += 1
                if len(got) > len(best):
                    best = {k: way*v for k, v in got.items()}
    return best


def _bars(t, a, b):
    """Both sides of one metal bar give two segments: one bar. Place along the neck, and the segments of each bar."""
    order = np.argsort(t)
    t, a, b = t[order], a[order], b[order]
    gaps = np.diff(t)
    wide = np.median(gaps[gaps > 7]) if (gaps > 7).any() else 20
    group = np.r_[0, np.cumsum(gaps > max(2.5, min(7, .3*wide)))]
    size = np.hypot(*(b-a).T)
    return [(float(np.average(t[group == g], weights=size[group == g])), a[group == g], b[group == g]) for g in range(group[-1]+1)]


def _agree(p, tolerance):
    """n = m t + c that most points agree with."""
    best = None
    for i in range(len(p)):
        for j in range(i+1, len(p)):
            if abs(p[j, 0]-p[i, 0]) < 10:
                continue
            m = (p[j, 1]-p[i, 1])/(p[j, 0]-p[i, 0])
            ok = np.abs(p[:, 1]-p[i, 1]-m*(p[:, 0]-p[i, 0])) < tolerance
            if best is None or ok.sum() > best.sum():
                best = ok
    return np.polyfit(p[best, 0], p[best, 1], 1) if best is not None and best.sum() >= 4 else None


def _plane(bars, law, angle, seg):
    """Picture <- (RATIO**index, v): v is 0 on one long edge of the neck and 1 on the other."""
    c, s = np.cos(angle), np.sin(angle)
    turn = np.array([[c, s], [-s, c]])                                 # picture to (along, across)
    p = np.stack([seg[:, :2] @ turn.T, seg[:, 2:] @ turn.T], 1)        # (segment, end, along/across)
    d = p[:, 1]-p[:, 0]
    short = (np.abs(d[:, 0]) < .3*np.hypot(*d.T)) & (np.abs(d[:, 1]) > 4)
    p, mid = p[short], p[short].mean(1)
    ends = {}
    for k, t in law.items():
        bar = min(bars, key=lambda q: abs(q[0]-t))
        own = np.vstack([bar[1], bar[2]]) @ turn.T
        line = np.polyfit(own[:, 1], own[:, 0], 1)
        space = min(abs(t-v) for j, v in law.items() if j != k)
        near = np.abs(mid[:, 0]-np.polyval(line, mid[:, 1])) < .16*space
        low, high = own[:, 1].min(), own[:, 1].max()
        gap = .35*(high-low)
        for _ in range(4):                                             # strings cut a bar in pieces: put them back together
            n = p[near][..., 1]
            touch = (n.min(1) < high+gap) & (n.max(1) > low-gap)
            if touch.any():
                low, high = min(low, n[touch].min()), max(high, n[touch].max())
        ends[k] = np.vstack([own, p[near][touch].reshape(-1, 2)]) if near.any() else own
    top = _agree(np.array([p[p[:, 1].argmin()] for p in ends.values()]), 2.2)
    low = _agree(np.array([p[p[:, 1].argmax()] for p in ends.values()]), 2.2)
    if top is None or low is None:
        return None
    src, dst = [], []
    for k, p in ends.items():
        across = np.polyfit(p[:, 1], p[:, 0], 1) if np.ptp(p[:, 1]) > 6 else None
        if across is None:
            continue
        for v, (m, q) in ((0., top), (1., low)):
            n = (m*across[1]+q)/(1-m*across[0])
            src.append((RATIO**k, v))
            dst.append((across[0]*n+across[1], n))
    if len(src) < 12:
        return None
    dst = np.float64(dst)
    src, ok = np.float64(src), np.ones(len(src), bool)
    for limit in (8., 4., 3.):
        H, _ = cv2.findHomography(src[ok], dst[ok], 0)
        if H is None:
            return None
        ok = np.hypot(*(cv2.perspectiveTransform(src[None], H)[0]-dst).T) < limit
        if ok.mean() < .6:
            return None
    back = np.eye(3)
    back[:2, :2] = turn.T
    return back @ H


CELL, TALL = 40, 80


def _strip(gray, H, first, last):
    """The neck seen flat, every fret space as wide as the next: CELL columns each, v from -.1 to 1.1."""
    k = first+(np.arange((last-first)*CELL)+.5)/CELL
    v = -.1+1.2*(np.arange(TALL)+.5)/TALL
    grid = np.stack(np.meshgrid(RATIO**k, v), -1).reshape(-1, 1, 2)
    p = cv2.perspectiveTransform(grid, H).reshape(TALL, -1, 2).astype(np.float32)
    return cv2.remap(gray, p[..., 0], p[..., 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)


def _widen(gray, H, law):
    """The strings cut the bars in pieces and the plane may hold only some of them: follow the bars to their real ends."""
    v = np.linspace(-1.6, 2.6, 253)
    keys = np.array(sorted(law), float)
    groups = np.array_split(keys, 2)
    if len(groups[0]) < 3:
        return H
    src, dst = [], []
    for part in groups:
        def row(k):
            p = cv2.perspectiveTransform(np.float64([[[RATIO**k, y] for y in v]]), H)[0].astype(np.float32)
            return cv2.remap(gray, p[None, :, 0], p[None, :, 1], cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)[0].astype(float)
        bar = []
        for k in part:
            centre = np.max([row(k-.05), row(k), row(k+.05)], 0)
            bar.append(centre-np.maximum(row(k-.24), row(k+.24)))
        shape = cv2.blur(np.median(bar, 0).reshape(1, -1), (5, 1)).ravel()
        inside = (v > .15) & (v < .85)
        level = np.median(shape[inside])
        if level < 3:
            return H
        on = shape > .5*level
        out = []
        for way in (-1, 1):
            i, last, gap = int(np.argmin(np.abs(v-.5))), None, 0
            while 0 <= i < len(v) and gap < 11:
                if on[i]:
                    last, gap = i, 0
                else:
                    gap += 1
                i += way
            if last is None:
                return H
            edge = float(v[last])
            out.append(edge if abs(edge-(way > 0)) > .09 else float(way > 0))      # already right: the bars themselves are finer
        for y, target in zip(out, (0., 1.)):
            for k in (part[0], part[-1]):
                src.append((RATIO**k, target))
                dst.append(cv2.perspectiveTransform(np.float64([[[RATIO**k, y]]]), H)[0, 0])
        if out[1]-out[0] < .6:
            return H
    # One straight edge on each side, through both halves.
    src, dst = np.float64(src), np.float64(dst)
    wide, _ = cv2.findHomography(src, dst, 0)
    return wide if wide is not None else H


def _dots(strip, first, last):
    """For every fret space, how clearly one dot (middle) or two (each side) stand out from the wood on the same line."""
    x = strip.astype(np.float32)
    row = lambda v: int((v+.1)/1.2*TALL)
    out = {}
    for c in range(first, last):
        cell = x[:, (c-first)*CELL:(c-first+1)*CELL]
        spot = cv2.blur(cell, (7, 7))
        side = np.median(np.hstack([cell[:, 6:12], cell[:, -12:-6]]), axis=1)
        level = spot[:, 14:27]-side[:, None]                           # strings run along the row: they cancel out
        def at(v):
            part = np.abs(level[row(v-.07):row(v+.07)])
            return float(part.max())
        noise = np.median(np.abs(level))+3
        single, pair = at(.5), min(max(at(.25), at(.3)), max(at(.75), at(.7)))
        out[c+1] = (min(1., max(0., single/noise-3)/6), min(1., max(0., pair/noise-3)/6))
    return out                                                         # space c+1 ends at bar c+1


def _number(gray, H, law):
    """Which fret is the bar of index 0: the dots first, then the nut, the last bar before the head."""
    low, high = min(law), max(law)
    strip = _strip(gray, H, low, high)
    dots = _dots(strip, low, high)
    found = []
    for zero in range(-low, 25-high):                                  # every bar between the nut (0) and fret 24
        score = .7*(low+zero == 0)-.02*(low+zero)
        for k, (one, two) in dots.items():
            n = k+zero
            if n == 12:
                score += 1.6*two+.4*one
            elif n in DOTS:
                score += one-.35*(one < .15)
            else:
                score -= one+.6*two*(one < .5)
        found.append((score, zero))
    if not found:
        return None
    found.sort(reverse=True)
    margin = found[0][0]-(found[1][0] if len(found) > 1 else 0)
    return found[0][1], found[0][0], margin, sum(max(d) > .5 for d in dots.values())


def find(picture):
    """Nut and twelfth fret under the outer strings, in shares of the picture. `upper` edge first; None when unsure."""
    gray = cv2.cvtColor(picture, cv2.COLOR_RGB2GRAY) if picture.ndim == 3 else picture
    ratio = min(1., WIDE/max(gray.shape))
    small = cv2.resize(gray, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_AREA) if ratio < 1 else gray
    small = small.copy()
    seg = _segments(small)
    if len(seg) < 12:
        return None
    best = None
    for angle in _angles(seg):
        ladder = _ladder(seg, angle)
        if ladder is None:
            continue
        bars = _bars(*ladder)
        if len(bars) < 7:
            continue
        law = _law(np.array([b[0] for b in bars]))
        if len(law) < 7 or best and len(law) <= len(best[0]):
            continue
        H = _plane(bars, law, angle, seg)
        if H is not None:
            best = (law, H)
    if best is None:
        return None
    law, H = best
    H = np.diag([1/ratio, 1/ratio, 1]) @ H
    for _ in range(2):
        H = _widen(gray, H, law)
    number = _number(gray, H, law)
    if number is None:
        return None
    zero, score, margin, dots = number
    h, w = gray.shape
    at = lambda n, v: (cv2.perspectiveTransform(np.float64([[[RATIO**(n-zero), v]]]), H)[0, 0]/[w, h])
    nut, twelfth = (np.array([at(n, EDGE), at(n, 1-EDGE)]) for n in (0, 12))
    if nut[:, 1].sum()+twelfth[:, 1].sum() and nut[0, 1]+twelfth[0, 1] > nut[1, 1]+twelfth[1, 1]:
        nut, twelfth = nut[::-1], twelfth[::-1]
    lengths = np.hypot(*((nut[0]-nut[1])*[w, h])), np.hypot(*((twelfth[0]-twelfth[1])*[w, h]))
    long = np.hypot(*((nut-twelfth).mean(0)*[w, h]))
    if not (.6 < lengths[0]/lengths[1] < 1.35 and 3.2 < long/np.mean(lengths) < 11):      # a real neck is about 6.6 times
        return None
    return dict(nut=nut, twelfth=twelfth, bars=len(law), score=round(score, 2), margin=round(margin, 2), dots=dots,
                sure=bool(margin >= .6 and (dots >= 2 or min(law)+zero == 0)))


EDGE = .07           # the outer strings run a little inside the edges of the neck
