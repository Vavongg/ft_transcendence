import { Module } from '@nestjs/common';
import { GameStubGateway } from './game-stub.gateway';
import { GameStubService } from './game-stub.service';

@Module({
  providers: [GameStubService, GameStubGateway],
  exports: [GameStubService],
})
export class GameStubModule {}
