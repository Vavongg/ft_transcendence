// game.prisma-adapters.ts
// SEUL fichier du module de jeu qui parle à Prisma. Tout le reste passe par les interfaces
// de game.tokens.ts. Les noms de champs suivent exactement les schémas
// (pokemon.prisma, moves.prisma, game.prisma).

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { MoveRow, PokemonRow } from './game.mapper';
import { computeElo } from './elo';
import type { EloOutcome, GameDataSource, GameResultStore, RankingEntry, RankingSource } from './game.tokens';

@Injectable()
export class PrismaGameDataSource implements GameDataSource {
  constructor(private readonly prisma: PrismaService) {}

  loadPokemon(): Promise<PokemonRow[]> {
    return this.prisma.pokemon.findMany({
      where: { is_default: true },
      select: {
        id: true,
        name: true,
        is_default: true,
        hp: true,
        atk: true,
        def: true,
        spAtk: true,
        spDef: true,
        speed: true,
        type: { select: { name: true } },
        sprite: { select: { front_default: true, back_default: true } },
        moves: { select: { id: true } }, // attaques apprenables
      },
    });
  }

  loadMoves(): Promise<MoveRow[]> {
    return this.prisma.move.findMany({
      select: {
        id: true,
        name: true,
        accurancy: true, // sic : le schéma écrit "accurancy"
        pp: true,
        priority: true,
        power: true,
        drain: true,
        healing: true,
        ailmentChance: true,
        minHits: true,
        maxHits: true,
        minTurns: true,
        maxTurns: true,
        damageClass: { select: { name: true } },
        ailments: { select: { name: true } },
        type: { select: { name: true } },
      },
    });
  }
}

@Injectable()
export class PrismaGameResultStore implements GameResultStore {
  constructor(private readonly prisma: PrismaService) {}

  // Le modèle Game exige un gagnant ET un perdant : une égalité n'est donc pas enregistrée
  // (GameService ne l'appelle pas dans ce cas).
  // Tout se fait dans une transaction : lecture des ELO, calcul, mise à jour des deux joueurs
  // et création du combat. Si une étape échoue, rien n'est modifié.
  async saveResult(winnerUserId: number, loserUserId: number): Promise<EloOutcome> {
    return this.prisma.$transaction(async (tx) => {
      const [winner, loser] = await Promise.all([
        tx.user.findUniqueOrThrow({ where: { id: winnerUserId }, select: { elo: true } }),
        tx.user.findUniqueOrThrow({ where: { id: loserUserId }, select: { elo: true } }),
      ]);
      const change = computeElo(winner.elo, loser.elo);
      await tx.user.update({ where: { id: winnerUserId }, data: { elo: change.winnerAfter } });
      await tx.user.update({ where: { id: loserUserId }, data: { elo: change.loserAfter } });
      await tx.game.create({
        data: { winnerId: winnerUserId, loserId: loserUserId, eloChange: change.delta },
      });
      return {
        winnerBefore: change.winnerBefore,
        winnerAfter: change.winnerAfter,
        loserBefore: change.loserBefore,
        loserAfter: change.loserAfter,
      };
    });
  }
}

@Injectable()
export class PrismaRankingSource implements RankingSource {
  constructor(private readonly prisma: PrismaService) {}

  async top(limit: number): Promise<RankingEntry[]> {
    const users = await this.prisma.user.findMany({
      orderBy: [{ elo: 'desc' }, { id: 'asc' }],
      take: limit,
      select: { id: true, username: true, avatar: true, elo: true },
    });
    return users.map((u, index) => ({ rank: index + 1, ...u }));
  }

  async get(userId: number): Promise<RankingEntry | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, avatar: true, elo: true },
    });
    if (!user) return null;
    const better = await this.prisma.user.count({ where: { elo: { gt: user.elo } } });
    return { rank: better + 1, ...user };
  }
}
