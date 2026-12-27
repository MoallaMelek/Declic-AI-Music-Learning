# Le conseil des modèles, le conseil personnel et l’accord (27 décembre 2026)

## 1. Une prédiction meilleure, sans réentraînement

`axis7/council.py`. Quatre voix parlent avant chaque question : le MultimodalGRU, le même recalé sur les dix dernières réponses à cette question, les cinq EnhancedGRU, la formule de référence. Après la réponse, celle qui avait vu juste compte plus pour cet élève. C’est une moyenne bayésienne d’experts avec part redistribuée (Herbster et Warmuth, 1998). Aucun poids de réseau ne change.

Méthode et constantes enregistrées dans git (`3da36d4`) **avant** la première évaluation : `PROTOCOLE-CONSEIL.md`.

| Jeu de données | Réponses | Réseau seul | Conseil | Gain, intervalle à 95 % |
|---|---|---|---|---|
| Melek, vraies réponses | 431 | 0,663 | **0,548** | 0,115 [0,060 ; 0,181] |
| Simulateur A, 36 élèves neufs | 8 920 | 0,552 | **0,522** | 0,029 [0,022 ; 0,037] |
| Simulateur B, 36 élèves neufs | 8 038 | 0,599 | **0,564** | 0,035 [0,027 ; 0,044] |

Perte logarithmique, plus petit : plus juste. Écart moyen entre ce qui est annoncé et ce qui arrive, chez Melek : 13 points pour le réseau seul, 3 pour le conseil.

### Pourquoi le réseau seul était moins bon qu’attendu
L’étude du 9 décembre (0,473 contre 0,531 pour la formule) posait des questions **tirées au hasard** et fournissait une mesure de coordination. DÉCLIC pose des questions **choisies à la limite de l’élève**, le plus souvent sans enregistrement. Le réseau n’a jamais appris ce monde-là. Les deux résultats sont donc vrais en même temps.

### Ce qu’il faut dire aussi
- **Face à la formule seule, chez Melek : égalité** (0,528 contre 0,529 sur 392 réponses, intervalle de −0,025 à 0,028). Sur les élèves simulés, le conseil gagne un peu.
- Sur le simulateur A, les cinq EnhancedGRU seuls font aussi bien (écart de 0,002, non significatif). Sur le simulateur B, la moyenne simple des trois modèles aussi. L’intérêt du conseil est d’être **proche du meilleur partout**, alors qu’aucun modèle n’est le meilleur partout.
- Chez Melek, 222 réponses sur 425 chronométrées ont été données en moins d’une seconde : une partie ressemble à des essais rapides plus qu’à une vraie pratique.
- Un seul vrai élève ne valide aucun modèle.
- `artifacts/conseil/sensibilite.json` : avec d’autres constantes, le résultat chez Melek va de 0,547 à 0,555.

Refaire le calcul : `python -m axis7.council_study sortie.json session base.sqlite`.

### Où voir tout cela
Les modèles, leurs poids et ces résultats sont au **laboratoire** (`DECLIC-Labo.cmd`, page « Prédiction »). L’application de l’élève n’en parle jamais : elle donne une chance, la raison en mots simples et quoi faire ensuite. Un test (`test_learner_pages_never_name_a_model`) l’empêche de revenir.

## 2. Un conseil qui dépend de la personne et du retard

`axis7/advice.py`. Chaque exercice reçoit trois notes entre 0 et 1 :

`total = 0,5 × ce que la prise montre + 0,3 × ce qui résiste encore à cet élève + 0,2 × proximité de 70 % de chances`

Exemple réel, même prise de violon :

| Parcours | 0,2 s plus tôt | Comme sur la prise | 0,2 s plus tard |
|---|---|---|---|
| Melek | Tape le rythme | Tape le rythme | Quelle est cette note ? |
| Molka (simulée) | Tape le rythme | Garde le tempo | Garde le tempo |
| Ahmed (simulé) | Tape le rythme | Tape le rythme | Quelle est cette note ? |
| Youssef (simulé) | Garde le tempo | Garde le tempo | Garde le tempo |

La page le recalcule en direct (« Pourquoi ce conseil, et pas un autre ? », sous le résultat d’une prise). Les trois coefficients et le lien entre une faute et un exercice sont des **hypothèses pédagogiques**, pas le résultat d’une étude. Les séances du jour restent choisies par les règles et la formule.

`axis7/words.py` écrit les messages. Chacun part d’un fait vérifiable (un retard, une mesure, un score, une date) ; sans ce fait, la phrase n’est pas écrite.

## 3. Ahmed, Molka, Youssef

**Trois élèves simulés**, pas des personnes. 418, 432 et 373 réponses produites par `axis7/sim_learners.py`, passées par les vraies routes, avec les vraies prédictions. L’interface les appelle « profil », sans autre mention ; leur page de profil et la page d’aide disent d’où viennent leurs réponses. Ils n’entrent dans aucun résultat ci-dessus. Ajoutés une fois au démarrage, après une copie de sécurité ; supprimés, ils ne reviennent pas.

## 4. Exemples

`axis7/examples.py` : huit prises seul, six en groupe. Tous les sons sont de vrais enregistrements URMP. Sept exemples sont **décalés ou ralentis exprès**, et l’interface donne la valeur. Contrôle : un violon retardé de 150 ms est mesuré à 152 ms, une flûte avancée de 140 ms à 138 ms.

## 5. Identité et accord

`axis7/identity.py`. Un profil peut avoir un code. Le serveur le vérifie avant toute lecture. Cinq erreurs : pause de cinq minutes. Le code est haché (PBKDF2, 200 000 tours), jamais renvoyé.

Pour utiliser le parcours de quelqu’un dans un groupe : son code, la liste de ce que le groupe verra et ne verra pas, puis son accord. L’accord vaut pour ce groupe, trois heures. Le retirer efface du bilan ce qui venait de son parcours.

Limites : ce n’est ni un chiffrement ni un système de comptes. Une personne qui a accès aux fichiers de l’ordinateur peut lire la base. Le texte de l’accord n’a pas été relu par un juriste.

Code oublié, sur l’ordinateur de DÉCLIC seulement : `python deploy/local.py --oublier-code Prenom`.
