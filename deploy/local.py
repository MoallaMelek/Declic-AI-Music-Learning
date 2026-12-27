"""DÉCLIC on this computer only, without Internet. Same version, same profile and same progress as online.

`--labo` opens the research laboratory instead: a separate address, a separate copy of the data. The server listens on
the loopback interface and refuses any other host name (axis7/local_guard.py), so nobody else can reach it.
"""
import argparse
import os
from pathlib import Path
import site
import socket
import sys
import threading
import time
import webbrowser

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
if not (ROOT.parent/'python/python.exe').is_file():      # DeclicProject brings its own Python and needs nothing else
    sys.path.append(site.getusersitepackages())
PORT = {False: 8790, True: 8791}


class Quiet:
    """The few things `online.bring_profile` and `online.complete_runtime` need."""
    def __init__(self, folder):
        self.folder = folder

    def note(self, text):
        print(text, flush=True)

    def update(self, **_):
        pass


def answers(port):
    import httpx
    try:
        return httpx.get(f'http://127.0.0.1:{port}/api/health', timeout=3, trust_env=False).json().get('status') == 'ok'
    except (httpx.HTTPError, ValueError):
        return False


def main():
    p = argparse.ArgumentParser()
    p.add_argument('--online', type=Path, default=Path('en-ligne'), help='folder of the online run: its data is shared')
    p.add_argument('--labo', action='store_true')
    p.add_argument('--labo-folder', type=Path, default=Path('laboratoire'))
    p.add_argument('--runtime-source', type=Path)
    p.add_argument('--port', type=int)
    p.add_argument('--no-browser', action='store_true')
    p.add_argument('--oublier-code', metavar='PRENOM', help='forgotten personal code: remove it, on this computer only')
    a = p.parse_args()
    port = a.port or PORT[a.labo]
    address = f'http://127.0.0.1:{port}/'
    if answers(port) and not a.oublier_code:
        print('DÉCLIC est déjà ouvert :', address)
        a.no_browser or webbrowser.open(address)
        return
    from deploy import online
    home, data = a.online.resolve(), a.online.resolve()/'donnees'
    home.mkdir(parents=True, exist_ok=True)
    online.complete_runtime(Quiet(home), a.runtime_source.resolve() if a.runtime_source else None)
    online.bring_profile(Quiet(home), data)
    if a.labo:
        # The laboratory never writes in the learner's progress: it works on its own copy.
        import sqlite3
        shared, data = data, a.labo_folder.resolve()/'donnees'
        data.mkdir(parents=True, exist_ok=True)
        if (shared/'learning.sqlite').is_file() and not (data/'learning.sqlite').is_file():
            source, copy = sqlite3.connect((shared/'learning.sqlite').as_uri()+'?mode=ro', uri=True), sqlite3.connect(data/'learning.sqlite')
            source.backup(copy)
            copy.close()
            source.close()
    data.mkdir(parents=True, exist_ok=True)
    os.environ.update(DECLIC_SURFACE='labo' if a.labo else 'app', DECLIC_LEARNING_DB=str(data/'learning.sqlite'), DECLIC_EVENTS_DB=str(data/'events.sqlite'),
                      DECLIC_OMR_ROOT=str(ROOT/'runtime/producers/omr-original'), DO_NOT_TRACK='1', HF_HUB_OFFLINE='1', OMP_NUM_THREADS='2', MKL_NUM_THREADS='2',
                      OPENBLAS_NUM_THREADS='1')
    os.environ.pop('DECLIC_ALLOWED_HOSTS', None)
    os.chdir(ROOT)
    if a.oublier_code:
        from axis7 import identity
        print(identity.reset(a.oublier_code))
        return
    import uvicorn
    from axis7 import simulated
    from axis7.server import app
    if not a.labo and (data/'learning.sqlite').is_file() and simulated.pending():
        online.save_copy(data, home/'sauvegardes')          # the progress as it was, before anything is added next to it
    added = simulated.safely()
    if added:
        print('Profils ajoutés :', ', '.join(added), flush=True)
    server = uvicorn.Server(uvicorn.Config(app, access_log=False, server_header=False, log_level='warning', limit_concurrency=64, timeout_graceful_shutdown=4))

    def ready():
        for _ in range(240):
            if server.started:
                print(f'\n  {"Laboratoire DÉCLIC" if a.labo else "DÉCLIC"} est ouvert : {address}\n  Laisse cette fenêtre ouverte. Ferme-la pour arrêter.\n', flush=True)
                a.no_browser or webbrowser.open(address)
                return
            time.sleep(.5)
    threading.Thread(target=ready, daemon=True).start()
    with socket.socket() as sock:
        sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE if os.name == 'nt' else socket.SO_REUSEADDR, 1)
        sock.bind(('127.0.0.1', port))
        server.run(sockets=[sock])


if __name__ == '__main__':
    main()
