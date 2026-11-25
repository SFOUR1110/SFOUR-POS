import { Router, Request, Response } from 'express';
import { body, param } from 'express-validator';
import bcrypt from 'bcrypt';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { writeAuditLog } from '../services/audit.service';
import { revokeAllUserSessions } from '../services/auth.service';

export const userRouter = Router();

// All user routes require authentication
userRouter.use(authenticate);

// ── GET /api/users ── Owner only ──────────────────────────────────
userRouter.get('/', requireRole('OWNER'), async (_req: Request, res: Response) => {
  const users = await prisma.user.findMany({
    select: {
      id: true,
      username: true,
      name: true,
      role: true,
      isActive: true,
      createdAt: true,
    },
    orderBy: { createdAt: 'asc' },
  });
  return sendSuccess(res, users);
});

// ── POST /api/users ── Owner only ─────────────────────────────────
userRouter.post(
  '/',
  requireRole('OWNER'),
  [
    body('username').trim().notEmpty().isLength({ min: 3 }),
    body('name').trim().notEmpty(),
    body('role').isIn(['OWNER', 'CASHIER']).withMessage('Role must be OWNER or CASHIER'),
    body('pin')
      .if(body('role').equals('CASHIER'))
      .notEmpty()
      .isLength({ min: 4, max: 6 })
      .isNumeric()
      .withMessage('Cashier PIN must be 4–6 digits'),
    body('password')
      .if(body('role').equals('OWNER'))
      .notEmpty()
      .isLength({ min: 6 })
      .withMessage('Owner password must be at least 6 characters'),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { username, name, role, pin, password } = req.body as {
      username: string;
      name: string;
      role: 'OWNER' | 'CASHIER';
      pin?: string;
      password?: string;
    };

    // Check unique username
    const existing = await prisma.user.findUnique({ where: { username } });
    if (existing) {
      return sendError(res, 'Username already taken');
    }

    const pinHash = pin ? await bcrypt.hash(pin, 10) : undefined;
    const passwordHash = password ? await bcrypt.hash(password, 12) : undefined;

    const user = await prisma.user.create({
      data: { username, name, role, pinHash, passwordHash },
      select: { id: true, username: true, name: true, role: true, isActive: true, createdAt: true },
    });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'CREATE_USER',
      entity: 'User',
      entityId: user.id,
      meta: { username, role },
      ipAddress: req.ip,
    });

    return sendSuccess(res, user, 'User created', 201);
  }
);

// ── PUT /api/users/:id ── Owner only ──────────────────────────────
userRouter.put(
  '/:id',
  requireRole('OWNER'),
  [
    param('id').isInt({ min: 1 }),
    body('name').optional().trim().notEmpty(),
    body('pin').optional().isLength({ min: 4, max: 6 }).isNumeric(),
    body('password').optional().isLength({ min: 6 }),
    body('isActive').optional().isBoolean(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const userId = parseInt(String(req.params.id));
    const { name, pin, password, isActive } = req.body as {
      name?: string;
      pin?: string;
      password?: string;
      isActive?: boolean;
    };

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return sendError(res, 'User not found', 404);

    const updateData: Record<string, unknown> = {};
    if (name !== undefined) updateData.name = name;
    if (isActive !== undefined) updateData.isActive = isActive;
    if (pin) updateData.pinHash = await bcrypt.hash(pin, 10);
    if (password) updateData.passwordHash = await bcrypt.hash(password, 12);

    const updated = await prisma.user.update({
      where: { id: userId },
      data: updateData,
      select: { id: true, username: true, name: true, role: true, isActive: true },
    });

    // If deactivating, revoke all sessions
    if (isActive === false) {
      await revokeAllUserSessions(userId);
    }

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'UPDATE_USER',
      entity: 'User',
      entityId: userId,
      meta: { changes: Object.keys(updateData) },
      ipAddress: req.ip,
    });

    return sendSuccess(res, updated, 'User updated');
  }
);

// ── GET /api/users/:id ── Owner only ──────────────────────────────
userRouter.get(
  '/:id',
  requireRole('OWNER'),
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const userId = parseInt(String(req.params.id));
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, name: true, role: true, isActive: true, createdAt: true },
    });
    if (!user) return sendError(res, 'User not found', 404);
    return sendSuccess(res, user);
  }
);
