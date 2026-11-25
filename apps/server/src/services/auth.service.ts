import bcrypt from 'bcrypt';
import { prisma } from '../utils/prisma';
import {
  signAccessToken,
  signRefreshToken,
  generateOpaqueToken,
  expiryFromString,
  verifyRefreshToken,
} from '../utils/jwt';
import { writeAuditLog } from './audit.service';

export interface LoginParams {
  username: string;
  credential: string;   // PIN or password
  counterId: number;
  ipAddress?: string;
}

export interface LoginResult {
  token: string;
  refreshToken: string;
  expiresIn: number;
  user: {
    id: number;
    username: string;
    name: string;
    role: string;
    counterId: number;
  };
}

export async function loginUser(params: LoginParams): Promise<LoginResult> {
  const { username, credential, counterId, ipAddress } = params;

  // 1. Find user
  const user = await prisma.user.findUnique({ where: { username } });
  if (!user || !user.isActive) {
    throw new Error('Invalid username or credentials');
  }

  // 2. Verify counter exists
  const counter = await prisma.counter.findUnique({ where: { id: counterId } });
  if (!counter || !counter.isActive) {
    throw new Error('Counter not found or inactive');
  }

  // 3. Verify credential
  let credentialValid = false;

  if (user.role === 'OWNER') {
    // Owner must use password
    if (!user.passwordHash) throw new Error('Owner account not configured correctly');
    credentialValid = await bcrypt.compare(credential, user.passwordHash);
  } else {
    // Cashier uses PIN (also accept password as fallback)
    if (user.pinHash) {
      credentialValid = await bcrypt.compare(credential, user.pinHash);
    }
    if (!credentialValid && user.passwordHash) {
      credentialValid = await bcrypt.compare(credential, user.passwordHash);
    }
  }

  if (!credentialValid) {
    await writeAuditLog({
      userId: user.id,
      action: 'LOGIN_FAILED',
      entity: 'User',
      entityId: user.id,
      meta: { username, counterId },
      ipAddress,
    });
    throw new Error('Invalid username or credentials');
  }

  // 4. Create session
  const accessExpiry = expiryFromString(process.env.JWT_EXPIRES_IN ?? '8h');
  const refreshExpiry = expiryFromString(process.env.JWT_REFRESH_EXPIRES_IN ?? '7d');
  const opaqueRefresh = generateOpaqueToken();

  const session = await prisma.session.create({
    data: {
      userId: user.id,
      counterId,
      token: generateOpaqueToken(), // placeholder, we'll update below
      refreshToken: opaqueRefresh,
      expiresAt: accessExpiry,
      refreshExpiresAt: refreshExpiry,
    },
  });

  // 5. Sign JWT with session ID embedded
  const jwtPayload = {
    sub: user.id,
    username: user.username,
    role: user.role,
    counterId,
    sessionId: session.id,
  };

  const accessToken = signAccessToken(jwtPayload);
  const refreshToken = signRefreshToken({ sub: user.id, sessionId: session.id });

  // 6. Store the actual JWT as the session token (for revocation lookup)
  await prisma.session.update({
    where: { id: session.id },
    data: { token: accessToken },
  });

  // 7. Audit log
  await writeAuditLog({
    userId: user.id,
    action: 'LOGIN',
    entity: 'User',
    entityId: user.id,
    meta: { counterId, counter: counter.name },
    ipAddress,
  });

  const expiresIn = Math.floor((accessExpiry.getTime() - Date.now()) / 1000);

  return {
    token: accessToken,
    refreshToken,
    expiresIn,
    user: {
      id: user.id,
      username: user.username,
      name: user.name,
      role: user.role,
      counterId,
    },
  };
}

export async function refreshSession(
  incomingRefreshToken: string
): Promise<{ token: string; expiresIn: number }> {
  // 1. Verify the JWT refresh token signature
  const payload = verifyRefreshToken(incomingRefreshToken);

  // 2. Find session in DB
  const session = await prisma.session.findFirst({
    where: { id: payload.sessionId, userId: payload.sub },
  });

  if (!session || session.revokedAt !== null) {
    throw new Error('Refresh token invalid or revoked');
  }

  if (session.refreshExpiresAt < new Date()) {
    throw new Error('Refresh token expired — please log in again');
  }

  // 3. Issue a new access token
  const user = await prisma.user.findUnique({ where: { id: payload.sub } });
  if (!user || !user.isActive) throw new Error('User not found');

  const newAccessExpiry = expiryFromString(process.env.JWT_EXPIRES_IN ?? '8h');
  const jwtPayload = {
    sub: user.id,
    username: user.username,
    role: user.role,
    counterId: session.counterId,
    sessionId: session.id,
  };

  const newAccessToken = signAccessToken(jwtPayload);

  // 4. Update session token and expiry
  await prisma.session.update({
    where: { id: session.id },
    data: {
      token: newAccessToken,
      expiresAt: newAccessExpiry,
    },
  });

  const expiresIn = Math.floor((newAccessExpiry.getTime() - Date.now()) / 1000);
  return { token: newAccessToken, expiresIn };
}

export async function logoutUser(token: string, userId?: number): Promise<void> {
  // Revoke the session
  await prisma.session.updateMany({
    where: { token },
    data: { revokedAt: new Date() },
  });

  if (userId) {
    await writeAuditLog({
      userId,
      action: 'LOGOUT',
      entity: 'User',
      entityId: userId,
    });
  }
}

export async function revokeAllUserSessions(userId: number): Promise<void> {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
