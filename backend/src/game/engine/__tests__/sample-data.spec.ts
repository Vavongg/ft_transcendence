import { MOVES, SPECIES } from '../sample-data';
import { TYPE_CHART } from '../type-chart';

const VALID_TYPES = Object.keys(TYPE_CHART);

describe('sample-data : espèces', () => {
  it('a des ids et des noms uniques', () => {
    expect(new Set(SPECIES.map((s) => s.id)).size).toBe(SPECIES.length);
    expect(new Set(SPECIES.map((s) => s.name)).size).toBe(SPECIES.length);
  });

  it('a 1 ou 2 types valides par espèce', () => {
    for (const s of SPECIES) {
      expect(s.types.length).toBeGreaterThanOrEqual(1);
      expect(s.types.length).toBeLessThanOrEqual(2);
      for (const t of s.types) expect(VALID_TYPES).toContain(t);
    }
  });

  it('a des stats de base strictement positives', () => {
    for (const s of SPECIES) {
      for (const value of Object.values(s.baseStats)) {
        expect(value).toBeGreaterThan(0);
      }
    }
  });

  it('contient des légendaires (tirage sans filtre)', () => {
    const names = SPECIES.map((s) => s.name);
    expect(names).toContain('Mewtwo');
    expect(names).toContain('Arceus');
  });
});

describe('sample-data : attaques', () => {
  it('a des ids uniques', () => {
    expect(new Set(MOVES.map((m) => m.id)).size).toBe(MOVES.length);
  });

  it('a une puissance pour les attaques offensives et un effet pour les attaques de statut', () => {
    for (const m of MOVES) {
      if (m.category === 'status') {
        expect(m.power).toBeNull();
        expect(Boolean(m.effects?.length || m.inflictsStatus)).toBe(true);
      } else {
        expect(m.power as number).toBeGreaterThan(0);
      }
    }
  });

  it('contient des soins et des statuts purs', () => {
    expect(MOVES.some((m) => m.effects?.some((e) => e.type === 'heal'))).toBe(true);
    expect(MOVES.some((m) => m.category === 'status' && m.inflictsStatus)).toBe(true);
  });

  it('a des types, précisions, PP et priorités cohérents', () => {
    for (const m of MOVES) {
      expect(VALID_TYPES).toContain(m.type);
      if (m.accuracy !== null) {
        expect(m.accuracy).toBeGreaterThan(0);
        expect(m.accuracy).toBeLessThanOrEqual(100);
      }
      expect(m.pp).toBeGreaterThan(0);
      expect(m.priority).toBeGreaterThanOrEqual(0);
    }
  });

  it('a des chances de statut entre 1 et 100', () => {
    for (const m of MOVES) {
      if (m.inflictsStatus) {
        expect(m.inflictsStatus.chance).toBeGreaterThanOrEqual(1);
        expect(m.inflictsStatus.chance).toBeLessThanOrEqual(100);
      }
    }
  });

  it('contient au moins une attaque prioritaire', () => {
    expect(MOVES.some((m) => m.priority > 0)).toBe(true);
  });
});
