# DÉCLIC · soutenance du 14 décembre 2026

Cette version locale poursuit la branche `integration/atelier-pupitre` après `ca1fe3e`. Le [guide de l’Atelier](ATELIER.md), la [fiche violon](VIOLON.md) et les expériences O08 sont conservés. Les vérifications ci-dessous complètent les mesures initiales. Les références à un composant absent dans les anciens comptes rendus décrivent la version testée à l’époque.

## Démonstration en six minutes

1. Ouvrir **Jury.cmd**. Il choisit un port local libre à partir de 8950, ouvre le navigateur et utilise deux bases temporaires vierges. Créer le profil « Jury ». Garder la console ouverte. Pour retrouver les données personnelles après la présentation, utiliser **Pupitre.cmd**, qui reste attaché à la base habituelle.
2. Ouvrir **Partition → Atelier instrumental → Transcrire → violon**. Cliquer sur **Charger l’exemple de violon**. Écouter la piste, vérifier P1, 115,9 BPM, 3,11 s et GraphNet, puis lancer l’analyse. Prévoir jusqu’à deux minutes sur ce CPU. Garder l’onglet ouvert.
3. Pendant le calcul, ouvrir **Laboratoire → Preuves instrumentales** dans un second onglet du même serveur. Montrer le rappel et le F1, puis la différence entre l’annotation de la prise et la partition nominale. Plus haut, montrer les expériences O08 et la distinction entre prévision et décision.
4. Revenir au bilan. Montrer la ligne de temps jouée, la partition arrondie, les notes associées et les 50 décalages de GraphNet. Lire le passage proposé en boucle. Télécharger MIDI, MusicXML et JSON. Une note peut être bien transcrite tout en étant décalée par rapport à la partition.
5. **Garder dans ma progression**, rouvrir l’observation et choisir **Rejouer le même passage**. La partie et le tempo sont conservés. Une copie identique est signalée. Une piste du corpus ne sert pas à chiffrer des progrès personnels. Pour comparer deux vrais essais, conserver sa première prise personnelle avec référence, puis la rejouer avec le même instrument et la même méthode. Ajuster le départ de chaque prise.
6. Ouvrir **Jouer ensemble** avec le trio local, puis revenir à **Pratiquer** pour un exercice corrigé de rythme. Les mesures instrumentales suggèrent un travail. Seules les activités prévues par le moteur pédagogique alimentent ses décisions. Terminer par Ctrl+C dans la console. Les observations du jury sont temporaires. Après un arrêt brutal, des fichiers temporaires peuvent subsister.

Si le micro est refusé, importer un WAV. Les essais personnels demandent un environnement calme et une référence indépendante. Le passage doit commencer au même endroit dans l’œuvre. Une introduction silencieuse se règle par la première attaque. Aucune recherche automatique de la mesure de départ.

## Ce qui a été mesuré

Les délais sont des observations murales sur ce poste Windows, CPU, deux threads PyTorch, processus séparé par analyse, charge variable. Les résultats portent sur les extraits indiqués et ne constituent pas une estimation de généralisation.

