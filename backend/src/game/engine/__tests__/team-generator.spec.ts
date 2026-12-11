import { createSeededRng } from '../rng';
import { MOVES, SPECIES } from '../sample-data';
import { generateRandomTeam, sampleWithoutReplacement } from '../team-generator';

describe('sampleWithoutReplacement', () => {
  it('tire des éléments distincts', () => {
    const result = sampleWithoutReplacement([1, 2, 3, 4, 5, 6, 7, 8], 5, createSeededRng(1));
    expect(result).toHaveLength(5);
    expect(new Set(result).size).toBe(5);
  });

  it("ne modifie pas le tableau d'origine", () => {
    const items = [1, 2, 3, 4, 5];
    sampleWithoutReplacement(items, 3, createSeededRng(1));
    expect(items).toEqual([1, 2, 3, 4, 5]);
  });

  it('peut tirer tous les éléments', () => {
    const result = sampleWithoutReplacement([1, 2, 3], 3, createSeededRng(7));
    expect([...result].sort()).toEqual([1, 2, 3]);
  });

  it('échoue si on demande plus que disponible', () => {
    expect(() => sampleWithoutReplacement([1, 2], 3, createSeededRng(1))).toThrow();
  });

  it('reste dans les bornes même si rng renvoie presque 1', () => {
    const result = sampleWithoutReplacement([1, 2, 3, 4], 4, () => 0.9999999);
    expect([...result].sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('generateRandomTeam', () => {
  it('génère 6 Pokémon distincts de niveau 50 par défaut', () => {
    const team = generateRandomTeam(SPECIES, MOVES, createSeededRng(42));

    expect(team).toHaveLength(6);
    expect(new Set(team.map((p) => p.species.id)).size).toBe(6);
    for (const p of team) expect(p.level).toBe(50);
  });

  it('donne 4 attaques distinctes par Pokémon, avec tous les PP', () => {
    const team = generateRandomTeam(SPECIES, MOVES, createSeededRng(42));

    for (const p of team) {
      expect(p.moves).toHaveLength(4);
      expect(new Set(p.moves.map((m) => m.move.id)).size).toBe(4);
      for (const m of p.moves) expect(m.currentPp).toBe(m.move.pp);
    }
  });

  it('crée des Pokémon en pleine forme et sans statut', () => {
    const team = generateRandomTeam(SPECIES, MOVES, createSeededRng(42));

    for (const p of team) {
      expect(p.currentHp).toBe(p.stats.hp);
      expect(p.status).toBeNull();
    }
  });

  it('est reproductible avec la même seed', () => {
    const a = generateRandomTeam(SPECIES, MOVES, createSeededRng(123));
    const b = generateRandomTeam(SPECIES, MOVES, createSeededRng(123));

    expect(a).toEqual(b);
  });

  it('donne des équipes différentes avec des seeds différentes', () => {
    const a = generateRandomTeam(SPECIES, MOVES, createSeededRng(1));
    const b = generateRandomTeam(SPECIES, MOVES, createSeededRng(2));

    expect(a.map((p) => p.species.id)).not.toEqual(b.map((p) => p.species.id));
  });

  it('respecte les options size et level', () => {
    const team = generateRandomTeam(SPECIES, MOVES, createSeededRng(5), { size: 3, level: 100 });

    expect(team).toHaveLength(3);
    for (const p of team) expect(p.level).toBe(100);
  });

  it('ne filtre pas les légendaires : Mewtwo peut sortir', () => {
    let seen = false;
    for (let seed = 0; seed < 300 && !seen; seed++) {
      const team = generateRandomTeam(SPECIES, MOVES, createSeededRng(seed));
      seen = team.some((p) => p.species.name === 'Mewtwo');
    }
    expect(seen).toBe(true);
  });

  it('couvre toutes les espèces sur beaucoup de tirages (tirage uniforme)', () => {
    const seen = new Set<number>();
    for (let seed = 0; seed < 500; seed++) {
      for (const p of generateRandomTeam(SPECIES, MOVES, createSeededRng(seed))) {
        seen.add(p.species.id);
      }
    }
    expect(seen.size).toBe(SPECIES.length);
  });

  it("échoue s'il y a moins d'espèces que la taille demandée", () => {
    expect(() => generateRandomTeam(SPECIES.slice(0, 3), MOVES, createSeededRng(1))).toThrow();
  });
});
