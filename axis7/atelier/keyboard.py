"""Find the keyboard of a piano in a still camera view. Plain geometry: no network, nothing learned.

The black keys come in groups of two and three. That rhythm, read along a line drawn across them, gives the place of
every key. It repeats every octave: with the 36 black keys of a full piano in view the answer is complete, otherwise
`octaves` lists the possible places and the notes that were heard decide (see vision.hands)."""
import cv2
import numpy as np

# Centres of the black keys, in white keys from the left end of a full keyboard (la0 is 0 to 1).
_IN_OCTAVE = (.905, 2.095, 3.85, 5., 6.15)
WIDE = 960


def still(pictures):
    """The hands move, the keyboard does not: the middle value of several pictures leaves the keyboard alone."""
    return np.median(np.stack(pictures), axis=0).astype(np.uint8) if len(pictures) > 2 else pictures[len(pictures)//2]


def _runs(profile, reach):
    """Dark runs along a line: (centre, width, contrast), against the light on both sides."""
    n = len(profile)
    x = cv2.GaussianBlur(profile.astype(np.float32).reshape(1, -1), (0, 0), .8).ravel()
    kernel = np.ones((1, reach), np.uint8)
    high = cv2.dilate(x.reshape(1, -1), kernel).ravel()
    low = cv2.erode(x.reshape(1, -1), kernel).ravel()
    dark = (x < (high+low)/2) & (high-low > 38)
    edge = np.flatnonzero(np.diff(np.r_[0, dark.astype(np.int8), 0]))
    return [((a+b-1)/2, b-a, float(high[(a+b)//2]-low[(a+b)//2])) for a, b in edge.reshape(-1, 2) if a > 0 and b < n]


def _projective(u, x):
    """x = (a u + b)/(c u + 1), least squares."""
    m = 26.
    s = np.stack([u-m, np.ones_like(u), -(u-m)*x], 1)
    scale = np.array([1., 1., 1/max(1., np.abs(x).max())])
    k = np.linalg.lstsq(s*scale, x, rcond=None)[0]*scale
    return lambda v: (k[0]*(np.asarray(v, float)-m)+k[1])/(k[2]*(np.asarray(v, float)-m)+1)


def _read(runs):
    """The longest stretch of dark runs that follows the 2-3 rhythm: list of (black key index, x), and its error."""
    best = ([], 9.)
    if len(runs) < 7:
        return best
    c = np.array([r[0] for r in runs])
    w = np.array([r[1] for r in runs], float)
    five = np.lib.stride_tricks.sliding_window_view(c, 5)
    wide = np.median(np.lib.stride_tricks.sliding_window_view(w, 5), axis=1)
    done = set()
    for phase in range(5):
        u = _black(np.arange(1+phase, 6+phase))
        fit = np.linalg.pinv(np.stack([u, np.ones(5)], 1))
        slope, base = fit @ five.T
        off = np.abs(five-slope[:, None]*u-base[:, None]).max(1)
        for seed in np.flatnonzero((slope > 4) & (off < .2*slope) & (wide > .3*slope) & (wide < 1.1*slope)):
            if (phase, seed) in done:
                continue
            pairs = [(1+phase+j, c[seed+j], seed+j) for j in range(5)]
            for way in (1, -1):                                     # walk to the right, then back to the left
                index, miss = pairs[-1][0] if way > 0 else pairs[0][0], 0
                while miss < 3:
                    index += way
                    near = pairs[-7:] if way > 0 else pairs[:7]
                    p, x = _black([q[0] for q in near]), np.array([q[1] for q in near])
                    m = p-p.mean()
                    k = float((m*x).sum()/(m*m).sum())
                    guess = x.mean()+k*(_black([index])[0]-p.mean())
                    if k < 3 or not -k < guess < 1e5:
                        break
                    j = int(np.argmin(np.abs(c-guess)))
                    if abs(c[j]-guess) < .22*k and .3*k < w[j] < 1.1*k:
                        pairs.append((index, c[j], j)) if way > 0 else pairs.insert(0, (index, c[j], j))
                        miss = 0
                    else:
                        miss += 1
            for q, _, j in pairs:                                   # the same reading, met again from its other keys
                done.add(((q-1) % 5, j))
            u2, x2 = _black([q[0] for q in pairs]), np.array([q[1] for q in pairs])
            err = np.abs(_projective(u2, x2)(u2)-x2)/max(1e-6, (x2[-1]-x2[0])/(u2[-1]-u2[0]))
            kept = [q[:2] for q, e in zip(pairs, err) if e < .2]
            if len(kept) > len(best[0]) or len(kept) == len(best[0]) and err.mean() < best[1]:
                best = (kept, float(err.mean()))
    return best


def _black(index):
    """Same rhythm beyond both ends, for a keyboard whose octave is not known yet."""
    i = np.asarray(index)
    o, k = np.divmod(i-1, 5)
    return 2+7*o+np.array(_IN_OCTAVE)[k]


def _line(points, tolerance):
    """y = a x + b that most points agree with."""
    p = np.array(points, float)
    if len(p) < 4:
        return None
    best = None
    for i in range(len(p)):
        for j in range(i+1, len(p)):
            if abs(p[j, 0]-p[i, 0]) < 1:
                continue
            a = (p[j, 1]-p[i, 1])/(p[j, 0]-p[i, 0])
            ok = np.abs(p[:, 1]-a*(p[:, 0]-p[i, 0])-p[i, 1]) < tolerance
            if best is None or ok.sum() > best.sum():
                best = ok
    if best is None or best.sum() < 4 or best.mean() < .4:
        return None
    return np.polyfit(p[best, 0], p[best, 1], 1)


def _along(gray, a, b, count):
    t = np.linspace(0, 1, count, dtype=np.float32)
    xs, ys = (np.float32(a[i]+(b[i]-a[i])*t).reshape(1, -1) for i in (0, 1))
    return cv2.remap(gray, xs, ys, cv2.INTER_LINEAR,
                     borderMode=cv2.BORDER_CONSTANT, borderValue=0).ravel()


def _level(gray, slope, step):
    """Rows that read as black keys, for one inclination of the camera."""
    h, w = gray.shape
    found = []
    for y in range(int(.02*h), h, step):
        pairs, err = _read(_runs(_along(gray, (0, y-slope*w/2), (w-1, y+slope*w/2), w), max(9, w//24)))
        if len(pairs) >= 7:
            found.append((y, pairs, err))
    return found, sum(len(p)**2*(1-min(1, 3*e)) for _, p, e in found)*step/h/30


def _search(gray):
    h, w = gray.shape
    coarse = {}
    for slope in (0, .06, -.06, .12, -.12, .19, -.19, .27, -.27, .36, -.36):
        coarse[slope] = _level(gray, slope, max(4, h//60))[1]
        if slope and max(coarse.values()) > 2.5 and abs(slope) > abs(max(coarse, key=coarse.get)):
            break                                                      # clear, and less clear when tilted further
    first = max(coarse, key=coarse.get)
    if not coarse[first]:
        return None
    best = None
    for slope in (first-.03, first, first+.03):
        found, score = _level(gray, slope, max(2, h//160))
        if found and (best is None or score > best[0]):
            best = (score, slope, found)
    if best is None:
        return None
    score, slope, found = best
    # Rows that read the same keys at the same place. Several rows know the rhythm but not the octave: align them.
    ref = max(found, key=lambda r: len(r[1])-10*r[2])
    x_of = lambda row: _projective(_black([p for p, _ in row[1]]), np.array([x for _, x in row[1]]))
    here = x_of(ref)
    mid = float(_black([p for p, _ in ref[1]]).mean())
    step = abs(here(mid+.5)-here(mid-.5))
    group = []
    for row in found:
        if len(row[1]) < .4*len(ref[1]) or abs(row[0]-ref[0]) > 6.5*step:
            continue
        there = x_of(row)
        k = min(range(-9, 10), key=lambda k: abs(there(mid+7*k)-here(mid)))
        if abs(there(mid+7*k)-here(mid)) < 1.3*step:
            group.append((row[0], [(p-5*k, x) for p, x in row[1]]))
    if len(group) < 4:
        return None
    ys = np.array([g[0] for g in group], float)
    y0, y1 = ys.min(), ys.max()
    if y1-y0 < .8*step:
        return None
    src = np.float64([(_black([p])[0], (y-y0)/(y1-y0)) for y, pairs in group for p, _ in pairs])
    dst = np.float64([(x, y+slope*(x-w/2)) for y, pairs in group for _, x in pairs])
    H, _ = cv2.findHomography(src, dst, cv2.RANSAC, .3*step)
    if H is None:
        return None
    for limit in (.45, .35):                                           # wide lenses bend the ends: keep them in the balance
        gap = np.abs(cv2.perspectiveTransform(src[None], H)[0]-dst).max(1)
        ok = gap < limit*step
        if ok.mean() < .6:
            return None
        H, _ = cv2.findHomography(src[ok], dst[ok], 0)
    keys = np.array([p for _, pairs in group for p, _ in pairs])[ok]
    seen = [int(p) for p in np.unique(keys) if (keys == p).sum() >= max(2, .2*len(group))]
    if len(seen) < 7:
        return None
    at = lambda u, v: cv2.perspectiveTransform(np.float64([[[u, v]]]), H)[0, 0]
    return dict(at=at, seen=seen, step=step, score=score, keys=(src[ok][:, 0], dst[ok]))


def _edges(gray, found):
    """Back and front of the white keys. The rows of `_search` lie on the black keys only."""
    at, seen = found['at'], found['seen']
    lo, hi = _black([seen[0]])[0]-1, _black([seen[-1]])[0]+1
    a, b = at((lo+hi)/2, 0), at((lo+hi)/2, 1)
    unit = 1/max(1e-6, np.hypot(*(b-a))/found['step'])                # v that covers one white key width on the picture
    back, front, ends = [], [], []
    whites = [u for u in np.arange(np.floor(lo), np.ceil(hi))]
    for u in whites:
        for part in (.5, 0.):                                          # white strips between black keys
            c = u+part
            if np.abs(_black(np.arange(-20, 60))-c).min() < .42:
                continue
            up = _along(gray, at(c, .5), at(c, .5-9*unit), 220).astype(float)
            level = np.median(up[:12])
            drop = np.flatnonzero(up < .55*level)
            if len(drop) and level > 60:
                back.append(at(c, .5-9*unit*drop[0]/219))
        c = u+.5
        down = _along(gray, at(c, 1+.9*unit), at(c, 1+9*unit), 260).astype(float)
        level = np.median(down[:20])
        drop = np.flatnonzero(down < .62*level)
        if len(drop) and level > 60:
            front.append(at(c, 1+.9*unit+8.1*unit*drop[0]/259))
    for p in seen:                                                     # where the black keys end, towards the player
        c = _black([p])[0]
        down = _along(gray, at(c, .6), at(c, .6+7*unit), 220).astype(float)
        dark = np.median(down[:10])
        up = np.flatnonzero(down > dark+.5*(np.percentile(down, 90)-dark))
        if len(up):
            ends.append(at(c, .6+7*unit*up[0]/219))
    tol = .3*found['step']
    return _line(back, tol), _line(front, tol), _line(ends, tol)


def _cross(p, q, line):
    """Where the line through p and q meets y = a x + b."""
    a, b = line
    d = q-p
    t = (a*p[0]+b-p[1])/(d[1]-a*d[0])
    return p+t*d


def _together(u, points, levels, middle):
    """The plane of the keys, from every key seen (its place along the keyboard) and from both long edges."""
    centre, size = points.mean(0), points.std()
    norm = np.array([[1/size, 0, -centre[0]/size], [0, 1/size, -centre[1]/size], [0, 0, 1]])
    flat = lambda p: np.c_[(p-centre)/size, np.ones(len(p))]
    p, zero = flat(points), np.zeros((len(points), 3))
    along = np.hstack([p, zero, -((u-middle)/26)[:, None]*p])
    edge = []
    for q, v in levels:
        q = flat(q)
        edge.append(np.hstack([np.zeros((len(q), 3)), q, -(v-.5)*q]))
    across = np.vstack(edge)
    weight = np.ones(len(along)), np.ones(len(across))*(len(along)/len(across))**.5
    base = weight
    for _ in range(4):
        g = np.linalg.svd(np.vstack([along*weight[0][:, None], across*weight[1][:, None]]))[2][-1].reshape(3, 3)
        depth = np.abs(p @ g[2]), np.abs(np.vstack([flat(q) for q, _ in levels]) @ g[2])
        if min(d.min() for d in depth) < 1e-9:
            return None
        weight = [b/d*d.mean() for b, d in zip(base, depth)]
    back = np.array([[26., 0, middle], [0, 1, .5], [0, 0, 1]])
    return back @ g @ norm


def _looks_right(gray, corners, lo, hi, seen):
    """Dark keys at the back, one light band at the front, light between the groups. A fretboard, a zebra crossing or a
    keyboard seen upside down have the rhythm but not this."""
    H = cv2.getPerspectiveTransform(np.float32([[lo, 0], [hi, 0], [hi, 1], [lo, 1]]), np.float32(corners))

    def light(u, *depths):
        p = cv2.perspectiveTransform(np.float32([[[x, v] for v in depths] for x in u]), H)
        values = cv2.remap(gray, p[..., 0].astype(np.float32), p[..., 1].astype(np.float32), cv2.INTER_LINEAR,
                           borderMode=cv2.BORDER_CONSTANT, borderValue=0)
        return np.median(values.astype(float), axis=1)
    u = _black(seen)
    dark, front = light(u, .2, .35, .5), light(u, .76, .84, .92)
    octave = np.arange(np.floor((lo-2)/7), np.ceil((hi-2)/7)+1)
    between = np.concatenate([2+7*octave, 5+7*octave])                 # si|do and mi|fa: no black key there
    between = between[(between > lo) & (between < hi)]
    clear = light(np.concatenate([between-.3, between+.3]), .2, .35, .5)
    middle = (np.median(dark)+np.median(front))/2
    return (np.median(front)-np.median(dark) > max(22, .35*np.median(front))
            and np.mean(front > middle) > .72 and np.mean(dark < middle) > .72
            and (not len(clear) or np.mean(clear > middle) > .7 and np.median(front) > .7*np.median(clear)))


def _oriented(gray):
    found = _search(gray)
    if not found:
        return None
    back, front, ends = _edges(gray, found)
    if ends is None or back is None:
        return None
    at, seen = found['at'], found['seen']
    lo, hi = _black([seen[0]])[0], _black([seen[-1]])[0]

    def column(u, line):
        return _cross(at(u, 0), at(u, 1), line)
    some = np.linspace(lo, hi, 9)
    top, tip = (np.array([column(u, line) for u in some]) for line in (back, ends))
    if np.median(np.hypot(*(tip-top).T)) < 1.2*found['step']:
        return None
    levels = [(top, 0.), (tip, .65)]
    if front is not None:                                              # lost behind a hand or on a pale floor: usual lengths
        low = np.array([column(u, front) for u in some])
        share = np.median(np.hypot(*(tip-top).T)/np.hypot(*(low-top).T))
        if .5 < share < .82:
            levels = [(top, 0.), (low, 1.)]
    G = _together(*found['keys'], levels, (lo+hi)/2)
    if G is None:
        return None
    corners = cv2.perspectiveTransform(np.float64([[[lo, 0], [hi, 0], [hi, 1], [lo, 1]]]), np.linalg.inv(G))[0]
    if not _looks_right(gray, corners, lo, hi, seen):
        return None
    return dict(corners=corners, lo=lo, hi=hi, seen=seen, step=found['step'],
                score=found['score']*(1 if levels[1][1] == 1 else .75))         # both edges read: a surer view


def find(picture):
    """Four corners of the full 88-key keyboard in shares of the picture (may lie outside), one set per possible octave.

    None when no keyboard can be read."""
    gray = cv2.cvtColor(picture, cv2.COLOR_RGB2GRAY) if picture.ndim == 3 else picture
    ratio = min(1., WIDE/max(gray.shape))
    gray = cv2.resize(gray, None, fx=ratio, fy=ratio, interpolation=cv2.INTER_AREA) if ratio < 1 else gray
    best = None
    for turn in (0, 2, 1, 3):                                             # filmed from the other side, or on its side
        view = np.ascontiguousarray(np.rot90(gray, turn))
        got = _oriented(view)
        if got and (best is None or got['score'] > best[1]['score']*1.05):
            best = (turn, got)
        if turn == 2 and best:                                         # upright keyboards are rare: only when nothing else reads
            break
    if best is None:
        return None
    turn, got = best
    H = cv2.getPerspectiveTransform(np.float32([[got['lo'], 0], [got['hi'], 0], [got['hi'], 1], [got['lo'], 1]]),
                                    np.float32(got['corners']))
    h, w = np.rot90(gray, turn).shape
    seen = got['seen']

    def corners(shift):
        """`shift` octaves to the right of the reading."""
        quad = cv2.perspectiveTransform(np.float32([[[u-7*shift, v] for u, v in ((0, 0), (52, 0), (52, 1), (0, 1))]]), H)[0]
        p = quad/[w, h]
        for _ in range(turn):                                          # back to the picture as it was filmed
            p = np.stack([1-p[:, 1], p[:, 0]], 1)
        return [[round(float(x), 5), round(float(y), 5)] for x, y in p]
    # Key p of the reading is key p+5 k of the piano, 0 (la#0) to 35 (la#7).
    octaves = [k for k in range(-9, 10) if seen[0]+5*k >= 0 and seen[-1]+5*k <= 35]
    if not octaves:
        return None
    return dict(octaves={k: corners(k) for k in octaves}, keys=len(seen), certain=len(octaves) == 1, turned=turn)
