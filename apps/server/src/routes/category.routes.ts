import { Router, Request, Response } from 'express';
import { body, param } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { writeAuditLog } from '../services/audit.service';

export const categoryRouter = Router();

categoryRouter.use(authenticate);

// ── GET /api/categories ───────────────────────────────────────────
categoryRouter.get('/', async (_req: Request, res: Response) => {
  const categories = await prisma.category.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });
  return sendSuccess(res, categories);
});

// ── POST /api/categories ── Owner only ────────────────────────────
categoryRouter.post(
  '/',
  requireRole('OWNER'),
  [body('name').trim().notEmpty().withMessage('Category name is required')],
  validate,
  async (req: Request, res: Response) => {
    const { name } = req.body as { name: string };

    const existing = await prisma.category.findUnique({ where: { name } });
    if (existing) return sendError(res, 'A category with this name already exists');

    const category = await prisma.category.create({ data: { name } });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'CREATE_CATEGORY',
      entity: 'Category',
      entityId: category.id,
      meta: { name },
      ipAddress: req.ip,
    });

    return sendSuccess(res, category, 'Category created', 201);
  }
);

// ── PUT /api/categories/:id ── Owner only ─────────────────────────
categoryRouter.put(
  '/:id',
  requireRole('OWNER'),
  [
    param('id').isInt({ min: 1 }),
    body('name').optional().trim().notEmpty(),
    body('isActive').optional().isBoolean(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id));
    const { name, isActive } = req.body as { name?: string; isActive?: boolean };

    const category = await prisma.category.findUnique({ where: { id } });
    if (!category) return sendError(res, 'Category not found', 404);

    const updated = await prisma.category.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(isActive !== undefined && { isActive }),
      },
    });

    return sendSuccess(res, updated, 'Category updated');
  }
);
