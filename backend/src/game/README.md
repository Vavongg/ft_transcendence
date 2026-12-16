# Module game (combat 1v1)

Moteur de combat pur (`engine/`, sans dépendance Nest) + `GameService` (file d'attente, combats en mémoire,
timers, reconnexion) + `GameGateway` (Socket.IO). Prisma n'est touché que dans `game.prisma-adapters.ts`.

## Brancher le module
Dans `app.module.ts` : `import { GameModule } from './game/game.module';` puis l'ajouter aux `imports` (à côté de `PrismaModule`, `ChatModule`, `AuthModule`).

## Connexion (client)
```ts
const socket = io('/game', { withCredentials: true });
```
Même chemin `/socket.io` que le chat (Nginx déjà configuré), namespace `/game`.
L'identité vient du JWT du cookie HttpOnly `access_token` (comme le chat) : l'utilisateur doit être connecté,
sinon `connect_error` avec le message `Unauthorized`. Aucun `auth` à envoyer.

## Événements client → serveur (tous renvoient un accusé `{ ok: true }` ou `{ ok: false, code, reason? }`)
| Événement | Payload | Effet |
|---|---|---|
| `game:queue:join` | – | entre dans la file ; match FIFO |
| `game:queue:leave` | – | quitte la file |
| `game:action` | `{type:'move', moveIndex}` (−1 = Lutte) ou `{type:'switch', targetIndex}` | choisit l'action du tour (ou le remplaçant après un KO) |
| `game:forfeit` | – | abandon |
| `game:resync` | – | renvoie `game:state` (ex. après rechargement de page) |

## Événements serveur → client
| Événement | Payload |
|---|---|
| `game:queue:waiting` | file d'attente rejointe |
| `game:matched` | `{ battleId, state }` |
| `game:update` | `{ state, events }` après chaque tour (`events` = journal à animer) |
| `game:state` | `{ state }` (reconnexion / resync) |
| `game:elo` | `{ battleId, before, after, delta }` : le changement d'ELO **du joueur qui le reçoit**, envoyé juste après `game:ended` une fois le résultat enregistré (peut manquer si l'enregistrement échoue) |
| `game:ended` | `{ winnerId: number \| null, reason: 'ko'\|'forfeit'\|'timeout'\|'disconnect' }` (`null` = égalité) |
| `game:opponent` | `{ status: 'disconnected' \| 'reconnected' }` |
| `game:error` | `{ code, reason, message }` |

Codes d'erreur : `ALREADY_IN_BATTLE`, `ALREADY_QUEUED`, `NOT_IN_BATTLE`, `INVALID_ACTION`, `INVALID_OPPONENT`.

`state` = vue du joueur (`PlayerView`) : son équipe complète, mais seulement les infos publiques de l'adversaire
(pas ses attaques/PP/stats). `youMustAct` indique si c'est à lui de jouer, `phase` vaut
`waiting_actions | waiting_switch | finished`.

## Classement ELO
- Chaque joueur démarre à **1000** (`User.elo`). Après un combat avec un vainqueur, le gagnant gagne exactement ce que le perdant perd (K = 32, au moins 1 point, le perdant ne descend pas sous 0). Battre un joueur mieux classé rapporte plus.
- Égalité : aucun changement (le modèle `Game` exige un gagnant).
- Le calcul est dans `elo.ts` ; l'écriture se fait en une seule transaction (ELO des deux joueurs + ligne `Game` avec `eloChange`).
- Routes REST (cookie JWT obligatoire) :
  - `GET /api/game/leaderboard?limit=20` (1 à 100) renvoie `{ players: [{ rank, id, username, avatar, elo }] }`.
  - `GET /api/game/ranking/me` renvoie `{ rank, id, username, avatar, elo }`.
- Schéma : champ `User.elo` (défaut 1000), champ `Game.eloChange` (défaut 0), migration `20261208130000_add_elo`.

## Règles serveur
- Tours simultanés ; ordre par priorité puis vitesse. Timer de tour 60 s (action par défaut), forfait après 3 tours inactifs.
- Déconnexion : 60 s pour revenir, sinon défaite.
- Variables d'environnement : `GAME_TURN_TIMEOUT_MS`, `GAME_RECONNECT_GRACE_MS`, `GAME_MAX_IDLE_TURNS`.
- `GameService.startBattle(idA, idB)` est exporté pour les invitations entre amis.

## Données
Équipes de 6 Pokémon niveau 50, tirées au hasard (légendaires inclus) avec les attaques de leur propre learnset.
Table Pokémon vide → données de secours intégrées (46 espèces). Lancer `POST /import` puis redémarrer pour utiliser la vraie base.

## Limites connues
- Un match nul n'est pas sauvegardé (le modèle `Game` exige un gagnant et un perdant).
