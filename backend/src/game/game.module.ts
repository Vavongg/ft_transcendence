import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GameDataService } from './game.data';
import { GameGateway } from './game.gateway';
import { PrismaGameDataSource, PrismaGameResultStore } from './game.prisma-adapters';
import { GameService } from './game.service';
import { GAME_DATA_SOURCE, GAME_RESULT_STORE } from './game.tokens';

@Module({
  imports: [PrismaModule],
  providers: [
    { provide: GAME_DATA_SOURCE, useClass: PrismaGameDataSource },
    { provide: GAME_RESULT_STORE, useClass: PrismaGameResultStore },
    GameDataService,
    GameService,
    GameGateway,
  ],
  // GameService est exporté pour que le module des invitations (lobbies) puisse lancer un
  // combat entre amis avec startBattle(a, b).
  exports: [GameService],
})
export class GameModule {}
