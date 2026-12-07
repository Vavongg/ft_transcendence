// turn.ts
// Résolution d'un combat 1v1 au tour par tour. TypeScript pur, aucune dépendance NestJS.
//
// Principes :
//  - Fonctions pures : l'état reçu n'est jamais modifié, on travaille sur une copie.
//  - L'état est du JSON pur : on peut le stocker, l'envoyer au client ou le resynchroniser
//    à la reconnexion sans conversion.
//  - Serveur autoritaire : les joueurs n'envoient que des Action, validées ici.
//  - Tout l'aléatoire passe par `rng` (injectable) pour des tests reproductibles.
//
// Flux d'un tour (côté gateway) :
//   submitAction(state, 0, a0) -> submitAction(state, 1, a1) -> isReady(state) -> resolveTurn(state)
//   Si resolveTurn renvoie phase 'waiting_switch', les joueurs concernés doivent envoyer un
//   switch, puis resolveTurn est rappelé pour effectuer les remplacements.

import { calculateDamage } from './damage';
import { Rng } from './rng';
import { applyStatus, canInflictStatus, checkCanAct, effectiveSpeed, residualDamage } from './status';
import { getEffectiveness } from './type-chart';
import {
  Action,
  BattleEvent,
  BattleMove,
  BattlePokemon,
  BattleState,
  Move,
  MoveEffect,
  StatusCondition,
  TurnResult,
} from './types';

export type SideIndex = 0 | 1;
const SIDES: readonly SideIndex[] = [0, 1];
const other = (side: SideIndex): SideIndex => (side === 0 ? 1 : 0);

// Attaque de secours quand un Pokémon n'a plus aucun PP (action { type: 'move', moveIndex: -1 })
export const STRUGGLE_INDEX = -1;
export const STRUGGLE: Move = {
  id: 'struggle',
  name: 'Struggle',
  type: 'normal',
  category: 'physical',
  power: 50,
  accuracy: null,
  priority: 0,
  pp: 1,
};

// Copie profonde. L'état est du JSON pur, donc c'est suffisant et sûr.
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

export function getActive(state: BattleState, side: SideIndex): BattlePokemon {
  const s = state.sides[side];
  return s.team[s.activeIndex];
}

// ---------------------------------------------------------------------------
// Création et validation
// ---------------------------------------------------------------------------

export function createBattle(
  id: string,
  playerIds: [string, string],
  teams: [BattlePokemon[], BattlePokemon[]],
): BattleState {
  if (teams[0].length === 0 || teams[1].length === 0) {
    throw new Error('createBattle: équipe vide');
  }
  return {
    id,
    turn: 1,
    phase: 'waiting_actions',
    sides: [
      { playerId: playerIds[0], team: clone(teams[0]), activeIndex: 0 },
      { playerId: playerIds[1], team: clone(teams[1]), activeIndex: 0 },
    ],
    pendingActions: [null, null],
    switchRequired: [false, false],
    winnerId: null,
  };
}

/**
 * Vérifie une action venant d'un client. Renvoie null si elle est valide,
 * sinon un code d'erreur. Le serveur ne fait jamais confiance au client.
 */
export function validateAction(state: BattleState, side: SideIndex, action: Action): string | null {
  if (state.phase === 'finished') return 'battle_finished';
  if (state.pendingActions[side] !== null) return 'already_submitted';

  if (state.phase === 'waiting_switch') {
    if (!state.switchRequired[side]) return 'not_your_turn';
    if (action?.type !== 'switch') return 'switch_required';
  }

  const s = state.sides[side];
  const active = s.team[s.activeIndex];

  if (action?.type === 'switch') {
    const target = Number.isInteger(action.targetIndex) ? s.team[action.targetIndex] : undefined;
    if (!target) return 'invalid_target';
    if (action.targetIndex === s.activeIndex) return 'already_active';
    if (target.currentHp <= 0) return 'target_fainted';
    return null;
  }

  if (action?.type === 'move') {
    if (!Number.isInteger(action.moveIndex)) return 'invalid_move';
    if (action.moveIndex === STRUGGLE_INDEX) {
      return active.moves.some((m) => m.currentPp > 0) ? 'invalid_move' : null;
    }
    const slot = active.moves[action.moveIndex];
    if (!slot) return 'invalid_move';
    if (slot.currentPp <= 0) return 'no_pp';
    return null;
  }

  return 'invalid_action';
}

