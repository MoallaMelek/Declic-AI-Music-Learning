"""Public domain tunes, written by hand as `pitch/quarter-notes`. Melody only, chosen for one finger at a time.

`r/2` is a silence: it places an upbeat at the end of its bar. Tunes written in 6/8 or 3/8 count three beats per bar."""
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
                     'r/2 g4/.75 g4/.25 a4/1 g4/1 c5/1 b4/2 g4/.75 g4/.25 a4/1 g4/1 d5/1 c5/2 '
                     'g4/.75 g4/.25 g5/1 e5/1 c5/1 b4/1 a4/1 f5/.75 f5/.25 e5/1 c5/1 d5/1 c5/3'),
    'douce-nuit': ('Douce nuit', 'Franz Xaver Gruber, 1818', 3, 3, 84,
                   'g4/1.5 a4/.5 g4/1 e4/3 g4/1.5 a4/.5 g4/1 e4/3 d5/2 d5/1 b4/3 c5/2 c5/1 g4/3 '
                   'a4/2 a4/1 c5/1.5 b4/.5 a4/1 g4/1.5 a4/.5 g4/1 e4/3 a4/2 a4/1 c5/1.5 b4/.5 a4/1 g4/1.5 a4/.5 g4/1 e4/3 '
                   'd5/2 d5/1 f5/1.5 d5/.5 b4/1 c5/3 e5/3 c5/1.5 g4/.5 e4/1 g4/1.5 f4/.5 d4/1 c4/3'),
    'mary': ('Mary avait un petit agneau', 'Comptine américaine, 1830', 1, 4, 100,
             'e4/1 d4/1 c4/1 d4/1 e4/1 e4/1 e4/2 d4/1 d4/1 d4/2 e4/1 g4/1 g4/2 '
             'e4/1 d4/1 c4/1 d4/1 e4/1 e4/1 e4/1 e4/1 d4/1 d4/1 e4/1 d4/1 c4/4'),
    'bon-tabac': ('J’ai du bon tabac', 'Chanson française, XVIIIe siècle', 1, 4, 104,
                  'c4/1 d4/1 e4/1 c4/1 d4/2 d4/1 e4/1 f4/2 f4/2 e4/2 e4/2 '
                  'c4/1 d4/1 e4/1 c4/1 d4/2 d4/1 e4/1 f4/2 g4/2 c4/4'),
    'london-bridge': ('Le pont de Londres', 'Comptine anglaise', 1, 4, 104,
                      'g4/1.5 a4/.5 g4/1 f4/1 e4/1 f4/1 g4/2 d4/1 e4/1 f4/2 e4/1 f4/1 g4/2 '
                      'g4/1.5 a4/.5 g4/1 f4/1 e4/1 f4/1 g4/2 d4/2 g4/2 e4/1 c4/3'),
    'macdonald': ('Dans la ferme de Mathurin', 'Comptine, « Old MacDonald »', 1, 4, 104,
                  'g4/1 g4/1 g4/1 d4/1 e4/1 e4/1 d4/2 b4/1 b4/1 a4/1 a4/1 g4/3 d4/1 '
                  'g4/1 g4/1 g4/1 d4/1 e4/1 e4/1 d4/2 b4/1 b4/1 a4/1 a4/1 g4/4'),
    'row-boat': ('Rame, rame, rame donc', 'Canon anglais, « Row, Row, Row Your Boat »', 2, 3, 100,
                 'c4/1.5 c4/1.5 c4/1 d4/.5 e4/1.5 e4/1 d4/.5 e4/1 f4/.5 g4/3 '
                 'c5/.5 c5/.5 c5/.5 g4/.5 g4/.5 g4/.5 e4/.5 e4/.5 e4/.5 c4/.5 c4/.5 c4/.5 g4/1 f4/.5 e4/1 d4/.5 c4/3'),
    'au-revoir': ('Ce n’est qu’un au revoir', 'Air écossais, « Auld Lang Syne »', 2, 4, 92,
                  'r/3 c4/1 f4/1.5 f4/.5 f4/1 a4/1 g4/1.5 f4/.5 g4/1 a4/1 f4/1.5 f4/.5 a4/1 c5/1 d5/3 d5/1 '
                  'c5/1.5 a4/.5 a4/1 f4/1 g4/1.5 f4/.5 g4/1 a4/1 f4/1.5 d4/.5 d4/1 c4/1 f4/3 d5/1 '
                  'c5/1.5 a4/.5 a4/1 f4/1 g4/1.5 f4/.5 g4/1 d5/1 c5/1.5 a4/.5 a4/1 c5/1 d5/3 d5/1 '
                  'c5/1.5 a4/.5 a4/1 f4/1 g4/1.5 f4/.5 g4/1 a4/1 f4/1.5 d4/.5 d4/1 c4/1 f4/4'),
    'amazing-grace': ('Amazing Grace', 'Hymne américain, 1835', 2, 3, 84,
                      'r/2 d4/1 g4/2 b4/.5 g4/.5 b4/2 a4/1 g4/2 e4/1 d4/2 d4/1 g4/2 b4/.5 g4/.5 b4/2 a4/1 d5/5 b4/1 '
                      'd5/2 b4/.5 g4/.5 b4/2 a4/1 g4/2 e4/1 d4/2 d4/1 g4/2 b4/.5 g4/.5 b4/2 a4/1 g4/3'),
    'menuet': ('Menuet en sol', 'Christian Petzold, vers 1725', 3, 3, 104,
               'd5/1 g4/.5 a4/.5 b4/.5 c5/.5 d5/1 g4/1 g4/1 e5/1 c5/.5 d5/.5 e5/.5 f#5/.5 g5/1 g4/1 g4/1 '
               'c5/1 d5/.5 c5/.5 b4/.5 a4/.5 b4/1 c5/.5 b4/.5 a4/.5 g4/.5 f#4/1 g4/.5 a4/.5 b4/.5 g4/.5 a4/3 '
               'd5/1 g4/.5 a4/.5 b4/.5 c5/.5 d5/1 g4/1 g4/1 e5/1 c5/.5 d5/.5 e5/.5 f#5/.5 g5/1 g4/1 g4/1 '
               'c5/1 d5/.5 c5/.5 b4/.5 a4/.5 b4/1 c5/.5 b4/.5 a4/.5 g4/.5 a4/1 b4/.5 a4/.5 g4/.5 f#4/.5 g4/3'),
    'greensleeves': ('Greensleeves', 'Air anglais, XVIe siècle', 3, 3, 112,
                     'r/2 a4/1 c5/2 d5/1 e5/1.5 f5/.5 e5/1 d5/2 b4/1 g4/1.5 a4/.5 b4/1 c5/2 a4/1 a4/1.5 g#4/.5 a4/1 b4/2 g#4/1 e4/2 a4/1 '
                     'c5/2 d5/1 e5/1.5 f5/.5 e5/1 d5/2 b4/1 g4/1.5 a4/.5 b4/1 c5/1.5 b4/.5 a4/1 g#4/1.5 f#4/.5 g#4/1 a4/6'),
    'lettre-elise': ('La lettre à Élise, le début', 'Ludwig van Beethoven, 1810', 3, 3, 112,
                     'r/2 e5/.5 d#5/.5 e5/.5 d#5/.5 e5/.5 b4/.5 d5/.5 c5/.5 a4/1.5 c4/.5 e4/.5 a4/.5 b4/1.5 e4/.5 g#4/.5 b4/.5 c5/1.5 e4/.5 e5/.5 d#5/.5 '
                     'e5/.5 d#5/.5 e5/.5 b4/.5 d5/.5 c5/.5 a4/1.5 c4/.5 e4/.5 a4/.5 b4/1.5 e4/.5 c5/.5 b4/.5 a4/3'),
}


def parse(text):
    beat, out = 0., []
    for word in text.split():
        name, sharp, octave, beats = re.fullmatch(r'([a-gr])(#?)(\d?)/([\d.]+)', word).groups()
        if name != 'r':
            out.append([beat, float(beats), STEPS[name]+bool(sharp)+12*(int(octave)+1)])
        beat += float(beats)
    return out


SONGS = {k: dict(id=k, title=t, source=s, level=l, meter=m, bpm=b, notes=parse(n), mine=False) for k, (t, s, l, m, b, n) in sorted(TUNES.items(), key=lambda x: x[1][2])}
