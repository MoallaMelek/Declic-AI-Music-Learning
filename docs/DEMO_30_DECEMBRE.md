# Démonstration du 30 décembre 2026

Présentation et démo : 20 minutes au plus, dont 10 minutes de démo.

## La veille
1. Redémarre le PC, branche-le, laisse le capot ouvert. Mets les mises à jour Windows en pause.
2. Double-clique `DECLIC-En-ligne.cmd`. Attends « Contrôle par l'adresse : réussi ».
3. Ouvre l'adresse sur ton téléphone **sans Wi-Fi**. C'est le seul test qui prouve l'accès depuis un autre réseau.
4. Double-clique aussi `DECLIC.cmd` une fois : c'est le plan B, sans Internet, avec le même profil et les mêmes progrès.
5. Joue un morceau devant le micro du PC que tu utiliseras le jour J. Fais une répétition complète chronométrée.

Les trois lanceurs sont dans `C:\Users\moall\Documents\Codex\2026-12-21\new-chat`. Colle ce chemin dans la barre d’adresse de l’Explorateur : le raccourci « Documents » de gauche ouvre un autre dossier. L'adresse change à chaque démarrage de la fenêtre **et après une coupure Internet**. Ouvre-la avec `jury\deploy\Ouvrir-DECLIC.cmd`.

## Trente minutes avant
Fenêtre déjà ouverte. Connecte-toi. Lance une lecture de partition et une transcription pour tout préchauffer. Prépare ton enregistrement d'« Ah ! vous dirai-je, maman » et une page imprimée.

## Déroulé, 9 minutes
| Minute | Écran | Ce que tu montres | Ce que tu dis |
|---|---|---|---|
| 0–1 | Accueil | Joue la phrase sur le clavier de l'écran | « On fait de la musique avant de lire quoi que ce soit. » |
| 1–3 | Morceaux → Ah ! vous dirai-je, maman → Jouer en entier → fichier ou micro | Le résultat, puis **Reprendre** sur une erreur | « Il ne donne pas une note : il dit quoi corriger, et où. » |
| 3–5 | Atelier → Scanner une partition | Une page, l'écoute, puis **Apprendre ce morceau** | « La machine lit, dit ce dont elle doute, et le musicien décide. » |
| 5–6 | S'entraîner | Un exemple qui joue, puis deux questions | « La réponse change la leçon suivante. » |
| 6–8 | Progrès | **Écouter ma progression**, puis « Ce que tu sais faire » | « C'est mon vrai profil : 431 réponses, 9 jours de pratique. » |
| 8–9 | Laboratoire (`DECLIC-Labo.cmd`, déjà ouvert dans un autre onglet) | Une page de résultats avec ses limites | « Voici ce que nos modèles ne prouvent pas. » |

Pour faire essayer quelqu'un : menu du profil, **Faire essayer à quelqu'un**. Ses réponses ne touchent pas aux tiennes.

Relis les nombres dans Progrès le matin même : ils auront changé si tu t'es entraîné. La transcription du violon prend 50 à 110 s : ne la lance pas en direct.

## Si quelque chose casse
| Problème | Geste |
|---|---|
| L'adresse ne répond plus | `DECLIC.cmd`, puis dis clairement « version locale » |
| Réseau de l'école bloqué | Partage de connexion du téléphone |
| Salle bruyante, micro peu fiable | Choisis le fichier préparé au lieu du micro |
| « Je n'ai pas reconnu ce morceau » | C'est voulu : il préfère s'abstenir que juger au hasard. Rapproche le micro et recommence |
| Code vu par trop de monde | `jury\deploy\Nouveau-Code.cmd` |
| Page mal lue | « Essayer avec l'Hymne à la joie » |
| Tout est bloqué | Ta vidéo de démo, annoncée comme enregistrée |

## Questions probables, réponses exactes
- **« Quelle précision pour les partitions ? »** 98,7 % des notes exactes sur 60 pages imprimées inédites, 97,5 % sur photos simulées. Pas mesuré sur de vraies photos.
- **« Et le piano ? »** Quatre voix régulières : 99,7 %. Piano publié complexe : 66 % sur 6 pages. Nous l'affichons « à vérifier ».
- **« Et l'écoute d'un morceau ? »** Aucun mauvais morceau accepté sur le banc croisé de 36 essais. Deux vrais enregistrements de piano d'étude, reconnus dans leurs quatre versions : 32, 31, 27 et 19 notes sur 32, les dernières étant celles d'un jeu volontairement mauvais. Le son du téléphone est simulé. Aucune étude avec des élèves.
- **« C'est votre réseau qui lit la partition ? »** Non. Le U-Net repère les symboles mais son décodeur s'abstenait toujours. Un lecteur géométrique, sans apprentissage, fait la lecture. L'analyse du réseau reste consultable.
- **« Où est l'IA alors ? »** Transcription piano (Onsets and Frames) et violon, coordination (GraphNet), mains et posture. L'écoute d'un morceau connu est un traitement de signal, sans réseau.
- **« Qui choisit la leçon ? »** Des règles pédagogiques, à partir des réponses. Les réseaux de prévision sont dans le laboratoire et ne décident pas.
- **« Où vont mes données ? »** Sur le PC. Cloudflare transporte le trafic. Aucun service d'IA extérieur.
