import { computeElo, ELO_K, expectedScore } from './elo';

describe('elo', () => {
  it('deux joueurs égaux : probabilité 50 % et K/2 points échangés', () => {
    expect(expectedScore(1000, 1000)).toBeCloseTo(0.5, 10);
    const c = computeElo(1000, 1000);
    expect(c.delta).toBe(ELO_K / 2);
    expect(c.winnerAfter).toBe(1016);
    expect(c.loserAfter).toBe(984);
  });

  it('battre un adversaire plus fort rapporte plus', () => {
    const upset = computeElo(1000, 1400);
    const expected = computeElo(1400, 1000);
    expect(upset.delta).toBeGreaterThan(ELO_K / 2);
    expect(expected.delta).toBeLessThan(ELO_K / 2);
    expect(upset.delta).toBeGreaterThan(expected.delta);
  });

  it('somme nulle : ce que le gagnant gagne, le perdant le perd', () => {
    for (const [w, l] of [[1000, 1000], [800, 1500], [2000, 1200], [1234, 1111]]) {
      const c = computeElo(w, l);
      expect(c.winnerAfter - w).toBe(l - c.loserAfter);
    }
  });

  it('le vainqueur gagne toujours au moins 1 point, même très favori', () => {
    expect(computeElo(3000, 500).delta).toBe(1);
  });

  it('le classement du perdant ne descend jamais sous 0', () => {
    const c = computeElo(10, 10); // 16 points échangés, mais le perdant n'en a que 10
    expect(c.delta).toBe(16);
    expect(c.loserAfter).toBe(0);
    expect(c.winnerAfter).toBe(26);
  });

  it('la probabilité est symétrique : p(A) + p(B) = 1', () => {
    expect(expectedScore(900, 1300) + expectedScore(1300, 900)).toBeCloseTo(1, 10);
  });
});
