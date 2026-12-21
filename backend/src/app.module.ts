import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';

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
import { AuthModule } from './auth/auth.module';
import { ChatModule } from './chat/chat.module';
import { FriendsModule } from './friends/friends.module';
import { GameModule } from './game/game.module';
import { LobbyModule } from './lobby/lobby.module';
import { MetricsModule } from './metrics/metrics.module';
import { PrismaModule } from './prisma/prisma.module';
import { UsersModule } from './users/users.module';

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
     ThrottlerModule.forRoot({
      throttlers: [
        {
          ttl: 60000, // fenêtre de temps de 60 secondes
          limit: 10, // max 10 requêtes par minute par I]
        },
      ],
    }),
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
    { provide: 'APP_GUARD', useClass: ThrottlerModule },
  ],
})
export class AppModule {}
