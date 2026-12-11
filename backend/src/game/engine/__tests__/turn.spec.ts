import {
  createBattle,
  defaultAction,
  forfeit,
  isReady,
  resolveTurn,
  STRUGGLE_INDEX,
  submitAction,
  validateAction,
} from '../turn';
import { Action } from '../types';
import { constRng, makeBattle, makeMon, makeMove, ofType, RECOVER, seq, step } from './helpers';

const mv = (moveIndex = 0): Action => ({ type: 'move', moveIndex });
const sw = (targetIndex: number): Action => ({ type: 'switch', targetIndex });

// Dégâts de l'attaque par défaut (voir helpers.ts) avec rng = 0.99
const HIT = 24;

describe('createBattle', () => {
  it("crée l'état initial", () => {
    const state = makeBattle([makeMon(), makeMon()], [makeMon()]);
    expect(state.turn).toBe(1);
    expect(state.phase).toBe('waiting_actions');
    expect(state.sides[0].activeIndex).toBe(0);
    expect(state.pendingActions).toEqual([null, null]);
    expect(state.switchRequired).toEqual([false, false]);
    expect(state.winnerId).toBeNull();
    expect(state.sides.map((s) => s.playerId)).toEqual(['p1', 'p2']);
  });

  it('refuse une équipe vide', () => {
    expect(() => createBattle('x', ['a', 'b'], [[], [makeMon()]])).toThrow();
  });

  it("copie les équipes : modifier l'original ne change pas le combat", () => {
    const team = [makeMon()];
    const state = createBattle('x', ['a', 'b'], [team, [makeMon()]]);
    team[0].currentHp = 1;
    expect(state.sides[0].team[0].currentHp).toBe(175);
  });
});

describe('validateAction', () => {
  const noPp = makeMove({ id: 'empty', pp: 0 });
  const state = makeBattle([makeMon({ moves: [makeMove(), noPp] }), makeMon()], [makeMon()]);
  const fainted = makeBattle([makeMon(), makeMon()], [makeMon()]);
  fainted.sides[0].team[1].currentHp = 0;

  it('accepte une attaque valide', () => {
    expect(validateAction(state, 0, mv(0))).toBeNull();
  });

  it('refuse un index d\'attaque invalide', () => {
    expect(validateAction(state, 0, mv(5))).toBe('invalid_move');
    expect(validateAction(state, 0, mv(-2))).toBe('invalid_move');
    expect(validateAction(state, 0, mv(0.5))).toBe('invalid_move');
  });

  it('refuse une attaque sans PP', () => {
    expect(validateAction(state, 0, mv(1))).toBe('no_pp');
  });

  it("n'autorise Struggle que sans aucun PP", () => {
    expect(validateAction(state, 0, mv(STRUGGLE_INDEX))).toBe('invalid_move');

    const empty = makeBattle([makeMon({ moves: [noPp] })], [makeMon()]);
    expect(validateAction(empty, 0, mv(STRUGGLE_INDEX))).toBeNull();
    expect(validateAction(empty, 0, mv(0))).toBe('no_pp');
  });

  it('valide les changements de Pokémon', () => {
    expect(validateAction(state, 0, sw(1))).toBeNull();
    expect(validateAction(state, 0, sw(0))).toBe('already_active');
    expect(validateAction(state, 0, sw(9))).toBe('invalid_target');
    expect(validateAction(state, 0, sw(-1))).toBe('invalid_target');
    expect(validateAction(fainted, 0, sw(1))).toBe('target_fainted');
  });

  it('refuse une action inconnue ou mal formée', () => {
    expect(validateAction(state, 0, { type: 'dance' } as unknown as Action)).toBe('invalid_action');
    expect(validateAction(state, 0, null as unknown as Action)).toBe('invalid_action');
  });

  it('refuse une deuxième action du même joueur', () => {
    const { state: after } = submitAction(state, 0, mv(0));
    expect(validateAction(after, 0, mv(0))).toBe('already_submitted');
  });

  it('refuse toute action après la fin du combat', () => {
    const over = { ...state, phase: 'finished' as const };
    expect(validateAction(over, 0, mv(0))).toBe('battle_finished');
  });
});

