# Journal d'ingénierie · mission autonome du 22 décembre 2026

Rédigé par Claude. Un seul auteur, aucun sous-agent, aucune dépense, aucun entraînement.

## État de départ vérifié
- 114/114 empreintes de `transfer-20261222` valides (le manifeste est en CRLF, à normaliser avant `sha256sum -c`).
- Neuf fichiers OMR en attente identiques entre `transfer-20261222/pending` et ce dépôt.
- Original `pupitre` propre à 2576b66, bases `learning.sqlite` 28814117… et `events.sqlite` c3ada678… inchangées.
- `cf18.exe` est octet pour octet le cloudflared officiel 2026.12.2 (empreinte publiée par GitHub).

## Environnement de travail
- Le terminal disponible est une VM Linux sur ce PC (4 CPU, 4 Go). Pas de terminal Windows : saisie clavier bloquée par l'outil, clics autorisés.
- Clone de travail dans la VM, poids lus depuis `stage/runtime`, rien n'est envoyé hors du PC. Les pages de test Bach ont été affichées pour contrôle visuel.

## Décisions
- **homr** (AGPL avec permission application, poids CC BY-SA 4.0) : code et poids téléchargés dans la VM, jamais exécuté. Le mode automatique a refusé l'exécution deux fois. En attente d'un accord explicite de Melek.
- **Lecteur classique DÉCLIC** (`axis7/atelier/optical_reader.py`) : complète le travail OMR de l'équipe, ne le remplace pas. Gabarits fixes issus de polices musicales libres, aucune valeur ajustée par apprentissage.

## Mesures OMR (développement, pas une évaluation finale)
Voir la suite du journal pour le jeu de test tenu à l'écart (découpage par empreinte du nom d'œuvre, `scripts/omr_corpus.py`).

| Étape | Notes hauteur + durée | Pages parfaites |
|---|---:|---:|
| Décodeur d'origine | 0 région acceptée | 0 |
| Premier passage du lecteur, 40 œuvres | 91,6 % | 14/40 |
| Corrections géométriques | 98,2 % | 33/40 |

## Défauts trouvés et corrigés
1. `mxl.py` refusait 20 % des partitions courantes (limite de 500 ko décompressés) et tout fichier UTF-16.

## Suite, nuit du 22 au 23 décembre

### Demandes de Melek pendant la nuit
- Plus aucune demande d'autorisation.
- Pas d'application « jury » vide : l'application d'origine, avec son profil et ses courbes. Fait par une copie protégée, l'original ouvert en lecture seule.

### Mise en ligne
Hébergement sur le PC, tunnel gratuit `trycloudflare`, page de connexion, contrôle automatique. L'application se met à jour sans changer d'adresse.

### Défauts sérieux trouvés après la première mise en ligne
1. La connexion échouait dans un vrai navigateur, alors que mes contrôles sans navigateur passaient.
2. Les écritures (réponses, séances, scanner) étaient refusées en ligne jusqu'à 04 h 22.
3. Les analyses de duo et d'ensemble étaient indisponibles en ligne jusqu'à 04 h 41, sans aucune erreur visible. Trouvé en comparant 36 routes avec l'original. Cause : fin de lignes d'une preuve scellée.
Leçon : vérifier ce que l'application offre, pas seulement qu'elle répond.

### Lecture de partitions
- Deux voix par portée, séparées par le sens des hampes. Une voix doit remplir la mesure, et deux notes imprimées ensemble doivent commencer ensemble.
- Portées de piano rapprochées : une tête vue des deux côtés va à la portée dont les lignes supplémentaires l'expliquent.
- Changements de clé en cours de ligne. Altération gardée par une liaison.
- Développement sur œuvres « dev » seulement, mesure finale sur œuvres « test ». Voir `docs/OMR_EVALUATION.md`.
- homr n'a jamais été exécuté.

### Sécurité, performance, interface
Voir `docs/SECURITY_AUDIT.md`, `docs/PERFORMANCE.md`, `docs/QUALITE.md`. Ajout visible : la courbe de progression s'écoute.

### Preuves de fin
867 tests réussis, 5 sautés, 0 échec. 8 941 empreintes de l'original identiques. Aucune dépense, aucun entraînement, aucun envoi vers un dépôt extérieur.

## 23 décembre, journée : écoute, refonte, labo séparé

### Demandes de Melek
Une vidéo parfaite de « Twinkle » jugée 0 sur 35. Tout pour débutants. Labo retiré de l'application. Refonte complète. Puis, sur captures : textes trop petits, menu qui chevauche, progrès à enrichir, page trop longue, vérifier que les nombres viennent des données.

### Précision
1. Écoute d'un morceau connu, refaite : départ, vitesse, pauses et octave acceptés, et aucun verdict si le morceau n'est pas reconnu.
2. « Jouer dans le temps » comparait à un métronome fixe : un vrai violoniste obtenait 17 notes sur 50. La dérive lente de vitesse est maintenant séparée des notes mal placées : 45 sur 50. Les écarts au métronome restent affichables. Un jeu nerveux reste sanctionné (test).
3. Transcription d'une mélodie au piano : les résonances (octave du dessus, chocs graves) ne sont plus comptées par défaut. Sur deux prises de synthèse nettes, 28 notes en trop deviennent 0 sans en perdre une. En son de téléphone simulé, il reste 2 à 11 notes en trop, et une prise n'a que 21 notes sur 32. La liste complète reste à un geste.

