# Rangement du dépôt et source PlayStation

Branche : `rangement`

## Problème

- La racine mêle listes vivantes, six archives par console figées et un outil ; le README parle surtout de l'outil.
- `played-games.mjs` ignore les parties PlayStation.

Décidé par l'utilisateur : fusion des archives en `avant-2022.md`, les 18 envies restantes dans la wishlist, l'outil dans `outil/`, l'ajout de PlayStation d'abord.

## Items

1. Source PlayStation dans `played-games.mjs` : variable `PSN_NPSSO` du `.env`, collée à la main depuis `https://ca.account.sony.com/api/v1/ssocookie`. Échange NPSSO → code → jeton d'accès à chaque lancement, rien d'autre n'est enregistré. Puis `https://m.np.playstation.com/api/gamelist/v2/users/me/titles`, paginé par `nextOffset`. Fonction pure `playstationGames(titles)` sur le modèle de `switchGames` (`id: psn:<titleId>`, plateforme `PlayStation`, durée ISO 8601 en heures, dates) ; les jeux `pspc_game` (PC) sont écartés, Steam les donne déjà. `psn` admis dans `parseIgnored`. Un NPSSO périmé donne une redirection sans `code`, pas une erreur HTTP : requête à part, `redirect: 'manual'`, message clair sans citer l'adresse (T1). Identifiants en minuscules, comme `parseIgnored` (T2). Pages de 200 tant que `nextOffset` avance, puis échec si le total diffère de `totalItemCount` ; catégorie `unknown` gardée (T5). Modèle : `fetchSwitch` et `fetchSources` (`played-games.mjs`).
   Proven by: un test de `playstationGames` (heures, minutes, secondes, durée illisible → erreur, jeu PC écarté, jeu ignoré reconnu : sinon des jeux manqueraient sans bruit) (T6) ; un lancement avec ce seul NPSSO, invalide, dans le worktree sans `.env` (message clair, code 1) (T7) ; un lancement réel quand l'utilisateur aura fourni le sien.
2. Archives : créer `avant-2022.md` (favoris et jeux joués, une section par console, ordre conservé), supprimer `NDS.md`, `PC.md`, `PS4.md`, `Switch.md`, `Wii.md`, `Xbox One.md` ; corriger « Talso Principle ». Favoris signalés comme tels (U7). Captain Toad va dans `2023.md`, à sa place d'après l'historique Switch (8,5 h, dernière partie le 2023-04-29) (U4). Les jeux de `NDS.md` : voir Open questions (U1). `PS4.md`, réduit aux quatre jeux de l'item 5, `NOT_PLAYED_SECTION` et son test ne partent qu'avec l'item 5 (U3).
   Proven by: comparaison des titres joués avant et après avec `parseList` : seul écart, Captain Toad et Talos ; favoris relus dans le diff.
3. Les 18 envies vont dans `wishlist.md`, à leur année de sortie (« Mass Effect Trilogy (rumor) » devient Mass Effect Legendary Edition), années nouvelles comprises, la plus récente en haut ; compilations et remasters à l'année de leur propre sortie, titres exacts et liens Wikipédia (U5).
   Proven by: décompte, 18 entrées de plus et aucun doublon ; chaque lien répond et l'année y est confirmée.
4. Outil dans `outil/` : `played-games.mjs`, ses tests, `ignored-games.txt`, et `outil/README.md` qui reprend le mode d'emploi, PlayStation compris. Le script lit les listes et `.env` à la racine, `ignored-games.txt` à côté de lui ; ses messages citent la nouvelle commande et le nouveau mode d'emploi (T3, U6). `outil/README.md` dit que le NPSSO ouvre le compte et ne va que dans `.env` (T8). CLAUDE.md : `avant-2022.md` n'est pas à convertir (U6). README et CLAUDE.md mis à jour (liens, commande `node outil/played-games.mjs`).
   Proven by: `node --test` ; même sortie du script avant et après le déplacement, hors détails d'heure ; tous les liens relatifs des `.md` existent.
5. Placer Nier: Automata, Uncharted: The Nathan Drake Collection, Red Dead Redemption II et Death Stranding d'après les dates PlayStation (année de la dernière partie ; sans trace ou simple essai, demander) (U2) ; Uncharted 2 et 3 sont déjà dans 2025, n'ajouter que le premier. Supprimer alors `PS4.md`, `NOT_PLAYED_SECTION` et son test.
   Proven by: `STEAM_ID= OPENXBL_API_KEY= NINTENDO_SESSION_TOKEN= node --env-file=<checkout principal>/.env outil/played-games.mjs --since 2013-01-01 --min-hours 0` (T4) ; attend ce NPSSO, ne bloque pas le reste.

## Dropped

- Dépendance `psn-api` : quatre requêtes ne la justifient pas, le script n'a aucune dépendance.
- Enregistrer le jeton de rafraîchissement : un secret de plus, et le NPSSO suffit environ deux mois.
- Commande `--playstation-login` : il n'y a qu'une valeur à coller dans `.env`.
- Convertir 2022 et 2023 au format récent : exclu par CLAUDE.md.
- Lister Bayonetta 3 (30 min) et Cadence of Hyrule (déjà ignoré).

## Open questions

- Phantom Hourglass, A Link to the Past et The Minish Cap : joués, ou envies ? `NDS.md` date de 2023, sans titre de section, et Superstar Saga en a été retiré une fois joué.
