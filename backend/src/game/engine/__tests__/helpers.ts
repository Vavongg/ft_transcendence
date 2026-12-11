// Outils partagés par les tests (ce fichier n'est pas un test : pas de suffixe .test.ts)

import { Rng } from '../rng';
import { createBattlePokemon } from '../stats';
import { createBattle, resolveTurn, submitAction } from '../turn';
import {
  Action,
  BattleEvent,
  BattlePokemon,
  BattleState,
  Move,
  PokemonType,
  Species,
  TurnResult,
} from '../types';

// Attaque par défaut : physique, 50 de puissance, ne rate jamais.
// Entre deux Pokémon eau de base 100 niveau 50 (stats 120), avec rng = 0.99 : 24 dégâts.
export function makeMove(overrides: Partial<Move> = {}): Move {
  return {
    id: 'move',
    name: 'Move',
    type: 'normal',
    category: 'physical',
    power: 50,
    accuracy: null,
    priority: 0,
    pp: 10,
    ...overrides,
  };
}

// Pokémon niveau 50 : base 100 => 175 PV et 120 dans les autres stats.
export function makeMon(
  o: {
    types?: PokemonType[];
    spe?: number;
    moves?: Move[];
    level?: number;
  } = {},
): BattlePokemon {
  const species: Species = {
    id: 0,
    name: 'Mon',
    types: o.types ?? ['water'],
    baseStats: { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: o.spe ?? 100 },
  };
  return createBattlePokemon(species, o.level ?? 50, o.moves ?? [makeMove()]);
}

export const RECOVER = makeMove({
  id: 'recover',
  type: 'normal',
  category: 'status',
  power: null,
  effects: [{ type: 'heal', fraction: 0.5 }],
});

export function makeBattle(team0: BattlePokemon[], team1: BattlePokemon[]): BattleState {
  return createBattle('test', ['p1', 'p2'], [team0, team1]);
}

// Valeurs renvoyées dans l'ordre, puis en boucle
export const seq = (...values: number[]): Rng => {
  let i = 0;
  return () => values[i++ % values.length];
};
export const constRng = (value: number): Rng => () => value;

// Soumet les deux actions puis résout le tour
export function step(state: BattleState, a0: Action, a1: Action, rng: Rng): TurnResult {
  let current = state;
  for (const [side, action] of [[0, a0], [1, a1]] as const) {
    const result = submitAction(current, side, action);
    if (result.error) throw new Error(`action refusée (côté ${side}) : ${result.error}`);
    current = result.state;
  }
  return resolveTurn(current, rng);
}

export function ofType<T extends BattleEvent['type']>(
  events: BattleEvent[],
  type: T,
): Extract<BattleEvent, { type: T }>[] {
  return events.filter((e): e is Extract<BattleEvent, { type: T }> => e.type === type);
}
