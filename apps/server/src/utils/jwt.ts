import jwt from 'jsonwebtoken';
import crypto from 'crypto';

export interface JwtPayload {
  sub: number;        // userId
  username: string;
  role: string;
  counterId: number;
  sessionId: number;
}

const JWT_SECRET = process.env.JWT_SECRET ?? 'fallback_secret_change_in_production';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET ?? 'fallback_refresh_secret';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN ?? '8h';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN ?? '7d';

export function signAccessToken(payload: JwtPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN } as jwt.SignOptions);
}

export function signRefreshToken(payload: Pick<JwtPayload, 'sub' | 'sessionId'>): string {
  return jwt.sign(payload, JWT_REFRESH_SECRET, {
    expiresIn: JWT_REFRESH_EXPIRES_IN,
  } as jwt.SignOptions);
}

export function verifyAccessToken(token: string): JwtPayload {
  return jwt.verify(token, JWT_SECRET) as unknown as JwtPayload;
}

export function verifyRefreshToken(token: string): Pick<JwtPayload, 'sub' | 'sessionId'> {
  return jwt.verify(token, JWT_REFRESH_SECRET) as unknown as Pick<
    JwtPayload,
    'sub' | 'sessionId'
  >;
}

/** Generate a cryptographically random opaque token (for storing in DB) */
export function generateOpaqueToken(): string {
  return crypto.randomBytes(40).toString('hex');
}

/** Calculate expiry Date from a duration string like "8h", "7d" */
export function expiryFromString(duration: string): Date {
  const now = Date.now();
  const unit = duration.slice(-1);
  const value = parseInt(duration.slice(0, -1));
  const ms: Record<string, number> = {
    s: 1000,
    m: 60 * 1000,
    h: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
  };
  return new Date(now + value * (ms[unit] ?? ms['h']));
}
