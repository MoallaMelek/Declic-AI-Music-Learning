"""One temporary HTTPS presentation, authenticated before any app content is served."""
import os, sys, site, re, socket, subprocess, secrets, hashlib, threading, queue, time
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
sys.path.append(site.getusersitepackages())


def present(binary, expected, duration):
    with binary.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=expected:
            raise ValueError('Unexpected cloudflared digest')
    import uvicorn
    with socket.socket() as sock:
        sock.bind(('127.0.0.1',0))
        port=sock.getsockname()[1]
        origin='http://127.0.0.1:'+str(port)
        args=[str(binary),'tunnel','--no-autoupdate','--url',origin]
        with subprocess.Popen(args,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,
                              stdin=subprocess.DEVNULL,text=True,errors='replace') as proc:
            try:
                hosts=queue.Queue(maxsize=1)
                connected=threading.Event()
                def read():
                    for line in proc.stdout:
                        match=re.search(r'https://([a-z0-9-]+\.trycloudflare\.com)',line)
                        if match and hosts.empty():
                            hosts.put_nowait(match[1])
                        if 'Registered tunnel connection' in line:
                            connected.set()
                        if ' ERR ' in line or 'error' in line.lower() or 'failed' in line.lower():
                            print(line[:350].strip(),flush=True)
                threading.Thread(target=read,daemon=True).start()
                for _ in range(75):
                    if connected.wait(1):break
                    if proc.poll() is not None:raise RuntimeError('Tunnel unavailable')
                if not connected.is_set():raise RuntimeError('No connection within 75s')
                host=hosts.get(timeout=5)
                os.environ.pop('SPACE_HOST',None)
                key=secrets.token_urlsafe(32)
                os.environ.update(JURY_HOST=host,JURY_PASSWORD=key)
                from deploy.gateway import create
                app=create()
                server=uvicorn.Server(uvicorn.Config(app,proxy_headers=False,access_log=False,
                    limit_concurrency=24,timeout_keep_alive=5,log_level='warning'))
                def monitor():
                    end=time.monotonic()+duration
                    while proc.poll() is None and time.monotonic()<end and not server.should_exit:
                        time.sleep(1)
                    server.should_exit=True
                threading.Thread(target=monitor,daemon=True).start()
                print('https://'+host+'/web/aujourdhui.html',flush=True)
                print('Compte jury · code temporaire',key,flush=True)
                server.run(sockets=[sock])
            finally:
                if proc.poll() is None:proc.terminate()


if __name__=='__main__':
    present(Path(sys.argv[1]).resolve(),sys.argv[2],3600)
