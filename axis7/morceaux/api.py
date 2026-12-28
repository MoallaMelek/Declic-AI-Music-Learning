"""Songs of one learner and their results. A recording is listened to, then thrown away: only the verdicts stay."""
import json
from datetime import datetime, timezone
from pathlib import Path
import secrets
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Request, Response
from pydantic import BaseModel, ConfigDict, Field

from .. import learning
from ..atelier import api as atelier
from .library import SONGS

router = APIRouter(prefix='/api/morceaux', tags=['morceaux'])
MAX_SONGS, MAX_NOTES, MAX_WAV, MAX_SCORE = 60, 300, 8_100_000, 4_000_000

def now():
    return datetime.now(timezone.utc).isoformat()


def mine(row):
    return dict(id=row['id'], title=row['title'], source='Ajouté par toi', level=0, meter=row['meter'], bpm=row['bpm'],
                notes=json.loads(row['notes']), mine=True, created_at=row['created_at'])


def song_of(db, learner, song):
    if song in SONGS:
        return SONGS[song]
    row = db.execute('SELECT * FROM songs WHERE id=? AND learner=?', (song, learner)).fetchone()
    if not row:
        raise HTTPException(404, 'Morceau introuvable.')
    return mine(row)


def onsets(notes):
    return len({n[0] for n in notes})


def melody(parsed):
    """One finger can play it: the upper staff of the first part, and its highest note at each instant."""
    from ..coordination_service import parts_of
    parts = parts_of(parsed)
    if not parts:
        raise ValueError('Cette partition ne contient aucune note.')
    events = parts[sorted(parts, key=lambda p: list(parts).index(p))[0]]
    staff = min(int(e.get('staff') or 1) for e in events)
    top = {}
    for e in events:
        if int(e.get('staff') or 1) != staff or float(e['duration']) <= 0:
            continue
        if e['start'] not in top or e['midi_pitch'] > top[e['start']]['midi_pitch']:
            top[e['start']] = e
    first = min(top, default=0)
    notes = [[round(float(b-first), 4), round(float(e['duration']), 4), int(e['midi_pitch'])] for b, e in sorted(top.items())]
    if len(notes) < 3:
        raise ValueError('Choisis un morceau d’au moins trois notes.')
    return notes[:MAX_NOTES]                                 # a long piece opens on its beginning


@router.get('/{learner}')
def songs(learner: str, response: Response):
    response.headers['Cache-Control'] = 'no-store'
    with learning.connect() as db:
        learning._learner(db, learner)
        own = [mine(r) for r in db.execute('SELECT * FROM songs WHERE learner=? ORDER BY created_at DESC', (learner,))]
        best = {}
        for r in db.execute("SELECT song, mode, MAX(heard*1.0/total) AS part, heard, total, COUNT(*) AS n FROM plays WHERE learner=? GROUP BY song, mode", (learner,)):
            best.setdefault(r['song'], {})[r['mode']] = dict(heard=r['heard'], total=r['total'], times=r['n'])
        recent = [dict(r) for r in db.execute(
            'SELECT id, created_at, song, title, mode, heard, total FROM plays WHERE learner=? ORDER BY created_at DESC LIMIT 100', (learner,))]
    return dict(songs=[dict(s, best=best.get(s['id'])) for s in [*own, *SONGS.values()]], recent=recent)


@router.post('/{learner}', status_code=201)
async def add(learner: str, request: Request, titre: Annotated[str, Query(min_length=1, max_length=80)],
              tempo: Annotated[float | None, Query(ge=20, le=320)] = None):
    """A corrected scan, or a MusicXML or MIDI file, becomes one of the learner's songs."""
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > MAX_SCORE:
            raise HTTPException(413, 'Fichier trop lourd.')
    data = bytes(data)
    if data[:2] in (b'\xff\xfe', b'\xfe\xff'):              # MusicXML saved in UTF-16 by some programs
        from ..mxl import plain_xml
        try:
            data = plain_xml(data)
        except ValueError as exc:
            raise HTTPException(415, 'Ce fichier est abîmé. Exporte-le de nouveau.') from exc
    kind = '.mid' if data[:4] == b'MThd' else '.mxl' if data[:4] == b'PK\x03\x04' else '.musicxml' if b'<score-partwise' in data[:4096] else None
    if not kind or (kind == '.musicxml' and (b'<!ENTITY' in data.upper() or b'\x00' in data)):
        raise HTTPException(415, 'Choisis un fichier MusicXML ou MIDI.')
    from starlette.concurrency import run_in_threadpool
    return await run_in_threadpool(_add, learner, titre.strip() or 'Mon morceau', data, kind, tempo)


