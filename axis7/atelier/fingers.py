"""O05 fixed inference layers and prior context from the team's piano notebook."""
import torch
import torch.nn as nn
import torch.nn.functional as F
import numpy as np

D, T, K = 128, 25, 8
WIN_BEFORE, WIN_AFTER = 18, 6
W_CTX = 2*K + 1
class KeyEncoder(nn.Module):
    '''which key? pitch embedding + (is_black, horizontal position)'''
    def __init__(self):
        super().__init__(); self.pitch = nn.Embedding(128, 32); self.geo = nn.Linear(2, 32)
    def forward(self, pitch, kinfo): return torch.cat([self.pitch(pitch), self.geo(kinfo)], -1)           # [B, 64]

class FrameEncoder(nn.Module):
    '''one frame: 2 hands x 21 landmarks x (x, y, z) + 2 presence flags -> D'''
    def __init__(self, d=D):
        super().__init__(); self.net = nn.Sequential(nn.Linear(2 * 21 * 3 + 2, d), nn.LayerNorm(d), nn.GELU(), nn.Linear(d, d))
    def forward(self, feats, present):
        B, T_ = feats.shape[:2]
        return self.net(torch.cat([feats.reshape(B, T_, -1), present], -1))                                # [B, T, D]

class Heads(nn.Module):
    '''10-way class + auxiliary hand (2) and finger (5) heads'''
    def __init__(self, in_dim):
        super().__init__(); self.body = nn.Sequential(nn.Linear(in_dim, 256), nn.GELU(), nn.Dropout(0.3))
        self.cls = nn.Linear(256, 10); self.hand = nn.Linear(256, 2); self.finger = nn.Linear(256, 5)
    def forward(self, z):
        h = self.body(z); return {"logits": self.cls(h), "hand": self.hand(h), "finger": self.finger(h)}

class GRUModel(nn.Module):
    def __init__(self, d=D):
        super().__init__(); self.fe, self.ke = FrameEncoder(d), KeyEncoder(); self.proj = nn.Linear(d + 64, d)
        self.gru = nn.GRU(d, d, num_layers=2, batch_first=True, bidirectional=True, dropout=0.2); self.heads = Heads(4 * d + 64)
    def forward(self, feats, present, pitch, kinfo):
        k, f = self.ke(pitch, kinfo), self.fe(feats, present)
        x = F.gelu(self.proj(torch.cat([f, k[:, None, :].expand(-1, f.shape[1], -1)], -1)))
        o, _ = self.gru(x)                                                                                  # [B, T, 2D]
        return self.heads(torch.cat([o.mean(1), o.max(1).values, k], -1))

class TCNBlock(nn.Module):
    def __init__(self, d, dil, p=0.1):
        super().__init__(); self.c1 = nn.Conv1d(d, d, 3, padding=dil, dilation=dil); self.c2 = nn.Conv1d(d, d, 3, padding=dil, dilation=dil)
        self.n1, self.n2, self.drop = nn.GroupNorm(1, d), nn.GroupNorm(1, d), nn.Dropout(p)
    def forward(self, x):
        h = self.drop(F.gelu(self.n1(self.c1(x)))); h = self.n2(self.c2(h)); return F.gelu(x + h)

class TCNModel(nn.Module):
    def __init__(self, d=D):
        super().__init__(); self.fe, self.ke = FrameEncoder(d), KeyEncoder(); self.proj = nn.Linear(d + 64, d)
        self.blocks = nn.Sequential(*[TCNBlock(d, dil) for dil in (1, 2, 4, 8)]); self.heads = Heads(2 * d + 64)
    def forward(self, feats, present, pitch, kinfo):
        k, f = self.ke(pitch, kinfo), self.fe(feats, present)
        x = F.gelu(self.proj(torch.cat([f, k[:, None, :].expand(-1, f.shape[1], -1)], -1)))
        o = self.blocks(x.transpose(1, 2)).transpose(1, 2)                                                  # [B, T, D]
        return self.heads(torch.cat([o.mean(1), o.max(1).values, k], -1))

