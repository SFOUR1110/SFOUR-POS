import { Router, Request, Response } from 'express';
import { body, param } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';

export const printProfileRouter = Router();
printProfileRouter.use(authenticate);

// ── GET /api/print-profiles ────────────────────────────────────────
printProfileRouter.get('/', async (_req: Request, res: Response) => {
  const profiles = await prisma.printProfile.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
  });
  return sendSuccess(res, profiles);
});

// ── POST /api/print-profiles ── Owner only ─────────────────────────
printProfileRouter.post(
  '/',
  requireRole('OWNER'),
  [
    body('name').trim().notEmpty(),
    body('paperWidthMm').isInt({ min: 50, max: 300 }),
    body('charsPerLine').isInt({ min: 24, max: 100 }),
    body('autoCut').optional().isBoolean(),
    body('openDrawer').optional().isBoolean(),
    body('fontScale').optional().isInt({ min: 1, max: 4 }),
    body('showLogo').optional().isBoolean(),
    body('showGstin').optional().isBoolean(),
    body('showTokenSlip').optional().isBoolean(),
    body('headerText').optional().isString(),
    body('footerText').optional().isString(),
    body('isDefault').optional().isBoolean(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const data = req.body;
    // Only one default allowed
    if (data.isDefault) {
      await prisma.printProfile.updateMany({ data: { isDefault: false } });
    }
    const profile = await prisma.printProfile.create({ data });
    return sendSuccess(res, profile, 'Print profile created', 201);
  }
);

// ── PUT /api/print-profiles/:id ── Owner only ──────────────────────
printProfileRouter.put(
  '/:id',
  requireRole('OWNER'),
  [
    param('id').isInt({ min: 1 }),
    body('name').optional().trim().notEmpty(),
    body('paperWidthMm').optional().isInt({ min: 50, max: 300 }),
    body('charsPerLine').optional().isInt({ min: 24, max: 100 }),
    body('autoCut').optional().isBoolean(),
    body('openDrawer').optional().isBoolean(),
    body('fontScale').optional().isInt({ min: 1, max: 4 }),
    body('showLogo').optional().isBoolean(),
    body('showGstin').optional().isBoolean(),
    body('showTokenSlip').optional().isBoolean(),
    body('headerText').optional().isString(),
    body('footerText').optional().isString(),
    body('isDefault').optional().isBoolean(),
    body('isActive').optional().isBoolean(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id));
    const profile = await prisma.printProfile.findUnique({ where: { id } });
    if (!profile) return sendError(res, 'Profile not found', 404);

    const data = req.body;
    if (data.isDefault) {
      await prisma.printProfile.updateMany({ data: { isDefault: false } });
    }
    const updated = await prisma.printProfile.update({ where: { id }, data });
    return sendSuccess(res, updated, 'Profile updated');
  }
);
