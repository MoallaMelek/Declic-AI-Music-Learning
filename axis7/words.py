"""Personal sentences. Each one states something true and precise about this person: a delay, a bar, a score, a date.

No network writes here and nothing is random: facts are computed, the most telling one is kept, and its wording is picked
from a hash of the item, so the same page always says the same thing. A sentence whose fact is missing is not written.
Written without gender agreement: the name does not tell it.
"""
from __future__ import annotations

import hashlib
import statistics
from collections import defaultdict
from datetime import datetime

# The plain titles of the interface (web/ds/app.js, TITLES): a test keeps the two lists equal.
TITLES = {'hauteur-comparaison': 'Plus aigu ou plus grave ?', 'hauteur-seuil': 'Finesse d’oreille', 'intervalles': 'Quelle distance entre deux notes ?', 'accords': 'Quelle couleur a cet accord ?',
          'melodies': 'Même mélodie, ou pas ?', 'echo': 'Rejoue ce que tu entends', 'pulsation': 'Garde le tempo', 'rythmes': 'Même rythme, ou pas ?',
          'rythme-echo': 'Tape le rythme', 'lecture': 'Quelle est cette note ?', 'degres': 'Quelle place dans la gamme ?', 'cadences': 'La phrase est-elle finie ?'}


def pick(seed, variants):
    return variants[hashlib.sha256(seed.encode('utf-8')).digest()[0] % len(variants)]


def secs(ms):
    v = f'{abs(ms)/1000:.2f}'.replace('.', ',')
    return f'{v} seconde' if abs(ms) < 2000 else f'{v} secondes'


def title(exercise):
    return f'« {TITLES.get(exercise, exercise)} »'


def pct(p):
    return f'{round(p*100)} %'


def _of(right, n):
    return f'{right} bonne{"s" if right > 1 else ""} réponse{"s" if right > 1 else ""} sur tes {n} dernières'


def _where(notes, code):
    """The place where the delay is worst: a bar when the score names it, else a moment of the recording."""
    side = [n for n in notes if code not in ('retard', 'avance') or (n['offset_ms'] > 0) == (code == 'retard')]
    if len(side) < 4:
        return ''
    bars = defaultdict(list)
    for n in side:
        if n.get('measure'):
            bars[n['measure']].append(abs(n['offset_ms']))
    bars = {k: statistics.median(v) for k, v in bars.items() if len(v) >= 2}
    if bars:
        worst = max(bars, key=bars.get)
        return f', surtout mesure {worst}'
    worst = max(side, key=lambda n: abs(n['offset_ms']))
    return f', surtout autour de la {round(worst["expected_s"])}e seconde'


def strength(history, avoid=()):
    """The exercise that works best lately: at least six answers, at least 80 % right."""
    by = defaultdict(list)
    for h in history:
        if h['exercise'] != 'hauteur-seuil' and h['exercise'] not in avoid:
            by[h['exercise']].append(bool(h['correct']))
    good = [(sum(v[-10:])/len(v[-10:]), len(v), k, sum(v[-10:]), len(v[-10:])) for k, v in by.items() if len(v) >= 6]
    good = [g for g in good if g[0] >= .8]
    return max(good) if good else None


# Why this exercise repairs this fault: a teaching hypothesis, said in one plain sentence.
WHY = {('retard', 'pulsation'): 'Quand la pulsation est dans ta tête, la note suivante est prête à temps.', ('retard', 'lecture'): 'On arrive souvent en retard parce qu’on découvre la note au dernier moment.',
       ('retard', 'rythme-echo'): 'Reproduire un rythme entraîne tes gestes à partir à l’heure.', ('avance', 'rythme-echo'): 'Reproduire des durées exactes apprend à attendre.',
       ('avance', 'pulsation'): 'Tenir une pulsation apprend à laisser chaque note durer.', ('avance', 'rythmes'): 'Comparer deux rythmes aide à sentir une note coupée trop court.',
       ('regularite', 'pulsation'): 'Une pulsation régulière est le meilleur point de départ.', ('regularite', 'rythme-echo'): 'Reproduire un rythme court stabilise ta vitesse.',
       ('regularite', 'rythmes'): 'Entendre une petite différence de rythme aide à garder sa vitesse.', ('reprises', 'rythme-echo'): 'Compter les silences d’un rythme aide à revenir au bon moment.',
       ('reprises', 'pulsation'): 'Garder la pulsation pendant un silence dit quand revenir.', ('reprises', 'rythmes'): 'Entendre un silence de travers aide à le jouer juste.',
       ('rapides', 'rythme-echo'): 'Taper des rythmes serrés installe le geste sans l’instrument.', ('rapides', 'rythmes'): 'Entendre les notes serrées une par une aide à les jouer.',
       ('rapides', 'pulsation'): 'Une pulsation stable évite de courir dans les notes rapides.', ('rapides', 'lecture'): 'Lire plus vite laisse du temps aux doigts.',
       ('sauts', 'intervalles'): 'Reconnaître la distance entre deux notes aide à préparer le saut.', ('sauts', 'echo'): 'Rejouer une mélodie d’oreille habitue la main aux sauts.',
       ('sauts', 'melodies'): 'Suivre le dessin d’une mélodie aide à voir venir les sauts.', ('sauts', 'lecture'): 'Lire l’écart à l’avance laisse le temps de se placer.'}


