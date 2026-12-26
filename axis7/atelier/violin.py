"""MUSC inference only. Called after worker.provenance checks all installed bytes."""
import importlib.util
import time

import numpy as np
import soundfile as sf
import torch
import torchaudio

from . import meter


def load_model(folder):
    spec = importlib.util.spec_from_file_location('atelier_musc', folder/'engine.py')
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    def read(name):
        return torch.load(folder/name, map_location='cpu', weights_only=True)

    class LocalModel(module.PretrainedModel):
        def load_weight(self, instrument):
            self.load_state_dict(read('violin_model.pt'), strict=True)

    model = LocalModel()
    heads = read('musc_urmp_heads (1).pt')
    if set(heads) != {'note_head', 'offset_head', 'onset_head'}:
        raise ValueError('Têtes URMP incompatibles.')
    for name, state in heads.items():
        getattr(model, name).load_state_dict(state, strict=True)
    return model.requires_grad_(False).eval()


def decode(path):
    try:
        with sf.SoundFile(path) as f:
            sr = f.samplerate
            if (f.channels not in (1, 2) or f.format not in ('WAV', 'WAVEX', 'FLAC', 'MP3')
                    or sr not in (8000, 11025, 12000, 16000, 22050, 24000, 32000, 44100, 48000, 88200, 96000)):
                raise ValueError('Utilise un WAV, FLAC ou MP3 mono ou stéréo à fréquence standard.')
            audio = f.read(30*sr, dtype='float32', always_2d=True).mean(axis=1)
    except sf.LibsndfileError as exc:
        raise ValueError('Fichier audio illisible ou endommagé.') from exc
    if len(audio) < sr/4 or not np.isfinite(audio).all() or np.ptp(audio) < 1e-4:
        raise ValueError('Son trop court, silencieux ou invalide. Choisis une prise de violon seul.')
    wav = torch.from_numpy(audio)
    return torchaudio.functional.resample(wav, sr, 44100) if sr != 44100 else wav


@torch.inference_mode()
def transcribe(path, folder, progress):
    wav = decode(path)
    duration = len(wav)/44100
    progress('Chargement de MUSC')
    model = load_model(folder)
    windows, times = model.read_audio(wav)
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    model.to(device)
    parts = {'note': [], 'onset': []}
    started = time.perf_counter()
    progress('Transcription du violon')
    batches = windows.split(2)
    for i, batch in enumerate(batches):
        batch = batch.to(device)
        std = batch.std(1, keepdim=True)
        with meter.current().layers(model, 1, (.08+.88*i/len(batches), .08+.88*(i+1)/len(batches))):
            out = model((batch-batch.mean(1, keepdim=True))/std.clamp_min(1e-8))
        for key in parts:
            probabilities = out[key].sigmoid()
            probabilities[std[:, 0] <= 1e-8] = 0
            parts[key].append(probabilities.flatten(0, 1).cpu().numpy())
    elapsed = time.perf_counter()-started
    output = {key: np.concatenate(values)[:len(times)] for key, values in parts.items()}
    # Exclusive offsets can point immediately past the final frame.
    output['time'] = np.append(times, duration)
    events = model.out2note(output, postprocessing='spotify', include_pitch_bends=False)
    notes = [dict(start=float(a), end=float(b), pitch=int(p),
                  velocity=int(np.clip(round(127*strength), 1, 127)))
             for a, b, p, strength, _ in events if 0 <= a < b <= duration]
    if not notes:
        raise ValueError('Aucune note exploitable. Essaie un extrait de violon seul.')
    return sorted(notes, key=lambda n: (n['start'], n['pitch'])), duration, round(elapsed, 3), device.type
