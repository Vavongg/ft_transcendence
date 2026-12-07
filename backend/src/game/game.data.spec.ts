import { createSeededRng } from './engine/rng';
import { MOVES, SPECIES } from './engine/sample-data';
import { GameDataService, TEAM_LEVEL, TEAM_SIZE } from './game.data';
import type { MoveRow, PokemonRow } from './game.mapper';
import type { GameDataSource } from './game.tokens';

const moveRow = (id: number, name: string, type = 'normal'): MoveRow => ({
  id, name, accurancy: 100, pp: 10, priority: 0, power: 60, drain: 0, healing: 0,
  ailmentChance: 0, minHits: null, maxHits: null, minTurns: null, maxTurns: null,
  damageClass: [{ name: 'physical' }], ailments: [], type: [{ name: type }],
});
const pokemonRow = (id: number, moves: number[]): PokemonRow => ({
  id, name: `mon-${id}`, is_default: true, hp: 50, atk: 50, def: 50, spAtk: 50, spDef: 50, speed: 50,
  type: [{ name: 'water' }], sprite: null, moves: moves.map((m) => ({ id: m })),
});

// 8 espèces, chacune avec ses propres attaques (ids 100+10*i ...)
const dbMoves = Array.from({ length: 40 }, (_, i) => moveRow(i + 1, `move-${i + 1}`));
const dbPokemon = Array.from({ length: 8 }, (_, i) =>
  pokemonRow(i + 1, Array.from({ length: 5 }, (_, j) => i * 5 + j + 1)),
);

const source = (overrides: Partial<GameDataSource> = {}): GameDataSource => ({
  loadPokemon: async () => dbPokemon,
  loadMoves: async () => dbMoves,
  ...overrides,
});

describe('GameDataService', () => {
  it('utilise les données de secours avant tout chargement', () => {
    const service = new GameDataService(source());
    expect(service.info()).toEqual({ origin: 'fallback', species: SPECIES.length, moves: MOVES.length });
    expect(service.generateTeam(createSeededRng(1))).toHaveLength(TEAM_SIZE);
  });

  it('charge le catalogue depuis la base', async () => {
    const service = new GameDataService(source());
    await service.onModuleInit();
    expect(service.info()).toEqual({ origin: 'database', species: 8, moves: 40 });
  });

  it("génère des équipes de 6 niveau 50 avec les attaques propres à chaque espèce", async () => {
    const service = new GameDataService(source());
    await service.reload();

    for (let seed = 0; seed < 20; seed++) {
      const team = service.generateTeam(createSeededRng(seed));
      expect(team).toHaveLength(TEAM_SIZE);
      for (const p of team) {
        expect(p.level).toBe(TEAM_LEVEL);
        expect(p.moves).toHaveLength(4);
        const index = p.species.id - 1;
        for (const m of p.moves) {
          const moveNumber = Number(m.move.id.replace('move-', ''));
          expect(moveNumber).toBeGreaterThan(index * 5);
          expect(moveNumber).toBeLessThanOrEqual(index * 5 + 5);
        }
      }
    }
  });

  it('retombe sur les données de secours si la base est vide', async () => {
    const service = new GameDataService(source({ loadPokemon: async () => [], loadMoves: async () => [] }));
    await service.reload();
    expect(service.info().origin).toBe('fallback');
  });

  it('retombe sur les données de secours si la base a trop peu de données', async () => {
    const service = new GameDataService(source({ loadPokemon: async () => dbPokemon.slice(0, 3) }));
    await service.reload();
    expect(service.info().origin).toBe('fallback');
  });

  it('retombe sur les données de secours si la lecture échoue, sans planter', async () => {
    const service = new GameDataService(
      source({ loadPokemon: async () => { throw new Error('connexion refusée'); } }),
    );
    await expect(service.onModuleInit()).resolves.toBeUndefined();
    expect(service.info().origin).toBe('fallback');
    expect(service.generateTeam(createSeededRng(1))).toHaveLength(TEAM_SIZE);
  });

  it('reload repasse de la base aux données de secours et inversement', async () => {
    let empty = false;
    const service = new GameDataService(
      source({
        loadPokemon: async () => (empty ? [] : dbPokemon),
        loadMoves: async () => (empty ? [] : dbMoves),
      }),
    );
    await service.reload();
    expect(service.info().origin).toBe('database');
    empty = true;
    await service.reload();
    expect(service.info().origin).toBe('fallback');
    empty = false;
    await service.reload();
    expect(service.info().origin).toBe('database');
  });
});
