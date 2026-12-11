// game.prisma-adapters.ts
// SEUL fichier du module de jeu qui parle à Prisma. Tout le reste passe par les interfaces
// de game.tokens.ts. Les noms de champs suivent exactement les schémas
// (pokemon.prisma, moves.prisma, game.prisma).

import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { MoveRow, PokemonRow } from './game.mapper';
import type { GameDataSource, GameResultStore } from './game.tokens';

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
  async saveResult(winnerUserId: number, loserUserId: number): Promise<void> {
    await this.prisma.game.create({ data: { winnerId: winnerUserId, loserId: loserUserId } });
  }
}
