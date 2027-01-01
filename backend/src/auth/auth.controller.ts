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
  Query,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Throttle } from '@nestjs/throttler';

import { FortyTwoProfile } from './42-auth';
import { AuthService } from './auth.service';
import { EditPasswordDto } from './dto/editPassword.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { TwoFactorDto } from './dto/twoFactor.dto';
import { GoogleProfile } from './google-auth';
import {
  JwtAuthGuard,
  type JwtPayload,
} from './jwt-auth.guard';

@Controller('api/auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Throttle({ default: { ttl: 60000, limit: 10 } }) // Limite à 10 requêtes par minute pour la route de register
  @Post('register')
  async register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Throttle({ default: { ttl: 60000, limit: 10 } }) // Limite à 10 requêtes par minute pour la route de login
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
    const result = await this.authService.loginWithGoogle(req.user, res);
    const frontendUrl = process.env.FRONTEND_URL || 'https://localhost:5173';
    const status = 'requiresTwoFactor' in result ? '2fa' : 'success';
    return res.redirect(`${frontendUrl}/login?googleAuth=${status}`);
  }

  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('2fa/verify')
  @HttpCode(200)
  async verifyTwoFactor(
    @Req() req: Request,
    @Body() dto: TwoFactorDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.authService.verifyGoogleTwoFactor(
      req.cookies?.two_factor_token,
      dto.code,
      res,
    );
  }

  // Lier le compte à un compte Google
  @UseGuards(JwtAuthGuard)
  @Get('google/link')
  async googleLinkAuthRedirect(
    @Req() req: Request & { user: JwtPayload },
    @Res() res: Response,
  ): Promise<void> {
    const state = await this.authService.createGoogleLinkAccount(req.user.sub);
    const passport = (await import('passport')).default;

    passport.authenticate('google-link', {
      state,
      session: false,
    })(req, res, () => undefined);
  }

  @Get('google/link/callback')
  @UseGuards(AuthGuard('google-link'))
  async googleLinkCallBack(
    @Req() req: Request & { user: GoogleProfile },
    @Query('state') state: string | undefined,
    @Res() res: Response,
  ) {
    const frontendUrl = process.env.FRONTEND_URL || 'https://localhost:5173';
    try {
      const { sub } = await this.authService.verifyGoogleLink(state);
      await this.authService.linkGoogleAccount(sub, req.user);
      return res.redirect(`${frontendUrl}/login?googleLinkAuth=success`);
    } catch {
      return res.redirect(`${frontendUrl}/login?googleLinkAuth=error`);
    }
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
    this.authService.logout(res);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async me(@Req() req: Request & { user: JwtPayload }) {
    return this.authService.me(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('me/editPassword')
  @HttpCode(204)
  async editPassword(
    @Req() req: Request & { user: JwtPayload },
    @Body() dto: EditPasswordDto,
  ): Promise<void> {
    return this.authService.editPassword(req.user.sub, dto);
  }
}
