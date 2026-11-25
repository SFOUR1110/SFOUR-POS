import { Router, Request, Response } from 'express';
import { body, query } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { writeAuditLog } from '../services/audit.service';
import { recordStockMovement, getLiveStock } from '../services/stock.service';

export const stockRouter = Router();

stockRouter.use(authenticate);

// ── GET /api/stock/live ── current stock snapshot ─────────────────
stockRouter.get('/live', async (_req: Request, res: Response) => {
  const stock = await getLiveStock();
  return sendSuccess(res, stock);
});

// ── GET /api/stock/ledger ── filter by product / type / date ──────
stockRouter.get(
  '/ledger',
  [
    query('productId').optional().isInt(),
    query('type')
      .optional()
      .isIn(['PURCHASE', 'SALE', 'WASTAGE', 'ADJUSTMENT', 'MILK_COLLECTION']),
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { productId, type, from, to } = req.query as {
      productId?: string;
      type?: string;
      from?: string;
      to?: string;
    };

    const rows = await prisma.stockLedger.findMany({
      where: {
        ...(productId && { productId: parseInt(productId) }),
        ...(type && { type }),
        ...((from || to) && {
          createdAt: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lte: new Date(to) }),
          },
        }),
      },
      include: { product: { select: { name: true, unit: true } } },
      orderBy: { createdAt: 'desc' },
      take: 300,
    });

    return sendSuccess(res, rows);
  }
);

// ── POST /api/stock/wastage ── Owner only ─────────────────────────
stockRouter.post(
  '/wastage',
  requireRole('OWNER'),
  [
    body('productId').isInt({ min: 1 }),
    body('qty').isFloat({ gt: 0 }).withMessage('qty must be > 0'),
    body('reason').trim().notEmpty().withMessage('reason is required'),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { productId, qty, reason } = req.body as {
      productId: number;
      qty: number;
      reason: string;
    };

    try {
      const { balanceAfter } = await recordStockMovement({
        productId,
        type: 'WASTAGE',
        qtyChange: -Math.abs(qty), // always reduces stock
        refType: 'Manual',
        note: reason,
        userId: req.user!.sub,
      });

      await writeAuditLog({
        userId: req.user!.sub,
        action: 'STOCK_WASTAGE',
        entity: 'Product',
        entityId: productId,
        meta: { qty, reason, balanceAfter },
        ipAddress: req.ip,
      });

      return sendSuccess(res, { productId, balanceAfter }, 'Wastage recorded');
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Wastage failed');
    }
  }
);

// ── POST /api/stock/adjust ── Owner only ── manual correction ─────
stockRouter.post(
  '/adjust',
  requireRole('OWNER'),
  [
    body('productId').isInt({ min: 1 }),
    body('adjustment')
      .isFloat()
      .withMessage('adjustment is a number (positive=add, negative=remove)'),
    body('reason').trim().notEmpty().withMessage('reason is required'),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { productId, adjustment, reason } = req.body as {
      productId: number;
      adjustment: number;
      reason: string;
    };

    try {
      const { balanceAfter } = await recordStockMovement({
        productId,
        type: 'ADJUSTMENT',
        qtyChange: adjustment,
        refType: 'Manual',
        note: reason,
        userId: req.user!.sub,
      });

      await writeAuditLog({
        userId: req.user!.sub,
        action: 'STOCK_ADJUSTMENT',
        entity: 'Product',
        entityId: productId,
        meta: { adjustment, reason, balanceAfter },
        ipAddress: req.ip,
      });

      return sendSuccess(res, { productId, balanceAfter }, 'Stock adjusted');
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Adjustment failed');
    }
  }
);
