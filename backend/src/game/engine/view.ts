// view.ts
// Vue d'un combat pour UN joueur : c'est la seule chose envoyée au client.
// On n'envoie jamais le BattleState brut : il contient les attaques, les PP et les stats
// de l'adversaire, que le joueur n'a pas à connaître.

import {
  BattlePhase,
  BattlePokemon,
  BattleState,
  MoveCategory,
  PokemonType,
  StatusCondition,
  Stats,
} from './types';

export interface MoveView {
  id: string;
  name: string;
  type: PokemonType;
  category: MoveCategory;
  power: number | null;
  accuracy: number | null;
  priority: number;
  pp: number;
  currentPp: number;
}

export interface PokemonView {
  name: string;
  speciesId: number;
  types: PokemonType[];
  level: number;
  currentHp: number;
  maxHp: number;
  status: StatusCondition | null;
  fainted: boolean;
  sprites: { front: string | null; back: string | null } | null;
  // Uniquement pour ses propres Pokémon : jamais présents côté adversaire
  stats?: Stats;
  moves?: MoveView[];
}

export interface SideView {
  playerId: string;
  activeIndex: number;
  team: PokemonView[];
}

export interface PlayerView {
  battleId: string;
  turn: number;
  phase: BattlePhase;
  you: 0 | 1;             // ton côté : les événements du journal utilisent aussi 0 / 1
  yourSide: SideView;
  opponentSide: SideView;
  youMustAct: boolean;    // le serveur attend une action de ta part
  youHaveActed: boolean;  // ton action est enregistrée, on attend l'adversaire
  winnerId: string | null;
}

function toPokemonView(pokemon: BattlePokemon, own: boolean): PokemonView {
  const view: PokemonView = {
    name: pokemon.species.name,
    speciesId: pokemon.species.id,
    types: [...pokemon.species.types],
    level: pokemon.level,
    currentHp: pokemon.currentHp,
    maxHp: pokemon.stats.hp,
    status: pokemon.status,
    fainted: pokemon.currentHp <= 0,
    sprites: pokemon.species.sprites ? { ...pokemon.species.sprites } : null,
  };
  if (own) {
    view.stats = { ...pokemon.stats };
    view.moves = pokemon.moves.map(({ move, currentPp }) => ({
      id: move.id,
      name: move.name,
      type: move.type,
      category: move.category,
      power: move.power,
      accuracy: move.accuracy,
      priority: move.priority,
      pp: move.pp,
      currentPp,
    }));
  }
  return view;
}

function toSideView(state: BattleState, side: 0 | 1, own: boolean): SideView {
  const s = state.sides[side];
  return {
    playerId: s.playerId,
    activeIndex: s.activeIndex,
    team: s.team.map((p) => toPokemonView(p, own)),
  };
}

export function getPlayerView(state: BattleState, side: 0 | 1): PlayerView {
  const opponent: 0 | 1 = side === 0 ? 1 : 0;
  const acted = state.pendingActions[side] !== null;
  const expected =
    state.phase === 'waiting_actions' ||
    (state.phase === 'waiting_switch' && state.switchRequired[side]);

  return {
    battleId: state.id,
    turn: state.turn,
    phase: state.phase,
    you: side,
    yourSide: toSideView(state, side, true),
    opponentSide: toSideView(state, opponent, false),
    youMustAct: expected && !acted,
    youHaveActed: acted,
    winnerId: state.winnerId,
  };
}
