import { Router, Request, Response } from 'express';
import { body, param, query } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { writeAuditLog } from '../services/audit.service';

export const farmerRouter = Router();

farmerRouter.use(authenticate);

// ── GET /api/farmers ── optional ?search= ─────────────────────────
farmerRouter.get(
  '/',
  [query('search').optional().isString()],
  validate,
  async (req: Request, res: Response) => {
    const { search } = req.query as { search?: string };
    const farmers = await prisma.farmer.findMany({
      where: {
        isActive: true,
        ...(search && {
          OR: [
            { name: { contains: search } },
            { phone: { contains: search } },
            { village: { contains: search } },
          ],
        }),
      },
      orderBy: { name: 'asc' },
    });
    return sendSuccess(res, farmers);
  }
);

// ── GET /api/farmers/:id ── with recent collections ───────────────
farmerRouter.get(
  '/:id',
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id));
    const farmer = await prisma.farmer.findUnique({
      where: { id },
      include: { milkCollections: { orderBy: { collectedAt: 'desc' }, take: 30 } },
    });
    if (!farmer) return sendError(res, 'Farmer not found', 404);
    return sendSuccess(res, farmer);
  }
);

// ── POST /api/farmers ── Owner only ───────────────────────────────
farmerRouter.post(
  '/',
  requireRole('OWNER'),
  [
    body('name').trim().notEmpty(),
    body('phone').optional().trim(),
    body('village').optional().trim(),
    body('ratePerLitre').optional().isFloat({ min: 0 }),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { name, phone, village, ratePerLitre } = req.body as {
      name: string;
      phone?: string;
      village?: string;
      ratePerLitre?: number;
    };

    const farmer = await prisma.farmer.create({
      data: { name, phone, village, ratePerLitre: ratePerLitre ?? 0 },
    });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'CREATE_FARMER',
      entity: 'Farmer',
      entityId: farmer.id,
      meta: { name },
      ipAddress: req.ip,
    });

    return sendSuccess(res, farmer, 'Farmer created', 201);
  }
);

// ── PUT /api/farmers/:id ── Owner only ────────────────────────────
farmerRouter.put(
  '/:id',
  requireRole('OWNER'),
  [
    param('id').isInt({ min: 1 }),
    body('name').optional().trim().notEmpty(),
    body('phone').optional().trim(),
    body('village').optional().trim(),
    body('ratePerLitre').optional().isFloat({ min: 0 }),
    body('isActive').optional().isBoolean(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id));
    const farmer = await prisma.farmer.findUnique({ where: { id } });
    if (!farmer) return sendError(res, 'Farmer not found', 404);

    const { name, phone, village, ratePerLitre, isActive } = req.body;
    const updated = await prisma.farmer.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(phone !== undefined && { phone }),
        ...(village !== undefined && { village }),
        ...(ratePerLitre !== undefined && { ratePerLitre }),
        ...(isActive !== undefined && { isActive }),
      },
    });

    return sendSuccess(res, updated, 'Farmer updated');
  }
);