def for_take(name, take, notes, summary, report, best, history, previous=None, shift=0):
    """What to tell this person about this take: the fact, the link with their history, what helps, what next."""
    code, seed = best['because'], f"{take['id']}:{name}:{best['exercise']}:{shift}"
    d, where, near = secs(summary['median_offset_ms']), _where(notes, code), pct(summary['within_tolerance'])
    crossed = {c['category']: c for c in report['cross']}
    late = [n for n in notes if abs(n['offset_ms']) > 80]
    if code == 'retard':
        first = pick(seed+'a', [f'{name}, tes notes arrivent {d} trop tard{where}.', f'{name}, il te manque {d} pour tomber sur le temps{where}.', f'{d} de retard, {name}{where}.'])
    elif code == 'avance':
        first = pick(seed+'a', [f'{name}, tes notes partent {d} trop tôt{where}.', f'{name}, tu devances le temps de {d}{where}.', f'{d} d’avance, {name}{where} : le temps n’était pas encore là.'])
    elif code in crossed and crossed[code]['mean_abs_ms'] is not None:
        c, what = crossed[code], {'sauts': 'dès que la mélodie saute', 'rapides': 'dans les notes rapides', 'reprises': 'quand tu reprends après un silence'}[code]
        first = pick(seed+'a', [f"{name}, {what}, tu t’écartes de {secs(c['mean_abs_ms'])}. Ailleurs, seulement {secs(c['others_mean_abs_ms'])}.",
                                f"{name}, c’est {what} que ça se joue : {secs(c['mean_abs_ms'])} d’écart, contre {secs(c['others_mean_abs_ms'])} sur le reste."])
    elif code == 'regularite' and summary.get('steady', 0) >= .85:
        first = pick(seed+'a', [f"{name}, d’une note à l’autre tu tiens bien le temps. C’est ta vitesse d’ensemble qui bouge{where}.", f"{name}, {pct(summary['steady'])} de tes notes s’enchaînent sans accroc, mais la prise accélère et ralentit{where}."])
    elif code == 'regularite':
        first = pick(seed+'a', [f'{name}, {len(late)} de tes {len(notes)} notes tombent à côté du temps{where}.', f'{name}, {near} de tes notes sont au bon moment. Les autres partent tantôt trop tôt, tantôt trop tard{where}.'])
    else:
        first = pick(seed+'a', [f'{name}, rien à corriger sur cette prise : {near} de tes notes sont au bon moment.', f'Belle prise, {name} : {near} de notes au bon moment.'])
    r, t = best['record'], title(best['exercise'])
    if history is None:
        link = 'Je ne connais pas ton parcours : ce conseil est le même pour tout le monde.'
        mood = 'inconnu'
    elif not r['answers']:
        link, mood = pick(seed+'b', [f'Tu n’as jamais essayé {t}. C’est justement ce qui t’aiderait.', f'{t} : pas une seule réponse de ta part pour l’instant. On ouvre cette porte ?']), 'nouveau'
    elif r['recent'] >= 3 and r['right']/r['recent'] <= .55:
        if code:
            link = pick(seed+'b', [f"Ce n’est pas une surprise : à {t}, tu as {_of(r['right'], r['recent'])}. Ça se travaille.", f"Ça colle avec ton parcours : {t} te résiste encore, {_of(r['right'], r['recent'])}.",
                                   f"Rien d’étonnant, c’est ton terrain difficile : {_of(r['right'], r['recent'])} à {t}. C’est là que tu as le plus à gagner."])
        else:
            link = pick(seed+'b', [f"Ton point le plus fragile est ailleurs : {t}, {_of(r['right'], r['recent'])}.", f"Profites-en pour reprendre {t} : {_of(r['right'], r['recent'])}."])
        mood = 'attendu'
    elif r['recent'] >= 3 and r['right']/r['recent'] >= .8:
        link, mood = pick(seed+'b', [f"C’est étonnant de ta part : à {t}, tu as {_of(r['right'], r['recent'])}. Tu sais le faire, il reste à le garder instrument en main.", f"D’habitude tu tiens bien : {_of(r['right'], r['recent'])} à {t}. Reprends la prise un peu plus lentement."] if code else [f"Tu peux viser plus haut : {_of(r['right'], r['recent'])} à {t}."]), 'surprenant'
    else:
        link, mood = pick(seed+'b', [f"À {t}, tu en es à {r['right']} sur {r['recent']} : c’est en train de venir.", f"Tu as commencé à le travailler : {r['right']} sur {r['recent']} à {t}."]), 'en-cours'
    more = []
    if previous:
        gain = abs(previous['median_offset_ms'])-abs(summary['median_offset_ms'])
        if gain >= 25:
            more.append(f"Tu gagnes {secs(gain)} sur ton essai {previous['attempt']}.")
        elif gain <= -25:
            more.append(f"Ton essai {previous['attempt']} était plus près du temps, de {secs(gain)}.")
    s = strength(history, avoid=(best['exercise'],)) if history else None
    if s:
        more.append(pick(seed+'c', [f'Tu as un appui solide : {title(s[2])}, {s[3]} sur {s[4]}.', f'Ne perds pas de vue ce qui marche : {s[3]} sur {s[4]} à {title(s[2])}.']))
    if best['p'] is not None:
        chance = pct(best['p'])
        next_ = pick(seed+'d', [f"Commence par {t}, niveau {best['level']}. Je te donne {chance} de chances de réussir.", f"Prochaine étape : {t}, niveau {best['level']}. Ta chance de réussir est de {chance}."])
    else:
        next_ = f"Commence par {t}, niveau {best['level']}."
    return dict(fact=first, link=link, more=more, why=WHY.get((code, best['exercise'])), next=next_, mood=mood)


