# Exploitation · 23 décembre 2026

Dossier : `C:\Users\moall\Documents\Codex\2026-12-21\new-chat`. Les trois lanceurs principaux sont directement dedans, les autres dans `jury\deploy`. La copie en service est `release`. Aucun coût, aucun compte.

| Besoin | Geste |
|---|---|
| Mettre en ligne | double-clic `DECLIC-En-ligne.cmd`. Garder la fenêtre ouverte |
| Utiliser DÉCLIC sur ce PC, sans Internet | double-clic `DECLIC.cmd` : même version, même profil, mêmes progrès que la version en ligne |
| Ouvrir le laboratoire | double-clic `DECLIC-Labo.cmd` : application à part, sur sa propre copie des données |
| Ouvrir l'adresse actuelle | double-clic `Ouvrir-DECLIC.cmd` |
| Trouver l'adresse et le code | `en-ligne\ACCES-PRIVE.txt`, à ne pas partager ni projeter |
| Version locale de secours | `DECLIC.cmd`. En dernier recours `Jury-Local.cmd`, qui peut repartir de l'ancienne étape stable `stage` |
| Arrêter | double-clic `Arreter-Jury.cmd`, ou fermer la fenêtre |
| Fermer toutes les sessions et changer le code | double-clic `Nouveau-Code.cmd` |
| Savoir si tout va bien | `en-ligne\controle.json` (« réussi »), `offres.json` (analyses disponibles), `journal.log` |

## Ce qui se passe tout seul
- Panne de l'application : relancée, même adresse, sessions gardées.
- Panne de la fenêtre : jusqu'à six relances espacées de 10 s. Nouvelle adresse, même code.
- Coupure Internet de quelques minutes : tunnel reconstruit, **nouvelle adresse**. Arrivé le 23 décembre de 09 h 20 à 09 h 39.
- Redémarrage de Windows : **rien ne repart tout seul**. Relancer `Jury-Internet.cmd`.
- Arrêt automatique après 240 heures.

## Données
La première mise en ligne copie ton profil depuis la base d'origine, ouverte en lecture seule. Ce qui est fait en ligne reste dans `en-ligne\donnees` et ne revient pas dans ton application d'origine. Pour repartir de ta base actuelle, arrêter puis lancer une fois `online.py` avec `--fresh`.

## Mettre à jour la version en service
Depuis `jury`, sur la branche `evaluation/omr-recovery`, tout doit être suivi par Git :
```
..\work\env\Scripts\python.exe deploy\release.py ..\release --original C:\Users\moall\Documents\Codex\2026-12-14\new-chat\pupitre
type nul > ..\en-ligne\commandes\redemarrer
```
Environ 15 secondes d'interruption, même adresse. Le contrôle complet repasse tout seul.

## Le laboratoire est séparé
`axis7/surface.py` : avec `DECLIC_SURFACE=app` (en ligne et `DECLIC.cmd`), les pages et interfaces du laboratoire répondent 404. Avec `labo`, l'application s'ouvre sur le laboratoire. Rien n'a été supprimé.

## Revenir en arrière
L'interface d'avant la refonte porte l'étiquette Git `avant-refonte` : `git checkout avant-refonte`, puis les deux commandes ci-dessus. La base de données d'avant est dans `en-ligne\sauvegarde-2026-12-23`. La refonte n'ajoute que deux tables (`songs`, `plays`), l'ancienne version les ignore.
`git log` donne chaque étape. Refaire `release.py` depuis un commit précédent. `stage` et l'original du 14 décembre n'ont jamais été modifiés.

## À ne pas faire
Exposer `Lancer DECLIC.cmd` ou un dossier du projet. Utiliser les dossiers `hf-*` et `omr-stage`, abandonnés. Lancer un script d'entraînement.

L'ancien mode opératoire (22 décembre) est dans l'historique Git.
