"""What people really send: any usual video, sound, picture or PDF, of any length. The start is used, nothing is refused for its size."""
from fractions import Fraction
import io
import wave

import numpy as np
import pytest

av = pytest.importorskip('av')
from PIL import Image

from axis7.atelier import api, media
from tests.test_learning import env, new_learner  # noqa: F401


def film(path, box, codec, seconds=3, rate=10, size=(320, 240), sound='pcm_s16le', grey=lambda t: 40+int(10*t)):
    """A small film whose grey level tells the time."""
    with av.open(str(path), 'w', format=box) as out:
        v = out.add_stream(codec, rate=rate)
        v.width, v.height, v.pix_fmt = *size, 'yuvj420p' if codec == 'mjpeg' else 'yuv420p'
        a = out.add_stream(sound, rate=48000) if sound else None
        if a:
            a.layout, a.bit_rate = 'mono', 128000
        for i in range(seconds*rate):
            frame = av.VideoFrame.from_ndarray(np.full((size[1], size[0], 3), min(250, grey(i/rate)), np.uint8), format='rgb24').reformat(format=v.pix_fmt)
            frame.pts, frame.time_base = i, Fraction(1, rate)
            out.mux(v.encode(frame))
        out.mux(v.encode(None))
        if a:
            fmt = a.codec_context.format.name
            step, at = a.codec_context.frame_size or 1024, 0
            tone = np.sin(2*np.pi*440*np.arange(48000*seconds)/48000)*.4
            while at < len(tone):
                x = tone[at:at+step]
                if fmt.startswith('s16'):
                    x = (x*32767).astype(np.int16)
                piece = av.AudioFrame.from_ndarray(x.astype(np.int16 if fmt.startswith('s16') else np.float32)[None], format=fmt, layout='mono')
                piece.sample_rate, piece.pts, piece.time_base = 48000, at, Fraction(1, 48000)
                out.mux(a.encode(piece))
                at += step
            out.mux(a.encode(None))


FILMS = [('mp4', 'libx264', 'aac', 'mov'), ('mov', 'libx264', 'pcm_s16le', 'mov'), ('matroska', 'libx264', 'aac', 'matroska'),
         ('webm', 'libvpx', 'libopus', 'matroska'), ('avi', 'mpeg4', 'pcm_s16le', 'avi'), ('mpegts', 'mpeg2video', 'mp2', 'mpegts'),
         ('asf', 'wmv2', 'wmav2', 'asf'), ('flv', 'flv', 'aac', 'flv')]


def have(*names):
    from av.codec import codecs_available
    return all(n in codecs_available for n in names)


@pytest.fixture
def here(tmp_path, monkeypatch):
    monkeypatch.chdir(tmp_path)
    return tmp_path


@pytest.mark.parametrize('box,codec,sound,kind', FILMS)
def test_every_usual_video_is_read_and_can_be_shown(here, box, codec, sound, kind):
    if not have(codec, sound):
        pytest.skip('Encodeur absent de cette installation')
    from axis7.atelier import worker
    rate = 25 if codec == 'mpeg2video' else 10
    film('clip', box, codec, sound=sound, rate=rate)
    assert media.family(media.first_bytes()) == kind
    seen = list(worker.frames())
    assert len(seen) >= 3*rate-3 and seen[0][1].shape == (240, 320, 3) and seen[-1][1].mean() > seen[0][1].mean()+10
    kept, _ = media.film('made', 2., worker.upright)
    assert 1.6 < kept < 2.1
    with av.open('made', format='mov') as made:
        assert made.streams.video[0].codec_context.name == 'h264' and made.streams.audio[0].codec_context.name == 'aac'
        times = [f.time for f in made.decode(video=0)]
    assert times[0] < .05 and abs(times[-1]-kept) < .1
    kept, whole = media.sound('made', 2.)
    with wave.open('made') as w:
        assert w.getnchannels() == 1 and abs(w.getnframes()/w.getframerate()-2.) < .01 and kept == pytest.approx(2.)


def test_only_the_start_of_a_long_video_is_used(here, monkeypatch):
    from axis7.atelier import worker
    film('clip', 'mp4', 'mpeg4', seconds=90, rate=4, size=(64, 48), sound=None)
    times = [t for t, _ in worker.frames()]
    assert 59 < times[-1] < 60 and worker.seconds_of(dict(mode='piano')) == 60


