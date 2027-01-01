# Jeux vidéo

Les jeux auxquels j'ai joué, avec mes impressions, et ceux qui me tentent.

⚠️ Les impressions peuvent contenir des spoilers.

- **Joués, par année**, de la dernière session de jeu la plus ancienne à la plus récente : [2026](2026.md), [2025](2025.md), [2024](2024.md), [2023](2023.md), [2022](2022.md)
  - _en cours_ : j'y joue en ce moment ; _en pause_ : peut-être repris plus tard ; _abandonné_ : plus envie d'y jouer
- **Envies** : [wishlist](wishlist.md), par année de sortie
- **Archives par console**, plus mises à jour : [NDS et GameBoy Advance](NDS.md), [PC](PC.md), [PS4](PS4.md), [Switch](Switch.md), [Wii](Wii.md), [Xbox One](Xbox%20One.md)

Conventions d'édition : [CLAUDE.md](CLAUDE.md).

## Retrouver les jeux à ajouter

- `node played-games.mjs` affiche les jeux joués depuis un an et absents des listes, et à part ceux listés une autre année et ceux _en cours_ sans partie depuis 2 mois, d'après Steam, Xbox et Switch ; il ne modifie aucune liste.
- Indices affichés : année de début si elle diffère, date de sortie, durée de l'histoire ; « peut-être terminé » veut seulement dire que le temps de jeu la dépasse. Sortie et durée : Steam seulement ; année de début : pas sur Xbox.
- Jeux à ne pas lister (joués par quelqu'un d'autre sur le compte, démos…) : une ligne chacun dans [ignored-games.txt](ignored-games.txt), avec son identifiant : `steam:` suivi du numéro dans le lien, ou celui affiché pour Xbox et Switch. Avec la date de la dernière partie (`switch:0100… 2026-11-16 Cuphead`), le jeu est proposé de nouveau s'il est rejoué ensuite ; sans date, jamais.
- Options : `--since 2026-06-01` (dernière partie depuis cette date), `--min-hours 2` (temps de jeu total, 1 h par défaut).
- Prérequis : Node 24.2 ou plus, et un fichier `.env` avec au moins une source ; une source absente ou en panne est signalée, les autres s'affichent.
  - Steam : `STEAM_ID=<identifiant à 17 chiffres>` et `STEAM_API_KEY=<clé>` ([à créer ici](https://steamcommunity.com/dev/apikey)). Sans la clé, ou si Steam échoue, seul [Playshelf](https://steam.isonoe.net) sert : ni années de début, ni jeux empruntés.
  - Xbox : `OPENXBL_API_KEY=<clé>`, gratuite sur [OpenXBL](https://xbl.io), service tiers auquel on connecte son compte Microsoft.
  - Switch et Switch 2 : `node played-games.mjs --nintendo-login`, dans un terminal, ajoute `NINTENDO_SESSION_TOKEN` ; à refaire tous les 2 ans environ. API non officielle, qui peut changer ; une partie peut mettre un jour à y apparaître.
- Tests : `node --test`.
