# Jeux vidéo

Les jeux auxquels j'ai joué, avec mes impressions, et ceux qui me tentent.

⚠️ Les impressions peuvent contenir des spoilers.

- **Joués, par année**, de la dernière session de jeu la plus ancienne à la plus récente : [2026](2026.md), [2025](2025.md), [2024](2024.md), [2023](2023.md), [2022](2022.md)
  - _en cours_ : pas encore terminé ; _abandonné_ : arrêté avant la fin
- **Envies** : [wishlist](wishlist.md), par année de sortie
- **Archives par console**, plus mises à jour : [NDS et GameBoy Advance](NDS.md), [PC](PC.md), [PS4](PS4.md), [Switch](Switch.md), [Wii](Wii.md), [Xbox One](Xbox%20One.md)

Conventions d'édition : [CLAUDE.md](CLAUDE.md).

## Retrouver les jeux Steam à ajouter

- `node played-games.mjs` affiche les jeux joués depuis un an et absents des listes, et à part ceux listés une autre année, d'après [Playshelf](https://steam.isonoe.net) ; il ne modifie rien.
- Options : `--since 2026-06-01` (dernière partie depuis cette date), `--min-hours 2` (temps de jeu total, 1 h par défaut).
- Prérequis : Node 24.2 ou plus, et un fichier `.env` contenant `STEAM_ID=<identifiant à 17 chiffres>`.
- Tests : `node --test`.