| Vérification | Observations locales | Interprétation |
|---|---|---|
| Onsets and Frames, MAESTRO 2008, début 15 s | 123 estimées, 124 annotées, 121 associées, F1 0,9798, 14,46 s | Attaques et hauteur, sans durée, pédale ou vélocité |
| Même prise avec MIDI2ScoreTransformer | 53,99 s en tout, 12 mesures, 127 têtes de notes pour 123 attaques, MusicXML et aperçu Verovio contrôlés | Proposition à relire. Aucune partition éditée de référence pour noter la gravure |
| MUSC + GraphNet, URMP 13, 30 s par partie | P1 en 71,29 s, 44/51 associées pour 48 estimées, F1 0,8889. P2 en 74,06 s, 47/50 pour 50 estimées, F1 0,9400 | Deux pistes isolées de la même œuvre. La proximité éventuelle avec les données de développement limite les conclusions |
| Réactivité pendant une autre exécution complète P1 | 78,18 s de calcul MUSC, 102,01 s de bout en bout. 167 consultations de l’historique, médiane 30,23 ms, maximum 79,65 ms | Mesures TestClient de l’API locale pendant ce calcul, sans coût réseau ni rendu |
| GraphNet, même ordre et hauteur que l’annotation | MAE nominale puis corrigée de 117,38 à 20,45 ms sur 50 paires et de 121,56 à 53,28 ms sur 49 paires. Médianes corrigées 9,6 et 11,2 ms | Comparaison sans filtrage sur l’écart prédit. Une annotation supplémentaire en fin de chaque référence. L’ordre doit être vérifié pour toute autre œuvre |
| Coordination seule et trio URMP | Les deux routes ont renvoyé HTTP 200 en 5,18 et 3,25 s. 50 attaques prévues pour P1 | Contrôle de fonctionnement collectif. Aucune annotation de cohésion du trio |
| O05, PianoVAM, Scarlatti K.360, une vidéo test | Deux segments consécutifs proches de 15 s en 33,24 et 57,54 s. Main 104/104, doigt exact 42/42 puis 61/62 | Coins fournis, MIDI joué synchronisé, annotation experte réservée au contrôle. Le résultat ne mesure pas la chaîne avec détection audio |
| Guitare, trois clips GuiFiR | 101, 80 et 80 images. Positions stables sur 34,0 %, 55,6 % et 42,9 % du temps. De 54,43 à 55,77 s. En mode observation, 11 positions sans verdict sur le deuxième clip | Pas de vérité terrain d’accord exploitable ici. Capodastre et formes changeantes. Les quatre repères manuels et la géométrie conditionnent le résultat |
| O06, deux violonistes assis URMP 13 | Deux extraits de 12 s en 28,16 et 20,83 s. 72/72 images suivies chacun, neuf retours après calibrage chacun, règles et cinq KP2 actifs | Fonctionnement sur vidéo, genoux parfois hors cadre. Ni diagnostic, ni précision clinique |
| Scanner, trois pages du projet OMR | 8, 7 et 10 portées, 560, 431 et 322 symboles proposés, 5, 6 et 7 zones de texte. De 13,66 à 25,39 s. Zéro région sur 12 validée | Segmentation, OCR et décodeur chargés. Les trois pages demandent une révision. Aucun export validé ou notation d’élève à partir de ces images |

### Reproduire les comparaisons

