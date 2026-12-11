// Simulation de combats complets avec des équipes aléatoires et des choix aléatoires.
// Sert à vérifier que le moteur ne se bloque jamais et garde toujours un état cohérent.

import { createSeededRng, Rng } from '../rng';
import { MOVES, SPECIES } from '../sample-data';
import { generateRandomTeam } from '../team-generator';
import { createBattle, resolveTurn, STRUGGLE_INDEX, submitAction } from '../turn';
import { Action, BattleEvent, BattleState } from '../types';

const SIDES = [0, 1] as const;
const MAX_ITERATIONS = 3000;

function randomAction(state: BattleState, side: 0 | 1, r: Rng): Action {
  const s = state.sides[side];
  const alive = s.team
    .map((p, i) => ({ p, i }))
    .filter(({ p, i }) => p.currentHp > 0 && i !== s.activeIndex)
    .map(({ i }) => i);
  const pickAlive = () => alive[Math.floor(r() * alive.length)];

  if (state.phase === 'waiting_switch') return { type: 'switch', targetIndex: pickAlive() };
  if (alive.length > 0 && r() < 0.1) return { type: 'switch', targetIndex: pickAlive() };

  const usable = s.team[s.activeIndex].moves
    .map((m, i) => ({ m, i }))
    .filter(({ m }) => m.currentPp > 0)
    .map(({ i }) => i);
  if (usable.length === 0) return { type: 'move', moveIndex: STRUGGLE_INDEX };
  return { type: 'move', moveIndex: usable[Math.floor(r() * usable.length)] };
}

// Assertions simples (et non expect) : appelées des milliers de fois, expect serait trop lent.
function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function checkInvariants(state: BattleState): void {
  const where = `${state.id}, tour ${state.turn}, phase ${state.phase}`;

  for (const side of state.sides) {
    for (const p of side.team) {
      assert(p.currentHp >= 0 && p.currentHp <= p.stats.hp, `${where} : PV hors bornes`);
      assert(p.status === 'slp' || p.sleepTurnsLeft === 0, `${where} : compteur de sommeil incohérent`);
      for (const m of p.moves) {
        assert(m.currentPp >= 0 && m.currentPp <= m.move.pp, `${where} : PP hors bornes`);
      }
    }
  }

  if (state.phase === 'waiting_actions') {
    for (const side of SIDES) {
      const s = state.sides[side];
      assert(s.team[s.activeIndex].currentHp > 0, `${where} : Pokémon actif KO`);
    }
    assert(!state.switchRequired[0] && !state.switchRequired[1], `${where} : switchRequired inattendu`);
  }

  if (state.phase === 'waiting_switch') {
    assert(state.switchRequired[0] || state.switchRequired[1], `${where} : aucun remplacement demandé`);
    for (const side of SIDES) {
      const s = state.sides[side];
      assert(
        (s.team[s.activeIndex].currentHp <= 0) === state.switchRequired[side],
        `${where} : switchRequired incohérent côté ${side}`,
      );
    }
  }

  if (state.phase === 'finished') {
    const lost = state.sides.map((s) => s.team.every((p) => p.currentHp <= 0));
    assert(lost[0] || lost[1], `${where} : fini sans perdant`);
    const expected = lost[0] && lost[1] ? null : lost[0] ? 'p2' : 'p1';
    assert(state.winnerId === expected, `${where} : mauvais vainqueur`);
  }
}

function simulate(seed: number): { state: BattleState; events: BattleEvent[] } {
  const teamRng = createSeededRng(seed);
  const choiceRng = createSeededRng(seed + 10_000);
  const engineRng = createSeededRng(seed + 20_000);

  let state = createBattle(
    `sim-${seed}`,
    ['p1', 'p2'],
    [generateRandomTeam(SPECIES, MOVES, teamRng), generateRandomTeam(SPECIES, MOVES, teamRng)],
  );
  const events: BattleEvent[] = [];

  for (let i = 0; state.phase !== 'finished'; i++) {
    if (i >= MAX_ITERATIONS) throw new Error(`seed ${seed} : le combat ne se termine pas`);

    for (const side of SIDES) {
      if (state.phase === 'waiting_switch' && !state.switchRequired[side]) continue;
      const result = submitAction(state, side, randomAction(state, side, choiceRng));
      if (result.error) throw new Error(`seed ${seed} : action refusée (${result.error})`);
      state = result.state;
    }

    const turn = resolveTurn(state, engineRng);
    state = turn.state;
    events.push(...turn.events);
    checkInvariants(state);
  }
  return { state, events };
}

// Les 200 combats sont simulés une seule fois et partagés entre les tests
const cache = new Map<number, ReturnType<typeof simulate>>();
function simulateCached(seed: number): ReturnType<typeof simulate> {
  if (!cache.has(seed)) cache.set(seed, simulate(seed));
  return cache.get(seed) as ReturnType<typeof simulate>;
}

describe('simulation de combats complets', () => {
  it('200 combats aléatoires se terminent avec un état cohérent', () => {
    for (let seed = 0; seed < 200; seed++) {
      const { state, events } = simulateCached(seed);

      expect(state.phase).toBe('finished');
      expect(events.filter((e) => e.type === 'battle_end')).toHaveLength(1);
      expect(events[events.length - 1].type).toBe('battle_end');
    }
  });

  it('est reproductible : même seed, mêmes événements', () => {
    expect(simulate(7)).toEqual(simulate(7));
  });

  it('utilise bien toutes les mécaniques sur un grand nombre de combats', () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 200; seed++) {
      for (const e of simulateCached(seed).events) seen.add(e.type);
    }
    for (const type of [
      'damage', 'faint', 'switch', 'status_applied', 'status_damage',
      'heal', 'cant_move', 'move_missed', 'move_failed', 'battle_end',
    ]) {
      expect(seen).toContain(type);
    }
  });
});
