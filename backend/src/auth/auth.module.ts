import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';

import { PrismaModule } from '../prisma/prisma.module';
import { FortyTwoStrategy } from './42-auth';
import { AuthMailService } from './auth-mail';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import {
  GoogleLinkStrategy,
  GoogleStrategy,
} from './google-auth';
import { JwtAuthGuard } from './jwt-auth.guard';

const jwtSecret = process.env.JWT_SECRET; //process: environnement du systeme
if (!jwtSecret) {
  throw new Error('JWT_SECRET is missing in backend/.env');
}

@Module({
  imports: [
    PrismaModule,
    JwtModule.register({
      global: true,
      secret: jwtSecret,
      signOptions: { expiresIn: '5h'}, // penser a ajotuer un refresh token pour eviter la deconexion de l'user au bout d'1h
    })
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, GoogleStrategy, GoogleLinkStrategy, FortyTwoStrategy, AuthMailService],
})
export class AuthModule {}
