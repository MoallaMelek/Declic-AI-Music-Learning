"""Stage pinned, user-supplied archives without executing project setup or notebooks."""
from pathlib import Path
from zipfile import ZipFile
import argparse
import hashlib
import shutil

ROOT=Path(__file__).resolve().parents[1]/'runtime/atelier'
FILES={
    'source': ('m2source.zip','209df6663efeb576d863760516ae11c115cbf712056a8ca9045cbe50430faec7'),
    'music': ('music21-0ed.zip','fb60660b905af16bf7de30c453a1173fb481e3a8de082abc8b416d3f43a53d83'),
    'weights': ('MIDI2ScoreTF.ckpt','7b8ec6e3da365b97443fb67a8f0b37d63997e93c152d665d43cb2011245db638'),
    'ocr': ('eng.traineddata','7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2')
}


def digest(path):
    with path.open('rb') as f:
        return hashlib.file_digest(f,'sha256').hexdigest()


def install(kind, source):
    name, expected = FILES[kind]
    if digest(source)!=expected:
        raise ValueError('Empreinte différente pour '+name)
    folder=ROOT/('optical' if kind=='ocr' else 'engraving')
    folder.mkdir(exist_ok=True,parents=True)
    if kind=='music':
        with ZipFile(source) as z:
            for member in z.namelist():
                path=Path(member.split('/',1)[-1])
                if not path.parts or path.parts[0]!='music21' or path.suffix!='.py':
                    continue
                target=folder/path
                data=z.read(member)
                if target.exists():
                    if target.read_bytes()!=data:
                        raise FileExistsError(target)
                    continue
                target.parent.mkdir(exist_ok=True,parents=True)
                with target.open('xb') as f:
                    f.write(data)
    if (folder/name).exists():
        if digest(folder/name)!=expected:
            raise FileExistsError(folder/name)
    else:
        with source.open('rb') as src, (folder/name).open('xb') as out:
            shutil.copyfileobj(src,out)
    print('OK',name)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    for key in FILES:
        parser.add_argument('--'+key,type=Path)
    for key,path in vars(parser.parse_args()).items():
        if path:
            install(key,path)