# ---------------------------------------------------------------- during a lesson
def _when(iso, now):
    return (now-datetime.fromisoformat(iso)).total_seconds()/86400


# With two possible answers, « A taken for B » says nothing more than « wrong ».
TWO = {'hauteur-comparaison', 'hauteur-seuil', 'melodies', 'rythmes'}


def after_answer(item_id, name, exercise, level, correct, error, response_ms, history, now, spoken=()):
    """One precise remark after an answer, or None. `history` holds the earlier answers; `spoken` the kinds just used."""
    same = [h for h in history if h['exercise'] == exercise]
    here = [h for h in same if h['level'] == level]
    t, found = title(exercise), []
    seq = [bool(h['correct']) for h in here]+[bool(correct)]
    if not correct and error and exercise not in TWO and not (exercise == 'accords' and level == 1):
        times = 1+sum(1 for h in same[-40:] if (h.get('result') or {}).get('error_key') == error)
        if times >= 2 and ' pris pour ' in error:
            a, b = (x.strip().lower() for x in error.split(' pris pour ', 1))
            found.append(('confusion', [f'{name}, c’est la {times}e fois que tu entends « {b} » quand c’est « {a} ». Compare-les juste après.', f'Ces deux-là te jouent des tours, {name} : « {a} » et « {b} », {times} fois déjà.']))
        elif times >= 2 and ' lu comme ' in error:
            a, b = (x.strip() for x in error.split(' lu comme ', 1))
            found.append(('confusion', [f'{name}, c’est la {times}e fois que tu lis « {b} » à la place de « {a} ». Repère sa ligne une bonne fois.']))
        elif times >= 3:
            found.append(('confusion', [f'{name}, la même erreur revient pour la {times}e fois à {t}.']))
    if correct and len(seq) >= 4 and not any(seq[-4:-1]):
        k = next((i for i, v in enumerate(reversed(seq[:-1])) if v), len(seq)-1)
        found.append(('deblocage', [f'{k} erreurs de suite, et ça y est, {name}. C’est exactement comme ça qu’on apprend.', f'Tu ne lâches pas, {name} : {k} essais ratés d’affilée ici, puis celui-ci.']))
    if correct and not any(seq[:-1]) and len(seq) > 1 and len(seq) < 4:
        found.append(('premiere', [f'Ta toute première réussite à {t}, niveau {level}, {name}.']))
    if len(seq) >= 20:
        new, old = sum(seq[-10:]), sum(seq[-20:-10])
        if new-old >= 3:
            found.append(('progres', [f'{name}, {new} sur tes 10 dernières ici, contre {old} sur les 10 d’avant.', f'Ça monte, {name} : de {old} à {new} sur 10 à {t}.']))
        elif old-new >= 3:
            found.append(('baisse', [f'{name}, tu faisais {old} sur 10 ici, tu es à {new}. Ralentis un peu, réécoute avant de répondre.']))
    pace = [h['response_ms'] for h in same if h.get('response_ms')][-20:]
    if response_ms and len(pace) >= 6:
        usual = statistics.median(pace)
        s = lambda v: f'{v/1000:.1f}'.replace('.', ',')
        if usual < 2000 or response_ms < 800:                 # a click, not a thought: nothing to say about it
            pass
        elif correct and response_ms < .6*usual:
            found.append(('rapide', [f'{name}, {s(response_ms)} s pour répondre, contre {s(usual)} s d’habitude. Ton oreille va plus vite.']))
        elif not correct and response_ms < .5*usual:
            found.append(('presse', [f'Tu as répondu en {s(response_ms)} s, {name}. D’habitude tu prends {s(usual)} s, et ça te réussit mieux.']))
    if correct and len(seq) >= 5 and all(seq[-5:]):
        k = next((i for i, v in enumerate(reversed(seq)) if not v), len(seq))
        found.append(('serie', [f'{k} de suite à {t}, {name}. Le niveau {level} est presque à toi.', f'{name}, {k} bonnes réponses sans une faute ici.']))
    if same and _when(same[-1]['answered_at'], now) >= 5:
        gap = round(_when(same[-1]['answered_at'], now))
        found.append(('retour', [f'{gap} jours sans toucher à {t}, et c’est toujours là, {name}.'] if correct else [f'{gap} jours sans {t}, {name} : c’est normal que ça ait un peu filé.']))
    total = len(history)+1
    if total % 50 == 0:
        found.append(('cap', [f'C’est ta {total}e réponse, {name}.']))
    fresh = [f for f in found if f[0] not in spoken] or []
    if not fresh:
        return None
    kind, variants = fresh[0]
    return dict(kind=kind, text=pick(item_id+kind, variants))


