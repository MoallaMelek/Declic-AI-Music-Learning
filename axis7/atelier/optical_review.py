"""Review-only, single treble staff. Never turn estimated timing into a reference."""
from fractions import Fraction
import re


def report_for(page):
    predictions=[p for r in page['regions'] for p in r.get('predictions',[])]
    rejected=[p for p in predictions if p.get('status')=='uncertain']
    info={'low_confidence':sum(p.get('error','').startswith('Sequence confidence ') for p in rejected),
          'uncertain':len(rejected),'pitches':[]}
    if len(page['staves'])!=1 or len(page['regions'])!=1:
        return info
    from omr.recognition.score_draft import build_score_draft
    staff=page['staves'][0]
    region=page['regions'][0]
    # Clefs and key signatures can yield geometric false positives before the first
    # supported head. Keep inner geometric suggestions for human correction.
    ordered=sorted(region.get('candidates',[]),key=lambda c:c['box'][0]+c['box'][2])
    first=next((i for i,c in enumerate(ordered) if c['origin']=='unet'
                and 'G2' in c['possible_written_pitches']
                and sum(c['box'][::2])/2 >= staff['x_start']+1.5*staff['spacing']),None)
    if first is None or len(ordered)>256:
        return info
    clean=dict(page,regions=[dict(region,candidates=ordered[first:])])
    try:
        draft=build_score_draft('Relecture',[clean],layout='treble',fifths=0,beats=4,beat_type=4,bpm=100)
    except ValueError:
        return info
    if len({e.start for e in draft.events})==len(draft.events) and len(draft.events)<=128:
        info['pitches']=[e.step+str(e.octave) for e in draft.events]
    return info


def reviewed_xml(music,xml,measures,beats,unit):
    """Explicit written pitches with absolute alterations. No inferred tempo or key."""
    if not (1<=beats<=12 and unit in (2,4,8,16)):
        raise ValueError('Indication de mesure invalide.')
    meter=music.Meter(0,beats,unit,'P1')
    events=[]
    bars=[]
    t=Fraction()
    groups=measures.strip().split('|')
    if len(groups)>64:
        raise ValueError('Limite de 64 mesures.')
    for number,group in enumerate(groups,1):
        start=t
        for word in group.split():
            m=re.fullmatch(r'(R|([A-G])([#b]?)([0-8]))/(1|2|4|8|16|32)(\.?)',word)
            if not m or len(events)>=256:
                raise ValueError(f'Mesure {number} : précise chaque durée, par exemple F#4/8 ou R/4. Limite de 256 signes.')
            duration=Fraction(4,int(m[5]))*(Fraction(3,2) if m[6] else 1)
            pitch={}
            if m[1]!='R':
                alter={'#':1,'b':-1,'':0}[m[3]]
                pitch=dict(midi_pitch=music.pitch_number(m[2],int(m[4]),alter),step=m[2],octave=int(m[4]),alter=alter)
            events.append(music.Event(f'r{len(events)}','P1',str(number),1,'1',t,duration,**pitch))
            t+=duration
        partial=number in (1,len(groups)) and 0<t-start<meter.duration
        if not partial and t-start!=meter.duration:
            raise ValueError(f'Mesure {number} : durée incompatible avec {beats}/{unit}.')
        bars.append(music.Measure('P1',str(number),start,t-start,implicit=partial))
    if not any(e.midi_pitch is not None for e in events):
        raise ValueError('Ajoute au moins une note.')
    score=music.Score('Relecture manuelle',(music.Part('P1','Mélodie'),),tuple(events),
        tempos=(),meters=(meter,),clefs=(music.Clef(0,'P1',1,'G',2),),measures=tuple(bars),end_position=t)
    data=xml.write_musicxml(score)
    def timeline(s):
        return [(e.midi_pitch,e.start,e.duration) for e in s.events]
    if timeline(xml.read_musicxml(data))!=timeline(score):
        raise ValueError('La vérification MusicXML a échoué.')
    return data.decode('utf8')
