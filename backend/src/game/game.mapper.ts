// game.mapper.ts
// Convertit les lignes de la base (schémas Prisma Pokemon et Move) vers les types du moteur.
// Fonctions pures, sans Prisma ni NestJS : testables sans base de données.
//
// Le moteur ne gère pas encore toutes les attaques. Les attaques non gérées sont
// IGNORÉES à l'import, pour qu'un joueur ne tombe jamais sur une attaque qui ne fait rien
// ou qui se comporte mal. Voir `mapMoveRow` et `UNSUPPORTED_MOVES`.

import { TYPE_CHART } from './engine/type-chart';
import type { SpeciesEntry } from './engine/team-generator';
import type {
  Move,
  MoveCategory,
  MoveEffect,
  PokemonType,
  Species,
  StatusCondition,
} from './engine/types';

// Forme des lignes renvoyées par Prisma (voir game.prisma-adapters.ts).
// Les noms de champs suivent les schémas, y compris `accurancy` (faute de frappe du schéma).
export interface MoveRow {
  id: number;
  name: string;
  accurancy: number | null;
  pp: number | null;
  priority: number | null;
  power: number | null;
  drain: number | null;
  healing: number | null;
  ailmentChance: number | null;
  minHits: number | null;
  maxHits: number | null;
  minTurns: number | null;
  maxTurns: number | null;
  damageClass: { name: string }[];
  ailments: { name: string }[];
  type: { name: string }[];
}

export interface PokemonRow {
  id: number;
  name: string;
  is_default: boolean;
  hp: number;
  atk: number;
  def: number;
  spAtk: number;
  spDef: number;
  speed: number;
  type: { name: string }[];
  sprite: { front_default: string | null; back_default: string | null } | null;
  moves: { id: number }[]; // attaques que ce Pokémon peut apprendre
}

const VALID_TYPES = new Set<string>(Object.keys(TYPE_CHART));
const isPokemonType = (value: string | undefined): value is PokemonType =>
  value !== undefined && VALID_TYPES.has(value);

const CATEGORIES = new Set<string>(['physical', 'special', 'status']);

// Statuts du moteur <-> noms PokéAPI (la confusion n'est pas gérée)
const STATUS_BY_AILMENT: Record<string, StatusCondition> = {
  paralysis: 'par',
  burn: 'brn',
  poison: 'psn',
  sleep: 'slp',
  freeze: 'frz',
};

// Attaques exclues même si leurs champs semblent gérables : elles ont un comportement
// que le moteur n'implémente pas (deux tours, recharge, auto-KO, dépend de l'adversaire,
// soin spécial). À raccourcir au fur et à mesure que le moteur progresse.
export const UNSUPPORTED_MOVES = new Set<string>([
  'struggle',
  // deux tours ou recharge
  'solar-beam', 'solar-blade', 'razor-wind', 'sky-attack', 'skull-bash', 'fly', 'dig',
  'dive', 'bounce', 'phantom-force', 'shadow-force', 'freeze-shock', 'ice-burn',
  'geomancy', 'meteor-beam', 'electro-shot', 'sky-drop', 'hyper-beam', 'giga-impact',
  'blast-burn', 'hydro-cannon', 'frenzy-plant', 'rock-wrecker', 'roar-of-time',
  'prismatic-laser', 'eternabeam', 'focus-punch',
  // auto-KO
  'explosion', 'self-destruct', 'misty-explosion', 'final-gambit', 'memento',
  'healing-wish', 'lunar-dance', 'mind-blown',
  // dépend de l'adversaire ou de l'historique
  'counter', 'mirror-coat', 'metal-burst', 'bide', 'fake-out', 'first-impression',
  'last-resort', 'belch', 'dream-eater', 'snore', 'sucker-punch', 'thunderclap',
  'upper-hand', 'synchronoise', 'poltergeist',
  // soins spéciaux (retardé, sur la cible, avec effet de bord)
  'rest', 'wish', 'heal-pulse', 'floral-healing', 'life-dew', 'pollen-puff',
  'jungle-healing', 'lunar-blessing', 'purify',
]);