def _add(learner, title, data, kind, tempo):
    from ..coordination_service import read_score, Refused
    try:
        parsed = read_score('partition'+kind, data)
        notes = melody(parsed)
    except Refused as exc:
        raise HTTPException(422, exc.detail) from exc
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    meters, tempos = parsed.get('meters') or [], parsed.get('tempos') or []
    bpm = tempo or (float(tempos[0]['bpm']) if tempos else 90.)
    beats = 4
    if meters:
        m = meters[0]
        beats = max(1, min(12, round(float(m['beats'])*4/float(m['beat_type']))))
    text = json.dumps(notes, separators=(',', ':'))
    with learning.connect(write=True) as db:
        learning._learner(db, learner)
        same = db.execute('SELECT * FROM songs WHERE learner=? AND notes=? AND title=?', (learner, text, title)).fetchone()
        if same:
            return mine(same)
        if db.execute('SELECT COUNT(*) FROM songs WHERE learner=?', (learner,)).fetchone()[0] >= MAX_SONGS:
            raise HTTPException(409, f'Tu as déjà {MAX_SONGS} morceaux. Supprime-en un pour en ajouter.')
        uid = secrets.token_hex(12)
        db.execute('INSERT INTO songs(id,learner,created_at,title,meter,bpm,notes) VALUES(?,?,?,?,?,?,?)',
                   (uid, learner, now(), title, beats, min(240., max(30., bpm)), text))
        return mine(db.execute('SELECT * FROM songs WHERE id=?', (uid,)).fetchone())


@router.delete('/{learner}/{song}')
def remove(learner: str, song: str):
    with learning.connect(write=True) as db:
        if not db.execute('DELETE FROM songs WHERE learner=? AND id=?', (learner, song)).rowcount:
            raise HTTPException(404, 'Morceau introuvable.')
    return {'ok': True}


@router.post('/{learner}/{song}/ecoute', status_code=202)
async def listen(learner: str, song: str, request: Request):
    """One recording of the learner playing this song (WAV made by the page). The job is polled like any other."""
    from starlette.concurrency import run_in_threadpool

    def find():
        with learning.connect() as db:
            learning._learner(db, learner)
            return song_of(db, learner, song)
    chosen = await run_in_threadpool(find)
    data = bytearray()
    async for chunk in request.stream():
        data.extend(chunk)
        if len(data) > MAX_WAV:
            raise HTTPException(413, 'Enregistrement trop long : trois minutes au maximum.')
    if len(data) < 2000 or data[:4] != b'RIFF' or data[8:12] != b'WAVE':
        raise HTTPException(415, 'Enregistrement illisible.')
    token, job = atelier.reserve(learner, chosen['title'][:80])

    def keep(result):
        # The song may have been deleted meanwhile, and an unrecognised take proves nothing: neither is stored.
        if not result['recognised']:
            return
        with learning.connect(write=True) as db:
            if db.execute('SELECT 1 FROM learners WHERE id=?', (learner,)).fetchone():
                save(db, job['id'], learner, chosen, 'joue', result['heard'], result['total'], result)
    job['after'] = keep
    job['future'] = atelier.pool.submit(atelier.run, token, job, {'clip': bytes(data)}, dict(mode='follow', notes=chosen['notes'], bpm=chosen['bpm']))
    return {'token': token}


def save(db, uid, learner, song, mode, heard, total, report):
    db.execute('INSERT INTO plays(id,learner,created_at,song,title,mode,heard,total,report) VALUES(?,?,?,?,?,?,?,?,?)',
               (uid, learner, now(), song['id'], song['title'], mode, heard, total, json.dumps(report)))


class Lesson(BaseModel):
    """The step by step mode, observed by the page itself: which notes came at the first try."""
    model_config = ConfigDict(extra='forbid')
    first_try: list[bool] = Field(min_length=3, max_length=MAX_NOTES)
    with_: Literal['clavier', 'micro'] = Field(alias='with')


@router.post('/{learner}/{song}/apprentissage', status_code=201)
def lesson(learner: str, song: str, body: Lesson):
    with learning.connect(write=True) as db:
        learning._learner(db, learner)
        chosen = song_of(db, learner, song)
        total = onsets(chosen['notes'])
        if len(body.first_try) != total:
            raise HTTPException(422, 'Termine le morceau avant d’enregistrer.')
        uid = secrets.token_hex(16)
        save(db, uid, learner, chosen, 'apprend', sum(body.first_try), total, dict(first_try=body.first_try, **{'with': body.with_}))
    return dict(id=uid, heard=sum(body.first_try), total=total)


def export(db, learner):
    return dict(morceaux=[mine(r) for r in db.execute('SELECT * FROM songs WHERE learner=? ORDER BY created_at', (learner,))],
                essais=[dict(r, report=json.loads(r['report'])) for r in db.execute('SELECT * FROM plays WHERE learner=? ORDER BY created_at', (learner,))])
