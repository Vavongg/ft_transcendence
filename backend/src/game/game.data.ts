// game.data.ts
// Charge les Pokémon et les attaques depuis la base UNE FOIS au démarrage, les garde en
// mémoire, et génère les équipes aléatoires. Le moteur n'a jamais besoin de la base.
//
// Si la base est vide (l'import PokéAPI `POST /import` n'a pas encore été lancé) ou
// injoignable, on retombe sur les données de secours embarquées pour que le jeu reste jouable.

import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Rng } from './engine/rng';
import { MOVES, SPECIES } from './engine/sample-data';
import { generateRandomTeamFromEntries, SpeciesEntry } from './engine/team-generator';
import type { BattlePokemon, Move } from './engine/types';
import { buildCatalog } from './game.mapper';
import { GAME_DATA_SOURCE } from './game.tokens';
import type { GameDataSource } from './game.tokens';

export const TEAM_SIZE = 6;
export const TEAM_LEVEL = 50;
const MIN_SPECIES = TEAM_SIZE; // il faut au moins de quoi remplir une équipe
const MIN_MOVES = 4;

export type DataOrigin = 'database' | 'fallback';

@Injectable()
export class GameDataService implements OnModuleInit {
  private readonly logger = new Logger(GameDataService.name);
  private entries: SpeciesEntry[] = SPECIES.map((species) => ({ species, movePool: MOVES }));
  private movePool: Move[] = MOVES;
  private origin: DataOrigin = 'fallback';

  constructor(@Inject(GAME_DATA_SOURCE) private readonly source: GameDataSource) {}

  async onModuleInit(): Promise<void> {
    await this.reload();
  }

  /** Relit la base (à rappeler après un import PokéAPI, sans redémarrer le serveur). */
  async reload(): Promise<void> {
    try {
      const [pokemon, moves] = await Promise.all([
        this.source.loadPokemon(),
        this.source.loadMoves(),
      ]);
      const catalog = buildCatalog(pokemon, moves);

      if (catalog.entries.length < MIN_SPECIES || catalog.movePool.length < MIN_MOVES) {
        this.logger.warn(
          `Base Pokémon vide ou incomplète (${catalog.entries.length} espèces, ` +
            `${catalog.movePool.length} attaques jouables) : données de secours utilisées. ` +
            'Lancer POST /import puis recharger.',
        );
        this.useFallback();
        return;
      }

      this.entries = catalog.entries;
      this.movePool = catalog.movePool;
      this.origin = 'database';
      this.logger.log(
        `Catalogue chargé depuis la base : ${catalog.entries.length} espèces, ` +
          `${catalog.movePool.length} attaques jouables.`,
      );
    } catch (error) {
      this.logger.warn(`Lecture de la base impossible, données de secours utilisées : ${String(error)}`);
      this.useFallback();
    }
  }

  /** Équipe aléatoire : 6 espèces distinctes, 4 attaques tirées dans la liste de chaque espèce. */
  generateTeam(rng: Rng = Math.random): BattlePokemon[] {
    return generateRandomTeamFromEntries(this.entries, this.movePool, rng, {
      size: TEAM_SIZE,
      level: TEAM_LEVEL,
    });
  }

  info(): { origin: DataOrigin; species: number; moves: number } {
    return { origin: this.origin, species: this.entries.length, moves: this.movePool.length };
  }

  private useFallback(): void {
    this.entries = SPECIES.map((species) => ({ species, movePool: MOVES }));
    this.movePool = MOVES;
    this.origin = 'fallback';
  }
}
