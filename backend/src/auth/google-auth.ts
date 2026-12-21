import { Strategy } from 'passport-google-oauth20';

import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';

import { AuthService } from './auth.service';

export type GoogleProfile = {
  googleId: string;
  email: string;
  username: string;
  avatar: string | null;
};

function parseGoogleProfile(profile: {
  id: string;
  username?: string;
  emails?: { value?: string }[];
  photos?: { value?: string }[];
}): GoogleProfile {
  const email = profile.emails?.[0]?.value?.trim().toLowerCase();
  if (!email) {
    throw new UnauthorizedException('Email not found in Google profile');
  }

  const rawName = profile.username || email.split('@')[0] || 'User';
  const cleanedUserName =
    rawName.replace(/[^a-zA-Z0-9]/g, '').substring(0, 30) || 'User';

  return {
    googleId: profile.id,
    username: cleanedUserName,
    email,
    avatar: profile.photos?.[0]?.value || null,
  };
}

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor(private readonly authService: AuthService) {
    super({
      clientID: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      callbackURL: process.env.GOOGLE_CALLBACK_URL!,
      scope: ['profile', 'email'],
    });
  }
  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: {
      id: string;
      username?: string;
      emails?: { value?: string }[];
      photos?: { value?: string }[];
    },
  ): GoogleProfile {
    return parseGoogleProfile(profile);
  }
}

// Google link authentication - double authentication for linking accounts
@Injectable() 
export class GoogleLinkStrategy extends PassportStrategy(
  Strategy,
  'google-link',
) {
  constructor() {
    super({
      clientID: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      callbackURL: process.env.GOOGLE_LINK_CALLBACK_URL!,
      scope: ['profile', 'email'],
    });
  }

  validate(
    _accessToken: string,
    _refreshToken: string,
    profile: {
      id: string;
      username?: string;
      emails?: { value?: string }[];
    },
  ) {
    return parseGoogleProfile(profile);
  }
}
