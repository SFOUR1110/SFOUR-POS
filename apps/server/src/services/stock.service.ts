import { Prisma, PrismaClient } from '@prisma/client';
import { prisma } from '../utils/prisma';

export type StockMovementType =
  | 'PURCHASE'
  | 'SALE'
  | 'WASTAGE'
  | 'ADJUSTMENT'
  | 'MILK_COLLECTION';

export interface StockMovement {
  productId: number;
  type: StockMovementType;
  qtyChange: number; // positive = in, negative = out
  refType?: string;
  refId?: number;
  note?: string;
  userId?: number;
}

/**
 * The single choke-point for every stock change. Updates Product.stockQty AND
 * writes a StockLedger row so the ledger and live stock can never drift apart.
 *
 * Pass a transaction client (tx) when calling inside prisma.$transaction so the
 * stock update and ledger row commit atomically with the parent operation
 * (e.g. a purchase or a bill).
 */
export async function recordStockMovement(
  movement: StockMovement,
  tx: Prisma.TransactionClient | PrismaClient = prisma
) {
  const product = await tx.product.findUnique({ where: { id: movement.productId } });
  if (!product) {
    throw new Error(`Product ${movement.productId} not found`);
  }

  const balanceAfter = product.stockQty + movement.qtyChange;
  if (balanceAfter < 0) {
    throw new Error(
      `Insufficient stock for "${product.name}". Available: ${product.stockQty}, requested change: ${movement.qtyChange}`
    );
  }

  await tx.product.update({
    where: { id: movement.productId },
    data: { stockQty: balanceAfter },
  });

  const ledgerRow = await tx.stockLedger.create({
    data: {
      productId: movement.productId,
      type: movement.type,
      qtyChange: movement.qtyChange,
      balanceAfter,
      refType: movement.refType,
      refId: movement.refId,
      note: movement.note,
      userId: movement.userId,
    },
  });

  return { product, balanceAfter, ledgerRow };
}

/** Live stock snapshot with a low-stock flag. */
export async function getLiveStock() {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });
  return products.map((p) => ({
    id: p.id,
    name: p.name,
    unit: p.unit,
    stockQty: p.stockQty,
    lowStockAt: p.lowStockAt,
    isLow: p.stockQty <= p.lowStockAt,
    price: p.price,
  }));
}
