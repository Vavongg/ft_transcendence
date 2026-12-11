import {
    WebSocketGateway,
    WebSocketServer,
    OnGatewayInit,
    OnGatewayConnection,
    OnGatewayDisconnect,
    SubscribeMessage,
    ConnectedSocket,
} from '@nestjs/websockets';
import { JwtService } from "@nestjs/jwt";
import { LobbyService } from './lobby.service';
import { Namespace, Socket } from 'socket.io';
import { socketAuthMiddleware, type SocketUser  } from '../auth/socket-auth';
import type { Room } from './lobby.service';
import { GameStubService } from '../game-stub/game-stub.service' // DEBUG GPT game, a remplacer par le vrai jeu

@WebSocketGateway({ namespace: '/lobby', cors: {origin:'*'}})
export class LobbyGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect{
    constructor (
        private readonly jwt: JwtService,
        private readonly lobbyService: LobbyService,
        private readonly gameStub: GameStubService, // DEBUG GPT game, a remplacer par le vrai jeu
    ){}
    @WebSocketServer()
    server: Namespace;
    afterInit(server: Namespace) {
            server.use(socketAuthMiddleware(this.jwt));
    }

    private readonly activeLobbySockets = new Map<number, string>();
    handleConnection(client: Socket) {
        const user = client.data.user as SocketUser | undefined;
        if (!user) {
            client.disconnect();
            return;
        }
        const previousId = this.activeLobbySockets.get(user.userId); //recupere ancien socket
        this.activeLobbySockets.set(user.userId, client.id); // update le nouveau socket 
        const room = this.lobbyService.getRoom(user.userId);
        if (room?.roomStatus === 'playing') {
            const finished = this.lobbyService.forfeitGame(user.userId);
            this.lobbyService.leaveRoom(user.userId);
            if (finished) {
                this.notifyGameEnd(finished);
            }
        }
        else{
            this.lobbyService.leaveRoom(user.userId);
        }
        this.lobbyService.cancelMatchmaking(user.userId);
        if (previousId && previousId !== client.id) {
            const previous = this.server.sockets.get(previousId);
            if (previous) {
                previous.emit('session:replaced', {reason: 'ACCOUNT_CONNECTED_ELSEWHERE'});
                previous.disconnect(true);
            }
        }
        console.log(`Client connecté :${client.id} ${user.username}`);
        const lobbyState = this.lobbyService.addPlayer(user.userId, user.username);
        this.server.emit('lobby:state', lobbyState);
    }

    handleDisconnect(client: Socket) {
        const user = client.data.user as SocketUser | undefined;
        const username = user?.username ?? client.id;
        if (!user) {
            return;
        }
        if (this.activeLobbySockets.get(user.userId) !== client.id) { //evite qu'un ancien user deco un nouveau
            return;
        }
        this.lobbyService.cancelMatchmaking(user.userId);
        this.activeLobbySockets.delete(user.userId);
        const room = this.lobbyService.getRoom(user.userId);
        if (room?.roomStatus === 'playing') {
            const finished = this.lobbyService.forfeitGame(user.userId);
            this.lobbyService.leaveRoom(user.userId);
            if (finished) {
                this.notifyGameEnd(finished);
            }
        }
        else {
            this.lobbyService.leaveRoom(user.userId);
        }
        const lobbyState = this.lobbyService.removePlayer(user.userId);
        this.server.emit('lobby:state', lobbyState);
        console.log(`Client déconnecté : ${username}`);
    }

    @SubscribeMessage('lobby:get') // au cas ou il y a besoin d'une resynchronosation
    handleLobbyGet(@ConnectedSocket() client: Socket) {
        client.emit('lobby:state', this.lobbyService.getLobbyState());
    }

    @SubscribeMessage('matchmaking:start')
    handleMatchmakingStart(@ConnectedSocket() client: Socket){
        const user = client.data.user as SocketUser | undefined;
        if (!user) {
            return;
        }
        const room = this.lobbyService.startMatchmaking(user.userId);
        this.server.emit('lobby:state', this.lobbyService.getLobbyState());
        if (room) {
            this.emitMatchFound(room);
             this.startStubGame(room);  // DEBUG GPT game, a remplacer par le vrai jeu
        }
    }

    private startStubGame(room: Room) { // DEBUG GPT game, a remplacer par le vrai jeu
        const [first, second] = room.roomPlayers;
        if (!first || !second) {
            return;
        }
        this.gameStub.start(room.roomId, [first, second], (result) => {
        const finished = this.lobbyService.finishGame(room.roomId, result);
        if (finished) {
            this.notifyGameEnd(finished);
        }
    });
    }

    @SubscribeMessage('matchmaking:cancel')
    handleMatchmakingCancel(@ConnectedSocket() client: Socket) {
        const user = client.data.user as SocketUser | undefined;
        if (!user) {
            return;
        }
        if (this.lobbyService.cancelMatchmaking(user.userId)) {
            this.server.emit('lobby:state', this.lobbyService.getLobbyState());
        }
    }

    private emitMatchFound(room: Room){
        for(const player of room.roomPlayers){
            const socketId = this.activeLobbySockets.get(player.userId);
            if(socketId) {
                const socket = this.server.sockets.get(socketId);
                if(socket){
                    socket.emit('matchmaking:found', room);
                }
            }
        }
    }

    @SubscribeMessage('game:forfait')
    handleGameForfait(@ConnectedSocket() client: Socket){
        const user = client.data.user as SocketUser | undefined;
        if (!user) {
            return;
        }
        const room = this.lobbyService.forfeitGame(client.data.user.userId);
        if (room) {
            this.notifyGameEnd(room);
        }
    }

    @SubscribeMessage('room:leave')
    handleLeaveRoom(@ConnectedSocket() client: Socket) {
        const user = client.data.user as SocketUser | undefined;
        if (!user) {
            return;
        }
        const room = this.lobbyService.getRoom(user.userId);
        if (room?.roomStatus === 'playing') {
            const finished = this.lobbyService.forfeitGame(user.userId);
            this.lobbyService.leaveRoom(user.userId);
            if (finished) {
                this.notifyGameEnd(finished);
            }
        }
        else {
            this.lobbyService.leaveRoom(user.userId);
        }
        this.server.emit('lobby:state', this.lobbyService.getLobbyState());
    }

    private notifyGameEnd(room: Room){
        if (!room.roomResult) {
            return;
        }
        for( const player of room.roomPlayers){
            if(room.leftPlayers.has(player.userId)) {
                continue;
            }
            const socketId = this.activeLobbySockets.get(player.userId);
            if(socketId) {
                const socket = this.server.sockets.get(socketId);
                if(socket){
                    socket.emit('game:end', {roomId: room.roomId, result: room.roomResult})
                }
            }
        }
    }
}
