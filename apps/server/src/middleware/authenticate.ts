import { Request, Response, NextFunction } from 'express';
import { verifyAccessToken, JwtPayload } from '../utils/jwt';
import { prisma } from '../utils/prisma';
import { sendError } from '../utils/response';

// Extend Express Request to carry the authenticated user
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

export async function authenticate(req: Request, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;

  if (!authHeader?.startsWith('Bearer ')) {
    return sendError(res, 'Unauthorised — no token provided', 401);
  }

  const token = authHeader.slice(7);

  try {
    const payload = verifyAccessToken(token);

    // Check session is not revoked
    const session = await prisma.session.findUnique({
      where: { token },
    });

    if (!session || session.revokedAt !== null) {
      return sendError(res, 'Unauthorised — session revoked or invalid', 401);
    }

    if (session.expiresAt < new Date()) {
      return sendError(res, 'Unauthorised — token expired', 401);
    }

    req.user = payload;
    next();
  } catch {
    return sendError(res, 'Unauthorised — invalid token', 401);
  }
}

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return sendError(res, 'Unauthorised', 401);
    }
    if (!roles.includes(req.user.role)) {
      return sendError(res, 'Forbidden — insufficient permissions', 403);
    }
    next();
  };
}
