import { useEffect, useRef, useState, type ReactNode } from 'react';
import { io, type Socket } from 'socket.io-client';
import { useAuth } from './auth';
import { LobbySocketContext, type Room, type RoomResult, type RoomChatMessage } from './lobbySocket';
import { useNavigate } from 'react-router-dom';

export function LobbyProvider({ children }: {children: ReactNode}) {
    const { user } =useAuth();
    const userId = user?.id;
    const [socket, setsocket] = useState<Socket | null>(null);
    const navigate = useNavigate();
    const navigateRef = useRef(navigate);
    const [room, setRoom] = useState<Room | null> (null);
    const [roomLoaded, setRoomLoaded] = useState(false);

    useEffect(() => {
      navigateRef.current = navigate;
    }, [navigate]);


    useEffect(() => {
        if(userId=== undefined)
            return;
        const connection = io('/lobby', { withCredentials: true });
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setsocket(connection);

        const onRoomState = (roomSnapshot: Room | null) => {
          setRoom(roomSnapshot);
          setRoomLoaded(true);
        };

        const onMatchFound = (gameRoom: Room) => {
          setRoom(gameRoom);
          setRoomLoaded(true);
          navigateRef.current('/arena');
        }

        type RoomChatPayload = {
          roomId: string;
          message: RoomChatMessage;
        };

        const onRoomChatMessage = (payload: RoomChatPayload) => {
          setRoom((current) => {
            if (!current || current.roomId !== payload.roomId) {
            return current;
            }
            return {
              ...current,
              messages: [...current.messages, payload.message],
            };
          });
        };

        type GameEndPayload = {
          roomId: string;
          result : RoomResult;
        }
        const onGameEnd = (payload: GameEndPayload) => {
          setRoom((current) => {
            if (!current || current.roomId !== payload.roomId) {
              return current;
            }
            return {
              ...current,
              roomStatus: 'finished',
              roomResult: payload.result,
            };
          });
          navigateRef.current('/room');
        }
        
        connection.on('lobby:room', onRoomState);
        connection.on('matchmaking:found', onMatchFound);
        connection.on('room:chat:message', onRoomChatMessage);
        connection.on('game:end', onGameEnd);

        return () => {
          connection.off('lobby:room', onRoomState);
          connection.off('matchmaking:found', onMatchFound);
          connection.off('room:chat:message', onRoomChatMessage);
          connection.off('game:end', onGameEnd);
          connection.disconnect();
          setRoom(null);
          setRoomLoaded(false);
        };
    }, [userId]); // indique que useEffect est relancer si ce qu'il ya dedans change.
    
    return (
    <LobbySocketContext.Provider
      value={{
        socket,
        room,
        roomLoaded,
        clearRoom: () => {
          setRoom(null);
          setRoomLoaded(true);
        },
      }}
    >
      {children}
    </LobbySocketContext.Provider>
  );
}
