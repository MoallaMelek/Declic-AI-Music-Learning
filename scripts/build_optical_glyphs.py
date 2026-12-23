"""Rasterise fixed SMuFL glyph outlines for the classical score reader. Nothing is fitted.

Outlines come from the music fonts shipped with Verovio (Leipzig, Bravura, Gootville, Leland, all under
the SIL Open Font License 1.1). Petaluma is deliberately left out: it is the unseen style of the evaluation.
"""
import json, re, sys
from pathlib import Path
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT/'runtime/atelier/optical/packages'))
SPACE = 16                       # pixels per staff space in a rectified staff
FONTS = ('Leipzig', 'Bravura', 'Gootville', 'Leland')
GLYPHS = dict(clef_G='E050', clef_C='E05C', clef_F='E062', clef_G8b='E052', clef_G8a='E053', clef_F8b='E064', time_C='E08A', time_cut='E08B',
              head_whole='E0A2', head_half='E0A3', head_black='E0A4',
              flag_up_1='E240', flag_down_1='E241', flag_up_2='E242', flag_down_2='E243', flag_up_3='E244', flag_down_3='E245',
              acc_flat='E260', acc_natural='E261', acc_sharp='E262', acc_dsharp='E263', acc_dflat='E264',
              rest_whole='E4E3', rest_half='E4E4', rest_quarter='E4E5', rest_8='E4E6', rest_16='E4E7', rest_32='E4E8',
              **{f'digit_{n}': f'E08{n}' for n in range(10)})


def main():
    import pymupdf, verovio
    data = Path(verovio.__file__).parent/'data'
    out, names = {}, []
    for font in FONTS:
        for name, code in GLYPHS.items():
            path = data/font/f'{code}.xml'
            if not path.exists():
                print('absent', font, name)
                continue
            d = re.search(r' d="([^"]+)"', path.read_text(encoding='utf8'))[1]
            # 1000 units per em and 4 staff spaces per em: one space is 250 units. Draw 8x8 spaces.
            half, zoom = 1500, 8
            svg = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{2*half}" height="{2*half}" viewBox="0 0 {2*half} {2*half}">'
                   f'<path transform="translate({half},{half}) scale(1,-1)" d="{d}"/></svg>')
            pix = pymupdf.open(stream=svg.encode(), filetype='svg')[0].get_pixmap(
                matrix=pymupdf.Matrix(SPACE/250, SPACE/250), colorspace=pymupdf.csGRAY, alpha=False)
            ink = 255-np.frombuffer(pix.samples, np.uint8).reshape(pix.h, pix.stride)[:, :pix.w]
            ys, xs = np.nonzero(ink > 40)
            y0, y1, x0, x1 = ys.min(), ys.max()+1, xs.min(), xs.max()+1
            origin = half*SPACE/250
            key = f'{name}|{font}'
            out[key] = ink[y0:y1, x0:x1]
            out[key+'|o'] = np.array([x0-origin, y0-origin], np.float32)
            names.append(key)
    np.savez_compressed(ROOT/'axis7/atelier/optical_glyphs.npz', **out)
    print(len(names), 'glyphs', (ROOT/'axis7/atelier/optical_glyphs.npz').stat().st_size, 'bytes')


if __name__ == '__main__':
    main()
