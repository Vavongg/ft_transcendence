import { Controller, Post, Get, Delete, Req, HttpCode, ParseIntPipe, Param, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard, type JwtPayload } from '../auth/jwt-auth.guard';
import { FriendsService } from './friends.service';

type AuthRequest = Request & { user: JwtPayload };

@Controller('api/friends')
@UseGuards(JwtAuthGuard)
export class FriendsController {
    constructor(private readonly friends: FriendsService) {}

    @Get()
    overview(@Req() req: AuthRequest) {
        return this.friends.getFriendsBlocks(req.user.sub);
    }

    @Post('requests/:id')
    sendRequest( @Req() req: AuthRequest, @Param('id', ParseIntPipe) targetId: number) {
        return this.friends.sendRequest(req.user.sub, targetId);
    }

    @Post('requests/:id/accept')
    @HttpCode(200)
    acceptRequest( @Req() req: AuthRequest, @Param('id', ParseIntPipe) requesterId: number) {
        return this.friends.acceptRequest(req.user.sub, requesterId);
    }

    @Post('requests/:id/reject')
    @HttpCode(200)
    async rejectRequest( @Req() req: AuthRequest, @Param('id', ParseIntPipe) requesterId: number): Promise<void> {
        await this.friends.rejectRequest(req.user.sub, requesterId);
    }

    @Delete(':id')
    @HttpCode(204)
    async removeFriend( @Req() req: AuthRequest, @Param('id', ParseIntPipe) friendId: number): Promise<void> {
        await this.friends.removeFriend(req.user.sub, friendId);
    }

    @Post(':id/block')
    @HttpCode(204)
    async blockUser( @Req() req: AuthRequest, @Param('id', ParseIntPipe) targetId: number): Promise<void> {
        await this.friends.blockUser(req.user.sub, targetId);
    }

    @Delete(':id/block')
    @HttpCode(204)
    async unblockUser( @Req() req: AuthRequest, @Param('id', ParseIntPipe) targetId: number): Promise<void> {
        await this.friends.unblockUser(req.user.sub, targetId);
    }
}
