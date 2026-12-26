"""Optional, local performance-MIDI to written piano score. No network or fitting."""
import ast
import hashlib
import os
from pathlib import Path
import sys
from xml.etree import ElementTree
from zipfile import ZipFile

HOME=Path(__file__).resolve().parents[2]/'runtime/atelier/engraving'
REVISION='115432bda16ca16e0fec2e9465788f2ba369971f'
CHECKPOINT='7b8ec6e3da365b97443fb67a8f0b37d63997e93c152d665d43cb2011245db638'
SOURCE='209df6663efeb576d863760516ae11c115cbf712056a8ca9045cbe50430faec7'


def available():
    return all((HOME/name).exists() for name in ('MIDI2ScoreTF.ckpt','m2source.zip',
                'music21/__init__.py','packages/transformers','packages/pretty_midi'))


def verify(file,expected):
    with file.open('rb') as stream:
        if hashlib.file_digest(stream,'sha256').hexdigest()!=expected:
            raise ValueError('Ressource de notation modifiée.')


def imports(folder):
    """Use audited inference code only. Isolate the pinned libraries in this disposable worker."""
    os.environ.update(HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',USE_TF='0',USE_FLAX='0')
    source=HOME/'m2source.zip'
    verify(source,SOURCE)
    with ZipFile(source) as archive:
        if archive.comment.decode()!=REVISION:
            raise ValueError('Version du convertisseur inconnue.')
        for name in ('config','constants','tokenizer','models/model','models/embedding','models/roformer','score_utils','utils'):
            code=archive.read(f'MIDI2ScoreTransformer-main/midi2scoretransformer/{name}.py').decode()
            if name=='utils':
                # Same inference subset as the colleague's notebook. No evaluation imports.
                tree=ast.parse(code)
                tree.body=[n for n in tree.body if isinstance(n,(ast.Import,ast.Assign)) or
                           isinstance(n,ast.ImportFrom) and n.module in ('tokenizer','score_utils') or
                           isinstance(n,ast.FunctionDef) and n.name in ('quantize_path','infer')]
                code=ast.unparse(tree)
            if name=='models/model':
                # Lightning is used only for hyperparameter serialization and the device property.
                code=code.replace('import pytorch_lightning as pl','').replace('pl.LightningModule','torch.nn.Module')
                code=code.replace('        self.save_hyperparameters()',
                                  '    @property\n    def device(self):\n        return next(self.parameters()).device')
            path=folder/(name+'.py')
            path.parent.mkdir(exist_ok=True,parents=True)
            path.write_text(code,encoding='utf8')
    (folder/'models/__init__.py').touch()
    sys.path[:0]=[str(folder.resolve()),str(HOME),str(HOME/'packages')]
    from config import MyModelConfig
    from models.roformer import Roformer
    from utils import quantize_path
    return MyModelConfig,Roformer,quantize_path


def convert(midi):
    import io
    import mido
    import torch
    from . import meter
    path=HOME/'MIDI2ScoreTF.ckpt'
    bar=meter.current()
    verify(path,CHECKPOINT)
    bar.at(.04)
    with bar.modules(1700,(.04,.4)):
        config,model_class,quantize_path=imports(Path('converter'))
    with torch.serialization.safe_globals([config]):
        state=torch.load(path,weights_only=True,map_location='cpu',mmap=True)
    parameters=state['hyper_parameters']
    model=model_class(**{key:parameters[key] for key in ('enc_configuration','dec_configuration','hyperparameters')})
    model.load_state_dict(state['state_dict'],strict=True)
    model.requires_grad_(False).eval()
    # The upstream greedy decoder uses top-k sampling with k=1.
    torch.manual_seed(0)
    file=Path('performance.mid').resolve()
    file.write_bytes(midi)
    # The converter writes the score one note after the other, 512 steps per passage.
    count=sum(m.type=='note_on' and m.velocity>0 for m in mido.MidiFile(file=io.BytesIO(midi)))
    passages=len(range(0,max(count-64,1),448))
    seen=[0]
    def step(*_):
        seen[0]+=1
        bar.at(.45+.5*seen[0]/(512*passages))
    hook=model.embeddings_dec.register_forward_hook(step)
    with torch.inference_mode():
        result=quantize_path(str(file),model,verbose=False)
    hook.remove()
    bar.at(.96)
    xml=Path('written.musicxml').resolve()
    result.write('musicxml',fp=str(xml),makeNotation=False)
    if xml.stat().st_size>4_000_000:
        raise ValueError('Partition trop longue.')
    raw=xml.read_bytes()
    root=ElementTree.fromstring(raw)
    pitches=root.findall('.//note/pitch')
    if root.tag!='score-partwise' or not pitches:
        raise ValueError('Aucune note écrite.')
    preview=None
    try:
        import base64
        sys.path.insert(0,str(HOME.parent/'optical/packages'))
        import verovio
        renderer=verovio.toolkit()
        renderer.setOptions({'pageWidth':2000,'pageHeight':1900,'adjustPageHeight':True,'header':'none','footer':'none'})
        if renderer.loadData(raw.decode('utf8')):
            svg=renderer.renderToSVG(1).encode('utf8')
            if 100<len(svg)<900_000:
                preview=base64.b64encode(svg).decode('ascii')
    except Exception:
        pass  # Rendering is optional. The MusicXML itself remains usable.
    return dict(preview=preview,xml=raw.decode('utf8'),pitches=len(pitches),measures=len(root.findall('./part[1]/measure')),
                revision=REVISION,checkpoint=CHECKPOINT)
