import { calcHp, calcStat, createBattlePokemon } from '../stats';
import { Move, Species } from '../types';

describe('stats', () => {
  it('calcule les PV (base 100, niveau 50) = 175', () => {
    // floor(231 * 50 / 100) = 115, + 50 + 10
    expect(calcHp(100, 50)).toBe(175);
  });

  it('calcule une stat hors PV (base 100, niveau 50) = 120', () => {
    // floor(231 * 50 / 100) = 115, + 5
    expect(calcStat(100, 50)).toBe(120);
  });

  it('crée un Pokémon de combat avec PV pleins, sans statut, 4 attaques max', () => {
    const species: Species = {
      id: 1,
      name: 'Testmon',
      types: ['normal'],
      baseStats: { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
    };
    const move: Move = {
      id: 'tackle', name: 'Tackle', type: 'normal', category: 'physical',
      power: 40, accuracy: 100, priority: 0, pp: 35,
    };
    const p = createBattlePokemon(species, 50, [move, move, move, move, move]);

    expect(p.currentHp).toBe(p.stats.hp);
    expect(p.stats.hp).toBe(175);
    expect(p.status).toBeNull();
    expect(p.moves).toHaveLength(4);
    expect(p.moves[0].currentPp).toBe(35);
  });
});
