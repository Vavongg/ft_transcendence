import { Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth';
import { useLobbySocket } from '../context/lobbySocket';

export default function Room() {
    const { socket, room, roomLoaded, clearRoom } = useLobbySocket();
    const { user } = useAuth();
    const navigate = useNavigate();

    if (!roomLoaded) {
        return <p role="status">Chargement de la room…</p>;
    }
    if(!room){
        return <Navigate to="/" replace/>;
    }
    if (room.roomStatus === 'playing') {
        return <Navigate to="/arena" replace />;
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
        <div className= "flex flex-col gap-3 w-full rounded-2xl border border-white/10 bg-black/60 p-8 shadow-xl ">
            <h1 className="text-center text-2xl font-bold">
                {finished ? (result?.draw ? 'Draw' : won ? 'Win' : 'Lose') : 'In Game'}
            </h1>
            {!finished && (
                <div className="flex aspect-video items-center justify-center rounded-xl border border-white/10 bg-black/30">
                    <p className="text-white/60">Partie en cours…</p>
                </div>
            )} 
            {finished && result && !result.draw && (
                <img
                    src={won ? '/win.gif' : '/lose.gif'}
                    alt={won ? 'Victoire' : 'Défaite'}
                    className="mx-auto max-h-80 w-auto rounded-xl object-contain"
                />
            )}
            {finished && result && result.draw && (
                <img
                    src={'/draw.gif'}
                    alt={"Match nul"}
                    className="mx-auto max-h-80 w-auto rounded-xl object-contain"
                />
            )}
            {finished && result && (
                <>
                    {result.draw ? (
                        <p className="text-center">Draw</p>
                    ) : (
                        <>
                            <p className="text-center text-2xl font-bold"> Winner : {result.winnerName}</p>
                            <p className="text-center text-white/60"> Loser : {result.loserName}</p>
                        </>
                    )}
                    <button type="button" onClick={leaveRoom} className="rounded bg-white/10 px-4 py-2 border">
                        Back to Lobby
                    </button>
                </>
            )}
        </div>
    );
}