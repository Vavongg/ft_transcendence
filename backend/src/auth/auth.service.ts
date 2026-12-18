import {
  compare,
  hash,
} from 'bcrypt';
import type { Response } from 'express';

import {
  ConflictException,
  Injectable,
  UnauthorizedException,
  ForbiddenException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';

import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { EditPasswordDto } from './dto/editPassword.dto';
import { GoogleProfile } from './google-auth';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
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
    const username = dto.username.trim();
    const user = await this.prisma.user.findUnique({
      where: { username: username },
      select: {
        id: true,
        username: true,
        password: true,
        email: true,
        avatar: true,
      },
    });
    if (!user || !user.password) {
      throw new UnauthorizedException('Invalid credentials');
    }
    const isPasswordValid = await compare(dto.password, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    await this.issueAccessTokenCookie(user, user.username, res);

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
      where: { email: googleUser.email },
      select: { id: true, username: true, email: true, avatar: true },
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
          username: uniqueUsername,
          email: googleUser.email,
          avatar: googleUser.avatar,
        },
        select: {
          id: true,
          username: true,
          email: true,
          avatar: true,
        },
      });
    }

    await this.issueAccessTokenCookie(user, user.username, res);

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
      where: { email: fortyTwoUser.email },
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
    await this.issueAccessTokenCookie(user, user.username, res);

    return {
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
      },
    };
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
      where:{ id: userId },
      select: { id: true, password:true},
    });
    if (!user) {
      throw new UnauthorizedException('User not found'); 
    }
    if(!user.password){
      throw new ForbiddenException('Password login is not enabled for this account');
    }
    const isPasswordValid = await compare(dto.currentPassword, user.password);
    if (!isPasswordValid) {
      throw new UnauthorizedException('Password incorrect');
    }
    const isSamePassword = await compare(dto.newPassword, user.password);
    if(isSamePassword){
      throw new ForbiddenException('Invalid new password');
    }
    const newPassword = await hash(dto.newPassword, 12);
    try {
      const user = await this.prisma.user.update({
        where: { id: userId},
        data: { password: newPassword},
        select: {id: true, username: true},
      });
    } 
    catch (error) {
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

  private async issueAccessTokenCookie(
    user: { id: number; username: string },
    username: string,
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
