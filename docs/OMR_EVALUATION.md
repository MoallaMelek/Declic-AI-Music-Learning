# Lecture de partitions : ce qui est mesuré, ce qui ne l'est pas

23 décembre 2026. Données brutes : `docs/omr/*.json`. Outils : `scripts/omr_corpus.py`, `omr_degrade.py`, `omr_score.py`.

## En une phrase
Sur 60 pages imprimées jamais vues pendant le développement, 98,7 % des notes sont lues avec la bonne hauteur, au bon instant et avec la bonne durée. Le décodeur d'origine n'acceptait aucune des 92 régions de ces mêmes pages.

## Protocole
- Partitions publiées du corpus music21, gravées par Verovio. La partition source donne la réponse exacte.
- Séparation par empreinte du titre de l'œuvre, fixée avant d'écrire le lecteur. Les œuvres « test » n'ont pas servi à régler le lecteur.
- « Exacte » : même lettre, même altération, même octave, même début dans la mesure, même durée.
- « Mesure garantie » : mesure que l'application déclare elle-même juste ou déduite. Sa précision dit si on peut croire cette étiquette.
- « Corrections » : signes à ajouter, enlever ou changer pour 100 signes, à la main.
- Aucun apprentissage, aucun réglage de poids. Les formes comparées viennent de polices musicales libres (OFL).

## Résultats sur œuvres tenues à l'écart

| Jeu | Pages | Notes | Notes trouvées | Notes exactes | Mesures exactes | Précision des mesures garanties | Corrections / 100 | Exports valides | Secondes |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Imprimé, une voix | 60 | 1 574 | 100 % | **98,7 %** | 94,0 % | 96,9 % | 1,8 | 57/60 | 0,9 |
| Mêmes pages, photo simulée | 60 | 1 574 | 99,4 % | **97,5 %** | 92,5 % | 96,3 % | 2,8 | 57/60 | 0,9 |
| Imprimé, quatre voix sur deux portées | 30 | 3 127 | 100,0 % | **99,7 %** | 98,8 % | 99,3 % | 0,4 | 28/30 | 3,1 |
| Mêmes pages, photo simulée | 30 | 3 127 | 99,3 % | **95,0 %** | 88,3 % | 98,5 % | 5,6 | 14/30 | 3,4 |
| Piano publié | 6 | 568 | 81,3 % | **66,4 %** | 57,4 % | 82,2 % | 44,9 | 1/6 | 2,4 |
| Police manuscrite Petaluma, jamais montrée | 20 | 551 | 92,7 % | **78,6 %** | 53,1 % | 65,7 % | 18,3 | 19/20 | 0,9 |

Clé, armure et chiffrage : 100 % sur les quatre premiers jeux et le piano. Petaluma : 95 %, 80 %, 95 %.
Silences retrouvés : 80 % en monodie (les longues suites de mesures vides regroupées ne sont pas lues), 100 % en quatre voix.
Mémoire maximale : 114 Mo. Temps médian par page sur 4 cœurs, hors transfert.

### Avant
| | Régions | Acceptées |
|---|---:|---:|
| Décodeur U-Net d'origine, mêmes 60 pages | 92 | 0 |

Il détecte 12 104 symboles mais son décodeur s'abstient toujours. Il reste disponible dans « Voir l'analyse du réseau U-Net ».

## Ce que ces chiffres ne disent pas
- **Aucune vraie photo ni vrai scan avec corrigé n'a été mesuré.** Les photos sont simulées : perspective, courbure, ombre, flou, bruit, JPEG. Une vraie photo peut faire moins bien.
- Le corpus est surtout composé de chorals de Bach et de madrigaux gravés proprement par un seul logiciel. Une vieille édition serrée est plus difficile.
- Petaluma est une police qui imite l'écriture à la main. Ce n'est pas du vrai manuscrit.
- 14 des 60 pages « une voix » et 5 des 30 pages « quatre voix » viennent d'œuvres dont une autre partie figurait dans la première mesure du 22 décembre. Les jeux Piano et Petaluma ont été ouverts deux fois : la première fois, le piano donnait 51,2 %.
- Le piano publié ne compte que 6 pages. L'une d'elles échoue entièrement parce que ses portées sont mal regroupées.
- Les échantillons de l'équipe (Für Elise et autres vignettes) font environ 5 pixels par interligne. Portées et clés sont trouvées, mais l'application prévient que l'image est trop petite.

## Non pris en charge
Triolets, petites notes, liaisons (sauf pour garder une altération), trois voix ou plus, percussions, guitare en tablature, changement d'armure ou de mesure en cours de page. Une mesure qui ne tombe pas juste est marquée « À vérifier », jamais complétée en silence.

## Refaire la mesure
```
python scripts/omr_corpus.py music21.zip f_mono --split test --count 60 --bars 8 --seed 20261224 --fonts Leipzig,Bravura,Gootville,Leland
python scripts/omr_corpus.py music21.zip f_closed --split test --closed --count 30 --bars 7 --seed 20261223 --fonts Leipzig,Bravura,Gootville,Leland
python scripts/omr_degrade.py f_mono f_mono_photo --seed 5
python scripts/omr_score.py f_mono f_closed f_mono_photo --out resultats.json
```

## Compatibilité en aval
Chaque export est relu et comparé note par note avant d'être livré. Le MusicXML sert ensuite de référence dans l'atelier de pratique, vérifié dans un vrai navigateur. Tests : `tests/test_optical_reader.py` (36), `tests/test_hostile_scan.py`.

Le résultat affiché avant correction est automatique. Après correction par le musicien, l'état devient « Corrigée ». Ne pas présenter une page corrigée comme une lecture automatique.
