import { Router, Request, Response } from 'express';
import { body } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate } from '../middleware/authenticate';
import { loginUser, logoutUser, refreshSession } from '../services/auth.service';
import { sendSuccess, sendError } from '../utils/response';

export const authRouter = Router();

// ── POST /api/auth/login ──────────────────────────────────────────
authRouter.post(
  '/login',
  [
    body('username').trim().notEmpty().withMessage('Username is required'),
    body('credential')
      .notEmpty()
      .withMessage('PIN or password is required'),
    body('counterId')
      .isInt({ min: 1 })
      .withMessage('Valid counterId is required'),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const { username, credential, counterId } = req.body as {
        username: string;
        credential: string;
        counterId: number;
      };

      const ipAddress = req.ip ?? req.socket.remoteAddress;

      const result = await loginUser({
        username,
        credential,
        counterId: Number(counterId),
        ipAddress,
      });

      return sendSuccess(res, result, 'Login successful');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Login failed';
      // Return 401 for auth errors, not 400
      return sendError(res, message, 401);
    }
  }
);

// ── POST /api/auth/refresh ────────────────────────────────────────
authRouter.post(
  '/refresh',
  [body('refreshToken').notEmpty().withMessage('refreshToken is required')],
  validate,
  async (req: Request, res: Response) => {
    try {
      const { refreshToken } = req.body as { refreshToken: string };
      const result = await refreshSession(refreshToken);
      return sendSuccess(res, result, 'Token refreshed');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Refresh failed';
      return sendError(res, message, 401);
    }
  }
);

// ── POST /api/auth/logout ─────────────────────────────────────────
authRouter.post('/logout', authenticate, async (req: Request, res: Response) => {
  try {
    const token = req.headers.authorization!.slice(7);
    await logoutUser(token, req.user?.sub);
    return sendSuccess(res, null, 'Logged out successfully');
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Logout failed';
    return sendError(res, message);
  }
});

// ── GET /api/auth/me ──────────────────────────────────────────────
authRouter.get('/me', authenticate, (req: Request, res: Response) => {
  return sendSuccess(res, req.user, 'Current user');
});
