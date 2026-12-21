import { Strategy as PassportCoreStrategy } from 'passport';
import Strategy from 'passport-42';

import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';

export type FortyTwoProfile = {
  fortyTwoId: string;
  username: string;
  email: string;
  avatar: string | null;
};


// Masque les types non exporté de passport-42
type StrategyConstructor = new (...args: any[]) => PassportCoreStrategy;

const FortyTwoBaseStrategy = PassportStrategy(
  Strategy as unknown as StrategyConstructor,
  '42',
);

@Injectable()
export class FortyTwoStrategy extends FortyTwoBaseStrategy {
  constructor() {
    super({
      clientID: process.env.FORTYTWO_CLIENT_ID!,
      clientSecret: process.env.FORTYTWO_CLIENT_SECRET!,
      callbackURL: process.env.FORTYTWO_CALLBACK_URL!,
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: {
      id: number;
      login?: string;
      email?: string;
      image?: { link?: string; version?: { medium?: string } };
      _json?: {
        id?: number;
        login?: string;
        email?: string;
        image?: { link?: string };
      };
    },
  ): FortyTwoProfile {
    const rawEmail = profile.email ?? profile._json?.email;
    const email = rawEmail?.trim().toLowerCase();
    if (!email) {
      throw new UnauthorizedException('Email not found in 42 profile');
    }

    const login =
      profile.login ?? profile._json?.login ?? email.split('@')[0] ?? 'student';
    const cleanedUserName =
      login.replace(/[^a-zA-Z0-9]/g, '').slice(0, 30) || 'student';
    const username = profile.login?.trim() || email.split('@')[0];
    const avatar = profile.image?.link || null;
    profile._json?.image?.link || null;
    profile.image?.version?.medium || null;
    null;

    return {
      fortyTwoId: String(profile.id ?? profile._json?.id ?? email),
      email,
      username: cleanedUserName,
      avatar,
    };
  }
}
