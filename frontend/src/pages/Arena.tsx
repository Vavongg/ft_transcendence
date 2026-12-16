import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from '../context/auth';

type StatusCondition = 'brn' | 'psn' | 'par' | 'slp' | 'frz';

type PokemonType =
  | 'normal' | 'fire' | 'water' | 'electric' | 'grass' | 'ice'
  | 'fighting' | 'poison' | 'ground' | 'flying' | 'psychic' | 'bug'
  | 'rock' | 'ghost' | 'dragon' | 'dark' | 'steel' | 'fairy';

type MoveCategory = 'physical' | 'special' | 'status';

type MoveOption =
{
  id: string;
  name: string;
  type: PokemonType;
  category: MoveCategory;
  power: number | null;
  accuracy: number | null;
  priority: number;
  pp: number;
  currentPp: number;
};

type PokemonFighter =
{
  speciesId: number;
  name: string;
  types: PokemonType[];
  level: number;
  currentHp: number;
  maxHp: number;
  status: StatusCondition | null;
  fainted: boolean;
  sprites:
  {
    front: string | null;
    back: string | null;
  } | null;
  moves?: MoveOption[];
};

type SideView =
{
  playerId: string;
  activeIndex: number;
  team: PokemonFighter[];
};

type BattlePhase = 'waiting_actions' | 'waiting_switch' | 'finished';

type PlayerView =
{
  battleId: string;
  turn: number;
  phase: BattlePhase;
  you: 0 | 1;
  yourSide: SideView;
  opponentSide: SideView;
  youMustAct: boolean;
  youHaveActed: boolean;
  winnerId: string | null;
  turnDeadline?: number;
};

type BattleEvent =
  | { type: 'turn_start'; turn: number }
  | { type: 'move_used'; side: 0 | 1; moveId: string }
  | { type: 'move_missed'; side: 0 | 1 }
  | { type: 'damage'; side: 0 | 1; amount: number; remainingHp: number; effectiveness: number; critical: boolean }
  | { type: 'move_failed'; side: 0 | 1 }
  | { type: 'status_applied'; side: 0 | 1; status: StatusCondition }
  | { type: 'status_cured'; side: 0 | 1; status: StatusCondition }
  | { type: 'heal'; side: 0 | 1; amount: number; remainingHp: number }
  | { type: 'status_damage'; side: 0 | 1; status: StatusCondition; amount: number }
  | { type: 'cant_move'; side: 0 | 1; reason: 'slp' | 'frz' | 'par' }
  | { type: 'switch'; side: 0 | 1; toIndex: number }
  | { type: 'faint'; side: 0 | 1 }
  | { type: 'battle_end'; winnerId: string | null };

type SpriteAnimKind = 'lunge' | 'hit' | 'heal' | 'status' | 'switch';

type ActiveAnim =
{
  target: 'player' | 'opponent';
  kind: SpriteAnimKind;
  moveType?: PokemonType;
};

type SoundKind =
  | 'attack'
  | 'hit'
  | 'super_effective'
  | 'not_very_effective'
  | 'heal'
  | 'switch'
  | 'faint'
  | 'victory'
  | 'defeat';

const OPPONENT_STORAGE_KEY = 'arena_opponent_name';
const TURN_DEADLINE_STORAGE_KEY = 'arena_turn_deadline';

const STATUS_BADGES: Record<StatusCondition, { label: string; fullName: string; className: string }> =
{
  brn: { label: 'BRÛ', fullName: 'Brûlé', className: 'bg-red-600 text-white' },
  psn: { label: 'PSN', fullName: 'Empoisonné', className: 'bg-purple-600 text-white' },
  par: { label: 'PAR', fullName: 'Paralysé', className: 'bg-amber-400 text-slate-950' },
  slp: { label: 'SOM', fullName: 'Endormi', className: 'bg-slate-500 text-white' },
  frz: { label: 'GEL', fullName: 'Gelé', className: 'bg-cyan-300 text-slate-950' },
};

const TYPE_STYLES: Record<PokemonType, { label: string; badge: string; aura: string }> =
{
  normal:   { label: 'Normal',   badge: 'bg-stone-500 text-white',      aura: 'drop-shadow-[0_0_16px_rgba(168,162,158,0.95)]' },
  fire:     { label: 'Feu',      badge: 'bg-orange-600 text-white',     aura: 'drop-shadow-[0_0_18px_rgba(249,115,22,0.95)]' },
  water:    { label: 'Eau',      badge: 'bg-sky-600 text-white',        aura: 'drop-shadow-[0_0_18px_rgba(14,165,233,0.95)]' },
  electric: { label: 'Électrik', badge: 'bg-amber-400 text-slate-950',  aura: 'drop-shadow-[0_0_18px_rgba(250,204,21,0.95)]' },
  grass:    { label: 'Plante',   badge: 'bg-emerald-600 text-white',    aura: 'drop-shadow-[0_0_18px_rgba(16,185,129,0.95)]' },
  ice:      { label: 'Glace',    badge: 'bg-cyan-400 text-slate-950',   aura: 'drop-shadow-[0_0_18px_rgba(34,211,238,0.95)]' },
  fighting: { label: 'Combat',   badge: 'bg-red-700 text-white',        aura: 'drop-shadow-[0_0_18px_rgba(239,68,68,0.95)]' },
  poison:   { label: 'Poison',   badge: 'bg-purple-600 text-white',     aura: 'drop-shadow-[0_0_18px_rgba(168,85,247,0.95)]' },
  ground:   { label: 'Sol',      badge: 'bg-amber-700 text-white',      aura: 'drop-shadow-[0_0_18px_rgba(217,119,6,0.95)]' },
  flying:   { label: 'Vol',      badge: 'bg-indigo-500 text-white',     aura: 'drop-shadow-[0_0_18px_rgba(129,140,248,0.95)]' },
  psychic:  { label: 'Psy',      badge: 'bg-pink-600 text-white',       aura: 'drop-shadow-[0_0_18px_rgba(236,72,153,0.95)]' },
  bug:      { label: 'Insecte',  badge: 'bg-lime-600 text-slate-950',   aura: 'drop-shadow-[0_0_18px_rgba(132,204,22,0.95)]' },
  rock:     { label: 'Roche',    badge: 'bg-yellow-700 text-white',     aura: 'drop-shadow-[0_0_18px_rgba(202,138,4,0.95)]' },
  ghost:    { label: 'Spectre',  badge: 'bg-violet-700 text-white',     aura: 'drop-shadow-[0_0_18px_rgba(139,92,246,0.95)]' },
  dragon:   { label: 'Dragon',   badge: 'bg-indigo-700 text-white',     aura: 'drop-shadow-[0_0_18px_rgba(99,102,241,0.95)]' },
  dark:     { label: 'Ténèbres', badge: 'bg-neutral-700 text-white',    aura: 'drop-shadow-[0_0_18px_rgba(115,115,115,0.95)]' },
  steel:    { label: 'Acier',    badge: 'bg-slate-500 text-white',      aura: 'drop-shadow-[0_0_18px_rgba(148,163,184,0.95)]' },
  fairy:    { label: 'Fée',      badge: 'bg-pink-400 text-slate-950',   aura: 'drop-shadow-[0_0_18px_rgba(244,114,182,0.95)]' },
};

