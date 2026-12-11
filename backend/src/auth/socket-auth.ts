import { Socket } from 'socket.io';
import { JwtService } from "@nestjs/jwt";
import type { JwtPayload } from './jwt-auth.guard';

export type SocketUser = {
  userId: number;
  username: string;
};

export function readCookie(header: string | undefined, name: string): string | undefined{
    if (!header) {
        return (undefined);
    }
    const parts = header.split(';');
    for (const part of parts){
        const cookie = part.trim();
        const prefix = `${name}=`;
        if(cookie.startsWith(prefix)){
            return cookie.slice(prefix.length);
        }
    }
    return undefined;
}

export function socketAuthMiddleware(jwt: JwtService) {
  return async (socket: Socket, next: (err?: Error) => void) => {
    try {
      socket.data.user = await authenticateSocket(socket, jwt);
      next();
    } catch {
      next(new Error('Unauthorized'));
    }
  };
}

export async function authenticateSocket( socket: Socket, jwt: JwtService,): Promise<SocketUser>{
    const token = readCookie(socket.handshake.headers.cookie,'access_token',);
    if (!token) {
        throw(new Error('Unauthorized'));
        }
        try {
            const payload = await jwt.verifyAsync<JwtPayload>(token);
            if (typeof payload.sub !== 'number' || typeof payload.username !== 'string') {
                throw(new Error('Unauthorized'));
            }
           const user: SocketUser = {
                userId: payload.sub,
                username: payload.username,
            };
            return(user);
        } 
        catch {
        throw(new Error('Unauthorized'));
    }
}