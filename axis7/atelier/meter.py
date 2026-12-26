"""How much of an analysis is done, measured on the work itself: pictures looked at, layers computed, staves read.

A plan lists the steps and what each one usually costs. The percentage only moves when real work is finished: nothing here
runs on a clock. The costs only make the bar move evenly, a wrong one never makes it lie about what is left to do.
"""
import contextlib
import sys
import threading
from contextvars import ContextVar


class Meter:
    def __init__(self, plan, emit=None):
        self.plan, self.emit = [(k, max(.01, w)) for k, w in plan], emit
        self.total = sum(w for _, w in self.plan) or 1.
        self.base = self.width = self.percent = 0.

    def start(self, key):
        """`key` begins: everything written before it in the plan is over."""
        done = 0.
        for name, weight in self.plan:
            if name == key:
                self.base, self.width = done, weight
                self.at(0)
                return
            done += weight

    def at(self, share):
        now = 100*(self.base+self.width*min(1., max(0., share)))/self.total
        if now > self.percent:                   # never backwards; 100 belongs to the finished result
            self.percent = min(99., now)
            if self.emit:
                self.emit(self.percent)

    @contextlib.contextmanager
    def layers(self, model, calls=1, part=(0., 1.)):
        """Moves with every layer a network computes. calls: how many times the network will run."""
        leaves = [m for m in model.modules() if next(m.children(), None) is None]
        total, seen = max(1, len(leaves)*calls), [0]

        def tick(*_):
            seen[0] += 1
            self.at(part[0]+(part[1]-part[0])*seen[0]/total)
        hooks = [m.register_forward_hook(tick) for m in leaves]
        try:
            yield
        finally:
            for hook in hooks:
                hook.remove()


    @contextlib.contextmanager
    def modules(self, expected, part=(0., 1.)):
        """Moves with the Python files being loaded. expected: how many this library usually brings in."""
        over, first = threading.Event(), len(sys.modules)

        def follow():
            while not over.wait(.12):
                self.at(part[0]+(part[1]-part[0])*min(1., (len(sys.modules)-first)/expected))
        threading.Thread(target=follow, daemon=True).start()
        try:
            yield
        finally:
            over.set()


_now = ContextVar('declic-meter', default=Meter([]))


def current():
    return _now.get()


@contextlib.contextmanager
def use(meter):
    token = _now.set(meter)
    try:
        yield meter
    finally:
        _now.reset(token)