const TYPE_CHART: Partial<Record<PokemonType, Partial<Record<PokemonType, number>>>> =
{
  normal:   { rock: 0.5, steel: 0.5, ghost: 0 },
  fire:     { fire: 0.5, water: 0.5, grass: 2, ice: 2, bug: 2, rock: 0.5, dragon: 0.5, steel: 2 },
  water:    { fire: 2, water: 0.5, grass: 0.5, ground: 2, rock: 2, dragon: 0.5 },
  electric: { water: 2, electric: 0.5, grass: 0.5, ground: 0, flying: 2, dragon: 0.5 },
  grass:    { fire: 0.5, water: 2, grass: 0.5, poison: 0.5, ground: 2, flying: 0.5, bug: 0.5, rock: 2, dragon: 0.5, steel: 0.5 },
  ice:      { fire: 0.5, water: 0.5, grass: 2, ice: 0.5, ground: 2, flying: 2, dragon: 2, steel: 0.5 },
  fighting: { normal: 2, ice: 2, poison: 0.5, flying: 0.5, psychic: 0.5, bug: 0.5, rock: 2, ghost: 0, dark: 2, steel: 2, fairy: 0.5 },
  poison:   { grass: 2, poison: 0.5, ground: 0.5, rock: 0.5, ghost: 0.5, steel: 0, fairy: 2 },
  ground:   { fire: 2, electric: 2, grass: 0.5, poison: 2, flying: 0, bug: 0.5, rock: 2, steel: 2 },
  flying:   { electric: 0.5, grass: 2, fighting: 2, bug: 2, rock: 0.5, steel: 0.5 },
  psychic:  { fighting: 2, poison: 2, psychic: 0.5, dark: 0, steel: 0.5 },
  bug:      { fire: 0.5, grass: 2, fighting: 0.5, poison: 0.5, flying: 0.5, psychic: 2, ghost: 0.5, dark: 2, steel: 0.5, fairy: 0.5 },
  rock:     { fire: 2, ice: 2, fighting: 0.5, ground: 0.5, flying: 2, bug: 2, steel: 0.5 },
  ghost:    { normal: 0, psychic: 2, ghost: 2, dark: 0.5 },
  dragon:   { dragon: 2, steel: 0.5, fairy: 0 },
  dark:     { fighting: 0.5, psychic: 2, ghost: 2, dark: 0.5, fairy: 0.5 },
  steel:    { fire: 0.5, water: 0.5, electric: 0.5, ice: 2, rock: 2, steel: 0.5, fairy: 2 },
  fairy:    { fire: 0.5, fighting: 2, poison: 0.5, dragon: 2, dark: 2, steel: 0.5 },
};

const CATEGORY_LABELS: Record<MoveCategory, string> =
{
  physical: 'Physique',
  special: 'Spéciale',
  status: 'Statut',
};

const END_REASON_LABELS: Record<string, string> =
{
  ko: 'par K.O.',
  forfeit: 'par abandon',
  timeout: 'par temps écoulé',
  disconnect: 'par déconnexion de l’adversaire',
};

function getSavedOpponentName(): string
{
  try
  {
    return window.sessionStorage.getItem(OPPONENT_STORAGE_KEY) || 'Adversaire';
  }
  catch
  {
    return 'Adversaire';
  }
}

function saveOpponentName(name: string | null): void
{
  try
  {
    if (name)
      window.sessionStorage.setItem(OPPONENT_STORAGE_KEY, name);
    else
      window.sessionStorage.removeItem(OPPONENT_STORAGE_KEY);
  }
  catch
  {
    return;
  }
}

function getOrCreateTurnDeadline(stepId: string, timeoutMs: number): number
{
  try
  {
    const raw = window.sessionStorage.getItem(TURN_DEADLINE_STORAGE_KEY);
    if (raw)
    {
      const parsed = JSON.parse(raw) as { stepId?: string; deadline?: number };
      if (parsed.stepId === stepId && typeof parsed.deadline === 'number')
        return parsed.deadline;
    }
    const deadline = Date.now() + timeoutMs;
    window.sessionStorage.setItem(TURN_DEADLINE_STORAGE_KEY, JSON.stringify({ stepId, deadline }));
    return deadline;
  }
  catch
  {
    return Date.now() + timeoutMs;
  }
}

function clearTurnDeadline(): void
{
  try
  {
    window.sessionStorage.removeItem(TURN_DEADLINE_STORAGE_KEY);
  }
  catch
  {
    return;
  }
}

function getEffectiveness(moveType: PokemonType, defenderTypes: PokemonType[]): number
{
  let multiplier = 1;
  for (const defType of defenderTypes)
  {
    multiplier *= TYPE_CHART[moveType]?.[defType] ?? 1;
  }
  return multiplier;
}

function getEffectivenessBadge(multiplier: number): { label: string; className: string } | null
{
  if (multiplier === 0)
    return { label: 'Immunisé', className: 'bg-slate-700 text-slate-200' };
  if (multiplier >= 4)
    return { label: 'x4', className: 'bg-emerald-500 text-slate-950' };
  if (multiplier === 2)
    return { label: 'x2', className: 'bg-emerald-500/25 text-emerald-300' };
  if (multiplier <= 0.25)
    return { label: 'x0.25', className: 'bg-red-500/25 text-red-300' };
  if (multiplier < 1)
    return { label: 'x0.5', className: 'bg-amber-500/25 text-amber-300' };
  return null;
}

