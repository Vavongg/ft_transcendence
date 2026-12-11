export type StubPlayer = {
  userId: number;
  username: string;
};

export type StubGameResult = {
  roomId: string;
  winnerId: number;
  loserId: number;
  winnerName: string;
  loserName: string;
  score: {
    winner: number;
    loser: number;
  };
  stub: true;
};
