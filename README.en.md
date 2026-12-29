<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/ds/logo-sombre.svg">
  <img src="web/ds/logo.svg" width="112" alt="Logo DÉCLIC">
</picture>

# DÉCLIC

**A music-learning app that listens, watches, corrects and predicts.**<br>
More than ten AI models behind one interface, running entirely on your own computer.

<img src="docs/assets/badges/python-3-12.svg" alt="Python 3.12+">
<img src="docs/assets/badges/fastapi.svg" alt="FastAPI">
<img src="docs/assets/badges/pytorch.svg" alt="PyTorch">
<img src="docs/assets/badges/opencv.svg" alt="OpenCV">
<img src="docs/assets/badges/mediapipe.svg" alt="MediaPipe">
<img src="docs/assets/badges/javascript.svg" alt="JavaScript">
<img src="docs/assets/badges/sqlite.svg" alt="SQLite">

[Features](#features) · [Architecture](#architecture) · [Models](#ai-models) · [Results](#results) · [Installation](#installation) · [Documentation](#documentation) · **[Français](README.md)**

<img src="docs/assets/visite/visite.gif" width="88%" alt="Animated tour of DÉCLIC">

</div>

## Overview

Learning an instrument alone is hard: nobody tells you whether a note came in late, whether you used the right finger, or what to practise next. DÉCLIC answers all three. The interface is in French.

- **It observes**: a photo of a score, an audio recording, a video of your hands, fretboard or posture. The keyboard and the fretboard are located automatically, and every common format works: PDF, iPhone photos, MOV, MKV, MP3, M4A…
- **It explains**: every piece of feedback says what went wrong, at which second, and what to do instead.
- **It adapts**: before each exercise it estimates the chance of success, and picks what comes next from the learner’s full history.
- **It speaks English and French**: two keys in the top bar, FR and EN, switch the whole app: every page, every piece of feedback, the names of the notes. One language at a time, English on the first visit.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/visite/accueil-sombre.jpg">
  <img src="docs/assets/visite/accueil.jpg" alt="Home: today’s lesson and a playable piano">
</picture>

## Features

### Practise without an instrument

Twelve adaptive exercises for ear, rhythm, harmony and reading, with up to six levels each.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/lecon.jpg" alt="Daily lesson"><br><sub>The daily lesson: ten minutes chosen for the learner</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/guide.jpg" alt="Reading music"><br><sub>Read music in thirty seconds, starting from zero</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/exercices.jpg" alt="Practice page"><br><sub>The exercise catalogue</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/exercice.jpg" alt="An exercise"><br><sub>Play back a melody on the on-screen keyboard</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/morceaux.jpg" alt="Songs page"><br><sub>The repertoire, from simplest to longest</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/morceau.jpg" alt="Learning a song"><br><sub>Listen to a song, learn it note by note, then play it through</sub></td>
</tr>
</table>

### The workshop: AI watches and listens to you play

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/atelier.jpg" alt="Workshop page"><br><sub>Every analysis tool in one place</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/r-scan.jpg" alt="Score read from a photo"><br><sub><b>Score reading</b>: a photo becomes music you can hear and correct</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/r-audio.jpg" alt="Audio transcription"><br><sub><b>Transcription</b>: 231 notes recognised in a piano recording, exportable to MIDI and MusicXML</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/r-piano.jpg" alt="Piano fingering"><br><sub><b>Piano fingering</b>: the finger used for each note, and which one to use instead</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/r-guitare.jpg" alt="Guitar chord"><br><sub><b>Guitar chords</b>: fingers detected on the fretboard, compared with the intended chord</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/r-posture.jpg" alt="Posture"><br><sub><b>Posture</b>: one main piece of advice, and the exact moment to review</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/jeu.jpg" alt="Mini-game"><br><sub>While you wait: real progress, and a mini-game</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/at-guitare.jpg" alt="Checking a chord"><br><sub>Every tool works without a manual</sub></td>
</tr>
</table>

### Play solo or together

Two to four musicians, one recording each. DÉCLIC measures how early or late every note is, then writes different advice for each person by combining the recording with their own learning history.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/ensemble.jpg" alt="Play together"><br><sub>Play together, with sample recordings</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/seul.jpg" alt="Play solo"><br><sub>Play in time, alone with the score</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/r-ensemble.jpg" alt="Advice for each musician"><br><sub>Three musicians, three personal pieces of advice</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/r-seul.jpg" alt="Timing"><br><sub>Each note: too early, on time or too late</sub></td>
</tr>
</table>

### Predict success

The app states your chance of success **before** you answer, and says why.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/visite/prediction-sombre.jpg">
  <img src="docs/assets/visite/prediction.jpg" alt="Prediction: 59% chance of success, with the reasons">
</picture>

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/pred-carte.jpg" alt="Map of chances"><br><sub>Every chance, by exercise and level</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/labo-conseil.jpg" alt="Prediction lab"><br><sub>In the lab: what each model thinks, with the evidence</sub></td>
</tr>
</table>

### Track progress

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/chemin.jpg" alt="Learning path"><br><sub>The learning path, drawn as a melody you can listen to</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/savoir.jpg" alt="Skills"><br><sub>Skills, laid out on a keyboard</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/progres.jpg" alt="Overview"><br><sub>Consistency, steps reached, correct answers</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/historique.jpg" alt="History"><br><sub>Every lesson, answer by answer</sub></td>
</tr>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/mes-morceaux.jpg" alt="Songs played"><br><sub>The best take of each song</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/profil.jpg" alt="Profile"><br><sub>Profile, display settings and code protection</sub></td>
</tr>
</table>

### On mobile, light and dark

<img src="docs/assets/visite/mobile.jpg" alt="DÉCLIC on a phone, light and dark themes">

### The laboratory

A separate app for the science: models, measurements, simulations and limits. Learners never have to see it.

<table>
<tr>
<td width="50%" valign="top"><img src="docs/assets/visite/labo.jpg" alt="Lab home"><br><sub>Overview of the models and the evidence</sub></td>
<td width="50%" valign="top"><img src="docs/assets/visite/labo-simulation.jpg" alt="Simulated learners"><br><sub>200 simulated learners to stress-test the models</sub></td>
</tr>
</table>

## Architecture

```mermaid
flowchart TB
    subgraph F["Browser"]
        UI["HTML · CSS · JavaScript<br>Web Audio · MediaRecorder"]
    end
    subgraph S["Local server"]
        API["FastAPI · Uvicorn"] --> K["Teaching engine"]
        API --> Q["Analysis queue<br>one isolated process per job"]
    end
    subgraph M["AI on CPU"]
        A["Audio"]
        P["Vision"]
        G["Engraving"]
        D["Prediction"]
        O["Score reading"]
    end
    UI <-->|"HTTP · JSON"| API
    K --> D
    Q --> A & P & G & O
    API <--> DB[("SQLite<br>profiles, answers, takes")]
```

- **Framework-free interface**: light pages, piano and sounds produced in the browser, light and dark themes, usable from the keyboard.
- **Isolated analyses**: each job runs in its own process, with a time limit, cancellation and real progress.
- **Verified models**: the SHA-256 of every weight file is checked before loading.
- **Local first**: audio and video stay on the machine. Remote access is optional and protected by a code.

| Layer | Technologies |
|---|---|
| Interface | HTML, CSS, JavaScript, Web Audio API |
| Server | Python, FastAPI, Uvicorn, Pydantic, SQLite |
| Deep learning | PyTorch, torchaudio, torchvision |
| Vision and scores | OpenCV, MediaPipe, Tesseract, Verovio, music21 |
| Quality | pytest, Playwright, GitHub Actions |

<details>
<summary><b>Repository structure</b></summary>

```text
axis7/          server: exercises, prediction, API, advice
  atelier/      transcription, scores, fingering, guitar, posture
  multimodal/   coordination between audio, score and movement
web/            interface (ds/: design system and pages)
artifacts/      trained prediction models and measured results
notebooks/      data preparation, training, analysis
tests/          automated tests
scripts/        installation, studies, checks
deploy/         portable Windows build and remote access
docs/           technical and scientific documentation
```
</details>

## AI models

| Task | Input → output | Model |
|---|---|---|
| Piano transcription | audio → notes | Onsets and Frames |
| Violin transcription | audio → notes | MUSC, adapted |
| Engraving | notes → score | MIDI2ScoreTransformer |
| Optical music recognition | photo → notes | Geometric reader, U-Net and multimodal decoder |
| Coordination | audio and score → early or late | GraphNet and CNN detectors |
| Piano fingering | video → finger per note | MediaPipe Hands and fingering networks |
| Guitar chords | video → string and fret | ResNet-34 |
| Posture | video → advice | MediaPipe Pose and an ensemble of five networks |
| Success prediction | history → probability | MultimodalGRU, EnhancedGRU, Elo and their Bayesian combination |

## Results

**Score reading**, on works held out from development:

| Pages | Notes | Exact notes |
|---|---:|---:|
| Printed, four voices | 3,127 | **99.7%** |
| Printed, single voice | 1,574 | **98.7%** |
| Single voice, simulated photo | 1,574 | **97.5%** |
| Four voices, simulated photo | 3,127 | **95.0%** |
| Published piano, dense engraving | 568 | 66.4% |

**Success prediction**, before each answer. Log-loss: lower is better.

| Evaluation | Network alone | Combination |
|---|---:|---:|
| 431 real answers | 0.663 | **0.548** |
| 8,920 answers, simulator A | 0.552 | **0.522** |
| 8,038 answers, simulator B | 0.599 | **0.564** |

> [!NOTE]
> The combination clearly beats the network alone. On the only real learner measured, it ties with the Elo formula. The effect on learning has not been studied yet, and video analyses can be wrong.

Methods and confidence intervals (in French): [score reading](docs/OMR_EVALUATION.md), [model combination](docs/CONSEIL.md), [simulated learners](docs/PHASE11_SIMULATION_REPORT.md), [performance](docs/PERFORMANCE.md).

## Installation

**Requirements**: Python 3.12 or later, Git, and about 4 GB of free space. No GPU.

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

Open **http://127.0.0.1:8000**.

> [!IMPORTANT]
> Exercises, songs, progress and prediction work from this repository alone. The workshop and ensemble features also need 1.1 GB of weights, too large for GitHub, placed in `runtime/`. See the [workshop guide](docs/ATELIER.md) (in French).

**Tests**

```bash
pytest -q
```

The suite has about a thousand tests: music computations, prediction, API, safety of uploaded files, and page content.

## Documentation

| Topic | Document (in French) |
|---|---|
| Workshop: usage, installation, limits | [ATELIER.md](docs/ATELIER.md) |
| English and French | [LANGUES.md](docs/LANGUES.md) |
| Prediction and explanations | [PREDICTION.md](docs/PREDICTION.md) |
| Model combination and personal advice | [CONSEIL.md](docs/CONSEIL.md) |
| Score reading: protocol and measurements | [OMR_EVALUATION.md](docs/OMR_EVALUATION.md) |
| Study on simulated learners | [PHASE11_SIMULATION_REPORT.md](docs/PHASE11_SIMULATION_REPORT.md) |
| Visual identity | [IDENTITE.md](docs/design/IDENTITE.md) |
| Data: provenance and rights | [DATA_PROVENANCE_AND_RIGHTS.md](docs/DATA_PROVENANCE_AND_RIGHTS.md) |

---

<div align="center">
<sub>
Designed and developed by <a href="https://github.com/MoallaMelek"><b>Melek Moalla</b></a> · ESPRIT, 2026<br>
End-of-year project of the Déclic team, whose music-analysis models are integrated here. Developed with the assistance of Claude and Codex.
</sub>
</div>