describe('submitAction', () => {
  it("renvoie un nouvel état et ne modifie pas l'ancien", () => {
    const state = makeBattle([makeMon()], [makeMon()]);
    const result = submitAction(state, 0, mv(0));

    expect(result.error).toBeNull();
    expect(result.state.pendingActions[0]).toEqual(mv(0));
    expect(state.pendingActions[0]).toBeNull();
  });

  it("renvoie l'état inchangé avec l'erreur si l'action est invalide", () => {
    const state = makeBattle([makeMon()], [makeMon()]);
    const result = submitAction(state, 0, mv(9));

    expect(result.error).toBe('invalid_move');
    expect(result.state).toBe(state);
  });

  it('isReady attend les deux actions', () => {
    let state = makeBattle([makeMon()], [makeMon()]);
    expect(isReady(state)).toBe(false);
    state = submitAction(state, 0, mv(0)).state;
    expect(isReady(state)).toBe(false);
    state = submitAction(state, 1, mv(0)).state;
    expect(isReady(state)).toBe(true);
  });

  it('resolveTurn refuse de s\'exécuter sans toutes les actions', () => {
    const state = makeBattle([makeMon()], [makeMon()]);
    expect(() => resolveTurn(state, constRng(0.5))).toThrow();
  });
});

describe('resolveTurn : ordre des actions', () => {
  it('le plus rapide attaque en premier', () => {
    const state = makeBattle([makeMon({ spe: 50 })], [makeMon({ spe: 150 })]);
    const { events } = step(state, mv(), mv(), constRng(0.99));
    expect(ofType(events, 'move_used').map((e) => e.side)).toEqual([1, 0]);
  });

  it('la priorité passe avant la vitesse', () => {
    const quick = makeMove({ id: 'quick', priority: 1 });
    const state = makeBattle([makeMon({ spe: 50, moves: [quick] })], [makeMon({ spe: 150 })]);
    const { events } = step(state, mv(), mv(), constRng(0.99));
    expect(ofType(events, 'move_used').map((e) => e.side)).toEqual([0, 1]);
  });

  it('égalité de vitesse : tirage au sort', () => {
    const state = makeBattle([makeMon()], [makeMon()]);
    const first = step(state, mv(), mv(), constRng(0.1)).events;
    const second = step(state, mv(), mv(), constRng(0.9)).events;
    expect(ofType(first, 'move_used').map((e) => e.side)).toEqual([0, 1]);
    expect(ofType(second, 'move_used').map((e) => e.side)).toEqual([1, 0]);
  });

  it('la paralysie divise la vitesse par 2', () => {
    // Côté 0 : base 100 (120) paralysé => 60. Côté 1 : base 70 (90) passe devant.
    const state = makeBattle([makeMon({ spe: 100 })], [makeMon({ spe: 70 })]);
    state.sides[0].team[0].status = 'par';
    const { events } = step(state, mv(), mv(), constRng(0.5));
    expect(ofType(events, 'move_used').map((e) => e.side)).toEqual([1, 0]);
  });

  it('un changement de Pokémon passe avant les attaques', () => {
    const state = makeBattle([makeMon({ spe: 50 }), makeMon()], [makeMon({ spe: 150 })]);
    const { events, state: after } = step(state, sw(1), mv(), constRng(0.99));

    expect(events.map((e) => e.type).slice(0, 3)).toEqual(['turn_start', 'switch', 'move_used']);
    expect(after.sides[0].activeIndex).toBe(1);
    // L'attaque adverse touche le nouveau Pokémon
    expect(after.sides[0].team[1].currentHp).toBe(175 - HIT);
    expect(after.sides[0].team[0].currentHp).toBe(175);
  });
});

