"""Classical, untrained score reader that checks its own arithmetic.

It complements the team's OMR contribution (staff detection, U-Net observations, native Score and
MusicXML types stay theirs). Each staff is straightened to a fixed scale, fixed music-font outlines are
correlated at the only heights where a symbol can sit, then stems, beams, flags and dots give durations.
A bar is `complete` only when what was read fills the time signature exactly. A bar that needed one
alternative reading is `deduced`; every other bar is `to_review` and is never presented as recognised.
No score is a calibrated probability.
"""
from dataclasses import dataclass, field, replace
from fractions import Fraction
from functools import lru_cache
from itertools import combinations, product
from pathlib import Path

import cv2
import numpy as np

S = 16                    # pixels per staff space after rectification
PAD = 7                   # spaces kept above and below the staff
TOP = PAD*S               # row of the top line
H = (2*PAD+4)*S
CLEFS = {'G': (2, 30), 'F': (6, 22), 'C': (4, 26)}  # reference step, diatonic index of step 0 for that placement
LETTERS = 'CDEFGAB'
SHARPS, FLATS = 'FCGDAEB', 'BEADGCF'
VALUES = {'whole': Fraction(4), 'half': Fraction(2), 'quarter': Fraction(1), '8': Fraction(1, 2),
          '16': Fraction(1, 4), '32': Fraction(1, 8)}
SHORT = ['quarter', '8', '16', '32']


def row(step):
    return TOP+(8-step)*S/2


@dataclass
class Strip:
    ink: np.ndarray                   # float32 0..1, staff lines on fixed rows
    binary: np.ndarray
    thickness: int
    to_image: callable
    strokes: np.ndarray = None        # binary plus thin, faint vertical strokes (stems on a photograph)
    shared: bool = False              # another staff of the same system prints into the space around this one


@dataclass
class Note:
    x: float
    step: int
    kind: str                         # black, half, whole
    score: float
    stem: str | None = None           # up, down
    stem_x: int = 0
    tip: int = 0
    flags: int = 0
    flag_margin: float = 1.
    dots: int = 0
    dot_margin: float = 1.
    alter: int | None = None
    second: tuple | None = None       # x and tip of an opposite stem on the same head: two voices in unison


@lru_cache(1)
def glyphs():
    data = np.load(Path(__file__).with_name('optical_glyphs.npz'))
    out = {}
    for key in data.files:
        if key.endswith('|o'):
            continue
        name, font = key.split('|')
        out.setdefault(name, []).append((data[key].astype(np.float32)/255, tuple(int(round(v)) for v in data[key+'|o'])))
    return out


