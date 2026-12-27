"""Contrôle complet, sans rien modifier : fichiers, empreintes, chargement réel de chaque module avec le Python fourni."""
import importlib
import os
from pathlib import Path
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT/'app'
sys.path.insert(0, str(APP))
os.environ.update(DO_NOT_TRACK='1', HF_HUB_OFFLINE='1', DECLIC_OMR_ROOT=str(APP/'runtime/producers/omr-original'))
os.chdir(APP)
problems = []
(ROOT/'progres').mkdir(exist_ok=True)
report = (ROOT/'progres/verification.txt').open('w', encoding='utf8')


def tell(text):
    print(text, flush=True)
    report.write(text+'\n')
    report.flush()


def step(name, action):
    start = time.monotonic()
    try:
        detail = action()
        tell(f'  ok   {name}  {detail or ""}  ({time.monotonic()-start:.1f} s)')
    except BaseException as exc:
        problems.append(name)
        tell(f'  NON  {name}  {type(exc).__name__}: {exc}')


def where(name):
    module = importlib.import_module(name)
    place = Path(getattr(module, '__file__', None) or list(module.__path__)[0]).resolve()
    if not place.is_relative_to(ROOT):
        raise RuntimeError(f'chargé hors du dossier : {place}')


def resources():
    from scripts.check_release import check
    report = check()
    if report['issues'] or report['missing'] or not all(report['resources'].values()):
        raise RuntimeError(str({k: report[k] for k in ('issues', 'missing', 'resources')}))
    return f"{report['verified']} fichiers de modèles conformes"


def inference():
    import torch
    with torch.inference_mode():
        return f'torch {torch.__version__}, somme {float(torch.ones(3, 3).mm(torch.ones(3, 3)).sum()):.0f}'


def notation():
    from axis7.atelier import engraving, optical
    if not engraving.available() or optical.missing():
        raise RuntimeError('ressources de partition absentes')
    sys.path[:0] = [str(APP/'runtime/atelier/engraving/packages'), str(APP/'runtime/atelier/engraving'), str(APP/'runtime/atelier/optical/packages')]
    for name in ('transformers', 'pytorch_lightning', 'pretty_midi', 'music21', 'verovio', 'tesserocr'):
        where(name)


tell(f'{time.strftime("%Y-%m-%d %H:%M")}\n  Python {sys.version.split()[0]}  {sys.executable}\n')
for library in ('fastapi', 'uvicorn', 'httpx', 'multipart', 'numpy', 'scipy', 'sklearn', 'pandas', 'torch', 'torchaudio', 'torchvision', 'av', 'cv2',
                'mediapipe', 'soundfile', 'librosa', 'mido', 'matplotlib', 'PIL', 'yaml', 'pypdfium2'):
    step(library, lambda: where(library))
step('calcul', inference)
step('modèles', resources)
step('partitions', notation)
step('application', lambda: where('axis7.atelier.worker'))
tell('\n  '+('TOUT EST BON.' if not problems else 'À CORRIGER : '+', '.join(problems))+'\n')
sys.exit(bool(problems))
