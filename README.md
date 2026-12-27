<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="web/ds/logo-sombre.svg">
  <img src="web/ds/logo.svg" width="120" alt="Logo Déclic">
</picture>

# DÉCLIC

**Apprendre la musique, avec ou sans instrument.**<br>
L’application écoute, regarde, corrige, et prévoit ce qui t’attend.

![Python](https://img.shields.io/badge/Python-3.12+-8c0c19)
![FastAPI](https://img.shields.io/badge/serveur-FastAPI-8c0c19)
![PyTorch](https://img.shields.io/badge/IA-PyTorch-8c0c19)
![JavaScript](https://img.shields.io/badge/interface-HTML_CSS_JavaScript-8c0c19)
![SQLite](https://img.shields.io/badge/donn%C3%A9es-SQLite-8c0c19)

**[Visite](#-visite)** · **[Essayer](#-essayer)** · **[Comment ça marche](#-comment-ça-marche)** · **[Les modèles](#-les-modèles)** · **[Résultats](#-résultats)** · **[L’équipe](#-léquipe)** · **[Contribuer](#-contribuer)**

<img src="docs/assets/visite/visite.gif" width="85%" alt="Visite animée : accueil, exercices, morceaux, atelier, jouer à plusieurs, prédiction, progrès.">

</div>

DÉCLIC est le projet de fin d’année de l’équipe Déclic (ESPRIT, 4IA3). Sept personnes ont chacune construit une partie de l’intelligence du projet. Ce dépôt les réunit dans une seule application.

## 🎹 Visite

Clique sur une partie pour l’ouvrir.

<details open>
<summary><b>Accueil et leçon du jour</b> : un piano jouable, et dix minutes choisies pour toi</summary>
<br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/visite/accueil-sombre.jpg">
  <img src="docs/assets/visite/accueil.jpg" alt="Page d’accueil avec le piano et la leçon du jour.">
</picture>
</details>

<details>
<summary><b>S’entraîner</b> : 12 exercices sans instrument, pour l’oreille, le rythme et la lecture</summary>
<br>
<img src="docs/assets/visite/exercices.jpg" alt="Page des exercices.">

| Famille | Exercices |
|---|---|
| Hauteur | Plus aigu ou plus grave · seuil de hauteur |
| Harmonie | Intervalles · couleur des accords · degrés · fins de phrase |
| Mélodie | Mélodies pareilles ou différentes · écho au clavier |
| Rythme | Garder la pulsation · rythmes pareils ou différents · reproduire un rythme |
| Lecture | Lire une note |
</details>

<details>
<summary><b>Morceaux</b> : écouter, apprendre note par note, puis jouer en entier</summary>
<br>
<img src="docs/assets/visite/morceaux.jpg" alt="Page des morceaux.">
</details>

<details>
<summary><b>Atelier</b> : montre ou fais écouter ce que tu joues</summary>
<br>
<img src="docs/assets/visite/atelier.jpg" alt="Page de l’atelier.">

| Tu donnes | DÉCLIC te rend |
|---|---|
| Une photo de partition | Les notes lues, à écouter, corriger et apprendre |
| Un enregistrement de piano ou de violon | Les notes écrites (MIDI et MusicXML) |
| Une vidéo du clavier vu de dessus | Le doigt utilisé pour chaque note, et s’il suit les règles |
| Une vidéo de ta main sur le manche | L’accord de guitare reconnu, et quel doigt déplacer |
| Une vidéo de profil | Ta posture, en vert ou en rouge, avec le moment à revoir |
</details>

<details>
<summary><b>Jouer seul et à plusieurs</b> : qui est en avance, qui est en retard</summary>
<br>
<img src="docs/assets/visite/ensemble.jpg" alt="Page Jouer à plusieurs.">
</details>

<details>
<summary><b>Prédiction</b> : ta chance de réussir, avant de répondre</summary>
<br>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/visite/prediction-sombre.jpg">
  <img src="docs/assets/visite/prediction.jpg" alt="Page de prédiction avec l’éventail et les raisons.">
</picture>
</details>

<details>
<summary><b>Progrès</b> : le chemin parcouru, qu’on peut aussi écouter</summary>
<br>
<img src="docs/assets/visite/progres.jpg" alt="Page des progrès.">
</details>

<details>
<summary><b>Laboratoire</b> : une application à part, pour les modèles, les mesures et les limites</summary>
<br>
<img src="docs/assets/visite/labo.jpg" alt="Page d’accueil du laboratoire.">
</details>

<sub>Les captures montrent « Ahmed », un profil de démonstration généré. Ce n’est pas un vrai élève.</sub>

## 🚀 Essayer

### Le plus simple : le dossier `DeclicProject`

Demande le zip à l’équipe. Il contient tout, Python et modèles compris. Sous Windows 10 ou 11 : clic droit, « Extraire tout », puis double-clic sur **`DECLIC.cmd`**. Rien à installer.

<details>
<summary><b>Depuis ce dépôt</b>, pour lire ou modifier le code</summary>
<br>

```powershell
git clone https://github.com/MoallaMelek/Declic-AI-Music-Learning.git
cd Declic-AI-Music-Learning
python -m venv .venv
.\.venv\Scripts\python -m pip install -e ".[test,atelier]" --extra-index-url https://download.pytorch.org/whl/cpu
.\.venv\Scripts\python -m uvicorn axis7.server:app --port 8000
```

Ouvre ensuite **http://127.0.0.1:8000**.

Les exercices, les morceaux au clavier, les progrès, la prédiction et le laboratoire marchent directement. L’atelier et « Jouer à plusieurs » ont besoin des gros modèles, qui ne sont pas dans Git : copie le dossier `app/runtime` de `DeclicProject` ici, sous le nom `runtime`.
</details>

## 🧩 Comment ça marche

```mermaid
flowchart LR
    A["🖥️ Navigateur<br>HTML · CSS · JavaScript"] <-->|"questions, sons, vidéos"| B["⚙️ Serveur<br>Python · FastAPI"]
    B <--> C[("📒 Progrès<br>SQLite")]
    B --> D["🧠 Modèles d’IA<br>PyTorch · MediaPipe · OpenCV"]
    D --> B
```

Tout tourne sur l’ordinateur qui ouvre DÉCLIC. Aucun enregistrement ne part vers un service extérieur. L’accès en ligne est facultatif : il passe par un tunnel Cloudflare protégé par un code.

<details>
<summary><b>Que se passe-t-il quand on envoie une vidéo ?</b></summary>
<br>

```mermaid
sequenceDiagram
    participant N as Navigateur
    participant S as Serveur
    participant M as Modèle
    N->>S: vidéo et réglages
    S->>M: lance l’analyse dans un programme séparé
    M-->>S: avancement réel, de 0 à 100 %
    S-->>N: barre de progression
    M->>S: résultat
    S->>N: explication, moment à revoir, conseil
```
</details>

<details>
<summary><b>Où est quoi dans le dépôt ?</b></summary>
<br>

| Dossier | Contenu |
|---|---|
| [`web/`](web) | L’interface. Les pages actuelles sont dans [`web/ds/`](web/ds) |
| [`axis7/`](axis7) | Le serveur : exercices, prédiction, analyses. Le nom date du début du projet, quand ce dépôt ne contenait que l’axe 7 |
| [`axis7/atelier/`](axis7/atelier) | Transcription, partitions, doigtés, guitare, posture |
| [`artifacts/`](artifacts) | Petits modèles entraînés et résultats mesurés |
| [`notebooks/`](notebooks) | Entraînements et résultats |
| [`deploy/`](deploy) | Fabrication de `DeclicProject` et mise en ligne |
| [`tests/`](tests) | 75 fichiers de tests automatiques |
| [`docs/`](docs) | Documentation détaillée |
</details>

## 🧠 Les modèles

| Partie | Ce qu’elle fait | Modèles |
|---|---|---|
| Écoute | Son vers notes | Onsets and Frames (piano), MUSC adapté (violon) |
| Écriture | Notes vers partition | MIDI2ScoreTransformer, publié par Beyer et Dai |
| Lecture de partition | Image vers notes | Segmentation U-Net, décodeur multimodal, Tesseract |
| Coordination | Avance ou retard de chaque note | GraphNet audio et partition |
| Doigts et guitare | Vidéo vers doigtés et accords | MediaPipe, réseaux de doigté, ResNet34 pour le manche |
| Posture | Vidéo vers conseils | MediaPipe Heavy, cinq réseaux réunis |
| Prédiction | Historique vers chance de réussir | MultimodalGRU, EnhancedGRU, formule Elo, combinés |

<details>
<summary><b>Pourquoi les gros modèles ne sont-ils pas dans Git ?</b></summary>
<br>
Ils pèsent plus d’un gigaoctet, et plusieurs dépassent la limite de 100 Mo par fichier de GitHub. Ils sont livrés dans <code>DeclicProject</code>, et l’application vérifie leur empreinte avant de s’en servir.
</details>

## 📊 Résultats

Prédiction de la réussite, sur des personnes jamais vues à l’entraînement. Plus l’erreur (log-loss) est basse, mieux c’est.

| Évaluation | Notre modèle | Référence |
|---|---:|---:|
| 1 042 vrais chanteurs (SingPAD) | **0,518** | 0,541 (taux de réussite passé) |
| 150 élèves simulés, 22 747 réponses | **0,473** | 0,531 (formule Elo) |
| 431 réponses d’un vrai élève de DÉCLIC | 0,548 (combinaison) | 0,663 (réseau seul) |

<details>
<summary><b>Ce que ces chiffres ne prouvent pas</b></summary>
<br>

- Les réseaux utilisés dans l’application ont appris sur des élèves **simulés**.
- Le seul vrai élève mesuré est un membre de l’équipe. Pour lui, la combinaison fait jeu égal avec la formule Elo.
- Aucune étude n’a encore mesuré si DÉCLIC fait mieux apprendre.
- L’analyse des doigts, de la guitare et de la posture peut se tromper : elle aide, elle ne remplace pas un professeur.

Détails : [combinaison de modèles](docs/CONSEIL.md), [élèves simulés](docs/PHASE11_SIMULATION_REPORT.md), [données réelles](docs/PHASE7_REPORT.md), [lecture de partitions](docs/OMR_EVALUATION.md).
</details>

## 👥 L’équipe

| | Partie |
|---|---|
| **Wajd Allani** | Transcription du piano et du violon |
| **Sarra Bounawesse** | Rythme, suivi et alignement de partition |
| **Ahmed Tliba** | Lecture optique de partitions |
| **Belkis Boufeid** | Doigtés et technique, piano et guitare |
| **Wissal Ayari** | Posture et gestes |
| **Melek Moalla** | Prédiction de la progression, application et intégration |
| **Molka Abdennadher** | Jumeau d’interaction d’ensemble |

L’application et son intégration ont été développées avec l’assistance de Claude et de Codex.

## 🤝 Contribuer

1. Envoie ton nom d’utilisateur GitHub à Melek, puis accepte l’invitation sur [cette page](https://github.com/MoallaMelek/Declic-AI-Music-Learning/invitations).
2. Crée une branche : `git switch -c ma-modification`.
3. Vérifie : `python -m pytest -q`.
4. Ouvre une *pull request*. Le [guide](CONTRIBUTING.md) donne les règles, en une page.

**Ne mets jamais dans Git** : un enregistrement, une base de progrès, un code d’accès, un gros modèle.

<div align="center"><sub>Les sources, les licences et les droits de chaque jeu de données : <a href="docs/DATA_PROVENANCE_AND_RIGHTS.md">provenance et droits</a>.</sub></div>
