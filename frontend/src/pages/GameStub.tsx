import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { io, type Socket } from 'socket.io-client';

type StubResult = {
  roomId: string;
  winnerId: number;
  loserId: number;
  winnerName: string;
  loserName: string;
  score: { winner: number; loser: number };
  stub: true;
};

type Status = 'idle' | 'playing' | 'finished';

export default function GameStub() {
  const navigate = useNavigate();
  const socketRef = useRef<Socket | null>(null);
  const [connected, setConnected] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const [result, setResult] = useState<StubResult | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const socket = io('/game-stub', { withCredentials: true });
    socketRef.current = socket;

    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    const onConnectError = () => {
      setConnected(false);
      setError('Connexion au stub impossible');
    };
    const onStart = () => {
      setResult(null);
      setError('');
      setStatus('playing');
    };
    const onEnd = (gameResult: StubResult) => {
      setResult(gameResult);
      setStatus('finished');
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.on('game:start', onStart);
    socket.on('game:end', onEnd);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.off('game:start', onStart);
      socket.off('game:end', onEnd);
      socket.disconnect();
      socketRef.current = null;
    };
  }, []);

  const start = () => {
    const socket = socketRef.current;
    if (!socket?.connected) {
      setError('Socket non connecté');
      return;
    }
    setError('');
    setStatus('playing');
    socket.emit('game:stub:start', { roomId: 'stub-demo' });
  };

  const won = result ? result.winnerId !== 0 : false;

  return (
    <div className="flex h-full items-center justify-center p-6">
      <section className="flex w-full max-w-md flex-col gap-4 rounded-2xl border border-white/10 bg-black/45 p-8 shadow-xl">
        <p className="text-xs uppercase tracking-widest text-white/50">Mode démo — pile ou face</p>

        {status === 'finished' && result ? (
          <>
            <h1 className="text-center text-2xl font-bold">
              {won ? 'Victoire' : 'Défaite'}
            </h1>
            <p className="text-center text-lg">
              {result.winnerName} {result.score.winner} — {result.score.loser} {result.loserName}
            </p>
            <p className="text-center text-sm text-white/60">
              Gagnant : {result.winnerName}
            </p>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="rounded bg-white/10 px-4 py-2"
            >
              Retour au lobby
            </button>
          </>
        ) : (
          <>
            <h1 className="text-center text-2xl font-bold">Stub de partie</h1>
            <p className="text-center text-sm text-white/60">
              Le serveur choisit un gagnant au hasard. Ce n’est pas le vrai jeu.
            </p>
            {error && <p className="text-center text-red-400">{error}</p>}
            <button
              type="button"
              onClick={start}
              disabled={!connected || status === 'playing'}
              className="rounded bg-white/10 px-4 py-2 disabled:opacity-50"
            >
              {status === 'playing' ? 'Partie en cours…' : 'Lancer le faux match'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/')}
              className="text-sm text-white/60 underline"
            >
              Retour au lobby
            </button>
          </>
        )}
      </section>
    </div>
  );
}
