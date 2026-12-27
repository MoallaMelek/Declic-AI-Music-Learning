"""Publish the isolated jury application over HTTPS at no cost, or serve it locally. Run from a release only.

This supervisor owns the loopback port and a cloudflared quick tunnel. The application runs in its own process
(app_host.py), so a crash or an update keeps the public address and the open sessions. A control folder accepts
three names only: `arreter` closes everything, `revoquer` closes all sessions and issues a new code,
`redemarrer` reloads the application from the current release. Exit codes: 0 stopped on purpose, 1 failure.
"""
import argparse
import ctypes
import hashlib
import json
import os
from pathlib import Path
import re
import secrets
import shutil
import site
import socket
import subprocess
import sys
import threading
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
if not (ROOT.parent/'python/python.exe').is_file():      # DeclicProject brings its own Python and needs nothing else
    sys.path.append(site.getusersitepackages())
CLOUDFLARED = '6957105acaf646bd45a85f651057bde93738a7124dc41d6324f8abfe530a7264'  # official 2026.12.2, windows-amd64
HOSTNAME = re.compile(r'https://([a-z0-9-]+(?:-[a-z0-9]+)+\.trycloudflare\.com)')


class Run:
    def __init__(self, folder, hours):
        self.folder, self.control = folder, folder/'commandes'
        self.control.mkdir(parents=True, exist_ok=True)
        for f in self.control.iterdir():
            f.unlink()
        self.until = time.monotonic()+hours*3600
        self.state = dict(etat='démarrage', pid=os.getpid(), demarre=time.strftime('%Y-%m-%d %H:%M:%S'), tunnels=0)
        self.lock, self.pipe = threading.Lock(), threading.Lock()
        self.app, self.sessions, self.host, self.wanted = None, {}, None, None

    def note(self, text):
        """Operational events only: never a code, a cookie, a profile name or a visitor address."""
        line = time.strftime('%Y-%m-%d %H:%M:%S ')+text
        print(line, flush=True)
        with self.lock, (self.folder/'journal.log').open('a', encoding='utf8') as f:
            f.write(line+'\n')

    def update(self, **values):
        with self.lock:
            self.state.update(values, mis_a_jour=time.strftime('%Y-%m-%d %H:%M:%S'))
            temporary = self.folder/'statut.tmp'
            temporary.write_text(json.dumps(self.state, ensure_ascii=False, indent=1), encoding='utf8')
            for _ in range(5):
                try:
                    os.replace(temporary, self.folder/'statut.json')
                    break
                except PermissionError:
                    time.sleep(.1)

    def order(self, **message):
        """Send one instruction to the application process, if it is there."""
        with self.pipe:
            try:
                self.app.stdin.write(json.dumps(message)+'\n')
                self.app.stdin.flush()
            except (AttributeError, OSError, ValueError):
                pass

    def access(self, address, code):
        """The one file that holds the code. It stays on this computer, in the owner's own folder."""
        (self.folder/'ACCES-PRIVE.txt').write_text(
            f'DÉCLIC · accès en ligne\n\nAdresse : {address}\nCode    : {code}\n\n'
            'Ne publie pas ce fichier. Le code change à chaque nouveau lancement.\n', encoding='utf-8-sig')


def complete_runtime(run, source):
    """First start only: bring the unversioned resources from the verified stage, natively on this disk."""
    target, copied = ROOT/'runtime', 0
    marker = target/'complet.json'
    if marker.is_file() or not source or not source.is_dir():
        return
    run.note('Première ouverture : préparation des ressources locales')
    run.update(etat='préparation des ressources')
    for folder, folders, files in os.walk(source):
        folders[:] = [d for d in folders if d not in ('__pycache__', 'numba-cache')]
        place = target/Path(folder).relative_to(source)
        place.mkdir(parents=True, exist_ok=True)
        for name in files:
            if name.lower().endswith(('.sqlite', '.sqlite3', '.db')):
                continue
            a, b = Path(folder)/name, place/name
            if not b.is_file() or b.stat().st_size != a.stat().st_size:
                temporary = b.with_name(b.name+'.part')
                shutil.copyfile(a, temporary)
                os.replace(temporary, b)
                copied += 1
    marker.write_text(json.dumps(dict(copies=copied, date=time.strftime('%Y-%m-%d %H:%M:%S'))), encoding='utf8')
    run.note(f'{copied} ressources préparées')


