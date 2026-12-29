# English and French

The app is served in one language at a time. The visitor chooses with **FR | EN** in the top bar, in the profile menu, or on the login page. The choice is a cookie, `declic_langue`, kept for a year. English on the first visit; `DECLIC_LANGUE=fr` changes that.

| Part | Where | How |
|---|---|---|
| Pages and scripts | `web/` in French, `web/en/` in English | `node scripts/anglais/traduire.cjs` rebuilds `web/en` from `web` and `scripts/anglais/pages.json`. Never edit `web/en` by hand. |
| Sentences composed by the server | `axis7/langue_en.json` | `axis7/langue.py` translates the JSON answers on the way out. The databases keep the original sentence. |
| Login page | `deploy/jury_session.py` | the same page, sentences replaced |

After a change to a page: add the new sentences to `pages.json`, run the script (it lists every sentence without a translation), commit both. `tests/test_langue.py` fails when the English copy is older than the French page, or when a sentence said to the learner has no translation.

Codes sent back by the page (instrument, answer, exercise) are never translated: see `KEEP` in `axis7/langue.py`. The research laboratory stays in French.
