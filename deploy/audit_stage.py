"""Offline integrity and obvious private-file exclusion. Does not establish licensing."""
from pathlib import Path
from collections import Counter
import sys,hashlib,re
base=Path(sys.argv[1]).resolve()
manifest=base/'jury.sha256'
expected={}
for line in manifest.read_text(encoding='utf8').splitlines():
    digest,name=line.split('  ',1)
    if not re.fullmatch('[0-9a-f]{64}',digest) or name in expected:raise ValueError('Invalid manifest')
    expected[name]=digest
seen=set()
tot=0
kinds=Counter()
for p in base.rglob('*'):
    if p.is_symlink() or not p.resolve().is_relative_to(base):raise ValueError('Invalid stage link')
    if not p.is_file() or p==manifest:continue
    name=p.relative_to(base).as_posix()
    if name not in expected:raise ValueError('Unlisted file: '+name)
    if re.search(r'(?i)(^|/)(\.git|\.env|\.ssh|\.aws)(/|$|\.)|\.(db|sqlite3?|pem|key|pfx|log|mp4|exe|dll|pyd)(-|$)',name):
        raise ValueError('Private or native artifact: '+name)
    with p.open('rb') as f:
        if f.read(16)==b'SQLite format 3\0':raise ValueError('Database: '+name)
        f.seek(0)
        if hashlib.file_digest(f,'sha256').hexdigest()!=expected[name]:raise ValueError('Changed: '+name)
    if p.suffix.lower() in {'.py','.json','.js','.md','.txt','.yaml','.yml','.html','.toml'}:
        if name.startswith('artifacts/') and b'c:/users/' in p.read_bytes().lower().replace(bytes([92]),b'/').replace(b'//',b'/'):
            raise ValueError('Local user path: '+name)
        if re.search(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|\bhf_[A-Za-z0-9]{30,}\b|\bghp_[A-Za-z0-9]{36}\b',p.read_bytes()):
            raise ValueError('Potential credential: '+name)
    kinds[p.suffix.lower()]+=1
    tot+=p.stat().st_size
    seen.add(name)
if seen!=expected.keys():raise ValueError('Missing manifest files')
for f in ('Dockerfile','README.md','runtime/musical-demo/singpad-prepared.json.gz','runtime/musical-demo/yousician-prepared.json.gz'):
    if f not in seen:raise ValueError(f)
print('Verified',len(seen),'files, bytes excluding manifest',tot,'WAV',kinds['.wav'],'MIDI',kinds['.mid'])
