import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { GameDataService } from './game.data';
import { GameGateway } from './game.gateway';
import { GameController } from './game.controller';
import { PrismaGameDataSource, PrismaGameResultStore, PrismaRankingSource } from './game.prisma-adapters';
import { GameService } from './game.service';
import { GAME_DATA_SOURCE, GAME_RANKING_SOURCE, GAME_RESULT_STORE } from './game.tokens';

@Module({
  imports: [PrismaModule],
  controllers: [GameController],
  providers: [
    { provide: GAME_DATA_SOURCE, useClass: PrismaGameDataSource },
    { provide: GAME_RESULT_STORE, useClass: PrismaGameResultStore },
    { provide: GAME_RANKING_SOURCE, useClass: PrismaRankingSource },
    GameDataService,
    GameService,
    GameGateway,
  ],
  // GameService est exporté pour que le module des invitations (lobbies) puisse lancer un
  // combat entre amis avec startBattle(a, b).
  exports: [GameService],
})
export class GameModule {}
