"""Review-only, single treble staff. Never turn estimated timing into a reference."""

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