# ---------------------------------------------------------------- on the home page
def today(name, history, now, mastery=None):
    """Up to three precise remarks to open the day."""
    if not history:
        return []
    out, by = [], defaultdict(list)
    for h in history:
        if h['exercise'] != 'hauteur-seuil':
            by[(h['exercise'], h['level'])].append(h)
    gap = round(_when(history[-1]['answered_at'], now))
    last_day = history[-1]['answered_at'][:10]
    day = [h for h in history if h['answered_at'][:10] == last_day]
    right = sum(bool(h['correct']) for h in day)
    if gap >= 3:
        out.append(dict(kind='retour', text=f'{name}, {gap} jours sans jouer. La dernière fois, tu en étais à {right} bonne{"s" if right > 1 else ""} réponse{"s" if right > 1 else ""} sur {len(day)}.'))
    elif len(day) >= 4:
        out.append(dict(kind='hier', text=f'{name}, ta dernière journée : {right} sur {len(day)}'+(', une très bonne séance.' if right/len(day) >= .8 else ', une séance qui fait progresser.' if right/len(day) < .5 else '.')))
    near = []
    for (e, l), rows in by.items():
        last, state = rows[-10:], (mastery or {}).get((e, l)) or {}
        k = sum(bool(h['correct']) for h in last)
        if state.get('status') != 'maitrise' and not state.get('covered_by') and len(last) >= 6 and .6 <= k/len(last) < .8:
            near.append((k/len(last), e, l, k, len(last)))
    if near:
        _, e, l, k, n = max(near)
        out.append(dict(kind='proche', text=f'Tu es tout près du but à {title(e)}, niveau {l} : {k} sur {n}. Il faut 8 sur 10.', exercise=e, level=l))
    recent, errors = history[-60:], defaultdict(int)
    for h in recent:
        key = (h.get('result') or {}).get('error_key')
        if key and ' pris pour ' in key and h['exercise'] not in TWO and not (h['exercise'] == 'accords' and h['level'] == 1):
            errors[(h['exercise'], key)] += 1
    if errors:
        (e, key), n = max(errors.items(), key=lambda x: x[1])
        if n >= 3:
            a, b = (x.strip().lower() for x in key.split(' pris pour ', 1))
            out.append(dict(kind='confusion', text=f'Ta confusion du moment : « {a} » que tu entends comme « {b} », {n} fois récemment.', exercise=e))
    s = strength(history)
    if s:
        out.append(dict(kind='force', text=f'Ce qui marche le mieux chez toi : {title(s[2])}, {s[3]} sur {s[4]}.'))
    return out[:3]


def reason(exc):
    """The message of an error, without the folders of this computer."""
    name = getattr(exc, 'filename', None)
    return f'file not installed: {str(name).replace(chr(92), "/").rsplit("/", 1)[-1]}' if name else str(exc)
