import { Module } from '@nestjs/common';
import { ChatModule } from './chat/chat.module';
import { GameModule } from './game/game.module';

import { AbilityImportService } from './api/api-abilities';
import {
  MoveAilmentImportService,
  MoveDamageClassImportService,
  MoveImportService,
} from './api/api-moves';
import { NatureImportService } from './api/api-nature';
import { ApiPokemonService } from './api/api-pokemon';
import { TypeImportService } from './api/api-type';
import { ImportController } from './app.controller';
import { ImportAllDataService } from './app.service';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { LobbyModule } from './lobby/lobby.module';
import { FriendsModule } from './friends/friends.module';
import { UsersModule } from './users/users.module';
import { MetricsModule } from './metrics/metrics.module';

@Module({
  imports: [
    PrismaModule, 
    ChatModule, 
    AuthModule, 
    LobbyModule, 
    GameModule, 
    FriendsModule,
    UsersModule,
    MetricsModule,
  ],
  controllers: [ImportController],
  providers: [
    ImportAllDataService,
    ApiPokemonService,
    MoveImportService,
    MoveDamageClassImportService,
    MoveAilmentImportService,
    AbilityImportService,
    NatureImportService,
    TypeImportService,
  ],
})
export class AppModule {}