- Piano, MAESTRO v3.0.0, fichier `MIDI-Unprocessed_08_R1_2008_01-05_ORIG_MID--AUDIO_08_R1_2008_wav--2` de la livraison audio et MIDI homonyme des [annotations MAESTRO](https://storage.googleapis.com/magentadata/datasets/maestro/v3.0.0/maestro-v3.0.0-midi.zip). Début 0,96484375 s, carte de tempo du MIDI. Comparer les instants d’origine du JSON à l’annotation.
- Violon, pistes de démonstration et `Notes_1_vn_13_Hark.txt`, `Notes_2_vn_13_Hark.txt` d’URMP. Les fréquences sont arrondies au demi-ton le plus proche. L’évaluation associe en ordre temporel, une fois par attaque, à hauteur MIDI égale et à ±50 ms, sans recaler les prédictions. F1 = 2 × associations / (estimées + annotées). Le bilan d’exercice P1 donne 44/50 à ±250 ms contre le MIDI de la partition, une autre cible. L’erreur temporelle GraphNet compare l’annotation à l’instant nominal augmenté du décalage prédit.
- [PianoVAM](https://huggingface.co/datasets/PianoVAM/PianoVAM_v1), vidéo `2024-09-02_14-10-41.mp4`, débuts 0 et 15 s. Coins normalisés de recordings.csv, MIDI reconstruit uniquement avec attaque, durée, hauteur et vélocité. Comparaison par hauteur et attaque arrondie au centième avec label_gt, 0 à 4 pour L1 à L5 puis 5 à 9 pour R1 à R5. Une main non visible entraîne une abstention.
- [GuiFiR](https://github.com/kmu-ee-ailab/guifir_dataset), clips acoustic_YourName_11, CinnamonGirl_20 et ShapeOfYou_11. Sur une projection 409 × 230, repères sillet puis douzième frette, côté grave puis aigu, respectivement (290,74) (290,94) (150,73) (150,97), (333,54) (333,71) (206,68) (206,88), (326,72) (326,90) (199,72) (199,94).
- OMR, fichiers fur elise.png, images (2).jpeg et images.png. Les performances originales de segmentation et de transcription rapportées dans le README de Score Studio sont séparées dans le Laboratoire. Une bonne localisation de pixels ne garantit pas une hauteur correcte.

Depuis la racine avec l’environnement activé, télécharger les exports JSON de chaque prise et adapter les chemins.

```powershell
python scripts/measure_attacks.py piano.json original.mid 15
python scripts/measure_attacks.py violon1.json Notes_1_vn_13_Hark.txt 30
python scripts/measure_attacks.py violon2.json Notes_2_vn_13_Hark.txt 30
```

## Architecture et limites

- Une seule file locale, trois travaux en cours ou en attente, un processus de calcul à la fois. Le serveur ne charge pas les modèles instrumentaux au démarrage. Les ressources vérifiées servent à l’inférence. Un échec de la notation facultative laisse le MIDI et le MusicXML non mesuré disponibles si le relevé initial est terminé. Un délai global avant ce point ou une annulation arrête le travail.
- Les temps originaux servent aux écarts et au MIDI. La quantification est séparée. La grille monodique du violon ne remplace pas l’export polyphonique piano. La notation piano charge strictement les paramètres du modèle et isole le code d’inférence du dépôt vérifié. La couche de sérialisation Lightning est remplacée par le module Torch et sa propriété de périphérique. Le rendu de la première page est temporaire. Seul le MusicXML est conservé dans l’observation.
- Le travail guidé exige au moins quatre associations et 50 % de couverture. Parmi les groupes de quatre attaques distinctes, le passage proposé maximise la médiane des écarts absolus avec au moins trois notes associées. C’est une invitation à écouter et vérifier. Pour deux essais, le bilan conserve les cibles communes et exige au moins quatre correspondances couvrant la moitié de la référence. Le tempo, l’instrument, la partie, la méthode, les cibles relatives et les ressources doivent rester compatibles. Le premier départ peut varier. Une empreinte identique détecte les copies exactes uniquement.
- Une prise est enregistrée sur demande. Le profil conserve les résultats et les cibles temporelles et musicales utiles à la reprise, sans son, vidéo ou fichier de partition original. La suppression d’une observation n’efface pas les observations distinctes déjà sauvées. Les profils locaux ne sont pas des comptes authentifiés. Garder le serveur en boucle locale sur une machine de confiance.
- Les mesures n’entrent ni dans Elo, ni dans MultimodalGRU, ni dans les règles de maîtrise. Aucun apprentissage ni génération de cohortes. Le micro a été testé avec l’entrée de contrôle Chromium. La caméra physique, les GPU et une installation complète sur une deuxième machine restent à valider.

## Installer ou contrôler un autre poste

Commencer par les [dépendances Windows et les ressources historiques](../README.md), les [quatre archives officielles et les deux détecteurs](ATELIER.md) puis [MUSC](VIOLON.md). Utiliser les copies autorisées des ressources O08, GraphNet, du trio et de Score Studio dans leurs répertoires de runtime respectifs. Ne jamais recopier les bases d’un utilisateur pour préparer un autre poste. La présente version a été contrôlée sous Python 3.13.5, PyTorch et torchaudio 2.10 CPU avec certains paquets du site utilisateur. Le lecteur original est utilisé par son adaptateur, sans exécuter son programme d’installation.

### Notation et OCR facultatifs

Conserver les quatre ressources suivantes dans un dossier privé. Les noms des arguments sont indépendants du nom du fichier téléchargé. Les empreintes complètes sont figées dans [install_notation.py](../scripts/install_notation.py).

| Argument | Provenance |
|---|---|
| --source | [Archive source MIDI2ScoreTransformer](https://codeload.github.com/TimFelixBeyer/MIDI2ScoreTransformer/zip/refs/heads/main) telle que reçue au commit `115432bda16ca16e0fec2e9465788f2ba369971f`. Si la branche évolue, réutiliser l’archive vérifiée de cette version. Un autre format de ZIP peut avoir un SHA différent |
| --music | [Fork music21 au commit 0ed70bb](https://codeload.github.com/TimFelixBeyer/music21/zip/0ed70bb38f2017dc04cb19aada24e88a141517e2) |
| --weights | [MIDI2ScoreTF.ckpt v0.0.1](https://github.com/TimFelixBeyer/MIDI2ScoreTransformer/releases/download/v0.0.1/MIDI2ScoreTF.ckpt), 389 829 880 octets |
| --ocr | [Tesseract eng.traineddata](https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/eng.traineddata), version vérifiée |

Dans PowerShell depuis la racine, sur un environnement neuf avec les dépendances Atelier et tests déjà installées, adapter le dossier de réception et les noms. Ne pas écraser des paquets d’une autre installation.

```powershell
$python = ".\.venv\Scripts\python.exe"
$src = "$HOME\Downloads"
& $python -I -B scripts/install_notation.py --source "$src\m2source.zip" --music "$src\music21-0ed.zip" --weights "$src\MIDI2ScoreTF.ckpt" --ocr "$src\eng.traineddata"
& $python -m pip install pillow pypdfium2 PyYAML requests regex safetensors tqdm packaging fsspec filelock chardet six joblib
& $python -m pip install --target runtime/atelier/optical/packages --no-deps --only-binary=:all: tesserocr==2.13.0 verovio==6.4.1
& $python -m pip install --target runtime/atelier/engraving/packages --no-deps --only-binary=:all: transformers==4.48.3 tokenizers==0.21.4 huggingface-hub==0.28.1 pretty_midi==0.2.11.post0 more-itertools==10.7.0 jsonpickle==4.1.1 webcolors==24.11.1 importlib-resources==6.5.2
& $python -I -B -X utf8 scripts/check_release.py
$env:DECLIC_PYTHON = (Resolve-Path $python).Path
.\Jury.cmd --check
```

Les modules de notation sont importés dans le processus jetable uniquement. Sans eux, la transcription piano conserve le relevé non mesuré. Sans OCR, vérifier le statut de lecture du texte. Le prévol global exige toutes les options pour la soutenance et ne remplace pas un essai réel. Contrôles effectués ici, 36 empreintes valides et réinstallation dans un dossier vide de 30 ressources Atelier et quatre ressources de notation/OCR. Il s’agit d’un contrôle des installateurs hors ligne avec les bibliothèques déjà présentes. L’installation complète dans un nouveau système sans cache reste à faire.

Les poids, sources tierces extraites, vidéos, annotations privées et bases restent hors Git. Respecter les licences et les autorisations des contributeurs, dont AGPL-3.0 pour MUSC et les conditions de recherche de GuiFiR. La validation locale ne confère aucun droit de diffusion. Ne pas publier ces dossiers ni les enregistrements personnels. Voir [provenance et droits](DATA_PROVENANCE_AND_RIGHTS.md).

### Contrôles ciblés sans apprentissage

Utiliser une base de test vide et les modules déjà installés, avec les ressources locales. Le navigateur crée sa propre base. Les contrôles vidéo et audio facultatifs demandent des chemins absolus vers des extraits autorisés. Ne pas lancer globalement les autres suites de recherche.

```powershell
$env:DECLIC_LEARNING_DB = Join-Path $env:TEMP ("pupitre-" + [guid]::NewGuid() + ".sqlite")
$env:DECLIC_EVENTS_DB = Join-Path $env:TEMP ("events-" + [guid]::NewGuid() + ".sqlite")
$env:DECLIC_OMR_ROOT = (Resolve-Path runtime/producers/omr-original).Path
$env:PYTEST_DISABLE_PLUGIN_AUTOLOAD = "1"
& $python -m pytest -q -s tests/test_learning.py tests/test_learning_timeline.py tests/test_local_guard.py tests/test_ensemble.py tests/test_coordination_service.py tests/test_fusion.py tests/test_multimodal_gru.py tests/test_dl_shadow.py tests/test_atelier.py tests/test_violin.py tests/test_release.py
& $python -m pytest -q -s tests/test_body_limit_headers.py tests/test_learner_ux.py tests/test_multimodal_api.py tests/test_scientific_integration.py
# Avec Node, Playwright et Chromium disponibles
node tests/browser/pupitre_e2e.cjs
```

Les deux groupes ont donné 175 et 90 réussites. Après correction de l’étiquette des pistes URMP, les 83 contrôles concernés ont été rejoués avec succès. Le dernier passage P1 a pris 76,62 s, dont 59,14 s de calcul MUSC. Pendant ce passage, 128 lectures de l’historique ont pris 23,38 ms en médiane, au maximum 45,03 ms. Les contrôles Chromium ont inclus la création du profil, la reprise et la fin d’une séance, la progression, le changement de profil, les exports, les refus d’analyse, le micro de test, les 18 routes mobiles et le Laboratoire. Pour le parcours étendu, définir DECLIC_TEST_WAV (extrait piano), DECLIC_TEST_VIOLIN (11 s du début de P1), DECLIC_TEST_SCAN (page PNG), DECLIC_TEST_NEGATIVE_MP4 (vidéo sans mains avec son piano) et DECLIC_TEST_WRITTEN=1. Le test micro vérifie le transport uniquement. Les mesures sur interprètes utilisent les fichiers réels décrits plus haut.
