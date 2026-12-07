import { getEffectiveness } from '../type-chart';

describe('getEffectiveness', () => {
  it('renvoie 1 pour un matchup neutre', () => {
    expect(getEffectiveness('normal', ['normal'])).toBe(1);
  });

  it('renvoie 2 pour un super efficace simple', () => {
    expect(getEffectiveness('fire', ['grass'])).toBe(2);
  });

  it('renvoie 0.5 pour une résistance', () => {
    expect(getEffectiveness('fire', ['water'])).toBe(0.5);
  });

  it('renvoie 0 pour une immunité', () => {
    expect(getEffectiveness('electric', ['ground'])).toBe(0);
    expect(getEffectiveness('normal', ['ghost'])).toBe(0);
    expect(getEffectiveness('dragon', ['fairy'])).toBe(0);
  });

  it('multiplie les deux types du défenseur (x4)', () => {
    expect(getEffectiveness('electric', ['water', 'flying'])).toBe(4);
    expect(getEffectiveness('water', ['fire', 'ground'])).toBe(4);
  });

  it('multiplie les deux types du défenseur (x0.25)', () => {
    expect(getEffectiveness('fire', ['water', 'rock'])).toBe(0.25);
  });

  it("l'immunité l'emporte sur un super efficace", () => {
    // Électrik contre Sol/Vol : 0 x 2 = 0
    expect(getEffectiveness('electric', ['ground', 'flying'])).toBe(0);
  });

  it('un type sans entrée dans la table vaut 1', () => {
    expect(getEffectiveness('psychic', ['normal'])).toBe(1);
  });
});
