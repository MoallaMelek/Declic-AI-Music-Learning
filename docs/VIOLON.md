# Violon dans l’Atelier instrumental

Le [scénario de soutenance](SOUTENANCE.md) ajoute l’exemple URMP prérempli, le mode de démonstration isolé et des mesures face aux annotations individuelles des deux violons. Les valeurs historiques ci-dessous portent sur la référence musicale nominale. Les observations sauvegardées depuis cette mise à jour incluent la fenêtre symbolique utile à la reprise.

Lance **Pupitre.cmd** dans cette copie, puis **Partition → Atelier instrumental → Transcrire → violon**. Si le serveur tournait déjà avant la mise à jour, relance-le. Le piano reste sélectionné par défaut.

## Essayer sur une prise réelle

1. Choisis un violon seul en WAV, FLAC ou MP3, mono ou stéréo. L’atelier lit les 30 premières secondes, dans la limite de 48 Mo. Une prise silencieuse, invalide ou de moins de 250 ms est refusée.
2. Pour reproduire l’exemple, utilise `runtime/demo-ensemble/piste_1_violon.wav`. Dans **Comparer avec une partition**, charge `Sco_13_Hark_vn_vn_va.mid` du même dossier. Indique **P1**, **115,9 BPM**, puis **3,11 s** pour la première attaque attendue. Coche GraphNet.
3. Dans **Écriture de la partition**, choisis la mesure et, si tu le connais, le tempo écrit. Pour reproduire la vérification de l’API, utilise 4/4 et 115,9 BPM. Lance l’analyse. Le travail reste local, avec progression et annulation.
4. Vérifie les attaques à l’oreille en cliquant dans le relevé. Télécharge le MIDI, le MusicXML ou les données JSON. **Garder dans ma progression** conserve l’observation sur le profil actif. L’audio et le fichier de référence temporaires sont supprimés. Seuls les résultats, les paramètres nécessaires et les empreintes restent dans l’historique.

## Deux horloges

| Sortie | Convention |
| --- | --- |
| JSON, champ `notes` | Débuts et fins en secondes depuis le début du son, y compris le silence initial. Hauteurs MIDI entières. Vélocité estimée à partir de l’activation du réseau. |
| MIDI | Programme violon 40 en base zéro. Horloge technique de 1 920 ticks/s. Erreur d’arrondi maximale de 0,27 ms sur les attaques. |
| Comparaison | Une note attendue peut être associée une seule fois à une note de même hauteur dans une fenêtre de ±250 ms. Une valeur négative indique une avance. Le tempo de référence suit le fichier, sauf si tu fournis un tempo fixe. Les attaques au-delà de l’extrait sont exclues. |
| MusicXML et aperçu | Le champ JSON `notation.events` contient le début et la fin en ticks, puis la hauteur. Quatre ticks par noire. L’origine est la première attaque détectée. Le tempo écrit et la mesure ne changent aucune comparaison. |

Le convertisseur du notebook 05 répartit les notes simultanées entre accords et voix. Il ajoute les silences, les points et les liaisons de prolongation. Le tempo écrit estimé est constant, avec une valeur de secours de 100 BPM si les intervalles sont insuffisants. Un tempo double ou moitié reste possible. La grille ne restitue pas les triolets, le rubato, les anacrouses ou la tonalité d’origine. L’aperçu local relit le MusicXML par groupes de quatre mesures. Pour les chevauchements complexes, vérifier l’export dans un éditeur de partitions.

Le piano conserve son export temporel. Le convertisseur de violon impose une portée en clé de sol, un programme de violon et une seule origine métrique. Son application directe au piano perdrait les distinctions de registre et de main.

## Ce que signifie le bilan

GraphNet mesure les décalages des attaques **attendues** dans le son original. Il requiert une partie monodique indépendante, un WAV ou FLAC de 4 à 30 s, au moins 16 kHz et 12 Mo maximum. Le contrôle de tessiture, la séparation minimale de 80 ms et les limites du service de coordination restent actifs. Si GraphNet refuse la prise, la transcription reste accessible. MUSC calcule sa médiane sur les seules notes associées. Les deux populations peuvent différer.

Le Bilan croisé de Coordination propose les observations du même profil dont l’empreinte audio correspond. La mention de référence commune exige aussi le même instrument, la même empreinte de partition, la même partie, le même tempo de remplacement et le même départ. Réencoder le son change son empreinte. L’atelier ne crée pas d’essai de solfège, de note Elo ou de prédiction MultimodalGRU. Les profils locaux séparent les observations dans l’application. Ils ne remplacent pas des comptes système protégés.

## Installation reproductible

