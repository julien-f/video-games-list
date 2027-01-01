# Rendre les listes plus faciles à parcourir

Branche : `lisibilite`

Problème : chaque année est une seule liste numérotée (84 jeux sur 422 lignes en 2026), sans titre, donc sans sommaire GitHub ni lien vers un jeu. Rien ne montre d'un coup d'œil les jeux en cours ni les préférés. Des jeux de la wishlist n'ont pas de lien.

Validé par le joueur : un titre par jeu, « En ce moment » généré dans le README, liens manquants, coups de cœur ⭐ qu'il choisit lui-même parmi des candidats.

## Format visé (2024, 2025, 2026 et années suivantes)

```markdown
# 2026

## [Absolum](https://en.wikipedia.org/wiki/Absolum)

_en pause, seul et avec Camille_

- la DA est super
   - sous-point

## [The Holy Gosh Darn](https://store.steampowered.com/app/1466230/The_Holy_Gosh_Darn/)

⭐ _deuxième fois_ ([Origami](https://www.youtube.com/watch?v=ugX5Xy0kAV0&t=859s))
```

- Ligne d'infos facultative sous le titre : ⭐, puis la parenthèse actuelle en italique, puis les vidéos entre parenthèses. ⭐ hors du titre, pour ne pas changer son ancre.
- Impressions : mêmes textes, désindentées de 3 espaces.

## Items

1. `outil/played-games.mjs` : `parseList` lit aussi le nouveau format (titre `## `, statut dans la ligne d'infos), en gardant l'ancien pour 2022, 2023 et avant-2022 ; `format` propose `## ` au lieu de `1. `.
   Proven by: le test « reconnaît un jeu » étendu au nouveau format ; sur les vraies listes, mêmes fichiers, titres, clés, appid et `playing` avant et après la conversion (comparaison ponctuelle).
2. Convertir 2024, 2025 et 2026 par un script jetable, non commité.
   Proven by: contrôle ponctuel remettant le nouveau format dans l'ancien : identique octet pour octet à la version d'avant.
3. Lien de _Tunic_ dans 2026 et des 26 jeux sans lien de la wishlist, selon la convention (Wikipédia, sinon Steam ou site officiel).
   Proven by: chaque page répond, n'est pas une homonymie et décrit le bon jeu (titre et année contrôlés par l'API Wikipédia ou Steam).
4. `outil/update-readme.mjs` : génère dans le README, entre deux commentaires HTML, « En ce moment » (jeux _en cours_), un bloc repliable des jeux _en pause_ par année, et « Coups de cœur » (⭐) par année, chacun avec un lien vers l'entrée (ancre GitHub ; lien vers le fichier seul pour les formats anciens, où ⭐ se met en fin de ligne). Section sans jeu : omise. Réutilise `parseList`.
   Proven by: test échouant si le README n'est pas à jour, et test des ancres (ponctuation, accents, deux _Piece by Piece_) ; ancres de toutes les entrées comparées une fois à celles de `github-slugger`, installé hors du dépôt.
5. Conventions : `CLAUDE.md` (format, ⭐ réservé au joueur, commande à lancer après chaque modification), `README.md`, `outil/README.md`.
   Proven by: relecture ; les commandes citées sont lancées telles quelles.
6. Coups de cœur : proposer des candidats tirés des impressions les plus enthousiastes ; ne marquer que ceux choisis.
   Proven by: la section générée liste exactement les jeux choisis.

## Dropped

- Statut dans le titre : il changerait l'ancre à chaque changement de statut.
- Index alphabétique : la recherche de GitHub suffit.
- Convertir 2022 et 2023 : courts, exclus par les conventions.
- Notes, jaquettes, site : entretien trop lourd.
- Hook git ou CI pour le README : le test suffit, rien n'est installé aujourd'hui dans le dépôt.

## Open questions

- Aucune : le choix des coups de cœur est posé à la fin.
