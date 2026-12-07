// stats.ts
// Calcul des stats finales et création d'un Pokémon prêt pour le combat.
// Simplification v1 : IV = 31 et EV = 0 pour tout le monde, pas de nature.

import { BattlePokemon, Move, Species, Stats } from './types';

const IV = 31;

export function calcHp(base: number, level: number): number {
  return Math.floor(((2 * base + IV) * level) / 100) + level + 10;
}

export function calcStat(base: number, level: number): number {
  return Math.floor(((2 * base + IV) * level) / 100) + 5;
}

export function calcStats(baseStats: Stats, level: number): Stats {
  return {
    hp: calcHp(baseStats.hp, level),
    atk: calcStat(baseStats.atk, level),
    def: calcStat(baseStats.def, level),
    spa: calcStat(baseStats.spa, level),
    spd: calcStat(baseStats.spd, level),
    spe: calcStat(baseStats.spe, level),
  };
}

export function createBattlePokemon(
  species: Species,
  level: number,
  moves: Move[],
): BattlePokemon {
  const stats = calcStats(species.baseStats, level);
  return {
    species,
    level,
    stats,
    currentHp: stats.hp,
    status: null,
    sleepTurnsLeft: 0,
    moves: moves.slice(0, 4).map((move) => ({ move, currentPp: move.pp })),
  };
}
