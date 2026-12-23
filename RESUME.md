# Reprendre la mission

Phrase à donner : « Lis jury/RESUME.md et continue la mission. »

1. Lire `JOURNAL.md` puis `CLAUDE_HANDOVER.md` section 7 (contraintes).
2. Branche active `evaluation/omr-recovery` de ce dépôt. `deployment/jury` (2bae69a), `../stage` et l'original 2026-12-14 restent intacts.
3. Les outils d'évaluation OMR sont `scripts/omr_corpus.py`, `scripts/omr_score.py`. Ne jamais ouvrir le jeu `test` pendant le développement.
4. Action suivante : terminer le lecteur, l'intégrer à `optical.py`, construire une nouvelle étape de déploiement, lancer et vérifier la publication HTTPS.