/** "thunder-wave" -> "Thunder Wave" */
export function prettyName(slug: string): string {
  return slug
    .split('-')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Convertit une attaque, ou renvoie null si le moteur ne sait pas la jouer :
 *  - attaque offensive : puissance > 0, un seul coup, un seul tour, ni drain ni recul ;
 *  - attaque de statut : uniquement un soin (`healing`) ou un statut majeur
 *    (paralysie, brûlure, poison, sommeil, gel). Pas de boosts de stats, de pièges...
 */
export function mapMoveRow(row: MoveRow): Move | null {
  const typeName = row.type[0]?.name;
  const category = row.damageClass[0]?.name;
  if (!isPokemonType(typeName) || !category || !CATEGORIES.has(category)) return null;
  if (!row.pp || row.pp <= 0 || UNSUPPORTED_MOVES.has(row.name)) return null;

  const status = STATUS_BY_AILMENT[row.ailments[0]?.name ?? ''];
  const move: Move = {
    id: row.name,
    name: prettyName(row.name),
    type: typeName,
    category: category as MoveCategory,
    power: null,
    accuracy: row.accurancy ?? null, // null = ne rate jamais
    priority: row.priority ?? 0,
    pp: row.pp,
  };

  if (category === 'status') {
    const healing = row.healing ?? 0;
    const effects: MoveEffect[] = [];
    if (healing > 0) effects.push({ type: 'heal', fraction: Math.min(1, healing / 100) });
    // Pour une attaque de statut pure, PokéAPI met ailment_chance à 0 : le statut est certain.
    if (status) move.inflictsStatus = { status, chance: 100 };
    if (effects.length > 0) move.effects = effects;
    return effects.length > 0 || status ? move : null;
  }

  const power = row.power ?? 0;
  const multiHit = (row.maxHits ?? 1) > 1 || (row.minHits ?? 1) > 1;
  const multiTurn = (row.minTurns ?? 0) > 0 || (row.maxTurns ?? 0) > 0;
  if (power <= 0 || (row.drain ?? 0) !== 0 || multiHit || multiTurn) return null;

  move.power = power;
  const chance = row.ailmentChance ?? 0;
  if (status && chance > 0) move.inflictsStatus = { status, chance: Math.min(100, chance) };
  return move;
}

/** Convertit un Pokémon, ou renvoie null s'il n'a pas de type valide ou pas de stats. */
export function mapSpeciesRow(row: PokemonRow): Species | null {
  const types = row.type.map((t) => t.name).filter(isPokemonType).slice(0, 2);
  const stats = [row.hp, row.atk, row.def, row.spAtk, row.spDef, row.speed];
  if (types.length === 0 || stats.some((s) => !(s > 0))) return null;

  const species: Species = {
    id: row.id,
    name: prettyName(row.name),
    types,
    baseStats: {
      hp: row.hp,
      atk: row.atk,
      def: row.def,
      spa: row.spAtk,
      spd: row.spDef,
      spe: row.speed,
    },
  };
  if (row.sprite) {
    species.sprites = { front: row.sprite.front_default, back: row.sprite.back_default };
  }
  return species;
}

export interface Catalog {
  entries: SpeciesEntry[]; // espèces jouables + leurs attaques gérées
  movePool: Move[];        // toutes les attaques gérées (liste de secours)
}

/** Construit le catalogue du jeu : formes par défaut uniquement, attaques gérées uniquement. */
export function buildCatalog(pokemonRows: PokemonRow[], moveRows: MoveRow[]): Catalog {
  const movesById = new Map<number, Move>();
  for (const row of moveRows) {
    const move = mapMoveRow(row);
    if (move) movesById.set(row.id, move);
  }

  const entries: SpeciesEntry[] = [];
  for (const row of pokemonRows) {
    if (!row.is_default) continue;
    const species = mapSpeciesRow(row);
    if (!species) continue;
    const movePool = row.moves
      .map((m) => movesById.get(m.id))
      .filter((m): m is Move => m !== undefined);
    entries.push({ species, movePool });
  }
  return { entries, movePool: [...movesById.values()] };
}
