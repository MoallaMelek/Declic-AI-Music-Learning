"""Run only from a private stage. Local by default. No tunnel configuration changes."""
import argparse, ctypes, os, re, secrets, site, socket, sys, threading, time
from pathlib import Path
root=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(root))
sys.path.append(site.getusersitepackages())

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--private-host')
    parser.add_argument('--smoke',action='store_true')
    parser.add_argument('--smoke-wav',type=Path)
    args=parser.parse_args()
    if args.smoke_wav:
        args.smoke=True
        args.smoke_wav=args.smoke_wav.resolve()
    if (root/'.git').exists() or not (root/'runtime/demo-ensemble/demo.json').is_file():
        raise SystemExit('Run from a separate staged directory.')
    if args.private_host and not re.fullmatch(r'[a-z0-9-]+\.[a-z0-9-]+\.ts\.net',args.private_host):
        raise SystemExit('Expected exact machine.tailnet.ts.net name')
    if args.private_host and args.smoke:
        raise SystemExit('Smoke test is loopback only')
    os.chdir(root)
    from scripts.check_release import check
    report=check()
    if report['issues'] or report['missing'] or not all(report['resources'].values()):
        raise SystemExit(str(report))
    import uvicorn,httpx
    from deploy.gateway import create
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',8766 if args.private_host else 0))
        host=args.private_host or '127.0.0.1:'+str(sock.getsockname()[1])
        key=secrets.token_urlsafe(32)
        os.environ.pop('SPACE_HOST',None)
        os.environ.pop('HF_SPACE_HOST',None)
        os.environ.update(JURY_HOST=host,JURY_PASSWORD=key)
        app=create()
        server=uvicorn.Server(uvicorn.Config(app,access_log=False,proxy_headers=False,
            limit_concurrency=24,timeout_keep_alive=5,log_level='warning'))
        ok=threading.Event()
        def monitor():
            try:
                url='http://127.0.0.1:'+str(sock.getsockname()[1])
                for _ in range(300):
                    if server.started:break
                    time.sleep(.1)
                with httpx.Client(base_url=url,headers={'host':host,'origin':app.origin},trust_env=False,timeout=90) as c:
                    assert c.get('/').status_code==401
                    c.auth=('jury',key)
                    assert c.get('/api/readiness').raise_for_status().json()['ready']
                    assert c.get('/api/learn/learners').json()['learners']==[]
                    c.get('/web/aujourdhui.html').raise_for_status()
                    if args.smoke:
                        if args.smoke_wav:
                            from deploy.verify import exercise
                            exercise(c,args.smoke_wav)
                        else:
                            c.post('/api/learn/learners',json={'name':'Local test'}).raise_for_status()
                        print('Loopback HTTP smoke passed',flush=True)
                    else:
                        print('Origin ready. External reachability unverified.' if args.private_host else 'Local only.')
                        print(app.origin+'/web/aujourdhui.html',flush=True)
                        print('jury /',key,flush=True)
                    ok.set()
                if not args.smoke:
                    deadline=time.monotonic()+5400
                    while not server.should_exit and time.monotonic()<deadline:time.sleep(1)
            finally:
                server.should_exit=True
        threading.Thread(target=monitor,daemon=True).start()
        if os.name=='nt':
            ctypes.windll.kernel32.SetThreadExecutionState(0x80000001)
        try:
            server.run(sockets=[sock])
        finally:
            if os.name=='nt':ctypes.windll.kernel32.SetThreadExecutionState(0x80000000)
        if not ok.is_set():raise SystemExit(1)

if __name__=='__main__':
    if not __debug__:raise SystemExit('Checks require assertions')
    main()
