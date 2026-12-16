import { makeMon, makeMove } from './engine/__tests__/helpers';
import type { BattlePokemon } from './engine/types';
import type { BattleEvent } from './engine/types';
import type { PlayerView } from './engine/view';
import type { GameDataService } from './game.data';
import { GameNotification, GameService } from './game.service';
import type { GameOptions } from './game.tokens';

const ALICE = 1;
const BOB = 2;
const MOVE0 = { type: 'move', moveIndex: 0 } as const;
const SWITCH1 = { type: 'switch', targetIndex: 1 } as const;

interface Harness {
  service: GameService;
  notes: GameNotification[];
  saveResult: jest.Mock;
}

// Alice (rapide) reçoit teamA, Bob (lent) reçoit teamB. rng constant : 24 dégâts par attaque.
function setup(teamA: BattlePokemon[], teamB: BattlePokemon[], options: Partial<GameOptions> = {}): Harness {
  const notes: GameNotification[] = [];
  const saveResult = jest.fn().mockResolvedValue(undefined);
  const generateTeam = jest.fn().mockReturnValueOnce(teamA).mockReturnValueOnce(teamB);
  const service = new GameService(
    { generateTeam } as unknown as GameDataService,
    { saveResult },
    { turnTimeoutMs: 1000, reconnectGraceMs: 2000, maxIdleTurns: 3, rng: () => 0.99, ...options },
  );
  service.setNotifier((n) => notes.push(n));
  service.onConnect(ALICE);
  service.onConnect(BOB);
  return { service, notes, saveResult };
}

const fastVsSlow = () => setup([makeMon({ spe: 150 })], [makeMon({ spe: 50 })]);
const startBattle = (h: Harness) => {
  h.service.joinQueue(ALICE, 'Alice');
  h.service.joinQueue(BOB, 'Bob');
};
const payloads = <T>(h: Harness, userId: number, event: string): T[] =>
  h.notes.filter((n) => n.userId === userId && n.event === event).map((n) => n.payload as T);
const count = (h: Harness, userId: number, event: string) => payloads(h, userId, event).length;

type Update = { events: BattleEvent[]; state: PlayerView };
type Ended = { battleId: string; winnerId: number | null; reason: string };

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('file d\'attente', () => {
  it('le premier joueur attend, le second déclenche le combat', () => {
    const h = fastVsSlow();
    expect(h.service.joinQueue(ALICE, 'Alice')).toEqual({ ok: true });
    expect(count(h, ALICE, 'game:queue:waiting')).toBe(1);
    expect(count(h, ALICE, 'game:matched')).toBe(0);

    expect(h.service.joinQueue(BOB, 'Bob')).toEqual({ ok: true });
    const [forAlice] = payloads<{ battleId: string; you: number; opponent: unknown; state: PlayerView; turnTimeoutMs: number }>(h, ALICE, 'game:matched');
    const [forBob] = payloads<typeof forAlice>(h, BOB, 'game:matched');

    expect(forAlice.battleId).toBe(forBob.battleId);
    expect([forAlice.you, forBob.you]).toEqual([0, 1]);
    expect(forAlice.opponent).toEqual({ userId: BOB, username: 'Bob' });
    expect(forBob.opponent).toEqual({ userId: ALICE, username: 'Alice' });
    expect(forAlice.turnTimeoutMs).toBe(1000);
    expect(forAlice.state.youMustAct).toBe(true);
    expect(h.service.isInBattle(ALICE)).toBe(true);
  });

  it("refuse de s'inscrire deux fois ou pendant un combat", () => {
    const h = fastVsSlow();
    h.service.joinQueue(ALICE, 'Alice');
    expect(h.service.joinQueue(ALICE, 'Alice')).toEqual({ ok: false, code: 'ALREADY_QUEUED' });

    h.service.joinQueue(BOB, 'Bob');
    expect(h.service.joinQueue(ALICE, 'Alice')).toEqual({ ok: false, code: 'ALREADY_IN_BATTLE' });
  });

  it('permet de quitter la file', () => {
    const h = fastVsSlow();
    h.service.joinQueue(ALICE, 'Alice');
    h.service.leaveQueue(ALICE);
    h.service.joinQueue(BOB, 'Bob');

    expect(count(h, BOB, 'game:matched')).toBe(0); // Bob attend : Alice est partie
    expect(h.service.isInBattle(BOB)).toBe(false);
  });

  it('startBattle lance un combat direct (invitations) et refuse un adversaire invalide', () => {
    const h = fastVsSlow();
    expect(h.service.startBattle({ userId: ALICE, username: 'A' }, { userId: ALICE, username: 'A' })).toEqual({
      ok: false,
      code: 'INVALID_OPPONENT',
    });
    const started = h.service.startBattle({ userId: ALICE, username: 'A' }, { userId: BOB, username: 'B' });
    expect(started.ok).toBe(true);
    expect(h.service.isInBattle(ALICE) && h.service.isInBattle(BOB)).toBe(true);
    expect(h.service.startBattle({ userId: ALICE, username: 'A' }, { userId: 3, username: 'C' })).toEqual({
      ok: false,
      code: 'ALREADY_IN_BATTLE',
    });
  });
});

