"""Ahmed, Molka and Youssef: three SIMULATED learners, to try DÉCLIC as somebody else.

They are not people. Their answers were produced by axis7.sim_learners through DÉCLIC's real routes on a simulated clock:
real questions, real marking, real predictions stored before each answer. The interface says « Profil simulé » wherever
they appear, and they are never used to judge a model.

`install` adds them once to the learner database; a profile the user deletes does not come back. `python -m
axis7.simulated out.json.gz db…` builds the bundle from the simulation databases.
"""
from __future__ import annotations

import gzip
import json
import logging
import sqlite3
import sys
from pathlib import Path

from . import identity, learning
from .data import ROOT

BUNDLE = ROOT/'data'/'profils-simules.json.gz'
VERSION = 'profils-simules-v1'
TABLES = ('sessions', 'items', 'dl_predictions', 'mm_predictions', 'council_predictions')
WHO = {'Ahmed': ('piano', '4826', 'Tient très bien le tempo. Les accords et les mélodies lui résistent encore.'),
       'Molka': ('autre', '7391', 'Pratique depuis longtemps. Presque tout est solide, la lecture un peu moins.'),
       'Youssef': ('guitare', '2580', 'Commence la musique. Garder le tempo est son point faible.')}


def build(target, databases):
    people = []
    for path in databases:
        conn = sqlite3.connect(f'file:{Path(path).as_posix()}?mode=ro', uri=True); conn.row_factory = sqlite3.Row
        learner = conn.execute('SELECT * FROM learners').fetchone()
        name = learner['name'].removeprefix('SYNTHÉTIQUE ')
        new, old = f'apprenant-simule-{name.lower()}', learner['id']
        tables = {}
        for t in TABLES:
            rows = [dict(r) for r in conn.execute(f'SELECT * FROM {t}')]
            for r in rows:
                r['learner'] = new
            tables[t] = rows
        people.append(dict(learner=dict(id=new, name=name, instrument=WHO[name][0], created_at=learner['created_at'], schema=learner['schema']), tables=tables))
        assert old not in json.dumps(tables)
        conn.close()
    with gzip.GzipFile(target, 'wb', mtime=0) as f:
        f.write(json.dumps(dict(version=VERSION, simulated=True, people=people), ensure_ascii=False, separators=(',', ':')).encode('utf-8'))


def install():
    """Returns the names added. Everything or nothing for each person, and nobody else is touched."""
    if not BUNDLE.is_file():
        return []
    with learning.connect() as conn:
        conn.execute('CREATE TABLE IF NOT EXISTS seeds(name TEXT PRIMARY KEY, version TEXT NOT NULL, installed_at TEXT NOT NULL)')
        conn.commit()
        done = {r['name'] for r in conn.execute('SELECT name FROM seeds')}
    if set(WHO) <= done:
        return []
    bundle, added = json.loads(gzip.decompress(BUNDLE.read_bytes())), []
    for person in bundle['people']:
        who = person['learner']
        if who['name'] in done:
            continue
        with learning.connect(write=True) as conn:
            if not conn.execute('SELECT 1 FROM learners WHERE id=?', (who['id'],)).fetchone():
                _insert(conn, 'learners', [who])
                for t in TABLES:
                    _insert(conn, t, person['tables'][t])
                _, code, about = WHO[who['name']]
                identity.set_code(conn, who['id'], code, simulated=True, about=about, demo_code=code)
                added.append(who['name'])
            conn.execute('INSERT INTO seeds VALUES(?,?,?)', (who['name'], bundle['version'], learning._iso(learning._now())))
    return added


def pending():
    """Is there something to add? Asked before the safety copy."""
    with learning.connect() as conn:
        if not conn.execute("SELECT 1 FROM sqlite_master WHERE name='seeds'").fetchone():
            return BUNDLE.is_file()
        return BUNDLE.is_file() and not set(WHO) <= {r['name'] for r in conn.execute('SELECT name FROM seeds')}


def safely():
    """Adding demonstration profiles must never keep DÉCLIC from opening."""
    try:
        return install()
    except Exception:
        logging.getLogger(__name__).warning('Profils simulés non ajoutés', exc_info=True)
        return []


def _insert(conn, table, rows):
    if rows:
        known = {r[1] for r in conn.execute(f'PRAGMA table_info({table})')}
        names = [k for k in rows[0] if k in known]
        conn.executemany(f"INSERT INTO {table}({','.join(names)}) VALUES({','.join('?'*len(names))})", [[r[k] for k in names] for r in rows])


if __name__ == '__main__':
    build(sys.argv[1], sys.argv[2:])
