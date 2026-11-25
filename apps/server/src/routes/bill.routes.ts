import { Router, Request, Response } from 'express';
import { body, param, query } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import {
  createBill,
  getBillForPrint,
  holdBill,
  cancelBill,
} from '../services/billing.service';
import { renderReceipt, renderA4Invoice } from '../services/receipt.service';

export const billRouter = Router();
billRouter.use(authenticate);

// ── GET /api/bills ─────────────────────────────────────────────────
billRouter.get(
  '/',
  [
    query('status').optional().isIn(['ACTIVE', 'CANCELLED', 'HELD']),
    query('counterId').optional().isInt(),
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { status, counterId, from, to } = req.query as {
      status?: string; counterId?: string; from?: string; to?: string;
    };
    const bills = await prisma.bill.findMany({
      where: {
        ...(status && { status }),
        ...(counterId && { counterId: parseInt(counterId) }),
        ...((from || to) && {
          createdAt: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lte: new Date(to) }),
          },
        }),
      },
      include: { items: true, payments: true, customer: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return sendSuccess(res, bills);
  }
);

// ── GET /api/bills/held ── held bills for this counter ─────────────
billRouter.get('/held', async (req: Request, res: Response) => {
  const counterId = req.user!.counterId;
  const bills = await prisma.bill.findMany({
    where: { status: 'HELD', counterId },
    include: {
      items: { include: { product: { select: { name: true, unit: true } } } },
      customer: { select: { id: true, name: true, phone: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
  return sendSuccess(res, bills);
});

// ── GET /api/bills/:id ─────────────────────────────────────────────
billRouter.get(
  '/:id',
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const bill = await getBillForPrint(parseInt(String(req.params.id)));
    if (!bill) return sendError(res, 'Bill not found', 404);
    return sendSuccess(res, bill);
  }
);

// ── GET /api/bills/:id/receipt ── formatted receipt for printing ───
billRouter.get(
  '/:id/receipt',
  [
    param('id').isInt({ min: 1 }),
    query('profileId').optional().isInt(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const profileId = req.query.profileId ? parseInt(String(req.query.profileId)) : undefined;
      const receipt = await renderReceipt(parseInt(String(req.params.id)), profileId);
      return sendSuccess(res, receipt);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Receipt failed');
    }
  }
);

// ── POST /api/bills ── Create and finalise a bill ──────────────────
billRouter.post(
  '/',
  [
    body('counterId').isInt({ min: 1 }),
    body('items').isArray({ min: 1 }),
    body('items.*.productId').isInt({ min: 1 }),
    body('items.*.qty').isFloat({ gt: 0 }),
    body('items.*.unitPrice').isFloat({ min: 0 }),
    body('payments').isArray({ min: 1 }),
    body('payments.*.method').isIn(['CASH', 'UPI', 'CREDIT']),
    body('payments.*.amount').isFloat({ gt: 0 }),
    body('discount').optional().isFloat({ min: 0 }),
    body('customerId').optional().isInt({ min: 1 }),
    body('shiftId').optional().isInt({ min: 1 }),
    body('note').optional().isString(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const result = await createBill({
        ...req.body,
        userId: req.user!.sub,
      });
      return sendSuccess(res, result, 'Bill created', 201);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Bill creation failed');
    }
  }
);

// ── POST /api/bills/hold ── Park a bill without payment ────────────
billRouter.post(
  '/hold',
  [
    body('counterId').isInt({ min: 1 }),
    body('items').isArray({ min: 1 }),
    body('items.*.productId').isInt({ min: 1 }),
    body('items.*.qty').isFloat({ gt: 0 }),
    body('items.*.unitPrice').isFloat({ min: 0 }),
    body('discount').optional().isFloat({ min: 0 }),
    body('customerId').optional().isInt({ min: 1 }),
    body('note').optional().isString(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const bill = await holdBill({ ...req.body, userId: req.user!.sub });
      return sendSuccess(res, bill, 'Bill held', 201);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Hold failed');
    }
  }
);

// ── DELETE /api/bills/:id/hold ── Delete a held bill ──────────────
billRouter.delete(
  '/:id/hold',
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id));
    const bill = await prisma.bill.findUnique({ where: { id } });
    if (!bill || bill.status !== 'HELD') return sendError(res, 'Held bill not found', 404);
    await prisma.billItem.deleteMany({ where: { billId: id } });
    await prisma.bill.delete({ where: { id } });
    return sendSuccess(res, null, 'Held bill discarded');
  }
);

// ── POST /api/bills/:id/cancel ── Owner only ───────────────────────
billRouter.post(
  '/:id/cancel',
  requireRole('OWNER'),
  [
    param('id').isInt({ min: 1 }),
    body('reason').trim().notEmpty().withMessage('reason is required'),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      await cancelBill(
        parseInt(String(req.params.id)),
        req.body.reason,
        req.user!.sub
      );
      return sendSuccess(res, null, 'Bill cancelled and stock reversed');
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Cancel failed');
    }
  }
);

// ── GET /api/bills/:id/a4 ── HTML invoice for A4 printing ─────────
billRouter.get(
  '/:id/a4',
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    try {
      const html = await renderA4Invoice(parseInt(String(req.params.id)));
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      return res.send(html);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'A4 invoice failed');
    }
  }
);

// ── PATCH /api/bills/:id/print-count ── track reprints ────────────
billRouter.patch(
  '/:id/print-count',
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id));
    const bill = await prisma.bill.update({
      where: { id },
      data: {
        printCount: { increment: 1 },
        printedAt: new Date(),
      },
    });
    return sendSuccess(res, { printCount: bill.printCount });
  }
);
