import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import type { Socket } from 'socket.io';
import { GameStubService } from './game-stub.service';
import type { StubPlayer } from './game-stub.types';

type StartStubDto = {
  roomId?: string;
};

// Dev-only harness: random result against a bot, no database writes.
@WebSocketGateway({ namespace: '/game-stub' })
export class GameStubGateway {
  constructor(private readonly gameStub: GameStubService) {}

  @SubscribeMessage('game:stub:start')
  handleStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: StartStubDto,
  ) {
    const roomId = body?.roomId?.trim().slice(0, 64) || `stub-${client.id}`;
    const players: [StubPlayer, StubPlayer] = [
      { userId: 1, username: 'Joueur' },
      { userId: 0, username: 'Bot' },
    ];

    client.emit('game:start', { roomId, players, stub: true });
    this.gameStub.start(roomId, players, (result) => {
      client.emit('game:end', result);
    });
  }
}
