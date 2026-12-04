import { BadRequestException } from '@nestjs/common';
import { GameStubService } from './game-stub.service';

describe('GameStubService', () => {
  const service = new GameStubService();
  const alice = { userId: 1, username: 'alice' };
  const bob = { userId: 2, username: 'bob' };

  it('refuses a player against themselves', () => {
    expect(() => service.start('room', [alice, alice], () => undefined)).toThrow(
      BadRequestException,
    );
  });

  it('emits a result with different winner and loser', () => {
    jest.useFakeTimers();
    const onEnd = jest.fn();

    service.start('room', [alice, bob], onEnd, 10);
    jest.advanceTimersByTime(10);

    expect(onEnd).toHaveBeenCalledWith(
      expect.objectContaining({
        roomId: 'room',
        stub: true,
        score: { winner: 3, loser: 0 },
      }),
    );
    const result = onEnd.mock.calls[0][0] as { winnerId: number; loserId: number };
    expect(result.winnerId).not.toBe(result.loserId);

    jest.useRealTimers();
  });
});