describe('actions', () => {
  it("refuse une action hors combat", () => {
    const h = fastVsSlow();
    expect(h.service.submitAction(ALICE, MOVE0)).toEqual({ ok: false, code: 'NOT_IN_BATTLE' });
    expect(h.service.forfeit(ALICE)).toEqual({ ok: false, code: 'NOT_IN_BATTLE' });
    expect(h.service.getView(ALICE)).toBeNull();
  });

  it("refuse une action invalide avec la raison du moteur", () => {
    const h = fastVsSlow();
    startBattle(h);
    expect(h.service.submitAction(ALICE, { type: 'move', moveIndex: 9 })).toEqual({
      ok: false,
      code: 'INVALID_ACTION',
      reason: 'invalid_move',
    });
    expect(h.service.submitAction(ALICE, { type: 'hack' } as never)).toMatchObject({ ok: false, reason: 'invalid_action' });
  });

  it("attend les deux actions, puis envoie à chacun sa vue et le journal", () => {
    const h = fastVsSlow();
    startBattle(h);

    expect(h.service.submitAction(ALICE, MOVE0)).toEqual({ ok: true });
    expect(count(h, ALICE, 'game:update')).toBe(0);
    expect(h.service.submitAction(ALICE, MOVE0)).toMatchObject({ ok: false, reason: 'already_submitted' });

    h.service.submitAction(BOB, MOVE0);
    const [updateA] = payloads<Update>(h, ALICE, 'game:update');
    const [updateB] = payloads<Update>(h, BOB, 'game:update');

    expect(updateA.events).toEqual(updateB.events);
    expect(updateA.events[0]).toEqual({ type: 'turn_start', turn: 1 });
    expect(updateA.state.you).toBe(0);
    expect(updateB.state.you).toBe(1);
    expect(updateA.state.turn).toBe(2);
    expect(updateA.state.yourSide.team[0].currentHp).toBe(175 - 24);
    expect(updateA.state.opponentSide.team[0].moves).toBeUndefined(); // vue filtrée
  });
});

