import { calculateDamage } from '../damage';
import { BattlePokemon, Move, PokemonType, StatusCondition } from '../types';

// ---------- Helpers de test ----------

// Générateur aléatoire déterministe : renvoie les valeurs dans l'ordre, puis boucle.
// Ordre des appels dans calculateDamage : 1) critique, 2) variance.
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};
const NO_CRIT_MAX_ROLL = seq(0.99, 0.99); // pas de critique, variance = 1.00
const NO_CRIT_MIN_ROLL = seq(0.99, 0);    // pas de critique, variance = 0.85
const CRIT_MAX_ROLL = seq(0, 0.99);       // critique, variance = 1.00

function makeMove(overrides: Partial<Move> = {}): Move {
  return {
    id: 'testmove', name: 'Test Move', type: 'normal', category: 'physical',
    power: 90, accuracy: 100, priority: 0, pp: 10,
    ...overrides,
  };
}

// Toutes les stats à 100, niveau 50, pour avoir des chiffres faciles à vérifier.
function makePokemon(
  types: PokemonType[] = ['water'],
  status: StatusCondition | null = null,
): BattlePokemon {
  return {
    species: {
      id: 0, name: 'Dummy', types,
      baseStats: { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    },
    level: 50,
    stats: { hp: 200, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    currentHp: 200,
    status,
    sleepTurnsLeft: 0,
    moves: [],
  };
}

// Base de référence : niveau 50, puissance 90, atk/def = 1
// levelFactor = floor(100/5) + 2 = 22
// floor(22 * 90 * 100 / 100) = 1980 ; floor(1980 / 50) = 39 ; + 2 = 41
const BASE = 41;

describe('calculateDamage', () => {
  it('coup neutre sans STAB : dégâts de base', () => {
    const attacker = makePokemon(['water']);
    const defender = makePokemon(['water']);
    const r = calculateDamage(attacker, defender, makeMove({ type: 'normal' }), NO_CRIT_MAX_ROLL);

    expect(r.damage).toBe(BASE); // 41
    expect(r.effectiveness).toBe(1);
    expect(r.stab).toBe(false);
    expect(r.critical).toBe(false);
  });

  it('STAB : x1.5', () => {
    const attacker = makePokemon(['normal']);
    const defender = makePokemon(['water']);
    const r = calculateDamage(attacker, defender, makeMove({ type: 'normal' }), NO_CRIT_MAX_ROLL);

    expect(r.stab).toBe(true);
    expect(r.damage).toBe(61); // floor(41 * 1.5)
  });

  it('super efficace : x2', () => {
    const attacker = makePokemon(['water']);
    const defender = makePokemon(['grass']);
    const r = calculateDamage(attacker, defender, makeMove({ type: 'fire' }), NO_CRIT_MAX_ROLL);

    expect(r.effectiveness).toBe(2);
    expect(r.damage).toBe(82); // 41 * 2
  });

  it('super efficace x4 sur double type', () => {
    const attacker = makePokemon(['water']);
    const defender = makePokemon(['water', 'flying']);
    const r = calculateDamage(attacker, defender, makeMove({ type: 'electric' }), NO_CRIT_MAX_ROLL);

    expect(r.effectiveness).toBe(4);
    expect(r.damage).toBe(164); // 41 * 4
  });

  it('peu efficace : x0.5', () => {
    const attacker = makePokemon(['normal']);
    const defender = makePokemon(['water']);
    const r = calculateDamage(attacker, defender, makeMove({ type: 'fire' }), NO_CRIT_MAX_ROLL);

    expect(r.effectiveness).toBe(0.5);
    expect(r.damage).toBe(20); // floor(41 * 0.5)
  });

  it('sans effet : 0 dégât, pas de minimum de 1', () => {
    const attacker = makePokemon(['water']);
    const defender = makePokemon(['ground']);
    const r = calculateDamage(attacker, defender, makeMove({ type: 'electric' }), NO_CRIT_MAX_ROLL);

    expect(r.effectiveness).toBe(0);
    expect(r.damage).toBe(0);
  });

  it('STAB + super efficace se combinent', () => {
    const attacker = makePokemon(['fire']);
    const defender = makePokemon(['grass']);
    const r = calculateDamage(attacker, defender, makeMove({ type: 'fire' }), NO_CRIT_MAX_ROLL);

    expect(r.damage).toBe(123); // 41 * 1.5 * 2
  });

  it('coup critique : x1.5', () => {
    const attacker = makePokemon(['water']);
    const defender = makePokemon(['water']);
    const r = calculateDamage(attacker, defender, makeMove({ type: 'normal' }), CRIT_MAX_ROLL);

    expect(r.critical).toBe(true);
    expect(r.damage).toBe(61); // floor(41 * 1.5)
  });

  it('variance minimale : x0.85', () => {
    const attacker = makePokemon(['water']);
    const defender = makePokemon(['water']);
    const r = calculateDamage(attacker, defender, makeMove({ type: 'normal' }), NO_CRIT_MIN_ROLL);

    expect(r.damage).toBe(34); // floor(41 * 0.85) = 34
  });

  it('brûlure : divise par 2 les attaques physiques', () => {
    const attacker = makePokemon(['water'], 'brn');
    const defender = makePokemon(['water']);
    const r = calculateDamage(attacker, defender, makeMove({ type: 'normal' }), NO_CRIT_MAX_ROLL);

    expect(r.damage).toBe(20); // floor(41 * 0.5)
  });

  it("brûlure : n'affecte pas les attaques spéciales", () => {
    const attacker = makePokemon(['water'], 'brn');
    const defender = makePokemon(['water']);
    const r = calculateDamage(
      attacker, defender, makeMove({ type: 'normal', category: 'special' }), NO_CRIT_MAX_ROLL,
    );

    expect(r.damage).toBe(BASE);
  });

  it('une attaque physique utilise Atk/Déf, une spéciale utilise AtqSpé/DéfSpé', () => {
    const attacker = makePokemon(['water']);
    const defender = makePokemon(['water']);
    attacker.stats.spa = 200; // doublé : seule l'attaque spéciale doit en profiter

    const physical = calculateDamage(attacker, defender, makeMove({ type: 'normal' }), NO_CRIT_MAX_ROLL);
    const special = calculateDamage(
      attacker, defender, makeMove({ type: 'normal', category: 'special' }), NO_CRIT_MAX_ROLL,
    );

    expect(physical.damage).toBe(BASE); // 41
    // floor(22 * 90 * 200 / 100) = 3960 ; floor(3960 / 50) = 79 ; + 2 = 81
    expect(special.damage).toBe(81);
  });

  it('une attaque de statut ne fait aucun dégât', () => {
    const attacker = makePokemon(['water']);
    const defender = makePokemon(['water']);
    const r = calculateDamage(
      attacker, defender, makeMove({ category: 'status', power: null }), NO_CRIT_MAX_ROLL,
    );

    expect(r.damage).toBe(0);
  });

  it("inflige au moins 1 PV quand l'attaque n'est pas sans effet", () => {
    const attacker = makePokemon(['water'], 'brn');
    const defender = makePokemon(['water']);
    attacker.stats.atk = 1;
    defender.stats.def = 999;
    const r = calculateDamage(
      attacker, defender, makeMove({ type: 'normal', power: 1 }), NO_CRIT_MIN_ROLL,
    );

    expect(r.damage).toBeGreaterThanOrEqual(1);
  });
});
