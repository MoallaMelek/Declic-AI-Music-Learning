"""Build a new private deployment directory, never a copy of a personal checkout."""
import argparse
import hashlib
from pathlib import Path
import shutil
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from axis7.atelier.integrity import KNOWN,LANDMARKS
from scripts.install_notation import FILES

def stage(src,dst,native=False):
    dst.mkdir(parents=True,exist_ok=False)
    def copy(base,name,expected=None):
        path=base/name
        if not path.resolve().is_relative_to(base.resolve()) or path.suffix.lower() in {'.db','.sqlite','.sqlite3','.env','.pem','.key'}:
            raise ValueError(name)
        output=dst/name
        output.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(path,output)
        if str(name).replace(chr(92),'/') in ('artifacts/multimodal/omr-original-inference-evidence.json',
                                             'artifacts/science-history/tabm/v1/environment-manifest.json'):
            import json
            def redact(value):
                if isinstance(value,dict):return {k:redact(v) for k,v in value.items()}
                if isinstance(value,list):return [redact(v) for v in value]
                if isinstance(value,str) and value.replace(chr(92),'/').lower().startswith('c:/users/'):
                    return '[local path omitted]'
                return value
            output.write_text(json.dumps(redact(json.loads(output.read_text(encoding='utf8'))),
                                         ensure_ascii=False,indent=2),encoding='utf8')
        if expected:
            with output.open('rb') as f:
                if hashlib.file_digest(f,'sha256').hexdigest()!=expected:
                    raise ValueError(name)
    tracked=subprocess.check_output(['git','ls-files','-z','axis7','schemas','web','configs','artifacts','vendor','data'],cwd=ROOT)
    for name in tracked.decode().strip(chr(0)).split(chr(0)):
        if name in ('data/DATA_LICENSE.md','data/music-phase4/README.md','data/music-phase4/Rach3/README.md'):
            copy(ROOT,name)
            continue
        if name.endswith(('.ipynb','.csv','.parquet','.log','.zip','.md','.wav','.mp4')) and not name.endswith('/metrics.csv'):
            continue
        copy(ROOT,name)
    for name in ('deploy/accept.py','deploy/bench.py','deploy/present.py','deploy/controls.py','deploy/verify.py','deploy/two_cpu.py','deploy/space_session.py','deploy/space_check.py','deploy/gateway.py','deploy/serve.py','scripts/check_release.py','scripts/install_notation.py','deploy/requirements.txt'):
        copy(ROOT,name)
    for name,sha in {**KNOWN,**LANDMARKS}.items():
        copy(src,'runtime/atelier/'+name,sha)
    for kind,(name,sha) in FILES.items():
        copy(src,'runtime/atelier/'+('optical/' if kind=='ocr' else 'engraving/')+name,sha)
    for name in ('dataset.json','dataset.sha256','audio-alignment-estimates.json'):
        copy(src,'runtime/multimodal/'+name)
    for source in ('singpad','yousician'):
        copy(src,'runtime/musical-demo/'+source+'-prepared.json.gz')
    for name in ('demo.json','Sco_13_Hark_vn_vn_va.mid','piste_1_violon.wav','piste_2_violon.wav','piste_3_alto.wav'):
        copy(src,'runtime/demo-ensemble/'+name)
    for folder,ext in [('coordination',{'.json','.pt','.wav'}),('musical-demo',{'.json'}),
                      ('producers/omr-original/src/omr',{'.py','.json','.yaml','.yml'}),
                      ('producers/omr-original/configs',{'.json','.yaml','.yml'}),
                      ('atelier/engraving/music21',{'.py'})]:
        for p in (src/'runtime'/folder).rglob('*'):
            if p.is_file() and p.suffix in ext:
                copy(src,p.relative_to(src))
    for model in ('muscima-unet1','multimodal-visual'):
        copy(src,'runtime/producers/omr-original/checkpoints/'+model+'/best.pt')
    if native:
        for group in ('optical','engraving'):
            shutil.copytree(src/'runtime/atelier'/group/'packages',dst/'runtime/atelier'/group/'packages',
                            ignore=shutil.ignore_patterns('__pycache__'))
    else:
        for name in ('Dockerfile','README.md'):
            shutil.copyfile(ROOT/'deploy'/name,dst/name)
        files=sorted(f for f in dst.rglob('*') if f.is_file())
        with (dst/'jury.sha256').open('w',encoding='utf8',newline=chr(10)) as manifest:
            for f in files:
                name=f.relative_to(dst).as_posix()
                if any(c in name for c in (chr(10),chr(13),chr(92))) or f.is_symlink():
                    raise ValueError(name)
                with f.open('rb') as stream:
                    print(hashlib.file_digest(stream,'sha256').hexdigest(),name,sep='  ',file=manifest)
    print('Bytes',sum(p.stat().st_size for p in dst.rglob('*') if p.is_file()))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('source',type=Path)
    parser.add_argument('destination',type=Path)
    parser.add_argument('--native',action='store_true')
    args=parser.parse_args()
    stage(args.source.resolve(),args.destination.resolve(),args.native)
