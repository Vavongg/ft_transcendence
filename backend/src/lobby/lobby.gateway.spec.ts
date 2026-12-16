import type { JwtService } from '@nestjs/jwt';
import type { Namespace, Socket } from 'socket.io';
import { GameDataService } from '../game/game.data';
import { GameService } from '../game/game.service';
import type { BattleEndEvent } from '../game/game.service';
import type { GameDataSource } from '../game/game.tokens';
import type { GameStubService } from '../game-stub/game-stub.service';
import { LobbyGateway } from './lobby.gateway';
import { LobbyService } from './lobby.service';

const ALICE = { userId: 1, username: 'Alice' };
const BOB = { userId: 2, username: 'Bob' };

type FakeSocket = Socket & { emit: jest.Mock; disconnect: jest.Mock };

function fakeSocket(id: string, user: { userId: number; username: string }): FakeSocket {
  return { id, data: { user }, emit: jest.fn(), disconnect: jest.fn() } as unknown as FakeSocket;
}

// Serveur factice : conserve les sockets par id, comme Namespace.sockets
function fakeServer(): Namespace & { emit: jest.Mock; sockets: Map<string, FakeSocket> } {
  return { emit: jest.fn(), sockets: new Map<string, FakeSocket>() } as never;
}

interface Harness {
  gateway: LobbyGateway;
  game: GameService;
  lobby: LobbyService;
  stub: { start: jest.Mock };
  server: ReturnType<typeof fakeServer>;
  connect: (id: string, user: typeof ALICE) => FakeSocket;
  emitted: (socket: FakeSocket, event: string) => unknown[];
}

// Vrai GameService (données de secours embarquées), vrai LobbyService, faux serveur Socket.IO
function setup(realGame: boolean, game?: Partial<GameService>): Harness {
  process.env.LOBBY_REAL_GAME = realGame ? 'true' : 'false';
  const emptySource: GameDataSource = { loadPokemon: async () => [], loadMoves: async () => [] };
  const real = new GameService(
    new GameDataService(emptySource),
    { saveResult: jest.fn().mockResolvedValue(undefined) },
    { turnTimeoutMs: 60_000, reconnectGraceMs: 60_000, maxIdleTurns: 3 },
  );
  real.setNotifier(() => undefined);
  const gameService = Object.assign(real, game) as GameService;
  const lobby = new LobbyService();
  const stub = { start: jest.fn() };
  const gateway = new LobbyGateway({} as JwtService, lobby, stub as unknown as GameStubService, gameService);
  const server = fakeServer();
  gateway.server = server;
  const connect = (id: string, user: typeof ALICE) => {
    const socket = fakeSocket(id, user);
    server.sockets.set(id, socket);
    gateway.handleConnection(socket);
    return socket;
  };
  const emitted = (socket: FakeSocket, event: string) =>
    socket.emit.mock.calls.filter((c) => c[0] === event).map((c) => c[1]);
  return { gateway, game: gameService, lobby, stub, server, connect, emitted };
}

// Deux joueurs connectés au lobby qui cherchent un match
function matchmake(h: Harness) {
  const a = h.connect('sa', ALICE);
  const b = h.connect('sb', BOB);
  h.gateway.handleMatchmakingStart(a);
  h.gateway.handleMatchmakingStart(b);
  return { a, b };
}

afterEach(() => {
  delete process.env.LOBBY_REAL_GAME;
  jest.restoreAllMocks();
});

