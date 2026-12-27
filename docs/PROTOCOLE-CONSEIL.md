# Protocole d’évaluation du conseil (écrit et enregistré avant tout résultat)

27 décembre 2026. Question de Melek : son MultimodalGRU peut-il devenir meilleur en s’appuyant sur les autres modèles de DÉCLIC ?

## Ce qui est comparé
`axis7/council.py`, version `declic-conseil-v1`. Quatre voix : MultimodalGRU, cinq EnhancedGRU, formule de référence, et le MultimodalGRU ancré sur les dix dernières réponses à la même question. Poids propres à chaque élève, égaux au départ, mis à jour après chaque réponse.

**Aucun réseau n’est entraîné ni modifié.** Deux constantes, choisies sans regarder de données : K = 10 (la fenêtre que DÉCLIC utilise déjà pour juger un niveau) et une part redistribuée de 0,02.

## Données
1. **Simulateur A**, 36 élèves neufs, graines 20271227 à 20271229. Le réseau a appris sur ce simulateur, avec d’autres graines.
2. **Simulateur B**, 36 élèves neufs, mêmes graines. Règles d’apprentissage et d’oubli différentes : le réseau ne les a jamais vues.
3. **Le seul vrai élève**, Melek, 431 réponses, dans l’ordre.

## Mesures
- Principale : perte logarithmique, sur toutes les réponses où les deux systèmes comparés se prononcent.
- Secondaires : score de Brier, aire sous la courbe, erreur de calibration (dix classes).
- Incertitude : intervalle à 95 % par rééchantillonnage, 2 000 tirages, par élève pour les simulateurs, par séance pour le vrai élève.

## Comparaisons annoncées
A. conseil contre MultimodalGRU seul. B. conseil contre formule seule. C. conseil contre moyenne simple des trois modèles, pour savoir si les poids personnels apportent quelque chose.

## Règle de décision
Le conseil devient la prédiction affichée s’il a une perte plus basse que le MultimodalGRU seul dans les trois jeux de données. Sinon il reste une étude. Dans tous les cas, tous les résultats sont publiés, bons ou mauvais.

## Ce que cela ne prouvera pas
Un seul vrai élève et des élèves simulés ne valident pas un modèle pour de vraies personnes.