describe('resolveTurn : dégâts, PP, précision', () => {
  it('inflige les dégâts et consomme un PP', () => {
    const state = makeBattle([makeMon({ spe: 150 })], [makeMon({ spe: 50 })]);
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));

    expect(ofType(events, 'damage').map((e) => [e.side, e.amount])).toEqual([
      [1, HIT],
      [0, HIT],
    ]);
    expect(after.sides[0].team[0].currentHp).toBe(175 - HIT);
    expect(after.sides[0].team[0].moves[0].currentPp).toBe(9);
    expect(after.turn).toBe(2);
    expect(after.phase).toBe('waiting_actions');
    expect(after.pendingActions).toEqual([null, null]);
  });

  it('une attaque ratée ne fait rien mais consomme un PP', () => {
    const risky = makeMove({ accuracy: 50 });
    const state = makeBattle([makeMon({ spe: 150, moves: [risky] })], [makeMon({ spe: 50 })]);
    // 1er tirage : 0.9 * 100 = 90 >= 50 => raté
    const { state: after, events } = step(state, mv(), mv(), seq(0.9, 0.99, 0.99));

    expect(ofType(events, 'move_missed')).toEqual([{ type: 'move_missed', side: 0 }]);
    expect(ofType(events, 'damage').map((e) => e.side)).toEqual([0]);
    expect(after.sides[1].team[0].currentHp).toBe(175);
    expect(after.sides[0].team[0].moves[0].currentPp).toBe(9);
  });

  it('une attaque sans effet inflige 0', () => {
    const state = makeBattle(
      [makeMon({ spe: 150, moves: [makeMove({ type: 'normal' })] })],
      [makeMon({ spe: 50, types: ['ghost'] })],
    );
    const { events } = step(state, mv(), mv(), constRng(0.99));
    const hit = ofType(events, 'damage')[0];
    expect(hit.amount).toBe(0);
    expect(hit.effectiveness).toBe(0);
  });

  it('Struggle quand il ne reste aucun PP, sans consommer de PP', () => {
    const empty = makeMove({ pp: 0 });
    const state = makeBattle(
      [makeMon({ spe: 150, moves: [empty] })],
      [makeMon({ spe: 50, moves: [empty] })],
    );
    expect(() => step(state, mv(0), mv(0), constRng(0.99))).toThrow('no_pp');

    const { state: after, events } = step(state, mv(STRUGGLE_INDEX), mv(STRUGGLE_INDEX), constRng(0.99));
    expect(ofType(events, 'move_used').map((e) => e.moveId)).toEqual(['struggle', 'struggle']);
    expect(after.sides[0].team[0].currentHp).toBe(175 - HIT);
    expect(after.sides[0].team[0].moves[0].currentPp).toBe(0);
  });
});

describe('resolveTurn : KO, remplacement et fin de combat', () => {
  it('le Pokémon KO ne joue pas, et le dernier KO termine le combat', () => {
    const state = makeBattle([makeMon({ spe: 150 })], [makeMon({ spe: 50 })]);
    state.sides[1].team[0].currentHp = 10;
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));

    expect(ofType(events, 'move_used').map((e) => e.side)).toEqual([0]);
    expect(ofType(events, 'damage')[0].amount).toBe(10); // plafonné aux PV restants
    expect(ofType(events, 'faint')).toEqual([{ type: 'faint', side: 1 }]);
    expect(events[events.length - 1]).toEqual({ type: 'battle_end', winnerId: 'p1' });
    expect(after.phase).toBe('finished');
    expect(after.winnerId).toBe('p1');
    expect(isReady(after)).toBe(false);
  });

  it('un KO avec des Pokémon restants impose un remplacement avant le tour suivant', () => {
    const state = makeBattle([makeMon({ spe: 150 })], [makeMon({ spe: 50 }), makeMon()]);
    state.sides[1].team[0].currentHp = 10;
    const first = step(state, mv(), mv(), constRng(0.99));

    expect(first.state.phase).toBe('waiting_switch');
    expect(first.state.switchRequired).toEqual([false, true]);
    expect(first.state.turn).toBe(1);
    expect(isReady(first.state)).toBe(false);

    expect(submitAction(first.state, 0, mv()).error).toBe('not_your_turn');
    expect(submitAction(first.state, 1, mv()).error).toBe('switch_required');
    expect(submitAction(first.state, 1, sw(0)).error).toBe('already_active'); // le KO est l'actif

    const chosen = submitAction(first.state, 1, sw(1));
    expect(chosen.error).toBeNull();
    expect(isReady(chosen.state)).toBe(true);

    const second = resolveTurn(chosen.state);
    expect(second.events).toEqual([{ type: 'switch', side: 1, toIndex: 1 }]);
    expect(second.state.phase).toBe('waiting_actions');
    expect(second.state.turn).toBe(2);
    expect(second.state.switchRequired).toEqual([false, false]);
    expect(second.state.sides[1].activeIndex).toBe(1);
  });
});

