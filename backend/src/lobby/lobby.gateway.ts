import {
    WebSocketGateway,
    WebSocketServer,
    OnGatewayInit,
    OnGatewayConnection,
    OnGatewayDisconnect,
    SubscribeMessage,
    ConnectedSocket,
    MessageBody,
} from '@nestjs/websockets';
import { OnModuleDestroy } from '@nestjs/common';
import { JwtService } from "@nestjs/jwt";
import { LobbyService } from './lobby.service';
import { Namespace, Socket } from 'socket.io';
import { socketAuthMiddleware, type SocketUser  } from '../auth/socket-auth';
import type { Room } from './lobby.service';
import { CreateMessageDto } from '../chat/dto/create-message.dto';
import { GameStubService } from '../game-stub/game-stub.service' // DEBUG GPT game, a remplacer par le vrai jeu
import { GameService } from '../game/game.service';
import type { BattleEndEvent } from '../game/game.service';

@WebSocketGateway({ namespace: '/lobby', cors: {origin:'*'}})
export class LobbyGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect, OnModuleDestroy{
    constructor (
        private readonly jwt: JwtService,
        private readonly lobbyService: LobbyService,
        private readonly gameStub: GameStubService, // DEBUG GPT game, a remplacer par le vrai jeu
        private readonly game: GameService,
    ){
        // Le vrai jeu (module game) remplace le faux jeu quand LOBBY_REAL_GAME=true.
        // Désactivé par défaut tant que le front n'a pas d'écran de combat.
        this.useRealGame = process.env.LOBBY_REAL_GAME === 'true';
        this.unsubscribeBattleEnd = this.game.onBattleEnd((event) => this.handleBattleEnd(event));
    }
    private readonly useRealGame: boolean;
    private readonly unsubscribeBattleEnd: () => void;

    onModuleDestroy() {
        this.unsubscribeBattleEnd();
    }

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
            const finished = this.forfeit(user.userId);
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
            const finished = this.forfeit(user.userId);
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
        if (!room) {
            return;
        }
        if (this.useRealGame) {
            if (!this.startRealGame(room)) {
                return; // combat impossible : la room est annulée, personne n'est prévenu d'un match
            }
            this.emitMatchFound(room, true);
            return;
        }
        this.emitMatchFound(room, false);
        this.startStubGame(room);  // DEBUG GPT game, a remplacer par le vrai jeu
    }

    // Lance le vrai combat (module game). Renvoie false et annule la room si ce n'est pas possible
    // (par exemple un joueur déjà en combat via la file de /game).
    private startRealGame(room: Room): boolean {
        const [first, second] = room.roomPlayers;
        const started = first && second ? this.game.startBattle(first, second) : null;
        if (started?.ok) {
            return true;
        }
        console.warn(`Combat impossible pour la room ${room.roomId} : ${started ? started.code : 'room incomplète'}`);
        for (const player of room.roomPlayers) {
            this.lobbyService.leaveRoom(player.userId); // remet le joueur en 'idle' et supprime la room
            const socket = this.socketOf(player.userId);
            socket?.emit('lobby:error', { message: 'Impossible de lancer le combat, réessaie.' });
        }
        this.server.emit('lobby:state', this.lobbyService.getLobbyState());
        return false;
    }

    // Fin d'un vrai combat : ferme la room correspondante et prévient les joueurs (game:end).
    private handleBattleEnd(event: BattleEndEvent) {
        const room = this.lobbyService.getRoom(event.userIds[0]) ?? this.lobbyService.getRoom(event.userIds[1]);
        if (!room || room.roomStatus !== 'playing') {
            return; // combat lancé hors lobby (file de /game) ou room déjà fermée
        }
        const names = new Map(room.roomPlayers.map((p) => [p.userId, p.username]));
        const draw = event.winnerId === null || event.loserId === null;
        const winnerId = event.winnerId ?? room.roomPlayers[0].userId;
        const loserId = event.loserId ?? room.roomPlayers[1].userId;
        const finished = this.lobbyService.finishGame(room.roomId, {
            winnerId,
            winnerName: names.get(winnerId) ?? '',
            loserId,
            loserName: names.get(loserId) ?? '',
            ...(draw ? { draw: true } : {}),
        });
        if (finished) {
            this.notifyGameEnd(finished);
        }
    }

    @SubscribeMessage('room:chat:send')
    handleRoomChatSend(
    @ConnectedSocket() client: Socket,
    @MessageBody() dto: CreateMessageDto
    ){
        const user = client.data.user as SocketUser | undefined;
            if (!user) {
                return;
        }
        const room = this.lobbyService.getRoom(user.userId);
        if (!room) {
            return;
        }
        const content = typeof dto?.content === 'string' ? dto.content.trim() : '';
        if (!content || content.length > 1000) {
            client.emit('room:chat:error', {
                code: 'INVALID_MESSAGE',
                message: 'Message vide ou trop long (1000 max)',
            });
            return;
        }
        const message = this.lobbyService.addRoomMessage(room.roomId, user.userId, content);
        if (!message) {
            return;
        }
        for (const player of room.roomPlayers) {
            if (room.leftPlayers.has(player.userId)) {
                continue;
            }
            this.socketOf(player.userId)?.emit('room:chat:message', {roomId: room.roomId, message});
        }
    }

    // Abandon d'un joueur dans une partie en cours. Avec le vrai jeu, c'est GameService qui termine
    // le combat (et handleBattleEnd prévient les joueurs) : on renvoie alors null.
    private forfeit(userId: number): Room | null {
        if (this.useRealGame) {
            const forfeited = this.game.forfeit(userId);
            if (forfeited.ok) {
                return null;
            }
        }
        return this.lobbyService.forfeitGame(userId);
    }

    private socketOf(userId: number): Socket | undefined {
        const socketId = this.activeLobbySockets.get(userId);
        return socketId ? this.server.sockets.get(socketId) : undefined;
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

    // realGame: indique au front qu'un vrai combat l'attend sur /game (page /arena) et non sur la room de debug
    private emitMatchFound(room: Room, realGame: boolean){
        for(const player of room.roomPlayers){
            const socketId = this.activeLobbySockets.get(player.userId);
            if(socketId) {
                const socket = this.server.sockets.get(socketId);
                if(socket){
                    socket.emit('matchmaking:found', { ...room, realGame });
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
        const room = this.forfeit(client.data.user.userId);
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
            const finished = this.forfeit(user.userId);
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