describe('fin de combat', () => {
  it('un KO termine le combat et enregistre le résultat', () => {
    const weak = makeMon({ spe: 50 });
    weak.currentHp = 10;
    const h = setup([makeMon({ spe: 150 })], [weak]);
    startBattle(h);

    h.service.submitAction(ALICE, MOVE0);
    h.service.submitAction(BOB, MOVE0);

    const [ended] = payloads<Ended>(h, ALICE, 'game:ended');
    expect(ended).toMatchObject({ winnerId: ALICE, reason: 'ko' });
    expect(payloads<Ended>(h, BOB, 'game:ended')[0]).toEqual(ended);
    expect(h.saveResult).toHaveBeenCalledWith(ALICE, BOB);

    const update = payloads<Update>(h, ALICE, 'game:update')[0];
    expect(update.events.map((e) => e.type)).toContain('battle_end');
    expect(update.state.phase).toBe('finished');

    // le combat est nettoyé : les deux joueurs peuvent rejouer
    expect(h.service.isInBattle(ALICE)).toBe(false);
    expect(h.service.getView(BOB)).toBeNull();
  });

  it('un forfait donne la victoire à l\'adversaire', () => {
    const h = fastVsSlow();
    startBattle(h);
    expect(h.service.forfeit(BOB)).toEqual({ ok: true });

    expect(payloads<Ended>(h, ALICE, 'game:ended')[0]).toMatchObject({ winnerId: ALICE, reason: 'forfeit' });
    expect(h.saveResult).toHaveBeenCalledWith(ALICE, BOB);
    expect(h.service.isInBattle(BOB)).toBe(false);
  });

  it("envoie à chaque joueur son changement d'ELO (game:elo) une fois le résultat enregistré", async () => {
    const h = fastVsSlow();
    h.saveResult.mockResolvedValue({ winnerBefore: 1000, winnerAfter: 1016, loserBefore: 1000, loserAfter: 984 });
    startBattle(h);
    h.service.forfeit(BOB);
    expect(count(h, ALICE, 'game:elo')).toBe(0); // pas avant l'enregistrement
    await Promise.resolve();
    await Promise.resolve();

    const [ended] = payloads<Ended>(h, ALICE, 'game:ended');
    expect(payloads(h, ALICE, 'game:elo')).toEqual([{ battleId: ended.battleId, before: 1000, after: 1016, delta: 16 }]);
    expect(payloads(h, BOB, 'game:elo')).toEqual([{ battleId: ended.battleId, before: 1000, after: 984, delta: -16 }]);
  });

  it("pas de game:elo si l'enregistrement échoue ou ne renvoie rien", async () => {
    const h = fastVsSlow();
    startBattle(h);
    h.service.forfeit(BOB);
    await Promise.resolve();
    await Promise.resolve();
    expect(count(h, ALICE, 'game:elo')).toBe(0);
    expect(count(h, BOB, 'game:elo')).toBe(0);
  });

  it("une erreur d'enregistrement ne casse pas la fin du combat", async () => {
    const h = fastVsSlow();
    h.saveResult.mockRejectedValue(new Error('clé étrangère'));
    startBattle(h);
    h.service.forfeit(BOB);

    await Promise.resolve();
    expect(count(h, ALICE, 'game:ended')).toBe(1);
  });

  it('un enregistrement qui lève une exception synchrone est aussi toléré', () => {
    const h = fastVsSlow();
    h.saveResult.mockImplementation(() => { throw new Error('boom'); });
    startBattle(h);
    expect(() => h.service.forfeit(BOB)).not.toThrow();
  });
});

describe('remplacement après un KO', () => {
  it('demande un remplaçant au joueur concerné seulement', () => {
    const weak = makeMon({ spe: 50 });
    weak.currentHp = 10;
    const h = setup([makeMon({ spe: 150 })], [weak, makeMon()]);
    startBattle(h);
    h.service.submitAction(ALICE, MOVE0);
    h.service.submitAction(BOB, MOVE0);

    expect(h.service.getView(ALICE)).toMatchObject({ phase: 'waiting_switch', youMustAct: false });
    expect(h.service.getView(BOB)).toMatchObject({ phase: 'waiting_switch', youMustAct: true, turn: 1 });
    expect(h.service.submitAction(ALICE, MOVE0)).toMatchObject({ ok: false, reason: 'not_your_turn' });
    expect(h.service.submitAction(BOB, MOVE0)).toMatchObject({ ok: false, reason: 'switch_required' });

    expect(h.service.submitAction(BOB, SWITCH1)).toEqual({ ok: true });
    const updates = payloads<Update>(h, ALICE, 'game:update');
    const last = updates[updates.length - 1];
    expect(last.events).toEqual([{ type: 'switch', side: 1, toIndex: 1 }]);
    expect(last.state).toMatchObject({ phase: 'waiting_actions', turn: 2 });
  });
});