describe('resolveTurn : statuts infligés', () => {
  // Le défenseur est plus rapide et joue Recover à PV pleins (échec sans tirage) :
  // on isole ainsi l'attaque de l'attaquant.
  const setup = (move = makeMove()) =>
    makeBattle(
      [makeMon({ spe: 50, moves: [move] })],
      [makeMon({ spe: 150, moves: [RECOVER] })],
    );

  it('pose le statut à 100 % sans tirage', () => {
    const state = setup(makeMove({ inflictsStatus: { status: 'par', chance: 100 } }));
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));

    expect(ofType(events, 'status_applied')).toEqual([{ type: 'status_applied', side: 1, status: 'par' }]);
    expect(after.sides[1].team[0].status).toBe('par');
  });

  it('pose le statut selon la probabilité', () => {
    const state = setup(makeMove({ inflictsStatus: { status: 'brn', chance: 30 } }));

    const applied = step(state, mv(), mv(), seq(0.99, 0.99, 0.1));
    expect(applied.state.sides[1].team[0].status).toBe('brn');

    const missed = step(state, mv(), mv(), seq(0.99, 0.99, 0.9));
    expect(missed.state.sides[1].team[0].status).toBeNull();
  });

  it('ne pose pas un statut sur un Pokémon immunisé', () => {
    const state = makeBattle(
      [makeMon({ spe: 50, moves: [makeMove({ inflictsStatus: { status: 'brn', chance: 100 } })] })],
      [makeMon({ spe: 150, types: ['fire'], moves: [RECOVER] })],
    );
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));
    expect(ofType(events, 'status_applied')).toHaveLength(0);
    expect(after.sides[1].team[0].status).toBeNull();
  });

  it('une attaque de statut pure pose le statut sans dégâts', () => {
    const thunderWave = makeMove({
      id: 'thunder-wave',
      type: 'electric',
      category: 'status',
      power: null,
      inflictsStatus: { status: 'par', chance: 100 },
    });
    const state = setup(thunderWave);
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));

    expect(ofType(events, 'damage')).toHaveLength(0);
    expect(after.sides[1].team[0].status).toBe('par');
  });

  it('Thunder Wave échoue contre un type Sol', () => {
    const thunderWave = makeMove({
      id: 'thunder-wave',
      type: 'electric',
      category: 'status',
      power: null,
      inflictsStatus: { status: 'par', chance: 100 },
    });
    const state = makeBattle(
      [makeMon({ spe: 150, moves: [thunderWave] })],
      [makeMon({ spe: 50, types: ['ground'] })],
    );
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));

    expect(ofType(events, 'move_failed')).toEqual([{ type: 'move_failed', side: 0 }]);
    expect(after.sides[1].team[0].status).toBeNull();
  });

  it("une attaque de statut échoue si la cible a déjà un statut", () => {
    const willOWisp = makeMove({
      category: 'status',
      power: null,
      inflictsStatus: { status: 'brn', chance: 100 },
    });
    const state = makeBattle(
      [makeMon({ spe: 150, moves: [willOWisp] })],
      [makeMon({ spe: 50 })],
    );
    state.sides[1].team[0].status = 'psn';
    const { events } = step(state, mv(), mv(), constRng(0.99));
    expect(ofType(events, 'move_failed')).toHaveLength(1);
  });
});

