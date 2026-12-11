// game.gateway.ts
// Couche Socket.IO du jeu : elle reçoit les messages des clients, appelle GameService et
// renvoie les notifications. Aucune règle de jeu ici.
//
// Namespace "/game" sur le même serveur Socket.IO que le chat (même chemin /socket.io, donc rien
// à changer côté Nginx). Côté client : io('/game', { withCredentials: true }).
// Authentification identique au chat : le JWT est lu dans le cookie HttpOnly "access_token".

import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  OnGatewayConnection,
  OnGatewayInit,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  MessageBody,
} from '@nestjs/websockets';
import type { Namespace, Socket } from 'socket.io';
import type { JwtPayload } from '../auth/jwt-auth.guard';
import type { Action } from './engine/types';
import { GameService } from './game.service';
import type { GameErrorCode, GameResult } from './game.service';

function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const cookie = part.trim();
    if (cookie.startsWith(`${name}=`)) return cookie.slice(name.length + 1);
  }
  return undefined;
}

const roomOf = (userId: number): string => `user:${userId}`;

const ERROR_MESSAGES: Record<GameErrorCode, string> = {
  ALREADY_IN_BATTLE: 'Tu es déjà en combat',
  ALREADY_QUEUED: 'Tu es déjà dans la file d\'attente',
  NOT_IN_BATTLE: 'Tu n\'es dans aucun combat',
  INVALID_ACTION: 'Action refusée',
  INVALID_OPPONENT: 'Adversaire invalide',
};

interface SocketUser {
  userId: number;
  username: string;
}

@WebSocketGateway({ namespace: 'game', cors: { origin: '*' } })
export class GameGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Namespace;

  constructor(
    private readonly game: GameService,
    private readonly jwt: JwtService,
  ) {
    // Un joueur peut avoir plusieurs sockets (onglets) : on écrit dans sa "room" personnelle.
    this.game.setNotifier(({ userId, event, payload }) => {
      this.server?.to(roomOf(userId)).emit(event, payload);
    });
  }

  // Vérifie le JWT (cookie) avant toute connexion au namespace, comme le fait le chat.
  afterInit(server: Namespace): void {
    server.use((socket, next) => {
      const token = readCookie(socket.handshake.headers.cookie, 'access_token');
      if (!token) return next(new Error('Unauthorized'));
      this.jwt
        .verifyAsync<JwtPayload>(token)
        .then((payload) => {
          if (typeof payload.sub !== 'number' || typeof payload.username !== 'string') {
            return next(new Error('Unauthorized'));
          }
          socket.data.user = { userId: payload.sub, username: payload.username } satisfies SocketUser;
          next();
        })
        .catch(() => next(new Error('Unauthorized')));
    });
  }

  async handleConnection(client: Socket): Promise<void> {
    const user = client.data.user as SocketUser | undefined;
    if (!user) {
      client.disconnect();
      return;
    }
    const { userId } = user;
    await client.join(roomOf(userId));
    this.game.onConnect(userId); // reprend le combat en cours s'il y en a un
  }

  handleDisconnect(client: Socket): void {
    const user = client.data.user as SocketUser | undefined;
    if (user) this.game.onDisconnect(user.userId);
  }

  @SubscribeMessage('game:queue:join')
  joinQueue(@ConnectedSocket() client: Socket): GameResult {
    const user = client.data.user as SocketUser;
    return this.reply(client, this.game.joinQueue(user.userId, user.username));
  }

  @SubscribeMessage('game:queue:leave')
  leaveQueue(@ConnectedSocket() client: Socket): GameResult {
    this.game.leaveQueue((client.data.user as SocketUser).userId);
    return { ok: true };
  }

  @SubscribeMessage('game:action')
  action(@ConnectedSocket() client: Socket, @MessageBody() action: Action): GameResult {
    const user = client.data.user as SocketUser;
    return this.reply(client, this.game.submitAction(user.userId, action));
  }

  @SubscribeMessage('game:forfeit')
  forfeit(@ConnectedSocket() client: Socket): GameResult {
    const user = client.data.user as SocketUser;
    return this.reply(client, this.game.forfeit(user.userId));
  }

  // Redemande l'état du combat (par exemple après un rechargement de la page)
  @SubscribeMessage('game:resync')
  resync(@ConnectedSocket() client: Socket): GameResult {
    const user = client.data.user as SocketUser;
    const state = this.game.getView(user.userId);
    if (!state) return this.reply(client, { ok: false, code: 'NOT_IN_BATTLE' });
    client.emit('game:state', { state });
    return { ok: true };
  }

  // Émet game:error (comme chat:error) et renvoie le résultat, utilisable comme accusé de réception
  private reply(client: Socket, result: GameResult): GameResult {
    if (!result.ok) {
      client.emit('game:error', {
        code: result.code,
        reason: result.reason,
        message: ERROR_MESSAGES[result.code],
      });
    }
    return result;
  }
}
