import { Router, Request, Response } from 'express';
import { body, param, query } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { writeAuditLog } from '../services/audit.service';

export const customerRouter = Router();

customerRouter.use(authenticate);

// ── GET /api/customers ────────────────────────────────────────────
// Query: ?search=amit
customerRouter.get(
  '/',
  [query('search').optional().isString()],
  validate,
  async (req: Request, res: Response) => {
    const { search } = req.query as { search?: string };

    const customers = await prisma.customer.findMany({
      where: {
        isActive: true,
        ...(search && {
          OR: [
            { name: { contains: search } },
            { phone: { contains: search } },
          ],
        }),
      },
      orderBy: { name: 'asc' },
    });

    return sendSuccess(res, customers);
  }
);

// ── GET /api/customers/:id ────────────────────────────────────────
customerRouter.get(
  '/:id',
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const customerId = parseInt(String(req.params.id));
    const customer = await prisma.customer.findUnique({
      where: { id: customerId },
      include: {
        bills: {
          where: { status: 'ACTIVE' },
          select: {
            id: true, billNo: true, total: true, createdAt: true,
            payments: { select: { method: true, amount: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
    });
    if (!customer) return sendError(res, 'Customer not found', 404);
    return sendSuccess(res, customer);
  }
);

// ── POST /api/customers ───────────────────────────────────────────
customerRouter.post(
  '/',
  [
    body('name').trim().notEmpty(),
    body('phone').optional().isMobilePhone('any'),
    body('address').optional().isString(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { name, phone, address } = req.body as {
      name: string;
      phone?: string;
      address?: string;
    };

    const customer = await prisma.customer.create({
      data: { name, phone, address },
    });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'CREATE_CUSTOMER',
      entity: 'Customer',
      entityId: customer.id,
      meta: { name, phone },
      ipAddress: req.ip,
    });

    return sendSuccess(res, customer, 'Customer created', 201);
  }
);

// ── PUT /api/customers/:id ── Owner or Cashier can update basic info
customerRouter.put(
  '/:id',
  [
    param('id').isInt({ min: 1 }),
    body('name').optional().trim().notEmpty(),
    body('phone').optional().isMobilePhone('any'),
    body('address').optional().isString(),
    body('isActive').optional().isBoolean(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const customerId = parseInt(String(req.params.id));
    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) return sendError(res, 'Customer not found', 404);

    const { name, phone, address, isActive } = req.body;

    const updated = await prisma.customer.update({
      where: { id: customerId },
      data: {
        ...(name !== undefined && { name }),
        ...(phone !== undefined && { phone }),
        ...(address !== undefined && { address }),
        ...(isActive !== undefined && { isActive }),
      },
    });

    return sendSuccess(res, updated, 'Customer updated');
  }
);

// ── PATCH /api/customers/:id/balance ── Owner only ────────────────
// Manual balance adjustment (e.g. customer paid off credit)
customerRouter.patch(
  '/:id/balance',
  requireRole('OWNER'),
  [
    param('id').isInt({ min: 1 }),
    body('adjustment').isFloat().withMessage('adjustment must be a number'),
    body('reason').notEmpty().withMessage('Reason is required for balance adjustment'),
  ],
  validate,
  async (req: Request, res: Response) => {
    const customerId = parseInt(String(req.params.id));
    const { adjustment, reason } = req.body as { adjustment: number; reason: string };

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) return sendError(res, 'Customer not found', 404);

    const newBalance = customer.balance + adjustment;

    const updated = await prisma.customer.update({
      where: { id: customerId },
      data: { balance: newBalance },
    });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'ADJUST_CUSTOMER_BALANCE',
      entity: 'Customer',
      entityId: customerId,
      meta: {
        before: customer.balance,
        adjustment,
        after: newBalance,
        reason,
      },
      ipAddress: req.ip,
    });

    return sendSuccess(res, updated, 'Balance adjusted');
  }
);