/** Enregistre l'action d'un joueur. Renvoie un nouvel état, ou l'état inchangé avec une erreur. */
export function submitAction(
  state: BattleState,
  side: SideIndex,
  action: Action,
): { state: BattleState; error: string | null } {
  const error = validateAction(state, side, action);
  if (error) return { state, error };
  const next = clone(state);
  next.pendingActions[side] = clone(action);
  return { state: next, error: null };
}

/** Vrai quand toutes les actions attendues sont arrivées et que resolveTurn peut être appelé. */
export function isReady(state: BattleState): boolean {
  if (state.phase === 'finished') return false;
  if (state.phase === 'waiting_switch') {
    return SIDES.every((s) => !state.switchRequired[s] || state.pendingActions[s] !== null);
  }
  return state.pendingActions[0] !== null && state.pendingActions[1] !== null;
}

/** Action de repli (timer écoulé, joueur déconnecté) : premier choix valide. */
export function defaultAction(state: BattleState, side: SideIndex): Action {
  const s = state.sides[side];
  if (state.phase === 'waiting_switch') {
    return {
      type: 'switch',
      targetIndex: s.team.findIndex((p, i) => p.currentHp > 0 && i !== s.activeIndex),
    };
  }
  const index = s.team[s.activeIndex].moves.findIndex((m) => m.currentPp > 0);
  return { type: 'move', moveIndex: index === -1 ? STRUGGLE_INDEX : index };
}

/** Abandon (ou déconnexion trop longue) : l'adversaire gagne. */
export function forfeit(state: BattleState, loserSide: SideIndex): TurnResult {
  const next = clone(state);
  const events: BattleEvent[] = [];
  if (next.phase !== 'finished') {
    next.phase = 'finished';
    next.winnerId = next.sides[other(loserSide)].playerId;
    next.pendingActions = [null, null];
    next.switchRequired = [false, false];
    events.push({ type: 'battle_end', winnerId: next.winnerId });
  }
  return { state: next, events };
}

// ---------------------------------------------------------------------------
// Résolution
// ---------------------------------------------------------------------------

export function resolveTurn(state: BattleState, rng: Rng = Math.random): TurnResult {
  if (!isReady(state)) throw new Error('resolveTurn: actions manquantes ou combat terminé');

  const next = clone(state);
  const events: BattleEvent[] = [];

  if (next.phase === 'waiting_switch') resolveReplacements(next, events);
  else resolveFullTurn(next, events, rng);

  return { state: next, events };
}

// Remplacements après un KO : pas d'attaque, pas d'aléatoire
function resolveReplacements(next: BattleState, events: BattleEvent[]): void {
  for (const side of SIDES) {
    const action = next.pendingActions[side];
    if (next.switchRequired[side] && action?.type === 'switch') {
      doSwitch(next, side, action.targetIndex, events);
    }
  }
  next.pendingActions = [null, null];
  next.switchRequired = [false, false];
  next.phase = 'waiting_actions';
  next.turn += 1;
}

