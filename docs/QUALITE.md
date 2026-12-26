# Vérification fonctionnelle et évaluation honnête

23 décembre 2026.

## Vérifié (après la refonte)
| Quoi | Comment | Résultat |
|---|---|---|
| Suite de tests, 26 décembre | 70 fichiers, Linux, même PC | 923 réussis, 5 sautés (fichiers externes ou Windows), 0 échec |
| Cinq utilisateurs lancés ensemble, 26 décembre | trois partitions et deux écoutes | cinq résultats, attente de 8 à 41 s, aucune prise perdue |
| Envoi coupé ou refusé, 26 décembre | coupures provoquées dans le navigateur | la prise est gardée, renvoyée et jugée |
| Page à l'envers ou de côté, 26 décembre | quatre sens ; seuil calibré sur 43 pages | redressée, 16 mesures sur 16 ; aucune page droite retournée |
| Chaque bouton et lien des pages de l'élève | 314 clics automatiques, Chromium réel, micro et caméra simulés | aucune erreur de page ; un essai de caméra échouait faute d'une bibliothèque Linux, réussi ensuite |
| Toutes les pages, ordinateur et téléphone | Chromium réel, connexion comprise | aucune erreur, aucun débordement |
| Accessibilité | axe-core, WCAG 2.2 AA, 19 écrans, connexion et partition lue, clair et sombre | aucun défaut détecté |
| Nombres de Progrès | recomptés séparément dans la base | identiques |
| Leçons proposées | réponses modifiées sur des copies de la base | le programme change comme attendu |
| Écoute d'un morceau | 36 essais croisés, prises de synthèse et vrais enregistrements | aucun mauvais morceau accepté |
| Labo séparé | 404 sur ses pages dans l'application ; 14 pages ouvertes dans la sienne | réussi |
| Version locale | `local.py`, même base que la version en ligne | réussi sous Linux |
| Mise en ligne | contrôle par l'adresse publique : TLS, refus, connexion, transcription, exports, déconnexion | réussi à chaque version |
| Original intact | 8 941 empreintes de référence | 8 941 identiques |

## Non vérifié
La vidéo « Twinkle » de Melek. Un vrai téléphone posé près d'un vrai piano. Une vraie photo de partition. Accès depuis un autre réseau. Micro et caméra réels en ligne. Double-clic des lanceurs sous Windows. Safari, Firefox, lecteur d'écran. Le nouveau message d'erreur en ligne (relu, pas vu à l'écran). La mise en ligne de la version du 26 décembre. Aucun débutant n'a encore essayé l'interface.

## Notes que je défendrais
| Domaine | Note | Pourquoi pas plus |
|---|---:|---|
| Partition imprimée, une ou quatre voix | 9 | triolets, liaisons et vraies photos non couverts |
| Piano complexe, manuscrit | 5 | 66 % et 79 % |
| Mise en ligne gratuite | 7 | tunnel sans garantie, PC à laisser allumé, autre réseau à confirmer |
| Sécurité | 8 | pas de regard extérieur, pas de bac à sable pour l'audio et la vidéo |
| Performance | 8 | violon toujours lent |
| Interface | 9 | jamais essayée par de vrais débutants |
| Écoute et rythme | 7 | téléphone simulé, notes graves et rapides parfois manquées, GraphNet reste une estimation |
| Tests et traçabilité | 9 | exécutés sous Linux, pas sous Windows |

L'objectif était 9 partout. Il n'est pas atteint partout.
