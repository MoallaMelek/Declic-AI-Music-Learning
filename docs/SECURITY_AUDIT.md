# Audit de sécurité de la version en ligne

23 décembre 2026. Audit interne, par la même main que le code. Pas de test d'intrusion indépendant.

## Ce qu'on protège, contre qui
Biens : profil et réponses de Melek, base d'origine, poids des modèles, le PC lui-même, la disponibilité le 30 décembre.
Adversaires envisagés : inconnu qui trouve l'adresse, site tiers ouvert dans le même navigateur, invité muni du code qui envoie un fichier piégé, panne ordinaire. Hors périmètre : attaquant déjà présent sur le PC, Cloudflare lui-même.

## Schéma
Internet → Cloudflare (TLS 1.3) → `cloudflared` sur le PC → `127.0.0.1` → page de connexion → passerelle → application → un processus jetable par analyse.
Le port n'écoute que sur la machine. Aucun port du routeur n'est ouvert.

## Contrôles en place et preuve
| Risque | Protection | Preuve |
|---|---|---|
| Accès sans invitation | Code de 20 caractères (≈ 99 bits), session de 6 h, 90 min d'inactivité, cookie `__Host-`, `Secure`, `HttpOnly`, `SameSite=Strict` | contrôle par l'adresse publique à chaque mise à jour, `test_online_gate.py` |
| Essais de codes | 6 par minute et par visiteur, 60 au total. Un code juste passe toujours | idem |
| Écriture depuis un autre site | Origine exacte ou `Sec-Fetch-Site: same-origin` | idem |
| Script injecté | CSP par empreinte, aucun script en ligne libre, textes échappés | idem, revue des `innerHTML` |
| Base ou fichiers exposés | Seul `/web` est servi. Base, code, documentation d'API : 401 ou 404 | 6 adresses testées sans session |
| Perte du profil | Copie en ligne, original ouvert en lecture seule, suppression du profil bloquée en ligne | `test_online_gate.py`, empreintes ci-dessous |
| Image piégée | Voir plus bas | `test_hostile_scan.py` |
| Archive MusicXML piégée | Tailles bornées, pas d'entités, une seule erreur possible | `test_optical_reader.py` |
| Saturation | 1 calcul lourd à la fois, 3 en file, tailles et durées bornées, 64 connexions, processus tués au délai | `test_release.py`, `deploy/controls.py` |
| Fuite d'informations | Requêtes déformées sur toutes les routes : aucune erreur 500, aucun chemin local | `test_api_fuzz.py` |
| Poids piégés | Lecture stricte (`weights_only=True`) partout, empreintes vérifiées | 36 poids du simulateur relus en mode strict |

## Défauts trouvés cette nuit et corrigés
1. **Connexion impossible dans un vrai navigateur** : la politique `no-referrer` rendait l'origine nulle.
2. **Écritures refusées en ligne** : Chromium récent n'envoie pas toujours `Origin`. Un test vérifie maintenant les deux formes, et qu'un site tiers reste refusé.
3. **Analyses de duo et d'ensemble coupées en silence en ligne** : Git changeait les fins de ligne d'une preuve scellée, son empreinte ne correspondait plus. La mise en ligne restaure les octets exacts et le contrôle échoue si une analyse manque.
4. **Pillow 12.3.0 a des avis publics** (JPEG sans perte, EXIF répété dans un PNG). Ces deux chemins étaient atteignables par le scanner. Les JPEG inhabituels sont refusés avant décodage et l'EXIF n'est plus confié à Pillow.
5. **Un demi-caractère Unicode provoquait une erreur 500** sur 14 routes. Réponse 422 désormais.
6. Un poids du simulateur était lu en mode permissif.
7. Le compteur d'essais pouvait grossir lentement avec beaucoup d'adresses différentes.

## Dépendances
`pip-audit` sur `requirements.lock.txt` : avis pour Pillow, filelock, setuptools, certifi, opentelemetry-api. Aucun pour FastAPI, Starlette, Uvicorn, h11, Jinja2, Pydantic. PyTorch (version CPU) n'est pas auditable par cet outil.
filelock, setuptools et opentelemetry ne traitent aucune donnée de visiteur. certifi ne sert qu'au contrôle sortant.
Recommandé après la soutenance : Pillow ≥ 13. Je ne l'ai pas mis à jour, car l'environnement Python est partagé avec ta version d'origine.
Recherche de secrets dans les fichiers suivis et l'historique Git : aucun trouvé.

## Risques qui restent
- **Le tunnel gratuit n'a aucune garantie de service.** Il peut tomber ou être bloqué par le réseau de l'école. Plan B : `Jury-Local.cmd`.
- Le code est partagé. Quiconque l'a voit et modifie la copie en ligne du profil. `Nouveau-Code.cmd` ferme tout.
- Cloudflare déchiffre le trafic à son entrée. C'est le principe du service.
- L'application tourne avec les droits de ton compte Windows. Un bug grave dans un décodeur (audio, vidéo) toucherait ce compte. Les processus sont jetables et limités, pas isolés dans une machine virtuelle.
- Les décodeurs audio et vidéo (libsndfile, FFmpeg via OpenCV) n'ont pas été soumis à des fichiers aléatoires en nombre.
- Le plafond de 8 Go par processus prend effet au prochain démarrage de la fenêtre. Il n'a pas encore tourné sous Windows. S'il est refusé, le lancement continue sans lui.
- Le code d'accès est écrit en clair dans `en-ligne\ACCES-PRIVE.txt`, lisible par ton compte.
- **Accès depuis un autre réseau non vérifié par moi.** Mes contrôles partent du PC et reviennent par l'adresse publique.
