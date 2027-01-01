# Rangement du dépôt et source PlayStation

Branche : `rangement`

## Problème

- La racine mêle listes vivantes, six archives par console figées et un outil ; le README parle surtout de l'outil.
- `played-games.mjs` ignore les parties PlayStation.

Décidé par l'utilisateur : fusion des archives en `avant-2022.md`, les 18 envies restantes dans la wishlist, l'outil dans `outil/`, l'ajout de PlayStation d'abord.

## Items

1. Source PlayStation dans `played-games.mjs` : variable `PSN_NPSSO` du `.env`, collée à la main depuis `https://ca.account.sony.com/api/v1/ssocookie`. Échange NPSSO → code → jeton d'accès à chaque lancement, rien d'autre n'est enregistré. Puis `https://m.np.playstation.com/api/gamelist/v2/users/me/titles`, paginé par `nextOffset`. Fonction pure `playstationGames(titles)` sur le modèle de `switchGames` (`id: psn:<titleId>`, plateforme `PlayStation`, durée ISO 8601 en heures, dates) ; les jeux `pspc_game` (PC) sont écartés, Steam les donne déjà. `psn` admis dans `parseIgnored`. Erreur claire si le NPSSO est périmé, sans jamais citer le jeton. Modèle : `fetchSwitch` et `fetchSources` (`played-games.mjs`).
   Proven by: un test de `playstationGames` (durées, format changé → erreur : sinon des jeux manqueraient sans bruit) ; un lancement avec un NPSSO invalide (message clair, les autres sources s'affichent) ; un lancement réel quand l'utilisateur aura fourni le sien.
2. Archives : créer `avant-2022.md` (favoris et jeux joués, une section par console, ordre conservé), supprimer `NDS.md`, `PC.md`, `PS4.md`, `Switch.md`, `Wii.md`, `Xbox One.md` ; corriger « Talso Principle ». Captain Toad va dans `2023.md`. Supprimer du script `NOT_PLAYED_SECTION` et son test, devenus inutiles.
   Proven by: comparaison des titres joués avant et après avec `parseList` : seul écart, Captain Toad et Talos.
3. Les 18 envies vont dans `wishlist.md`, à leur année de sortie (« Mass Effect Trilogy (rumor) » devient Mass Effect Legendary Edition), années nouvelles comprises, la plus récente en haut.
   Proven by: décompte, 18 entrées de plus et aucun doublon.
4. Outil dans `outil/` : `played-games.mjs`, ses tests, `ignored-games.txt`, et `outil/README.md` qui reprend le mode d'emploi, PlayStation compris. `.env` reste à la racine. README et CLAUDE.md mis à jour (liens, commande `node outil/played-games.mjs`).
   Proven by: `node --test` ; même sortie du script avant et après le déplacement, hors détails d'heure ; tous les liens relatifs des `.md` existent.
5. Placer Nier: Automata, Uncharted: The Nathan Drake Collection, Red Dead Redemption II et Death Stranding d'après les dates PlayStation (année de la dernière partie, sinon `avant-2022.md`).
   Proven by: la sortie du script avec le NPSSO de l'utilisateur ; attend ce NPSSO, ne bloque pas le reste.

## Dropped

- Dépendance `psn-api` : quatre requêtes ne la justifient pas, le script n'a aucune dépendance.
- Enregistrer le jeton de rafraîchissement : un secret de plus, et le NPSSO suffit environ deux mois.
- Commande `--playstation-login` : il n'y a qu'une valeur à coller dans `.env`.
- Convertir 2022 et 2023 au format récent : exclu par CLAUDE.md.
- Lister Bayonetta 3 (30 min) et Cadence of Hyrule (déjà ignoré).

## Open questions

Aucune.
