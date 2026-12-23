"""Prepare or refresh an isolated release: tracked source plus pinned runtime files, with a full manifest.

Fixes the staging defect that silently dropped new modules: an untracked source file stops the build.
A refresh only rewrites what differs, so a corrected release takes seconds.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import re
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
FOLDERS = ('axis7', 'schemas', 'web', 'configs', 'artifacts', 'vendor', 'data', 'deploy', 'scripts')
SKIP = ('.ipynb', '.csv', '.parquet', '.log', '.zip', '.md', '.wav', '.mp4', '.sqlite', '.db', '.env', '.pem', '.key')
KEEP = ('data/DATA_LICENSE.md', 'data/music-phase4/README.md', 'data/music-phase4/Rach3/README.md')
DEPLOY = ('__init__.py', 'gateway.py', 'jury_session.py', 'login.html', 'online.py', 'app_host.py', 'selfcheck.py')
SCRIPTS = ('check_release.py', 'install_notation.py')
REDACT = ('artifacts/multimodal/omr-original-inference-evidence.json', 'artifacts/science-history/tabm/v1/environment-manifest.json')


def git(*args):
    return subprocess.check_output(['git', '-c', 'safe.directory=*', *args], cwd=ROOT).decode('utf8')


def redact(value):
    if isinstance(value, dict):
        return {k: redact(v) for k, v in value.items()}
    if isinstance(value, list):
        return [redact(v) for v in value]
    if isinstance(value, str) and value.replace('\\', '/').lower().startswith('c:/users/'):
        return '[chemin local retiré]'
    return value


def sources():
    names = [n for n in git('ls-files', '-z', *FOLDERS).split('\0') if n]
    stray = [n for n in git('ls-files', '-o', '-z', '--exclude-standard', *FOLDERS).split('\0') if n]
    if stray:
        raise SystemExit('Fichiers source non suivis par Git, ils manqueraient à la version : '+', '.join(stray))
    for name in names:
        if name in KEEP:
            yield name
            continue
        top, rest = name.split('/', 1)
        if top == 'deploy' and rest not in DEPLOY or top == 'scripts' and rest not in SCRIPTS:
            continue
        if name.lower().endswith(SKIP) and not name.endswith('/metrics.csv'):
            continue
        yield name


def fingerprint(match):
    """Address each script and style by its content: a browser may keep it for ever, an update is seen at once."""
    path = ROOT/match[1].lstrip('/')
    if not path.is_file():
        return match[0]
    return f'{match[1]}?v={hashlib.sha256(path.read_bytes()).hexdigest()[:12]}"'


def content(name):
    raw = (ROOT/name).read_bytes()
    if name.startswith('web/') and name.endswith('.html'):
        return re.sub(r'(/web/[\w./-]+\.(?:js|css))(?:\?v=[\w.]*)?"', fingerprint, raw.decode('utf8')).encode('utf8')
    if name in REDACT:
        return json.dumps(redact(json.loads(raw.decode('utf8'))), ensure_ascii=False, indent=2).encode('utf8')
    return raw


def refresh(target, check_only=False):
    wanted, changed = {}, []

    def one(name):
        raw, path = content(name), target/name
        differs = not path.is_file() or path.stat().st_size != len(raw) or path.read_bytes() != raw
        if differs and not check_only:
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(raw)
        return name, hashlib.sha256(raw).hexdigest(), differs
    with ThreadPoolExecutor(16) as pool:
        for name, digest, differs in pool.map(one, sources()):
            wanted[name] = digest
            if differs:
                changed.append(name)
    old = target/'release.json'
    previous = json.loads(old.read_text(encoding='utf8'))['files'] if old.is_file() else {}
    gone = [n for n in previous if n not in wanted]
    if not check_only:
        for name in gone:
            (target/name).unlink(missing_ok=True)
        dirty = [l for l in git('status', '--porcelain', '-uno', *FOLDERS).splitlines()]
        old.write_text(json.dumps(dict(revision=git('rev-parse', 'HEAD').strip(), modifie=bool(dirty), date=time.strftime('%Y-%m-%d %H:%M:%S'),
                                       files=wanted), indent=0), encoding='utf8')
    return changed, gone, len(wanted)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('target', type=Path)
    parser.add_argument('--check', action='store_true')
    args = parser.parse_args()
    target = args.target.resolve()
    if (target/'.git').exists() or target.is_relative_to(ROOT):
        raise SystemExit('Choisis un dossier séparé du dépôt.')
    target.mkdir(parents=True, exist_ok=True)
    changed, gone, total = refresh(target, args.check)
    print(json.dumps(dict(total=total, changed=len(changed), removed=len(gone), names=changed[:20])))
    sys.exit(int(args.check and bool(changed or gone)))