def bring_profile(run, data):
    """Copy the owner's own profile once. The original database is opened read-only and never written."""
    settings = run.folder/'reglages.json'
    source = json.loads(settings.read_text(encoding='utf8')).get('profil') if settings.is_file() else None
    marker = data/'origine.json'
    if not source or marker.is_file():
        return
    import sqlite3
    data.mkdir(parents=True, exist_ok=True)
    for leftover in ('learning.sqlite', 'learning.sqlite-wal', 'learning.sqlite-shm', 'learning.sqlite-journal'):
        (data/leftover).unlink(missing_ok=True)
    origin = sqlite3.connect(Path(source).resolve().as_uri()+'?mode=ro', uri=True)
    copy = sqlite3.connect(data/'learning.sqlite')
    try:
        origin.backup(copy)
        kept = [r[0] for r in copy.execute('SELECT id FROM learners')]
        answers = copy.execute('SELECT COUNT(*) FROM items WHERE answered_at IS NOT NULL').fetchone()[0]
    finally:
        copy.close()
        origin.close()
    marker.write_text(json.dumps(dict(profils=kept, date=time.strftime('%Y-%m-%d %H:%M:%S'))), encoding='utf8')
    run.note(f'{len(kept)} profil copié, {answers} réponses. Base d’origine ouverte en lecture seule.')


def save_copy(data, folder, keep=8):
    """One consistent copy of the progress database, taken while it is in use. Skipped when nothing changed."""
    import sqlite3
    source = data/'learning.sqlite'
    if not source.is_file():
        return None
    folder.mkdir(parents=True, exist_ok=True)
    old = sorted(folder.glob('progres-*.sqlite'))
    changed = max(p.stat().st_mtime for p in (source, data/'learning.sqlite-wal') if p.is_file())
    if old and old[-1].stat().st_mtime >= changed:
        return None
    target, part = folder/time.strftime('progres-%Y-%m-%d-%Hh%M%S.sqlite'), folder/'en-cours.tmp'
    part.unlink(missing_ok=True)
    origin, copy = sqlite3.connect(source.resolve().as_uri()+'?mode=ro', uri=True), sqlite3.connect(part)
    try:
        origin.backup(copy)
        sound = copy.execute('PRAGMA quick_check').fetchone()[0] == 'ok'
    finally:
        copy.close()
        origin.close()
    if not sound:
        part.unlink(missing_ok=True)
        raise ValueError('copie illisible')
    os.replace(part, target)
    for extra in sorted(folder.glob('progres-*.sqlite'))[:-keep]:
        extra.unlink(missing_ok=True)
    return target


def guard_progress(run, data, stop, every=3*3600):
    """Copies at start and every three hours: a mistake or a crash never costs more than an afternoon."""
    pause = 60
    while not stop.wait(pause):
        pause = every
        try:
            made = save_copy(data, run.folder/'sauvegardes')
            if made:
                run.note(f'Progrès sauvegardés : {made.name}')
        except Exception as exc:
            run.note(f'Sauvegarde des progrès impossible ({type(exc).__name__}). Nouvel essai plus tard.')


def quiet_environment():
    """cloudflared must ignore any personal tunnel configuration found on this computer."""
    env = {k: v for k, v in os.environ.items() if not k.upper().startswith(('TUNNEL_', 'JURY_', 'DECLIC_', 'CLOUDFLARE'))}
    env['NO_AUTOUPDATE'] = 'true'
    return env


