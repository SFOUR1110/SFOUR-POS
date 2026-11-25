import { Router, Request, Response } from 'express';
import { body, param, query } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { writeAuditLog } from '../services/audit.service';

export const supplierRouter = Router();

supplierRouter.use(authenticate);

// ── GET /api/suppliers ── optional ?search= ───────────────────────
supplierRouter.get(
  '/',
  [query('search').optional().isString()],
  validate,
  async (req: Request, res: Response) => {
    const { search } = req.query as { search?: string };
    const suppliers = await prisma.supplier.findMany({
      where: {
        isActive: true,
        ...(search && {
          OR: [{ name: { contains: search } }, { phone: { contains: search } }],
        }),
      },
      orderBy: { name: 'asc' },
    });
    return sendSuccess(res, suppliers);
  }
);

// ── GET /api/suppliers/:id ────────────────────────────────────────
supplierRouter.get(
  '/:id',
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id));
    const supplier = await prisma.supplier.findUnique({
      where: { id },
      include: { purchases: { orderBy: { createdAt: 'desc' }, take: 20 } },
    });
    if (!supplier) return sendError(res, 'Supplier not found', 404);
    return sendSuccess(res, supplier);
  }
);

// ── POST /api/suppliers ── Owner only ─────────────────────────────
supplierRouter.post(
  '/',
  requireRole('OWNER'),
  [
    body('name').trim().notEmpty(),
    body('phone').optional().trim(),
    body('address').optional().trim(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { name, phone, address } = req.body as {
      name: string;
      phone?: string;
      address?: string;
    };

    const supplier = await prisma.supplier.create({ data: { name, phone, address } });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'CREATE_SUPPLIER',
      entity: 'Supplier',
      entityId: supplier.id,
      meta: { name },
      ipAddress: req.ip,
    });

    return sendSuccess(res, supplier, 'Supplier created', 201);
  }
);

// ── PUT /api/suppliers/:id ── Owner only ──────────────────────────
supplierRouter.put(
  '/:id',
  requireRole('OWNER'),
  [
    param('id').isInt({ min: 1 }),
    body('name').optional().trim().notEmpty(),
    body('phone').optional().trim(),
    body('address').optional().trim(),
    body('isActive').optional().isBoolean(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id));
    const supplier = await prisma.supplier.findUnique({ where: { id } });
    if (!supplier) return sendError(res, 'Supplier not found', 404);

    const { name, phone, address, isActive } = req.body;
    const updated = await prisma.supplier.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(phone !== undefined && { phone }),
        ...(address !== undefined && { address }),
        ...(isActive !== undefined && { isActive }),
      },
    });

    return sendSuccess(res, updated, 'Supplier updated');
  }
);
