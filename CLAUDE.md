# Conventions d'édition

Rôle des fichiers et vocabulaire : @README.md ; recherche des jeux à ajouter : [outil](outil/README.md)

Chaque information n'a qu'une place ; ailleurs, mettre un lien.

## Jeu commencé ou repris

- Le mettre à la fin du fichier de l'année en cours (l'y déplacer s'il y est déjà) et le retirer de la [wishlist](wishlist.md).
- Repris sans avoir été terminé, même _en pause_ ou _abandonné_ : le remettre _en cours_ ; depuis une autre année, déplacer l'entrée avec ses impressions et ajouter _commencé en 2025_.
- À chaque mise à jour des listes, passer _en pause_ sans demander les jeux _en cours_ sans partie depuis 2 mois, d'après `node outil/played-games.mjs` ; si la date est inconnue, demander. _abandonné_ : seulement si le joueur le dit.
- Déjà terminé et refait : nouvelle entrée, avec _deuxième fois_.
- Après tout travail sur les listes : `node outil/update-readme.mjs`, ce qui rattrape aussi les modifications faites à la main.
- Nouvelle année : créer son fichier, commençant par `# <année>`, et l'ajouter au [README](README.md).

## Format

- Modèle, à partir de 2024 ; infos et impressions sont facultatives :

  ```markdown
  ## [Titre](lien)

  ⭐ _en pause, Xbox, avec Camille_ ([Origami](lien de la vidéo))

  - impression
     - précision
  ```

- Ne pas convertir 2022, 2023 et [avant-2022](avant-2022.md), qui ont un format plus ancien.
- Lien du titre : Wikipédia de préférence, sinon Steam ou le site officiel.
- Ligne d'infos, en italique, si utile : _en cours_, _en pause_ ou _abandonné_, plateforme, avec qui.
- ⭐ : coup de cœur, seulement si le joueur le dit ; en fin de ligne dans 2022 et 2023, jamais dans avant-2022, qui a ses favoris.
- Wishlist : année la plus récente en haut ; vidéos qui parlent du jeu entre parenthèses après le titre.

## Contenu

- Ne jamais inventer ni reformuler un avis ; ne corriger que les fautes évidentes.
- Un même titre peut désigner deux jeux (les deux _Piece by Piece_ de 2026) ou une nouvelle partie (_Tunic_) : comparer les liens avant de conclure à un doublon.
