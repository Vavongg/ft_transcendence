// game.controller.ts
// Routes REST du jeu (sous /api, donc joignables via Nginx). Elles exigent d'être connecté
// (cookie JWT), comme /api/auth/me.

import { Controller, Get, Inject, NotFoundException, Query, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import type { JwtPayload } from '../auth/jwt-auth.guard';
import { GAME_RANKING_SOURCE } from './game.tokens';
import type { RankingEntry, RankingSource } from './game.tokens';

const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 100;

@Controller('api/game')
@UseGuards(JwtAuthGuard)
export class GameController {
  constructor(@Inject(GAME_RANKING_SOURCE) private readonly ranking: RankingSource) {}

  // GET /api/game/leaderboard?limit=20 : meilleurs joueurs par ELO
  @Get('leaderboard')
  async leaderboard(@Query('limit') limit?: string): Promise<{ players: RankingEntry[] }> {
    const n = Number(limit);
    const size = Number.isInteger(n) && n > 0 ? Math.min(n, MAX_LIMIT) : DEFAULT_LIMIT;
    return { players: await this.ranking.top(size) };
  }

  // GET /api/game/ranking/me : mon ELO et mon rang
  @Get('ranking/me')
  async myRanking(@Req() req: Request & { user: JwtPayload }): Promise<RankingEntry> {
    const entry = await this.ranking.get(req.user.sub);
    if (!entry) throw new NotFoundException('Utilisateur introuvable');
    return entry;
  }
}
