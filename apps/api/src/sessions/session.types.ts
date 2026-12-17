export interface SessionData {
  userId: string;
  refreshTokenHash: string;
  createdAt: string;
  expiresAt: string;
}

export interface CreatedSession {
  sessionId: string;
  refreshToken: string;
  expiresIn: number;
}