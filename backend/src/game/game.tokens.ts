// game.tokens.ts
// Interfaces et jetons d'injection du module de jeu. Le service ne dépend jamais de Prisma
// directement : il parle à ces interfaces, ce qui permet de le tester sans base de données.

import type { MoveRow, PokemonRow } from './game.mapper';

// ---------- Source des données Pokémon (lue au démarrage) ----------

export const GAME_DATA_SOURCE = Symbol('GAME_DATA_SOURCE');

export interface GameDataSource {
  loadPokemon(): Promise<PokemonRow[]>;
  loadMoves(): Promise<MoveRow[]>;
}

// ---------- Enregistrement du résultat d'un combat ----------

export const GAME_RESULT_STORE = Symbol('GAME_RESULT_STORE');

export interface GameResultStore {
  saveResult(winnerUserId: number, loserUserId: number): Promise<void>;
}

// ---------- Réglages ----------

export const GAME_OPTIONS = Symbol('GAME_OPTIONS');

export interface GameOptions {
  turnTimeoutMs: number;     // temps laissé pour jouer un tour
  reconnectGraceMs: number;  // délai de grâce avant forfait après une déconnexion
  maxIdleTurns: number;      // tours manqués d'affilée avant forfait
  rng?: () => number;        // aléatoire du moteur (injectable pour les tests)
}

const fromEnv = (name: string, fallback: number): number => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

export function defaultGameOptions(): GameOptions {
  return {
    turnTimeoutMs: fromEnv('GAME_TURN_TIMEOUT_MS', 60_000),
    reconnectGraceMs: fromEnv('GAME_RECONNECT_GRACE_MS', 60_000),
    maxIdleTurns: fromEnv('GAME_MAX_IDLE_TURNS', 3),
  };
}
