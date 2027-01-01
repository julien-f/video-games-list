# Retrouver les jeux à ajouter

- `node outil/played-games.mjs`, depuis la racine du dépôt, affiche les jeux joués depuis un an et absents des listes, et à part ceux listés une autre année et ceux _en cours_ sans partie depuis 2 mois, d'après Steam, Xbox, Switch et PlayStation ; il ne modifie aucune liste.
- Indices affichés : année de début si elle diffère, date de sortie, durée de l'histoire ; « peut-être terminé » veut seulement dire que le temps de jeu la dépasse. Sortie et durée : Steam seulement ; année de début : pas sur Xbox.
- Jeux à ne pas lister (joués par quelqu'un d'autre sur le compte, démos…) : une ligne chacun dans [ignored-games.txt](ignored-games.txt), avec son identifiant : `steam:` suivi du numéro dans le lien, ou celui affiché pour les consoles. Avec la date de la dernière partie (`switch:0100… 2026-11-16 Cuphead`), le jeu est proposé de nouveau s'il est rejoué ensuite ; sans date, jamais.
- Options : `--since 2026-06-01` (dernière partie depuis cette date), `--min-hours 2` (temps de jeu total, 1 h par défaut).
- Prérequis : Node 24.2 ou plus, et un fichier `.env` à la racine, avec au moins une source ; une source absente ou en panne est signalée, les autres s'affichent.
  - Steam : `STEAM_ID=<identifiant à 17 chiffres>` et `STEAM_API_KEY=<clé>` ([à créer ici](https://steamcommunity.com/dev/apikey)). Sans la clé, ou si Steam échoue, seul [Playshelf](https://steam.isonoe.net) sert : ni années de début, ni jeux empruntés.
  - Xbox : `OPENXBL_API_KEY=<clé>`, gratuite sur [OpenXBL](https://xbl.io), service tiers auquel on connecte son compte Microsoft.
  - Switch et Switch 2 : `node outil/played-games.mjs --nintendo-login`, dans un terminal, ajoute `NINTENDO_SESSION_TOKEN` ; à refaire tous les 2 ans environ. API non officielle, qui peut changer ; une partie peut mettre un jour à y apparaître.
  - PlayStation (PS4 et PS5, pas PS3) : `PSN_NPSSO=<code>`. Se connecter sur [playstation.com](https://www.playstation.com), puis ouvrir [cette page](https://ca.account.sony.com/api/v1/ssocookie) dans le même navigateur et copier la valeur de `npsso`. À refaire tous les 2 mois environ. API non officielle, qui peut changer. Ce code ouvre le compte comme un mot de passe : ne le mettre que dans `.env`, en accès réservé (`chmod 600 .env`).
- `node outil/update-readme.mjs` met à jour dans le [README](../README.md) le nombre de jeux par année, les jeux _en cours_, _en pause_ et les coups de cœur.
- Tests : `node --test` ; ils échouent aussi si le README n'est pas à jour.
