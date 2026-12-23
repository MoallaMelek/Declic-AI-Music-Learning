"""Acceptance through the address a visitor uses: real DNS, real TLS, real login, real inference.

It runs on the host, so its requests leave this computer, reach the public edge and come back. That proves the
published path end to end. It is not a measurement from another network.
"""
import json
import ssl
import socket
import statistics
import time


def certificate(host):
    context = ssl.create_default_context()
    with socket.create_connection((host, 443), 15) as raw, context.wrap_socket(raw, server_hostname=host) as s:
        c = s.getpeercert()
        return dict(protocole=s.version(), emetteur=dict(x[0] for x in c['issuer']).get('organizationName'), expire=c['notAfter'])


def wait_job(client, url, limit=240):
    start = time.monotonic()
    while time.monotonic()-start < limit:
        row = client.get(url).raise_for_status().json()
        if row['state'] == 'ready':
            return row['result'], round(time.monotonic()-start, 2)
        if row['state'] == 'failed':
            raise RuntimeError(row.get('message'))
        time.sleep(.6)
    raise TimeoutError('délai')


def examine(run, root, probe=None):
    import httpx
    address = run.state['adresse']
    steps = {}
    public = address.startswith('https://')
    if public:
        steps['tls'] = certificate(address[8:])
    origin = {'origin': address}
    with httpx.Client(base_url=address, timeout=90, trust_env=False) as c:
        anonymous = {p: c.get(p).status_code for p in ('/api/learn/learners', '/api/readiness', '/web/ds/app.js', '/api/ensemble/demo',
                                                       '/runtime/learning.sqlite', '/openapi.json')}
        assert set(anonymous.values()) == {401}, anonymous
        page = c.get('/')
        assert page.status_code == 200 and 'name="code"' in page.text and 'app.js' not in page.text
        assert c.post('/connexion', data={'code': 'FAUX'}, headers=origin).status_code == 401
        assert c.post('/connexion', data={'code': run.code}).status_code == 403
        entry = c.post('/connexion', data={'code': run.code}, headers=origin)
        assert entry.status_code == 303, entry.status_code
        cookie = entry.headers['set-cookie'].lower()
        assert 'httponly' in cookie and 'samesite=strict' in cookie and ('secure' in cookie or not public)
        steps['acces'] = dict(anonymes_refuses=len(anonymous), code_faux=401, sans_origine=403, connexion=303)
        assert c.get('/api/readiness').raise_for_status().json()['ready']
        home = c.get('/web/aujourdhui.html').raise_for_status()
        assert "script-src 'self'" in home.headers['content-security-policy']
        times = []
        for _ in range(8):
            t = time.perf_counter()
            c.get('/api/learn/learners').raise_for_status()
            times.append(1000*(time.perf_counter()-t))
        steps['reactivite_ms'] = dict(mediane=round(statistics.median(times), 1), max=round(max(times), 1))
        c.headers.update(origin)
        c.post('/api/learn/learners', json={'name': 'Contrôle automatique'}).raise_for_status()
        learner = next(l['id'] for l in c.get('/api/learn/learners').json()['learners'] if l['name'] == 'Contrôle automatique')
        base = '/api/atelier/'+learner
        try:
            page = root/'web/assets/omr/exemple.png'
            if page.is_file():
                r = c.post(base+'/scan', content=page.read_bytes())
                r.raise_for_status()
                result, seconds = wait_job(c, base+'/jobs/'+r.json()['token'])
                steps['partition'] = dict(secondes=seconds, portees=result['review']['staves'])
            if probe and probe.is_file():
                r = c.post(base+'/jobs', data={'options': json.dumps(dict(mode='audio', instrument='piano', title='Contrôle'))},
                           files={'clip': ('controle.wav', probe.read_bytes(), 'audio/wav')})
                r.raise_for_status()
                job = base+'/jobs/'+r.json()['token']
                result, seconds = wait_job(c, job)
                sizes = {e: len(c.get(f'{job}/export/{e}').raise_for_status().content) for e in ('mid', 'musicxml', 'json')}
                assert result['notes'] and min(sizes.values()) > 40
                steps['transcription'] = dict(secondes=seconds, notes=len(result['notes']), exports=sizes)
                assert c.delete(job).status_code == 200
        finally:
            c.delete('/api/learn/learners/'+learner)
        assert not any(l['id'] == learner for l in c.get('/api/learn/learners').json()['learners'])
        assert c.post('/deconnexion').status_code == 303
        assert c.get('/api/learn/learners').status_code == 401
        steps['deconnexion'] = 'session fermée'
    return steps


def follow(run, server, probe, stop):
    """One full check for each public address, then a light heartbeat every five minutes."""
    from pathlib import Path
    root = Path(__file__).resolve().parents[1]
    checked, beat, missed = None, time.monotonic(), 0
    while not stop.is_set():
        if not run.online.wait(1):
            continue
        address = run.state.get('adresse')
        if address and address != checked and server.started:
            stop.wait(12 if address.startswith('https') else 0)      # let the new name propagate before the first lookup
            for attempt in range(1, 7):
                if stop.is_set() or run.state.get('adresse') != address:
                    break
                try:
                    steps = examine(run, root, probe)
                    report = dict(resultat='réussi', adresse=address, date=time.strftime('%Y-%m-%d %H:%M:%S'), essai=attempt, etapes=steps)
                    checked = address
                except Exception as exc:
                    report = dict(resultat='échec', adresse=address, date=time.strftime('%Y-%m-%d %H:%M:%S'), essai=attempt,
                                  erreur=(type(exc).__name__+' '+str(exc))[:300])
                (run.folder/'controle.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf8')
                run.update(controle=report['resultat'])
                run.note('Contrôle par l’adresse : '+report['resultat']+' '+report.get('erreur', ''))
                if checked == address:
                    break
                stop.wait(20)
            else:
                checked = address
            beat = time.monotonic()
        elif address and address.startswith('https') and time.monotonic()-beat > 120:
            beat = time.monotonic()
            import httpx
            try:
                missed = 0 if httpx.get(address+'/healthz', timeout=20, trust_env=False).status_code == 200 else missed+1
            except httpx.HTTPError:
                missed += 1
            run.update(pouls='ok' if not missed else f'{missed} absence(s)')
            if missed >= 3:
                missed = 0
                run.note('Adresse publique muette, reconstruction du tunnel')
                run.cloudflared.terminate()
        stop.wait(5)
