// elo.ts
// Calcul du classement ELO. Fonctions pures, sans dépendance : testables sans base de données.
// Le gagnant gagne exactement ce que le perdant perd (somme nulle), sauf si le perdant est déjà à 0.

export const ELO_START = 1000; // doit rester identique à la valeur par défaut de User.elo (user.prisma)
export const ELO_K = 32;       // sensibilité : points échangés au maximum par combat

// Probabilité (0..1) que le joueur A batte le joueur B
export function expectedScore(eloA: number, eloB: number): number {
  return 1 / (1 + Math.pow(10, (eloB - eloA) / 400));
}

export interface EloChange {
  winnerBefore: number;
  loserBefore: number;
  winnerAfter: number;
  loserAfter: number;
  delta: number; // points gagnés par le vainqueur (toujours >= 1)
}

export function computeElo(winnerElo: number, loserElo: number, k: number = ELO_K): EloChange {
  const expected = expectedScore(winnerElo, loserElo);
  const delta = Math.max(1, Math.round(k * (1 - expected)));
  const loserAfter = Math.max(0, loserElo - delta);
  return {
    winnerBefore: winnerElo,
    loserBefore: loserElo,
    winnerAfter: winnerElo + delta,
    loserAfter,
    delta,
  };
}