describe('resolveTurn : effets des statuts', () => {
  it('brûlure et poison font des dégâts en fin de tour', () => {
    const state = makeBattle([makeMon({ spe: 150 })], [makeMon({ spe: 50 })]);
    state.sides[0].team[0].status = 'brn';
    state.sides[1].team[0].status = 'psn';
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));

    expect(ofType(events, 'status_damage')).toEqual([
      { type: 'status_damage', side: 0, status: 'brn', amount: 10 },
      { type: 'status_damage', side: 1, status: 'psn', amount: 21 },
    ]);
    // Côté 0 brûlé : son attaque est divisée par 2 (12 au lieu de 24)
    expect(after.sides[1].team[0].currentHp).toBe(175 - 12 - 21);
    expect(after.sides[0].team[0].currentHp).toBe(175 - HIT - 10);
  });

  it('sommeil : perd son tour tant que le compteur est > 0', () => {
    const state = makeBattle([makeMon({ spe: 150 })], [makeMon({ spe: 50 })]);
    state.sides[0].team[0].status = 'slp';
    state.sides[0].team[0].sleepTurnsLeft = 2;
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));

    expect(ofType(events, 'cant_move')).toEqual([{ type: 'cant_move', side: 0, reason: 'slp' }]);
    expect(after.sides[0].team[0].status).toBe('slp');
    expect(after.sides[0].team[0].sleepTurnsLeft).toBe(1);
    expect(after.sides[0].team[0].moves[0].currentPp).toBe(10); // pas de PP consommé
  });

  it('sommeil : se réveille et agit quand le compteur atteint 0', () => {
    const state = makeBattle([makeMon({ spe: 150 })], [makeMon({ spe: 50 })]);
    state.sides[0].team[0].status = 'slp';
    state.sides[0].team[0].sleepTurnsLeft = 1;
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));

    expect(ofType(events, 'status_cured')).toEqual([{ type: 'status_cured', side: 0, status: 'slp' }]);
    expect(ofType(events, 'move_used').map((e) => e.side)).toEqual([0, 1]);
    expect(after.sides[0].team[0].status).toBeNull();
  });

  it('gel : reste gelé ou dégèle selon le tirage', () => {
    const state = makeBattle([makeMon({ spe: 150 })], [makeMon({ spe: 50 })]);
    state.sides[0].team[0].status = 'frz';

    const frozen = step(state, mv(), mv(), seq(0.5, 0.99, 0.99));
    expect(ofType(frozen.events, 'cant_move')).toEqual([{ type: 'cant_move', side: 0, reason: 'frz' }]);

    const thawed = step(state, mv(), mv(), seq(0.1, 0.99, 0.99, 0.99, 0.99));
    expect(ofType(thawed.events, 'status_cured')).toEqual([{ type: 'status_cured', side: 0, status: 'frz' }]);
    expect(ofType(thawed.events, 'move_used').map((e) => e.side)).toEqual([0, 1]);
  });

  it('paralysie : 25 % de ne pas agir', () => {
    // Côté 0 très rapide : même paralysé (vitesse / 2) il reste devant
    const state = makeBattle([makeMon({ spe: 200 })], [makeMon({ spe: 50 })]);
    state.sides[0].team[0].status = 'par';

    const blocked = step(state, mv(), mv(), seq(0.1, 0.99, 0.99));
    expect(ofType(blocked.events, 'cant_move')).toEqual([{ type: 'cant_move', side: 0, reason: 'par' }]);
    expect(ofType(blocked.events, 'move_used').map((e) => e.side)).toEqual([1]);

    const acts = step(state, mv(), mv(), constRng(0.5));
    expect(ofType(acts.events, 'move_used').map((e) => e.side)).toEqual([0, 1]);
  });
});

