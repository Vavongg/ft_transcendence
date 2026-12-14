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

// Variation de classement ELO calculée au moment de l'enregistrement
export interface EloOutcome {
  winnerBefore: number;
  winnerAfter: number;
  loserBefore: number;
  loserAfter: number;
}

export interface GameResultStore {
  // Enregistre le combat et met à jour l'ELO des deux joueurs. Renvoie la variation (ou rien si
  // l'implémentation ne gère pas l'ELO).
  saveResult(winnerUserId: number, loserUserId: number): Promise<EloOutcome | void>;
}

// ---------- Classement ----------

export const GAME_RANKING_SOURCE = Symbol('GAME_RANKING_SOURCE');

export interface RankingEntry {
  rank: number;
  id: number;
  username: string;
  avatar: string | null;
  elo: number;
}

export interface RankingSource {
  top(limit: number): Promise<RankingEntry[]>;
  get(userId: number): Promise<RankingEntry | null>;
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