describe('LobbyGateway : vrai jeu activé (LOBBY_REAL_GAME=true)', () => {
  it('un match lance un vrai combat et prévient les deux joueurs', () => {
    const h = setup(true);
    const { a, b } = matchmake(h);

    expect(h.game.isInBattle(ALICE.userId)).toBe(true);
    expect(h.game.isInBattle(BOB.userId)).toBe(true);
    expect(h.stub.start).not.toHaveBeenCalled();
    expect(h.emitted(a, 'matchmaking:found')).toHaveLength(1);
    expect(h.emitted(b, 'matchmaking:found')).toHaveLength(1);
    expect(h.emitted(a, 'matchmaking:found')[0]).toMatchObject({ realGame: true });
  });

  it("l'abandon passe par le vrai jeu et ferme la room (game:end)", () => {
    const h = setup(true);
    const { a, b } = matchmake(h);

    h.gateway.handleGameForfait(a); // Alice abandonne

    expect(h.game.isInBattle(ALICE.userId)).toBe(false);
    const [end] = h.emitted(b, 'game:end') as { roomId: string; result: Record<string, unknown> }[];
    expect(end.result).toEqual({ winnerId: BOB.userId, winnerName: 'Bob', loserId: ALICE.userId, loserName: 'Alice' });
    expect(h.lobby.getRoom(BOB.userId)?.roomStatus).toBe('finished');
  });

  it('la fin du combat (KO, timeout...) ferme la room et notifie, sans doublon', () => {
    const h = setup(true);
    const { a, b } = matchmake(h);

    h.game.forfeit(BOB.userId); // fin décidée côté jeu, pas côté lobby
    expect(h.emitted(a, 'game:end')).toHaveLength(1);
    expect(h.emitted(b, 'game:end')).toHaveLength(1);
    expect(h.emitted(a, 'game:end')[0]).toMatchObject({ result: { winnerId: ALICE.userId, loserId: BOB.userId } });
  });

  it('une égalité est signalée avec draw: true', () => {
    const h = setup(true);
    const { a } = matchmake(h);
    const room = h.lobby.getRoom(ALICE.userId)!;
    const event: BattleEndEvent = {
      battleId: 'x', userIds: [ALICE.userId, BOB.userId], usernames: ['Alice', 'Bob'],
      winnerId: null, loserId: null, reason: 'ko',
    };
    (h.gateway as unknown as { handleBattleEnd: (e: BattleEndEvent) => void }).handleBattleEnd(event);

    const [end] = h.emitted(a, 'game:end') as { roomId: string; result: { draw?: boolean } }[];
    expect(end.roomId).toBe(room.roomId);
    expect(end.result.draw).toBe(true);
  });

  it('quitter la room pendant la partie = abandon', () => {
    const h = setup(true);
    const { a, b } = matchmake(h);
    h.gateway.handleLeaveRoom(a);
    expect(h.game.isInBattle(ALICE.userId)).toBe(false);
    expect(h.emitted(b, 'game:end')).toHaveLength(1);
  });

  it("combat impossible (joueur déjà en combat) : room annulée, joueurs libérés, pas de match annoncé", () => {
    const h = setup(true);
    h.game.startBattle(ALICE, { userId: 99, username: 'Zoe' }); // Alice joue déjà ailleurs
    const { a, b } = matchmake(h);

    expect(h.emitted(a, 'matchmaking:found')).toHaveLength(0);
    expect(h.emitted(b, 'matchmaking:found')).toHaveLength(0);
    expect(h.emitted(a, 'lobby:error')).toHaveLength(1);
    expect(h.emitted(b, 'lobby:error')).toHaveLength(1);
    const state = h.lobby.getLobbyState().players;
    expect(state.every((p) => p.status === 'idle')).toBe(true);
    expect(h.lobby.getRoom(ALICE.userId)).toBeUndefined();
  });

  it("si le jeu ne connaît plus le combat, l'abandon ferme quand même la room (repli)", () => {
    const h = setup(true);
    const { a, b } = matchmake(h);
    h.game.forfeit(ALICE.userId); // le combat n'existe plus côté jeu...
    // ...mais on force une room encore ouverte pour simuler un décalage
    const room = h.lobby.getRoom(BOB.userId)!;
    room.roomStatus = 'playing';
    h.gateway.handleGameForfait(b);
    expect(room.roomStatus).toBe('finished');
    expect(h.emitted(a, 'game:end').length).toBeGreaterThan(0);
  });

  it('un combat lancé hors lobby (file de /game) ne touche pas aux rooms', () => {
    const h = setup(true);
    const a = h.connect('sa', ALICE);
    h.game.startBattle(ALICE, BOB);
    expect(() => h.game.forfeit(BOB.userId)).not.toThrow();
    expect(h.emitted(a, 'game:end')).toHaveLength(0);
  });

  it('onModuleDestroy se désabonne de la fin des combats', () => {
    const h = setup(true);
    const { a } = matchmake(h);
    h.gateway.onModuleDestroy();
    h.game.forfeit(BOB.userId);
    expect(h.emitted(a, 'game:end')).toHaveLength(0);
  });
});

describe('LobbyGateway : faux jeu (par défaut)', () => {
  it("n'appelle pas le vrai jeu et lance le faux jeu", () => {
    const h = setup(false);
    const { a } = matchmake(h);
    expect(h.game.isInBattle(ALICE.userId)).toBe(false);
    expect(h.stub.start).toHaveBeenCalledTimes(1);
    expect(h.emitted(a, 'matchmaking:found')).toHaveLength(1);
    expect(h.emitted(a, 'matchmaking:found')[0]).toMatchObject({ realGame: false });
  });

  it("l'abandon reste géré par le lobby, comme avant", () => {
    const h = setup(false);
    const { a, b } = matchmake(h);
    h.gateway.handleGameForfait(a);
    expect(h.emitted(b, 'game:end')).toHaveLength(1);
    expect(h.emitted(b, 'game:end')[0]).toMatchObject({ result: { winnerId: BOB.userId } });
  });
});
