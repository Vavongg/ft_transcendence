import { Module } from '@nestjs/common';
import { LobbyGateway } from './lobby.gateway';
import { LobbyService } from './lobby.service';   
import { GameModule } from '../game/game.module';
import { GameStubModule } from '../game-stub/game-stub.module'; // DEBUG GPT game, a remplacer par le vrai jeu

@Module({
  //controllers: [LobbyController],
  imports: [GameStubModule, GameModule], // DEBUG GPT game, a remplacer par le vrai jeu
  providers: [LobbyGateway, LobbyService], // On les déclare TOUS LES DEUX ici !
  //exports: [LobbyService],
})
export class LobbyModule {}