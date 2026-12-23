"""Publish the isolated jury application over HTTPS at no cost, or serve it locally. Run from a release only.

One process: the application on a random loopback port, a supervised cloudflared quick tunnel, a self-check
through the public address, and a control folder. Creating `arreter` closes everything, `revoquer` closes all
sessions and issues a new code, `redemarrer` reloads the same release. Nothing else is accepted.
Exit codes: 0 stopped on purpose, 75 restart requested, 1 failure.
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
        self.lock = threading.Lock()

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

    def access(self, address, code):
        """The one file that holds the code. It stays on this computer, in the owner's own folder."""
        (self.folder/'ACCES-PRIVE.txt').write_text(
            f'DÉCLIC · accès en ligne\n\nAdresse : {address}\nCode    : {code}\n\n'
            'Ne publie pas ce fichier. Le code change à chaque nouveau lancement ou avec Arreter-Jury.cmd.\n', encoding='utf-8-sig')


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
        answers = copy.execute('SELECT COUNT(*) FROM items').fetchone()[0]
    finally:
        copy.close()
        origin.close()
    marker.write_text(json.dumps(dict(profils=kept, date=time.strftime('%Y-%m-%d %H:%M:%S'))), encoding='utf8')
    run.note(f'{len(kept)} profil copié, {answers} réponses. Base d’origine ouverte en lecture seule.')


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
    limits.basic.LimitFlags = 0x2000          # kill on job close
    proc.job = job                            # the handle lives as long as this process
    return bool(job and k.SetInformationJobObject(job, 9, ctypes.byref(limits), ctypes.sizeof(limits))
                and k.AssignProcessToJobObject(job, int(proc._handle)))


def tunnel(run, binary, port, app, stop):
    """Keep one quick tunnel alive. A new connection means a new public name."""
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
        host, started = None, time.monotonic()
        for line in proc.stdout:
            match = HOSTNAME.search(line)
            if match and match[1] != 'api.trycloudflare.com' and not host:
                host = match[1]
                app.gate.move(host)
            if 'Registered tunnel connection' in line and host:
                if run.state.get('adresse') != 'https://'+host:
                    run.update(etat='en ligne', adresse='https://'+host, tunnels=run.state['tunnels']+1)
                    run.access('https://'+host, run.code)
                    run.note('Tunnel établi : https://'+host)
                    run.online.set()
            if ' ERR ' in line or 'failed to request quick Tunnel' in line:
                run.note('cloudflared : '+re.sub(r'\d+\.\d+\.\d+\.\d+', '[ip]', line.strip())[:240])
        proc.wait()
        if stop.is_set():
            break
        wait = 3 if time.monotonic()-started > 120 else min(60, wait*2)
        run.update(etat='tunnel interrompu')
        run.note(f'Tunnel fermé, nouvelle tentative dans {wait} s')
        stop.wait(wait)