def test_a_fast_camera_does_not_multiply_the_work(here):
    from axis7.atelier import worker
    film('clip', 'mp4', 'mpeg4', seconds=18, rate=120, size=(64, 48), sound=None)
    assert 18*20 < len(list(worker.frames())) < 18*34
    film('clip', 'mp4', 'mpeg4', seconds=2, rate=60, size=(64, 48), sound=None)
    assert len(list(worker.frames())) == 120                          # a short take is read in full, as before


def test_a_damaged_moment_does_not_lose_the_take(here):
    from axis7.atelier import worker
    film('clip', 'avi', 'mpeg4', seconds=6, rate=10, sound=None)
    data = bytearray(open('clip', 'rb').read())
    data[len(data)//2:len(data)//2+300] = b'\x55'*300
    open('clip', 'wb').write(data)
    assert len(list(worker.frames())) > 25


@pytest.mark.parametrize('head,kind', [(b'#EXTM3U\n', None), (b'<html>', None), (b'ffconcat version 1.0\nfile /etc/passwd\n', None), (b'', None), (b'PK\x03\x04', None),
                                       (b'\0\0\0\x18ftypheic\0\0\0\0mif1heic', 'heif'), (b'\0\0\0\x1cftypqt  \0\0\0\0qt  ', 'mov'), (b'%PDF-1.7', 'pdf')])
def test_the_first_bytes_decide_and_playlists_are_never_opened(head, kind):
    assert media.family(head+b'\0'*40 if kind != 'heif' else head) == kind


# ---------------------------------------------------------------- pictures
def music(size=(1500, 1000)):
    from pathlib import Path
    return Image.open(Path(__file__).resolve().parents[1]/'web/assets/omr/exemple.jpg').convert('RGB').resize(size)


@pytest.mark.parametrize('kind', ['PNG', 'JPEG', 'WEBP', 'BMP', 'GIF', 'TIFF', 'AVIF', 'HEIF', 'PDF'])
def test_every_usual_picture_opens_as_the_same_page(here, kind):
    from axis7.atelier import optical
    page, out = music(), io.BytesIO()
    if kind == 'HEIF':
        pillow_heif = pytest.importorskip('pillow_heif')
        pillow_heif.from_pillow(page).save(out, quality=90)
    elif kind == 'PDF':
        pytest.importorskip('pypdfium2')
        page.save(out, 'PDF', resolution=150)
    else:
        if kind == 'AVIF' and 'AVIF' not in Image.registered_extensions().values():
            pytest.skip('AVIF absent')
        page.save(out, kind)
    (here/'clip').write_bytes(out.getvalue())
    assert media.family(out.getvalue()[:media.HEAD]) in (*media.PICTURES, *media.DOCUMENTS)
    got, pages = optical.open_page()
    assert pages == 1 and got.mode == 'RGB'
    assert np.abs(np.asarray(got.resize(page.size).convert('L'), float)-np.asarray(page.convert('L'), float)).mean() < 9


def test_a_huge_photo_is_reduced_instead_of_refused(here):
    from axis7.atelier import optical
    out = io.BytesIO()
    music((7600, 5000)).save(out, 'PNG', compress_level=1)
    (here/'clip').write_bytes(out.getvalue())
    assert max(optical.open_page()[0].size) == 3000


def test_the_cover_of_a_book_is_skipped_and_the_next_page_can_be_asked(here):
    pytest.importorskip('pypdfium2')
    from axis7.atelier import optical
    out, cover = io.BytesIO(), Image.new('RGB', (1500, 1000), 'white')
    cover.save(out, 'PDF', resolution=150, save_all=True, append_images=[music(), music()])
    (here/'clip').write_bytes(out.getvalue())
    first = optical.read(lambda *a, **k: None)
    assert (first['page'], first['pages']) == (2, 3) and first['parts']
    assert optical.read(lambda *a, **k: None, 3)['page'] == 3
    with pytest.raises(ValueError, match='autre page'):
        optical.read(lambda *a, **k: None, 4)


# ---------------------------------------------------------------- large files, in pieces
def test_pieces_make_one_file_that_belongs_to_one_person(env, tmp_path):  # noqa: F811
    c, _, _ = env
    me, other, uid = new_learner(c, 'A'), new_learner(c, 'B'), 'a'*32
    put = lambda who, start, data: c.put(f'/api/atelier/{who}/envoi/{uid}?debut={start}', content=data)
    assert put(me, 5, b'late').status_code == 409
    assert put(me, 0, b'0123456789').json() == {'size': 10}
    assert put(me, 4, b'abcdefghij').json() == {'size': 14}             # sent again after a cut
    assert put(me, 99, b'x').status_code == 409 and put(other, 14, b'x').status_code == 404
    assert api.parcels.take(me, uid).read_bytes() == b'0123abcdefghij'
    ask = dict(sent=uid, want='video')
    assert c.post(f'/api/atelier/{other}/convertir', json=ask).status_code == 404
    assert c.post(f'/api/atelier/{me}/convertir', json=ask).status_code == 415
    assert c.put(f'/api/atelier/{me}/envoi/../../x', content=b'x').status_code in (404, 405)
    api.parcels.drop(uid)
    assert c.post(f'/api/atelier/{me}/convertir', json=ask).status_code == 404


def test_the_waiting_room_empties_itself(env, monkeypatch):  # noqa: F811
    c, _, _ = env
    me = new_learner(c, 'A')
    for i in range(5):
        assert c.put(f'/api/atelier/{me}/envoi/{i:032x}', content=b'x'*20).status_code == 200
    assert sum(p['learner'] == me for p in api.parcels.known.values()) == 3
    paths = [p['path'] for p in api.parcels.known.values()]
    monkeypatch.setattr(api.Parcels, 'KEEP', -1)
    api.parcels.sweep()
    assert not api.parcels.known and not any(p.exists() for p in paths)


def test_a_video_of_another_kind_is_converted_by_the_real_worker(env, here):  # noqa: F811
    import time
    c, _, _ = env
    me, uid = new_learner(c, 'A'), 'b'*32
    film('source', 'avi', 'mpeg4', seconds=4)
    data = open('source', 'rb').read()
    for at in range(0, len(data), 50000):
        assert c.put(f'/api/atelier/{me}/envoi/{uid}?debut={at}', content=data[at:at+50000]).status_code == 200
    token = c.post(f'/api/atelier/{me}/convertir', json=dict(sent=uid, want='son', longest=3)).json()['token']
    url = f'/api/atelier/{me}/jobs/{token}'
    until = time.time()+90
    while (state := c.get(url).json())['state'] not in ('ready', 'failed') and time.time() < until:
        time.sleep(.2)
    assert state['state'] == 'ready', state
    assert state['result']['seconds'] == 3 and state['result']['whole'] == pytest.approx(4, abs=.2)
    got = c.get(url+'/fichier')
    assert got.status_code == 200 and got.content[:4] == b'RIFF' and len(got.content) == 44+3*44100*2
    assert c.post(url+'/archive').status_code == 422
    path = api.jobs[token]['made']
    c.delete(url)
    from pathlib import Path
    assert not Path(path).exists() and c.get(url+'/fichier').status_code == 404


# ---------------------------------------------------------------- scores
def test_a_long_take_and_a_long_score_are_cut_not_refused():
    import soundfile as sf
    from axis7 import coordination_service as coord
    out = io.BytesIO()
    sf.write(out, np.sin(np.arange(200*16000)/9).astype('float32')*.3, 16000, format='WAV')
    assert coord.read_audio(out.getvalue())[2] == coord.MAX_SECONDS == 180
    notes = [(i*.5, 67) for i in range(3000)]
    inside, after = coord.check_notes(notes, 'violon', 180.)
    assert len(inside)+after == 3000 and inside[-1][0] <= 179.9


def test_a_long_piece_opens_on_its_beginning():
    from axis7.morceaux import api as songs
    parsed = dict(events=[dict(part_id='P', midi_pitch=60+i % 12, start=i, duration=1, staff=1) for i in range(900)])
    assert len(songs.melody(parsed)) == songs.MAX_NOTES
