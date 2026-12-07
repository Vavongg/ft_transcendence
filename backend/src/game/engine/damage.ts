// damage.ts
// Calcul des dégâts d'une attaque. Fonction pure : aucun état modifié.
// Le générateur aléatoire est injectable pour pouvoir tester de façon déterministe.

import { getEffectiveness } from './type-chart';
import { Rng } from './rng';
import { BattlePokemon, DamageResult, Move } from './types';

const CRIT_CHANCE = 1 / 24;
const CRIT_MULTIPLIER = 1.5;
const STAB_MULTIPLIER = 1.5;
const BURN_MULTIPLIER = 0.5;

export function calculateDamage(
  attacker: BattlePokemon,
  defender: BattlePokemon,
  move: Move,
  rng: Rng = Math.random,
): DamageResult {
  const noDamage: DamageResult = {
    damage: 0,
    effectiveness: 1,
    critical: false,
    stab: false,
  };

  // Les attaques de statut n'infligent pas de dégâts directs.
  if (move.category === 'status' || move.power === null) {
    return noDamage;
  }

  const effectiveness = getEffectiveness(move.type, defender.species.types);
  if (effectiveness === 0) {
    return { ...noDamage, effectiveness: 0 };
  }

  const isPhysical = move.category === 'physical';
  const atk = isPhysical ? attacker.stats.atk : attacker.stats.spa;
  const def = isPhysical ? defender.stats.def : defender.stats.spd;

  // Formule de base (divisions entières, comme dans les jeux)
  const levelFactor = Math.floor((2 * attacker.level) / 5) + 2;
  const base = Math.floor(Math.floor((levelFactor * move.power * atk) / def) / 50) + 2;

  // Tirages aléatoires : toujours dans le même ordre (critique, puis variance)
  const critical = rng() < CRIT_CHANCE;
  const randomFactor = (85 + Math.floor(rng() * 16)) / 100; // 0.85 à 1.00

  const stab = attacker.species.types.includes(move.type);

  let damage = base;
  if (critical) damage *= CRIT_MULTIPLIER;
  damage *= randomFactor;
  if (stab) damage *= STAB_MULTIPLIER;
  damage *= effectiveness;
  if (attacker.status === 'brn' && isPhysical) damage *= BURN_MULTIPLIER;

  // Une attaque qui n'est pas sans effet inflige au moins 1 PV.
  damage = Math.max(1, Math.floor(damage));

  return { damage, effectiveness, critical, stab };
}
