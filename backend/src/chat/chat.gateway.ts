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
import { socketAuthMiddleware, type SocketUser } from '../auth/socket-auth';
import { Server, Socket} from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { CreateMessageDto } from './dto/create-message.dto';
import { ChatService } from './chat.service';
import { UsePipes, ValidationPipe } from '@nestjs/common';

@UsePipes(new ValidationPipe({ whitelist: true, transform: true }))
@WebSocketGateway({cors: {origin:'*'}})
export class ChatGateway implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect{
    constructor (
        private ChatService: ChatService,
        private readonly jwt: JwtService,
    ){}
    @WebSocketServer()
    server: Server;
    afterInit(server: Server) {
        server.use(socketAuthMiddleware(this.jwt));
    }

    private readonly activeChatSockets = new Map<number, string>();
    handleConnection(client: Socket) {
        const user = client.data.user as SocketUser | undefined;
        if (!user) {
            client.disconnect();
            return;
        }
        const previousId = this.activeChatSockets.get(user.userId);
        this.activeChatSockets.set(user.userId, client.id);
        if (previousId && previousId !== client.id) {
            const previous = this.server.sockets.sockets.get(previousId);
            if (previous) {
                previous.emit('session:replaced', {reason: 'ACCOUNT_CONNECTED_ELSEWHERE',});
                previous.disconnect(true);
            }
        } 
        void client.join('general');
        console.log(`Client connecté :${client.id} ${user.username}`);
        client.emit('chat:history', this.ChatService.history());
        this.server.to('general').emit('chat:notification', `${user.username} joined the chat`);
    }

    handleDisconnect(client: Socket) {
        const user = client.data.user as SocketUser | undefined;
        const username = user?.username ?? client.id;
        if (!user) {
            return;
        }
        if (this.activeChatSockets.get(user.userId) !== client.id) {
            return;
        }
        this.activeChatSockets.delete(user.userId);
        console.log(`Client déconnecté : ${username}`);
        this.server.to('general').emit('chat:notification', `${username} left the chat`);
    }

    @SubscribeMessage('chat:send')
    async handleMessage(
        @ConnectedSocket() client: Socket,
        @MessageBody() dto: CreateMessageDto
    ){
        const user = client.data.user as SocketUser | undefined;
        if (!user) {
            client.disconnect();
            return;
        }
        const content = dto.content?.trim();
        if (!content || content.length > 1000) {
            client.emit('chat:error', {
                code: 'INVALID_MESSAGE',
                message: 'Message vide ou trop long (1000 max)',
            });
            return;
        }
        const message = this.ChatService.createMessage(user.username, content);
        this.server.to('general').emit('chat:message', message);
    }
}
