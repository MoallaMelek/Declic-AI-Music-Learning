"""Where an analysis answered in one request (rhythm, playing together) stands. In memory, a number and nothing else."""
import re
import threading
import time
from contextlib import contextmanager

from . import meter

_running, _lock = {}, threading.Lock()
TOKEN = re.compile(r'[a-f0-9]{32}')          # drawn by the page: it names a wait, it opens nothing


@contextmanager
def follow(token, plan):
    if not token or not TOKEN.fullmatch(token):
        with meter.use(meter.Meter(plan)):
            yield
        return
    with _lock:
        for old in [k for k, (_, at) in _running.items() if time.monotonic()-at > 900]:
            _running.pop(old)
        full = len(_running) >= 200 or token in _running
        if not full:
            _running[token] = (0., time.monotonic())

    def emit(percent):
        if not full:
            _running[token] = (percent, time.monotonic())
    try:
        with meter.use(meter.Meter(plan, emit)):
            yield
    finally:
        if not full:
            with _lock:
                _running.pop(token, None)


def percent(token):
    got = _running.get(token)
    return round(got[0], 1) if got else None
