"""Offline MUSC install. Inputs are the delivered zip and a checkout of MTG/violin-transcription."""
import argparse
import hashlib
from pathlib import Path
import sys
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from axis7.atelier.integrity import KNOWN

REVISION = '17e198cad1f355c566a26a6d58ee0559fd198ffa'
SOURCES = {'LICENSE': '20b067f86de375aae6db0f283ab2e65de24d537733b89bd58432c101259d84cf',
 'musc/model.py': 'a706ca1e4f3356537b263e4cb8fa7a62cd4d9d98d920814c2c8fd53c4c73743a',
 'musc/pathway.py': 'a56bf23ae85137c2bdc4624ae03c2e553da107e276fc7d974e9926d6127c4b58',
 'musc/pitch_estimator.py': '3231c66404c4a70d6f86b3e555cba8a5acff9e80af116671a92b0c215c975521',
 'musc/postprocessing.py': 'efaeca52e99d0f2476ed8590b217a914482dc470cc4b8a7fe6ef7dbfe93ea1d4',
 'musc/representations.py': '5a4f7f98bf3de9e0aa8850ac4b88707b837845797edab47aecd966a0cbb326f6',
 'musc/synchronizer.py': '25d8df4653d819e9c3eba77090d837c5d7c1ca8529ce4917c5f7fc535352c811',
 'musc/transcriber.py': '3a9c3280bcab0d7d58d3fe600d5365d3a5248cead64f6569207f2081606aafd2',
 'musc/violin.json': '31c4d05334095faeff3ba0ab962e2705e38570f2479e19c630fe07a117608965'}
WEIGHTS = ('violin_model.pt', 'musc_urmp_heads (1).pt')


def engine(files):
    """Keep the pinned forward path and Spotify decoder. Omit DTW, MIDI I/O and downloads."""
    def section(module, start, end):
        source = files['musc/' + module + '.py'].decode()
        return source[source.index(start):source.index(end)].rstrip() + '\n\n'

    code = f"""# Local inference subset of MTG/violin-transcription {REVISION}. See LICENSE.
from __future__ import annotations
import os, json, pathlib
import torch, torchaudio, scipy.signal
from torch import nn
from torchaudio.models.conformer import ConformerLayer
"""
    code += files['musc/pathway.py'].decode() + '\n\n'
    code += section('postprocessing', 'def get_inferred_onsets', 'def note_detection_with_onset_offset_regress')
    # The fixed violin config only consumes the MIDI centers, resolution and f0 bin count.
    code += """
class PerformanceLabel:
    def __init__(self, note_min='F#3', note_max='E8', f0_bins_per_semitone=10, **unused):
        assert (note_min, note_max) == ('F#3', 'E8')
        self.midi_centers = np.arange(54, 112)
        self.f0_granularity_c = 100 / f0_bins_per_semitone
        self.f0_centers_c = 1200 * np.log2(440 / 10) - 1500 + np.arange(58 * f0_bins_per_semitone) * self.f0_granularity_c

"""
    code += section('pitch_estimator', 'class PitchEstimator', '    def predict(')
    code += section('transcriber', 'class Transcriber', '    def transcribe(')
    code += section('transcriber', '    def out2note(', "        if postprocessing == 'rebab'")
    code += section('transcriber', "        times_s = output['time']", '    def out2midi(').replace(
        'estimated_notes_with_pitch_bend', 'estimated_notes').replace('note[4]', 'None')
    code += section('synchronizer', 'class Synchronizer', '    def synchronize(')
    code += section('model', 'class FourHeads', '    def load_weight(')
    return code.encode()


def install(archive, source):
    files = {}
    for name, digest in SOURCES.items():
        data = (source / name).read_text(encoding='utf8').rstrip().encode()
        if hashlib.sha256(data).hexdigest() != digest:
            raise ValueError(f'Use revision {REVISION} for {name}')
        files[name] = data
    assets = {'engine.py': engine(files), 'violin.json': files['musc/violin.json'], 'LICENSE': files['LICENSE']}
    with zipfile.ZipFile(archive) as z:
        for name in WEIGHTS:
            entry, = [e for e in z.infolist() if Path(e.filename).name == name]
            if entry.file_size > 250_000_000:
                raise ValueError(name)
            assets[name] = z.read(entry)
    folder = ROOT / 'runtime/atelier/violin'
    for name, data in assets.items():
        digest = hashlib.sha256(data).hexdigest()
        if KNOWN['violin/' + name] != digest:
            raise ValueError(f'Unexpected resource: {name}')
        if (folder / name).exists() and (folder / name).read_bytes() != data:
            raise FileExistsError(folder / name)
    folder.mkdir(exist_ok=True, parents=True)
    for name, data in assets.items():
        if not (folder / name).exists():
            with (folder / name).open('xb') as target:
                target.write(data)
    print(folder)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('archive', type=Path)
    parser.add_argument('source', type=Path)
    args = parser.parse_args()
    install(args.archive, args.source)