function resolveFullTurn(next: BattleState, events: BattleEvent[], rng: Rng): void {
  const actions = next.pendingActions as [Action, Action];
  events.push({ type: 'turn_start', turn: next.turn });

  // 1) Changements de Pokémon : toujours avant les attaques
  const switchers = SIDES.filter((s) => actions[s].type === 'switch');
  for (const side of orderBySpeed(next, switchers, rng)) {
    const action = actions[side];
    if (action.type === 'switch') doSwitch(next, side, action.targetIndex, events);
  }

  // 2) Attaques : priorité de l'attaque, puis vitesse
  const attackers = SIDES.filter((s) => actions[s].type === 'move');
  let ended = false;
  for (const side of orderAttackers(next, actions, attackers, rng)) {
    const action = actions[side];
    if (action.type !== 'move') continue;
    executeMove(next, side, action.moveIndex, events, rng);
    if (checkBattleEnd(next, events)) {
      ended = true;
      break;
    }
  }

  // 3) Fin de tour : brûlure et poison
  if (!ended) {
    applyResiduals(next, events);
    ended = checkBattleEnd(next, events);
  }

  next.pendingActions = [null, null];
  if (ended) {
    next.switchRequired = [false, false];
    return;
  }

  // 4) Un Pokémon KO doit être remplacé avant le tour suivant
  const required = SIDES.map((s) => getActive(next, s).currentHp <= 0);
  next.switchRequired = [required[0], required[1]];
  if (required[0] || required[1]) next.phase = 'waiting_switch';
  else next.turn += 1;
}

function doSwitch(next: BattleState, side: SideIndex, targetIndex: number, events: BattleEvent[]): void {
  next.sides[side].activeIndex = targetIndex;
  events.push({ type: 'switch', side, toIndex: targetIndex });
}

// Ordre par vitesse (paralysie incluse). Égalité : tirage au sort.
function orderBySpeed(next: BattleState, sides: SideIndex[], rng: Rng): SideIndex[] {
  if (sides.length < 2) return sides;
  const [a, b] = sides;
  const speedA = effectiveSpeed(getActive(next, a));
  const speedB = effectiveSpeed(getActive(next, b));
  if (speedA === speedB) return rng() < 0.5 ? [a, b] : [b, a];
  return speedA > speedB ? [a, b] : [b, a];
}

function orderAttackers(
  next: BattleState,
  actions: [Action, Action],
  sides: SideIndex[],
  rng: Rng,
): SideIndex[] {
  if (sides.length < 2) return sides;
  const [a, b] = sides;
  const priorityA = priorityOf(next, a, actions[a]);
  const priorityB = priorityOf(next, b, actions[b]);
  if (priorityA !== priorityB) return priorityA > priorityB ? [a, b] : [b, a];
  return orderBySpeed(next, sides, rng);
}

function priorityOf(next: BattleState, side: SideIndex, action: Action): number {
  if (action.type !== 'move') return 0;
  return pickMove(getActive(next, side), action.moveIndex).move.priority;
}

function pickMove(pokemon: BattlePokemon, moveIndex: number): { move: Move; slot: BattleMove | null } {
  if (moveIndex === STRUGGLE_INDEX) return { move: STRUGGLE, slot: null };
  const slot = pokemon.moves[moveIndex];
  return { move: slot.move, slot };
}

// ---------------------------------------------------------------------------
// Exécution d'une attaque
// ---------------------------------------------------------------------------

function executeMove(
  next: BattleState,
  side: SideIndex,
  moveIndex: number,
  events: BattleEvent[],
  rng: Rng,
): void {
  const attacker = getActive(next, side);
  if (attacker.currentHp <= 0) return; // mis KO avant d'avoir pu agir

  // Sommeil, gel, paralysie
  const check = checkCanAct(attacker, rng);
  if (check.cured) events.push({ type: 'status_cured', side, status: check.cured });
  if (!check.canAct) {
    events.push({ type: 'cant_move', side, reason: check.reason });
    return;
  }

  const { move, slot } = pickMove(attacker, moveIndex);
  if (slot) slot.currentPp -= 1;
  events.push({ type: 'move_used', side, moveId: move.id });

  // Précision (null = ne rate jamais)
  if (move.accuracy !== null && rng() * 100 >= move.accuracy) {
    events.push({ type: 'move_missed', side });
    return;
  }

  if (move.category === 'status') executeStatusMove(next, side, move, events, rng);
  else executeDamagingMove(next, side, move, events, rng);
}

