// engine/types.ts
// Types du moteur de combat. Aucun import NestJS : TypeScript pur.

export type PokemonType =
  | 'normal' | 'fire' | 'water' | 'electric' | 'grass' | 'ice'
  | 'fighting' | 'poison' | 'ground' | 'flying' | 'psychic' | 'bug'
  | 'rock' | 'ghost' | 'dragon' | 'dark' | 'steel' | 'fairy';

export type StatName = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
export type Stats = Record<StatName, number>;

// brn = brûlure, psn = poison, par = paralysie, slp = sommeil, frz = gel
export type StatusCondition = 'brn' | 'psn' | 'par' | 'slp' | 'frz';

export type MoveCategory = 'physical' | 'special' | 'status';

// ---------- Données statiques (viennent de la base / PokéAPI) ----------

// Effets d'une attaque (point d'extension : ajouter un cas ici et dans applyEffect de turn.ts)
export type MoveEffect =
  | { type: 'heal'; fraction: number }; // rend une fraction des PV max au lanceur (0.5 = 50 %)

export interface Move {
  id: string;                    // ex: 'flamethrower'
  name: string;
  type: PokemonType;
  category: MoveCategory;
  power: number | null;          // null pour les attaques de statut
  accuracy: number | null;       // 1-100, null = ne rate jamais
  priority: number;              // 0 par défaut, +1 pour Vive-Attaque...
  pp: number;
  inflictsStatus?: { status: StatusCondition; chance: number }; // chance: 1-100
  effects?: MoveEffect[];
}

export interface Species {
  id: number;                    // numéro du Pokédex
  name: string;
  types: PokemonType[];          // 1 ou 2 types
  baseStats: Stats;
  sprites?: { front: string | null; back: string | null }; // URLs d'images (affichage seulement)
}

// ---------- État d'un combat (en mémoire côté serveur) ----------

export interface BattleMove {
  move: Move;
  currentPp: number;
}

export interface BattlePokemon {
  species: Species;
  level: number;
  stats: Stats;                  // stats finales calculées (hp = maxHp)
  currentHp: number;
  status: StatusCondition | null;
  sleepTurnsLeft: number;        // utilisé seulement si status === 'slp'
  moves: BattleMove[];           // 4 maximum
}

export interface Side {
  playerId: string;
  team: BattlePokemon[];         // 6 maximum
  activeIndex: number;           // index du Pokémon au combat
}

// ---------- Actions envoyées par les joueurs ----------

export type Action =
  | { type: 'move'; moveIndex: number }   // -1 = Struggle (uniquement s'il ne reste aucun PP)
  | { type: 'switch'; targetIndex: number };

// waiting_actions : on attend l'action des deux joueurs
// waiting_switch  : un Pokémon est KO, son joueur doit en choisir un autre
// finished        : combat terminé (voir winnerId)
export type BattlePhase = 'waiting_actions' | 'waiting_switch' | 'finished';

export interface BattleState {
  id: string;
  turn: number;
  phase: BattlePhase;
  sides: [Side, Side];
  pendingActions: [Action | null, Action | null]; // choix reçus ce tour
  switchRequired: [boolean, boolean];             // phase waiting_switch : qui doit remplacer
  winnerId: string | null;                        // null tant que le combat dure, ou en cas d'égalité
}

// ---------- Journal d'événements (renvoyé au front pour l'animation) ----------

export type BattleEvent =
  | { type: 'turn_start'; turn: number }
  | { type: 'move_used'; side: 0 | 1; moveId: string }
  | { type: 'move_missed'; side: 0 | 1 }
  | {
      type: 'damage';
      side: 0 | 1;               // côté qui subit les dégâts
      amount: number;
      remainingHp: number;
      effectiveness: number;     // 0, 0.25, 0.5, 1, 2, 4
      critical: boolean;
    }
  | { type: 'move_failed'; side: 0 | 1 }          // l'attaque n'a eu aucun effet (soin à PV pleins...)
  | { type: 'status_applied'; side: 0 | 1; status: StatusCondition }
  | { type: 'status_cured'; side: 0 | 1; status: StatusCondition } // réveil, dégel
  | { type: 'heal'; side: 0 | 1; amount: number; remainingHp: number }
  | { type: 'status_damage'; side: 0 | 1; status: StatusCondition; amount: number }
  | { type: 'cant_move'; side: 0 | 1; reason: 'slp' | 'frz' | 'par' }
  | { type: 'switch'; side: 0 | 1; toIndex: number }
  | { type: 'faint'; side: 0 | 1 }
  | { type: 'battle_end'; winnerId: string | null }; // null = égalité

export interface TurnResult {
  state: BattleState;
  events: BattleEvent[];
}

// ---------- Calcul de dégâts ----------

export interface DamageResult {
  damage: number;
  effectiveness: number;
  critical: boolean;
  stab: boolean;
}
