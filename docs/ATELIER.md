# Atelier instrumental

**Mise à jour du 14 décembre au soir** · [Protocole de soutenance et installation complémentaire](SOUTENANCE.md). Les tableaux initiaux plus bas restent les témoins de la première intégration.

## Utilisation locale

Ouvre **Pupitre.cmd** dans le dossier de cette version, puis **Partition → Atelier instrumental** ou **Pratiquer → Avec ton instrument**. Le serveur cherche un port libre sur 127.0.0.1, à partir de 8000. Chaque lancement affiche la révision réellement servie. Ferme la console du serveur pour arrêter cette instance. Deux copies de Pupitre ont des bases distinctes. Continue dans le même dossier pour retrouver tes nouvelles prises.

1. **Transcrire** accepte un piano seul ou un [violon seul](VIOLON.md), dans tous les formats courants. Choisis l’instrument avant le fichier. Les trois premières minutes sont lues au piano, la première minute au violon. Pour comparer, joins un fichier MIDI ou MusicXML, précise la partie si nécessaire et indique le début attendu dans la prise. Un tempo explicite remplace la carte de tempo. Une partition longue est limitée à la fenêtre jouée avant le contrôle des 800 attaques. Le début doit correspondre à celui de la prise. La reprise d’un essai sauvegardé conserve les cibles symboliques du passage et autorise un nouveau départ.
2. **Piano** utilise la première minute de ta vidéo, dans tous les formats courants, avec une caméra fixe. Le clavier est repéré tout seul, en entier ou en partie, filmé du côté du musicien ou d’en face. Vérifie les lignes sur les touches ; si elles sont décalées, « Montrer moi-même » permet de placer les quatre coins. Le son de la vidéo fournit les notes, sauf si tu joins le MIDI synchronisé de ce que tu as effectivement joué. Un autre fichier sert de partition cible. Aucune compensation automatique pour un MIDI décalé.
3. **Guitare** commence en observation seule. Pour vérifier une forme, choisis explicitement un seul accord ouvert tenu, sans capodastre. Le manche est repéré tout seul et suivi pendant la vidéo : montre-le en entier, de la tête à la caisse. Si les lignes sont décalées, « Montrer moi-même » permet de placer quatre repères. Une capture de faible contraste peut ne donner aucune position. Les accords proposés proviennent de la table O05.
4. **Posture** utilise la caméra après accord ou la première minute d’une vidéo. Montre la tête, les épaules, les hanches et les genoux, de préférence de profil. Reste stable pendant la calibration. Le suivi en direct est limité à une minute. Au changement de page, la caméra est coupée. Le résultat est un conseil de placement, sans interprétation médicale.
5. **Garder dans ma progression** enregistre les mesures. La prise peut être relue, exportée ou supprimée. Les fichiers médias et les points corporels ne sont pas archivés. Les observations enregistrées font partie de l’export du profil. Un export JSON peut contenir des identifiants privés.

Le Bilan croisé du jeu individuel retrouve les prises d’atelier enregistrées du même profil avec exactement les mêmes octets audio (SHA-256). Réencoder le fichier change son empreinte. La mention de référence commune exige également la même partition, la même partie, le même instrument, le même tempo et le même départ. Les pistes collectives restent distinctes.

Pour le violon, consulte [les ressources MUSC, la démo URMP, les mesures CPU et les limites](VIOLON.md).

## Installation sur un autre PC

Utiliser Python 3.13 64 bits et Node 22 pour les tests navigateur. Dans PowerShell depuis la racine du dépôt, avec les livraisons originales autorisées dans Téléchargements :

```powershell
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -e ".[atelier,test]" --extra-index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python.exe -I -B scripts\install_atelier.py "$HOME\Downloads" --fetch-landmarks
.\.venv\Scripts\python.exe -I -B -X utf8 scripts\launch_final.py --jury --check
```