Les ressources sont déjà installées sur cette copie. Sur une autre machine, suivre [l’installation de l’atelier](ATELIER.md), puis disposer du ZIP reçu et de la [révision MUSC vérifiée](https://github.com/MTG/violin-transcription/tree/17e198cad1f355c566a26a6d58ee0559fd198ffa). Depuis la racine du dépôt dans PowerShell, avec les sources extraites dans le dossier indiqué, exécuter

```powershell
.\.venv\Scripts\python.exe -I -B -X utf8 scripts\install_violin.py "$HOME\Downloads\transfer-01a2753f.zip" "$HOME\Downloads\violin-transcription-17e198cad1f355c566a26a6d58ee0559fd198ffa"
```

L’installateur hors ligne vérifie les sources, la configuration, la licence et les poids par SHA-256. Il conserve la licence AGPL-3.0 avec le sous-ensemble local dans `runtime/atelier/violin`. Il refuse d’écraser un fichier différent. Les droits de redistribution des poids et de la contribution restent à vérifier avant diffusion. Aucun poids, média, fichier de profil ou code MUSC généré n’est inclus dans le commit.

Le processus de calcul vérifie à nouveau les empreintes, puis charge sur CPU `violin_model.pt` et les trois têtes de `musc_urmp_heads (1).pt` avec chargement strict et `weights_only=True`. Les 1 098 tenseurs de base et les poids de taille 58 × 256 avec biais de taille 58 pour chaque tête ont été contrôlés. Une instance est chargée par prise et libérée à la fin du processus. Aucun téléchargement à l’inférence.

Le calcul utilise CUDA si PyTorch le détecte et le CPU sinon. Le rapport indique le périphérique utilisé. Seul le chemin CPU a pu être validé sur ce poste. Le traitement reste limité à un processus à la fois et à 180 secondes par prise. Sur un poste plus lent, raccourcir l’extrait en cas de dépassement.

Le chemin du notebook 04 utilise 44,1 kHz, un pas de 256 échantillons, 512 trames par fenêtre et deux fenêtres par lot. La normalisation est locale à la fenêtre. Les quatre sorties du réseau sont calculées. Le décodeur Spotify utilise les activations de note et d’attaque, avec les seuils livrés de 0,3 et 0,5 et une durée minimale nominale de 127,7 ms. Il n’utilise pas directement la tête de fin pour placer les fins de notes. Les glissés et les vibratos ne sont pas exportés en pitch bends. Les notebooks ont été lus comme texte. Aucun entraînement ou ajustement de paramètres.

## Contrôles du 14 décembre 2026

URMP 13, *Hark the Herald*, violon 1, 30 s, CPU, deux threads. Les mesures ci-dessous décrivent une prise de contrôle. Elles ne constituent pas une estimation de performance sur de nouveaux musiciens.

| Contrôle | Résultat |
| --- | --- |
| Premier passage isolé | 77,325 s de calcul MUSC, 91,61 s avec initialisation et décodage |
| Deux passages via l’API avec GraphNet | 62,124 et 68,367 s de calcul MUSC. 83,33 et 86,49 s de bout en bout, interrogation périodique incluse |
| Réactivité pendant ces traitements | 139 puis 142 lectures de l’historique via TestClient. Médianes de 23,57 et 29,98 ms. Maximum observé de 71,33 ms |
| Transcription et référence | 48 notes estimées, 44 associées sur 50 attendues, 6 absentes et 4 supplémentaires. Décalage médian des associations de +58,5 ms |
| GraphNet | 50 attaques évaluées, médiane de −0,5 ms, écart absolu moyen de 109,52 ms et 34 % dans ±80 ms |
| Notation | Déplacement médian des débuts et fins de 22,2 ms. L’export MIDI a été relu et comparé aux secondes originales |

Après ajout de la sélection automatique du périphérique, les neuf tests du violon ont de nouveau réussi en 117,70 s. Le dernier passage CPU a reproduit les 48 notes et les 44 associations, avec 62,048 s de calcul et 83,25 s de bout en bout. Sur 138 lectures de l’historique, la médiane était de 21,59 ms et le maximum de 1 093,54 ms. Une pointe de latence reste donc possible. Ces temps incluent le client de test local et ne mesurent pas le rendu à l’écran.

Les 168 tests sélectionnés ont réussi en 199,83 s sur des bases temporaires. Ils couvrent notamment le profil, les exports avant et après archivage, les permissions entre profils, les entrées silencieuses ou corrompues, les ressources absentes, la comparaison, la coordination et les régressions de l’atelier. Le décodage stéréo WAV, FLAC et MP3 a été testé. La prise réelle de bout en bout était un WAV.

Le scénario Chromium `tests/browser/pupitre_e2e.cjs` accepte `DECLIC_TEST_VIOLIN` pour la piste P1 et `DECLIC_TEST_WAV` pour le piano. Il crée sa propre base temporaire. Le test navigateur a utilisé les 11 premières secondes de P1, puis une prise de piano. Il a vérifié le réglage écrit à 3/4, la navigation entre les groupes de mesures, les trois téléchargements, GraphNet, la réouverture depuis Progression et le changement de profil. Les vérifications sur 18 pages mobiles portent sur la largeur de page. Elles ne remplacent pas un essai sur téléphone physique.

Pour reproduire les vérifications sans lancer d’autres suites, avec les dépendances de test déjà présentes, le kit violon installé et les ressources URMP, OMR et GraphNet disponibles, lancer ces commandes depuis la racine du dépôt. Les tests accèdent à des profils temporaires.

```powershell
$env:DECLIC_LEARNING_DB = Join-Path $env:TEMP ("pupitre-test-" + [guid]::NewGuid() + ".sqlite")
$env:DECLIC_OMR_ROOT = "$PWD\runtime\producers\omr-original"
.\.venv\Scripts\python.exe -m pytest -q -s tests/test_learning.py tests/test_learning_timeline.py tests/test_local_guard.py tests/test_ensemble.py tests/test_coordination_service.py tests/test_fusion.py tests/test_multimodal_gru.py tests/test_dl_shadow.py tests/test_atelier.py tests/test_violin.py
$env:DECLIC_PYTHON = "$PWD\.venv\Scripts\python.exe"
$env:DECLIC_TEST_VIOLIN = "$PWD\runtime\demo-ensemble\piste_1_violon.wav"
node tests/browser/pupitre_e2e.cjs
```
