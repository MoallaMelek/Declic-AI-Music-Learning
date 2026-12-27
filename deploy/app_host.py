"""The application process behind the supervisor. Settings arrive on stdin, so no secret is in a command line.

One JSON object per line in both directions. The supervisor keeps the tunnel and the port, therefore an update
or a crash of this process changes neither the public address nor the open sessions.
"""
import json
import os
from pathlib import Path
import secrets
import site
import socket
import sys
import threading
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
if not (ROOT.parent/'python/python.exe').is_file():      # DeclicProject brings its own Python and needs nothing else
    sys.path.append(site.getusersitepackages())


def say(**event):
    sys.stdout.write(json.dumps(event)+'\n')
    sys.stdout.flush()


def main():
    settings = json.loads(sys.stdin.readline())
    os.chdir(ROOT)
    from scripts.check_release import check
    report = check()
    if report['issues'] or report['missing'] or not all(report['resources'].values()):
        say(event='incomplete', detail={k: report[k] for k in ('issues', 'missing', 'resources')})
        raise SystemExit(3)
    for name in ('SPACE_HOST', 'HF_SPACE_HOST'):
        os.environ.pop(name, None)
    os.environ.update(JURY_HOST=settings['host'], JURY_PASSWORD=secrets.token_urlsafe(48), JURY_CODE=settings['code'],
                      JURY_DATA=settings['data'], JURY_KEEP_PROFILES=','.join(settings['keep']))
    import uvicorn
    from deploy.gateway import create
    app = create()
    from axis7 import simulated
    added = simulated.safely()
    if added:
        print('Profils simulés ajoutés : '+', '.join(added), file=sys.stderr)
    wall = time.time()-time.monotonic()
    app.sessions.update({k: dict(until=v['until']-wall, seen=v['seen']-wall) for k, v in settings.get('sessions', {}).items()})
    server = uvicorn.Server(uvicorn.Config(app, access_log=False, proxy_headers=False, server_header=False, limit_concurrency=64,
                                           timeout_keep_alive=65, h11_max_incomplete_event_size=32768, log_level='warning',
                                           timeout_graceful_shutdown=4))

    def offers():
        # Written on this computer only: which analyses really work in this version, not only which pages answer.
        from axis7 import coordination_service, ensemble_service
        from axis7.atelier import api as atelier
        state = atelier.status()
        found = dict(duo=coordination_service.status()['available'], ensemble=ensemble_service.status()['coordination']['available'],
                     ateliers=not any(state['missing'].values()), partition=not state['optical_missing'], gravure=bool(state['engraving']),
                     date=time.strftime('%Y-%m-%d %H:%M:%S'))
        (Path(settings['data']).parent/'offres.json').write_text(json.dumps(found, indent=1), encoding='utf8')

    def snapshot():
        return {k: dict(until=round(v['until']+wall), seen=round(v['seen']+wall)) for k, v in list(app.sessions.items())}

    def listen():
        for line in sys.stdin:
            order = json.loads(line)
            if 'host' in order:
                app.gate.move(order['host'])
            if 'revoke' in order:
                app.revoke(order['revoke'])
                say(event='sessions', sessions={}, refused=app.log['refused'])
            if order.get('stop'):
                break
        # A closed pipe means the supervisor is gone: never stay behind it.
        server.should_exit = True

    def watch():
        known = None
        while not server.should_exit:
            if server.started and known is None:
                say(event='ready', pid=os.getpid())
                try:
                    offers()
                except Exception as exc:
                    print(f'offres : {type(exc).__name__} {exc}', file=sys.stderr)
            now = (tuple(sorted(app.sessions)), app.log['refused'])
            if server.started and now != known:
                known = now
                say(event='sessions', sessions=snapshot(), refused=app.log['refused'])
            time.sleep(.5)
        say(event='sessions', sessions=snapshot(), refused=app.log['refused'])
    threading.Thread(target=listen, daemon=True).start()
    threading.Thread(target=watch, daemon=True).start()
    with socket.socket() as sock:
        if os.name == 'nt':
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        else:
            sock.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
        sock.bind(('127.0.0.1', settings['port']))
        server.run(sockets=[sock])


if __name__ == '__main__':
    main()
