"""Controlled OMR test pages with exact references. Inference evaluation only, no training.

Each item is one part of a real published score from the music21 corpus archive, freshly typeset by
Verovio. The split is a hash of the work name, decided before any recognition code was written:
works in the test split are never opened while the reader is developed.
"""
import argparse, hashlib, io, json, random, re, sys, zipfile
from pathlib import Path
from xml.etree import ElementTree as ET

ROOT = Path(__file__).resolve().parents[1]
sys.path[:0] = [str(ROOT), str(ROOT/'runtime/atelier/optical/packages')]


def split_of(name):
    work = re.sub(r'[^a-z0-9]', '', Path(name).stem.lower())
    return 'test' if int(hashlib.sha256(('omr-split:'+work).encode()).hexdigest(), 16) % 2 else 'dev'


def works(archive):
    """One entry per distinct work title, so that a duplicated file cannot sit in both splits."""
    seen = {}
    for name in sorted(n for n in archive.namelist() if n.endswith('.mxl') and '/corpus/' in n):
        seen.setdefault(re.sub(r'[^a-z0-9]', '', Path(name).stem.lower()), name)
    return list(seen.values())


def excerpt(xml, rng, bars, piano=False):
    root = ET.fromstring(xml)
    if root.tag != 'score-partwise':
        return None
    parts = root.findall('part')
    chosen = rng.choice(parts)
    if (chosen.find('measure/attributes/staves') is not None) != piano:
        return None
    for p in parts:
        if p is not chosen:
            root.remove(p)
    listing = root.find('part-list')
    for p in list(listing):
        if p.tag != 'score-part' or p.get('id') != chosen.get('id'):
            listing.remove(p)
    for tag in ('credit', 'defaults', 'work', 'identification', 'movement-title'):
        for item in root.findall(tag):
            root.remove(item)
    measures = chosen.findall('measure')
    for m in measures[bars:]:
        chosen.remove(m)
    for m in measures[:bars]:
        for item in list(m):
            if item.tag in ('direction', 'print', 'sound', 'harmony'):  # layout and playback only
                m.remove(item)
        for item in m.findall('attributes/measure-style/..'):
            for style in item.findall('measure-style'):
                item.remove(style)
        for n in m.findall('note'):
            for l in n.findall('lyric'):
                n.remove(l)
            n.attrib.clear()
            if n.find('grace') is not None or n.find('pitch/alter') is not None and '.' in n.findtext('pitch/alter'):
                return None
    return ET.tostring(root, encoding='unicode')


