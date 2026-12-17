import {
  randomBytes,
  randomUUID,
  createHash,
} from 'node:crypto';

export function generateSessionId(): string {
  return randomUUID();
}

export function generateRefreshToken(
  sessionId: string,
): string {
  const secret = randomBytes(32).toString('hex');

  return `${sessionId}.${secret}`;
}

export function hashRefreshToken(
  refreshToken: string,
): string {
  return createHash('sha256')
    .update(refreshToken)
    .digest('hex');
}