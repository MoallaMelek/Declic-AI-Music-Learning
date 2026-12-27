# Prédiction et bilan croisé (26 décembre 2026)

**Depuis le 27 décembre**, le chiffre affiché est celui du conseil des modèles, dont le MultimodalGRU est la voix principale : voir `CONSEIL.md`. Ce document décrit le réseau seul, inchangé.

La page **Prédiction** (`/web/prediction.html`) remet au premier plan le travail du 9 décembre : le **MultimodalGRU** final (`35e296f`), le **bilan croisé** et l’intégration des modèles de l’équipe. La refonte du 23 décembre avait gardé les calculs et cessé de les afficher. C’était une erreur.

Aucun entraînement. Aucun poids modifié. Les empreintes des deux réseaux sont vérifiées au chargement.

## Ce que la page montre

| Partie | D’où viennent les nombres |
|---|---|
| La chance de réussir, en éventail | MultimodalGRU, moyenne des deux réseaux entraînés (42 et 83) |
| « Cache-lui quelque chose » | le même réseau, à qui l’on retire l’historique ou la dernière prise, comme il a appris à s’en passer |
| « Essaie de le faire changer d’avis » | le même réseau, après des réponses imaginées. Rien n’est enregistré |
| 52 questions d’un coup d’œil | un seul passage du réseau. Écart avec le calcul d’origine : moins de 0,000001 |
| « Devine-t-il juste ? » | toutes les réponses passées, rejouées en cachant toujours la suite |
| Bilan croisé | rapports enregistrés par `axis7/fusion.py`, inchangé : règles écrites, pas un réseau entraîné |
| L’orchestre | présence réelle des fichiers de chaque modèle |

Ailleurs : la chance estimée avant chaque question (jamais pendant un bilan ni une mesure, et on peut la cacher), un mot après la réponse, le pari du réseau à la fin d’une leçon, le bilan croisé juste après une prise, un aperçu sur l’accueil.

## Ce qu’il faut savoir défendre

- **Sur des élèves simulés**, le réseau bat la formule de référence : perte logarithmique 0,473 contre 0,531, sur 22 747 réponses de 150 élèves jamais vus. Avantage 0,058, intervalle à 95 % de 0,053 à 0,063.
- **Sur le seul vrai élève disponible**, la formule reste plus juste : 0,653 contre 0,529 sur 392 réponses. Le réseau est trop optimiste au-dessus de 80 %. La page le dit en clair.
- **C’est pourquoi le réseau informe et ne décide pas.** Les exercices sont choisis par les règles et la formule (`learning.DECISION_POLICY`).
- **Son intérêt aujourd’hui** : il répond aussi sur des exercices jamais essayés, là où la formule se tait, et il lit quatre sources à la fois.
- Un seul élève ne valide aucun modèle.

## Où est le code

`axis7/prevision.py` (lecture seule), `web/ds/foresee.js` (éventail, chance avant une question, pari, bilan croisé), `web/ds/pages/prediction.js`, `tests/test_prevision.py`.
