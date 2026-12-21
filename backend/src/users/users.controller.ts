import { Controller, Get, Req, Res, ParseIntPipe, Param, Body, Patch, Post, UseGuards, UploadedFile, UseInterceptors } from '@nestjs/common';
import type { Request, Response } from 'express';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { JwtAuthGuard, type JwtPayload } from '../auth/jwt-auth.guard';
import { UsersService } from './users.service';
import { MAX_AVATAR_SIZE, type AvatarUpload } from './avatar';
import { FileInterceptor } from '@nestjs/platform-express';


type AuthRequest = Request & { user: JwtPayload };

@Controller('api/users')
@UseGuards(JwtAuthGuard)
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get('me')
    me(@Req() req: AuthRequest) {
        return this.users.getMe(req.user.sub);
  }

  @Patch('me')
  updateMe(@Req() req: AuthRequest, @Body() dto: UpdateProfileDto) {
    return this.users.updateMe(req.user.sub, dto);
  }

  @Post('me/avatar')
  @UseInterceptors(FileInterceptor('avatar', { limits: { fileSize: MAX_AVATAR_SIZE }}))
  uploadAvatar( @Req() req: AuthRequest, @UploadedFile() file: AvatarUpload | undefined,) {
    return this.users.updateAvatar(req.user.sub, file);
  }

  @Get('avatar/:filename')
  getAvatar(@Param('filename') filename: string, @Res() res: Response): void {
  const filePath = this.users.getAvatarPath(filename);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.sendFile(filePath);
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