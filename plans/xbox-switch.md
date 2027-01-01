# Jeux Xbox et Switch dans `played-games.mjs`

Branche : `xbox-switch`

Le script ne trouve que les jeux Steam à ajouter aux listes ; ceux joués sur Xbox et Switch (et Switch 2) sont à retrouver de tête.
Décidé avec l'utilisateur : étendre le script, OpenXBL pour Xbox, connexion Nintendo par lien copié, secrets dans `.env`, aucune dépendance, un seul résultat avec la plateforme, une source en panne ou non configurée signalée sans bloquer les autres, jeux ignorés aussi pour Xbox et Switch. Pas de liens Wikipédia ni de modification des listes par le script.

## Items

1. Sources multiples : chaque jeu porte `source` (`Steam`, `Xbox`, `Switch`) et `id` ; `appid` reste propre à Steam, et `compare` ne rapproche par appid que s'il existe (sinon `undefined === undefined` associerait tout). `main` interroge les sources configurées en parallèle ; non configurée : une ligne sur stderr ; en échec : message sur stderr, les autres s'affichent, code de sortie 1 ; aucune configurée : erreur. `STEAM_ID` n'est donc plus obligatoire. Détails Playshelf pour Steam seulement. Proven by: test de `compare` avec des jeux sans appid face à des entrées sans appid ; exécution Steam seule, sortie comparée avant/après ; exécution avec une clé Xbox fausse (Steam affiché, code 1).
2. Affichage : ligne Steam inchangée ; Xbox et Switch `1. Titre (Xbox)`, suivi de l'identifiant à copier dans `ignored-games.txt` (`xbox:123`, `switch:0100…`) ; temps inconnu affiché `?` et jamais écarté par `--min-hours`. `ignored-games.txt` : identifiant nu = Steam, préfixe sinon. Proven by: tests existants de `playedGames` et `parseIgnored` étendus (temps inconnu, préfixe).
3. Xbox : `GET https://xbl.io/api/v2/player/titleHistory` avec l'en-tête `X-Authorization: $OPENXBL_API_KEY`, puis un seul `POST /player/stats` `{xuids:[xuid], stats:[{name:'MinutesPlayed', titleId}]}` pour les jeux joués depuis `--since`. Réponses parfois enveloppées dans `content`. Ne garder que `type: 'Game'` avec un appareil `PC` ou `Xbox*` : `Win32` seul est un jeu PC quelconque vu par l'appli Xbox, doublon de Steam. Échec des stats : temps inconnus, signalé. Forme des réponses : https://github.com/Citr0sCo/citr0s-app/pull/293. Proven by: test sur une réponse d'exemple (filtre, enveloppe, temps absent, forme inattendue refusée) ; exécution réelle quand l'utilisateur aura sa clé.
4. Switch : jeton d'accès par `POST https://accounts.nintendo.com/connect/1.0.0/api/token` (`NINTENDO_SESSION_TOKEN`, client `5c38e31cd085304b`), puis `GET https://app-api.znej.nintendo.com/api/v2.0/users/me/play_histories` avec `gentry-locale: en-US` (titres anglais, comme les liens des listes) ; champs `titleId`, `titleName`, `totalPlayedMinutes`, `firstPlayedAt`, `lastPlayedAt` de `playHistories`. Proven by: test sur une réponse d'exemple (dont forme inattendue refusée) ; exécution réelle quand l'utilisateur sera connecté.
5. `--nintendo-login` : affiche le lien de connexion (PKCE), lit sans l'afficher le lien copié `npf5c38e31cd085304b://auth#…`, vérifie `state`, échange le code et écrit `NINTENDO_SESSION_TOKEN` dans `.env` (autres lignes conservées, droits 600) sans montrer le jeton. Référence : https://github.com/sibylsea-hub/ns-play-history. Proven by: exécution locale avec un mauvais lien (refus, `.env` intact) ; connexion réelle par l'utilisateur.
6. README : sources, obtention de la clé et du jeton, format des jeux ignorés. Proven by: relecture, commandes du README exécutées.

## Dropped

- Captures d'écran de l'appli Nintendo et console modifiée : fastidieux ou risqué.
- Modules séparés par source : un seul fichier d'environ 400 lignes reste lisible.
- Fusion d'un même jeu Switch et Switch 2 : forme réelle des doublons inconnue, à voir avec de vraies données.

## Open questions

Aucune.
