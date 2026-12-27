"""Offline local preflight. No server, database access, network or neural imports."""
import hashlib
import importlib.util
import json
from pathlib import Path
import site
import sys

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
if not (ROOT.parent/'python/python.exe').is_file():      # DeclicProject brings its own Python and needs nothing else
    sys.path.append(site.getusersitepackages())
from axis7.atelier.integrity import KNOWN, LANDMARKS


def check(root=ROOT):
    assets = root/'runtime/atelier'
    issues = []
    from axis7.atelier import optical, engraving
    from scripts.install_notation import FILES
    optional = {('optical/' if k=='ocr' else 'engraving/')+name:digest for k,(name,digest) in FILES.items()}
    checks = {**KNOWN, **LANDMARKS, **optional}
    for key, expected in checks.items():
        try:
            with (assets/key).open('rb') as stream:
                valid = hashlib.file_digest(stream,'sha256').hexdigest() == expected
        except OSError:
            issues.append([key, 'absent ou illisible'])
        else:
            if not valid:
                issues.append([key, 'empreinte différente'])
    libraries = ('fastapi','uvicorn','numpy','torch','multipart','mido','av','cv2','mediapipe',
                 'scipy','torchaudio','torchvision','soundfile','pypdfium2','PIL','yaml')
    missing = [name for name in libraries if importlib.util.find_spec(name) is None]
    from os import environ
    omr = Path(environ.get('DECLIC_OMR_ROOT',root/'runtime/producers/omr-original'))
    resources = {
        'lecteur': (omr/'src/omr').is_dir(),
        'segmenter': (omr/'checkpoints/muscima-unet1/best.pt').is_file(),
        'decodeur': (omr/'checkpoints/multimodal-visual/best.pt').is_file(),
        'trio': all((root/'runtime/demo-ensemble'/name).is_file() for name in
                    ('demo.json','Sco_13_Hark_vn_vn_va.mid','piste_1_violon.wav','piste_2_violon.wav','piste_3_alto.wav')),
        'coordination': any((root/'runtime/coordination/model').glob('*.pt')),
    }
    for name, expected in optical.WEIGHTS.items():
        try:
            optical.verify(omr/'checkpoints'/name/'best.pt',expected)
        except (OSError, ValueError):
            issues.append([name,'poids optiques absents ou différents'])
    resources['notation']=engraving.available()
    resources['ocr']=all((assets/'optical/packages'/n).exists() for n in ('verovio','tesserocr'))
    return dict(python=sys.version.split()[0], missing=missing, issues=issues, resources=resources,
                verified=len(checks)+len(optical.WEIGHTS)-len(issues))


if __name__ == '__main__':
    result=check()
    print(json.dumps(result,ensure_ascii=False,indent=2))
    sys.exit(int(bool(result['issues'] or result['missing'] or not all(result['resources'].values()))))
