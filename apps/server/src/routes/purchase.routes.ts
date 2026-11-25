import { Router, Request, Response } from 'express';
import { body, param, query } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { writeAuditLog } from '../services/audit.service';
import { recordStockMovement } from '../services/stock.service';
import { getAllSettings } from '../services/settings.service';

function roundMoney(n: number) {
  return Math.round(n * 100) / 100;
}

function lineGst(subtotal: number, rate: number, inclusive: boolean) {
  if (rate <= 0 || subtotal <= 0) return 0;
  const raw = inclusive ? (subtotal * rate) / (100 + rate) : (subtotal * rate) / 100;
  return roundMoney(raw);
}

export const purchaseRouter = Router();

purchaseRouter.use(authenticate);

// ── GET /api/purchases ── filter by supplier / date ───────────────
purchaseRouter.get(
  '/',
  [
    query('supplierId').optional().isInt(),
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
    query('invoice').optional().trim(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { supplierId, from, to, invoice } = req.query as {
      supplierId?: string;
      from?: string;
      to?: string;
      invoice?: string;
    };

    const purchases = await prisma.purchase.findMany({
      where: {
        ...(supplierId && { supplierId: parseInt(supplierId) }),
        ...(invoice && { invoiceNo: { contains: invoice } }),
        ...((from || to) && {
          createdAt: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lte: new Date(to) }),
          },
        }),
      },
      include: { supplier: true, items: { include: { product: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });

    return sendSuccess(res, purchases);
  }
);

// ── GET /api/purchases/:id ────────────────────────────────────────
purchaseRouter.get(
  '/:id',
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const id = parseInt(String(req.params.id));
    const purchase = await prisma.purchase.findUnique({
      where: { id },
      include: { supplier: true, items: { include: { product: true } } },
    });
    if (!purchase) return sendError(res, 'Purchase not found', 404);
    return sendSuccess(res, purchase);
  }
);

// ── POST /api/purchases ── Owner only ── creates purchase + stock in
purchaseRouter.post(
  '/',
  requireRole('OWNER'),
  [
    body('supplierId').isInt({ min: 1 }).withMessage('supplierId is required'),
    body('invoiceNo').optional().trim(),
    body('notes').optional().trim(),
    body('items').isArray({ min: 1 }).withMessage('At least one item is required'),
    body('items.*.productId').isInt({ min: 1 }),
    body('items.*.qty').isFloat({ gt: 0 }),
    body('items.*.costPrice').isFloat({ min: 0 }),
    body('items.*.sellingPrice').optional().isFloat({ min: 0 }),
    body('items.*.gstRate').optional().isFloat({ min: 0, max: 100 }),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { supplierId, invoiceNo, notes, items } = req.body as {
      supplierId: number;
      invoiceNo?: string;
      notes?: string;
      items: { productId: number; qty: number; costPrice: number; sellingPrice?: number; gstRate?: number }[];
    };

    // Validate supplier exists
    const supplier = await prisma.supplier.findUnique({ where: { id: supplierId } });
    if (!supplier || !supplier.isActive) {
      return sendError(res, 'Supplier not found or inactive', 404);
    }

    const userId = req.user!.sub;

    try {
      const settings = await getAllSettings();
      const gstOn = settings.gstEnabled === 'true';
      const inclusive = (settings.gstType ?? 'INCLUSIVE') !== 'EXCLUSIVE';
      const shopRate = Number(settings.gstRate) || 0;
      const products = await prisma.product.findMany({
        where: { id: { in: items.map((it) => it.productId) } },
      });
      const productById = new Map(products.map((p) => [p.id, p]));
      if (items.some((it) => !productById.get(it.productId))) {
        return sendError(res, 'Product not found', 404);
      }

      const priced = items.map((it) => {
        const product = productById.get(it.productId);
        const subtotal = roundMoney(it.qty * it.costPrice);
        const slab = product?.taxSlab != null && product.taxSlab !== '' ? Number(product.taxSlab) : NaN;
        const rate = !gstOn
          ? 0
          : it.gstRate != null
            ? it.gstRate
            : Number.isFinite(slab)
              ? slab
              : shopRate;
        const gstAmount = gstOn ? lineGst(subtotal, rate, inclusive) : 0;
        const sellingPrice = it.sellingPrice != null
          ? it.sellingPrice
          : (product?.price ?? 0);
        return { ...it, subtotal, rate, gstAmount, sellingPrice };
      });
      const total = roundMoney(priced.reduce((sum, it) => sum + it.subtotal, 0));
      const gstAmount = roundMoney(priced.reduce((sum, it) => sum + it.gstAmount, 0));
      const invoiceTotal = inclusive ? total : roundMoney(total + gstAmount);

      const result = await prisma.$transaction(async (tx) => {
        const purchase = await tx.purchase.create({
          data: { supplierId, invoiceNo, notes, userId, total, gstAmount, invoiceTotal },
        });

        for (const it of priced) {
          await tx.purchaseItem.create({
            data: {
              purchaseId: purchase.id,
              productId: it.productId,
              qty: it.qty,
              costPrice: it.costPrice,
              subtotal: it.subtotal,
              sellingPrice: it.sellingPrice,
              gstRate: it.rate,
              gstAmount: it.gstAmount,
            },
          });

          await recordStockMovement(
            {
              productId: it.productId,
              type: 'PURCHASE',
              qtyChange: it.qty, // incoming stock
              refType: 'Purchase',
              refId: purchase.id,
              note: invoiceNo ? `Invoice ${invoiceNo}` : undefined,
              userId,
            },
            tx
          );
        }

        // 3. Increase supplier balance (we owe them)
        await tx.supplier.update({
          where: { id: supplierId },
          data: { balance: { increment: invoiceTotal } },
        });

        return purchase;
      });

      await writeAuditLog({
        userId,
        action: 'CREATE_PURCHASE',
        entity: 'Purchase',
        entityId: result.id,
        meta: { supplierId, itemCount: items.length, total: result.total },
        ipAddress: req.ip,
      });

      const full = await prisma.purchase.findUnique({
        where: { id: result.id },
        include: { supplier: true, items: { include: { product: true } } },
      });

      return sendSuccess(res, full, 'Purchase recorded', 201);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Purchase failed';
      return sendError(res, message);
    }
  }
);
