"""Bounded optical review in the disposable worker. No automatic grading or enrolment."""
import base64
import hashlib
import io
import os
from pathlib import Path
import sys

from . import media, meter

ROOT = Path(__file__).resolve().parents[2]
PRODUCER = Path(os.environ.get('DECLIC_OMR_ROOT',ROOT/'runtime/producers/omr-original')).resolve()
OCR = ROOT/'runtime/atelier/optical'
WEIGHTS = {
    'muscima-unet1': '5ed2a9e2b2b9873e6c85bf9d8464b0ebf0c79818ea60c0fab42a610f70c3f057',
    'multimodal-visual': 'd9a7b5fc5a36194f550689310b7210553825072ecf4116e78522b03636e75fcb'
}
ENGLISH = '7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2'


def checkpoint(name):
    return PRODUCER/'checkpoints'/name/'best.pt'


def missing():
    return [name for name in WEIGHTS if not checkpoint(name).is_file()] + (
        [] if (PRODUCER/'src/omr/recognition/visual_pipeline.py').is_file() else ['OMR'])


def verify(path, expected):
    with path.open('rb') as f:
        if hashlib.file_digest(f,'sha256').hexdigest()!=expected:
            raise ValueError('Ressource optique différente de la version validée.')


def embedded_ocr(gray, staves=(), **kwargs):
    """Same two views, TSV thresholds and deduplication as the original CLI adapter."""
    from PIL import Image
    from omr.recognition import region_features as rf
    import tesserocr
    scale=min(3,max(1,2400//max(gray.shape)))
    inputs=[(rf.make_ocr_input(gray,list(staves),scale),35)]
    if staves:
        inputs.append((rf.cv2.resize(gray,None,fx=scale,fy=scale,interpolation=rf.cv2.INTER_CUBIC),60))
    lines=[]
    with tesserocr.PyTessBaseAPI(path=str(OCR),lang='eng',psm=11) as api:
        for image, threshold in inputs:
            api.SetImage(Image.fromarray(image))
            header='level page_num block_num par_num line_num word_num left top width height conf text'.replace(' ','\t')
            tsv=header+'\n'+api.GetTSVText(0)
            for line in rf.parse_tesseract_tsv(tsv,upscale=scale,min_confidence=threshold):
                candidate=rf._classify_text(line)
                if not any(rf._same_line(candidate,old) for old in lines):
                    lines.append(candidate)
    return sorted(lines,key=lambda line:(line.box[1],line.box[0]))


def jpeg_facts(data):
    """Compression process and orientation, read by hand from bounded segments: no general EXIF parser on a stranger's file."""
    process, turn, at = None, 1, 2
    while at+4 <= len(data):
        if data[at] != 0xFF:
            break
        mark = data[at+1]
        if mark == 0xFF:
            at += 1
            continue
        if mark in (0x01, *range(0xD0, 0xD9)):
            at += 2
            continue
        if mark in (0xD9, 0xDA):
            break
        size = int.from_bytes(data[at+2:at+4], 'big')
        part = data[at+4:at+2+size]
        if mark in range(0xC0, 0xD0) and mark not in (0xC4, 0xC8, 0xCC):
            process = mark
        elif mark == 0xE1 and part[:6] == b'Exif\0\0' and part[6:8] in (b'II', b'MM'):
            order = 'little' if part[6:8] == b'II' else 'big'
            whole = lambda i, n: int.from_bytes(part[6+i:6+i+n], order)
            first = whole(4, 4)
            for k in range(min(whole(first, 2), 64)):
                entry = first+2+12*k
                if whole(entry, 2) == 274:
                    turn = whole(entry+8, 2)
                    break
        at += 2+max(size, 2)
    return process, turn if 1 <= turn <= 8 else 1


TURNS = {2: 'FLIP_LEFT_RIGHT', 3: 'ROTATE_180', 4: 'FLIP_TOP_BOTTOM', 5: 'TRANSPOSE', 6: 'ROTATE_270', 7: 'TRANSVERSE', 8: 'ROTATE_90'}


def open_page(longest=3000, pixels=100_000_000, page=0):
    """One upright RGB page, at most `longest` pixels on its long side, and the number of pages of the document."""
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = pixels
    raw = Path('clip').read_bytes()
    image, count = media.picture(raw, longest, page)
    if image is None:
        turn = 1
        if raw[:2] == b'\xff\xd8':
            process, turn = jpeg_facts(raw)
            # Baseline, extended and progressive only. Lossless JPEG has no use here and overflows some decoders when scaled.
            if process not in (0xC0, 0xC1, 0xC2):
                raise ValueError('Format JPEG inhabituel. Refais une photo ou une capture d’écran de la page.')
        try:
            image = Image.open(io.BytesIO(raw), formats=['PNG', 'JPEG', 'WEBP', 'BMP', 'GIF', 'TIFF', 'AVIF'])
            if image.format == 'JPEG':       # far larger than needed: let the decoder skip pixels before anything is allocated
                image.draft('RGB', (2600, 2600) if longest <= 3000 else (longest, longest))
            if image.width*image.height > pixels:
                raise ValueError(f'Cette image est immense. Réduis-la sous {pixels//1_000_000} mégapixels, ou photographie une seule page.')
            count = 1
            image.load()
        except (OSError, SyntaxError, Image.DecompressionBombError) as exc:
            raise ValueError('Cette image est abîmée ou d’un format que je ne connais pas. Refais une photo ou une capture d’écran.') from exc
        if turn in TURNS:
            image = image.transpose(getattr(Image.Transpose, TURNS[turn]))
    if min(image.size) < 80:
        raise ValueError('Cette image est trop petite pour lire des notes. Prends une photo plus grande de la page.')
    image.thumbnail((longest, longest))
    if image.mode.startswith('I;16') or image.mode in ('I', 'F'):          # scanners: sixteen bits of grey
        import numpy as np
        grey = np.asarray(image, dtype=np.float32)
        image = Image.fromarray((255*(grey-grey.min())/max(1., float(np.ptp(grey)))).astype(np.uint8))
    if image.mode in ('RGBA', 'LA', 'P', 'PA'):
        image = image.convert('RGBA')
        image = Image.alpha_composite(Image.new('RGBA', image.size, 'white'), image)
    return image.convert('RGB'), count


CLEAR_CLEF = .62      # measured on 43 test pages: printed pages upright 0.76 to 0.97, upside down 0.35 to 0.58


def set_upright(page, reader):
    """A phone picture may come sideways or upside down. Turn it only when the clefs leave no doubt."""
    import numpy as np
    from PIL import Image

    def look(turn):
        image = page if turn is None else page.transpose(getattr(Image.Transpose, turn))
        prepared = reader.prepare(np.asarray(image.convert('L')))
        return image, prepared, reader.clef_evidence(prepared[0], prepared[1]) if prepared[1] else -1., turn
    here = look(None)
    if here[2] >= CLEAR_CLEF:
        return here
    others = [look(t) for t in (('ROTATE_180',) if here[1][1] else ('ROTATE_90', 'ROTATE_270'))]
    best = max(others, key=lambda x: x[2])
    return best if best[2] >= CLEAR_CLEF and best[2] > here[2]+.15 else here


def read(progress, wanted=None):
    """Notes, rests and rhythm of a printed page. No neural network, so it answers in seconds.

    `wanted`: page of a PDF, from 1. Without it, the first page that holds music: books open on a cover."""
    import numpy as np
    from . import optical_reader as reader, optical_score
    progress('Repérage des portées')
    bar = meter.current()
    bar.start('page')
    number = (wanted or 1)-1
    while True:
        page, pages = open_page(page=number)
        page, (work, staves, scale), evidence, turn = set_upright(page, reader)
        if staves or wanted or number+1 >= min(pages, 12):
            break
        number += 1
    if not staves:
        raise ValueError('Je ne vois pas de lignes de musique. Tiens le téléphone dans le sens de la page, rapproche-toi et évite les ombres.')
    if len(staves) > 24:
        raise ValueError('Trop de portées sur cette image. Photographie une seule page.')
    progress('Lecture des notes et du rythme', portees=len(staves))
    bar.start('staves')
    found = reader.read_page(work, staves, done=bar.at)
    if evidence < .5 and not any(m['status'] == 'complete' for part in found['parts'] for m in part['measures']):
        raise ValueError('Je ne reconnais pas de partition imprimée sur cette image. Cadre une seule page, bien à plat.')
    preview = page.copy()
    preview.thumbnail((1500, 2000))
    ratio = preview.width/page.width/scale
    buf = io.BytesIO()
    preview.save(buf, 'JPEG', quality=80)
    parts, status = [], {}
    for part in found['parts']:
        head = part['headers'][0]
        bars = []
        for m in part['measures']:
            status[m['status']] = status.get(m['status'], 0)+1
            bars.append(dict(text=optical_score.bar_text(m['events']), status=m['status'], voices=m['voices'],
                             deduced=[i for i, e in enumerate(m['events']) if e['deduced']],
                             corners=[[round(x*ratio, 1), round(y*ratio, 1)] for x, y in m['corners']]))
        parts.append(dict(clef=[head['clef']['sign'], head['clef']['step'], head['clef'].get('octave', 0)],
                          clef_read='assumed' not in head['clef'], fifths=head['fifths'], measures=bars))
    spacing = float(np.median([s.spacing for s in staves]))/scale
    return dict(method='lecteur-classique-v1', page=number+1, pages=pages, turned=turn is not None, staves=len(staves), systems=len(found['systems']), meter=list(found['meter']),
                meter_read=found['meter_read'], parts=parts, status=status, small=spacing < 7.5, spacing=round(spacing, 1),
                width=preview.width, height=preview.height, preview=base64.b64encode(buf.getvalue()).decode())


def analyze(progress, wanted=None):
    from PIL import Image
    from axis7.multimodal import omr_adapter
    for name,digest in WEIGHTS.items():
        verify(checkpoint(name),digest)
    os.environ['DECLIC_OMR_ROOT']=str(PRODUCER)
    _,xml,_=omr_adapter.native_modules()
    from omr.recognition import visual_pipeline as vp
    page, _ = open_page(5200, page=(wanted or 1)-1)
    if page.width*page.height > 10_000_000:                            # the most these networks were tried on
        ratio = (10_000_000/(page.width*page.height))**.5
        page = page.resize((int(page.width*ratio), int(page.height*ratio)))
    page.save('page.png')
    if (OCR/'eng.traineddata').exists():
        verify(OCR/'eng.traineddata',ENGLISH)
        sys.path.insert(0,str(OCR/'packages'))
        try:
            import tesserocr
        except (ImportError,OSError):
            pass
        else:
            vp.read_region_text=embedded_ocr
    progress('Repérage des portées et des symboles')
    meter.current().start('symbols')
    result=vp.analyze_visual('page.png','review',max_pages=1,device='cpu',
                             segmentation_checkpoint=checkpoint('muscima-unet1'),
                             multimodal_checkpoint=checkpoint('multimodal-visual'))
    page=result.pages[0]
    if result.model_info['segmentation']['status']!='loaded':
        raise ValueError('Le réseau de segmentation est indisponible.')
    progress('Vérification des régions')
    meter.current().start('regions')
    buf=io.BytesIO()
    with Image.open(Path('review')/page['overlay']) as img:
        img.thumbnail((1450,1800))
        img.convert('RGB').save(buf,'JPEG',quality=87)
    report=dict(status=result.status,staves=len(page['staves']),regions=len(page['regions']),
                accepted=sum(r.get('score') is not None for r in page['regions']),
                symbols=len(page['symbols']),texts=len(page['ocr']),
                models={k:result.model_info[k]['status'] for k in ('segmentation','multimodal','ocr')},
                preview=base64.b64encode(buf.getvalue()).decode())
    from .optical_review import report_for
    report['inspection']=report_for(page)
    if result.score:
        report['xml']=xml.write_musicxml(result.score).decode('utf8')
    return report