function executeDamagingMove(
  next: BattleState,
  side: SideIndex,
  move: Move,
  events: BattleEvent[],
  rng: Rng,
): void {
  const attacker = getActive(next, side);
  const defSide = other(side);
  const defender = getActive(next, defSide);

  const result = calculateDamage(attacker, defender, move, rng);
  const dealt = Math.min(result.damage, defender.currentHp);
  defender.currentHp -= dealt;
  events.push({
    type: 'damage',
    side: defSide,
    amount: dealt,
    remainingHp: defender.currentHp,
    effectiveness: result.effectiveness,
    critical: result.critical,
  });

  for (const effect of move.effects ?? []) applyEffect(effect, attacker, side, events);

  if (defender.currentHp <= 0) {
    events.push({ type: 'faint', side: defSide });
    return;
  }
  if (move.inflictsStatus) {
    const { status, chance } = move.inflictsStatus;
    tryInflictStatus(defender, defSide, status, chance, rng, events);
  }
}

function executeStatusMove(
  next: BattleState,
  side: SideIndex,
  move: Move,
  events: BattleEvent[],
  rng: Rng,
): void {
  const user = getActive(next, side);
  const defSide = other(side);
  const target = getActive(next, defSide);
  let success = false;

  for (const effect of move.effects ?? []) {
    if (applyEffect(effect, user, side, events)) success = true;
  }
  if (move.inflictsStatus) {
    const { status, chance } = move.inflictsStatus;
    // Un statut électrique (Thunder Wave) est bloqué par l'immunité de type (Sol)
    const typeImmune =
      move.type === 'electric' && getEffectiveness(move.type, target.species.types) === 0;
    if (!typeImmune && tryInflictStatus(target, defSide, status, chance, rng, events)) {
      success = true;
    }
  }
  if (!success) events.push({ type: 'move_failed', side });
}

// ---------------------------------------------------------------------------
// Effets (point d'extension : une attaque = une liste d'effets)
// ---------------------------------------------------------------------------

/** Applique un effet sur le lanceur. Renvoie false si l'effet n'a rien changé. */
function applyEffect(
  effect: MoveEffect,
  user: BattlePokemon,
  side: SideIndex,
  events: BattleEvent[],
): boolean {
  switch (effect.type) {
    case 'heal': {
      const missing = user.stats.hp - user.currentHp;
      if (missing <= 0) return false;
      const amount = Math.min(missing, Math.max(1, Math.floor(user.stats.hp * effect.fraction)));
      user.currentHp += amount;
      events.push({ type: 'heal', side, amount, remainingHp: user.currentHp });
      return true;
    }
  }
}

function tryInflictStatus(
  target: BattlePokemon,
  side: SideIndex,
  status: StatusCondition,
  chance: number,
  rng: Rng,
  events: BattleEvent[],
): boolean {
  if (!canInflictStatus(target, status)) return false;
  if (chance < 100 && rng() * 100 >= chance) return false;
  applyStatus(target, status, rng);
  events.push({ type: 'status_applied', side, status });
  return true;
}

// ---------------------------------------------------------------------------
// Fin de tour et fin de combat
// ---------------------------------------------------------------------------

function applyResiduals(next: BattleState, events: BattleEvent[]): void {
  for (const side of SIDES) {
    const pokemon = getActive(next, side);
    if (pokemon.currentHp <= 0 || pokemon.status === null) continue;
    const damage = residualDamage(pokemon);
    if (damage === 0) continue;
    const dealt = Math.min(damage, pokemon.currentHp);
    pokemon.currentHp -= dealt;
    events.push({ type: 'status_damage', side, status: pokemon.status, amount: dealt });
    if (pokemon.currentHp <= 0) events.push({ type: 'faint', side });
  }
}

// Un camp perd quand tous ses Pokémon sont KO. Les deux en même temps : égalité (winnerId null).
function checkBattleEnd(next: BattleState, events: BattleEvent[]): boolean {
  const lost = next.sides.map((s) => s.team.every((p) => p.currentHp <= 0));
  if (!lost[0] && !lost[1]) return false;
  next.phase = 'finished';
  next.winnerId =
    lost[0] && lost[1] ? null : lost[0] ? next.sides[1].playerId : next.sides[0].playerId;
  events.push({ type: 'battle_end', winnerId: next.winnerId });
  return true;
}
