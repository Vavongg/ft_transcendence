import { NotFoundException } from '@nestjs/common';
import { GameController } from './game.controller';
import type { RankingEntry, RankingSource } from './game.tokens';

const entry = (id: number): RankingEntry => ({ rank: id, id, username: `u${id}`, avatar: null, elo: 1000 });

function setup() {
  const ranking: jest.Mocked<RankingSource> = { top: jest.fn().mockResolvedValue([entry(1)]), get: jest.fn() };
  return { ranking, controller: new GameController(ranking) };
}

describe('GameController', () => {
  it('leaderboard : 20 joueurs par défaut', async () => {
    const { controller, ranking } = setup();
    expect(await controller.leaderboard()).toEqual({ players: [entry(1)] });
    expect(ranking.top).toHaveBeenCalledWith(20);
  });

  it('leaderboard : limite personnalisée, plafonnée à 100, valeurs invalides ignorées', async () => {
    const { controller, ranking } = setup();
    await controller.leaderboard('5');
    await controller.leaderboard('9999');
    await controller.leaderboard('abc');
    await controller.leaderboard('-3');
    await controller.leaderboard('2.5');
    expect(ranking.top.mock.calls.map((c) => c[0])).toEqual([5, 100, 20, 20, 20]);
  });

  it("ranking/me : renvoie l'entrée de l'utilisateur connecté", async () => {
    const { controller, ranking } = setup();
    ranking.get.mockResolvedValue(entry(7));
    const req = { user: { sub: 7, username: 'u7' } } as never;
    expect(await controller.myRanking(req)).toEqual(entry(7));
    expect(ranking.get).toHaveBeenCalledWith(7);
  });

  it('ranking/me : 404 si le compte a disparu', async () => {
    const { controller, ranking } = setup();
    ranking.get.mockResolvedValue(null);
    await expect(controller.myRanking({ user: { sub: 1, username: 'x' } } as never)).rejects.toBeInstanceOf(NotFoundException);
  });
});