class TransformerModel(nn.Module):
    '''the KEY is a token placed in front of the frame tokens; self-attention lets it look at the frames that matter'''
    def __init__(self, d=D, t=T, layers=3, heads=4):
        super().__init__(); self.fe, self.ke = FrameEncoder(d), KeyEncoder(); self.kproj = nn.Linear(64, d)
        self.pos = nn.Parameter(torch.randn(1, t, d) * 0.02)
        enc = nn.TransformerEncoderLayer(d, heads, dim_feedforward=2 * d, dropout=0.1, batch_first=True, norm_first=True, activation="gelu")
        self.tr = nn.TransformerEncoder(enc, layers, enable_nested_tensor=False); self.heads = Heads(d + 64)
    def forward(self, feats, present, pitch, kinfo):
        k = self.ke(pitch, kinfo); f = self.fe(feats, present) + self.pos
        o = self.tr(torch.cat([self.kproj(k)[:, None, :], f], 1))
        return self.heads(torch.cat([o[:, 0], k], -1))

class FingerPrior(nn.Module):

    def __init__(self, d=128):

        super().__init__()

        # Project the 5 context features into d dimensions
        self.inp = nn.Sequential(
            nn.Linear(5, d),
            nn.LayerNorm(d),
            nn.GELU()
        )

        # Positional information for the 17 context notes
        self.pos = nn.Parameter(
            torch.randn(1, W_CTX, d) * 0.02
        )

        # MIDI pitch embedding
        self.pitch = nn.Embedding(128, 32)

        # Bidirectional GRU over the note context
        self.gru = nn.GRU(
            input_size=d,
            hidden_size=d,
            num_layers=2,
            batch_first=True,
            bidirectional=True,
            dropout=0.2
        )

        # Predict one of the ten fingers
        self.head = nn.Sequential(
            nn.Linear(2 * d + 32, 256),
            nn.GELU(),
            nn.Dropout(0.3),
            nn.Linear(256, 10)
        )


    def forward(self, x, pitch):

        # x: [batch, 17, 5]
        z = self.inp(x) + self.pos

        # Process the note sequence
        out, _ = self.gru(z)

        # Take the representation of the central note
        center = out[:, K]

        # Add the target note's MIDI pitch embedding
        pitch_emb = self.pitch(pitch)

        combined = torch.cat(
            [center, pitch_emb],
            dim=-1
        )

        return self.head(combined)


# ------------------------------------------------------------
# Prediction helpers
# ------------------------------------------------------------
def ctx_generic(P, ON, DU, g, st, en, KBLACK):
    """
    P  : MIDI pitches
    ON : note onset times in seconds
    DU : note durations
    g  : positions of target notes
    st : start position of each target's recording
    en : end position of each target's recording

    Returns:
        [number_of_notes, 17, 5]
    """

    rel = np.arange(-K, K + 1)

    # Positions of the 17 context notes
    raw = g[:, None] + rel[None, :]

    # Do not allow context to cross recording boundaries
    ok = (
        (raw >= st[:, None]) &
        (raw < en[:, None])
    )

    # Clip positions to valid recording boundaries
    idx = np.clip(
        raw,
        st[:, None],
        en[:, None] - 1
    )

    # Five features per context note:
    # 1. Relative pitch (octaves)
    # 2. Relative onset time (seconds)
    # 3. Duration (seconds)
    # 4. Is it a black key?
    # 5. Is this a real context position?

    f = np.stack([
        (P[idx] - P[g][:, None]) / 12.0,

        np.clip(
            ON[idx] - ON[g][:, None],
            -3,
            3
        ),

        np.clip(DU[idx], 0, 3),

        KBLACK[P[idx]],

        ok.astype(np.float32)

    ], axis=-1).astype(np.float32)

    # Padding positions contain zeros
    f[~ok] = 0.0

    # Restore the validity mask after padding
    f[..., 4] = ok.astype(np.float32)

    return f

def assess_fingering(det_p, prior_p, tau, cmin):
    """verdict per note: detector confidence < cmin -> 'uncertain'; else prior probability of the detected finger < tau -> 'review_recommended'"""
    f = det_p.argmax(1); conf = det_p.max(1); ps = prior_p[np.arange(len(f)), f]
    v = np.where(conf < cmin, "uncertain", np.where(ps >= tau, "likely_appropriate", "review_recommended"))
    return v, f, conf, ps
