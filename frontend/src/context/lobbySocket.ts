import { createContext, useContext } from 'react';
import type { Socket } from 'socket.io-client';

export type Room = {
  roomId: string;
  roomPlayers : { userId: number; username: string }[];
  roomStatus: 'playing' | 'finished';
  roomResult?: RoomResult;
  messages: RoomChatMessage[];
  realGame?: boolean; // true : le combat se joue sur /arena (vrai jeu), sinon sur /room (faux jeu)
}

export type RoomChatMessage = {
  id: number;
  userId: number;
  sender: string;
  content: string;
  createdAt: string;
};

export type RoomResult = {
  winnerId: number;
  winnerName: string;
  loserId: number;
  loserName: string;
  draw?: boolean;
}

export type LobbyContextValue = {
  socket: Socket | null;
  room: Room | null;
  clearRoom: () => void;
}

export const LobbySocketContext = createContext<LobbyContextValue | undefined>(undefined);

export function useLobbySocket() {
  const socket = useContext(LobbySocketContext);

  if (socket === undefined) {
    throw new Error('useLobbySocket must be used inside LobbyProvider');
  }
  return socket;
}