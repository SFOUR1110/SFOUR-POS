import { Router, Request, Response } from 'express';
import { body, param, query } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { writeAuditLog } from '../services/audit.service';
import { recordStockMovement } from '../services/stock.service';

export const milkRouter = Router();

milkRouter.use(authenticate);

// ── GET /api/milk-collections ── filter by farmer / date / shift ──
milkRouter.get(
  '/',
  [
    query('farmerId').optional().isInt(),
    query('shift').optional().isIn(['AM', 'PM']),
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { farmerId, shift, from, to } = req.query as {
      farmerId?: string;
      shift?: string;
      from?: string;
      to?: string;
    };

    const collections = await prisma.milkCollection.findMany({
      where: {
        ...(farmerId && { farmerId: parseInt(farmerId) }),
        ...(shift && { shift }),
        ...((from || to) && {
          collectedAt: {
            ...(from && { gte: new Date(from) }),
            ...(to && { lte: new Date(to) }),
          },
        }),
      },
      include: { farmer: true },
      orderBy: { collectedAt: 'desc' },
      take: 200,
    });

    return sendSuccess(res, collections);
  }
);

// ── POST /api/milk-collections ── record farmer milk + feed stock ──
milkRouter.post(
  '/',
  [
    body('farmerId').isInt({ min: 1 }).withMessage('farmerId is required'),
    body('qtyLitres').isFloat({ gt: 0 }).withMessage('qtyLitres must be > 0'),
    body('fatPercent').optional().isFloat({ min: 0 }),
    body('ratePerLitre').optional().isFloat({ min: 0 }),
    body('shift').optional().isIn(['AM', 'PM']),
    body('productId').optional().isInt({ min: 1 }),
    body('notes').optional().trim(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const {
      farmerId,
      qtyLitres,
      fatPercent,
      ratePerLitre,
      shift,
      productId,
      notes,
    } = req.body as {
      farmerId: number;
      qtyLitres: number;
      fatPercent?: number;
      ratePerLitre?: number;
      shift?: string;
      productId?: number;
      notes?: string;
    };

    const farmer = await prisma.farmer.findUnique({ where: { id: farmerId } });
    if (!farmer || !farmer.isActive) {
      return sendError(res, 'Farmer not found or inactive', 404);
    }

    // Rate defaults to the farmer's configured rate.
    const rate = ratePerLitre ?? farmer.ratePerLitre;
    const amount = qtyLitres * rate;
    const userId = req.user!.sub;

    // Determine which raw-milk product to feed. Use explicit productId or the
    // first product flagged isRawMilk.
    let targetProductId = productId;
    if (!targetProductId) {
      const rawMilk = await prisma.product.findFirst({
        where: { isRawMilk: true, isActive: true },
      });
      targetProductId = rawMilk?.id;
    }

    try {
      const collection = await prisma.$transaction(async (tx) => {
        const created = await tx.milkCollection.create({
          data: {
            farmerId,
            userId,
            productId: targetProductId,
            shift: shift ?? 'AM',
            qtyLitres,
            fatPercent: fatPercent ?? 0,
            ratePerLitre: rate,
            amount,
            notes,
          },
        });

        // Feed the raw-milk product's sellable stock, if one is configured.
        if (targetProductId) {
          await recordStockMovement(
            {
              productId: targetProductId,
              type: 'MILK_COLLECTION',
              qtyChange: qtyLitres,
              refType: 'MilkCollection',
              refId: created.id,
              note: `Farmer ${farmer.name} (${shift ?? 'AM'})`,
              userId,
            },
            tx
          );
        }

        // We owe the farmer for the milk.
        await tx.farmer.update({
          where: { id: farmerId },
          data: { balance: { increment: amount } },
        });

        return created;
      });

      await writeAuditLog({
        userId,
        action: 'MILK_COLLECTION',
        entity: 'MilkCollection',
        entityId: collection.id,
        meta: { farmerId, qtyLitres, amount, fedProductId: targetProductId },
        ipAddress: req.ip,
      });

      return sendSuccess(res, collection, 'Milk collection recorded', 201);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Collection failed';
      return sendError(res, message);
    }
  }
);