describe('timer de tour', () => {
  it("joue l'action par défaut du joueur en retard", () => {
    const h = fastVsSlow();
    startBattle(h);
    h.service.submitAction(ALICE, MOVE0);

    jest.advanceTimersByTime(999);
    expect(count(h, ALICE, 'game:update')).toBe(0);
    jest.advanceTimersByTime(1);

    expect(count(h, ALICE, 'game:update')).toBe(1);
    expect(h.service.getView(BOB)?.turn).toBe(2);
    expect(h.service.getView(BOB)?.yourSide.team[0].moves?.[0].currentPp).toBe(9); // Bob a "joué"
  });

  it("est réarmé à chaque tour et annulé après la fin du combat", () => {
    const h = fastVsSlow();
    startBattle(h);
    jest.advanceTimersByTime(1000); // personne n'a joué : les deux actions par défaut
    expect(h.service.getView(ALICE)?.turn).toBe(2);
    jest.advanceTimersByTime(1000);
    expect(h.service.getView(ALICE)?.turn).toBe(3);

    h.service.forfeit(BOB);
    const before = h.notes.length;
    jest.advanceTimersByTime(10_000);
    expect(h.notes.length).toBe(before);
  });

  it('déclare forfait un joueur qui manque trop de tours d\'affilée', () => {
    const h = fastVsSlow();
    startBattle(h);

    for (let turn = 0; turn < 3; turn++) {
      expect(h.service.isInBattle(BOB)).toBe(true);
      h.service.submitAction(ALICE, MOVE0);
      jest.advanceTimersByTime(1000);
    }

    expect(payloads<Ended>(h, ALICE, 'game:ended')[0]).toMatchObject({ winnerId: ALICE, reason: 'timeout' });
    expect(h.saveResult).toHaveBeenCalledWith(ALICE, BOB);
  });

  it('remet le compteur de tours manqués à zéro quand le joueur joue', () => {
    const h = fastVsSlow();
    startBattle(h);

    h.service.submitAction(ALICE, MOVE0);
    jest.advanceTimersByTime(1000);          // Bob : 1 tour manqué
    h.service.submitAction(ALICE, MOVE0);
    h.service.submitAction(BOB, MOVE0);       // Bob joue : compteur à 0
    for (let turn = 0; turn < 2; turn++) {    // 2 tours manqués : pas encore forfait
      h.service.submitAction(ALICE, MOVE0);
      jest.advanceTimersByTime(1000);
    }
    expect(h.service.isInBattle(BOB)).toBe(true);
  });

  it('en phase de remplacement, le joueur en retard remplace automatiquement', () => {
    const weak = makeMon({ spe: 50 });
    weak.currentHp = 10;
    const h = setup([makeMon({ spe: 150 })], [weak, makeMon()]);
    startBattle(h);
    h.service.submitAction(ALICE, MOVE0);
    h.service.submitAction(BOB, MOVE0);
    expect(h.service.getView(BOB)?.phase).toBe('waiting_switch');

    jest.advanceTimersByTime(1000);
    expect(h.service.getView(BOB)).toMatchObject({ phase: 'waiting_actions', turn: 2 });
    expect(h.service.getView(BOB)?.yourSide.activeIndex).toBe(1);
  });
});

describe('connexions', () => {
  const slow = { turnTimeoutMs: 60_000 }; // isole les tests de déconnexion du timer de tour

  it("prévient l'adversaire d'une déconnexion, puis déclare forfait après le délai de grâce", () => {
    const h = setup([makeMon({ spe: 150 })], [makeMon({ spe: 50 })], slow);
    startBattle(h);
    h.service.onDisconnect(BOB);

    expect(payloads(h, ALICE, 'game:opponent')).toEqual([{ status: 'disconnected', graceMs: 2000 }]);
    jest.advanceTimersByTime(1999);
    expect(h.service.isInBattle(ALICE)).toBe(true);
    jest.advanceTimersByTime(1);

    expect(payloads<Ended>(h, ALICE, 'game:ended')[0]).toMatchObject({ winnerId: ALICE, reason: 'disconnect' });
    expect(h.saveResult).toHaveBeenCalledWith(ALICE, BOB);
  });

  it('une reconnexion dans le délai reprend le combat sans forfait', () => {
    const h = setup([makeMon({ spe: 150 })], [makeMon({ spe: 50 })], slow);
    startBattle(h);
    h.service.onDisconnect(BOB);
    jest.advanceTimersByTime(1000);
    h.service.onConnect(BOB);

    const [state] = payloads<{ state: PlayerView }>(h, BOB, 'game:state');
    expect(state.state).toMatchObject({ you: 1, phase: 'waiting_actions' });
    expect(payloads(h, ALICE, 'game:opponent')).toEqual([
      { status: 'disconnected', graceMs: 2000 },
      { status: 'reconnected' },
    ]);

    jest.advanceTimersByTime(10_000);
    expect(h.service.isInBattle(BOB)).toBe(true);
    expect(count(h, ALICE, 'game:ended')).toBe(0);
  });

  it("garde le combat tant qu'un autre onglet du joueur est connecté", () => {
    const h = setup([makeMon({ spe: 150 })], [makeMon({ spe: 50 })], slow);
    startBattle(h);
    h.service.onConnect(BOB); // second onglet
    h.service.onDisconnect(BOB);

    expect(count(h, ALICE, 'game:opponent')).toBe(0);
    jest.advanceTimersByTime(10_000);
    expect(h.service.isInBattle(BOB)).toBe(true);

    h.service.onDisconnect(BOB); // dernier onglet fermé
    expect(count(h, ALICE, 'game:opponent')).toBe(1);
  });

  it('une déconnexion retire le joueur de la file', () => {
    const h = fastVsSlow();
    h.service.joinQueue(ALICE, 'Alice');
    h.service.onDisconnect(ALICE);
    h.service.joinQueue(BOB, 'Bob');
    expect(h.service.isInBattle(BOB)).toBe(false);
  });

  it('une reconnexion hors combat ne notifie rien', () => {
    const h = fastVsSlow();
    h.service.onDisconnect(ALICE);
    h.service.onConnect(ALICE);
    expect(h.notes).toHaveLength(0);
  });

  it('un onDisconnect pour un joueur inconnu ne plante pas', () => {
    const h = fastVsSlow();
    expect(() => h.service.onDisconnect(999)).not.toThrow();
  });

  it("onModuleDestroy annule les timers en cours", () => {
    const h = fastVsSlow();
    startBattle(h);
    h.service.onModuleDestroy();
    const before = h.notes.length;
    jest.advanceTimersByTime(10_000);
    expect(h.notes.length).toBe(before);
  });
});

