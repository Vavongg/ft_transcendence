import { Controller, Get, Req, ParseIntPipe, Param, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard, type JwtPayload } from '../auth/jwt-auth.guard';
import { UsersService } from './users.service';

type AuthRequest = Request & { user: JwtPayload };

@Controller('api/users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
    me(@Req() req: AuthRequest) {
        return this.users.getMe(req.user.sub);
  }

  @Get()
    list(@Req() req: AuthRequest) {
        return this.users.listUsers(req.user.sub);
  }

  @Get(':id')
    getOneUser( @Req() req: AuthRequest, @Param('id', ParseIntPipe) id: number) {
    return this.users.getUser(req.user.sub, id);
  }
}