def tie_to_this_process(proc):
    """Closing the console must also close the tunnel, or it would keep pointing at a freed local port."""
    if os.name != 'nt':
        return True
    from ctypes import wintypes

    class Basic(ctypes.Structure):
        _fields_ = [('a', ctypes.c_int64), ('b', ctypes.c_int64), ('LimitFlags', wintypes.DWORD), ('c', ctypes.c_size_t),
                    ('d', ctypes.c_size_t), ('e', wintypes.DWORD), ('f', ctypes.c_size_t), ('g', wintypes.DWORD), ('h', wintypes.DWORD)]

    class Extended(ctypes.Structure):
        _fields_ = [('basic', Basic), ('io', ctypes.c_uint64*6), ('w', ctypes.c_size_t), ('x', ctypes.c_size_t),
                    ('y', ctypes.c_size_t), ('z', ctypes.c_size_t)]
    k = ctypes.WinDLL('kernel32', use_last_error=True)
    k.CreateJobObjectW.restype = wintypes.HANDLE
    k.CreateJobObjectW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR]
    k.SetInformationJobObject.argtypes = [wintypes.HANDLE, ctypes.c_int, ctypes.c_void_p, wintypes.DWORD]
    k.AssignProcessToJobObject.argtypes = [wintypes.HANDLE, wintypes.HANDLE]
    job = k.CreateJobObjectW(None, None)
    limits = Extended()
    limits.basic.LimitFlags = 0x2000 | 0x100  # kill on job close, and no single process may exhaust the computer
    limits.w = 8*1024**3
    proc.job = job                            # the handle lives as long as this process
    ready = job and k.SetInformationJobObject(job, 9, ctypes.byref(limits), ctypes.sizeof(limits))
    if job and not ready:                     # an old Windows may refuse the memory ceiling: closing together matters more
        limits.basic.LimitFlags = 0x2000
        ready = k.SetInformationJobObject(job, 9, ctypes.byref(limits), ctypes.sizeof(limits))
    return bool(ready and k.AssignProcessToJobObject(job, int(proc._handle)))