Le script lit les quatre archives d’inférence dont les noms et SHA-256 sont dans `scripts/install_atelier.py`. Il vérifie les livraisons, installe uniquement les éléments nécessaires sous `runtime/atelier`, conserve les fichiers différents et refuse leur remplacement. Les notebooks restent fermés. Les tableaux de recherche PianoVAM ne sont pas requis au démarrage. Les ressources privées historiques OMR, GraphNet, O08 restent à installer comme dans le README principal. Les archives de poids et les bases personnelles ne sont pas livrées dans Git.

**Détecteurs MediaPipe.** Le raccourci **Installer les reperes.cmd** tente de récupérer les détecteurs manquants avec une connexion internet. Pour une installation hors ligne, remplace `--fetch-landmarks` par `--hand "chemin\hand_landmarker.task" --pose "chemin\pose_landmarker_heavy.task"`. Les fichiers proviennent des sources indiquées par les auteurs [mains](https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task) et [posture](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_heavy/float16/latest/pose_landmarker_heavy.task). Leurs empreintes sont incluses dans les observations. Le chemin local des poids ne passe pas dans le navigateur.

La commande de vérification générale teste le démarrage. Vérifier aussi `/api/atelier/status` pour les composants optionnels. Une présence sur disque ne garantit pas leur fonctionnement. Un environnement vierge n’a pas pu être installé hors ligne. Le poste testé utilise le Python indiqué dans `.declic-python` et des paquets du site utilisateur, dont PyTorch et torchaudio 2.10 CPU, torchvision 0.25, MediaPipe 0.10.35, PyAV 13.1.0 et mido 1.3.3.

## Architecture et limites des mesures

