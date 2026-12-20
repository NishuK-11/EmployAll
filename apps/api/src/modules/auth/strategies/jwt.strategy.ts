
import {
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';

import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

import { UsersService } from '../../users/users.service.js';
import { SessionsService } from '../../../sessions/sessions.service.js';

interface JwtPayload {
  sub: string;
  sid: string;
  iat: number;
  exp: number;
}

@Injectable()
export class JwtStrategy extends PassportStrategy(
  Strategy,
  'jwt',
) {
  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
    private readonly sessionsService: SessionsService,
  ) {
    super({
      jwtFromRequest:
        ExtractJwt.fromAuthHeaderAsBearerToken(),

      ignoreExpiration: false,

      secretOrKey: config.getOrThrow<string>(
        'JWT_ACCESS_SECRET',
      ),

      algorithms: ['HS256'],
    });
  }

  async validate(payload: JwtPayload) {
    // 1. Validate JWT payload
    if (
      typeof payload.sub !== 'string' ||
      typeof payload.sid !== 'string'
    ) {
      throw new UnauthorizedException(
        'Invalid access token',
      );
    }

    // 2. Check whether Redis session exists
    const isSessionValid =
      await this.sessionsService.validateSession(
        payload.sid,
        payload.sub,
      );

    if (!isSessionValid) {
      throw new UnauthorizedException(
        'Session expired or revoked. Please login again.',
      );
    }

    // 3. Check whether user still exists
    const user = await this.usersService.findById(
      payload.sub,
    );

    if (!user) {
      throw new UnauthorizedException(
        'User no longer exists',
      );
    }

    // 4. Attach user to request
    return user;
  }
}
