import { createSeededRng } from '../rng';
import { generateRandomTeamFromEntries, SpeciesEntry } from '../team-generator';
import { Move, Species } from '../types';
import { makeMove } from './helpers';

const species = (id: number): Species => ({
  id,
  name: `Mon${id}`,
  types: ['water'],
  baseStats: { hp: 100, atk: 100, def: 100, spa: 100, spd: 100, spe: 100 },
});
const moves = (prefix: string, n: number): Move[] =>
  Array.from({ length: n }, (_, i) => makeMove({ id: `${prefix}${i}` }));

describe('generateRandomTeamFromEntries', () => {
  const fallback = moves('fb', 10);

  it("tire les attaques dans la liste propre à chaque espèce", () => {
    const entries: SpeciesEntry[] = Array.from({ length: 8 }, (_, i) => ({
      species: species(i + 1),
      movePool: moves(`own${i + 1}-`, 6),
    }));

    for (let seed = 0; seed < 30; seed++) {
      const team = generateRandomTeamFromEntries(entries, fallback, createSeededRng(seed));
      expect(team).toHaveLength(6);
      for (const p of team) {
        expect(p.moves).toHaveLength(4);
        for (const m of p.moves) expect(m.move.id).toContain(`own${p.species.id}-`);
      }
    }
  });

  it('complète avec la liste de secours quand il y a moins de 4 attaques', () => {
    const entries: SpeciesEntry[] = [{ species: species(1), movePool: moves('own', 2) }];
    const [p] = generateRandomTeamFromEntries(entries, fallback, createSeededRng(1), { size: 1 });

    const ids = p.moves.map((m) => m.move.id);
    expect(ids).toHaveLength(4);
    expect(new Set(ids).size).toBe(4);
    expect(ids.filter((id) => id.startsWith('own'))).toHaveLength(2);
    expect(ids.filter((id) => id.startsWith('fb'))).toHaveLength(2);
  });

  it("donne 4 attaques de secours à une espèce sans aucune attaque connue", () => {
    const entries: SpeciesEntry[] = [{ species: species(1), movePool: [] }];
    const [p] = generateRandomTeamFromEntries(entries, fallback, createSeededRng(1), { size: 1 });
    expect(p.moves).toHaveLength(4);
    expect(p.moves.every((m) => m.move.id.startsWith('fb'))).toBe(true);
  });

  it("ne dépasse pas ce qui existe et ne crée pas de doublon", () => {
    const shared = moves('x', 1);
    const entries: SpeciesEntry[] = [{ species: species(1), movePool: shared }];
    const [p] = generateRandomTeamFromEntries(entries, shared, createSeededRng(1), { size: 1 });
    expect(p.moves.map((m) => m.move.id)).toEqual(['x0']);
  });

  it('respecte size et level, tire des espèces distinctes et est reproductible', () => {
    const entries: SpeciesEntry[] = Array.from({ length: 12 }, (_, i) => ({
      species: species(i + 1),
      movePool: moves('m', 8),
    }));
    const a = generateRandomTeamFromEntries(entries, fallback, createSeededRng(9), { size: 4, level: 80 });
    const b = generateRandomTeamFromEntries(entries, fallback, createSeededRng(9), { size: 4, level: 80 });

    expect(a).toHaveLength(4);
    expect(new Set(a.map((p) => p.species.id)).size).toBe(4);
    expect(a.every((p) => p.level === 80)).toBe(true);
    expect(a).toEqual(b);
  });

  it("échoue s'il y a moins d'espèces que la taille demandée", () => {
    const entries: SpeciesEntry[] = [{ species: species(1), movePool: moves('m', 4) }];
    expect(() => generateRandomTeamFromEntries(entries, fallback, createSeededRng(1))).toThrow();
  });
});
