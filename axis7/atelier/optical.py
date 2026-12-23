"""Bounded optical review in the disposable worker. No automatic grading or enrolment."""
import base64
import hashlib
import io
import os
from pathlib import Path
import sys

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


def analyze(progress):
    from PIL import Image, ImageOps
    from axis7.multimodal import omr_adapter
    for name,digest in WEIGHTS.items():
        verify(checkpoint(name),digest)
    os.environ['DECLIC_OMR_ROOT']=str(PRODUCER)
    _,xml,_=omr_adapter.native_modules()
    from omr.recognition import visual_pipeline as vp
    with Image.open('clip',formats=['PNG','JPEG']) as img:
        if max(img.size)>5200 or img.width*img.height>10_000_000 or min(img.size)<80:
            raise ValueError('Recadre une seule page lisible, 10 mégapixels maximum.')
        ImageOps.exif_transpose(img).convert('RGB').save('page.png')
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
    result=vp.analyze_visual('page.png','review',max_pages=1,device='cpu',
                             segmentation_checkpoint=checkpoint('muscima-unet1'),
                             multimodal_checkpoint=checkpoint('multimodal-visual'))
    page=result.pages[0]
    if result.model_info['segmentation']['status']!='loaded':
        raise ValueError('Le réseau de segmentation est indisponible.')
    progress('Vérification des régions')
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
