"""Acceptance through the address a visitor uses: real DNS, real TLS, real login, real inference.

It runs on the host, so its requests leave this computer, reach the public edge and come back. That proves the
published path end to end. It is not a measurement from another network.
"""
import importlib
import json
import ssl
import socket
import statistics
import sys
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
        # Browsers hide the origin of a form sent from a no-referrer page, and the login would then always fail.
        assert page.headers['referrer-policy'] == 'same-origin'
        assert c.post('/connexion', data={'code': 'FAUX'}, headers=origin).status_code == 401
        assert c.post('/connexion', data={'code': run.code}).status_code == 403
        entry = c.post('/connexion', data={'code': run.code}, headers=origin)
        assert entry.status_code == 303, entry.status_code
        cookie = entry.headers['set-cookie'].lower()
        assert 'httponly' in cookie and 'samesite=strict' in cookie and ('secure' in cookie or not public)
        steps['acces'] = dict(anonymes_refuses=len(anonymous), code_faux=401, sans_origine=403, connexion=303)
        assert c.get('/api/readiness').raise_for_status().json()['ready']
        home = c.get('/web/aujourdhui.html').raise_for_status()
        # The research laboratory is a separate program: nothing of it answers here.
        assert {c.get(p).status_code for p in ('/web/labo.html', '/web/modeles.html', '/api/twin/x', '/api/science/overview')} == {404}
        assert "script-src 'self'" in home.headers['content-security-policy']
        times = []
        for _ in range(8):
            t = time.perf_counter()
            c.get('/api/learn/learners').raise_for_status()
            times.append(1000*(time.perf_counter()-t))
        steps['reactivite_ms'] = dict(mediane=round(statistics.median(times), 1), max=round(max(times), 1))
        c.headers.update(origin)
        c.post('/api/learn/learners', json={'name': 'Test de contrôle'}).raise_for_status()
        # Chromium leaves Origin out of some same-origin writes and only states the relation; both forms must pass, a foreign one must not.
        bare = {k: v for k, v in c.headers.items() if k.lower() != 'origin'}
        with httpx.Client(base_url=address, timeout=30, trust_env=False, cookies=c.cookies, headers=bare) as b:
            probe_write = lambda site: b.post('/api/learn/learners', json={}, headers={'sec-fetch-site': site}).status_code
            assert (probe_write('same-origin'), probe_write('cross-site')) == (422, 403)
        # An analysis that silently switches itself off is a failure, even when every page still answers 200.
        workshop = c.get('/api/atelier/status').json()
        offers = dict(duo=c.get('/api/coordination/status').json()['available'], ensemble=c.get('/api/ensemble/status').json()['coordination']['available'],
                      ateliers=not any(workshop['missing'].values()), partition=not workshop['optical_missing'], gravure=workshop['engraving'])
        assert all(offers.values()), offers
        steps['analyses_disponibles'] = offers
        song = c.get('/api/morceaux/'+next(l['id'] for l in c.get('/api/learn/learners').json()['learners'] if l['name'] == 'Test de contrôle')).json()['songs']
        assert len(song) >= 9
        steps['morceaux'] = len(song)
        learner = next(l['id'] for l in c.get('/api/learn/learners').json()['learners'] if l['name'] == 'Test de contrôle')
        base = '/api/atelier/'+learner
        try:
            page = root/'web/assets/omr/exemple.jpg'
            if page.is_file():
                r = c.post(base+'/scan', content=page.read_bytes())
                r.raise_for_status()
                result, seconds = wait_job(c, base+'/jobs/'+r.json()['token'])
                steps['partition'] = dict(secondes=seconds, mesures=max(len(p['measures']) for p in result['reading']['parts']))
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


def follow(run, root, probe, stop):
    """One full check for each public address and each new version, then a light heartbeat every two minutes."""
    checked, beat, missed = None, time.monotonic(), 0
    while not stop.is_set():
        address = run.state.get('adresse')
        if not address or not run.ready.wait(1):
            stop.wait(1)
            continue
        subject = (address, run.generation)
        if subject != checked:
            fresh = checked is None or checked[0] != address
            stop.wait(15 if fresh and address.startswith('https') else 1)      # let a new name propagate before the first lookup
            for attempt in range(1, 9):
                if stop.is_set() or run.state.get('adresse') != address:
                    break
                try:
                    steps = importlib.reload(sys.modules[__name__]).examine(run, root, probe)      # the check travels with each update
                    report = dict(resultat='réussi', adresse=address, version=run.state.get('version'), date=time.strftime('%Y-%m-%d %H:%M:%S'),
                                  essai=attempt, etapes=steps)
                except Exception as exc:
                    report = dict(resultat='échec', adresse=address, version=run.state.get('version'), date=time.strftime('%Y-%m-%d %H:%M:%S'),
                                  essai=attempt, erreur=(type(exc).__name__+' '+str(exc))[:300])
                (run.folder/'controle.json').write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding='utf8')
                run.update(controle=report['resultat'])
                run.note('Contrôle par l’adresse : '+report['resultat']+' '+report.get('erreur', ''))
                if report['resultat'] == 'réussi':
                    break
                stop.wait(20)
            checked, beat = subject, time.monotonic()
        elif address.startswith('https') and time.monotonic()-beat > 120:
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
        stop.wait(3)