function resolveSprite(mon: PokemonFighter, side: 'front' | 'back'): string
{
  const fromServer = mon.sprites?.[side];
  if (fromServer)
    return fromServer;
  return side === 'back'
    ? `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/back/${mon.speciesId}.png`
    : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${mon.speciesId}.png`;
}

function sleep(ms: number): Promise<void>
{
  return new Promise((resolve) =>
  {
    window.setTimeout(resolve, ms);
  });
}

function applySingleEventToView(view: PlayerView, ev: BattleEvent): PlayerView
{
  const updateTeam = (sideView: SideView, fn: (team: PokemonFighter[]) => PokemonFighter[]): SideView =>
  {
    return {
      ...sideView,
      team: fn(sideView.team),
    };
  };

  const targetIsYou = (side: 0 | 1) => side === view.you;

  switch (ev.type)
  {
    case 'damage':
    {
      const applyDmg = (s: SideView): SideView =>
      {
        return updateTeam(s, (team) =>
          team.map((mon, idx) =>
            idx === s.activeIndex
              ? { ...mon, currentHp: Math.max(0, ev.remainingHp), fainted: ev.remainingHp <= 0 }
              : mon,
          ),
        );
      };
      return targetIsYou(ev.side)
        ? { ...view, yourSide: applyDmg(view.yourSide) }
        : { ...view, opponentSide: applyDmg(view.opponentSide) };
    }
    case 'heal':
    {
      const applyHeal = (s: SideView): SideView =>
      {
        return updateTeam(s, (team) =>
          team.map((mon, idx) =>
            idx === s.activeIndex
              ? { ...mon, currentHp: Math.min(mon.maxHp, ev.remainingHp) }
              : mon,
          ),
        );
      };
      return targetIsYou(ev.side)
        ? { ...view, yourSide: applyHeal(view.yourSide) }
        : { ...view, opponentSide: applyHeal(view.opponentSide) };
    }
    case 'status_damage':
    {
      const applyStatusDmg = (s: SideView): SideView =>
      {
        return updateTeam(s, (team) =>
          team.map((mon, idx) =>
          {
            if (idx !== s.activeIndex)
              return mon;
            const nextHp = Math.max(0, mon.currentHp - ev.amount);
            return { ...mon, currentHp: nextHp, fainted: nextHp <= 0 };
          }),
        );
      };
      return targetIsYou(ev.side)
        ? { ...view, yourSide: applyStatusDmg(view.yourSide) }
        : { ...view, opponentSide: applyStatusDmg(view.opponentSide) };
    }
    case 'status_applied':
    {
      const applyStatus = (s: SideView): SideView =>
      {
        return updateTeam(s, (team) =>
          team.map((mon, idx) => (idx === s.activeIndex ? { ...mon, status: ev.status } : mon)),
        );
      };
      return targetIsYou(ev.side)
        ? { ...view, yourSide: applyStatus(view.yourSide) }
        : { ...view, opponentSide: applyStatus(view.opponentSide) };
    }
    case 'status_cured':
    {
      const cureStatus = (s: SideView): SideView =>
      {
        return updateTeam(s, (team) =>
          team.map((mon, idx) => (idx === s.activeIndex ? { ...mon, status: null } : mon)),
        );
      };
      return targetIsYou(ev.side)
        ? { ...view, yourSide: cureStatus(view.yourSide) }
        : { ...view, opponentSide: cureStatus(view.opponentSide) };
    }
    case 'switch':
    {
      return targetIsYou(ev.side)
        ? { ...view, yourSide: { ...view.yourSide, activeIndex: ev.toIndex } }
        : { ...view, opponentSide: { ...view.opponentSide, activeIndex: ev.toIndex } };
    }
    case 'faint':
    {
      const markFaint = (s: SideView): SideView =>
      {
        return updateTeam(s, (team) =>
          team.map((mon, idx) =>
            idx === s.activeIndex ? { ...mon, currentHp: 0, fainted: true } : mon,
          ),
        );
      };
      return targetIsYou(ev.side)
        ? { ...view, yourSide: markFaint(view.yourSide) }
        : { ...view, opponentSide: markFaint(view.opponentSide) };
    }
    default:
      return view;
  }
}

function formatSingleEvent(ev: BattleEvent, view: PlayerView, opponentName: string): string
{
  const sideLabel = (side: 0 | 1) =>
  {
    const isYou = side === view.you;
    const s = isYou ? view.yourSide : view.opponentSide;
    const mon = s.team[s.activeIndex]?.name ?? 'Pokémon';
    return isYou ? mon : `${mon} (${opponentName})`;
  };

  switch (ev.type)
  {
    case 'turn_start':
      return `--- Tour ${ev.turn} ---`;
    case 'move_used':
      return `${sideLabel(ev.side)} utilise ${ev.moveId.replace(/-/g, ' ')} !`;
    case 'move_missed':
      return `${sideLabel(ev.side)} rate son attaque !`;
    case 'damage':
    {
      const extras: string[] = [];
      if (ev.critical)
        extras.push('Coup critique !');
      if (ev.effectiveness >= 2)
        extras.push("C'est super efficace !");
      else if (ev.effectiveness > 0 && ev.effectiveness < 1)
        extras.push("Ce n'est pas très efficace...");
      else if (ev.effectiveness === 0)
        extras.push('Aucun effet...');
      return `${sideLabel(ev.side)} perd ${ev.amount} PV.${extras.length ? ` ${extras.join(' ')}` : ''}`;
    }
    case 'move_failed':
      return 'Mais cela échoue !';
    case 'status_applied':
      return `${sideLabel(ev.side)} est maintenant ${STATUS_BADGES[ev.status].fullName.toLowerCase()} !`;
    case 'status_cured':
      return `${sideLabel(ev.side)} n'est plus ${STATUS_BADGES[ev.status].fullName.toLowerCase()}.`;
    case 'heal':
      return `${sideLabel(ev.side)} récupère ${ev.amount} PV.`;
    case 'status_damage':
      return `${sideLabel(ev.side)} souffre de son statut (-${ev.amount} PV).`;
    case 'cant_move':
      return `${sideLabel(ev.side)} ne peut pas agir (${STATUS_BADGES[ev.reason].fullName.toLowerCase()}) !`;
    case 'switch':
    {
      const isYou = ev.side === view.you;
      const target = (isYou ? view.yourSide : view.opponentSide).team[ev.toIndex]?.name ?? 'un Pokémon';
      return isYou ? `Tu envoies ${target} !` : `${opponentName} envoie ${target} !`;
    }
    case 'faint':
      return `${sideLabel(ev.side)} est K.O. !`;
    case 'battle_end':
      return ev.winnerId === null ? 'Combat terminé sur une égalité !' : 'Fin du combat !';
  }
}

const DEMO_OPPONENT_TEAM: PokemonFighter[] =
[
  { speciesId: 9, name: 'Blastoise', types: ['water'], level: 50, currentHp: 154, maxHp: 154, status: null, fainted: false, sprites: null },
  { speciesId: 143, name: 'Snorlax', types: ['normal'], level: 50, currentHp: 235, maxHp: 235, status: null, fainted: false, sprites: null },
  { speciesId: 94, name: 'Gengar', types: ['ghost', 'poison'], level: 50, currentHp: 135, maxHp: 135, status: null, fainted: false, sprites: null },
];