# ---------------------------------------------------------------- page and staves
def clean(gray):
    """Even out the lighting of a photograph, keep a clean render unchanged."""
    size = max(31, int(max(gray.shape)/28) | 1)
    small = cv2.resize(gray, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA)
    ground = cv2.medianBlur(cv2.dilate(small, np.ones((5, 5), np.uint8)), min(size//4 | 1, 63))
    ground = cv2.resize(ground, gray.shape[::-1], interpolation=cv2.INTER_LINEAR)
    return np.clip(gray.astype(np.float32)*255/np.maximum(ground, 24), 0, 255).astype(np.uint8)


@dataclass
class Stave:
    """One traced staff: the row of its top line along the page, and its line spacing."""
    xs: np.ndarray
    tops: np.ndarray
    spacing: float

    @property
    def x_start(self):
        return float(self.xs[0])

    @property
    def x_end(self):
        return float(self.xs[-1])

    @property
    def lines_y(self):
        y = float(np.median(self.tops))
        return tuple(y+i*self.spacing for i in range(5))

    def top_at(self, x):
        return np.interp(x, self.xs, self.tops)


def line_spacing(page):
    """Distance between staff lines: the most frequent dark run plus white run down the columns."""
    ink = cv2.adaptiveThreshold(page, 1, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 31, 12)
    votes = np.zeros(200)
    for x in range(0, page.shape[1], max(1, page.shape[1]//400)):
        edges = np.flatnonzero(np.diff(ink[:, x].astype(np.int8)))
        gaps = np.diff(edges)
        pairs = gaps[:-1]+gaps[1:]
        dark = np.minimum(gaps[:-1], gaps[1:])
        good = (pairs < 200) & (dark <= np.maximum(2, pairs*.35))
        np.add.at(votes, pairs[good], 1)
    votes[:5] = 0
    smooth = np.convolve(votes, [.5, 1, .5], 'same')
    return int(smooth.argmax()), smooth


def ridges(page, spacing):
    dark = 255.-page.astype(np.float32)
    along = cv2.blur(dark, (max(3, int(spacing*1.8)) | 1, 1))
    k = max(2, int(round(spacing*.3)))
    height = page.shape[0]
    up, down = np.zeros_like(along), np.zeros_like(along)
    up[k:], down[:height-k] = along[:height-k], along[k:]
    ridge = np.maximum(0, along-np.maximum(up, down))
    return cv2.GaussianBlur(ridge, (1, 3), 0)


def trace_staves(page, spacing):
    """Follow five regular dark rows from left to right. Lines may bend and the page may lean."""
    ridge = ridges(page, spacing)
    chunk = max(4, int(spacing*.8))
    columns = ridge[:, chunk//2::chunk]
    strong = np.percentile(columns, 99)*.55+1e-3
    level = np.clip(columns/strong, 0, 1)
    h, n = level.shape
    best_score, best_gap = None, None
    for gap in (spacing*.96, spacing, spacing*1.04):
        def at(k):
            shift = int(round(k*gap))
            out = np.zeros_like(level)
            if shift >= 0:
                out[:h-shift] = level[shift:]
            else:
                out[-shift:] = level[:h+shift]
            return out
        lines = np.stack([at(k) for k in range(5)])
        score = lines.sum(0)-.45*(at(-1)+at(5))-.3*(at(.5)+at(1.5)+at(2.5)+at(3.5))
        score = np.where((lines > .25).sum(0) >= 3, score, 0)
        if best_score is None:
            best_score, best_gap = score, np.full(score.shape, gap, np.float32)
        else:
            better = score > best_score
            best_score, best_gap = np.where(better, score, best_score), np.where(better, gap, best_gap)
    gain = best_score-2.3
    staves = []
    reach = 3
    for _ in range(40):
        total, back, track = np.zeros((n, h), np.float32), np.zeros((n, h), np.int8), np.zeros(h, np.float32)
        for i in range(n):
            wide = np.full((2*reach+1, h), -1e9, np.float32)
            for j in range(-reach, reach+1):
                if j >= 0:
                    wide[j+reach, j:] = track[:h-j]
                else:
                    wide[j+reach, :h+j] = track[-j:]
                wide[j+reach] -= .12*abs(j)
            choice = wide.argmax(0)
            carried = wide.max(0)
            back[i] = np.where(carried > 0, choice-reach, 100)
            track = np.maximum(carried, 0)+gain[:, i]
            total[i] = track
        end, y = np.unravel_index(int(total.argmax()), total.shape)
        if total[end, y] < 9*1.2:
            break
        path = [(end, y)]
        i = end
        while i > 0 and back[i, y] != 100:
            y = int(y)-int(back[i, y])
            i -= 1
            path.append((i, y))
        path = np.array(path[::-1])
        ys = path[:, 1].astype(float)
        value = best_score[path[:, 1], path[:, 0]]
        gap = float(np.median(best_gap[path[:, 1], path[:, 0]]))
        length = len(path)*chunk
        if length >= 7*spacing and value.mean() > 3:
            k = min(len(ys) | 1, 7)
            k -= 1-k % 2
            ys = np.convolve(np.pad(ys, k//2, mode='edge'), np.ones(k)/k, 'valid')
            staves.append(Stave(path[:, 0]*chunk+chunk/2., ys, gap))
        for i, y in path:
            gain[max(0, int(y-4.6*spacing)):int(y+5*spacing), max(0, i-2):i+3] = -5
    return sorted(staves, key=lambda s: float(np.mean(s.tops)))


def extend(page, stave):
    """The traced centre columns stop short of the ends: follow the lines to their last pixel."""
    ridge = ridges(page, stave.spacing*.6)
    limit = np.percentile(ridge, 97)*.5

    def lines_at(x):
        top = stave.top_at(x)
        rows = [int(round(top+i*stave.spacing)) for i in range(5)]
        return sum(ridge[max(0, r-1):r+2, int(x)].max(initial=0) > limit for r in rows if 0 <= r < page.shape[0])
    a, b = stave.x_start, stave.x_end
    for _ in range(int(3*stave.spacing)):
        if a < 2 or lines_at(a-1) < 4:
            break
        a -= 1
    for _ in range(int(3*stave.spacing)):
        if b > page.shape[1]-3 or lines_at(b+1) < 4:
            break
        b += 1
    xs = np.concatenate([[a], stave.xs, [b]])
    return Stave(xs, np.concatenate([[stave.tops[0]], stave.tops, [stave.tops[-1]]]), stave.spacing)


def prepare(gray):
    """Even light, usable size, and every staff traced. Returns the page to read and its scale."""
    page = clean(gray)
    spacing, _ = line_spacing(page)
    scale = 1.
    if spacing < 11 and spacing > 4:
        scale = min(3., 16/spacing)
        page = cv2.resize(page, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    elif spacing > 34:
        scale = 24/spacing
        page = cv2.resize(page, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    if scale != 1:
        spacing = max(5, int(round(spacing*scale)))
    return page, [extend(page, s) for s in trace_staves(page, spacing)], scale


def track(gray, staff):
    """Refine the traced line rows to a fraction of a pixel, and the spacing at both ends."""
    s = staff.spacing
    ridge = ridges(gray, s)
    xs = np.arange(staff.x_start, staff.x_end+1, max(2, s*.75))
    base = staff.top_at(xs)
    offsets = np.arange(-.35*s, .35*s+.01, .25)
    scales = np.array([.94, .96, .98, 1, 1.02, 1.04, 1.06])*s
    columns = np.clip(np.round(xs).astype(int), 0, gray.shape[1]-1)
    cost = np.zeros((len(xs), len(offsets), len(scales)), np.float32)
    for k, gap in enumerate(scales):
        for line in range(5):
            rows = base[:, None]+offsets[None]+line*gap
            low = np.clip(np.floor(rows).astype(int), 0, gray.shape[0]-2)
            part = rows-low
            cost[:, :, k] += ridge[low, columns[:, None]]*(1-part)+ridge[low+1, columns[:, None]]*part
    # Spacing may change along a tilted page: one value for each third, then a straight line through them.
    thirds = np.array_split(np.arange(len(xs)), 3) if len(xs) >= 9 else [np.arange(len(xs))]
    marks = [(xs[t].mean(), scales[cost[t].max(1).sum(0).argmax()]) for t in thirds]
    slope = np.polyfit([m[0] for m in marks], [m[1] for m in marks], 1) if len(marks) == 3 else (0, marks[0][1])
    gaps = np.polyval(slope, xs)
    index = np.abs(gaps[:, None]-scales[None]).argmin(1)
    c = cost[np.arange(len(xs)), :, index]
    c = c/(np.percentile(c, 98)+1e-6)
    total, back = c[0].copy(), []
    jump = 3
    size = len(offsets)
    for i in range(1, len(xs)):
        options = np.full((2*jump+1, size), -1e9)
        for j in range(-jump, jump+1):
            if j >= 0:
                options[j+jump, j:] = total[:size-j]
            else:
                options[j+jump, :size+j] = total[-j:]
            options[j+jump] -= .05*abs(j)
        choice = options.argmax(0)
        back.append(choice-jump)
        total = options.max(0)+c[i]
    path = [int(total.argmax())]
    for b in reversed(back):
        path.append(int(np.clip(path[-1]-b[path[-1]], 0, size-1)))
    off = offsets[np.array(path[::-1])]
    k = min(5, len(off) | 1)
    off = np.convolve(np.pad(off, k//2, mode='edge'), np.ones(k)/k, 'valid')[:len(xs)]
    return xs, base+off, gaps


def rectify(gray, staff, above, below):
    xs, tops, gaps = track(gray, staff)
    sp = float(np.mean(gaps))
    ratio = sp/S
    start = staff.x_start-1.2*sp
    width = int((staff.x_end+1.2*sp-start)/ratio)
    columns = start+np.arange(width)*ratio
    top = np.interp(columns, xs, tops)
    local = np.interp(columns, xs, gaps)/S
    ys = top[None]+(np.arange(H, dtype=np.float32)[:, None]-TOP)*local[None]
    mapx = np.repeat(columns[None], H, 0).astype(np.float32)
    source = cv2.GaussianBlur(gray, (0, 0), ratio*.35) if ratio > 1.4 else gray
    out = cv2.remap(source, mapx, ys.astype(np.float32), cv2.INTER_CUBIC if ratio < 1 else cv2.INTER_LINEAR, borderValue=255)
    ink = 1-out.astype(np.float32)/255
    ink[(ys < above(columns)[None]) | (ys > below(columns)[None])] = 0
    dark = np.percentile(ink[TOP-2:TOP+4*S+3], 99.3)
    ink = np.clip((ink-.06)/max(.25, dark-.06), 0, 1)
    binary = ink > .45
    # Line thickness: median vertical run through the line rows.
    runs = []
    for line in range(5):
        y = TOP+line*S
        for x in range(4, width-4, 7):
            column = binary[y-4:y+5, x]
            if column[3:6].any() and not column[0] and not column[-1]:
                runs.append(int(column.sum()))
    thickness = int(np.clip(np.median(runs) if runs else 2, 1, 4))

    def to_image(x, y):
        x = float(np.clip(x, 0, width-1))
        return float(np.interp(x, np.arange(width), columns)), float(np.interp(x, np.arange(width), top)+(y-TOP)*np.interp(x, np.arange(width), local))
    # Averaged along its length, a pale stem still stands out from what lies beside it.
    tall = cv2.blur(ink, (1, 9))
    side = np.maximum(np.roll(tall, 3, 1), np.roll(tall, -3, 1))
    strokes = binary | ((tall > .17) & (tall-side > .1))
    return Strip(ink, binary, thickness, to_image, strokes)


# ---------------------------------------------------------------- glyph correlation
def compose(image, y0, thickness, ledgers=()):
    """The glyph as it is printed: over the staff lines that cross its box."""
    out = image.copy()
    for y in [TOP+i*S for i in range(5)]+list(ledgers):
        a = int(round(y-y0-thickness/2))
        for r in range(a, a+thickness):
            if 0 <= r < out.shape[0]:
                out[r] = np.maximum(out[r], .95)
    return out


def correlate(strip, name, y, x0=0, x1=None, slack=2, ledgers=()):
    """Best normalised correlation of a glyph whose origin sits at row y, indexed by its left edge."""
    x1 = strip.ink.shape[1] if x1 is None else min(x1, strip.ink.shape[1])
    x0 = max(0, int(x0))
    best = np.full(max(0, int(x1)-x0), -1., np.float32)
    width = np.zeros_like(best)
    for image, (_, oy) in glyphs()[name]:
        h, w = image.shape
        top = int(round(y))+oy
        a, b = max(0, top-slack), min(H, top+h+slack)
        area = strip.ink[a:b, x0:int(x1)]
        if area.shape[0] < h or area.shape[1] < w:
            continue
        template = compose(image, top, strip.thickness, ledgers)
        if template.std() < 1e-3:
            continue
        result = cv2.matchTemplate(area, template, cv2.TM_CCOEFF_NORMED)
        result = np.where(np.isfinite(result), result, -1).max(0)
        n = len(result)
        better = result > best[:n]
        best[:n][better] = result[better]
        width[:n][better] = w
    return best, width


def best_in(strip, name, y, x0, x1, slack=2, ledgers=()):
    score, width = correlate(strip, name, y, x0, x1, slack, ledgers)
    if not len(score):
        return -1., 0, 0
    i = int(score.argmax())
    return float(score[i]), max(0, int(x0))+i, int(width[i])


# ---------------------------------------------------------------- header
def key_steps(fifths, clef, line_step):
    """Written steps of a key signature for a clef: standard engraving order, folded into the staff."""
    names = SHARPS[:fifths] if fifths > 0 else FLATS[:-fifths]
    treble = [8, 5, 9, 6, 3, 7, 4] if fifths > 0 else [4, 7, 3, 6, 2, 5, 1]
    shift = {('G', 2): 0, ('F', 6): -2, ('C', 4): -1, ('C', 6): 1, ('C', 0): 2, ('C', 2): -3}.get((clef, line_step), 0)
    steps = [t+shift for t in treble[:len(names)]]
    if (clef, line_step) == ('C', 6) and fifths > 0:
        steps = [2, 6, 3, 7, 4, 8, 5][:len(names)]
    return steps


def clef_octave(strip, sign, step, x):
    """The small 8 printed below (or above) a clef, compared with the same empty place."""
    for name, shift in (('clef_%s8b' % sign, -1), ('clef_%s8a' % sign, 1)):
        for image, (ox, oy) in glyphs().get(name, ()):
            plain = next(iter(glyphs()['clef_'+sign]))
            top, bottom = int(row(step))+plain[1][1], int(row(step))+plain[1][1]+plain[0].shape[0]
            y0 = int(row(step))+oy
            y1 = y0+image.shape[0]
            a, b = (bottom+1, y1) if shift < 0 else (y0, top-1)
            if b-a < .6*S:
                continue
            part = compose(image, y0, strip.thickness)[a-y0:b-y0]
            cols = np.flatnonzero(part.max(0) > .4)
            if not len(cols):
                continue
            part = part[:, cols[0]:cols[-1]+1]
            area = strip.ink[max(0, a-3):min(H, b+3), max(0, x+cols[0]-5):x+cols[-1]+6]
            if area.shape[0] >= part.shape[0] and area.shape[1] >= part.shape[1]:
                if float(cv2.matchTemplate(area, part, cv2.TM_CCOEFF_NORMED).max()) > .7 and area.max() > .6 and (area > .5).mean() > .12:
                    return shift
    return 0


def read_header(strip, first):
    """Clef, key signature and time signature at the start of a staff."""
    start = 0
    limit = int(8*S)
    found = []
    for sign, steps in (('G', (2,)), ('F', (6,)), ('C', (4, 6, 2, 0))):
        for st in steps:
            score, x, w = best_in(strip, 'clef_'+sign, row(st), start, limit, 3)
            found.append((score, sign, st, x, w))
    found.sort(reverse=True)
    score, sign, st, x, w = found[0]
    clef = dict(sign=sign, step=st, score=score, margin=score-found[1][0], x=x, end=x+w) if score > .45 else \
        dict(sign='G', step=2, score=score, margin=0, x=0, end=int(3.2*S), assumed=True)
    if 'assumed' not in clef:
        clef['octave'] = clef_octave(strip, sign, st, x)
    cursor = clef['end']
    best_key, end = 0, cursor
    for sharp in (True, False):
        at, count = cursor, 0
        steps = key_steps(7 if sharp else -7, sign, st)
        for s in steps:
            value, kx, kw = best_in(strip, 'acc_sharp' if sharp else 'acc_flat', row(s), at-2, at+int((2.3 if not count else 1.5)*S)+S, 2)
            other = best_in(strip, 'acc_flat' if sharp else 'acc_sharp', row(s), kx-3, kx+S+6, 2)[0]
            if value < .62 or value < other or printed(strip, 'acc_sharp' if sharp else 'acc_flat', kx, row(s)) < .2 or kx-at > (2.2 if not count else 1.)*S:
                break
            count, at = count+1, kx+kw
        if count > abs(best_key):
            best_key, end = count if sharp else -count, at
    meter, meter_end = None, end
    if first:
        meter, meter_end = read_meter(strip, end)
    return clef, best_key, meter, max(end, meter_end)


@lru_cache(8)
def small_clefs(sign):
    out = []
    for image, (_, oy) in glyphs()['clef_'+sign]:
        for k in (.67, .75):
            out.append((cv2.resize(image, None, fx=k, fy=k, interpolation=cv2.INTER_AREA), int(round(oy*k))))
    return out


def find_clefs(strip, x0):
    """Smaller clefs printed in the middle of a line. Everything after them reads differently."""
    found = []
    for sign, steps in (('G', (2,)), ('F', (6,)), ('C', (4, 6))):
        for step in steps:
            for image, oy in small_clefs(sign):
                top = int(round(row(step)))+oy
                area = strip.ink[max(0, top-2):top+image.shape[0]+2, x0:]
                if area.shape[1] <= image.shape[1]:
                    continue
                result = cv2.matchTemplate(area, compose(image, top, strip.thickness), cv2.TM_CCOEFF_NORMED).max(0)
                for i in np.flatnonzero(result > .74):
                    found.append((float(result[i]), x0+int(i), image.shape[1], sign, step))
    kept = []
    for score, x, w, sign, step in sorted(found, reverse=True):
        if all(abs(x-k['x']) > 2*S for k in kept):
            kept.append(dict(x=x, end=x+w, sign=sign, step=step, octave=0, score=score))
    return sorted(kept, key=lambda k: k['x'])


def tied(bare, a, b):
    """A thin unbroken curve from one head to the next, above or below them."""
    left, right = int(a.x+.8*S), int(b.x-.8*S)
    if a.step != b.step or right-left < .6*S:
        return False
    y = row(a.step)
    for near, far in ((y-1.9*S, y-.15*S), (y+.15*S, y+1.9*S)):
        band = bare[max(0, int(near)):int(far), left:right]
        if band.size and band.any(0).mean() > .88 and .03 < band.mean() < .3:
            return True
    return False


def read_meter(strip, start):
    limit = start+int(4.2*S)
    options = []
    for name, value in (('time_C', (4, 4)), ('time_cut', (2, 2))):
        score, x, w = best_in(strip, name, row(4), start-2, limit+S, 2)
        options.append((score, value, x+w))
    tops, bottoms = [], []
    for d in range(1, 10):
        tops.append((*best_in(strip, f'digit_{d}', row(6), start-2, limit+2*S, 2), d))
        bottoms.append((*best_in(strip, f'digit_{d}', row(2), start-2, limit+2*S, 2), d))
    tops.sort(reverse=True)
    lower = sorted((b for b in bottoms if b[3] in (2, 4, 8)), reverse=True)
    top, low = tops[0], lower[0]
    if abs((top[1]+top[2]/2)-(low[1]+low[2]/2)) < 1.2*S:
        options.append(((top[0]+low[0])/2, (top[3], low[3]), max(top[1]+top[2], low[1]+low[2])))
    # Two-digit numerators: 12/8 and 9/8 are the usual ones, 1 then 2 over 8.
    one = best_in(strip, 'digit_1', row(6), start-2, limit+S, 2)
    two = best_in(strip, 'digit_2', row(6), one[1]+one[2]-3, one[1]+one[2]+int(1.8*S), 2)
    if one[0] > .7 and two[0] > .7:
        options.append(((one[0]+two[0]+low[0])/3+.05, (12, low[3]), two[1]+two[2]))
    score, value, end = max(options)
    return (value, end) if score > .6 else (None, start)


# ---------------------------------------------------------------- symbols
def ledger_rows(step):
    if step > 9:
        return [row(k) for k in range(10, step+1, 2)]
    if step < -1:
        return [row(k) for k in range(-2, step-1, -2)]
    return []


def printed(strip, name, x, y, slack=2):
    """Ink on the glyph minus ink around it, away from the staff lines: positive only if it is really printed."""
    best = -1.
    for image, (_, oy) in glyphs()[name]:
        for d in range(-slack, slack+1):
            y0, x0 = int(round(y))+oy+d, int(round(x))
            if y0 < 0 or x0 < 0:
                continue
            area = strip.ink[y0:y0+image.shape[0], x0:x0+image.shape[1]]
            if area.shape != image.shape:
                continue
            keep = np.ones(image.shape, bool)
            for line in [TOP+i*S for i in range(5)]:
                a = int(round(line-y0-strip.thickness/2))
                keep[max(0, a-1):max(0, a+strip.thickness+1)] = False
            on, off = (image > .7) & keep, (image < .1) & keep
            if on.sum() > 8 and off.sum() > 8:
                best = max(best, float(area[on].mean()-area[off].mean()))
    return best


def own_ink(strip, kind, x, step):
    """Ink where only the head can print: a bare ledger line is not a hollow head."""
    return max(_own_ink(strip, image, oy, x, step) for image, (_, oy) in glyphs()['head_'+kind])


def _own_ink(strip, image, oy, x, step):
    y0, x0 = int(round(row(step)))+oy, int(round(x-image.shape[1]/2))
    shape = image > .7
    for y in [TOP+i*S for i in range(5)]+ledger_rows(step):
        a = int(round(y-y0-strip.thickness/2))
        shape[max(0, a-1):max(0, a+strip.thickness+1)] = False
    area = strip.ink[max(0, y0):y0+shape.shape[0], max(0, x0):x0+shape.shape[1]]
    if area.shape != shape.shape or not shape.any():
        return 0.
    return float(area[shape].mean())


def find_heads(strip, x0, x1):
    peaks = []
    for step in range(-9, 18):
        y = row(step)
        a, b = int(y-.45*S), int(y+.45*S)
        if a < 2 or b > H-2:
            continue
        mass = cv2.blur(strip.ink[a:b].mean(0)[None], (S, 1))[0]
        if mass[x0:x1].max(initial=0) < .2:
            continue
        for kind in ('black', 'half', 'whole'):
            score, width = correlate(strip, 'head_'+kind, y, x0, x1, 1, ledger_rows(step))
            peak = (score > .66) & (score >= cv2.dilate(score[None], np.ones((1, 9), np.uint8))[0])
            for i in np.flatnonzero(peak):
                peaks.append((float(score[i]), x0+i+width[i]/2, step, kind))
    peaks.sort(reverse=True)
    kept = []
    for score, x, step, kind in peaks:
        if all(abs(x-n.x) > .85*S or abs(step-n.step) > 1 for n in kept):
            a, b = int(row(step)-.2*S), int(row(step)+.2*S)+1
            fill = strip.ink[a:b, max(0, int(x-.22*S)):int(x+.22*S)+1].mean()
            if kind != 'whole':
                kind = 'black' if fill > .8 else 'half'
            if own_ink(strip, kind, x, step) < .6:
                continue
            kept.append(Note(float(x), step, kind, score))
    return kept


def runs_up_down(binary):
    wide = cv2.dilate(binary.astype(np.uint8), np.ones((1, 3), np.uint8)).astype(bool)
    wide |= np.roll(wide, 1, 0) & np.roll(wide, -1, 0)
    up = np.zeros(wide.shape, np.int32)
    down = np.zeros(wide.shape, np.int32)
    for y in range(1, H):
        up[y] = np.where(wide[y], up[y-1]+1, 0)
    for y in range(H-2, -1, -1):
        down[y] = np.where(wide[y], down[y+1]+1, 0)
    return up, down


def attach_stems(strip, notes):
    up, down = runs_up_down(strip.strokes)
    width = strip.binary.shape[1]
    for n in notes:
        y = int(row(n.step))
        options = []
        for side, direction, table, bonus in ((1, 'up', up, .3), (-1, 'down', down, .3), (-1, 'up', up, 0), (1, 'down', down, 0)):
            a, b = sorted((int(n.x+side*.35*S), int(n.x+side*.85*S)))
            a, b = max(0, a), min(width-1, b)
            if b <= a:
                continue
            start = y-int(.15*S)*(1 if direction == 'up' else -1)
            length = table[start, a:b+1]
            i = int(length.argmax())
            columns = np.flatnonzero(length >= length[i]-1)
            x = a+int(np.median(columns))
            options.append((length[i]/S+bonus, direction, x, y-int(length[i]) if direction == 'up' else y+int(length[i])))
        if not options:
            continue
        length, direction, x, tip = max(options)
        if (direction == 'up') != (x > n.x):
            # A head pushed aside by the other voice touches that voice's stem: its own stem comes first.
            own = [o for o in options if o[0] >= 2.9 and (o[1] == 'up') == (o[2] > n.x) and not any(
                abs(abs(m.x-n.x)-1.15*S) < .35*S and (m.step-n.step)*(1 if o[1] == 'up' else -1) > 2 for m in notes)]
            if own:
                length, direction, x, tip = max(own)
        proper = [o for o in options if o[0] >= 2.7 and (o[1] == 'up') == (o[2] > n.x)]
        if len(proper) == 2:
            # Two heads of two voices may touch: the ink then runs from one into the stem of the other.
            free = [o for o in proper if not any(m is not n and abs(m.x-n.x) < .9*S and 0 < (m.step-n.step)*(1 if o[1] == 'up' else -1) < 4 for m in notes)]
            if len(free) == 1:
                length, direction, x, tip = free[0]
            elif len(free) == 2 and min(o[0] for o in proper) >= 2.7:
                length, direction, x, tip = max(free)
                n.second = min(free)[1:]
        if length >= 2.2:
            n.stem, n.stem_x, n.tip = direction, x, tip
            if length > 4.2 and strip.shared:
                n.tip = open_end(strip, n)
    return notes


def open_end(strip, n):
    """Averaging joins a stem to the one printed just past its end: stop at the first real gap."""
    sign, gap = -1 if n.stem == 'up' else 1, 0
    column = strip.binary[:, max(0, n.stem_x-1):n.stem_x+2].any(1)
    y = int(row(n.step)+sign*2.4*S)
    while 0 < y < H-1 and (y-n.tip)*sign < 0:
        gap = 0 if column[y] else gap+1
        if gap >= 4:
            return y-sign*gap
        y += sign
    return n.tip


def split_unisons(notes, bars):
    """One head with a stem up and a stem down belongs to two voices: it is read twice, once for each stem."""
    twins = []
    for n in notes:
        if n.second and all(abs(n.second[1]-b['x']) > .4*S for b in bars):
            twins.append(replace(n, stem=n.second[0], stem_x=n.second[1], tip=n.second[2], second=None))
    return notes+twins


def slab_count(strip, column, a, b, upward=True):
    """Beams crossed by a vertical probe from the stem tip: thick runs in a row, a staff line is thinner."""
    if not 0 <= column < strip.binary.shape[1]:
        return 0
    segment = strip.binary[max(0, a):min(H, b), column].astype(np.int8)
    if not upward:
        segment = segment[::-1]
    edges = np.flatnonzero(np.diff(np.concatenate([[0], segment, [0]])))
    count, last = 0, None
    for s, e in zip(edges[::2], edges[1::2]):
        length = e-s
        if length < max(.3*S, strip.thickness+2):
            continue
        if s > (.95*S if last is None else last+.55*S):
            break
        count, last = count+max(1, int(round((length+.2*S)/(.75*S)))), e
    return count


def read_flags(strip, notes):
    probes = {}
    for n in notes:
        if n.kind != 'black' or not n.stem:
            continue
        sign = 1 if n.stem == 'up' else -1
        reach = max(1.*S, min(abs(row(n.step)-n.tip)-1.1*S, 2.5*S))
        a, b = sorted((int(n.tip-sign*.4*S), int(n.tip+sign*reach)))
        sides = {side: sorted(slab_count(strip, int(n.stem_x+side*o*S), a, b, n.stem == 'up') for o in (.45, .6, .75, .9))[1] for side in (-1, 1)}
        probes[id(n)] = (n, sides, a, b)

    def linked(n, side):
        """A beam always has another stem at its far end."""
        return any(m is not n and 0 < (m.stem_x-n.stem_x)*side < 14*S and other[-side] and (m.stem != n.stem or abs(m.tip-n.tip) < 4*S)
                   for m, other, _, _ in probes.values())
    for n, sides, a, b in probes.values():
        # With two voices, a sign of the other one can print beside this stem. Alone, every probe is trusted: photographs lose ends.
        if shares_staff([m for m in notes if abs(m.x-n.x) < 10*S]) and not any(sides[side] and linked(n, side) for side in (-1, 1)):
            sides = {-1: 0, 1: 0}
        beams = max(sides.values())
        flags = []
        for k in (1, 2, 3):
            name = f'flag_{n.stem}_{k}'
            score = max(best_in(strip, name, n.tip+d, n.stem_x-3, n.stem_x+int(1.9*S), 3)[0] for d in (0,))
            flags.append((score, k))
        flags.sort(reverse=True)
        ink = max(printed(strip, f'flag_{n.stem}_{flags[0][1]}', n.stem_x+dx, n.tip, 3) for dx in (-2, 0, 2)) if flags[0][0] > .44 else 0
        # Shorter flags than the known drawings correlate less, but their ink is exactly where a flag prints.
        real = sides[-1] == 0 and (flags[0][0] > .6 and ink > .3 or ink > .42)
        if real:
            n.flags, n.flag_margin = flags[0][1], flags[0][0]-flags[1][0]
        else:
            n.flags = min(3, beams)
            spread = [slab_count(strip, int(n.stem_x+s*o*S), a, b, n.stem == 'up') for s in (-1, 1) for o in (.45, .75) if sides[s] == beams]
            n.flag_margin = 1. if spread and all(v == beams for v in spread) else .1
    return notes


def without_lines(strip):
    out = strip.binary.copy()
    limit = strip.thickness+2
    for line in range(-PAD+1, PAD+4):
        y = TOP+line*S
        for x in np.flatnonzero(out[y-1:y+2].any(0)):
            column = out[max(0, y-6):y+7, x]
            c = 6
            if not column[c]:
                near = [i for i in (c-1, c+1) if column[i]]
                if not near:
                    continue
                c = near[0]
            a = b = c
            while a > 0 and column[a-1]:
                a -= 1
            while b < len(column)-1 and column[b+1]:
                b += 1
            if b-a+1 <= limit:
                out[max(0, y-6)+a:max(0, y-6)+b+1, x] = False
    return out


def small_dots(bare):
    count, _, stats, centres = cv2.connectedComponentsWithStats(bare.astype(np.uint8), connectivity=8)
    dots = []
    for (x, y, w, h, area), (cx, cy) in zip(stats[1:], centres[1:]):
        if .2*S <= w <= .62*S and .2*S <= h <= .62*S and area >= .55*w*h:
            dots.append((float(cx), float(cy)))
    return dots


def attach_dots(notes, rests, dots, bars):
    used = set()
    repeat = {i for i, (x, y) in enumerate(dots) for b in bars if abs(x-b) < 1.3*S and abs(y-row(5)) < .3*S or
              abs(x-b) < 1.3*S and abs(y-row(3)) < .3*S}
    # A repeat sign always has both of its dots.
    repeat = {i for i in repeat if any(j != i and abs(dots[j][0]-dots[i][0]) < .3*S and abs(abs(dots[j][1]-dots[i][1])-S) < .3*S for j in repeat)}
    for n in sorted(notes, key=lambda n: -n.x):
        edge = n.x+.62*S
        wanted = [n.step] if n.step % 2 else [n.step+1, n.step-1]
        for number in range(2):
            hit = next((i for i, (x, y) in enumerate(dots) if i not in repeat and (i, n.step) not in used and
                        edge+.05*S < x < edge+(1.15 if not number else .8)*S and any(abs(y-row(w)) < .28*S for w in wanted)), None)
            if hit is None:
                break
            used.add((hit, n.step))
            n.dots += 1
            edge = dots[hit][0]
    for r in rests:
        hit = [i for i, (x, y) in enumerate(dots) if i not in repeat and r['x1']+.05*S < x < r['x1']+1.1*S and abs(y-row(5)) < .3*S]
        r['dots'] = min(1, len(hit))


def attach_accidentals(strip, notes, left, bars):
    """An accidental stands just before its head, after any earlier head or bar line."""
    fences = sorted([b['end']+.3*S for b in bars]+[left])
    for n in notes:
        # An accidental stands before both heads when a second pushes one of them aside.
        x1 = min([n.x]+[o.x for o in notes if .8*S < n.x-o.x < 1.4*S and abs(o.step-n.step) == 1])-.55*S
        left = max([f for f in fences if f < n.x-.9*S], default=left)
        left = max([left]+[o.x+.55*S for o in notes if o.x < x1-.55*S and abs(o.step-n.step) < 5])
        if x1-left < .5*S:
            continue
        best = (0, None)
        for name, value in (('acc_sharp', 1), ('acc_flat', -1), ('acc_natural', 0), ('acc_dsharp', 2), ('acc_dflat', -2)):
            score, x, w = best_in(strip, name, row(n.step), max(left, x1-2.6*S), x1+3, 2, ledger_rows(n.step))
            gap = x1-(x+w)
            if gap > 1.5*S:
                score -= .1
            if score > best[0] and score > .6 and printed(strip, name, x, row(n.step)) > .27:
                best = (score, value)
        if best[0] > .68:
            n.alter = best[1]


def is_stem(strip, note, x):
    """A stem leaves its head on one side only, a bar line also runs past it on the other."""
    if not note.stem or abs(note.stem_x-x) > .35*S:
        return False
    y = row(note.step)
    a, b = (y+.65*S, TOP+4*S) if note.stem == 'up' else (TOP, y-.65*S)
    if b-a < .8*S:
        return True
    columns = strip.strokes[int(a):int(b)+1, max(0, int(x)-1):int(x)+2]
    return columns.any(1).mean() < .9


def on_accidental(strip, n, x):
    for name in ('acc_natural', 'acc_sharp', 'acc_flat'):
        score, at, width = best_in(strip, name, row(n.step), x-.9*S, x+1.5*S, 2, ledger_rows(n.step))
        if score > .8 and at-1 <= x <= at+width+1 and printed(strip, name, at, row(n.step)) > .5:
            return True
    return False


def find_bars(strip, notes, x0):
    # A page seen at an angle leans its bar lines by a few pixels between the first and the fifth line.
    solid = cv2.dilate(strip.strokes[TOP:TOP+4*S+1].astype(np.uint8), np.ones((1, 2), np.uint8))
    offsets = (np.arange(solid.shape[0])-2*S)/(4*S)
    cover = np.max([np.mean([np.roll(solid[y], -int(round(lean*offsets[y]))) for y in range(solid.shape[0])], 0)
                    for lean in (-5, -2.5, 0, 2.5, 5)], 0)
    above = strip.binary[TOP-int(.7*S):TOP-int(.3*S)].mean(0)
    below = strip.binary[TOP+4*S+int(.3*S):TOP+4*S+int(.7*S)].mean(0)
    columns = np.flatnonzero(cover > .94)
    groups = np.split(columns, np.flatnonzero(np.diff(columns) > 2)+1) if len(columns) else []
    bars = []
    for g in groups:
        x = float(g.mean())
        if x < x0 or len(g) > .8*S:
            continue
        if any(is_stem(strip, n, x) or n.stem and n.score > .75 and abs(n.x-x) < .72*S for n in notes):
            continue
        # The upright of an accidental can line up with a flag above it.
        if any(.6*S < n.x-x < 3*S and on_accidental(strip, n, x) for n in notes):
            continue
        connected = above[g].mean() > .8 or below[g].mean() > .8
        bars.append(dict(x=x, width=len(g), connected=bool(connected), heavy=len(g) > .32*S))
    merged = []
    for b in bars:
        if merged and b['x']-merged[-1]['x'] < 1.1*S:
            merged[-1].update(end=b['x'], heavy=True)
        else:
            merged.append(dict(b, end=b['x']))
    return merged


def stands_alone(strip, y, left, right):
    """A half or whole rest is a short block. A beam at the same height goes on to its next stem."""
    return all(strip.ink[y-2:y+3, max(0, a):b].mean() < .5 for a, b in ((left-int(.55*S), left-int(.2*S)), (right+int(.2*S), right+int(.55*S))) if b > 0)


def two_voices(p, q):
    """Stems pointing apart at the same place."""
    return abs(q['x']-p['x']) < 1.25*S and not p['rest'] and not q['rest'] and p['stem'] and q['stem'] and p['stem'] != q['stem']


def voice_rests(strip, notes, bars, x0, spans):
    """Rests of one voice among two: pushed above or below the middle, often over or under a note of the other voice."""
    found = []
    for name, value, home, threshold in (('rest_quarter', 'quarter', 4, .68), ('rest_8', '8', 4, .72), ('rest_16', '16', 4, .72),
                                         ('rest_half', 'half', 4, .76), ('rest_whole', 'whole', 6, .76)):
        for shift in (-8, -6, -5, -4, -3, -2, 2, 3, 4, 5, 6, 8):
            y = row(home+shift)
            for a, b in spans:
                score, width = correlate(strip, name, y, max(x0, a), b, 1)
                peak = (score > threshold) & (score >= cv2.dilate(score[None], np.ones((1, 9), np.uint8))[0])
                for i in np.flatnonzero(peak):
                    left, right = max(x0, int(a))+int(i), max(x0, int(a))+int(i)+int(width[i])
                    if any(left-2 <= m['x'] <= right+2 for m in bars) or any(
                            right > n.x-.55*S and left < n.x+.55*S and abs(row(n.step)-y) < 1.35*S for n in notes) or any(
                            n.stem and left-1 <= n.stem_x <= right+1 and min(n.tip, row(n.step)) < y+S and max(n.tip, row(n.step)) > y-S for n in notes):
                        continue
                    if value in ('half', 'whole'):
                        if home+shift > 9 or home+shift < -1:
                            continue
                        side = -1 if value == 'half' else 1
                        on, off = int(y+side*.27*S), int(y-side*.27*S)
                        if strip.ink[on-2:on+3, left+3:right-3].mean() < .85 or strip.ink[off-1:off+2, left+3:right-3].mean() > .5 or not stands_alone(strip, on, left, right):
                            continue
                    elif printed(strip, name, left, y) < .4:
                        continue
                    found.append(dict(score=float(score[i]), kind=value, x=(left+right)/2, x0=left, x1=right, dots=0, side=1 if shift > 0 else -1, y=y))
    found.sort(key=lambda r: -r['score'])
    kept = []
    for r in found:
        if all(r['x1'] < o['x0'] or r['x0'] > o['x1'] or abs(r['y']-o['y']) > 2.4*S for o in kept):
            kept.append(r)
    return kept


def find_rests(strip, notes, bars, x0):
    x1 = strip.ink.shape[1]
    busy = np.zeros(x1, bool)
    for n in notes:
        busy[max(0, int(n.x-.7*S)):int(n.x+.7*S)] = True
        if n.stem:
            busy[max(0, n.stem_x-2):n.stem_x+3] = True
    found = []
    for name, value, step, threshold in (('rest_quarter', 'quarter', 4, .6), ('rest_8', '8', 4, .66), ('rest_16', '16', 4, .66),
                                         ('rest_32', '32', 4, .7), ('rest_half', 'half', 4, .74), ('rest_whole', 'whole', 6, .74)):
        score, width = correlate(strip, name, row(step), x0, None, 2)
        peak = (score > threshold) & (score >= cv2.dilate(score[None], np.ones((1, 9), np.uint8))[0])
        for i in np.flatnonzero(peak):
            a, b = x0+int(i), x0+int(i)+int(width[i])
            if busy[a:b].any() or any(a-2 <= m['x'] <= b+2 for m in bars):
                continue
            if name in ('rest_half', 'rest_whole'):
                y = int(row(step)-.27*S if name == 'rest_half' else row(step)+.27*S)
                inside = strip.ink[y-2:y+3, a+3:b-3].mean()
                other = int(row(step)+.27*S if name == 'rest_half' else row(step)-.27*S)
                if inside < .85 or strip.ink[other-1:other+2, a+3:b-3].mean() > .5 or not stands_alone(strip, y, a, b):
                    continue
            found.append(dict(score=float(score[i]), kind=value, x=(a+b)/2, x0=a, x1=b, dots=0))
    found.sort(key=lambda r: -r['score'])
    kept = []
    for r in found:
        if all(r['x1'] < o['x0'] or r['x0'] > o['x1'] for o in kept):
            kept.append(r)
    return sorted(kept, key=lambda r: r['x'])


# ---------------------------------------------------------------- music
def spell(step, clef):
    """Letter and octave of a staff step (0 is the bottom line)."""
    base = {'G': 4*7+4-2, 'F': 3*7+3-6, 'C': 4*7-clef['step']}[clef['sign']]
    index = base+step+7*clef.get('octave', 0)
    return LETTERS[index % 7], index//7


def dotted(value, dots):
    return value*(2-Fraction(1, 2**dots))


def group_chords(notes):
    groups = []
    for n in sorted(notes, key=lambda n: n.x):
        for g in reversed(groups[-3:]):
            same_stem = n.stem and g[0].stem == n.stem and abs(n.stem_x-g[0].stem_x) <= .35*S
            stacked = not n.stem and not g[0].stem and abs(n.x-g[0].x) < .5*S and n.kind == g[0].kind
            if same_stem or stacked:
                g.append(n)
                break
        else:
            groups.append([n])
    return groups


def choices(symbol):
    """Reading and its plausible alternatives with a cost: only what the evidence leaves open."""
    out = [(0., symbol['base'], symbol['dots'])]
    if symbol['rest']:
        if symbol['kind'] in ('8', '16'):
            out.append((1.2, VALUES['16' if symbol['kind'] == '8' else '8'], symbol['dots']))
        out.append((1.3, symbol['base'], 1-min(1, symbol['dots'])))
        return out
    if symbol['kind'] == 'black':
        now = symbol['flags']
        for k in (now-1, now+1):
            if 0 <= k <= 3:
                out.append((.8 if symbol['flag_margin'] < .15 else 1.5, VALUES[SHORT[k]], symbol['dots']))
    if symbol['kind'] == 'half' and symbol['stem'] is None:
        out.append((.8, VALUES['whole'], symbol['dots']))
    if symbol['kind'] == 'whole':
        out.append((1., VALUES['half'], symbol['dots']))
    out.append((1.1, symbol['base'], 1-min(1, symbol['dots'])))
    return out


def balance(symbols, target, edge=False):
    """Durations filling the bar. At most two alternative readings, and only a clearly cheapest one.

    A pickup or a final bar may be short on purpose, so it is never stretched to fit."""
    lists = [choices(s) for s in symbols]
    first = [o[0] for o in lists]
    total = sum((dotted(v, d) for _, v, d in first), Fraction())
    if total == target:
        return [dotted(v, d) for _, v, d in first], [], 'complete'
    if edge and total < target:
        return [dotted(v, d) for _, v, d in first], [], 'partial'
    results = []
    for size in (1, 2):
        for places in combinations(range(len(symbols)), size):
            def walk(i, cost, total, picked):
                if i == len(places):
                    if total == target:
                        results.append((cost, dict(picked)))
                    return
                p = places[i]
                base = dotted(*first[p][1:])
                for c, v, d in lists[p][1:]:
                    walk(i+1, cost+c, total-base+dotted(v, d), picked+[(p, dotted(v, d))])
            walk(0, 0., total, [])
        if results:
            break
    results.sort(key=lambda r: r[0])
    if results and (len(results) == 1 or results[1][0]-results[0][0] > .45):
        chosen = results[0][1]
        return [chosen.get(i, dotted(*first[i][1:])) for i in range(len(symbols))], sorted(chosen), 'deduced'
    return [dotted(v, d) for _, v, d in first], [], 'to_review'


def shares_staff(notes):
    return any(abs(p.x-q.x) < 1.25*S and p.stem and q.stem and p.stem != q.stem for p in notes for q in notes)


def open_staff(gray, staff, above, below, first, shared=False):
    strip = rectify(gray, staff, above, below)
    strip.shared = shared
    clef, fifths, meter, header = read_header(strip, first)
    left = header+int(.25*S)
    changes = find_clefs(strip, left)
    notes = [n for n in find_heads(strip, left, strip.ink.shape[1]) if not any(c['x']-.2*S < n.x < c['end']+.2*S for c in changes)]
    attach_stems(strip, notes)
    notes = [n for n in notes if n.stem or n.kind != 'black' and (n.kind == 'whole' or n.score > .8)]
    return dict(strip=strip, clef=clef, fifths=fifths, meter=meter, header=header, notes=notes, changes=changes)


def clef_evidence(gray, staves, most=4):
    """How clearly a clef opens the staves, 0 to 1. A page upside down shows the ends of its lines there instead."""
    picked = [staves[i] for i in sorted({round(k*(len(staves)-1)/max(1, most-1)) for k in range(most)})]
    scores = [read_header(rectify(gray, s, lambda x: np.full(np.shape(x), -1e9), lambda x: np.full(np.shape(x), 1e9)), False)[0]['score'] for s in picked]
    return float(np.median(scores)) if scores else 0.


def ledger_evidence(strip, note):
    """How well the short lines beside a head say that it hangs from this staff and not from its neighbour."""
    rows = ledger_rows(note.step)
    if not rows:
        return .2
    lit = []
    for y in rows:
        for side in (-1, 1):
            a, b = sorted((int(note.x+side*.66*S), int(note.x+side*.86*S)))
            area = strip.ink[max(0, int(y)-2):int(y)+3, max(0, a):b+1]
            lit.append(float(area.max(0).mean()) if area.size else 0.)
    return .6*(float(np.mean(lit))-.5)


def settle(upper, lower):
    """Two staves of one system share the space between them: a head seen from both sides belongs to one."""
    scale = np.hypot(*np.subtract(upper['strip'].to_image(S, TOP), upper['strip'].to_image(2*S, TOP)))
    here = [(n, upper['strip'].to_image(n.x, row(n.step))) for n in upper['notes'] if n.step < 1]
    there = [(n, lower['strip'].to_image(n.x, row(n.step))) for n in lower['notes'] if n.step > 7]
    lost = {id(upper): set(), id(lower): set()}
    for n, (x, y) in here:
        for m, (u, v) in there:
            if abs(x-u) < .7*scale and abs(y-v) < .7*scale:
                mine = n.score+ledger_evidence(upper['strip'], n)
                other = m.score+ledger_evidence(lower['strip'], m)
                lost[id(lower) if mine >= other else id(upper)].add(id(m if mine >= other else n))
    for side in (upper, lower):
        side['notes'] = [n for n in side['notes'] if id(n) not in lost[id(side)]]


def read_staff(opened):
    strip, header, notes = opened['strip'], opened['header'], opened['notes']
    left = header+int(.25*S)
    for n in notes:
        if n.kind == 'half' and not n.stem:
            n.kind = 'whole'
        elif n.kind == 'whole' and n.stem:
            n.kind = 'half'
    bars = find_bars(strip, notes, left)
    notes = [n for n in notes if all(abs(n.x-b['x']) > .35*S for b in bars)]
    notes = split_unisons(notes, bars)
    read_flags(strip, notes)
    rests = find_rests(strip, notes, bars, left)
    edges = [left]+[b['x'] for b in bars]+[strip.ink.shape[1]]
    double = [(a, b) for a, b in zip(edges, edges[1:]) if shares_staff([n for n in notes if a < n.x < b])]
    if double:
        rests += voice_rests(strip, notes, bars, left, double)
    bare = without_lines(strip)
    attach_dots(notes, rests, small_dots(bare), [b[k] for b in bars for k in ('x', 'end')])
    attach_accidentals(strip, notes, header, bars)
    rests = [r for r in rests if not any(c['x']-2 < r['x'] < c['end']+2 for c in opened['changes'])]
    return dict(opened, notes=notes, rests=rests, bars=bars, bare=bare)


def to_symbols(read):
    items = []
    for g in group_chords(read['notes']):
        lead = g[0]
        base = VALUES[SHORT[lead.flags]] if lead.kind == 'black' else VALUES[lead.kind]
        items.append(dict(x=float(np.mean([n.x for n in g])), rest=False, kind=lead.kind, flags=lead.flags, stem=lead.stem,
                          flag_margin=lead.flag_margin, base=base, dots=max(n.dots for n in g), notes=sorted(g, key=lambda n: n.step)))
    for r in read['rests']:
        items.append(dict(x=r['x'], rest=True, kind=r['kind'], base=VALUES[r['kind']], dots=r['dots'], stem=None, flags=0, flag_margin=1., side=r.get('side', 0)))
    return sorted(items, key=lambda i: i['x'])


def read_voices(items, target, edge):
    """Two voices on one staff: stems up and stems down each fill the bar, and notes printed together start together."""
    lines, loose = {1: [], 2: []}, []
    for i in items:
        if i['rest']:
            (lines[1 if i['side'] > 0 else 2] if i['side'] else loose).append(i)
        elif i['stem']:
            lines[1 if i['stem'] == 'up' else 2].append(i)
        else:
            other = next((o for o in items if o is not i and not o['rest'] and abs(o['x']-i['x']) < 1.25*S), None)
            above = other is None or i['notes'][0].step > other['notes'][0].step
            if other is None:
                loose.append(i)
            else:
                lines[1 if above else 2].append(i)
    def plain(row_items):
        return sum((dotted(i['base'], i['dots']) for i in row_items), Fraction())
    best = None
    # A sign without a side may belong to either voice, or to both when it is printed once in the middle.
    for owners in product(((1,), (2,), (1, 2)), repeat=min(3, len(loose))):
        rows = {v: sorted(lines[v]+[i for i, own in zip(loose, owners) if v in own], key=lambda i: i['x']) for v in (1, 2)}
        timed, states = [], []
        # The same short total read twice, independently, is a short bar and not two mistakes.
        short = plain(rows[1]) == plain(rows[2]) < target
        for v, row_items in rows.items():
            durations, changed, state = balance(row_items, target, edge or short) if row_items else ([], [], 'to_review')
            t = Fraction()
            for index, (item, duration) in enumerate(zip(row_items, durations)):
                timed.append((t, item, duration, index in changed, v))
                t += duration
            states.append((state, t))
        broken = 0
        for p in timed:
            for q in timed:
                if p[4] == 1 and q[4] == 2:
                    gap = q[1]['x']-p[1]['x']
                    broken += abs(gap) < .8*S and p[0] != q[0] or gap > 1.8*S and q[0] <= p[0] or gap < -1.8*S and q[0] >= p[0]
        same = states[0][1] == states[1][1]
        cost = (broken+3*(not same)+2*sum(s == 'to_review' for s, _ in states), sum(len(o) for o in owners))
        if best is None or cost < best[0]:
            names = [s for s, _ in states]
            status = 'to_review' if broken or not same or 'to_review' in names else 'deduced' if 'deduced' in names else names[0] if names[0] == names[1] else 'to_review'
            best = (cost, timed, status)
    return best[1], best[2]


def read_measures(read, meter, opening=True, closing=True):
    """Split one staff at its bar lines and check each bar against the meter."""
    clef, fifths = read['clef'], read['fifths']
    signature = dict.fromkeys(SHARPS[:fifths], 1) if fifths > 0 else dict.fromkeys(FLATS[:-fifths], -1)
    target = Fraction(4*meter[0], meter[1])
    items = to_symbols(read)
    edges = [-1]+[b['x'] for b in read['bars']]+[10**9]
    out = []
    spans = [(a, b, [i for i in items if a < i['x'] < b]) for a, b in zip(edges, edges[1:])]
    spans = [s for s in spans if s[2]]
    raw = [sum((dotted(i['base'], i['dots']) for i in inside if i['stem'] != 'down' or not any(two_voices(i, o) for o in inside)), Fraction())
           for _, _, inside in spans]
    heavy = {q['x'] for q in read['bars'] if q.get('heavy')}
    held = {}                             # alterations of the previous bar, by staff step, with the last head that sounds them
    for number, (a, b, inside) in enumerate(spans):
        shared = any(0 <= k < len(spans)-1 and raw[k]+raw[k+1] == target for k in (number-1, number))
        edge = number == 0 and opening or number == len(spans)-1 and closing or b in heavy or a in heavy or shared
        voices = any(two_voices(p, q) for p, q in combinations(inside, 2))
        if voices:
            timed, status = read_voices(inside, target, edge)
        elif len(inside) == 1 and inside[0]['rest'] and inside[0]['kind'] == 'whole':
            timed, status = [(Fraction(), inside[0], target, False, 1)], 'complete'
        else:
            durations, changed, status = balance(inside, target, edge)
            timed, t = [], Fraction()
            for index, (item, duration) in enumerate(zip(inside, durations)):
                timed.append((t, item, duration, index in changed, 1))
                t += duration
        accidentals, events, sounding = {}, [], {}
        for start, item, duration, deduced, voice in sorted(timed, key=lambda e: (e[1]['x'], e[4])):
            pitches = []
            for n in item.get('notes', ()):
                here = next((c for c in reversed(read['changes']) if c['x'] < n.x), clef)
                letter, octave = spell(n.step, here)
                alter = accidentals.get((letter, octave), signature.get(letter, 0))
                if n.alter is not None:
                    alter = accidentals[letter, octave] = n.alter
                elif start == 0 and (letter, octave) not in accidentals and (letter, octave) in held and tied(read['bare'], held[letter, octave][0], n):
                    alter = held[letter, octave][1]          # a tie carries its accidental over the bar line
                sounding[letter, octave] = (n, alter)
                pitches.append(dict(step=letter, octave=octave, alter=alter, written=n.alter is not None))
            x, y = read['strip'].to_image(item['x'], row(item['notes'][0].step) if item.get('notes') else row(4))
            events.append(dict(start=start, duration=duration, pitches=pitches, x=round(x, 1), y=round(y, 1), deduced=deduced, voice=voice))
        held = sounding
        events.sort(key=lambda e: e['voice'])
        t = max((e['start']+e['duration'] for e in events), default=Fraction())
        begin, finish = max(a, read['header'] if number == 0 else a), min(b, read['strip'].ink.shape[1]-1)
        corners = [read['strip'].to_image(x, y) for x, y in ((begin, TOP-1.5*S), (finish, TOP-1.5*S), (finish, TOP+5.5*S), (begin, TOP+5.5*S))]
        out.append(dict(events=events, total=t, status=status, voices=voices, corners=[[round(x, 1), round(y, 1)] for x, y in corners]))
    return out


def linked_left(page, a, b):
    """A vertical line from the last line of one staff to the first of the next, at their left end. It may lean."""
    x = min(max(a.x_start, b.x_start), min(a.x_end, b.x_end))
    top, bottom = int(a.top_at(x)+4*a.spacing), int(b.top_at(x))
    if abs(a.x_start-b.x_start) >= 3*a.spacing or not 0 < bottom-top < 14*a.spacing:
        return False
    left = max(0, int(x-1.4*a.spacing))
    band = 255-cv2.blur(page[top:bottom, left:int(x+1.4*a.spacing)], (1, 5)).astype(np.float32)
    if not band.size:
        return False
    band -= np.median(band)
    solid = cv2.dilate((band > max(28, .4*band.max())).astype(np.uint8), np.ones((1, 3), np.uint8))
    height = max(1, solid.shape[0]-1)
    return any(np.mean([np.roll(solid[y], -int(round(lean*(y/height-.5)))) for y in range(solid.shape[0])], 0).max() > .93
               for lean in (0, -4, -2, 2, 4))


def group_systems(page, staves):
    """Staves joined by a vertical line at their left end sound together (piano, ensemble)."""
    if not staves:
        return []
    links = [linked_left(page, a, b) for a, b in zip(staves, staves[1:])]
    # One missed link must not shuffle the parts: a regular layout wins when no link contradicts it.
    for size in (2, 3, 4):
        if len(staves) % size == 0:
            inside = [k for i, k in enumerate(links) if (i+1) % size]
            if sum(inside)*2 >= len(inside) and not any(k for i, k in enumerate(links) if not (i+1) % size):
                return [list(range(i, i+size)) for i in range(0, len(staves), size)]
    groups = [[0]]
    for i, joined in enumerate(links, 1):
        groups[-1].append(i) if joined else groups.append([i])
    if len({len(g) for g in groups}) > 1:
        return [[i] for i in range(len(staves))]
    return groups


def read_page(gray, staves, systems=None, done=lambda share: None):
    """Read every staff. `systems` groups staff indices that sound together; `done` hears the share already read."""
    systems = systems or group_systems(gray, staves)
    together = {(i, i+1) for system in systems for i in system if i+1 in system}

    def between(i, below):
        """Halfway to the neighbouring staff, following both curves. Joined staves look up to each other's first line."""
        if i < 0 or i >= len(staves)-1:
            return lambda x: np.full(np.shape(x), -1e9 if i < 0 else 1e9)
        a, b = staves[i], staves[i+1]
        if (i, i+1) in together:
            return (lambda x: b.top_at(x)-.6*b.spacing) if below else (lambda x: a.top_at(x)+4.6*a.spacing)
        return lambda x: (a.top_at(x)+4*a.spacing+b.top_at(x))/2
    lines, meter = {}, None
    tasks = [(number, place, index) for number, system in enumerate(systems) for place, index in enumerate(system)]
    # Thousands of tiny correlations: threads were measured three times slower, one after the other is best.
    opened, steps = {}, max(1, 2*len(tasks))
    for number, _, index in tasks:
        opened[index] = open_staff(gray, staves[index], between(index-1, False), between(index, True), number == 0,
                                   any(index in pair for pair in together))
        done(len(opened)/steps)
    for i, j in sorted(together):
        settle(opened[i], opened[j])
    reads = []
    for _, _, index in tasks:
        reads.append(read_staff(opened[index]))
        done((len(tasks)+len(reads))/steps)
    for (number, place, index), read in zip(tasks, reads):
        meter = meter or read['meter']
        lines.setdefault(place, []).append((index, read))
    # The key of a part rarely changes between lines: a lone dissenting line is a misreading, not a modulation.
    for rows in lines.values():
        keys = [read['fifths'] for _, read in rows]
        common = max(set(keys), key=lambda k: (keys.count(k), -abs(k)))
        if keys.count(common)*2 > len(keys) or len(keys) == 2 and abs(keys[0]-keys[1]) == 1 and keys[0]*keys[1] >= 0:
            for _, read in rows:
                read['key_read'], read['fifths'] = read['fifths'], common
    known = meter or (4, 4)
    parts = []
    for place in sorted(lines):
        measures, headers = [], []
        for number, (index, read) in enumerate(lines[place]):
            headers.append(dict(staff=index, clef={k: v for k, v in read['clef'].items() if k in ('sign', 'step', 'octave', 'assumed')}, fifths=read['fifths']))
            measures.extend(dict(m, staff=index) for m in read_measures(read, known, number == 0, number == len(lines[place])-1))
        parts.append(dict(headers=headers, measures=measures))
    return dict(meter=known, meter_read=meter is not None, parts=parts, systems=systems)
