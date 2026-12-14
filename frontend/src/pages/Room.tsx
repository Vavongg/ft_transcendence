import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth';
import { useLobbySocket } from '../context/lobbySocket';

export default function Room() {
    const { socket, room, clearRoom } = useLobbySocket();
    const { user } = useAuth();
    const navigate = useNavigate();

    if(!room){
        return <Navigate to="/" replace/>;
    }
    const result = room.roomResult;
    const finished = room.roomStatus === 'finished';
    const won = result?.winnerId === user?.id;

    const leaveRoom = () => {
        socket?.emit('room:leave');
        clearRoom();
        navigate('/');
    };
    return(
        <div className= "flex flex-col gap-3 w-full rounded-2xl border border-white/10 bg-black/45 p-8 shadow-xl ">
            <h1 className="text-center text-2xl font-bold">
                {finished ? (result?.draw ? 'Draw' : won ? 'Win' : 'Lose') : 'In Game'}
            </h1>
            {!finished && (
                <div className="flex aspect-video items-center justify-center rounded-xl border border-white/10 bg-black/30">
                    <p className="text-white/60">Partie en cours…</p>
                </div>
            )} 
            <ul className="rounded-xl border border-white/10 p-4">
                {room.roomPlayers.map((player) => (
                    <li key={player.userId}>{player.username}</li>
                ))}
            </ul>
            {finished && result ? (
                <>
                    {result.draw ? (
                        <p className="text-center">Draw</p>
                    ) : (
                        <>
                            <p className="text-center">Winner : {result.winnerName}</p>
                            <p className="text-center text-white/60"> Loser : {result.loserName}</p>
                        </>
                    )}
                    <button type="button" onClick={leaveRoom} className="rounded bg-white/10 px-4 py-2">
                        Back to lobby
                    </button>
                </>
            ) : (
                <button type="button" onClick={() => socket?.emit('game:forfait')} className="rounded border-red-400/60 bg-red-400/10 text-red-200 border">
                    Forfeit
                </button>
            )}
        </div>
    );
}