// game.service.ts
// Chef d'orchestre des combats : file d'attente, combats en cours (en mémoire), timers de tour,
// déconnexions et forfaits. Ne connaît ni Socket.IO ni Prisma : il prévient la gateway par un
// "notifier" et enregistre les résultats via GameResultStore. Toute la logique de jeu est dans
// engine/ ; ce fichier ne fait que la faire avancer.

import { Inject, Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import type { Rng } from './engine/rng';
import {
  createBattle as createEngineBattle,
  defaultAction,
  forfeit as engineForfeit,
  isReady,
  resolveTurn,
  submitAction as engineSubmit,
} from './engine/turn';
import type { Action, BattleEvent, BattleState } from './engine/types';
import { getPlayerView } from './engine/view';
import type { PlayerView } from './engine/view';
import { GameDataService } from './game.data';
import { defaultGameOptions, GAME_OPTIONS, GAME_RESULT_STORE } from './game.tokens';
import type { EloOutcome, GameOptions, GameResultStore } from './game.tokens';

type Side = 0 | 1;
const SIDES: readonly Side[] = [0, 1];

export interface Player {
  userId: number;
  username: string;
}

// Événements serveur -> client (voir README.md du module)
export type GameServerEvent =
  | 'game:queue:waiting'
  | 'game:matched'
  | 'game:update'
  | 'game:state'
  | 'game:ended'
  | 'game:elo'
  | 'game:opponent';

export interface GameNotification {
  userId: number;
  event: GameServerEvent;
  payload: unknown;
}

export type GameErrorCode =
  | 'ALREADY_IN_BATTLE'
  | 'ALREADY_QUEUED'
  | 'NOT_IN_BATTLE'
  | 'INVALID_ACTION'
  | 'INVALID_OPPONENT';

export type GameResult = { ok: true } | { ok: false; code: GameErrorCode; reason?: string };

export type EndReason = 'ko' | 'forfeit' | 'timeout' | 'disconnect';

// Fin d'un combat, transmise aux modules qui l'ont lancé (ex. le lobby) via onBattleEnd()
export interface BattleEndEvent {
  battleId: string;
  userIds: [number, number];
  usernames: [string, string];
  winnerId: number | null; // null = égalité
  loserId: number | null;
  reason: EndReason;
}

interface ActiveBattle {
  id: string;
  state: BattleState;
  userIds: [number, number];
  usernames: [string, string];
  turnTimer: NodeJS.Timeout | null;
  graceTimers: [NodeJS.Timeout | null, NodeJS.Timeout | null];
  idleTurns: [number, number]; // tours manqués d'affilée
}

@Injectable()
export class GameService implements OnModuleDestroy {
  private readonly logger = new Logger(GameService.name);
  private readonly options: GameOptions;
  private readonly rng: Rng;

  private readonly battles = new Map<string, ActiveBattle>();
  private readonly playerBattle = new Map<number, string>(); // userId -> battleId
  private readonly connections = new Map<number, number>();  // userId -> nombre de sockets
  private readonly endListeners = new Set<(event: BattleEndEvent) => void>();
  private readonly queue: Player[] = [];
  private notifier: ((notification: GameNotification) => void) | null = null;

  constructor(
    private readonly data: GameDataService,
    @Inject(GAME_RESULT_STORE) private readonly store: GameResultStore,
    @Optional() @Inject(GAME_OPTIONS) options?: Partial<GameOptions>,
  ) {
    this.options = { ...defaultGameOptions(), ...options };
    this.rng = this.options.rng ?? Math.random;
  }

  /** La gateway s'abonne ici pour transmettre les notifications aux sockets. */
  setNotifier(notifier: (notification: GameNotification) => void): void {
    this.notifier = notifier;
  }

  onModuleDestroy(): void {
    for (const battle of this.battles.values()) this.clearTimers(battle);
  }

  // ---------------------------------------------------------------------------
  // Connexions
  // ---------------------------------------------------------------------------

  /**
   * S'abonne à la fin des combats (tous, quelle que soit leur origine). Renvoie la fonction
   * qui désabonne. Une exception dans un abonné n'interrompt ni les autres ni le jeu.
   */
  onBattleEnd(listener: (event: BattleEndEvent) => void): () => void {
    this.endListeners.add(listener);
    return () => {
      this.endListeners.delete(listener);
    };
  }

  /** Un socket s'est connecté. S'il avait un combat en cours, il le reprend. */
  onConnect(userId: number): void {
    this.connections.set(userId, (this.connections.get(userId) ?? 0) + 1);

    const battle = this.battleOf(userId);
    if (!battle) return;
    const side = this.sideOf(battle, userId);

    if (battle.graceTimers[side] !== null) {
      clearTimeout(battle.graceTimers[side]);
      battle.graceTimers[side] = null;
      this.notify(battle.userIds[1 - side], 'game:opponent', { status: 'reconnected' });
    }
    this.notify(userId, 'game:state', { state: getPlayerView(battle.state, side) });
  }

  /** Un socket s'est déconnecté. Quand c'est le dernier de ce joueur, le délai de grâce démarre. */
  onDisconnect(userId: number): void {
    const remaining = (this.connections.get(userId) ?? 1) - 1;
    if (remaining > 0) {
      this.connections.set(userId, remaining);
      return;
    }
    this.connections.delete(userId);
    this.leaveQueue(userId);

    const battle = this.battleOf(userId);
    if (!battle) return;
    const side = this.sideOf(battle, userId);
    if (battle.graceTimers[side] !== null) return;

    const graceMs = this.options.reconnectGraceMs;
    this.notify(battle.userIds[1 - side], 'game:opponent', { status: 'disconnected', graceMs });
    battle.graceTimers[side] = setTimeout(() => {
      const current = this.battles.get(battle.id);
      if (current) this.forfeitSide(current, side, 'disconnect');
    }, graceMs);
  }

  // ---------------------------------------------------------------------------
  // File d'attente et création de combat
  // ---------------------------------------------------------------------------

  joinQueue(userId: number, username: string): GameResult {
    if (this.playerBattle.has(userId)) return { ok: false, code: 'ALREADY_IN_BATTLE' };
    if (this.queue.some((p) => p.userId === userId)) return { ok: false, code: 'ALREADY_QUEUED' };

    const opponent = this.queue.shift();
    if (!opponent) {
      this.queue.push({ userId, username });
      this.notify(userId, 'game:queue:waiting', {});
      return { ok: true };
    }
    const started = this.startBattle(opponent, { userId, username });
    return started.ok ? { ok: true } : started;
  }

  leaveQueue(userId: number): void {
    const index = this.queue.findIndex((p) => p.userId === userId);
    if (index !== -1) this.queue.splice(index, 1);
  }

  /**
   * Lance un combat entre deux joueurs. Utilisé par la file d'attente, et à appeler depuis
   * le système d'invitations (lobbies) pour un combat entre amis.
   */
  startBattle(
    a: Player,
    b: Player,
  ): { ok: true; battleId: string } | { ok: false; code: GameErrorCode } {
    if (a.userId === b.userId) return { ok: false, code: 'INVALID_OPPONENT' };
    if (this.playerBattle.has(a.userId) || this.playerBattle.has(b.userId)) {
      return { ok: false, code: 'ALREADY_IN_BATTLE' };
    }
    this.leaveQueue(a.userId);
    this.leaveQueue(b.userId);

    const id = randomUUID();
    const battle: ActiveBattle = {
      id,
      state: createEngineBattle(
        id,
        [String(a.userId), String(b.userId)],
        [this.data.generateTeam(this.rng), this.data.generateTeam(this.rng)],
      ),
      userIds: [a.userId, b.userId],
      usernames: [a.username, b.username],
      turnTimer: null,
      graceTimers: [null, null],
      idleTurns: [0, 0],
    };
    this.battles.set(id, battle);
    this.playerBattle.set(a.userId, id);
    this.playerBattle.set(b.userId, id);

    for (const side of SIDES) {
      const other = 1 - side;
      this.notify(battle.userIds[side], 'game:matched', {
        battleId: id,
        you: side,
        opponent: { userId: battle.userIds[other], username: battle.usernames[other] },
        turnTimeoutMs: this.options.turnTimeoutMs,
        state: getPlayerView(battle.state, side),
      });
    }
    this.armTurnTimer(battle);
    return { ok: true, battleId: id };
  }

  // ---------------------------------------------------------------------------
  // Actions des joueurs
  // ---------------------------------------------------------------------------

  /** Vue du combat en cours pour ce joueur (null s'il n'est pas en combat). */
  getView(userId: number): PlayerView | null {
    const battle = this.battleOf(userId);
    return battle ? getPlayerView(battle.state, this.sideOf(battle, userId)) : null;
  }

  isInBattle(userId: number): boolean {
    return this.playerBattle.has(userId);
  }

  submitAction(userId: number, action: Action): GameResult {
    const battle = this.battleOf(userId);
    if (!battle) return { ok: false, code: 'NOT_IN_BATTLE' };
    const side = this.sideOf(battle, userId);

    const result = engineSubmit(battle.state, side, action);
    if (result.error) return { ok: false, code: 'INVALID_ACTION', reason: result.error };

    battle.state = result.state;
    battle.idleTurns[side] = 0;
    if (isReady(battle.state)) this.resolve(battle);
    return { ok: true };
  }

  forfeit(userId: number): GameResult {
    const battle = this.battleOf(userId);
    if (!battle) return { ok: false, code: 'NOT_IN_BATTLE' };
    this.forfeitSide(battle, this.sideOf(battle, userId), 'forfeit');
    return { ok: true };
  }

  // ---------------------------------------------------------------------------
  // Déroulement d'un combat
  // ---------------------------------------------------------------------------

  private resolve(battle: ActiveBattle): void {
    this.clearTurnTimer(battle);
    const { state, events } = resolveTurn(battle.state, this.rng);
    battle.state = state;
    this.emitUpdate(battle, events);

    if (state.phase === 'finished') this.finish(battle, 'ko');
    else this.armTurnTimer(battle);
  }

  private forfeitSide(battle: ActiveBattle, side: Side, reason: EndReason): void {
    this.clearTurnTimer(battle);
    const { state, events } = engineForfeit(battle.state, side);
    battle.state = state;
    this.emitUpdate(battle, events);
    this.finish(battle, reason);
  }

  private armTurnTimer(battle: ActiveBattle): void {
    this.clearTurnTimer(battle);
    battle.turnTimer = setTimeout(() => this.onTurnTimeout(battle.id), this.options.turnTimeoutMs);
  }

  // Temps écoulé : les joueurs en retard jouent leur action par défaut ; après trop de tours
  // manqués d'affilée, ils déclarent forfait.
  private onTurnTimeout(battleId: string): void {
    const battle = this.battles.get(battleId);
    if (!battle || battle.state.phase === 'finished') return;

    const { state } = battle;
    const late = SIDES.filter(
      (side) =>
        state.pendingActions[side] === null &&
        (state.phase === 'waiting_actions' || state.switchRequired[side]),
    );

    for (const side of late) {
      battle.idleTurns[side] += 1;
      if (battle.idleTurns[side] >= this.options.maxIdleTurns) {
        this.forfeitSide(battle, side, 'timeout');
        return;
      }
    }
    for (const side of late) {
      const result = engineSubmit(battle.state, side, defaultAction(battle.state, side));
      if (result.error) this.logger.error(`Action par défaut refusée (${result.error})`);
      else battle.state = result.state;
    }

    if (isReady(battle.state)) this.resolve(battle);
    else this.armTurnTimer(battle);
  }

  private finish(battle: ActiveBattle, reason: EndReason): void {
    this.clearTimers(battle);
    this.battles.delete(battle.id);
    for (const userId of battle.userIds) this.playerBattle.delete(userId);

    const winnerId = battle.state.winnerId;
    const winnerUserId = winnerId === null ? null : Number(winnerId);
    for (const userId of battle.userIds) {
      this.notify(userId, 'game:ended', { battleId: battle.id, winnerId: winnerUserId, reason });
    }

    const loserUserId =
      winnerUserId === null ? null : (battle.userIds.find((id) => id !== winnerUserId) ?? null);
    this.emitBattleEnd({
      battleId: battle.id,
      userIds: [battle.userIds[0], battle.userIds[1]],
      usernames: [battle.usernames[0], battle.usernames[1]],
      winnerId: winnerUserId,
      loserId: loserUserId,
      reason,
    });

    if (winnerUserId === null) return; // égalité : rien à enregistrer (le modèle Game exige un gagnant)
    if (loserUserId === null) return;
    try {
      void Promise.resolve(this.store.saveResult(winnerUserId, loserUserId))
        .then((elo) => {
          if (elo) this.notifyElo(battle.id, winnerUserId, loserUserId, elo);
        })
        .catch((error) => this.logger.error(`Enregistrement du résultat impossible : ${String(error)}`));
    } catch (error) {
      this.logger.error(`Enregistrement du résultat impossible : ${String(error)}`);
    }
  }

  private emitBattleEnd(event: BattleEndEvent): void {
    for (const listener of [...this.endListeners]) {
      try {
        listener(event);
      } catch (error) {
        this.logger.error(`Abonné onBattleEnd en erreur : ${String(error)}`);
      }
    }
  }

  // Envoie à chaque joueur son propre changement d'ELO (game:elo), une fois le résultat enregistré
  private notifyElo(battleId: string, winnerUserId: number, loserUserId: number, elo: EloOutcome): void {
    this.notify(winnerUserId, 'game:elo', {
      battleId,
      before: elo.winnerBefore,
      after: elo.winnerAfter,
      delta: elo.winnerAfter - elo.winnerBefore,
    });
    this.notify(loserUserId, 'game:elo', {
      battleId,
      before: elo.loserBefore,
      after: elo.loserAfter,
      delta: elo.loserAfter - elo.loserBefore,
    });
  }

  // ---------------------------------------------------------------------------
  // Utilitaires
  // ---------------------------------------------------------------------------

  private emitUpdate(battle: ActiveBattle, events: BattleEvent[]): void {
    for (const side of SIDES) {
      this.notify(battle.userIds[side], 'game:update', {
        events,
        state: getPlayerView(battle.state, side),
      });
    }
  }

  private notify(userId: number, event: GameServerEvent, payload: unknown): void {
    this.notifier?.({ userId, event, payload });
  }

  private battleOf(userId: number): ActiveBattle | undefined {
    const id = this.playerBattle.get(userId);
    return id === undefined ? undefined : this.battles.get(id);
  }

  private sideOf(battle: ActiveBattle, userId: number): Side {
    return battle.userIds[0] === userId ? 0 : 1;
  }

  private clearTurnTimer(battle: ActiveBattle): void {
    if (battle.turnTimer !== null) clearTimeout(battle.turnTimer);
    battle.turnTimer = null;
  }

  private clearTimers(battle: ActiveBattle): void {
    this.clearTurnTimer(battle);
    for (const side of SIDES) {
      const timer = battle.graceTimers[side];
      if (timer !== null) clearTimeout(timer);
      battle.graceTimers[side] = null;
    }
  }
}