const DEMO_PLAYER_TEAM: PokemonFighter[] =
[
  {
    speciesId: 6,
    name: 'Charizard',
    types: ['fire', 'flying'],
    level: 50,
    currentHp: 153,
    maxHp: 153,
    status: null,
    fainted: false,
    sprites: null,
    moves:
    [
      { id: 'flamethrower', name: 'Flamethrower', type: 'fire', category: 'special', power: 90, accuracy: 100, priority: 0, pp: 15, currentPp: 15 },
      { id: 'air-slash', name: 'Air Slash', type: 'flying', category: 'special', power: 75, accuracy: 95, priority: 0, pp: 15, currentPp: 15 },
      { id: 'dragon-claw', name: 'Dragon Claw', type: 'dragon', category: 'physical', power: 80, accuracy: 100, priority: 0, pp: 15, currentPp: 15 },
      { id: 'roost', name: 'Roost', type: 'flying', category: 'status', power: null, accuracy: null, priority: 0, pp: 5, currentPp: 5 },
    ],
  },
  {
    speciesId: 25,
    name: 'Pikachu',
    types: ['electric'],
    level: 50,
    currentHp: 110,
    maxHp: 110,
    status: null,
    fainted: false,
    sprites: null,
    moves:
    [
      { id: 'thunderbolt', name: 'Thunderbolt', type: 'electric', category: 'special', power: 90, accuracy: 100, priority: 0, pp: 15, currentPp: 15 },
      { id: 'quick-attack', name: 'Quick Attack', type: 'normal', category: 'physical', power: 40, accuracy: 100, priority: 1, pp: 30, currentPp: 30 },
      { id: 'iron-head', name: 'Iron Head', type: 'steel', category: 'physical', power: 80, accuracy: 100, priority: 0, pp: 15, currentPp: 15 },
      { id: 'thunder-wave', name: 'Thunder Wave', type: 'electric', category: 'status', power: null, accuracy: 90, priority: 0, pp: 20, currentPp: 20 },
    ],
  },
];

function getHpBarColor(percent: number): string
{
  if (percent > 50)
    return 'bg-emerald-500';
  if (percent > 20)
    return 'bg-amber-400';
  return 'bg-red-500';
}

function getSpriteAnimationClasses(
  anim: ActiveAnim | null,
  side: 'player' | 'opponent',
  fainted: boolean,
): string
{
  const classes: string[] = [];

  if (fainted)
    classes.push('translate-y-4 opacity-20 grayscale');

  if (anim && anim.target === side)
  {
    if (anim.kind === 'lunge')
      classes.push(side === 'player' ? 'translate-x-5 -translate-y-2 scale-105' : '-translate-x-5 translate-y-2 scale-105');
    else if (anim.kind === 'hit')
    {
      classes.push(side === 'player' ? '-translate-x-3 brightness-150 saturate-200' : 'translate-x-3 brightness-150 saturate-200');
      if (anim.moveType)
        classes.push(TYPE_STYLES[anim.moveType].aura);
    }
    else if (anim.kind === 'heal')
      classes.push('brightness-125 drop-shadow-[0_0_16px_rgba(52,211,153,0.95)]');
    else if (anim.kind === 'status')
      classes.push('brightness-125 drop-shadow-[0_0_16px_rgba(192,132,252,0.95)]');
    else if (anim.kind === 'switch')
      classes.push('scale-75 opacity-40');
  }

  return classes.join(' ');
}

function TeamStatusDots({ team, label }: { team: PokemonFighter[]; label: string })
{
  return (
    <div className="flex items-center gap-1" aria-label={label}>
      {team.map((mon, idx) =>
      {
        let dotColor = 'bg-emerald-400';
        if (mon.fainted || mon.currentHp <= 0)
          dotColor = 'bg-slate-600';
        else if (mon.status)
          dotColor = 'bg-amber-400';

        const typeNames = mon.types.map((t) => TYPE_STYLES[t].label).join('/');
        const stateText = mon.fainted || mon.currentHp <= 0
          ? 'K.O.'
          : `${mon.currentHp}/${mon.maxHp} PV${mon.status ? ` [${STATUS_BADGES[mon.status].label}]` : ''}`;

        return (
          <span
            key={`${mon.speciesId}-${idx}`}
            title={`${mon.name} (${typeNames}) — ${stateText}`}
            className={`h-2.5 w-2.5 rounded-full border border-black/40 ${dotColor}`}
          />
        );
      })}
    </div>
  );
}

function FighterHud({ fighter }: { fighter: PokemonFighter })
{
  const hpPercent = Math.max(0, Math.min(100, Math.round((fighter.currentHp / fighter.maxHp) * 100)));
  const statusInfo = fighter.status ? STATUS_BADGES[fighter.status] : null;

  return (
    <div className="w-56 rounded-xl border border-white/15 bg-slate-950/85 p-3 shadow-lg sm:w-60">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="font-bold text-white">{fighter.name}</span>
          {statusInfo && (
            <span
              title={statusInfo.fullName}
              aria-label={`Statut : ${statusInfo.fullName}`}
              className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold tracking-wide ${statusInfo.className}`}
            >
              {statusInfo.label}
            </span>
          )}
        </div>
        <span className="text-xs font-medium text-slate-300">Nv.{fighter.level}</span>
      </div>

      <div className="mt-1.5 flex gap-1">
        {fighter.types.map((t) => (
          <span key={t} className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${TYPE_STYLES[t].badge}`}>
            {TYPE_STYLES[t].label}
          </span>
        ))}
      </div>

      <div
        role="progressbar"
        aria-label={`Points de vie de ${fighter.name}`}
        aria-valuenow={fighter.currentHp}
        aria-valuemin={0}
        aria-valuemax={fighter.maxHp}
        className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-slate-800 p-0.5"
      >
        <div
          style={{ width: `${hpPercent}%` }}
          className={`h-full rounded-full transition-all duration-300 ${getHpBarColor(hpPercent)}`}
        />
      </div>

      <p className="mt-1.5 text-right font-mono text-xs text-slate-300">
        {fighter.currentHp} / {fighter.maxHp} PV
      </p>
    </div>
  );
}

