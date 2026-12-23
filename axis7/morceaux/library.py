"""Public domain tunes, written by hand as `pitch/quarter-notes`. Melody only, chosen for one finger at a time."""
import re

STEPS = {'c': 0, 'd': 2, 'e': 4, 'f': 5, 'g': 7, 'a': 9, 'b': 11}

#   id: (title, where it comes from, level 1-3, beats per bar, tempo, notes)
TUNES = {
    'gamme': ('La gamme de Do', 'Pour s’échauffer', 1, 4, 72,
              'c4/1 d4/1 e4/1 f4/1 g4/1 a4/1 b4/1 c5/1 c5/1 b4/1 a4/1 g4/1 f4/1 e4/1 d4/1 c4/1'),
    'clair-de-lune': ('Au clair de la lune', 'Chanson française, XVIIIe siècle', 1, 4, 88,
                      'c4/1 c4/1 c4/1 d4/1 e4/2 d4/2 c4/1 e4/1 d4/1 d4/1 c4/4 '
                      'c4/1 c4/1 c4/1 d4/1 e4/2 d4/2 c4/1 e4/1 d4/1 d4/1 c4/4 '
                      'd4/1 d4/1 d4/1 d4/1 a3/2 a3/2 d4/1 c4/1 b3/1 a3/1 g3/4 '
                      'c4/1 c4/1 c4/1 d4/1 e4/2 d4/2 c4/1 e4/1 d4/1 d4/1 c4/4'),
    'twinkle': ('Ah ! vous dirai-je, maman', 'L’air de « Twinkle, Twinkle, Little Star »', 1, 4, 92,
                'c4/1 c4/1 g4/1 g4/1 a4/1 a4/1 g4/2 f4/1 f4/1 e4/1 e4/1 d4/1 d4/1 c4/2 '
                'g4/1 g4/1 f4/1 f4/1 e4/1 e4/1 d4/2 g4/1 g4/1 f4/1 f4/1 e4/1 e4/1 d4/2 '
                'c4/1 c4/1 g4/1 g4/1 a4/1 a4/1 g4/2 f4/1 f4/1 e4/1 e4/1 d4/1 d4/1 c4/2'),
    'frere-jacques': ('Frère Jacques', 'Canon français', 1, 4, 96,
                      'c4/1 d4/1 e4/1 c4/1 c4/1 d4/1 e4/1 c4/1 e4/1 f4/1 g4/2 e4/1 f4/1 g4/2 '
                      'g4/.5 a4/.5 g4/.5 f4/.5 e4/1 c4/1 g4/.5 a4/.5 g4/.5 f4/.5 e4/1 c4/1 '
                      'c4/1 g3/1 c4/2 c4/1 g3/1 c4/2'),
    'pont-avignon': ('Sur le pont d’Avignon', 'Chanson française', 2, 4, 100,
                     'c4/1 c4/1 c4/2 d4/1 d4/1 d4/2 e4/1 f4/1 g4/1 c4/1 b3/1 c4/1 d4/1 g3/1 '
                     'c4/1 c4/1 c4/2 d4/1 d4/1 d4/2 e4/1 f4/1 g4/1 c4/1 d4/1 b3/1 c4/2'),
    'ode-joie': ('Ode à la joie', 'Ludwig van Beethoven, 1824', 2, 4, 100,
                 'e4/1 e4/1 f4/1 g4/1 g4/1 f4/1 e4/1 d4/1 c4/1 c4/1 d4/1 e4/1 e4/1.5 d4/.5 d4/2 '
                 'e4/1 e4/1 f4/1 g4/1 g4/1 f4/1 e4/1 d4/1 c4/1 c4/1 d4/1 e4/1 d4/1.5 c4/.5 c4/2 '
                 'd4/1 d4/1 e4/1 c4/1 d4/1 e4/.5 f4/.5 e4/1 c4/1 d4/1 e4/.5 f4/.5 e4/1 d4/1 c4/1 d4/1 g3/2 '
                 'e4/1 e4/1 f4/1 g4/1 g4/1 f4/1 e4/1 d4/1 c4/1 c4/1 d4/1 e4/1 d4/1.5 c4/.5 c4/2'),
    'vive-le-vent': ('Vive le vent', 'James Lord Pierpont, 1857', 2, 4, 120,
                     'e4/1 e4/1 e4/2 e4/1 e4/1 e4/2 e4/1 g4/1 c4/1.5 d4/.5 e4/4 '
                     'f4/1 f4/1 f4/1.5 f4/.5 f4/1 e4/1 e4/1 e4/.5 e4/.5 e4/1 d4/1 d4/1 e4/1 d4/2 g4/2 '
                     'e4/1 e4/1 e4/2 e4/1 e4/1 e4/2 e4/1 g4/1 c4/1.5 d4/.5 e4/4 '
                     'f4/1 f4/1 f4/1.5 f4/.5 f4/1 e4/1 e4/1 e4/.5 e4/.5 g4/1 g4/1 f4/1 d4/1 c4/4'),
    'anniversaire': ('Joyeux anniversaire', 'Mildred et Patty Hill, 1893', 2, 3, 96,
                     'g4/.75 g4/.25 a4/1 g4/1 c5/1 b4/2 g4/.75 g4/.25 a4/1 g4/1 d5/1 c5/2 '
                     'g4/.75 g4/.25 g5/1 e5/1 c5/1 b4/1 a4/2 f5/.75 f5/.25 e5/1 c5/1 d5/1 c5/3'),
    'douce-nuit': ('Douce nuit', 'Franz Xaver Gruber, 1818', 3, 3, 84,
                   'g4/1.5 a4/.5 g4/1 e4/3 g4/1.5 a4/.5 g4/1 e4/3 d5/2 d5/1 b4/3 c5/2 c5/1 g4/3 '
                   'a4/2 a4/1 c5/1.5 b4/.5 a4/1 g4/1.5 a4/.5 g4/1 e4/3 a4/2 a4/1 c5/1.5 b4/.5 a4/1 g4/1.5 a4/.5 g4/1 e4/3 '
                   'd5/2 d5/1 f5/1.5 d5/.5 b4/1 c5/3 e5/3 c5/1.5 g4/.5 e4/1 g4/1.5 f4/.5 d4/1 c4/5'),
}


def parse(text):
    beat, out = 0., []
    for word in text.split():
        name, octave, beats = re.fullmatch(r'([a-g])(\d)/([\d.]+)', word).groups()
        out.append([beat, float(beats), STEPS[name]+12*(int(octave)+1)])
        beat += float(beats)
    return out


SONGS = {k: dict(id=k, title=t, source=s, level=l, meter=m, bpm=b, notes=parse(n), mine=False) for k, (t, s, l, m, b, n) in TUNES.items()}