- `axis7/atelier/api.py` isole les travaux par profil et jeton aléatoire. Une file de trois analyses maximum et un seul processus de calcul à la fois limitent la consommation mémoire. Délai maximal de 180 s, porté à 300 s avec la notation piano optionnelle. Les résultats temporaires expirent après 15 minutes. Les médias sont limités à 48 Mo et les fichiers symboliques à 500 ko chacun. Le dossier temporaire est libéré à la sortie normale, en cas de refus, de dépassement ou d’annulation. Une fermeture forcée du système peut laisser des fichiers temporaires.
- `worker.py` charge uniquement les composants utiles dans le processus dédié. Deux threads CPU, aucun ajustement de paramètre. Les poids et les modules livrés sont vérifiés avec `integrity.py` avant utilisation. Les modèles sont libérés en fin de prise. Le coût de démarrage est compris dans les durées des analyses. Le serveur de navigation ne charge aucun des nouveaux réseaux.
- `oaf.py` reprend les fonctions d’inférence Onsets and Frames de la livraison audio, étape 59 000. Signal mono 16 kHz, 229 bandes Mel, fenêtres de 16 s, pas de 32 ms et seuils de 0,50. Les probabilités d’attaque ne sont pas une validation de note. Pas de suivi de pédale. `score.py` écrit un MIDI à 960 ticks par noire et un relevé MusicXML non mesuré avec voix séparées et horloge de conversion à 120 BPM. Ce tempo technique ne mesure pas celui du musicien. Aucune prétention de retrouver la notation éditée. Le [Transformer de notation](https://github.com/TimFelixBeyer/MIDI2ScoreTransformer/releases/download/v0.0.1/MIDI2ScoreTF.ckpt) est désormais optionnel dans un environnement dédié. Le fichier non mesuré reste le repli. Voir [la procédure](SOUTENANCE.md).
- Le lecteur symbolique OMR existant convertit la partition attendue en événements. L’alignement maximise les associations de même hauteur à ±250 ms, puis minimise l’écart absolu total, dans l’ordre et sans réemploi. Les écarts sont signés. La dispersion médiane porte sur les événements associés. Ce protocole ne suit ni rubato ni reprises imprévues. Les notes manquantes peuvent refléter une erreur de transcription.
- `vision.py` et `fingers.py` reprennent les réseaux O05 M1 BiGRU, M2 TCN et le Transformer sélectionné, les décalages −1, 0, +1, les fenêtres de 18 images avant et 6 après, ainsi que le prior sur 17 notes. L’ordre des mains suit l’API Tasks du notebook. Les images sont rééchantillonnées à 60 Hz par horodatage. Les lacunes supérieures à 75 ms restent absentes. Une main invisible autour de l’attaque entraîne une abstention, même si le réseau suggère un doigt. Le seuil de détection est 0,50, celui de rareté 0,04. Les règles REACH comparent les notes simultanées de la même main dans les groupes d’attaques distantes de 30 ms au plus. Une rareté ne justifie aucune pénalité.
- Pour la guitare, projection sur le manche, découpe, TipNet ResNet-34, regroupement des positions et comparaison aux accords suivent la livraison GuiFiR. Le pic de carte de chaleur est une valeur brute. La confiance sur une vidéo personnelle reste inconnue. Pour O06, les 17 points COCO alimentent Coach et le vote indicatif de cinq KP2 sans jeton image. Aucune inférence de douleur ou de fatigue. La règle et le réseau restent visibles séparément.
- Une prise est une séance instrumentale indépendante à un essai. Son identifiant, son profil, l’instrument, la date UTC, les sources, versions, empreintes, unités et mesures disponibles sont conservés dans `atelier` avec suppression en cascade. Une prise n’est jamais attribuée à la dernière question de solfège par proximité temporelle. Aucun changement des entrées MultimodalGRU, des réponses notées, de la progression Elo ou des recommandations.

**Périmètre de sécurité.** Application de bureau locale pour une personne de confiance. Le sélecteur de profils ne fournit pas d’authentification multi-utilisateur. Ne pas exposer le serveur sur un LAN ou Internet. Les médias sont décodés localement. Certaines versions de MediaPipe tentent d’envoyer des diagnostics techniques. Un essai de connexion de télémétrie a échoué dans l’environnement de test. L’absence totale de trafic sortant n’est pas certifiée.

## Le verdict sur les doigts (26 décembre 2026)

Aucun réseau n’a été entraîné ni modifié. `axis7/atelier/technique.py` contient des règles écrites, appliquées aux doigts que les réseaux d’origine ont vus.

**Piano.** Une note est « à corriger » si elle enfreint une règle : même doigt pour deux touches liées, doigts croisés, pouce passé sous le petit doigt, écart forcé, pouce sur une touche noire quand un autre doigt convient. Chaque remarque donne le moment, le doigt joué, le doigt à prendre et le passage doigt par doigt. Un doigt vu avec moins de 0,80 de confiance n’est pas jugé. Le Transformer des doigtés habituels n’accuse jamais seul : son avis apparaît en ambre, « un autre doigt est plus courant ».

| Contrôle | Résultat |
|---|---|
| Deux vidéos de pianistes formés | 4 notes sur 105 et 1 sur 115 signalées « à corriger » |
| 24 gammes majeures, doigtés standards des deux mains | aucune fausse alerte |
| Gammes avec un seul doigt décalé d’un cran | 108 erreurs signalées sur 188 : une partie de ces décalages reste jouable |

**Guitare.** Les quatre points donnent le manche, qui s’élargit vers la caisse. L’image est présentée au réseau dans le bon sens (l’ordre des doigts était inversé). Sans accord choisi, rien n’est jugé : la page montre où sont les doigts, propose l’accord qui ressemble, et juge dès que l’élève en choisit un, sans refaire l’analyse. Chaque position tenue est « bien placée », « pas sûre » ou « à corriger ». Verdict global, règle d’origine : à corriger dès 30 % de positions fausses, bien placé dès 50 % de positions justes. Un doigt caché, ou trop près d’une corde libre, donne « pas sûr », jamais une faute. Un capodastre est déduit. Contrôle : une vidéo d’accords, Fa majeur 7 lu 3 doigts sur 3 à trois moments, 5 positions pas sûres ; deux vidéos d’arpèges, presque aucun accord nommé.

**Limites.** Peu de vidéos, toutes de musiciens expérimentés. Aucun vrai débutant filmé. Ces chiffres ne mesurent pas la justesse du verdict sur des débutants.

## La barre d’attente et les petits jeux (26 décembre 2026)

La barre suit le travail fait, jamais une horloge. `meter.py` reçoit la liste des étapes et leur coût habituel, puis avance à chaque image lue, à chaque couche de réseau calculée, à chaque portée lue, à chaque fichier vérifié. Le pourcentage ne recule pas. 100 % est réservé au résultat reçu. L’écran glisse d’une valeur vraie à la suivante sans la dépasser. L’envoi du fichier compte aussi (octets partis). Les coûts servent seulement à rendre l’avance régulière : ils ont été mesurés sur ce PC avec deux fils de calcul, et la barre reste juste s’ils changent.

« Jouer dans le temps » et « Jouer à plusieurs » répondent en une seule requête : la page suit `/api/atelier/avancement/{numéro}`, un nombre gardé en mémoire, effacé à la fin.

`web/ds/games.js` contient onze jeux tirés au hasard, sans répétition avant d’avoir fait le tour. Ils se jouent au doigt, à la souris ou au clavier. Rien n’est enregistré dans les progrès, seul le record reste dans le navigateur. Si une partie est en cours quand l’analyse finit, le résultat attend un clic.

## Vérifications initiales du 14 décembre 2026, avant la version de soutenance

| Contrôle | Résultat observé |
| --- | --- |
| Audio fourni, 15 s | 123 notes estimées en 3,56 s sur CPU. Les deux lecteurs symboliques ont retrouvé 123 notes. |
| Retour MIDI dans le comparateur | 123 associations sur 123 avec départ à 0,96 s. Test de cohérence, aucune mesure d’exactitude sur une vérité terrain. |
| GraphNet URMP 13 | Violon 1, 50 notes en 1,61 s. Trio en 0,84 s. |
| Vidéo de contrôle sans mains, 4 s de piano | 22 notes, aucune attribution de doigt, 5,41 s. |
| Guitare sur vidéo uniforme | 34 images, aucune position retenue, 8,33 s. Aucun test sur guitariste réel. |
| O06 | Calibration et cinq réseaux testés sur coordonnées de contrôle. Transport JPEG vérifié. Détecteur du corps absent, caméra et suivi complet non validés. |
| OMR optique | Deux images renvoyées pour révision. Tesseract absent, aucune région acceptée par les contrôles du décodeur. |
| MultimodalGRU | Deux checkpoints chargés strictement et prédictions archivées reproduites par les tests existants. |
| Python | 159 tests ciblés passés. Les tests de recherche nécessitant un ajustement de modèle sont hors périmètre. |
| Chromium | 12 scénarios apprenant, 16 rejeu avec données de test existantes, 6 simulation historique, plus le parcours Pupitre et Atelier. |

Pour répéter les vérifications sans lancer de calcul d’apprentissage, dans un environnement installé :

```powershell
python -m pytest -q tests/test_learning.py tests/test_learning_timeline.py tests/test_local_guard.py tests/test_ensemble.py tests/test_coordination_service.py tests/test_fusion.py tests/test_multimodal_gru.py tests/test_dl_shadow.py tests/test_atelier.py
$env:DECLIC_E2E_REAL = "1"
$env:DECLIC_TEST_WAV = "C:\chemin\extrait-piano.wav"
npm run test:browser
```

Les tests navigateur démarrent des serveurs locaux avec des bases de test. La variable facultative DECLIC_TEST_NEGATIVE_MP4 désigne une vidéo MP4 de contrôle sans mains ni instrument visible, avec une bande son piano. Elle active les vérifications du calibrage et des abstentions dans le navigateur. Les durées ci-dessus sont des observations ponctuelles sur ce poste. La validation de la caméra, la précision sur des musiciens réels, la robustesse à d’autres cadrages et l’installation entièrement vierge restent ouvertes.

## Repérage automatique du clavier et du manche

Depuis le 28 décembre, plus aucun point à cliquer. Aucun modèle ajouté, aucun entraînement : de la géométrie, dans `axis7/atelier/keyboard.py` et `axis7/atelier/fretboard.py`.

- **Clavier.** Plusieurs images de la vidéo sont combinées pour effacer les mains. Les touches noires forment des groupes de deux et de trois : ce rythme donne la place de chaque touche. Si le clavier n’est pas entier dans l’image, l’octave est choisie en comparant les notes entendues et la place des doigts.
- **Manche.** L’écart entre les barrettes diminue toujours dans le même rapport. Cette loi donne toutes les cases, et les points du manche (3, 5, 7, 9, 12) donnent leur numéro. Le manche est relu toutes les demi-secondes : le guitariste peut bouger. La main vient toujours du côté des cordes aiguës, ce qui donne le sens des cordes, même en miroir.
- **Si l’image ne suffit pas**, l’app le dit et propose de placer les repères à la main.

| Contrôle | Résultat |
|---|---|
| Deux vrais extraits de piano, repérage automatique ou points placés à la main | mêmes doigts pour 56 notes sur 57 |
| Le même extrait, recadré sur une partie du clavier, puis filmé d’en face | mêmes doigts pour 38 notes sur 38 |
| 94 vues de clavier, vraies images déformées et claviers dessinés de 37 à 88 touches | 93 trouvées, au plus un tiers de touche d’écart |
| 84 images d’une vraie guitare, inclinées, floues, en miroir, réduites | 82 bien numérotées, 1 fausse, 1 non trouvée |
| Images sans clavier ou sans manche | aucun repérage inventé |

Limites : un seul vrai piano et une seule vraie guitare ont servi à ces essais. Une guitare sans points sur le manche (classique) repose sur le sillet, donc le numéro des cases est moins sûr. Une image très sombre ou un manche coupé peuvent échouer.

## Durées et formats acceptés

Depuis le 28 décembre, un fichier n’est plus refusé parce qu’il est long, lourd ou d’un format inhabituel : DÉCLIC le convertit et garde le début.

| Activité | Avant | Maintenant |
|---|---|---|
| Mains au piano, guitare, posture | 15 s, MP4, 48 Mo | la première minute ; MP4, MOV, MKV, WEBM, AVI, WMV, FLV, 3GP, MPG, TS ; jusqu’à 4 Go |
| Transcrire au piano | 30 s | 3 minutes |
| Transcrire au violon | 30 s | 1 minute |
| Jouer dans le temps, Jouer à plusieurs | 60 s, 400 notes | 3 minutes, 1 200 notes |
| Sons | ce que le navigateur sait lire | en plus : AMR, WMA, AIFF, et le son de toute vidéo |
| Scanner | PNG, JPEG, WEBP, 16 Mo, 24 mégapixels | en plus : PDF page par page, HEIC (iPhone), TIFF, BMP, AVIF, GIF ; 48 Mo, 100 mégapixels |
| Partitions MusicXML et MIDI | 500 Ko | 4 Mo ; au-delà de 300 notes, « Apprendre » garde le début |

- `axis7/atelier/media.py` reconnaît le fichier à ses premiers octets, jamais à son nom. Les listes de lecture et les adresses ne sont pas ouvertes.
- Un gros fichier part par morceaux. Il est effacé au bout de trente minutes, ou à la fermeture.
- Une vidéo que le navigateur ne sait pas montrer est convertie pour l’écran seulement : l’analyse lit toujours l’original.
- Les limites qui restent viennent du temps de calcul : une minute de vidéo demande de 40 s à 1 min 30 d’attente sur deux cœurs.
- Toujours refusés, avec une phrase claire : un fichier abîmé, un PDF protégé, un fichier MuseScore (`.mscz`, à exporter en MusicXML), des pistes de durées différentes dans « Jouer à plusieurs ».
