import { BadRequestException, Injectable } from '@nestjs/common';
import type { StubGameResult, StubPlayer } from './game-stub.types';

@Injectable()
export class GameStubService {
  start(
    roomId: string,
    players: [StubPlayer, StubPlayer],
    onEnd: (result: StubGameResult) => void,
    delayMs =  60 * 1000, //vous pouvez changer la duré du match ici
  ): NodeJS.Timeout {
    const [first, second] = players;
    if (first.userId === second.userId) {
      throw new BadRequestException('A player cannot play against themselves');
    }

    const winner = Math.random() < 0.5 ? first : second;
    const loser = winner === first ? second : first;

    return setTimeout(() => {
      onEnd({
        roomId,
        winnerId: winner.userId,
        loserId: loser.userId,
        winnerName: winner.username,
        loserName: loser.username,
        score: { winner: 3, loser: 0 },
        stub: true,
      });
    }, delayMs);
  }
}
