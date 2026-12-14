import { PrismaGameResultStore, PrismaRankingSource } from './game.prisma-adapters';
import type { PrismaService } from '../prisma/prisma.service';

// Faux client Prisma en mémoire : vérifie la logique de l'adaptateur (calcul, transaction,
// écritures) sans base de données. Le vrai client est validé par un test de bout en bout.
function fakePrisma(elos: Record<number, number>) {
  const users = { ...elos };
  const games: { winnerId: number; loserId: number; eloChange: number }[] = [];
  const tx = {
    user: {
      findUniqueOrThrow: jest.fn(async ({ where }: { where: { id: number } }) => {
        if (!(where.id in users)) throw new Error('introuvable');
        return { elo: users[where.id] };
      }),
      update: jest.fn(async ({ where, data }: { where: { id: number }; data: { elo: number } }) => {
        users[where.id] = data.elo;
      }),
    },
    game: { create: jest.fn(async ({ data }: { data: (typeof games)[number] }) => { games.push(data); }) },
  };
  // simule la transaction : en cas d'erreur, on restaure l'état d'avant
  const $transaction = jest.fn(async (fn: (t: typeof tx) => Promise<unknown>) => {
    const snapshot = { users: { ...users }, games: [...games] };
    try {
      return await fn(tx);
    } catch (e) {
      Object.assign(users, snapshot.users);
      games.length = 0;
      games.push(...snapshot.games);
      throw e;
    }
  });
  return { prisma: { $transaction, user: tx.user, game: tx.game } as unknown as PrismaService, users, games, tx };
}

describe('PrismaGameResultStore', () => {
  it('met à jour les deux ELO et enregistre le combat avec la variation', async () => {
    const f = fakePrisma({ 1: 1000, 2: 1000 });
    const outcome = await new PrismaGameResultStore(f.prisma).saveResult(1, 2);

    expect(outcome).toEqual({ winnerBefore: 1000, winnerAfter: 1016, loserBefore: 1000, loserAfter: 984 });
    expect(f.users).toEqual({ 1: 1016, 2: 984 });
    expect(f.games).toEqual([{ winnerId: 1, loserId: 2, eloChange: 16 }]);
  });

  it("un outsider qui gagne prend plus de points qu'un favori", async () => {
    const f = fakePrisma({ 1: 1000, 2: 1400 });
    const outcome = await new PrismaGameResultStore(f.prisma).saveResult(1, 2);
    expect(outcome.winnerAfter - outcome.winnerBefore).toBeGreaterThan(16);
  });

  it("si un joueur n'existe pas, rien n'est modifié et l'erreur remonte", async () => {
    const f = fakePrisma({ 1: 1000 });
    await expect(new PrismaGameResultStore(f.prisma).saveResult(1, 99)).rejects.toThrow('introuvable');
    expect(f.users).toEqual({ 1: 1000 });
    expect(f.games).toHaveLength(0);
  });
});

describe('PrismaRankingSource', () => {
  const rows = [
    { id: 3, username: 'c', avatar: null, elo: 1200 },
    { id: 1, username: 'a', avatar: 'x.png', elo: 1100 },
  ];

  it('top : classe en numérotant à partir de 1', async () => {
    const findMany = jest.fn().mockResolvedValue(rows);
    const source = new PrismaRankingSource({ user: { findMany } } as unknown as PrismaService);
    expect(await source.top(2)).toEqual([
      { rank: 1, ...rows[0] },
      { rank: 2, ...rows[1] },
    ]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({ take: 2, orderBy: [{ elo: 'desc' }, { id: 'asc' }] }));
  });

  it("get : le rang vaut 1 + nombre de joueurs mieux classés ; null si l'utilisateur n'existe pas", async () => {
    const findUnique = jest.fn().mockResolvedValueOnce(rows[1]).mockResolvedValueOnce(null);
    const count = jest.fn().mockResolvedValue(4);
    const source = new PrismaRankingSource({ user: { findUnique, count } } as unknown as PrismaService);
    expect(await source.get(1)).toEqual({ rank: 5, ...rows[1] });
    expect(count).toHaveBeenCalledWith({ where: { elo: { gt: 1100 } } });
    expect(await source.get(404)).toBeNull();
  });
});
