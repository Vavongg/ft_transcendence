// status.ts
// Statuts majeurs : brûlure (brn), poison (psn), paralysie (par), sommeil (slp), gel (frz).
// Ces fonctions modifient le Pokémon reçu : turn.ts les appelle toujours sur une copie de l'état.

import { Rng } from './rng';
import { BattlePokemon, PokemonType, StatusCondition } from './types';

export const PARALYSIS_FAIL_CHANCE = 0.25; // 25 % de ne pas pouvoir agir
export const THAW_CHANCE = 0.2;            // 20 % de dégeler à chaque tentative d'action

// Types immunisés à chaque statut
const STATUS_IMMUNE_TYPES: Record<StatusCondition, PokemonType[]> = {
  brn: ['fire'],
  psn: ['poison', 'steel'],
  par: ['electric'],
  frz: ['ice'],
  slp: [],
};

export function canInflictStatus(target: BattlePokemon, status: StatusCondition): boolean {
  if (target.currentHp <= 0 || target.status !== null) return false;
  return !target.species.types.some((t) => STATUS_IMMUNE_TYPES[status].includes(t));
}

export function applyStatus(target: BattlePokemon, status: StatusCondition, rng: Rng): void {
  target.status = status;
  // Sommeil : le compteur baisse à chaque tentative d'action. Le Pokémon se réveille
  // (et agit) quand il atteint 0, donc 2 à 4 donne 1 à 3 tours perdus.
  target.sleepTurnsLeft = status === 'slp' ? 2 + Math.floor(rng() * 3) : 0;
}

// La paralysie divise la vitesse par 2
export function effectiveSpeed(pokemon: BattlePokemon): number {
  return pokemon.status === 'par' ? Math.floor(pokemon.stats.spe / 2) : pokemon.stats.spe;
}

// Dégâts de fin de tour : brûlure 1/16 des PV max, poison 1/8 (minimum 1)
export function residualDamage(pokemon: BattlePokemon): number {
  if (pokemon.status === 'brn') return Math.max(1, Math.floor(pokemon.stats.hp / 16));
  if (pokemon.status === 'psn') return Math.max(1, Math.floor(pokemon.stats.hp / 8));
  return 0;
}

export type ActCheck =
  | { canAct: true; cured?: StatusCondition }
  | { canAct: false; reason: 'slp' | 'frz' | 'par'; cured?: StatusCondition };

/**
 * Vérifie si un Pokémon peut agir ce tour (sommeil, gel, paralysie).
 * Ordre des tirages aléatoires : dégel, puis paralysie.
 */
export function checkCanAct(pokemon: BattlePokemon, rng: Rng): ActCheck {
  let cured: StatusCondition | undefined;

  if (pokemon.status === 'slp') {
    pokemon.sleepTurnsLeft -= 1;
    if (pokemon.sleepTurnsLeft > 0) return { canAct: false, reason: 'slp' };
    pokemon.status = null;
    pokemon.sleepTurnsLeft = 0;
    cured = 'slp';
  } else if (pokemon.status === 'frz') {
    if (rng() >= THAW_CHANCE) return { canAct: false, reason: 'frz' };
    pokemon.status = null;
    cured = 'frz';
  }

  if (pokemon.status === 'par' && rng() < PARALYSIS_FAIL_CHANCE) {
    return { canAct: false, reason: 'par', cured };
  }
  return { canAct: true, cured };
}