def supervise(run, server, app, stop):
    while not server.should_exit:
        time.sleep(1)
        names = {f.name for f in run.control.iterdir()}
        if 'revoquer' in names:
            from deploy.jury_session import new_code
            run.code = new_code()
            app.revoke(run.code)
            run.access(run.state.get('adresse', ''), run.code)
            (run.control/'revoquer').unlink(missing_ok=True)
            run.update(sessions=0, revoque=time.strftime('%Y-%m-%d %H:%M:%S'))
            run.note('Sessions fermées, nouveau code écrit dans ACCES-PRIVE.txt')
        if 'arreter' in names or time.monotonic() > run.until:
            run.exit = 0
            break
        if 'redemarrer' in names:
            run.exit = 75
            break
        if len(app.sessions) != run.state.get('sessions') or app.log['refused'] != run.state.get('codes_refuses'):
            run.update(sessions=len(app.sessions), codes_refuses=app.log['refused'])
    stop.set()
    proc = getattr(run, 'cloudflared', None)
    if proc and proc.poll() is None:
        proc.terminate()
    app.revoke()
    server.should_exit = True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--local', action='store_true', help='loopback only, no tunnel')
    parser.add_argument('--resume', action='store_true', help='keep the code and temporary profiles of the previous run')
    parser.add_argument('--fresh', action='store_true', help='forget what was recorded online and copy the profile again')
    parser.add_argument('--hours', type=float, default=14)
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
        raise SystemExit('Une instance est déjà lancée. Utilise Arreter-Jury.cmd avant de recommencer.')
    if not args.local:
        with args.cloudflared.open('rb') as f:
            if hashlib.file_digest(f, 'sha256').hexdigest() != CLOUDFLARED:
                raise SystemExit('cloudflared différent de la version officielle vérifiée.')
    for name in ('cloudflared', 'probe', 'runtime_source'):
        if getattr(args, name):
            setattr(args, name, getattr(args, name).resolve())
    os.chdir(ROOT)
    run = Run(folder, args.hours)
    run.exit, run.online = 1, threading.Event()
    data, saved = folder/'donnees', folder/'reprise.json'
    from deploy.jury_session import new_code
    run.code = None
    if args.resume and saved.is_file():
        run.code = json.loads(saved.read_text(encoding='utf8'))['code']
    elif args.fresh:
        shutil.rmtree(data, ignore_errors=True)
    run.code = run.code or new_code()
    bring_profile(run, data)
    if (data/'learning.sqlite').is_file() and not args.resume:
        shutil.copyfile(data/'learning.sqlite', data/'learning-avant-lancement.sqlite')
    run.note('Vérification de la version '+json.loads((ROOT/'release.json').read_text(encoding='utf8'))['revision'][:12])
    complete_runtime(run, args.runtime_source and args.runtime_source.resolve())
    from scripts.check_release import check
    report = check()
    if report['issues'] or report['missing'] or not all(report['resources'].values()):
        run.update(etat='ressources incomplètes')
        run.note(json.dumps({k: report[k] for k in ('issues', 'missing', 'resources')}, ensure_ascii=False))
        raise SystemExit(1)
    import uvicorn
    from deploy.gateway import create
    for name in ('SPACE_HOST', 'HF_SPACE_HOST'):
        os.environ.pop(name, None)
    stop = threading.Event()
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
        address = f'127.0.0.1:{port}'
        os.environ.update(JURY_HOST=address, JURY_PASSWORD=secrets.token_urlsafe(48), JURY_CODE=run.code, JURY_DATA=str(data))
        marker = data/'origine.json'
        os.environ['JURY_KEEP_PROFILES'] = ','.join(json.loads(marker.read_text(encoding='utf8'))['profils']) if marker.is_file() else ''
        app = create()
        saved.write_text(json.dumps({'code': run.code}), encoding='utf8')
        server = uvicorn.Server(uvicorn.Config(app, access_log=False, proxy_headers=False, server_header=False,
                                               limit_concurrency=64, timeout_keep_alive=65, h11_max_incomplete_event_size=32768,
                                               log_level='warning'))
        run.update(etat='local' if args.local else 'connexion au réseau')
        if args.local:
            run.update(adresse='http://'+address)
            run.access('http://'+address, run.code)
            run.note('Ouvre http://'+address+' · le code est dans ACCES-PRIVE.txt')
            run.online.set()
        else:
            threading.Thread(target=tunnel, args=(run, args.cloudflared.resolve(), port, app, stop), daemon=True).start()
        threading.Thread(target=supervise, args=(run, server, app, stop), daemon=True).start()
        from deploy.selfcheck import follow
        threading.Thread(target=follow, args=(run, server, args.probe, stop), daemon=True).start()
        if os.name == 'nt':
            ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)    # no idle sleep while the jury can connect
        try:
            server.run(sockets=[sock])
        except KeyboardInterrupt:
            run.exit = 0
        finally:
            if os.name == 'nt':
                ctypes.windll.kernel32.SetThreadExecutionState(0x80000000)
            stop.set()
            proc = getattr(run, 'cloudflared', None)
            if proc and proc.poll() is None:
                proc.terminate()
            if run.exit == 0:
                saved.unlink(missing_ok=True)
                (folder/'ACCES-PRIVE.txt').unlink(missing_ok=True)
            run.update(etat={0: 'arrêté', 75: 'redémarrage'}.get(run.exit, 'arrêt inattendu'), adresse=None, sessions=0)
            run.note('Arrêt, code '+str(run.exit))
    raise SystemExit(run.exit)


if __name__ == '__main__':
    main()
