# Performance avant / après

Mesures du 22 et 23 décembre 2026 dans la machine Linux du PC (4 cœurs, 4 Go), sauf mention. Même entrée avant et après.

| Mesure | Avant | Après | Remarque |
|---|---:|---:|---|
| Transcription piano, 123 notes | 6,4 s puis 5,95 s | 4,0 à 4,2 s | empreinte des notes identique |
| Lecture d'une page de partition, clic → résultat | 0 mesure utilisable | 2,5 à 4,6 s | le décodeur d'origine s'abstient |
| Revisite d'une page (données transférées) | 139 Ko | 11 à 18 Ko | fichiers versionnés par empreinte, gardés par le navigateur |
| Trio de démonstration, chargement à chaud (21 déc.) | 819 ms | 95 ms | contenu identique octet pour octet |
| API par l'adresse publique, médiane | sans objet | 55 ms, max 85 ms | aller-retour Internet compris, depuis le PC |
| Transcription piano par l'adresse publique | sans objet | 7,45 s | envoi, calcul et trois exports compris |
| Mise à jour de l'application en ligne | adresse perdue | environ 15 s, même adresse | sessions conservées |

## Ce qui a changé
- Un processus de calcul déjà prêt attend la prochaine demande. Il ne sert qu'une fois.
- Les tables de la base ne sont plus revérifiées à chaque requête.
- Le scanner ne charge pas PyTorch.
- L'original de la photo est réduit dans le navigateur avant l'envoi.

## Ce qui n'a pas marché
Lire les portées en parallèle était trois fois plus lent (contention). Retiré.

## Réserves
Mesures sur peu de répétitions, PC partagé avec d'autres programmes. Le violon n'a pas été accéléré : compte 50 à 110 s pour 30 s de musique. À ne pas lancer en direct sans rien montrer pendant ce temps.
