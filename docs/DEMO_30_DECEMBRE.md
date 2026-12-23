# Démonstration du 30 décembre 2026

Présentation et démo : 20 minutes au plus, dont 10 minutes de démo.

## La veille
1. Redémarre le PC, branche-le, laisse le capot ouvert. Mets les mises à jour Windows en pause.
2. Double-clique `jury\deploy\Jury-Internet.cmd`. Attends « Contrôle par l'adresse : réussi ».
3. Ouvre l'adresse sur ton téléphone **sans Wi-Fi**. C'est le seul test qui prouve l'accès depuis un autre réseau.
4. Double-clique aussi `jury\deploy\Jury-Local.cmd` une fois, pour vérifier le plan B.
5. Fais une répétition complète chronométrée.

L'adresse change à chaque démarrage de la fenêtre **et après une coupure Internet**. Ouvre-la toujours avec `jury\deploy\Ouvrir-DECLIC.cmd`.

## Trente minutes avant
Fenêtre déjà ouverte. Connecte-toi. Fais une transcription piano et une lecture de partition pour tout préchauffer. Prépare un extrait piano de 10 à 15 s et une page imprimée.

## Déroulé, 9 minutes
| Minute | Écran | Ce que tu montres | Ce que tu dis |
|---|---|---|---|
| 0–1 | Aujourd'hui | Ta séance en pause, tes compétences | « Voici mon vrai profil. 451 réponses, 9 jours de pratique. » |
| 1–2 | Progression | La courbe, puis **Écouter la courbe** | « Chaque niveau franchi fait monter la mélodie. » |
| 2–3 | Pratiquer | Trois ou quatre questions | La réponse met à jour la suite, sans prétendre noter un musicien |
| 3–6 | Partition → Lire une partition | Photo d'une page, mesures vérifiées, une correction, écoute | « La machine lit, dit ce dont elle doute, et le musicien décide. » |
| 6–8 | Atelier → piano | L'extrait, les notes, l'export MIDI | « 123 notes en 7 secondes environ, calculées sur mon PC. » |
| 8–9 | Laboratoire | Une page de résultats avec ses limites | « Voici ce que nos modèles ne prouvent pas. » |

Le violon prend 50 à 110 s : ne le lance pas en direct, montre une prise déjà gardée.

## Si quelque chose casse
| Problème | Geste |
|---|---|
| L'adresse ne répond plus | `Jury-Local.cmd`, puis dis clairement « version locale » |
| Réseau de l'école bloqué | Partage de connexion du téléphone |
| Code vu par trop de monde | `Nouveau-Code.cmd` |
| Page de partition mal lue | Bouton d'exemple fourni |
| Tout est bloqué | Ta vidéo de démo, annoncée comme enregistrée |

## Questions probables, réponses exactes
- **« Quelle précision ? »** 98,7 % des notes exactes sur 60 pages imprimées inédites, 97,5 % sur photos simulées. Pas mesuré sur de vraies photos.
- **« Et le piano ? »** Quatre voix régulières : 99,7 %. Piano publié complexe : 66 % sur 6 pages. Nous l'affichons « à vérifier ».
- **« C'est votre réseau qui lit ? »** Non. Le U-Net repère les symboles mais son décodeur s'abstenait toujours. Un lecteur géométrique, sans apprentissage, fait la lecture. L'analyse du réseau reste consultable.
- **« Où vont mes données ? »** Sur le PC. Cloudflare transporte le trafic. Aucun service d'IA extérieur.
