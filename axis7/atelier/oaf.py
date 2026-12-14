"""OAF step 59000. Inference functions ported from the team's audio notebook."""
import numpy as np
import torch
import torch.nn as nn
import torchaudio

device = 'cpu'
USE_AMP = False
MIN_PITCH, MAX_PITCH, N_PITCHES = 21, 108, 88
SR, N_FFT, HOP, N_MELS, FMIN, FMAX = 16000, 2048, 512, 229, 30., 8000.
SEGMENT_SAMPLES = 16 * SR
N_FRAMES = SEGMENT_SAMPLES // HOP
FRAME_RATE = SR / HOP

def peak_normalize(x, target=0.95, eps=1e-8):
    peak = x.abs().max()
    return x if peak < 1e-4 else x / (peak + eps) * target   # skip near-silence

def fix_length(x, n):
    """Pad with zeros or trim to exactly n samples."""
    if x.numel() >= n:
        return x[:n]
    return torch.nn.functional.pad(x, (0, n - x.numel()))



mel_tf = torchaudio.transforms.MelSpectrogram(
    sample_rate=SR, n_fft=N_FFT, hop_length=HOP, f_min=FMIN, f_max=FMAX,
    n_mels=N_MELS, power=2.0, center=True,
).to(device)

@torch.no_grad()
def logmel(wav):
    """wav: (N,) or (B, N) float tensor -> (T, n_mels) or (B, T, n_mels)."""
    wav = wav.to(device)
    m = mel_tf(wav)                                  # (..., n_mels, frames)
    m = torch.log(torch.clamp(m, min=1e-5))          # log compression
    m = m.transpose(-1, -2)                          # (..., frames, n_mels)
    return m[..., : wav.shape[-1] // HOP, :]         # drop the extra centered frame



class ConvStack(nn.Module):
    def __init__(self, n_mels=N_MELS, ch=48, out=768):
        super().__init__()
        self.cnn = nn.Sequential(
            nn.Conv2d(1, ch, 3, padding=1), nn.BatchNorm2d(ch), nn.ReLU(),
            nn.Conv2d(ch, ch, 3, padding=1), nn.BatchNorm2d(ch), nn.ReLU(),
            nn.MaxPool2d((1, 2)), nn.Dropout(0.25),
            nn.Conv2d(ch, 2 * ch, 3, padding=1), nn.BatchNorm2d(2 * ch), nn.ReLU(),
            nn.MaxPool2d((1, 2)), nn.Dropout(0.25))
        self.fc = nn.Sequential(nn.Linear(2 * ch * (n_mels // 4), out), nn.Dropout(0.5))

    def forward(self, x):                                  # x: (B, T, n_mels)
        x = self.cnn(x.unsqueeze(1))                       # (B, C, T, n_mels/4)
        B, C, T, Fq = x.shape
        return self.fc(x.permute(0, 2, 1, 3).reshape(B, T, C * Fq))


class OnsetsAndFrames(nn.Module):
    def __init__(self, ch=48, fc=768, lstm=128, condition_on_onsets=True):
        super().__init__()
        self.condition_on_onsets = condition_on_onsets
        self.register_buffer("feat_mean", torch.tensor(0.0))
        self.register_buffer("feat_std", torch.tensor(1.0))

        def bilstm(i):
            return nn.LSTM(i, lstm, batch_first=True, bidirectional=True)

        self.onset_conv,  self.onset_lstm,  self.onset_out  = ConvStack(ch=ch, out=fc), bilstm(fc), nn.Linear(2 * lstm, N_PITCHES)
        self.offset_conv, self.offset_lstm, self.offset_out = ConvStack(ch=ch, out=fc), bilstm(fc), nn.Linear(2 * lstm, N_PITCHES)
        self.vel_conv,    self.vel_out                      = ConvStack(ch=ch, out=fc), nn.Linear(fc, N_PITCHES)
        self.frame_conv,  self.frame_fc = ConvStack(ch=ch, out=fc), nn.Linear(fc, N_PITCHES)
        self.frame_lstm = bilstm(N_PITCHES * (3 if condition_on_onsets else 1))
        self.frame_out  = nn.Linear(2 * lstm, N_PITCHES)

    def forward(self, feats):                              # feats: (B, T, 229) log-mel
        x = (feats - self.feat_mean) / self.feat_std
        onset  = self.onset_out(self.onset_lstm(self.onset_conv(x))[0])
        offset = self.offset_out(self.offset_lstm(self.offset_conv(x))[0])
        vel    = self.vel_out(self.vel_conv(x))
        act    = torch.sigmoid(self.frame_fc(self.frame_conv(x)))
        if self.condition_on_onsets:
            act = torch.cat([torch.sigmoid(onset).detach(), torch.sigmoid(offset).detach(), act], dim=-1)
        frame = self.frame_out(self.frame_lstm(act)[0])
        return {"onset": onset, "offset": offset, "frame": frame, "velocity": vel}




def decode_notes(onset_p, frame_p, vel_p, onset_thr=0.5, frame_thr=0.5):
    '''Probabilities (T, 88) -> note table (N, 4): start_s, end_s, midi_pitch, velocity (1-127).'''
    T = onset_p.shape[0]
    on = onset_p >= onset_thr
    fr = frame_p >= frame_thr
    prev = np.vstack([np.zeros((1, N_PITCHES), bool), on[:-1]])
    notes = []
    for f0, k in np.argwhere(on & ~prev):                  # rising edge of an onset run
        f1 = f0
        while f1 < T and on[f1, k]:                        # contiguous onset run
            f1 += 1
        peak = f0 + int(np.argmax(onset_p[f0:f1, k]))      # most likely attack frame
        end = f1
        while end < T and fr[end, k] and not on[end, k]:   # sustain until the frame drops or a new onset
            end += 1
        v = int(np.clip(round(float(vel_p[peak, k]) * 128), 1, 127))
        notes.append((peak / FRAME_RATE, end / FRAME_RATE, k + MIN_PITCH, v))
    return np.array(sorted(notes), dtype=np.float64).reshape(-1, 4)

# ------------------------- metrics -------------------------
def window_plan(T_total, win=N_FRAMES, margin=50):
    '''Windows (start, keep_from, keep_to) in frames; the kept parts tile [0, T_total) exactly.'''
    S = win - 2 * margin
    K = 1 if T_total <= win else int(np.ceil((T_total - win) / S)) + 1
    plan = []
    for k in range(K):
        s = k * S
        a = 0 if k == 0 else margin
        b = min(win, T_total - s) if k == K - 1 else win - margin
        plan.append((s, a, b))
    return plan

@torch.no_grad()
def predict_probs(model, wav, batch_windows=8):
    '''1-D waveform at 16 kHz (any length) -> dict of numpy probability rolls (T, 88), T = len // HOP.'''
    model.eval()
    T_total = wav.numel() // HOP
    plan = window_plan(T_total)
    need = plan[-1][0] * HOP + SEGMENT_SAMPLES
    wav = fix_length(wav.float().cpu(), max(need, wav.numel()))
    out = {k: np.zeros((T_total, N_PITCHES), np.float32) for k in ("onset", "offset", "frame", "velocity")}
    for i in range(0, len(plan), batch_windows):
        chunk = plan[i:i + batch_windows]
        x = torch.stack([peak_normalize(wav[s * HOP: s * HOP + SEGMENT_SAMPLES]) for s, _, _ in chunk])
        with torch.autocast(device_type="cuda" if USE_AMP else "cpu", dtype=torch.float16, enabled=USE_AMP):
            o = model(logmel(x))
        probs = {k: torch.sigmoid(o[k].float()).cpu().numpy() for k in out}
        for j, (s, a, b) in enumerate(chunk):
            hi = min(b, T_total - s)
            for k in out:
                out[k][s + a: s + hi] = probs[k][j, a:hi]
    return out
