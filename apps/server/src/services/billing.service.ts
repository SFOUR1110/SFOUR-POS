import { Prisma } from '@prisma/client';
import { prisma } from '../utils/prisma';
import { recordStockMovement } from './stock.service';
import { writeAuditLog } from './audit.service';

export interface BillItemInput {
  productId: number;
  qty: number;           // litres / kg / pcs
  unitPrice: number;
  note?: string;
}

export interface PaymentInput {
  method: 'CASH' | 'UPI' | 'CREDIT';
  amount: number;
}

export interface CreateBillParams {
  counterId: number;
  userId: number;
  shiftId?: number;
  customerId?: number;
  items: BillItemInput[];
  payments: PaymentInput[];
  discount?: number;
  note?: string;
}

export interface BillResult {
  id: number;
  billNo: string;
  tokenNo: number;
  total: number;
  change: number;
}

/**
 * Creates a complete bill atomically:
 * 1. Atomically increments counter's lastBillSeq and lastTokenSeq
 * 2. Creates Bill + BillItems
 * 3. Deducts stock for each item via recordStockMovement (type=SALE)
 * 4. Records Payment rows
 * 5. If any payment is CREDIT, increments customer balance
 * 6. Writes audit log
 */
export async function createBill(params: CreateBillParams): Promise<BillResult> {
  const {
    counterId,
    userId,
    shiftId,
    customerId,
    items,
    payments,
    discount = 0,
    note,
  } = params;

  const subtotal = items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  const total = Math.max(0, subtotal - discount);
  const totalPaid = payments.reduce((s, p) => s + p.amount, 0);
  const change = Math.max(0, totalPaid - total);
  const creditAmount = payments
    .filter((p) => p.method === 'CREDIT')
    .reduce((s, p) => s + p.amount, 0);

  if (creditAmount > 0 && !customerId) {
    throw new Error('Select a customer for a credit sale');
  }

  const result = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    // 1. Atomically increment bill and token sequences on the counter
    const counter = await tx.counter.update({
      where: { id: counterId },
      data: {
        lastBillSeq: { increment: 1 },
        lastTokenSeq: { increment: 1 },
      },
    });

    const billNo = `${counter.billPrefix}${counter.id}-${String(counter.lastBillSeq).padStart(4, '0')}`;
    const tokenNo = counter.lastTokenSeq;

    // 2. Create the bill
    const bill = await tx.bill.create({
      data: {
        billNo,
        tokenNo,
        counterId,
        userId,
        shiftId,
        customerId,
        subtotal,
        discount,
        total,
        status: 'ACTIVE',
        note,
      },
    });

    // 3. Create bill items + deduct stock for each
    for (const item of items) {
      const subtotalItem = item.qty * item.unitPrice;
      await tx.billItem.create({
        data: {
          billId: bill.id,
          productId: item.productId,
          qty: item.qty,
          unitPrice: item.unitPrice,
          subtotal: subtotalItem,
        },
      });

      await recordStockMovement(
        {
          productId: item.productId,
          type: 'SALE',
          qtyChange: -item.qty, // negative = stock goes out
          refType: 'Bill',
          refId: bill.id,
          note: `Bill ${billNo}`,
          userId,
        },
        tx
      );
    }

    // 4. Record payments
    for (const payment of payments) {
      await tx.payment.create({
        data: { billId: bill.id, method: payment.method, amount: payment.amount },
      });
    }

    // 5. If credit payment, increase customer balance
    if (customerId && creditAmount > 0) {
      await tx.customer.update({
        where: { id: customerId },
        data: { balance: { increment: creditAmount } },
      });
    }

    // 6. Update shift totalSales if linked
    if (shiftId) {
      await tx.shift.update({
        where: { id: shiftId },
        data: { totalSales: { increment: total } },
      });
    }

    return { bill, tokenNo, change };
  });

  await writeAuditLog({
    userId,
    action: 'CREATE_BILL',
    entity: 'Bill',
    entityId: result.bill.id,
    meta: { billNo: result.bill.billNo, total, itemCount: items.length },
  });

  return {
    id: result.bill.id,
    billNo: result.bill.billNo,
    tokenNo: result.tokenNo,
    total,
    change: result.change,
  };
}

/**
 * Returns a full bill with all data needed to render a receipt.
 */
export async function getBillForPrint(billId: number) {
  return prisma.bill.findUnique({
    where: { id: billId },
    include: {
      items: {
        include: {
          product: { select: { name: true, printName: true, unit: true } },
        },
      },
      payments: true,
      customer: { select: { name: true, phone: true } },
      counter: { select: { name: true, billPrefix: true } },
      user: { select: { name: true } },
    },
  });
}

/**
 * Holds a bill (parks it without finalizing). Creates the bill with HELD status.
 * Items are NOT deducted from stock until the bill is resumed and finalised.
 */
export async function holdBill(params: Omit<CreateBillParams, 'payments'>) {
  const { counterId, userId, shiftId, customerId, items, discount = 0, note } = params;
  const subtotal = items.reduce((s, i) => s + i.qty * i.unitPrice, 0);
  const total = Math.max(0, subtotal - discount);

  const counter = await prisma.counter.update({
    where: { id: counterId },
    data: { lastBillSeq: { increment: 1 } },
  });

  const billNo = `${counter.billPrefix}${counter.id}-${String(counter.lastBillSeq).padStart(4, '0')}-HELD`;

  const bill = await prisma.bill.create({
    data: {
      billNo,
      counterId,
      userId,
      shiftId,
      customerId,
      subtotal,
      discount,
      total,
      status: 'HELD',
      note,
      items: {
        create: items.map((i) => ({
          productId: i.productId,
          qty: i.qty,
          unitPrice: i.unitPrice,
          subtotal: i.qty * i.unitPrice,
        })),
      },
    },
    include: { items: { include: { product: true } } },
  });

  return bill;
}

/**
 * Cancels an ACTIVE bill: reverses stock (SALE→re-add), creates Cancellation row.
 */
export async function cancelBill(
  billId: number,
  reason: string,
  userId: number
) {
  const bill = await prisma.bill.findUnique({
    where: { id: billId },
    include: { items: true },
  });

  if (!bill) throw new Error('Bill not found');
  if (bill.status !== 'ACTIVE') throw new Error(`Cannot cancel bill with status ${bill.status}`);

  await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
    // Reverse stock deductions
    for (const item of bill.items) {
      await recordStockMovement(
        {
          productId: item.productId,
          type: 'ADJUSTMENT',
          qtyChange: item.qty, // add back
          refType: 'Bill',
          refId: bill.id,
          note: `Cancel bill ${bill.billNo}`,
          userId,
        },
        tx
      );
    }

    await tx.bill.update({ where: { id: billId }, data: { status: 'CANCELLED' } });
    await tx.cancellation.create({ data: { billId, cancelledBy: userId, reason } });

    // Reverse shift totalSales
    if (bill.shiftId) {
      await tx.shift.update({
        where: { id: bill.shiftId },
        data: { totalSales: { decrement: bill.total } },
      });
    }
  });

  await writeAuditLog({ userId, action: 'CANCEL_BILL', entity: 'Bill', entityId: billId, meta: { reason } });
}
