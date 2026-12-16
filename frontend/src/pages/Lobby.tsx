import { useState, useEffect} from 'react'
import { useLobbySocket } from '../context/lobbySocket';
import { useAuth } from '../context/auth';
import { Link } from 'react-router-dom';

export type PlayerStatus = 'idle' | 'matchmaking' | 'in_game';
type LobbyPlayer = { userId: number; username: string; status: PlayerStatus}
type LobbyState = { players: LobbyPlayer[]}

export default function Lobby() {
    const [players, setPlayers] = useState<LobbyPlayer[]>([]);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const {socket}  = useLobbySocket();
    const { user } = useAuth();

    const statusClass: Record<PlayerStatus, string> = {
        idle: 'border-emerald-400/60 bg-emerald-400/10 text-emerald-200',
        matchmaking: 'border-amber-400/60 bg-amber-400/10 text-amber-200',
        in_game: 'border-red-400/60 bg-red-400/10 text-red-200',
    };

    const filteredPlayers = players.filter((player) =>
        player.username.toLowerCase().includes(search.trim().toLowerCase()),
    );

    const me = players.find((player) => player.userId === user?.id);

    const isSearching = me?.status === 'matchmaking';
    const canSearch = me?.status === 'idle';
    const handleSearchMatch = () =>{
        if(!socket){
            return;
        }
        if(!isSearching){
            socket.emit('matchmaking:start');
        }
        else{
            socket.emit('matchmaking:cancel');
        }
    }

    useEffect(() => {
        if (!socket) {
            return;
        }
        const onState = (state: LobbyState) => setPlayers(state.players);
        const onConnect = () => socket.emit('lobby:get');
        const onError = (err: { message: string }) => setError(err.message);
        const onReplaced = () => { setError('Your account has been signed in from another location.'); setPlayers([]);};

        socket.on('lobby:state', onState);
        socket.on('connect', onConnect);
        socket.on('lobby:error', onError);
        socket.on('session:replaced', onReplaced);
        socket.on('exception', () => setError('Error')); //quoi mettre comme msg?

        socket.emit('lobby:get');

        return () => {
            socket.off('lobby:state', onState);
            socket.off('connect', onConnect);
            socket.off('lobby:error', onError);
            socket.off('session:replaced', onReplaced);
            socket.off('exception');
        };
    }, [socket]); //appeler useState a chaque fois que cette element est changé

    async  function handleAction(url: string, method: 'POST' | 'DELETE') : Promise<void>{
    try {
      const response = await fetch(url, {
        method,
        credentials: 'include',
      });
      if (!response.ok) {
        setError('Action impossible.');
        return;
      }
      setError('');
    }
    catch {
      setError('Serveur indisponible.');
    }
  }
  return (
    <div className= "flex flex-col gap-3 w-full rounded-2xl border border-white/10 bg-black/60 p-8 shadow-xl ">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-2xl font-bold">
                Online Players : {players.length}
            </h2>
            <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Rechercher un joueur…"
                aria-label="Rechercher un joueur"
                className="w-full rounded-lg border border-white/10 bg-black/30 px-3 py-2 text-base outline-none focus:border-white/30 sm:w-72"
            />
        </div>
        {error && <p className="text-sm text-red-400">{error}</p>}
        <ul className="w-full overflow-hidden rounded-xl border border-white/10">
             {filteredPlayers.map((player) => (
                <li
                key={player.userId}
                className="flex items-center gap-3 px-4 py-3 odd:bg-white/5 even:bg-white/15 hover:bg-white/15" 
                >
                    <strong className="min-w-32 truncate">{player.username}</strong>
                    <span aria-hidden="true" className="text-white/30"> | </span>
                    <span className="ml-auto text-sm text-white "> Status: </span>
                    <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${statusClass[player.status]}`}>{player.status}</span>
                    <span aria-hidden="true" className="text-white/30"> | </span>
                    <span className="ml-auto text-sm text-white/60"> 
                        <Link to={`/users/${player.userId}`} className="ml-auto text-sm text-white/60 hover:text-white">
                            see profile
                        </Link></span>
                    <span aria-hidden="true" className="text-white/30"> | </span>
                    <span className="ml-auto text-sm text-white/60"> <button type="button" onClick={() => void handleAction(`/api/friends/requests/${player.userId}`, 'POST')}> add friend </button></span>
                    <span aria-hidden="true" className="text-white/30"> | </span>
                    <span className="ml-auto text-sm text-white/60"> <button type="button"> send DM </button></span>
                </li>
            ))}
        </ul>
        <button
            type="button"
            disabled={!socket || (!isSearching && !canSearch)}
            onClick={() =>handleSearchMatch()}
            className={`ml-auto px-4 py-2 disabled:opacity-50 inline-flex items-center rounded-md border ${
                isSearching ? 'border-amber-400/60 bg-amber-400/10 text-amber-200' : 'bg-white/10 hover:bg-white/20'}
            `}
        >
            {isSearching ? 'Cancel Matchmaking' : 'Start Matchmaking'}
        </button>
      </div >
  );
}
