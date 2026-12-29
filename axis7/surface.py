"""Two separate products from the same code: the learning app, and the research laboratory.

DECLIC_SURFACE=app keeps only what a learner uses: every laboratory page and interface answers 404.
DECLIC_SURFACE=labo opens on the laboratory. Without the variable (development, tests) everything is reachable.
"""
import os

PAGES = {f'/web/{p}.html' for p in ('index', 'aujourdhui', 'pratiquer', 'jouer', 'progression', 'prediction', 'profil', 'seance', 'atelier', 'coordination',
                                    'ensemble', 'guide', 'competences', 'historique', 'partition')}
FILES = ('/web/ds/', '/web/fonts/', '/web/learn/core.js', '/web/learn/audio.js', '/web/learn/widgets.js', '/web/assets/omr/', '/web/assets/piano/',
         '/web/favicon.svg')
API = ('/api/learn/', '/api/atelier/', '/api/morceaux/', '/api/coordination/', '/api/ensemble/', '/api/identite/', '/api/conseil/', '/api/exemples')
EXACT = {'/', '/api/health', '/api/readiness', '/healthz'}
LAB = ('/web/ds/lab-note.js', '/web/ds/pages/modeles.js', '/web/ds/pages/conseil.js', '/web/ds/lab.css', '/api/learn/models')


def allowed(path):
    # The English copy of a page or a script follows the rule of the original.
    path = path.replace('/web/en/', '/web/', 1) if path.startswith('/web/en/') else path
    if path in EXACT or path in PAGES:
        return True
    return path.startswith((*FILES, *API)) and not path.startswith(LAB) and '/..' not in path


class Surface:
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        surface = os.environ.get('DECLIC_SURFACE') if scope['type'] == 'http' else None
        if surface == 'app' and not allowed(scope['path']):
            from starlette.responses import JSONResponse
            return await JSONResponse({'detail': 'Page introuvable.'}, 404)(scope, receive, send)
        if surface == 'labo' and scope['path'] == '/':
            from starlette.responses import RedirectResponse
            return await RedirectResponse('/web/labo.html')(scope, receive, send)
        return await self.app(scope, receive, send)
