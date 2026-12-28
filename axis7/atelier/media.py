"""What people really send: any usual sound, video or picture. Read here, in the disposable worker, never by the server.

The kind of file comes from its first bytes, not from its name. Only the demuxers listed below are ever opened, on one
local file: no playlist, no address, no reference to another file."""
# Longest part analysed, from the start of the take. Beyond, the rest is left out, never refused.
LONGEST = {'video': 60., 'piano': 180., 'violin': 60.}
HEAD = 4096

_ASF = bytes.fromhex('3026b2758e66cf11a6d900aa0062ce6c')
VIDEO = ('h264', 'hevc', 'mpeg4', 'av1', 'libdav1d', 'vp9', 'libvpx-vp9', 'vp8', 'libvpx', 'mpeg1video', 'mpeg2video', 'mjpeg', 'prores', 'h263',
         'msmpeg4', 'msmpeg4v2', 'msmpeg4v3', 'wmv1', 'wmv2', 'wmv3', 'vc1', 'flv', 'flv1', 'theora', 'dvvideo', 'rawvideo')
DOCUMENTS = ('pdf',)
PICTURES = ('png', 'jpeg', 'webp', 'gif', 'bmp', 'tiff', 'heif', 'avif')


def family(head):
    """Name of the demuxer or of the picture format, from the first bytes. None: not something we open."""
    if head[4:8] == b'ftyp':
        brand = head[8:12]
        kinds = [head[i:i+4] for i in range(8, min(len(head), int.from_bytes(head[:4], 'big') or 32), 4)]
        if brand in (b'avif', b'avis') or b'avif' in kinds:
            return 'avif'
        return 'heif' if any(k in (b'heic', b'heix', b'heim', b'heis', b'mif1', b'msf1') for k in kinds) and b'isom' not in kinds else 'mov'
    if head[4:8] in (b'moov', b'mdat', b'wide', b'free', b'skip'):      # older QuickTime files have no ftyp
        return 'mov'
    if head[:4] == b'RIFF':
        return {b'WAVE': 'wav', b'AVI ': 'avi', b'WEBP': 'webp'}.get(head[8:12])
    for start, name in ((b'\x1aE\xdf\xa3', 'matroska'), (_ASF, 'asf'), (b'FLV\x01', 'flv'), (b'OggS', 'ogg'), (b'fLaC', 'flac'), (b'ID3', 'mp3'),
                        (b'\x89PNG\r\n\x1a\n', 'png'), (b'\xff\xd8\xff', 'jpeg'), (b'GIF8', 'gif'), (b'II*\0', 'tiff'), (b'MM\0*', 'tiff'), (b'caff', 'caf'),
                        (b'#!AMR', 'amr'), (b'\0\0\x01\xba', 'mpeg'), (b'\0\0\x01\xb3', 'mpegvideo'), (b'RF64', 'wav'), (b'.snd', 'au')):
        if head.startswith(start):
            return name
    if head[:4] == b'FORM' and head[8:12] in (b'AIFF', b'AIFC'):
        return 'aiff'
    if head[:2] == b'BM' and len(head) > 30 and int.from_bytes(head[14:18], 'little') in (12, 40, 52, 56, 64, 108, 124):
        return 'bmp'
    if b'%PDF-' in head[:1024]:
        return 'pdf'
    if len(head) > 1 and head[0] == 0xff and head[1] & 0xe0 == 0xe0:
        return 'aac' if head[1] & 0xf6 == 0xf0 else 'mp3'
    for step, first in ((188, 0), (192, 4)):                            # camcorders
        if len(head) > first+2*step and all(head[first+k*step] == 0x47 for k in range(3)):
            return 'mpegts'
    return None


SOUND = ('wav', 'flac', 'mp3', 'aac', 'ogg', 'aiff', 'caf', 'amr', 'au')
MOVIE = ('mov', 'matroska', 'avi', 'asf', 'flv', 'mpeg', 'mpegvideo', 'mpegts', 'ogg')


def first_bytes(path='clip'):
    with open(path, 'rb') as f:
        return f.read(HEAD)


def open_media(path='clip'):
    """PyAV on this one file, with the demuxer its first bytes name."""
    import av
    kind = family(first_bytes(path))
    if kind not in (*SOUND, *MOVIE):
        raise ValueError('Je ne reconnais pas ce fichier. Choisis un son ou une vidéo.')
    # Only the MOV family can point to another file. The FLV reader of FFmpeg 7.0 crashes when it is given options.
    options = {'enable_drefs': '0', 'use_absolute_path': '0', 'protocol_whitelist': 'file'} if kind == 'mov' else {}
    try:
        return av.open(str(path), format=kind, options=options)
    except (av.error.FFmpegError, OSError) as exc:
        raise ValueError('Ce fichier est abîmé ou incomplet. Exporte-le de nouveau, puis réessaie.') from exc


def seconds(stream):
    return float(stream.duration or 0)/1e6


def sound(target, longest, rate=44100, done=lambda share: None):
    """The start of any sound or video as a plain 16-bit mono WAV. Returns (seconds kept, seconds of the file)."""
    import wave
    import av
    import numpy as np
    with open_media() as stream, wave.open(str(target), 'wb') as out:
        if not stream.streams.audio:
            raise ValueError('Cette vidéo n’a pas de son.')
        whole = seconds(stream)
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        resampler, kept, limit = av.AudioResampler(format='s16', layout='mono', rate=rate), 0, int(longest*rate)

        def write(frames):
            nonlocal kept
            for frame in frames:
                data = frame.to_ndarray().ravel()[:limit-kept].astype(np.int16)
                out.writeframes(data.tobytes())
                kept += len(data)
        broken = 0
        packets = stream.demux(audio=0)
        while kept < limit:
            try:
                packet = next(packets)
                decoded = packet.decode()
            except StopIteration:
                write(resampler.resample(None))
                break
            except av.error.FFmpegError:                               # a damaged moment does not lose the take
                broken += 1
                if broken > 50:
                    break
                continue
            for frame in decoded:
                frame.pts = None
                write(resampler.resample(frame))
            done(kept/limit)
        if kept < rate/4:
            raise ValueError('Je n’ai pas trouvé de son dans ce fichier.')
    return kept/rate, max(whole, kept/rate)


