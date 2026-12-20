import {
  Injectable,
  InternalServerErrorException,
  UnauthorizedException,
} from '@nestjs/common';

import { RedisService } from '../redis/redis.service.js';
import {
  ROTATE_REFRESH_TOKEN_SCRIPT,
  REVOKE_SESSION_SCRIPT,
} from './session.scripts.js';

import {
  SESSION_TTL_SECONDS,
  SESSION_KEY_PREFIX,
} from './sessions.constants.js';

import type {
  SessionData,
  CreatedSession,
} from './session.types.js';

import {
  generateSessionId,
  generateRefreshToken,
  hashRefreshToken,
} from './session.utils.js';
@Injectable()
export class SessionsService {
  constructor(
    private readonly redisService: RedisService,
  ) {}

  async createSession(
    userId: string,
  ): Promise<CreatedSession> {

    const sessionId = generateSessionId();

    const refreshToken = generateRefreshToken(sessionId);

    const refreshTokenHash = hashRefreshToken(refreshToken);

    const now = new Date();

    const expiresAt = new Date(
      now.getTime() + SESSION_TTL_SECONDS * 1000,
    );

    const session: SessionData = {
      userId,
      refreshTokenHash,
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
    };

    const key = `${SESSION_KEY_PREFIX}${sessionId}`;

    const redis = this.redisService.getClient();

    const result = await redis.set(
      key,
      JSON.stringify(session),
      'EX',
      SESSION_TTL_SECONDS,
      'NX',
    );

    if (result !== 'OK') {
      throw new InternalServerErrorException(
        'Unable to create session',
      );
    }

    return {
      sessionId,
      refreshToken,
      expiresIn: SESSION_TTL_SECONDS,
    };
  }

  async rotateRefreshToken(refreshToken: string) {

    // Validate token format
    const tokenPattern =
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[0-9a-f]{64}$/;

    if (
        typeof refreshToken !== 'string' ||
        !tokenPattern.test(refreshToken)
    ) {
        throw new UnauthorizedException(
        'Invalid refresh token',
        );
    }

    const sessionId = refreshToken.split('.')[0];

    const key = `${SESSION_KEY_PREFIX}${sessionId}`;

    const oldHash = hashRefreshToken(refreshToken);

    // Generate new token for the same session
    const newRefreshToken =
        generateRefreshToken(sessionId);

    const newHash =
        hashRefreshToken(newRefreshToken);

    const redis = this.redisService.getClient();

    const result = await redis.eval(
        ROTATE_REFRESH_TOKEN_SCRIPT,
        1,
        key,
        oldHash,
        newHash,
    ) as [string, string?, number?];

    const [status, userId, ttl] = result;

    if (
        status !== 'ROTATED' ||
        typeof userId !== 'string' ||
        typeof ttl !== 'number'
    ) {
        throw new UnauthorizedException(
        'Invalid or expired refresh session. Please login again.',
        );
    }

    return {
        userId,
        sessionId,
        refreshToken: newRefreshToken,
        expiresIn: Math.floor(ttl / 1000),
    };
  }


  async revokeSession(sessionId: string): Promise<void> {
    const redis = this.redisService.getClient();

    await redis.del(
        `${SESSION_KEY_PREFIX}${sessionId}`,
    );
  }

  async revokeByRefreshToken(
    refreshToken: string,
  ): Promise<void> {

    const tokenPattern =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.[0-9a-f]{64}$/;

    if (!tokenPattern.test(refreshToken)) {
      return;
    }

    const sessionId = refreshToken.split('.')[0];

    const key = `${SESSION_KEY_PREFIX}${sessionId}`;

    const tokenHash =
      hashRefreshToken(refreshToken);

    const redis = this.redisService.getClient();

    await redis.eval(
      REVOKE_SESSION_SCRIPT,
      1,
      key,
      tokenHash,
    );
  }


  async validateSession(
    sessionId: string,
    userId: string,
  ): Promise<boolean> {
    const redis = this.redisService.getClient();

    const key = `${SESSION_KEY_PREFIX}${sessionId}`;

    const sessionData = await redis.get(key);

    // Session doesn't exist or has expired
    if (!sessionData) {
      return false;
    }

    try {
      const session: SessionData = JSON.parse(sessionData);

      // Ensure this session belongs to the JWT user
      return session.userId === userId;
    } catch {
      // Invalid/corrupted session data
      return false;
    }
  }

}