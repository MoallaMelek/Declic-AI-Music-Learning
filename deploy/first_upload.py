"""Guarded first upload only. Does not create repos or call hardware/billing APIs."""
import argparse,hashlib,subprocess,sys
from pathlib import Path

def check(info,runtime,repo,owner):
    if (info.id!=repo or repo.split('/')[0]!=owner or info.private is not True or
            info.sdk!='docker' or not info.sha or info.disabled):
        raise ValueError('Require an existing personal private Docker Space with an initial commit')
    if (runtime.hardware!='cpu-basic' or runtime.requested_hardware not in (None,'cpu-basic')
            or runtime.storage is not None):
        raise ValueError('CPU Basic only, no pending upgrade or persistent storage. Wait for hardware confirmation.')
    if info.siblings is None or any(f.rfilename not in {'README.md','.gitattributes'} for f in info.siblings):
        raise ValueError('Use a new blank Space. Refusing to replace existing work.')
    return info.sha

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('repo',help='owner/name')
    parser.add_argument('stage',type=Path)
    parser.add_argument('--publish-approved-manifest',help='Exact SHA-256 after confirming all private hosting rights')
    args=parser.parse_args()
    folder=args.stage.resolve()
    manifest=folder/'jury.sha256'
    digest=hashlib.sha256(manifest.read_bytes()).hexdigest()
    subprocess.run([sys.executable,'-I','-B',str(Path(__file__).with_name('audit_stage.py')),str(folder)],check=True)
    print('Manifest',digest,flush=True)
    from huggingface_hub import HfApi,CommitOperationAdd,get_token
    token=get_token()
    if not token:raise SystemExit('No Hub sign-in. No network operation attempted.')
    api=HfApi(endpoint='https://huggingface.co',token=token)
    owner=api.whoami()['name']
    def inspect():
        return check(api.space_info(args.repo),api.get_space_runtime(args.repo),args.repo,owner)
    revision=inspect()
    if not args.publish_approved_manifest:
        print('Preflight only. No upload.')
        return
    if digest!=args.publish_approved_manifest or digest!=hashlib.sha256(manifest.read_bytes()).hexdigest():
        raise SystemExit('Unapproved or changed manifest')
    paths=[line[66:] for line in manifest.read_text(encoding='utf8').splitlines()]+['jury.sha256']
    ops=[CommitOperationAdd(path_in_repo=name,path_or_fileobj=folder/name) for name in paths]
    if inspect()!=revision:raise SystemExit('Remote changed')
    result=api.create_commit(repo_id=args.repo,repo_type='space',operations=ops,parent_commit=revision,
                             commit_message='Private CPU Basic jury rehearsal',num_threads=2)
    print('Uploaded revision',result.oid,'Build and remote tests still required.')
if __name__=='__main__':main()
