import { Router, Request, Response } from 'express';
import { body, param } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { openShift, closeShift, getCurrentShift } from '../services/shift.service';

export const shiftRouter = Router();
shiftRouter.use(authenticate);

// ── GET /api/shifts/current ────────────────────────────────────────
shiftRouter.get('/current', async (req: Request, res: Response) => {
  const shift = await getCurrentShift(req.user!.counterId);
  return sendSuccess(res, shift);
});

// ── GET /api/shifts ── OWNER: list all ────────────────────────────
shiftRouter.get('/', requireRole('OWNER'), async (_req: Request, res: Response) => {
  const shifts = await prisma.shift.findMany({
    include: { user: { select: { name: true } }, counter: { select: { name: true } } },
    orderBy: { openedAt: 'desc' },
    take: 100,
  });
  return sendSuccess(res, shifts);
});

// ── POST /api/shifts/open ──────────────────────────────────────────
shiftRouter.post(
  '/open',
  [body('openingCash').optional().isFloat({ min: 0 })],
  validate,
  async (req: Request, res: Response) => {
    try {
      const shift = await openShift(
        req.user!.counterId,
        req.user!.sub,
        req.body.openingCash ?? 0
      );
      return sendSuccess(res, shift, 'Shift opened', 201);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Failed to open shift');
    }
  }
);

// ── POST /api/shifts/:id/close ─────────────────────────────────────
shiftRouter.post(
  '/:id/close',
  [
    param('id').isInt({ min: 1 }),
    body('closingCash').isFloat({ min: 0 }),
    body('notes').optional().isString(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const shift = await closeShift(
        parseInt(String(req.params.id)),
        req.body.closingCash,
        req.body.notes
      );
      return sendSuccess(res, shift, 'Shift closed');
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Failed to close shift');
    }
  }
);
