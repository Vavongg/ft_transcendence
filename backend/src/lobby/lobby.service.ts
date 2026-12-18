import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

export type PlayerStatus = 'idle' | 'matchmaking' | 'in_game';
export type RoomStatus = 'playing' | 'finished';

export type LobbyPlayer = {
  userId: number;
  username: string;
  status: PlayerStatus;
};

export type RoomPlayer = {
  userId : number;
  username: string;
}

export type RoomResult = {
  winnerId: number;
  winnerName: string;
  loserId: number;
  loserName: string;
  draw?: boolean; // égalité : winner/loser sont alors arbitraires (les deux premiers joueurs)
}

export type RoomChatMessage = {
  id: number;
  userId: number;
  sender: string;
  content: string;
  createdAt: string;
};

export type Room = {
  roomId: string;
  roomPlayers : RoomPlayer[];
  roomStatus: RoomStatus;
  roomResult?: RoomResult;
  leftPlayers: Set<number>;
  messages: RoomChatMessage[];
}

@Injectable()
export class LobbyService {
    private readonly players = new Map<number, LobbyPlayer>();
    private readonly queue : number [] = [];
    private readonly rooms = new Map<string, Room>()
    private nextMessageId = 1;

    addPlayer(userId: number, username: string) {
      const room = this.getRoom(userId);
      this.players.set(userId, { 
        userId, 
        username, 
        status: room ? 'in_game' : 'idle' });
      return this.getLobbyState();
    }

    removePlayer(userId: number) {
      this.removeFromQueue(userId);
      this.players.delete(userId);
      return this.getLobbyState();
    }

    private removeFromQueue(userId: number) {
      const index = this.queue.indexOf(userId);
      if (index !== -1) {
        this.queue.splice(index, 1);
      }
    }

  cancelMatchmaking(userId: number): boolean {
    const player = this.players.get(userId);
    if (!player || player.status !== 'matchmaking') {
      return false;
    }
    this.removeFromQueue(userId);
    player.status = 'idle';
    return true;
}

  startMatchmaking(userId: number): Room | null {
      const player = this.players.get(userId);
      if(!player || player.status != 'idle')
        return null;
      if (this.queue.length === 0){
        player.status = 'matchmaking';
        this.queue.push(player.userId)
        return null;       
      }
      const opponentId = this.queue.shift()!;
      const opponent = this.players.get(opponentId);
      if (!opponent || opponent.status !== 'matchmaking' || opponent.userId === player.userId){
        player.status = 'matchmaking';
        this.queue.push(player.userId);
        return null;
      }
      player.status = 'in_game';
      opponent.status = 'in_game';
      const room: Room = {
        roomId: randomUUID(),
        roomPlayers: [
          { userId: player.userId, username: player.username },
          { userId: opponent.userId, username: opponent.username },
        ],
        roomStatus: 'playing',
        leftPlayers: new Set(),
        messages: [],
      };
      this.rooms.set(room.roomId, room);
      return room;
  }

  addRoomMessage(roomId: string, userId: number, content: string): RoomChatMessage | null {
    const room = this.rooms.get(roomId);
    if(!room || room.leftPlayers.has(userId)){
      return null;
    }
    const player = room.roomPlayers.find((p) => p.userId === userId);
    if (!player) {
      return null;
    }
    const message: RoomChatMessage = {
      id: this.nextMessageId++,
      userId,
      sender: player.username,
      content,
      createdAt: new Date().toISOString(),
    };
    room.messages.push(message);
    return message;
  }

    getRoom(userId: number): Room | undefined{
      for(const room of this.rooms.values()) {
        if (room.leftPlayers.has(userId)) {
          continue;
        }
        if(room.roomPlayers.some((roomPlayer) => {
          return roomPlayer.userId === userId;
          }))
            return room;
      }
      return undefined;
    }

    leaveRoom(userId: number): Room | null{
      const room = this.getRoom(userId);
      if(!room || room.leftPlayers.has(userId))
          return null;
      room.leftPlayers.add(userId);
      const player = this.players.get(userId);
      if (player) {
        player.status = 'idle';
      }
      if (room.leftPlayers.size === room.roomPlayers.length) {
        this.rooms.delete(room.roomId);
      }
      return room;
    }

    forfeitGame(userId: number): Room | null{
      const room = this.getRoom(userId);
      if (!room || room.roomStatus !== 'playing') {
        return null;
      }
      const player = room.roomPlayers.find(
        (player) => player.userId === userId,
      );
      const opponent = room.roomPlayers.find(
        (player) => player.userId !== userId,
      );
      if (!player || !opponent)
        return null;
      room.roomStatus = 'finished';
      room.roomResult = {
        winnerId: opponent.userId,
        winnerName: opponent.username,
        loserId: player.userId,
        loserName: player.username,
      }
      return room;
    }

    finishGame(roomId: string, result: RoomResult): Room | null {
      const room = this.rooms.get(roomId);
        if (!room || room.roomStatus !== 'playing') {
        return null;
      }
      room.roomStatus = 'finished';
      room.roomResult = result;
      return room;
    }

    getLobbyState() {
    return {
      players: Array.from(this.players.values()),
    };
  }
}