export default function Arena()
{
  const { user } = useAuth();
  const navigate = useNavigate();
  const socketRef = useRef<Socket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const logContainerRef = useRef<HTMLDivElement>(null);
  const logAtBottomRef = useRef(true);
  const playbackIdRef = useRef<number>(0);

  const [liveView, setLiveView] = useState<PlayerView | null>(null);
  const [opponentName, setOpponentName] = useState<string>(getSavedOpponentName);
  const [isSocketConnected, setIsSocketConnected] = useState<boolean>(true);
  const [inQueue, setInQueue] = useState<boolean>(false);
  const [battleLog, setBattleLog] = useState<string[]>(['En attente de combat (Mode Démo actif).']);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [confirmForfeit, setConfirmForfeit] = useState<boolean>(false);
  const [submittedKey, setSubmittedKey] = useState<string | null>(null);
  const [turnTimeoutMs, setTurnTimeoutMs] = useState<number>(60000);
  const [secondsLeft, setSecondsLeft] = useState<number>(60);
  const [endReason, setEndReason] = useState<string | null>(null);
  const [opponentDisconnectedSec, setOpponentDisconnectedSec] = useState<number | null>(null);
  const [isAnimating, setIsAnimating] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [activeAnim, setActiveAnim] = useState<ActiveAnim | null>(null);

  const [demoTeam, setDemoTeam] = useState<PokemonFighter[]>(DEMO_PLAYER_TEAM);
  const [demoActiveIdx, setDemoActiveIdx] = useState<number>(0);
  const [demoOppHp, setDemoOppHp] = useState<number>(154);

  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;

  const opponentNameRef = useRef<string>(opponentName);
  opponentNameRef.current = opponentName;

  const liveViewRef = useRef<PlayerView | null>(liveView);
  liveViewRef.current = liveView;

  const playSound = (kind: SoundKind) =>
  {
    if (isMutedRef.current)
      return;

    try
    {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx)
        return;

      if (!audioCtxRef.current)
        audioCtxRef.current = new AudioCtx();

      const ctx = audioCtxRef.current;
      if (ctx.state === 'suspended')
        void ctx.resume();

      const now = ctx.currentTime;
      const tone = (freq: number, endFreq: number, duration: number, type: OscillatorType, delay = 0) =>
      {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, now + delay);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + delay + duration);
        gain.gain.setValueAtTime(0.08, now + delay);
        gain.gain.exponentialRampToValueAtTime(0.001, now + delay + duration);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + delay);
        osc.stop(now + delay + duration);
      };

      switch (kind)
      {
        case 'attack':
          tone(340, 620, 0.14, 'triangle');
          break;
        case 'hit':
          tone(180, 65, 0.18, 'square');
          break;
        case 'super_effective':
          tone(220, 75, 0.14, 'square');
          tone(587, 880, 0.2, 'triangle', 0.1);
          break;
        case 'not_very_effective':
          tone(120, 55, 0.2, 'sine');
          break;
        case 'heal':
          tone(440, 554, 0.14, 'sine', 0);
          tone(554, 659, 0.18, 'sine', 0.12);
          break;
        case 'switch':
          tone(320, 520, 0.12, 'sine', 0);
          tone(520, 420, 0.12, 'sine', 0.1);
          break;
        case 'faint':
          tone(300, 75, 0.42, 'sawtooth');
          break;
        case 'victory':
          tone(523, 523, 0.14, 'triangle', 0);
          tone(659, 659, 0.14, 'triangle', 0.15);
          tone(784, 1046, 0.3, 'triangle', 0.3);
          break;
        case 'defeat':
          tone(392, 349, 0.2, 'sine', 0);
          tone(330, 246, 0.35, 'sine', 0.22);
          break;
      }
    }
    catch
    {
      return;
    }
  };

  const triggerSpriteAnim = (
    target: 'player' | 'opponent',
    kind: SpriteAnimKind,
    durationMs = 420,
    moveType?: PokemonType,
  ) =>
  {
    setActiveAnim({ target, kind, moveType });
    window.setTimeout(() =>
    {
      setActiveAnim((prev) => (prev?.target === target && prev?.kind === kind ? null : prev));
    }, durationMs);
  };

  useEffect(() =>
  {
    const journal = logContainerRef.current;
    if (journal && logAtBottomRef.current)
      journal.scrollTop = journal.scrollHeight;
  }, [battleLog]);

  useEffect(() =>
  {
    const socket = io('/game', { withCredentials: true });
    socketRef.current = socket;

    socket.on('connect', () =>
    {
      setIsSocketConnected(true);
      socket.emit('game:resync');
    });

    socket.on('disconnect', () =>
    {
      setIsSocketConnected(false);
    });

    socket.on('game:queue:waiting', () =>
    {
      setInQueue(true);
      setErrorMsg('');
      setBattleLog((prev) => [...prev, 'Recherche d’un adversaire en cours...']);
    });

    socket.on(
      'game:matched',
      (payload: { opponent: { username: string }; turnTimeoutMs?: number; state: PlayerView }) =>
      {
        playbackIdRef.current += 1;
        clearTurnDeadline();
        setIsAnimating(false);
        setInQueue(false);
        setErrorMsg('');
        setSubmittedKey(null);
        setEndReason(null);
        setOpponentDisconnectedSec(null);
        if (payload.turnTimeoutMs)
          setTurnTimeoutMs(payload.turnTimeoutMs);
        saveOpponentName(payload.opponent.username);
        setOpponentName(payload.opponent.username);
        setLiveView(payload.state);
        setBattleLog([`Combat trouvé contre ${payload.opponent.username} !`]);
      },
    );

    socket.on('game:state', (payload: { state: PlayerView }) =>
    {
      playbackIdRef.current += 1;
      setIsAnimating(false);
      setInQueue(false);
      setLiveView(payload.state);
    });

    socket.on('game:update', (payload: { events: BattleEvent[]; state: PlayerView }) =>
    {
      const runId = playbackIdRef.current + 1;
      playbackIdRef.current = runId;

      const playSequence = async () =>
      {
        setIsAnimating(true);
        let workingView = liveViewRef.current ?? payload.state;
        let lastMoveType: PokemonType | undefined;

        for (const ev of payload.events)
        {
          if (playbackIdRef.current !== runId)
            return;

          const line = formatSingleEvent(ev, workingView, opponentNameRef.current);
          setBattleLog((prev) => [...prev, line]);

          if (ev.type === 'move_used')
          {
            const actorSide = ev.side === workingView.you ? workingView.yourSide : workingView.opponentSide;
            const actorMon = actorSide.team[actorSide.activeIndex];
            const usedMove = actorMon?.moves?.find((m) => m.id === ev.moveId);
            lastMoveType = usedMove?.type;
            triggerSpriteAnim(ev.side === workingView.you ? 'player' : 'opponent', 'lunge', 360, lastMoveType);
            playSound('attack');
            await sleep(460);
            continue;
          }

          if (ev.type === 'damage')
          {
            triggerSpriteAnim(ev.side === workingView.you ? 'player' : 'opponent', 'hit', 420, lastMoveType);
            if (ev.effectiveness >= 2)
              playSound('super_effective');
            else if (ev.effectiveness > 0 && ev.effectiveness < 1)
              playSound('not_very_effective');
            else
              playSound('hit');
          }
          else if (ev.type === 'heal')
          {
            triggerSpriteAnim(ev.side === workingView.you ? 'player' : 'opponent', 'heal', 420);
            playSound('heal');
          }
          else if (ev.type === 'status_applied' || ev.type === 'status_damage')
          {
            triggerSpriteAnim(ev.side === workingView.you ? 'player' : 'opponent', 'status', 420);
            playSound('hit');
          }
          else if (ev.type === 'switch')
          {
            triggerSpriteAnim(ev.side === workingView.you ? 'player' : 'opponent', 'switch', 320);
            playSound('switch');
          }
          else if (ev.type === 'faint')
          {
            playSound('faint');
          }

          workingView = applySingleEventToView(workingView, ev);
          setLiveView(workingView);

          const delay = ev.type === 'turn_start' ? 220 : ev.type === 'battle_end' ? 100 : 520;
          await sleep(delay);
        }

        if (playbackIdRef.current === runId)
        {
          setLiveView(payload.state);
          setIsAnimating(false);
        }
      };

      void playSequence();
    });

    socket.on('game:opponent', (payload: { status: 'disconnected' | 'reconnected'; graceMs?: number }) =>
    {
      if (payload.status === 'disconnected')
      {
        const sec = Math.round((payload.graceMs ?? 60000) / 1000);
        setOpponentDisconnectedSec(sec);
        setBattleLog((prev) => [...prev, `Adversaire déconnecté (forfait automatique dans ${sec}s)...`]);
      }
      else
      {
        setOpponentDisconnectedSec(null);
        setBattleLog((prev) => [...prev, 'Adversaire reconnecté !']);
      }
    });

    socket.on('game:ended', (payload: { winnerId: number | null; reason: string }) =>
    {
      setOpponentDisconnectedSec(null);
      setEndReason(payload.reason);
      saveOpponentName(null);
      clearTurnDeadline();
      const reasonText = END_REASON_LABELS[payload.reason] ?? payload.reason;
      const isWinner = payload.winnerId !== null && payload.winnerId === user?.id;
      playSound(isWinner ? 'victory' : 'defeat');
      const label =
        payload.winnerId === null
          ? 'Match nul !'
          : isWinner
            ? `Victoire ${reasonText} !`
            : `Défaite ${reasonText}.`;
      setBattleLog((prev) => [...prev, label]);
    });

    socket.on('game:error', (err: { code: string; message: string }) =>
    {
      if (err.code === 'NOT_IN_BATTLE')
        return;
      setErrorMsg(err.message);
    });

    return () =>
    {
      playbackIdRef.current += 1;
      socket.disconnect();
      socketRef.current = null;
    };
  }, [user?.id]);

  const isLive = liveView !== null;
  const battleId = isLive ? liveView.battleId : null;
  const currentTurn = isLive ? liveView.turn : 1;
  const phase: BattlePhase = isLive ? liveView.phase : 'waiting_actions';
  const serverTurnDeadline = isLive ? liveView.turnDeadline : undefined;
  const currentStepKey = isLive ? `${liveView.turn}-${liveView.phase}` : null;
  const mustSwitch = isLive && phase === 'waiting_switch' && liveView.youMustAct;
  const waitingOpponent =
    isLive && phase !== 'finished' && (liveView.youHaveActed || submittedKey === currentStepKey);

  useEffect(() =>
  {
    if (!isLive || !battleId || phase === 'finished')
      return;

    const stepId = `${battleId}:${currentTurn}:${phase}`;
    const deadline =
      typeof serverTurnDeadline === 'number'
        ? serverTurnDeadline
        : getOrCreateTurnDeadline(stepId, turnTimeoutMs);

    const updateRemaining = () =>
    {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setSecondsLeft(left);
    };

    updateRemaining();
    const interval = window.setInterval(updateRemaining, 250);

    return () =>
    {
      window.clearInterval(interval);
    };
  }, [isLive, battleId, currentTurn, phase, turnTimeoutMs, serverTurnDeadline]);

  const playerTeam = isLive ? liveView.yourSide.team : demoTeam;
  const playerActiveIdx = isLive ? liveView.yourSide.activeIndex : demoActiveIdx;
  const activePlayer = playerTeam[playerActiveIdx];

  const opponentTeam: PokemonFighter[] = isLive
    ? liveView.opponentSide.team
    : [{ ...DEMO_OPPONENT_TEAM[0], currentHp: demoOppHp, fainted: demoOppHp <= 0 }, ...DEMO_OPPONENT_TEAM.slice(1)];
  const activeOpponent = isLive ? opponentTeam[liveView.opponentSide.activeIndex] : opponentTeam[0];

  const moves = activePlayer?.moves ?? [];
  const allOutOfPp = moves.length > 0 && moves.every((m) => m.currentPp <= 0);

  const handleSelectMove = (moveIndex: number) =>
  {
    setConfirmForfeit(false);
    setErrorMsg('');

    if (isLive && currentStepKey)
    {
      socketRef.current?.emit('game:action', { type: 'move', moveIndex }, (res?: { ok: boolean }) =>
      {
        if (res?.ok)
          setSubmittedKey(currentStepKey);
      });
      return;
    }

    const chosen = moveIndex === -1
      ? { name: 'Struggle', power: 50, type: 'normal' as PokemonType }
      : moves[moveIndex];
    if (!chosen)
      return;
    if (moveIndex >= 0)
    {
      setDemoTeam((prev) =>
        prev.map((mon, idx) =>
          idx === demoActiveIdx && mon.moves
            ? {
                ...mon,
                moves: mon.moves.map((m, mIdx) =>
                  mIdx === moveIndex ? { ...m, currentPp: Math.max(0, m.currentPp - 1) } : m,
                ),
              }
            : mon,
        ),
      );
    }

    triggerSpriteAnim('player', 'lunge', 320, chosen.type);
    playSound('attack');

    const dmg = chosen.power ? Math.max(15, Math.floor(chosen.power * 0.45)) : 0;
    if (dmg > 0)
    {
      window.setTimeout(() =>
      {
        triggerSpriteAnim('opponent', 'hit', 420, chosen.type);
        playSound('hit');
        setDemoOppHp((hp) => Math.max(0, hp - dmg));
      }, 220);
      setBattleLog((prev) => [...prev, `[Démo] ${activePlayer.name} utilise ${chosen.name} (-${dmg} PV) !`]);
    }
    else
    {
      setBattleLog((prev) => [...prev, `[Démo] ${activePlayer.name} utilise ${chosen.name} !`]);
    }
  };

  const handleSwitchPokemon = (targetIndex: number) =>
  {
    setConfirmForfeit(false);
    setErrorMsg('');
    const target = playerTeam[targetIndex];
    if (!target || targetIndex === playerActiveIdx || target.fainted || target.currentHp <= 0)
      return;

    if (isLive && currentStepKey)
    {
      socketRef.current?.emit('game:action', { type: 'switch', targetIndex }, (res?: { ok: boolean }) =>
      {
        if (res?.ok)
          setSubmittedKey(currentStepKey);
      });
      return;
    }

    triggerSpriteAnim('player', 'switch', 300);
    playSound('switch');
    setDemoActiveIdx(targetIndex);
    setBattleLog((prev) => [...prev, `[Démo] Tu envoies ${target.name} !`]);
  };

  const handleForfeit = () =>
  {
    if (!confirmForfeit)
    {
      setConfirmForfeit(true);
      return;
    }
    setConfirmForfeit(false);
    if (isLive)
    {
      socketRef.current?.emit('game:forfeit');
    }
    else
    {
      setDemoOppHp(154);
      setDemoTeam(DEMO_PLAYER_TEAM);
      setDemoActiveIdx(0);
      setBattleLog(['Combat démo réinitialisé.']);
    }
  };

  const handleToggleDemoQueue = () =>
  {
    if (inQueue)
    {
      socketRef.current?.emit('game:queue:leave');
      setInQueue(false);
      setBattleLog((prev) => [...prev, 'File d’attente quittée.']);
    }
    else
    {
      socketRef.current?.emit('game:queue:join');
    }
  };

  const didWin = isLive && liveView.winnerId !== null && liveView.winnerId === String(user?.id);
  const isDraw = isLive && phase === 'finished' && liveView.winnerId === null;
  const endReasonText = endReason ? (END_REASON_LABELS[endReason] ?? '') : '';

  return (
    <div className="flex h-full flex-col gap-3 pb-4">
      <section
        aria-labelledby="arena-title"
        className="flex flex-1 flex-col justify-between gap-3 rounded-2xl border border-white/15 bg-slate-950/85 p-4 shadow-xl backdrop-blur-md"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 id="arena-title" className="text-lg font-bold text-white">
              Arène
            </h1>
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs font-semibold text-slate-200">
              Tour {currentTurn}
            </span>
            {isLive && phase !== 'finished' && (
              <span
                aria-label={`Temps restant : ${secondsLeft} secondes`}
                className={`rounded-full px-2.5 py-0.5 font-mono text-xs font-bold ${
                  secondsLeft <= 10
                    ? 'animate-pulse bg-red-600 text-white'
                    : secondsLeft <= 20
                      ? 'bg-amber-500/20 text-amber-300'
                      : 'bg-white/10 text-slate-200'
                }`}
              >
                {secondsLeft}s
              </span>
            )}
            <span
              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                isLive ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
              }`}
            >
              {isLive ? `VS ${opponentName}` : 'Mode Démo'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <div className="flex items-center gap-1.5">
                <span className="hidden font-semibold text-white sm:inline">{user?.username ?? 'Toi'} :</span>
                <TeamStatusDots team={playerTeam} label="Ton équipe" />
              </div>
              <span className="text-white/20">|</span>
              <div className="flex items-center gap-1.5">
                <span className="hidden font-semibold text-white sm:inline">{opponentName} :</span>
                <TeamStatusDots team={opponentTeam} label="Équipe adverse" />
              </div>
            </div>

            <button
              type="button"
              aria-pressed={!isMuted}
              onClick={() => setIsMuted((prev) => !prev)}
              className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition hover:bg-white/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400"
            >
              {isMuted ? 'Son coupé' : 'Son activé'}
            </button>

            {!isLive && (
              <button
                type="button"
                onClick={handleToggleDemoQueue}
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                {inQueue ? 'Annuler recherche...' : 'Match en ligne'}
              </button>
            )}

            <button
              type="button"
              onClick={handleForfeit}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400 ${
                confirmForfeit
                  ? 'bg-red-600 text-white hover:bg-red-500'
                  : 'border border-red-400/30 bg-red-950/50 text-red-200 hover:bg-red-900/60'
              }`}
            >
              {isLive ? (confirmForfeit ? 'Confirmer ?' : 'Abandonner') : 'Reset démo'}
            </button>
          </div>
        </div>

        {!isSocketConnected && (
          <div
            role="alert"
            className="rounded-xl border border-red-400/40 bg-red-950/70 px-3.5 py-2 text-xs font-semibold text-red-200"
          >
            Connexion au serveur interrompue — tentative de reconnexion en cours...
          </div>
        )}

        {opponentDisconnectedSec !== null && phase !== 'finished' && (
          <div
            role="status"
            className="rounded-xl border border-amber-400/40 bg-amber-500/15 px-3.5 py-2 text-xs font-semibold text-amber-200"
          >
            {opponentName} est déconnecté — victoire par forfait automatique dans {opponentDisconnectedSec}s s&apos;il ne revient pas.
          </div>
        )}

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-3 lg:grid-cols-3">
          <div className="relative flex flex-col justify-between rounded-xl border border-white/10 bg-gradient-to-b from-sky-900/40 to-emerald-950/60 p-4 lg:col-span-2">
            <div className="flex items-center justify-end gap-4">
              <FighterHud fighter={activeOpponent} />
              <div className="relative flex flex-col items-center">
                <img
                  src={resolveSprite(activeOpponent, 'front')}
                  alt={`${activeOpponent.name} adverse`}
                  className={`relative z-10 h-24 w-24 object-contain drop-shadow-lg transition-all duration-200 sm:h-28 sm:w-28 ${getSpriteAnimationClasses(
                    activeAnim,
                    'opponent',
                    activeOpponent.fainted,
                  )}`}
                  onError={(e) =>
                  {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/sprites/pokemonLogo.png';
                  }}
                />
                <div className="-mt-4 h-5 w-28 rounded-[100%] border border-white/10 bg-emerald-950/80 shadow-inner" />
              </div>
            </div>

            <div className="flex items-center justify-start gap-4">
              <div className="relative flex flex-col items-center">
                <img
                  src={resolveSprite(activePlayer, 'back')}
                  alt={`Ton ${activePlayer.name}`}
                  className={`relative z-10 h-28 w-28 object-contain drop-shadow-lg transition-all duration-200 sm:h-32 sm:w-32 ${getSpriteAnimationClasses(
                    activeAnim,
                    'player',
                    activePlayer.fainted,
                  )}`}
                  onError={(e) =>
                  {
                    e.currentTarget.onerror = null;
                    e.currentTarget.src = '/sprites/pokemonLogo.png';
                  }}
                />
                <div className="-mt-5 h-6 w-32 rounded-[100%] border border-white/10 bg-emerald-950/80 shadow-inner" />
              </div>
              <FighterHud fighter={activePlayer} />
            </div>
          </div>

          <div
            aria-label="Journal de combat"
            className="relative h-48 min-h-0 min-w-0 overflow-hidden rounded-xl border border-white/10 bg-slate-950/80 lg:h-auto"
          >
            <div className="absolute inset-0 flex min-h-0 flex-col p-3">
            <p className="mb-2 shrink-0 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Journal du combat
            </p>
            <div
              aria-live="polite"
              aria-atomic="false"
              ref={logContainerRef}
              onScroll={(event) =>
              {
                const journal = event.currentTarget;
                logAtBottomRef.current = journal.scrollHeight - journal.scrollTop - journal.clientHeight <= 8;
              }}
              className="min-h-0 flex-1 space-y-1.5 overflow-y-auto overflow-x-hidden overscroll-contain break-words pr-1 text-xs text-slate-200"
            >
              {battleLog.map((entry, idx) => (
                <p key={idx} className={entry.startsWith('---') ? 'pt-1 font-bold text-amber-300' : ''}>
                  {entry}
                </p>
              ))}
            </div>
            </div>
          </div>
        </div>

        <div className="space-y-2.5 rounded-xl border border-white/15 bg-slate-900/90 p-3.5">
          {errorMsg && <p className="text-xs font-semibold text-red-400">{errorMsg}</p>}

          {phase === 'finished' ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/30 bg-slate-950/90 p-4">
              <div>
                <p className="text-base font-bold text-white">
                  {isDraw
                    ? 'Égalité !'
                    : didWin
                      ? `Victoire ${endReasonText} !`
                      : `Défaite ${endReasonText} !`}
                </p>
                <p className="text-xs text-slate-300">Le résultat a été enregistré.</p>
              </div>
              <button
                type="button"
                onClick={() =>
                {
                  saveOpponentName(null);
                  clearTurnDeadline();
                  setLiveView(null);
                  setEndReason(null);
                  navigate('/');
                }}
                className="rounded-xl bg-amber-500 px-4 py-2 text-xs font-bold text-slate-950 transition hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Retour à l&apos;accueil
              </button>
            </div>
          ) : isAnimating ? (
            <p className="py-3 text-center text-sm font-semibold text-slate-200">
              Résolution du tour en cours...
            </p>
          ) : waitingOpponent ? (
            <p className="py-3 text-center text-sm font-semibold text-amber-300">
              Action enregistrée — En attente du choix de {opponentName}...
            </p>
          ) : mustSwitch ? (
            <p className="text-xs font-bold text-red-300">
              Ton Pokémon est K.O. ! Choisis un remplaçant dans ton équipe ci-dessous :
            </p>
          ) : allOutOfPp ? (
            <button
              type="button"
              onClick={() => handleSelectMove(-1)}
              className="w-full rounded-xl border border-red-400/40 bg-red-950/60 p-3 text-center text-sm font-bold text-white transition hover:bg-red-900/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-400"
            >
              Lutte (Struggle) — Plus aucun PP
            </button>
          ) : (
            <div role="group" aria-label="Attaques disponibles" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {moves.map((move, index) =>
              {
                const isDisabled = move.currentPp <= 0;
                const typeStyle = TYPE_STYLES[move.type];
                const effectiveness = activeOpponent ? getEffectiveness(move.type, activeOpponent.types) : 1;
                const effBadge = move.category !== 'status' ? getEffectivenessBadge(effectiveness) : null;

                return (
                  <button
                    key={move.id}
                    type="button"
                    disabled={isDisabled}
                    onClick={() => handleSelectMove(index)}
                    className={`flex flex-col justify-between gap-1 rounded-xl border p-2.5 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                      isDisabled
                        ? 'cursor-not-allowed border-white/10 bg-slate-950/40 opacity-45'
                        : 'border-white/15 bg-slate-950/80 hover:border-amber-400/60 hover:bg-slate-800/90'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{move.name}</span>
                      <div className="flex items-center gap-1.5">
                        {effBadge && (
                          <span className={`rounded px-1.5 py-0.5 text-[10px] font-extrabold ${effBadge.className}`}>
                            {effBadge.label}
                          </span>
                        )}
                        <span className={`rounded px-2 py-0.5 text-[10px] font-bold ${typeStyle.badge}`}>
                          {typeStyle.label}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-300">
                      <span>
                        {CATEGORY_LABELS[move.category]}
                        {move.power !== null ? ` • ${move.power}` : ''}
                        {' • Préc. '}
                        {move.accuracy !== null ? `${move.accuracy}%` : '∞'}
                        {move.priority !== 0 ? ` • ${move.priority > 0 ? `+${move.priority}` : move.priority} Prio` : ''}
                      </span>
                      <span className="font-mono font-semibold">
                        PP {move.currentPp}/{move.pp}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}

          {phase !== 'finished' && !waitingOpponent && !isAnimating && (
            <div className="border-t border-white/10 pt-2">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Équipe (Changer de Pokémon)
              </p>
              <div role="group" aria-label="Équipe Pokémon" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                {playerTeam.map((mon, idx) =>
                {
                  const isCurrent = idx === playerActiveIdx;
                  const isFainted = mon.fainted || mon.currentHp <= 0;
                  const isDisabled = isCurrent || isFainted;
                  const hpPct = Math.max(0, Math.min(100, Math.round((mon.currentHp / mon.maxHp) * 100)));
                  const typeNames = mon.types.map((t) => TYPE_STYLES[t].label).join('/');
                  const moveNames = mon.moves && mon.moves.length > 0
                    ? mon.moves.map((m) => `${m.name} (${m.currentPp}/${m.pp})`).join(', ')
                    : 'Aucune attaque';

                  return (
                    <button
                      key={`${mon.speciesId}-${idx}`}
                      type="button"
                      disabled={isDisabled}
                      title={`${mon.name} (${typeNames}) • ${moveNames}`}
                      onClick={() => handleSwitchPokemon(idx)}
                      className={`flex items-center gap-2 rounded-lg border p-2 text-left transition focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
                        isCurrent
                          ? 'border-amber-400 bg-amber-500/15'
                          : isFainted
                            ? 'cursor-not-allowed border-white/5 bg-slate-950/30 opacity-40'
                            : 'border-white/10 bg-slate-950/70 hover:border-white/30 hover:bg-slate-800/80'
                      }`}
                    >
                      <img
                        src={resolveSprite(mon, 'front')}
                        alt={mon.name}
                        className="h-8 w-8 shrink-0 object-contain"
                        onError={(e) =>
                        {
                          e.currentTarget.onerror = null;
                          e.currentTarget.src = '/sprites/pokemonLogo.png';
                        }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-bold text-white">{mon.name}</p>
                        <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            style={{ width: `${hpPct}%` }}
                            className={`h-full rounded-full ${getHpBarColor(hpPct)}`}
                          />
                        </div>
                        <p className="mt-0.5 font-mono text-[10px] text-slate-300">
                          {isFainted ? 'K.O.' : `${mon.currentHp}/${mon.maxHp}`}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}