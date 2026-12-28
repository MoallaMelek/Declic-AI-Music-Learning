"""Pictures nobody took: each must end quickly with a clear refusal or a normal reading, never a hang or a crash."""
import io
from pathlib import Path
import random
import struct
import time
import zlib

import numpy as np
from PIL import Image
import pytest

from axis7.atelier import optical

SAMPLE = Path(__file__).resolve().parents[1]/'web/assets/omr/exemple.jpg'


@pytest.fixture
def clip(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)

    def put(data):
        (tmp_path/'clip').write_bytes(data)
    return put


def chunk(kind, data):
    return struct.pack('>I', len(data))+kind+data+struct.pack('>I', zlib.crc32(kind+data))


def png(width, height, *extra, body=None):
    body = zlib.compress(b'\0'*((width+1)*min(height, 400)), 9) if body is None else body
    return b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR', struct.pack('>IIBBBBB', width, height, 8, 0, 0, 0, 0))+b''.join(extra)+chunk(b'IDAT', body)+chunk(b'IEND', b'')


def oriented(tag):
    exif = b'Exif\0\0II*\0\x08\0\0\0\x01\0\x12\x01\x03\0\x01\0\0\0'+bytes([tag])+b'\0\0\0\0\0\0\0'
    raw = SAMPLE.read_bytes()
    return raw[:2]+b'\xff\xe1'+struct.pack('>H', len(exif)+2)+exif+raw[2:]


def test_repeated_exif_headers_do_not_hold_the_worker(clip):
    clip(png(400, 400, chunk(b'eXIf', b'Exif\0\0'*1_500_000)))
    start = time.monotonic()
    page, _ = optical.open_page()
    assert page.size == (400, 400) and time.monotonic()-start < 3


def test_lossless_jpeg_is_refused_before_any_decoding(clip, monkeypatch):
    raw = bytearray(SAMPLE.read_bytes())
    at = next(i for i in range(len(raw)) if raw[i] == 0xFF and raw[i+1] in (0xC0, 0xC2))
    raw[at+1] = 0xC3
    clip(bytes(raw))
    monkeypatch.setattr(Image, 'open', lambda *a, **k: pytest.fail('decoder reached'))
    with pytest.raises(ValueError, match='inhabituel'):
        optical.open_page()


@pytest.mark.parametrize('tag,quarter', [(1, 0), (3, 2), (6, 3), (8, 1)])
def test_phone_orientation_is_still_applied(clip, tag, quarter):
    clip(SAMPLE.read_bytes())
    plain = np.asarray(optical.open_page()[0].convert('L'), int)
    clip(oriented(tag))
    assert np.abs(np.asarray(optical.open_page()[0].convert('L'), int)-np.rot90(plain, quarter)).mean() < 1


@pytest.mark.parametrize('data', [png(60000, 60000), png(20000, 20000), png(20, 9000), b'\xff\xd8'+b'\xff'*5000,
                                  b'\xff\xd8'+b'\xff\xe1\0\0'*4000, b'\xff\xd8\xff\xe1\0\x20Exif\0\0II*\0\xff\xff\xff\xff'])
def test_bombs_and_broken_headers_are_refused(clip, data):
    clip(data)
    with pytest.raises((ValueError, OSError, Image.DecompressionBombError)):
        optical.open_page()


def test_damaged_pictures_never_escape_the_known_errors(clip):
    raw, rng, read = SAMPLE.read_bytes(), random.Random(20261223), 0
    for _ in range(60):
        data = bytearray(raw)
        for _ in range(rng.choice((1, 5, 40))):
            data[rng.randrange(2, len(data))] = rng.randrange(256)
        clip(bytes(data[:rng.choice((len(data), len(data)//2, 900))]))
        try:
            optical.open_page()
            read += 1
        except (ValueError, OSError, SyntaxError, Image.DecompressionBombError):
            pass
    assert read


def test_noise_is_not_music(clip):
    out = io.BytesIO()
    Image.fromarray(np.random.default_rng(3).integers(0, 255, (1200, 900), 'uint8')).save(out, 'PNG')
    clip(out.getvalue())
    start = time.monotonic()
    with pytest.raises(ValueError):
        optical.read(lambda *a, **k: None)
    assert time.monotonic()-start < 20
