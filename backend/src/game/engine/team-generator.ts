// team-generator.ts
// Génération d'équipe 100 % aléatoire : espèces et attaques tirées au hasard,
// sans filtre ni équilibrage (légendaires inclus). Exécuté côté serveur, à la
// création du combat, ce qui empêche toute triche sur la composition d'équipe.

import { Rng } from './rng';
import { createBattlePokemon } from './stats';
import { BattlePokemon, Move, Species } from './types';

export interface TeamOptions {
  size?: number;   // nombre de Pokémon (défaut 6)
  level?: number;  // niveau de tous les Pokémon (défaut 50)
}

/**
 * Tire `count` éléments distincts au hasard (mélange partiel de Fisher-Yates).
 * Ne modifie pas le tableau d'origine.
 */
export function sampleWithoutReplacement<T>(
  items: readonly T[],
  count: number,
  rng: Rng,
): T[] {
  if (count > items.length) {
    throw new Error(`Impossible de tirer ${count} éléments parmi ${items.length}`);
  }
  const pool = [...items];
  for (let i = 0; i < count; i++) {
    const j = i + Math.floor(rng() * (pool.length - i));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, count);
}

export function generateRandomTeam(
  speciesList: readonly Species[],
  movePool: readonly Move[],
  rng: Rng = Math.random,
  options: TeamOptions = {},
): BattlePokemon[] {
  const size = options.size ?? 6;
  const level = options.level ?? 50;

  return sampleWithoutReplacement(speciesList, size, rng).map((species) => {
    const moves = sampleWithoutReplacement(movePool, 4, rng);
    return createBattlePokemon(species, level, moves);
  });
}

// Une espèce et les attaques qu'elle peut apprendre (celles que le moteur sait gérer)
export interface SpeciesEntry {
  species: Species;
  movePool: readonly Move[];
}

/**
 * Comme generateRandomTeam, mais chaque Pokémon tire ses 4 attaques dans SA liste
 * (un Pikachu n'aura pas Hydrocanon). S'il en a moins de 4, on complète avec
 * `fallbackMoves` ; sans aucune attaque connue, les 4 viennent de cette liste.
 */
export function generateRandomTeamFromEntries(
  entries: readonly SpeciesEntry[],
  fallbackMoves: readonly Move[],
  rng: Rng = Math.random,
  options: TeamOptions = {},
): BattlePokemon[] {
  const size = options.size ?? 6;
  const level = options.level ?? 50;

  return sampleWithoutReplacement(entries, size, rng).map(({ species, movePool }) => {
    const own = sampleWithoutReplacement(movePool, Math.min(4, movePool.length), rng);
    let moves = own;
    if (own.length < 4) {
      const known = new Set(movePool.map((m) => m.id));
      const extraPool = fallbackMoves.filter((m) => !known.has(m.id));
      const extra = sampleWithoutReplacement(
        extraPool,
        Math.min(4 - own.length, extraPool.length),
        rng,
      );
      moves = [...own, ...extra];
    }
    return createBattlePokemon(species, level, moves);
  });
}
