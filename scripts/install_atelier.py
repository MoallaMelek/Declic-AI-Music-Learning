"""Install only the known inference assets from the original team deliveries, offline."""
import argparse
import hashlib
import io
from pathlib import Path
from zipfile import ZipFile
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from axis7.atelier.integrity import LANDMARKS, KNOWN

ROOT = Path(__file__).resolve().parents[1] / 'runtime' / 'atelier'
BUNDLES = {
    'audio': ('transfer-01a25623.zip', '84269f35f7fa3cca025fb596bea2484b0d65cd5be268c72abee4d3125aee569f'),
    'piano': ('wetransfer_context-txt_2026-12-08_1901.zip', 'e18b802c09c2f371b64302738101b9b71625b200754dc01f35462df5637f2275'),
    'guitar': ('wetransfer_tipnet_resnet34_v3-pt_2026-12-14_1210.zip', 'efbdccd8ad104ade6e892d063f295263fd32477f9d9811289dc722314cb012ef'),
    'posture': ('O06.zip', '14abf4e01ba58decd80f85a635206c84e882b58ceec433571e9be0a7fb68ebfd')
}
ALLOW = {
    'audio': ['oaf_key_release_best.pt'],
    'piano': ['m1_best.pt','m2_best.pt','best_model.pt','prior_best.pt','pipeline_config.json'],
    'guitar': ['tipnet_resnet34_v3.pt','guitar_core.py','tipnet.py','guitar_infer.py'],
    'posture': ['model.py','data.py','coach.py','live.py','extract.py','seuils.py','deep_opinion.py',
                'geo_mu.npy','geo_sd.npy','vocab.json','final.json','reseaux_5graines.pt']
}


def put(path, data):
    key = path.relative_to(ROOT).as_posix()
    expected = LANDMARKS.get(key) or KNOWN.get(key)
    if expected and hashlib.sha256(data).hexdigest() != expected:
        raise ValueError('Empreinte inattendue, installation annulée pour ' + key)
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.exists():
        if hashlib.sha256(path.read_bytes()).digest() != hashlib.sha256(data).digest():
            raise ValueError('Fichier différent, conservé : ' + path.name)
        return
    with path.open('xb') as f:
        f.write(data)


def unpack(key, archive):
    for name in archive.namelist():
        base = Path(name).name
        if base in ('piano_deploy.zip','guitar_deploy.zip'):
            with ZipFile(io.BytesIO(archive.read(name))) as sub:
                unpack(key, sub)
        if key == 'piano' and base == 'reach.pkl':
            # Only the pinned, data-only reference table. Reject all object construction.
            import pickle
            import pickletools
            import json
            raw = archive.read(name)
            simple = {'BINGET','BINFLOAT','PROTO','BININT1','STOP','BININT','TUPLE3','FRAME',
                      'MEMOIZE','SETITEMS','EMPTY_DICT','BININT2','SHORT_BINUNICODE','MARK'}
            if (hashlib.sha256(raw).hexdigest()!='7382dc793c056085f612ce4b3da8db9b6877173fa11c3491c7e93f97ba3744ae'
                    or any(op.name not in simple for op,_,_ in pickletools.genops(raw))):
                raise ValueError('Unexpected reach table')
            table=pickle.loads(raw)
            table['range']={str(h)+str(a)+str(b):v for (h,a,b),v in table['range'].items()}
            put(ROOT / key / 'reach.json',json.dumps(table,sort_keys=True).encode())
        if base in ALLOW[key]:
            data = archive.read(name)
            if base == 'deep_opinion.py':
                data = data.replace(b'weights_only=False', b'weights_only=True')
                data = data.replace(b'map_location="cpu")', b'map_location="cpu", weights_only=True)')
            put(ROOT / key / base, data)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('folder', type=Path)
    parser.add_argument('--hand', type=Path)
    parser.add_argument('--pose', type=Path)
    parser.add_argument('--fetch-landmarks', action='store_true',
                        help='Download only missing MediaPipe task bundles from the documented Google URLs.')
    args = parser.parse_args()
    for key,(name,digest) in BUNDLES.items():
        path = args.folder / name
        if not path.exists():
            print('Absent :', name)
            continue
        with path.open('rb') as f:
            if hashlib.file_digest(f, 'sha256').hexdigest() != digest:
                raise ValueError('Archive différente : ' + name)
            with ZipFile(f) as archive:
                unpack(key,archive)
        print(key, 'OK')
    for path,name in [(args.hand,'hand_landmarker.task'), (args.pose,'pose_landmarker_heavy.task')]:
        if path:
            with ZipFile(path) as archive:
                if not any(n.endswith('.tflite') for n in archive.namelist()):
                    raise ValueError(name)
            put(ROOT / name, path.read_bytes())
    if args.fetch_landmarks:
        from urllib.request import urlopen
        for family,variant in [('hand_landmarker','hand_landmarker'),('pose_landmarker','pose_landmarker_heavy')]:
            name = variant+'.task'
            if (ROOT/name).exists():
                continue
            url = f'https://storage.googleapis.com/mediapipe-models/{family}/{variant}/float16/latest/{name}'
            with urlopen(url, timeout=100) as response:
                data = response.read(64_000_001)
            if len(data)>64_000_000:
                raise ValueError('Ressource trop grande.')
            with ZipFile(io.BytesIO(data)) as archive:
                if not any(n.endswith('.tflite') for n in archive.namelist()):
                    raise ValueError(name)
            put(ROOT/name, data)
            print(name, hashlib.sha256(data).hexdigest())


if __name__ == '__main__':
    main()
