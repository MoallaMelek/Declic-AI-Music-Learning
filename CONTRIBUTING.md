# Travailler ensemble sur DÉCLIC

## Avant de commencer
Installe le projet comme indiqué dans le [README](README.md#-essayer). Ajoute le dossier `runtime` de `DeclicProject` si tu touches à l'atelier.

## À chaque modification
1. Pars de `main` à jour et crée une branche courte.
2. Garde `main` toujours utilisable : une pull request par sujet, avec ce qui change et comment tu l'as vérifié.
3. Lance `python -m pytest -q`.
4. Note les vrais résultats, y compris les mauvais, et leurs limites.

## Où mettre ton travail
| Ta partie | Dossier |
|---|---|
| Transcription, violon, doigtés, guitare, posture | `axis7/atelier/` |
| Lecture de partitions | `axis7/atelier/optical.py` et `axis7/morceaux/` |
| Rythme et ensemble | `axis7/coordination_service.py`, `axis7/ensemble_service.py` |
| Prédiction | `axis7/council.py`, `axis7/multimodal_predictor.py` |
| Pages | `web/ds/pages/` |

## Ce qui ne va jamais dans Git
Enregistrements, bases de progrès, codes d'accès, clés, gros modèles, données dont la licence est incertaine.

## Droits
Aucune licence n'est encore choisie pour le code. Les données FORGET-SE ont leur propre licence, voir `data/DATA_LICENSE.md`.
