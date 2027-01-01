import {
  compare,
  hash,
} from 'bcrypt';
import * as crypto from 'crypto';
import { type Response } from 'express';

import {
  ConflictException,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { PrismaService } from '../prisma/prisma.service';
import { AuthMailService } from './auth-mail';
import { EditPasswordDto } from './dto/editPassword.dto';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { GoogleProfile } from './google-auth';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly authMail: AuthMailService,
  ) {}
  async register(dto: RegisterDto) {
    const username = dto.username.trim();
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ username: username }, { email: email }],
      },
      select: { id: true, username: true, email: true },
    });
    if (existing) {
      throw new ConflictException('Username or email already used'); //class qui contient deja le status code erreur
    }
    const password = await hash(dto.password, 12);
    try {
      // eviter deux requetes simultanée
      const user = await this.prisma.user.create({
        data: {
          username,
          email,
          password,
        },
        select: {
          id: true,
          username: true,
          email: true,
          avatar: true,
          isOnline: true,
          createdAt: true,
          updatedAt: true,
        },
      });
      return { user };
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('Username or email already used');
      }
      throw error;
    }
  }

  async login(dto: LoginDto, res: Response) {
    const email = dto.email.trim().toLocaleLowerCase();
    const user = await this.prisma.user.findUnique({
      where: { email: email },
      select: {
        id: true,
        username: true,
        password: true,
        email: true,
        avatar: true,
        twoFactorEnabled: true,
      },
    });
    if (!user || !user.password) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const isPasswordValid = await compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.issueAccessTokenCookie(user, res);

    return {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
      },
    };
  }

  async loginWithGoogle(googleUser: GoogleProfile, res: Response) {
    let user = await this.prisma.user.findUnique({
      where: { googleId: googleUser.googleId },
      select: {
        id: true,
        username: true,
        email: true,
        avatar: true,
        twoFactorEnabled: true,
      },
    });
    if (!user) {
      const baseUsername = googleUser.username.slice(0, 28); // Limite à 28 caractères pour permettre l'ajout d'un suffixe
      let uniqueUsername = baseUsername;
      let suffix = 1;
      while (
        await this.prisma.user.findUnique({
          where: { username: uniqueUsername },
          select: { id: true }, // Vérifie si l'ID existe
        })
      ) {
        uniqueUsername = `${baseUsername.slice(0, 28)}${suffix}`;
        suffix++;
      }

      user = await this.prisma.user.create({
        data: {
          googleId: googleUser.googleId,
          username: uniqueUsername,
          email: googleUser.email,
          avatar: googleUser.avatar,
        },
        select: {
          id: true,
          username: true,
          email: true,
          avatar: true,
          twoFactorEnabled: true,
        },
      });
    }

    if (user.twoFactorEnabled) {
      return this.startGoogleTwoFactorChallenge(user, res);
    }

    await this.issueAccessTokenCookie(user, res);

    return {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
      },
    };
  }

  async loginWith42(
    fortyTwoUser: {
      fortyTwoId: string;
      username: string;
      email: string;
      avatar: string | null;
    },
    res: Response,
  ) {
    let user = await this.prisma.user.findUnique({
      where: { fortyTwoId: fortyTwoUser.fortyTwoId },
      select: { id: true, username: true, email: true, avatar: true },
    });
    if (!user) {
      const baseUsername = fortyTwoUser.username.slice(0, 28);
      let uniqueUsername = baseUsername;
      let suffix = 1;
      while (
        await this.prisma.user.findUnique({
          where: { username: uniqueUsername },
          select: { id: true }, // Vérifie si l'ID existe
        })
      ) {
        uniqueUsername = `${baseUsername.slice(0, 28)}${suffix}`;
        suffix++;
      }

      user = await this.prisma.user.create({
        data: {
          fortyTwoId: fortyTwoUser.fortyTwoId,
          username: uniqueUsername,
          email: fortyTwoUser.email,
          avatar: fortyTwoUser.avatar,
        },
        select: {
          id: true,
          username: true,
          email: true,
          avatar: true,
        },
      });
    }
    await this.issueAccessTokenCookie(user, res);

    return {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
      },
    };
  }

  async createGoogleLinkAccount(userId: number): Promise<string> {
    return this.jwt.signAsync(
      { sub: userId, purpose: 'link-google' },
      { expiresIn: '5m' },
    );
  }

  async verifyGoogleLink(state: string | undefined): Promise<{ sub: number }> {
    if (!state) {
      throw new UnauthorizedException('Missing Oauth link state');
    }
    try {
      const payload = await this.jwt.verifyAsync<{
        sub: number;
        purpose?: string;
      }>(state);
      if (
        payload.purpose !== 'link-google' ||
        typeof payload.sub !== 'number'
      ) {
        throw new UnauthorizedException('Invalid Oauth link parameter');
      }
      return { sub: payload.sub };
    } catch {
      throw new UnauthorizedException(
        'Invalid or expired Oauth link parameter',
      );
    }
  }

  async linkGoogleAccount(userId: number, googleUser: GoogleProfile) {
    const existingUser = await this.prisma.user.findUnique({
      where: { googleId: googleUser.googleId },
      select: { id: true },
    });
    if (existingUser && existingUser.id !== userId) {
      throw new ConflictException(
        'Google account already linked to another user',
      );
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { googleId: googleUser.googleId },
      select: {
        id: true,
        username: true,
        email: true,
        googleId: true,
      },
    });

    return { user: user };
  }

  async me(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        username: true,
        email: true,
        avatar: true,
      },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    return { user };
  }

  async editPassword(userId: number, dto: EditPasswordDto) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, password: true },
    });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }
    if (!user.password) {
      throw new ForbiddenException(
        'Password login is not enabled for this account',
      );
    }
    const isPasswordValid = await compare(dto.currentPassword, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Password incorrect');
    }
    const isSamePassword = await compare(dto.newPassword, user.password);
    if (isSamePassword) {
      throw new UnauthorizedException('Invalid new password');
    }
    const newPassword = await hash(dto.newPassword, 12);
    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: { password: newPassword },
        select: { id: true, username: true },
      });
    } catch (error) {
      if (
        typeof error === 'object' &&
        error !== null &&
        'code' in error &&
        error.code === 'P2002'
      ) {
        throw new ConflictException('');
      }
      throw error;
    }
    // valider le password, return juste msg!
  }

  logout(res: Response) {
    res.clearCookie('access_token', {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
    });
  }

  private async startGoogleTwoFactorChallenge(
    user: { id: number; email: string },
    res: Response,
  ) {
    const code = String(crypto.randomInt(100000, 1000000));
    const otpHash = crypto.createHash('sha256').update(code).digest('hex');
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000); // pour 5 min

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorOtpHash: otpHash,
        twoFactorOtpExpires: expiresAt,
        twoFactorOtpAttempts: 0,
      },
    });

    await this.authMail.sendMail(user.email, code);

    const challengeToken = await this.jwt.signAsync(
      { sub: user.id, purpose: '2fa-google' },
      { expiresIn: '5m' },
    );

    res.cookie('two_factor_token', challengeToken, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/api/auth/2fa',
      maxAge: 5 * 60 * 60 * 1000,
    });

    return { requiresTwoFactor: true as const };
  }

  async verifyGoogleTwoFactor(
    challengeToken: string | undefined,
    code: string,
    res: Response,
  ) {
    if (!challengeToken) {
      throw new UnauthorizedException('Missing 2FA challenge');
    }

    let payload: { sub: number; purpose?: string };
    try {
      payload = await this.jwt.verifyAsync<{ sub: number; purpose?: string }>(
        challengeToken,
      );
    } catch {
      throw new UnauthorizedException('Invalid 2FA challenge');
    }
    if (payload.purpose !== '2fa-google' || typeof payload.sub !== 'number') {
      throw new UnauthorizedException('Invalid 2FA challenge');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        username: true,
        email: true,
        twoFactorEnabled: true,
        twoFactorOtpHash: true,
        twoFactorOtpExpires: true,
        twoFactorOtpAttempts: true,
      },
    });

    if (
      !user ||
      !user.twoFactorEnabled ||
      !user.twoFactorOtpHash ||
      !user.twoFactorOtpExpires
    ) {
      throw new UnauthorizedException('2FA is not pending');
    }

    if (user.twoFactorOtpAttempts >= 5)
      throw new UnauthorizedException('Too many 2FA attempts');
    const expiresAt = user.twoFactorOtpExpires
      ? new Date(user.twoFactorOtpExpires)
      : null;
    if (!expiresAt || expiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('2FA code expired');
    }

    const incomingHash = crypto
      .createHash('sha256')
      .update(code.trim())
      .digest('hex');

    if (incomingHash !== user.twoFactorOtpHash) {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { twoFactorOtpAttempts: { increment: 1 } },
      });
      throw new UnauthorizedException('Invalid 2FA code');
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        twoFactorOtpHash: null,
        twoFactorOtpExpires: null,
        twoFactorOtpAttempts: 0,
      },
    });

    res.clearCookie('two_factor_token', { path: '/api/auth/2fa' });
    await this.issueAccessTokenCookie(user, res);

    return {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
      },
    };
  }

  private async issueAccessTokenCookie(
    user: { id: number; username: string },
    res: Response,
  ): Promise<void> {
    const token = await this.jwt.signAsync({
      sub: user.id,
      username: user.username,
    });
    res.cookie('access_token', token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: 5 * 60 * 60 * 1000, // //expiration du cookie dans 5h comme Json Websocket token (JWT). garder cohérent avec token jwt
    }); //envoie automatique de cookie au navigateur sans passer par return
  }
}