def tunnel(run, binary, port, stop):
    """Keep one quick tunnel alive. Only a new tunnel means a new public name."""
    empty = run.folder/'cloudflared.yml'
    empty.write_text('{}\n', encoding='utf8')
    wait = 3
    while not stop.is_set():
        proc = subprocess.Popen([str(binary), 'tunnel', '--no-autoupdate', '--config', str(empty), '--url', f'http://127.0.0.1:{port}'],
                                stdout=subprocess.PIPE, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL, text=True,
                                encoding='utf8', errors='replace', env=quiet_environment(),
                                creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        if not tie_to_this_process(proc):
            proc.kill()
            run.note('Le tunnel ne peut pas être lié à cette fenêtre. Publication refusée.')
            run.update(etat='tunnel refusé')
            return
        run.cloudflared = proc
        host, started, lost = None, time.monotonic(), 0
        for line in proc.stdout:
            match = HOSTNAME.search(line)
            if match and match[1] != 'api.trycloudflare.com' and not host:
                host = match[1]
                run.host = host
                run.order(host=host)
            if 'Registered tunnel connection' in line and host and run.state.get('adresse') != 'https://'+host:
                run.update(etat='en ligne', adresse='https://'+host, tunnels=run.state['tunnels']+1)
                run.access('https://'+host, run.code)
                run.note('Tunnel établi : https://'+host)
            if ' ERR ' in line or 'failed to request quick Tunnel' in line:
                run.note('cloudflared : '+re.sub(r'\d+\.\d+\.\d+\.\d+', '[ip]', line.strip())[:240])
            lost += 'Tunnel not found' in line
            if lost == 2:
                # After a long network cut the provider forgets a free tunnel: insisting never brings the name back.
                run.note('Tunnel oublié par le fournisseur après une coupure réseau, création d’un nouveau')
                proc.terminate()
        proc.wait()
        if stop.is_set():
            break
        wait = 3 if time.monotonic()-started > 120 else min(60, wait*2)
        run.update(etat='tunnel interrompu', adresse=None)
        run.note(f'Tunnel fermé, nouvelle tentative dans {wait} s')
        stop.wait(wait)


def application(run, port, data, keep, stop):
    """Start the application, follow its events, and start it again if it falls."""
    failures = 0
    while not stop.is_set():
        run.ready.clear()
        errors = (run.folder/'application.log').open('a', encoding='utf8')
        proc = subprocess.Popen([sys.executable, '-I', '-B', '-X', 'utf8', str(ROOT/'deploy/app_host.py')], cwd=ROOT, stdin=subprocess.PIPE,
                                stdout=subprocess.PIPE, stderr=errors, text=True, encoding='utf8', errors='replace',
                                creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        if not tie_to_this_process(proc):
            proc.kill()
            run.note('L’application ne peut pas être liée à cette fenêtre.')
            break
        run.app, began = proc, time.monotonic()
        run.order(port=port, host=run.host or f'127.0.0.1:{port}', code=run.code, data=str(data), keep=keep, sessions=run.sessions)
        for line in proc.stdout:
            try:
                event = json.loads(line)
            except ValueError:
                continue
            if event.get('event') == 'ready':
                revision = json.loads((ROOT/'release.json').read_text(encoding='utf8'))['revision'][:12]
                run.update(version=revision, application='prête')
                run.note(f'Application prête en {time.monotonic()-began:.1f} s, version {revision}')
                if run.host:
                    run.order(host=run.host)
                run.generation += 1
                run.ready.set()
            elif event.get('event') == 'sessions':
                run.sessions = event['sessions']
                run.update(sessions=len(run.sessions), codes_refuses=event['refused'])
            elif event.get('event') == 'incomplete':
                run.note('Ressources incomplètes : '+json.dumps(event['detail'], ensure_ascii=False)[:600])
        proc.wait()
        errors.close()
        run.ready.clear()
        run.update(application='arrêtée')
        if stop.is_set():
            break
        if run.wanted == 'redemarrer':
            run.wanted, failures = None, 0
            continue
        failures = 1 if time.monotonic()-began > 300 else failures+1
        run.note(f'Application interrompue, code {proc.returncode}. Relance {failures}.')
        if failures >= 6:
            run.exit = 1
            stop.set()
            break
        stop.wait(min(30, 2**failures))


def close(proc, seconds=8):
    if proc and proc.poll() is None:
        try:
            proc.wait(seconds)
        except subprocess.TimeoutExpired:
            proc.kill()


def obey(run, stop):
    from deploy.jury_session import new_code
    while not stop.wait(1):
        names = {f.name for f in run.control.iterdir()}
        if 'revoquer' in names:
            (run.control/'revoquer').unlink(missing_ok=True)
            run.code, run.sessions = new_code(), {}
            run.order(revoke=run.code)
            run.access(run.state.get('adresse') or '', run.code)
            run.update(revoque=time.strftime('%Y-%m-%d %H:%M:%S'))
            run.note('Sessions fermées, nouveau code écrit dans ACCES-PRIVE.txt')
        if 'arreter' in names or time.monotonic() > run.until:
            run.exit = 0
            stop.set()
        elif 'redemarrer' in names:
            (run.control/'redemarrer').unlink(missing_ok=True)
            run.note('Mise à jour demandée')
            run.wanted = 'redemarrer'
            run.order(stop=True)
            threading.Thread(target=close, args=(run.app,), daemon=True).start()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--local', action='store_true', help='loopback only, no tunnel')
    parser.add_argument('--resume', action='store_true', help='keep the code of the previous run')
    parser.add_argument('--fresh', action='store_true', help='forget what was recorded online and copy the profile again')
    parser.add_argument('--hours', type=float, default=240)
    parser.add_argument('--folder', type=Path, required=True)
    parser.add_argument('--cloudflared', type=Path)
    parser.add_argument('--runtime-source', type=Path, help='verified stage/runtime used to complete the first start')
    parser.add_argument('--probe', type=Path, help='short WAV of solo piano for the self-check')
    args = parser.parse_args()
    if (ROOT/'.git').exists() or not (ROOT/'release.json').is_file():
        raise SystemExit('Lance une version préparée par deploy/release.py, jamais le dépôt.')
    folder = args.folder.resolve()
    if folder.is_relative_to(ROOT) or ROOT.is_relative_to(folder):
        raise SystemExit('Le dossier de suivi doit être séparé de l’application.')
    folder.mkdir(parents=True, exist_ok=True)
    guard = socket.socket()
    try:
        guard.bind(('127.0.0.1', 8743 if args.local else 8744))    # one instance of each kind
    except OSError:
        raise SystemExit('DÉCLIC est déjà en ligne : son adresse est dans l’autre fenêtre. Ferme-la avant de recommencer.')
    if not args.local:
        with args.cloudflared.open('rb') as f:
            if hashlib.file_digest(f, 'sha256').hexdigest() != CLOUDFLARED:
                raise SystemExit('cloudflared différent de la version officielle vérifiée.')
    for name in ('cloudflared', 'probe', 'runtime_source'):
        if getattr(args, name):
            setattr(args, name, getattr(args, name).resolve())
    os.chdir(ROOT)
    run = Run(folder, args.hours)
    run.exit, run.ready, run.generation = 1, threading.Event(), 0
    data, saved = folder/'donnees', folder/'reprise.json'
    from deploy.jury_session import new_code
    run.code = json.loads(saved.read_text(encoding='utf8'))['code'] if args.resume and saved.is_file() else new_code()
    if args.fresh:
        shutil.rmtree(data, ignore_errors=True)
    bring_profile(run, data)
    if (data/'learning.sqlite').is_file() and not args.resume:
        shutil.copyfile(data/'learning.sqlite', data/'learning-avant-lancement.sqlite')
    saved.write_text(json.dumps({'code': run.code}), encoding='utf8')
    marker = data/'origine.json'
    keep = json.loads(marker.read_text(encoding='utf8'))['profils'] if marker.is_file() else []
    complete_runtime(run, args.runtime_source)
    stop = threading.Event()
    with socket.socket() as probe:
        probe.bind(('127.0.0.1', 0))
        port = probe.getsockname()[1]
    if args.local:
        run.host = f'127.0.0.1:{port}'
        run.update(etat='local', adresse='http://'+run.host)
        run.access('http://'+run.host, run.code)
        run.note('Ouvre http://'+run.host+' · le code est dans ACCES-PRIVE.txt')
    else:
        run.update(etat='connexion au réseau')
        threading.Thread(target=tunnel, args=(run, args.cloudflared, port, stop), daemon=True).start()
    worker = threading.Thread(target=application, args=(run, port, data, keep, stop), daemon=True)
    worker.start()
    threading.Thread(target=obey, args=(run, stop), daemon=True).start()
    threading.Thread(target=guard_progress, args=(run, data, stop), daemon=True).start()
    from deploy.selfcheck import follow
    threading.Thread(target=follow, args=(run, ROOT, args.probe, stop), daemon=True).start()
    if os.name == 'nt':
        ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)    # no idle sleep while visitors can connect
    try:
        while not stop.wait(1):
            pass
    except KeyboardInterrupt:
        run.exit = 0
        stop.set()
    finally:
        if os.name == 'nt':
            ctypes.windll.kernel32.SetThreadExecutionState(0x80000000)
        tunnel_process = getattr(run, 'cloudflared', None)
        if tunnel_process and tunnel_process.poll() is None:
            tunnel_process.terminate()                                # close the public door first
        run.order(stop=True)
        close(run.app)
        worker.join(5)
        if run.exit == 0:
            saved.unlink(missing_ok=True)
            (folder/'ACCES-PRIVE.txt').unlink(missing_ok=True)
        run.update(etat='arrêté' if run.exit == 0 else 'arrêt inattendu', adresse=None, sessions=0)
        run.note('Arrêt, code '+str(run.exit))
    raise SystemExit(run.exit)


if __name__ == '__main__':
    main()
