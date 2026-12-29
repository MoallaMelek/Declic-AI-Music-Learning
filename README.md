<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/ds/logo-sombre.svg">
  <img src="web/ds/logo.svg" width="112" alt="Logo DÉCLIC">
</picture>

# DÉCLIC

**Une application d’apprentissage de la musique qui écoute, regarde, corrige et prévoit.**<br>
Elle réunit plus de dix modèles d’IA dans une seule interface, et tout tourne sur ton ordinateur.

<img src="docs/assets/badges/python-3-12.svg" alt="Python 3.12+">
<img src="docs/assets/badges/fastapi.svg" alt="FastAPI">
<img src="docs/assets/badges/pytorch.svg" alt="PyTorch">
<img src="docs/assets/badges/opencv.svg" alt="OpenCV">
<img src="docs/assets/badges/mediapipe.svg" alt="MediaPipe">
<img src="docs/assets/badges/javascript.svg" alt="JavaScript">
<img src="docs/assets/badges/sqlite.svg" alt="SQLite">

[Fonctionnalités](#fonctionnalités) · [Architecture](#architecture) · [Modèles](#modèles-dia) · [Résultats](#résultats) · [Installation](#installation) · [Documentation](#documentation) · **[English](README.en.md)**

<img src="docs/assets/visite/visite.gif" width="88%" alt="Tour animé de DÉCLIC">

</div>

## Présentation

Apprendre un instrument seul est difficile : personne ne dit si la note arrive trop tard, si le doigt est le bon, ou quoi travailler ensuite. DÉCLIC répond à ces trois questions.

- **Il observe** : photo de partition, enregistrement audio, vidéo des mains, du manche ou de la posture. Le clavier et le manche se repèrent tout seuls, et tous les formats courants passent : PDF, photos d’iPhone, MOV, MKV, MP3, M4A…
- **Il explique** : chaque retour dit ce qui ne va pas, à quelle seconde, et quoi faire à la place.
- **Il s’adapte** : avant chaque exercice, il estime la chance de réussir et choisit la suite d’après tout l’historique de l’élève.
- **Il parle français et anglais** : deux touches dans la barre du haut, FR et EN, changent toute l’application : chaque page, chaque conseil, le nom des notes. Une seule langue à la fois, l’anglais à la première visite.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/visite/accueil-sombre.jpg">
  <img src="docs/assets/visite/accueil.jpg" alt="Accueil : la leçon du jour et un piano jouable">
</picture>

## Fonctionnalités

### S’entraîner sans instrument

Douze exercices adaptatifs pour l’oreille, le rythme, l’harmonie et la lecture, avec jusqu’à six niveaux chacun.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/lecon.jpg" alt="La leçon du jour"><br><sub>La leçon du jour : dix minutes choisies pour l’élève</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/guide.jpg" alt="Lire la musique"><br><sub>Lire la musique en trente secondes, pour partir de zéro</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/exercices.jpg" alt="Page S’entraîner"><br><sub>Le catalogue d’exercices</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/exercice.jpg" alt="Un exercice en cours"><br><sub>Rejouer une mélodie entendue, au clavier de l’écran</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/morceaux.jpg" alt="Page Morceaux"><br><sub>Le répertoire, du plus simple au plus long</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/morceau.jpg" alt="Apprendre un morceau"><br><sub>Un morceau à écouter, à apprendre note par note, puis à jouer en entier</sub></td>
</tr>
</table>

### L’atelier : l’IA regarde et écoute ton jeu

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/atelier.jpg" alt="Page Atelier"><br><sub>Tous les outils d’analyse au même endroit</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/r-scan.jpg" alt="Partition lue"><br><sub><b>Lecture de partition</b> : la photo devient une musique à écouter et à corriger</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/r-audio.jpg" alt="Transcription audio"><br><sub><b>Transcription</b> : 231 notes reconnues dans un enregistrement de piano, exportables en MIDI et MusicXML</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/r-piano.jpg" alt="Doigtés au piano"><br><sub><b>Doigtés au piano</b> : le doigt utilisé pour chaque note, et lequel prendre à la place</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/r-guitare.jpg" alt="Accord de guitare"><br><sub><b>Accords de guitare</b> : les doigts détectés sur le manche, comparés à l’accord voulu</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/r-posture.jpg" alt="Posture"><br><sub><b>Posture</b> : un conseil principal, et le moment exact à revoir</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/jeu.jpg" alt="Mini-jeu pendant l’analyse"><br><sub>Pendant l’analyse : la progression réelle, et un mini-jeu pour patienter</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/at-guitare.jpg" alt="Vérifier un accord"><br><sub>Chaque outil se prend en main sans mode d’emploi</sub></td>
</tr>
</table>

### Jouer seul et à plusieurs

De deux à quatre musiciens, un enregistrement chacun. DÉCLIC mesure l’avance ou le retard de chaque note, puis rédige un conseil différent pour chaque personne en croisant la prise avec son propre parcours.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/ensemble.jpg" alt="Jouer à plusieurs"><br><sub>Jouer à plusieurs, avec des prises d’exemple</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/seul.jpg" alt="Jouer seul"><br><sub>Jouer dans le temps, seul avec la partition</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/r-ensemble.jpg" alt="Un conseil pour chaque musicien"><br><sub>Trois musiciens, trois conseils personnels</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/r-seul.jpg" alt="Mise en place rythmique"><br><sub>Chaque note : trop tôt, au bon moment ou trop tard</sub></td>
</tr>
</table>

### Prédire la réussite

L’application annonce la chance de réussir **avant** la réponse, et dit pourquoi.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/visite/prediction-sombre.jpg">
  <img src="docs/assets/visite/prediction.jpg" alt="Prédiction : 59 % de chances de réussir, avec les raisons">
</picture>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/pred-carte.jpg" alt="Carte des chances"><br><sub>Toutes les chances, par exercice et par niveau</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/labo-conseil.jpg" alt="Laboratoire de prédiction"><br><sub>Au laboratoire : l’avis de chaque modèle et les preuves</sub></td>
</tr>
</table>

### Suivre ses progrès

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/chemin.jpg" alt="Le chemin parcouru"><br><sub>Le parcours, dessiné comme une mélodie que l’on peut écouter</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/savoir.jpg" alt="Ce que tu sais faire"><br><sub>Les savoir-faire, sur un clavier</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/progres.jpg" alt="Vue d’ensemble"><br><sub>Régularité, étapes franchies, bonnes réponses</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/historique.jpg" alt="Historique"><br><sub>Chaque leçon, réponse par réponse</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/mes-morceaux.jpg" alt="Morceaux joués"><br><sub>Le meilleur essai de chaque morceau</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/profil.jpg" alt="Profil"><br><sub>Le profil, l’affichage et la protection par code</sub></td>
</tr>
</table>

### Sur téléphone, en clair et en sombre

<img src="docs/assets/visite/mobile.jpg" alt="DÉCLIC sur téléphone, en thème clair et sombre">

### Le laboratoire

Une application séparée pour la partie scientifique : modèles, mesures, simulations et limites. L’élève n’y est jamais confronté.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/labo.jpg" alt="Accueil du laboratoire"><br><sub>Vue d’ensemble des modèles et des preuves</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/labo-simulation.jpg" alt="Élèves simulés"><br><sub>200 élèves simulés pour éprouver les modèles</sub></td>
</tr>
</table>

## Architecture

```mermaid
flowchart TB
    subgraph F["Navigateur"]
        UI["HTML · CSS · JavaScript<br>Web Audio · MediaRecorder"]
    end
    subgraph S["Serveur local"]
        API["FastAPI · Uvicorn"] --> K["Moteur pédagogique"]
        API --> Q["File d’analyse<br>un processus isolé par tâche"]
    end
    subgraph M["IA sur processeur"]
        A["Audio"]
        P["Vision"]
        G["Gravure"]
        D["Prédiction"]
        O["Partition"]
    end
    UI <-->|"HTTP · JSON"| API
    K --> D
    Q --> A & P & G & O
    API <--> DB[("SQLite<br>profils, réponses, prises")]
```

- **Interface sans framework** : pages légères, piano et sons produits dans le navigateur, thèmes clair et sombre, utilisable au clavier.
- **Analyses isolées** : chaque calcul tourne dans son propre processus, avec délai maximal, annulation et progression réelle.
- **Modèles vérifiés** : l’empreinte SHA-256 de chaque fichier de poids est contrôlée avant le chargement.
- **Local d’abord** : les sons et les vidéos restent sur la machine. L’accès à distance est facultatif et protégé par un code.

| Couche | Technologies |
|---|---|
| Interface | HTML, CSS, JavaScript, Web Audio API |
| Serveur | Python, FastAPI, Uvicorn, Pydantic, SQLite |
| Apprentissage profond | PyTorch, torchaudio, torchvision |
| Vision et partition | OpenCV, MediaPipe, Tesseract, Verovio, music21 |
| Qualité | pytest, Playwright, GitHub Actions |

<details>
<summary><b>Structure du dépôt</b></summary>

```text
axis7/          serveur : exercices, prédiction, API, conseils
  atelier/      transcription, partitions, doigtés, guitare, posture
  multimodal/   coordination entre l’audio, la partition et le mouvement
web/            interface (ds/ : système de design et pages)
artifacts/      modèles de prédiction entraînés et résultats mesurés
notebooks/      préparation des données, entraînements, analyses
tests/          tests automatiques
scripts/        installation, études, contrôles
deploy/         version portable Windows et accès à distance
docs/           documentation technique et scientifique
```
</details>

## Modèles d’IA

| Tâche | Entrée → sortie | Modèle |
|---|---|---|
| Transcription du piano | audio → notes | Onsets and Frames |
| Transcription du violon | audio → notes | MUSC, adapté |
| Gravure | notes → partition | MIDI2ScoreTransformer |
| Lecture optique | photo → notes | Lecteur géométrique, U-Net et décodeur multimodal |
| Coordination | audio et partition → avance ou retard | GraphNet et détecteurs CNN |
| Doigtés au piano | vidéo → doigt de chaque note | MediaPipe Hands et réseaux de doigté |
| Accords de guitare | vidéo → corde et case | ResNet-34 |
| Posture | vidéo → conseils | MediaPipe Pose et ensemble de cinq réseaux |
| Prédiction de la réussite | historique → probabilité | MultimodalGRU, EnhancedGRU, Elo et leur combinaison bayésienne |

## Résultats

**Lecture de partitions**, sur des œuvres tenues à l’écart du développement :

| Pages | Notes | Notes exactes |
|---|---:|---:|
| Imprimées, quatre voix | 3 127 | **99,7 %** |
| Imprimées, une voix | 1 574 | **98,7 %** |
| Une voix, photo simulée | 1 574 | **97,5 %** |
| Quatre voix, photo simulée | 3 127 | **95,0 %** |
| Piano publié, gravure dense | 568 | 66,4 % |

**Prédiction de la réussite**, avant chaque réponse. Log-loss : plus c’est bas, plus c’est juste.

| Évaluation | Réseau seul | Combinaison |
|---|---:|---:|
| 431 réponses réelles | 0,663 | **0,548** |
| 8 920 réponses, simulateur A | 0,552 | **0,522** |
| 8 038 réponses, simulateur B | 0,599 | **0,564** |

> [!NOTE]
> La combinaison gagne nettement sur le réseau seul. Sur le seul élève réel mesuré, elle fait jeu égal avec la formule Elo. L’effet sur l’apprentissage n’a pas encore été étudié, et les analyses vidéo peuvent se tromper.

Méthodes et intervalles de confiance : [lecture de partitions](docs/OMR_EVALUATION.md), [combinaison de modèles](docs/CONSEIL.md), [élèves simulés](docs/PHASE11_SIMULATION_REPORT.md), [performances](docs/PERFORMANCE.md).

## Installation

**Prérequis** : Python 3.12 ou plus récent, Git, et environ 4 Go d’espace libre. Aucune carte graphique.

```bash
git clone https://github.com/MoallaMelek/Declic-AI-Music-Learning.git
cd Declic-AI-Music-Learning
python -m venv .venv
```

```bash
# Windows
.venv\Scripts\activate
# Linux
source .venv/bin/activate
```

```bash
pip install -e ".[atelier,test]" --extra-index-url https://download.pytorch.org/whl/cpu
uvicorn axis7.server:app --port 8000
```

Ouvre **http://127.0.0.1:8000**.

> [!IMPORTANT]
> Les exercices, les morceaux, les progrès et la prédiction fonctionnent avec ce dépôt seul. L’atelier et le jeu à plusieurs utilisent en plus 1,1 Go de poids, trop lourds pour GitHub, à placer dans `runtime/`. Voir le [guide de l’atelier](docs/ATELIER.md).

**Tests**

```bash
pytest -q
```

La suite compte un millier de tests : calculs musicaux, prédiction, API, sécurité des fichiers reçus, et contenu des pages.

## Documentation

| Sujet | Document |
|---|---|
| Atelier : utilisation, installation, limites | [ATELIER.md](docs/ATELIER.md) |
| Français et anglais | [LANGUES.md](docs/LANGUES.md) |
| Prédiction et explications | [PREDICTION.md](docs/PREDICTION.md) |
| Combinaison des modèles et conseils personnels | [CONSEIL.md](docs/CONSEIL.md) |
| Lecture de partitions : protocole et mesures | [OMR_EVALUATION.md](docs/OMR_EVALUATION.md) |
| Étude sur élèves simulés | [PHASE11_SIMULATION_REPORT.md](docs/PHASE11_SIMULATION_REPORT.md) |
| Identité visuelle | [IDENTITE.md](docs/design/IDENTITE.md) |
| Données : provenance et droits | [DATA_PROVENANCE_AND_RIGHTS.md](docs/DATA_PROVENANCE_AND_RIGHTS.md) |

---

<div align="center">
<sub>
Conçu et développé par <a href="https://github.com/MoallaMelek"><b>Melek Moalla</b></a> · ESPRIT, 2026<br>
Projet de fin d’année de l’équipe Déclic, dont les modèles d’analyse musicale sont intégrés ici. Développé avec l’assistance de Claude et de Codex.
</sub>
</div>
