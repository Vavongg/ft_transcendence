import type {
  Request,
  Response,
} from 'express';

import {
  Body,
  Controller,
  Get,
  HttpCode,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

import { FortyTwoProfile } from './42-auth';
import { AuthService } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { EditPasswordDto } from './dto/editPassword.dto';
import { GoogleProfile } from './google-auth';
import {
  JwtAuthGuard,
  type JwtPayload,
} from './jwt-auth.guard';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post('login')
  @HttpCode(200) // pour ok car envoie 201 par defaut pour les post (2O1: created)
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    // header Set-cookie
    // Vérifie identifiants, signe le JWT, pose le cookie HttpOnly sur `res`
    return this.authService.login(dto, res);
  }

  @Get('google')
  @UseGuards(AuthGuard('google'))
  googleAuth(): void {
    // Rediction vers Google pour l'authentification
  }

  @Get('google/callback')
  @UseGuards(AuthGuard('google'))
  async googlecallBack(
    @Req() req: Request & { user: GoogleProfile },
    @Res() res: Response,
  ) {
    await this.authService.loginWithGoogle(req.user, res);
    const frontendUrl = process.env.FRONTEND_URL || 'https://localhost:5173';
    return res.redirect(`${frontendUrl}/login?googleAuth=success`);
  }

  @Get('42')
  @UseGuards(AuthGuard('42'))
  fortyTwoAuth(): void {
    // Redirection vers 42 pour l'authentification
  }

  @Get('42/callback')
  @UseGuards(AuthGuard('42'))
  async fortyTwoCallBack(
    @Req() req: Request & { user: FortyTwoProfile },
    @Res() res: Response,
  ) {
    await this.authService.loginWith42(req.user, res);
    const frontendUrl = process.env.FRONTEND_URL || 'https://localhost:5173';
    return res.redirect(`${frontendUrl}/login?fortyTwoAuth=success`);
  }

  @Post('logout')
  @HttpCode(204)
  logout(@Res({ passthrough: true }) res: Response): void {
    res.clearCookie('access_token', { path: '/' });
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Req() req: Request & { user: JwtPayload }) {
    return this.authService.me(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me/editPassword')
  @HttpCode(204)
  async editPassword(@Req() req: Request & { user: JwtPayload }, @Body() dto: EditPasswordDto): Promise<void>  {
      return this.authService.editPassword(req.user.sub, dto);
  }
}