### Données
Les nombres de Progrès, recomptés à part dans la base : identiques. Les leçons proposées changent quand on change les réponses (vérifié sur des copies).

### Erreurs à moi
Première version trop enfantine, refaite entièrement. Une fausse alerte sur la transcription due à un essai mal réglé (bruit aussi fort que la musique).

## 26 décembre : audit complet puis corrections

### Demande de Melek
« corrige tout ce que tu peux corriger », à partir de `AUDIT_DECLIC_2026-12-26.md` (points P1 à P17 et confort).

### Fait
- Prises gardées et renvoyées toutes seules si le serveur est occupé ou si le réseau coupe.
- Bilan : « Je ne sais pas » compte comme non su, sans devenir une confusion ; test d'oreille en trois fois quatre questions au lieu de douze d'affilée ; plus de compliment non fondé.
- Noms justes des accords et des intervalles, vérifiés sur toutes les fondamentales et tous les renversements servis.
- Partition remise droite. Règle fixe, calibrée sur 43 pages : retournée seulement si les clés sont nettes dans l'autre sens.
- Doigtés : un constat, plus de jugement. L'avis « peu courant » reste dans les détails. Guitare : schéma du manche, annoncée comme un essai. Posture : un conseil principal.
- « Jouer dans le temps » : micro, tous les formats, et un morceau du répertoire comme partition ; vitesse et départ déduits des notes reconnues.
- 10 airs de plus, tous du domaine public. « When the Saints » et « Mon beau sapin » écartés : je n'étais pas sûr de chaque note.
- Deux airs corrigés : durée d'une note dans « Joyeux anniversaire », dernière note de « Douce nuit ».
- Copies automatiques des progrès en ligne, toutes les trois heures, huit gardées.

### Erreur à moi
L'audit disait qu'un visiteur pouvait supprimer le profil d'origine en ligne. C'est faux : cette suppression était déjà bloquée et testée.

### 26 décembre, 20 h : `DECLIC.cmd` ne démarrait pas
Signalé par Melek. Les modules Python de ce PC sont installés pour son compte Windows, et le mode isolé (`-I`) les ignore. Tous les programmes ajoutaient ce dossier, sauf `deploy/local.py`. L'essai sous Linux ne pouvait pas le voir : les modules y étaient ailleurs. Reproduit dans un Python vide, corrigé, et un test vérifie désormais chaque programme lancé en mode isolé.

### 26 décembre, soir : dire si les doigts sont bien placés
Demande de Melek : « je veux aussi savoir s'ils sont dans la bonne position et dans les règles de l'art ». Piano : moment, doigt joué, doigt à prendre, et la vidéo arrêtée dessus. Guitare : verdict position par position ; sans accord choisi, aucun jugement, seulement où sont les doigts (précision de Melek à 22 h 14). Règles écrites, aucun entraînement. Détails et limites dans `docs/ATELIER.md`.
Erreur trouvée : à la guitare, l'image était retournée dans le mauvais sens et les doigts étaient nommés à l'envers.

### 26 décembre, 22 h 23 : la barre réelle et les jeux de l'attente
Demande de Melek : une barre « réellement » de 0 à 100 %, et des petits jeux au hasard pendant l'attente. Fait pour toutes les sections de l'atelier, la caméra et l'écoute d'un morceau. Le résultat arrive aussi plus vite : le programme n'attend plus que ses bibliothèques se rangent avant de répondre.
Limite : la lecture sur Windows du dossier envoyé pendant le chargement est testée sous Linux seulement.

### 26 décembre, 23 h 10 : la prédiction et le bilan croisé reviennent dans l'app
Demande de Melek : il ne retrouvait plus son propre travail (MultimodalGRU final, bilan croisé, intégration de l'équipe). Cause : ma refonte du 23 décembre calculait encore tout, sans rien afficher. Nouvelle page « Prédiction », chance avant chaque question, pari en fin de leçon, bilan croisé après une prise, orchestre des modèles. Aucun poids modifié. Limites et chiffres dans `docs/PREDICTION.md`.

### 28 décembre, 21 h 18 : le clavier et le manche se repèrent tout seuls
Demande de Melek : « je veux pas moi-même cliquer les points 1 2 3 4 ». Géométrie seule, aucun poids ajouté ni modifié. Les quatre repères à la main restent en secours. Chiffres et limites dans `docs/ATELIER.md`.

### 28 décembre, 21 h 08 : des limites bien plus larges dans l'atelier
Demande de Melek : « expand the possibilities ». Une minute de vidéo, trois minutes de son, tous les formats courants, conversion automatique, et le début gardé quand c'est trop long. Aucun modèle modifié. Tableau dans `docs/ATELIER.md`. Une seule bibliothèque ajoutée, `pillow-heif`, pour les photos d'iPhone.