describe('abonnement à la fin des combats (onBattleEnd)', () => {
  it('prévient les abonnés avec le gagnant, le perdant et la raison (KO)', () => {
    const weak = makeMon({ spe: 50 });
    weak.currentHp = 10;
    const h = setup([makeMon({ spe: 150 })], [weak]);
    const listener = jest.fn();
    h.service.onBattleEnd(listener);
    startBattle(h);

    h.service.submitAction(ALICE, MOVE0);
    h.service.submitAction(BOB, MOVE0);

    const [ended] = payloads<Ended>(h, ALICE, 'game:ended');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(listener).toHaveBeenCalledWith({
      battleId: ended.battleId,
      userIds: [ALICE, BOB],
      usernames: ['Alice', 'Bob'],
      winnerId: ALICE,
      loserId: BOB,
      reason: 'ko',
    });
  });

  it('un forfait est transmis avec la raison forfeit', () => {
    const h = fastVsSlow();
    const listener = jest.fn();
    h.service.onBattleEnd(listener);
    startBattle(h);
    h.service.forfeit(ALICE);
    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ winnerId: BOB, loserId: ALICE, reason: 'forfeit' }));
  });

  it('une égalité est transmise avec winnerId et loserId à null', () => {
    const fail = makeMove({ category: 'status', power: null, inflictsStatus: { status: 'brn', chance: 100 } });
    const a = makeMon({ spe: 150, moves: [fail] });
    const b = makeMon({ spe: 50, moves: [fail] });
    for (const mon of [a, b]) { mon.status = 'psn'; mon.currentHp = 1; }
    const h = setup([a], [b]);
    const listener = jest.fn();
    h.service.onBattleEnd(listener);
    startBattle(h);

    h.service.submitAction(ALICE, MOVE0);
    h.service.submitAction(BOB, MOVE0);

    expect(listener).toHaveBeenCalledWith(expect.objectContaining({ winnerId: null, loserId: null, reason: 'ko' }));
    expect(h.saveResult).not.toHaveBeenCalled();
  });

  it("la fonction renvoyée désabonne l'abonné", () => {
    const h = fastVsSlow();
    const listener = jest.fn();
    const unsubscribe = h.service.onBattleEnd(listener);
    unsubscribe();
    startBattle(h);
    h.service.forfeit(BOB);
    expect(listener).not.toHaveBeenCalled();
  });

  it("l'exception d'un abonné n'empêche ni les autres abonnés, ni l'enregistrement du résultat", () => {
    const h = fastVsSlow();
    const bad = jest.fn(() => { throw new Error('boom'); });
    const good = jest.fn();
    h.service.onBattleEnd(bad);
    h.service.onBattleEnd(good);
    startBattle(h);

    expect(() => h.service.forfeit(BOB)).not.toThrow();
    expect(good).toHaveBeenCalledTimes(1);
    expect(h.saveResult).toHaveBeenCalledWith(ALICE, BOB);
    expect(count(h, ALICE, 'game:ended')).toBe(1);
  });
});
