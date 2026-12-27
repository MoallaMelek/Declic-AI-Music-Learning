"""Prépare DeclicProject.zip à côté du dossier. Jamais dedans : le code d'accès en ligne, les journaux, les anciennes copies."""
from pathlib import Path
import os
import shutil
import sqlite3
import sys
import tempfile
import time
import zipfile

ROOT = Path(__file__).resolve().parents[1]
PRIVATE = {'ACCES-PRIVE.txt', 'reprise.json', 'statut.json', 'statut.tmp', 'journal.log', 'application.log', 'controle.json', 'offres.json'}
STORED = {'.pt', '.ckpt', '.zip', '.mp4', '.png', '.jpg', '.gz', '.task', '.npz', '.pdf', '.webp', '.flac', '.whl'}


def wanted(path, progress):
    parts = path.parts
    if '__pycache__' in parts or path.suffix in ('.pyc', '.part'):
        return False
    if parts[0] == 'recherche' and parts[1] in ('jeux-de-donnees', 'anciens-modeles') and path.name != 'LISEZMOI.txt':
        return False                                   # données d'autres équipes, et poids que l'application n'utilise pas
    if parts[0] == 'progres':
        if path.name in PRIVATE or parts[1] in ('commandes', 'sauvegardes', 'laboratoire') or path.suffix.startswith('.sqlite'):
            return False
        return progress
    return True


def main():
    answer = input('Mettre tes profils et tes progrès dans le zip ? (o = oui, n = le destinataire commence à zéro) : ').strip().lower()
    progress = not answer.startswith('n')
    target, part = ROOT.parent/'DeclicProject.zip', ROOT.parent/'DeclicProject.zip.part'
    files = [p for p in ROOT.rglob('*') if p.is_file() and wanted(p.relative_to(ROOT), progress)]
    size = sum(p.stat().st_size for p in files)
    if shutil.disk_usage(ROOT.parent).free < size*1.05:
        raise SystemExit(f'Pas assez de place : il faut {size/1e9:.1f} Go libres.')
    print(f'{len(files)} fichiers, {size/1e9:.1f} Go. Quelques minutes…', flush=True)
    done, shown = 0, -1
    with zipfile.ZipFile(part, 'w', zipfile.ZIP_DEFLATED, compresslevel=5, strict_timestamps=False) as z:
        for p in files:
            z.write(p, Path('DeclicProject')/p.relative_to(ROOT), zipfile.ZIP_STORED if p.suffix.lower() in STORED else zipfile.ZIP_DEFLATED)
            done += p.stat().st_size
            if done*100//size != shown:
                shown = done*100//size
                print(f'\r  {shown} %', end='', flush=True)
        base = ROOT/'progres/donnees/learning.sqlite'
        if progress and base.is_file():                 # copie cohérente, même si DÉCLIC est ouvert
            with tempfile.TemporaryDirectory() as folder:
                copy = Path(folder)/'learning.sqlite'
                a, b = sqlite3.connect(base.as_uri()+'?mode=ro', uri=True), sqlite3.connect(copy)
                a.backup(b)
                b.close()
                a.close()
                z.write(copy, 'DeclicProject/progres/donnees/learning.sqlite')
    print('\r  Contrôle du zip…', flush=True)
    with zipfile.ZipFile(part) as z:
        bad = z.testzip()
    if bad:
        part.unlink()
        raise SystemExit('Zip abîmé : '+bad)
    os.replace(part, target)
    print(f'\n  Prêt : {target}\n  Taille : {target.stat().st_size/1e9:.2f} Go · {time.strftime("%H:%M")}\n')


if __name__ == '__main__':
    try:
        main()
    except SystemExit as stop:
        print(stop)
        sys.exit(1)
