// rng.ts
// Générateur aléatoire injectable. En production on passe Math.random,
// en test on passe un générateur seedé pour obtenir des résultats reproductibles.

export type Rng = () => number; // renvoie un nombre dans [0, 1[

// mulberry32 : petit PRNG déterministe. Même seed => même suite de nombres.
export function createSeededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