def closed_score(xml, bars):
    """Four published voices on two staves, as in a hymn book or simple piano music: two stems share each staff."""
    root = ET.fromstring(xml)
    parts = root.findall('part')
    if root.tag != 'score-partwise' or len(parts) != 4:
        return None
    voices = [[list(m) for m in p.findall('measure')[:bars]] for p in parts]
    if len({len(v) for v in voices}) != 1 or not voices[0]:
        return None
    out = ET.Element('score-partwise', version='3.1')
    ET.SubElement(ET.SubElement(ET.SubElement(out, 'part-list'), 'score-part', id='P1'), 'part-name').text = 'Piano'
    target, divisions = ET.SubElement(out, 'part', id='P1'), [1]*4
    for i in range(len(voices[0])):
        measure = ET.SubElement(target, 'measure', number=str(i+1))
        for k, v in enumerate(voices):
            for d in [d for item in v[i] if item.tag == 'attributes' for d in item.findall('divisions')]:
                divisions[k] = int(d.text)
        if len(set(divisions)) != 1:
            return None
        for item in voices[0][i]:
            if item.tag == 'attributes':
                keep = ET.SubElement(measure, 'attributes')
                keep.extend(x for x in item if x.tag in ('divisions', 'key', 'time'))
                if i == 0:
                    ET.SubElement(keep, 'staves').text = '2'
                    for number, sign, line in ((1, 'G', 2), (2, 'F', 4)):
                        clef = ET.SubElement(keep, 'clef', number=str(number))
                        ET.SubElement(clef, 'sign').text, ET.SubElement(clef, 'line').text = sign, str(line)
        lengths = []
        for k, v in enumerate(voices):
            if k:
                ET.SubElement(ET.SubElement(measure, 'backup'), 'duration').text = str(lengths[-1])
            total = 0
            for item in v[i]:
                if item.tag in ('backup', 'forward'):
                    return None
                if item.tag != 'note':
                    continue
                if item.find('grace') is not None or item.find('time-modification') is not None or '.' in (item.findtext('pitch/alter') or ''):
                    return None
                if item.find('chord') is None:
                    total += int(item.findtext('duration'))
                note = ET.SubElement(measure, 'note')
                for tag in ('chord', 'pitch', 'rest', 'duration'):
                    note.extend(item.findall(tag))
                ET.SubElement(note, 'voice').text = str(k+1)
                for tag in ('type', 'dot', 'accidental'):
                    note.extend(item.findall(tag))
                ET.SubElement(note, 'stem').text = 'up' if k % 2 == 0 else 'down'
                ET.SubElement(note, 'staff').text = str(k//2+1)
                note.extend(item.findall('beam'))
            lengths.append(total)
        if len(set(lengths)) != 1:
            return None
    return ET.tostring(out, encoding='unicode')


def render(xml, path, font='Leipzig', width=2100, scale=55, zoom=1.6):
    import pymupdf as fitz, verovio
    tk = verovio.toolkit()
    tk.setOptions(dict(pageWidth=width, pageHeight=3500, adjustPageHeight=True, breaks='auto', header='none',
                       footer='none', scale=scale, font=font, svgViewBox=False))
    if not tk.loadData(xml):
        return False
    svg = tk.renderToSVG(1)
    box = re.search(r'class="definition-scale"[^>]*viewBox="([^"]+)"', svg)[1]
    svg = svg.replace('<svg width=', f'<svg viewBox="{box}" width=', 1)
    svg = re.sub('<svg class="definition-scale"[^>]+>', '<g>', svg).replace('</svg>', '</g>', 1)
    svg = svg.replace('currentColor', 'black').replace(' stroke-width=', ' stroke="black" stroke-width=')
    svg = re.sub(r'<g [^>]*class="[^"]*placeholder[^"]*">[^<]*<ellipse [^>]+/>\s*</g>', '', svg)
    pix = fitz.open(stream=svg.encode(), filetype='svg')[0].get_pixmap(matrix=fitz.Matrix(zoom, zoom))
    pix.save(str(path))
    return tk.getPageCount() == 1


def main():
    a = argparse.ArgumentParser(description=__doc__)
    a.add_argument('archive', type=Path)
    a.add_argument('out', type=Path)
    a.add_argument('--split', choices=('dev', 'test'), default='dev')
    a.add_argument('--count', type=int, default=40)
    a.add_argument('--bars', type=int, default=8)
    a.add_argument('--fonts', default='Leipzig')
    a.add_argument('--piano', action='store_true')
    a.add_argument('--closed', action='store_true', help='four-part works on two staves, two voices each')
    a.add_argument('--seed', type=int, default=20261222)
    o = a.parse_args()
    o.out.mkdir(parents=True, exist_ok=True)
    rng = random.Random(f'{o.seed}-{o.split}-{o.piano}'+('-closed' if o.closed else ''))
    from axis7.mxl import read_mxl
    fonts, made = o.fonts.split(','), []
    with zipfile.ZipFile(o.archive) as z:
        names = [n for n in works(z) if split_of(n) == o.split]
        rng.shuffle(names)
        for name in names:
            if len(made) >= o.count:
                break
            try:
                raw = read_mxl(z.read(name))
                xml = closed_score(raw, o.bars) if o.closed else excerpt(raw, rng, o.bars, o.piano)
            except (ValueError, KeyError, ET.ParseError):
                continue
            if not xml:
                continue
            stem = f'{len(made):03d}_{re.sub("[^A-Za-z0-9.-]", "_", Path(name).stem)}'
            font = fonts[len(made) % len(fonts)]
            if not render(xml, o.out/(stem+'.png'), font):
                (o.out/(stem+'.png')).unlink(missing_ok=True)
                continue
            (o.out/(stem+'.musicxml')).write_text(xml, encoding='utf8')
            made.append(dict(item=stem, source=name.split('/corpus/')[1], font=font))
    (o.out/'index.json').write_text(json.dumps(dict(split=o.split, seed=o.seed, items=made), indent=1), encoding='utf8')
    print(len(made), 'items')


if __name__ == '__main__':
    main()