describe('resolveTurn : soins', () => {
  it('Recover rend la moitié des PV max', () => {
    const state = makeBattle([makeMon({ spe: 150, moves: [RECOVER] })], [makeMon({ spe: 50 })]);
    state.sides[0].team[0].currentHp = 50;
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));

    expect(ofType(events, 'heal')).toEqual([{ type: 'heal', side: 0, amount: 87, remainingHp: 137 }]);
    expect(after.sides[0].team[0].currentHp).toBe(137 - HIT);
  });

  it('le soin est plafonné aux PV max', () => {
    const state = makeBattle([makeMon({ spe: 150, moves: [RECOVER] })], [makeMon({ spe: 50 })]);
    state.sides[0].team[0].currentHp = 150;
    const { events } = step(state, mv(), mv(), constRng(0.99));
    expect(ofType(events, 'heal')[0].amount).toBe(25);
  });

  it('échoue à PV pleins', () => {
    const state = makeBattle([makeMon({ spe: 150, moves: [RECOVER] })], [makeMon({ spe: 50 })]);
    const { events } = step(state, mv(), mv(), constRng(0.99));
    expect(ofType(events, 'heal')).toHaveLength(0);
    expect(ofType(events, 'move_failed')).toEqual([{ type: 'move_failed', side: 0 }]);
  });
});

describe('résultats particuliers et propriétés', () => {
  it('KO simultané en fin de tour : égalité', () => {
    const fail = makeMove({
      category: 'status',
      power: null,
      inflictsStatus: { status: 'brn', chance: 100 },
    });
    const state = makeBattle(
      [makeMon({ spe: 150, moves: [fail] })],
      [makeMon({ spe: 50, moves: [fail] })],
    );
    for (const side of [0, 1] as const) {
      state.sides[side].team[0].status = 'psn';
      state.sides[side].team[0].currentHp = 1;
    }
    const { state: after, events } = step(state, mv(), mv(), constRng(0.99));

    expect(after.phase).toBe('finished');
    expect(after.winnerId).toBeNull();
    expect(events[events.length - 1]).toEqual({ type: 'battle_end', winnerId: null });
  });

  it("resolveTurn ne modifie pas l'état reçu", () => {
    const state = makeBattle([makeMon({ spe: 150 })], [makeMon({ spe: 50 })]);
    let ready = state;
    ready = submitAction(ready, 0, mv()).state;
    ready = submitAction(ready, 1, mv()).state;
    const before = JSON.stringify(ready);

    resolveTurn(ready, constRng(0.99));
    expect(JSON.stringify(ready)).toBe(before);
  });

  it("l'état est du JSON pur (sérialisable pour la reconnexion)", () => {
    const state = makeBattle([makeMon({ spe: 150 })], [makeMon({ spe: 50 })]);
    const { state: after } = step(state, mv(), mv(), constRng(0.99));
    expect(JSON.parse(JSON.stringify(after))).toEqual(after);
  });

  it('même état + même rng = mêmes événements', () => {
    const state = makeBattle([makeMon()], [makeMon()]);
    const a = step(state, mv(), mv(), seq(0.3, 0.7, 0.2, 0.9));
    const b = step(state, mv(), mv(), seq(0.3, 0.7, 0.2, 0.9));
    expect(a).toEqual(b);
  });

  it('forfeit : l\'adversaire gagne', () => {
    const state = makeBattle([makeMon()], [makeMon()]);
    const { state: after, events } = forfeit(state, 0);
    expect(after.phase).toBe('finished');
    expect(after.winnerId).toBe('p2');
    expect(events).toEqual([{ type: 'battle_end', winnerId: 'p2' }]);
  });

  it('forfeit sur un combat terminé ne change rien', () => {
    const state = makeBattle([makeMon()], [makeMon()]);
    const over = forfeit(state, 0).state;
    const again = forfeit(over, 1);
    expect(again.state.winnerId).toBe('p2');
    expect(again.events).toEqual([]);
  });

  it('defaultAction choisit un choix valide', () => {
    const noPp = makeMove({ pp: 0 });
    const state = makeBattle(
      [makeMon({ moves: [noPp, makeMove()] })],
      [makeMon({ moves: [noPp] })],
    );
    expect(defaultAction(state, 0)).toEqual(mv(1));
    expect(defaultAction(state, 1)).toEqual(mv(STRUGGLE_INDEX));
    expect(validateAction(state, 0, defaultAction(state, 0))).toBeNull();
    expect(validateAction(state, 1, defaultAction(state, 1))).toBeNull();
  });
});