def film(target, longest, upright, widest=1280, done=lambda share: None):
    """The start of any video as an ordinary MP4, for a browser that cannot show the original. Returns the same two lengths."""
    import av
    import numpy as np
    from fractions import Fraction
    with open_media() as stream:
        if not stream.streams.video:
            raise ValueError('Ce fichier n’a pas d’image.')
        track, heard = stream.streams.video[0], stream.streams.audio[0] if stream.streams.audio else None
        if track.codec_context.name not in VIDEO:
            raise ValueError('Je ne sais pas lire cette vidéo. Exporte-la en MP4, puis réessaie.')
        whole, first, last, video, audio, turn = seconds(stream), None, -90000, None, None, 0
        track.thread_type = 'AUTO'
        with av.open(str(target), 'w', format='mp4', options={'movflags': 'faststart'}) as out:
            clock, resampler, start_sound, broken = Fraction(1, 90000), None, None, 0
            tracks = [x for x in (track, heard) if x is not None]
            if heard is not None:
                audio = out.add_stream('aac', rate=48000)
                audio.layout = 'mono'
                resampler = av.AudioResampler(format='fltp', layout='mono', rate=48000)
            packets, over = stream.demux(*tracks), False
            waiting = []                                               # sound met before the first picture

            def hear(frame):
                nonlocal start_sound
                if frame.time is None or frame.time < first or frame.time > first+longest:
                    return
                if start_sound is None:
                    start_sound = round((frame.time-first)*48000)
                    hear.at = start_sound
                frame.pts = None
                for piece in resampler.resample(frame):
                    piece.pts, piece.time_base = hear.at, Fraction(1, 48000)
                    hear.at += piece.samples
                    out.mux(audio.encode(piece))
            hear.at = 0
            while not over:
                try:
                    packet = next(packets)
                    frames = packet.decode()
                except StopIteration:
                    break
                except av.error.FFmpegError:
                    broken += 1
                    if broken > 200:
                        break
                    continue
                for frame in frames:
                    if frame.time is None:
                        continue
                    if packet.stream is heard:
                        waiting.append(frame) if first is None else hear(frame)
                        continue
                    if first is None:
                        first, turn = frame.time, upright(frame)
                        w, h = (frame.height, frame.width) if turn % 2 else (frame.width, frame.height)
                        ratio = min(1., widest/max(w, h))
                        size = max(2, int(w*ratio)//2*2), max(2, int(h*ratio)//2*2)
                        video = out.add_stream('libx264', rate=30, options={'preset': 'veryfast', 'crf': '21'})
                        video.width, video.height, video.pix_fmt, video.time_base = *size, 'yuv420p', clock
                        video.codec_context.time_base = clock
                        for old in waiting:
                            hear(old)
                        waiting = []
                    t = frame.time-first
                    if t >= longest:
                        over = True
                        break
                    if round(t*90000) <= last or t*90000-last < 2700:  # 33 pictures a second are plenty
                        continue
                    last = round(t*90000)
                    small = size if not turn % 2 else size[::-1]
                    picture = frame.reformat(*small, format='rgb24').to_ndarray()
                    if turn:
                        picture = np.ascontiguousarray(np.rot90(picture, turn))
                    made = av.VideoFrame.from_ndarray(picture, format='rgb24').reformat(format='yuv420p')
                    made.pts, made.time_base = last, clock
                    out.mux(video.encode(made))
                    done(t/min(longest, whole or longest))
            if video is None:
                raise ValueError('Je n’ai pas pu lire les images de cette vidéo. Exporte-la en MP4, puis réessaie.')
            out.mux(video.encode(None))
            if audio is not None and start_sound is not None:
                out.mux(audio.encode(None))
    kept = last/90000
    return kept, max(whole, kept)


def picture(raw, longest, page=0):
    """(PIL image, pages of the document) for formats Pillow does not open safely by itself. `raw` is already in memory."""
    import io
    from PIL import Image
    kind = family(raw[:HEAD])
    if kind == 'pdf':
        import pypdfium2
        try:
            document = pypdfium2.PdfDocument(raw)
            count = len(document)
            if page >= count:
                raise ValueError('Ce PDF n’a pas d’autre page.')
            sheet = document[page]
            w, h = sheet.get_size()
            if not 20 < min(w, h) < 20000:
                raise ValueError('Cette page est vide.')
            image = sheet.render(scale=longest/max(w, h), may_draw_forms=False).to_pil().convert('RGB')
        except pypdfium2.PdfiumError as exc:
            raise ValueError('Ce PDF ne s’ouvre pas. S’il est protégé par un mot de passe, enlève-le ou fais une capture d’écran.') from exc
        return image, count
    if kind == 'heif':
        try:
            import pillow_heif
        except ImportError as exc:
            raise ValueError('Cet ordinateur ne sait pas ouvrir les photos HEIC. Fais une capture d’écran de la photo, puis choisis-la.') from exc
        try:
            image = pillow_heif.read_heif(io.BytesIO(raw), convert_hdr_to_8bit=True).to_pillow()   # already the right way up
        except (ValueError, EOFError, RuntimeError, SyntaxError) as exc:
            raise ValueError('Cette photo est abîmée. Refais-la ou fais une capture d’écran.') from exc
        return image, 1
    return None, 1

