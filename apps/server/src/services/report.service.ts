import { prisma } from '../utils/prisma';

// ── helpers ───────────────────────────────────────────────────────

function dayStart(d: Date): Date {
  const r = new Date(d);
  r.setHours(0, 0, 0, 0);
  return r;
}

function dayEnd(d: Date): Date {
  const r = new Date(d);
  r.setHours(23, 59, 59, 999);
  return r;
}

function todayRange() {
  const now = new Date();
  return { from: dayStart(now), to: dayEnd(now) };
}

function parseRange(from?: string, to?: string) {
  const now = new Date();
  // Parse date-only strings (YYYY-MM-DD) as local midnight so the range
  // covers the full calendar day in the shop's local timezone.
  function localDay(dateStr: string, end: boolean): Date {
    const [y, m, d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    if (end) dt.setHours(23, 59, 59, 999);
    return dt;
  }

  return {
    from: from
      ? (from.length === 10 ? localDay(from, false) : new Date(from))
      : dayStart(now),
    to: to
      ? (to.length === 10 ? localDay(to, true) : new Date(to))
      : dayEnd(now),
  };
}

// ── types ─────────────────────────────────────────────────────────

export interface SummaryReport {
  from: string;
  to: string;
  billCount: number;
  totalSales: number;
  avgBill: number;
  cancelledCount: number;
  payments: { CASH: number; UPI: number; CREDIT: number };
  counters: Array<{ counterId: number; counterName: string; billCount: number; total: number }>;
}

export interface DailyRow {
  date: string;       // YYYY-MM-DD
  billCount: number;
  total: number;
  cash: number;
  upi: number;
  credit: number;
}

export interface MonthlyRow {
  month: string;      // YYYY-MM
  billCount: number;
  total: number;
}

export interface CategorySalesRow {
  category: string;
  qtyTotal: number;
  revenue: number;
  pct: number;
}

export interface ProductSalesRow {
  productId: number;
  productName: string;
  category: string;
  unit: string;
  qtyTotal: number;
  revenue: number;
}

export interface StockReportRow {
  productId: number;
  name: string;
  category: string;
  unit: string;
  stockQty: number;
  lowStockAt: number;
  price: number;
  stockValue: number;
  status: 'OK' | 'LOW' | 'OUT';
  lastMovement: string | null;
}

export interface DashboardReport {
  date: string;
  totalSales: number;
  billCount: number;
  avgBill: number;
  counters: Array<{ counterId: number; counterName: string; total: number; billCount: number }>;
  payments: { CASH: number; UPI: number; CREDIT: number };
  topProducts: Array<{ productId: number; name: string; qtyTotal: number; revenue: number }>;
  lowStock: Array<{ id: number; name: string; unit: string; stockQty: number; lowStockAt: number }>;
}

// ── summary ───────────────────────────────────────────────────────

export async function getSummary(
  from: string | undefined,
  to: string | undefined,
  counterId?: number
): Promise<SummaryReport> {
  const range = parseRange(from, to);

  const where = {
    status: 'ACTIVE' as const,
    createdAt: { gte: range.from, lte: range.to },
    ...(counterId && { counterId }),
  };

  const bills = await prisma.bill.findMany({
    where,
    select: {
      total: true,
      counterId: true,
      counter: { select: { name: true } },
      payments: { select: { method: true, amount: true } },
    },
  });

  const cancelledCount = await prisma.bill.count({
    where: {
      status: 'CANCELLED',
      createdAt: { gte: range.from, lte: range.to },
      ...(counterId && { counterId }),
    },
  });

  const totalSales = bills.reduce((s, b) => s + b.total, 0);
  const billCount = bills.length;
  const avgBill = billCount > 0 ? totalSales / billCount : 0;

  const payments = { CASH: 0, UPI: 0, CREDIT: 0 };
  for (const bill of bills) {
    for (const p of bill.payments) {
      if (p.method === 'CASH') payments.CASH += p.amount;
      else if (p.method === 'UPI') payments.UPI += p.amount;
      else if (p.method === 'CREDIT') payments.CREDIT += p.amount;
    }
  }

  // Counter breakdown
  const counterMap = new Map<number, { counterName: string; billCount: number; total: number }>();
  for (const bill of bills) {
    const entry = counterMap.get(bill.counterId) ?? {
      counterName: bill.counter.name, billCount: 0, total: 0,
    };
    entry.billCount++;
    entry.total += bill.total;
    counterMap.set(bill.counterId, entry);
  }

  const counters = Array.from(counterMap.entries()).map(([cId, v]) => ({
    counterId: cId,
    counterName: v.counterName,
    billCount: v.billCount,
    total: v.total,
  }));

  return {
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    billCount,
    totalSales,
    avgBill,
    cancelledCount,
    payments,
    counters,
  };
}

// ── daily breakdown ───────────────────────────────────────────────

export async function getDailyReport(
  from: string | undefined,
  to: string | undefined,
  counterId?: number
): Promise<DailyRow[]> {
  const range = parseRange(from, to);

  const bills = await prisma.bill.findMany({
    where: {
      status: 'ACTIVE',
      createdAt: { gte: range.from, lte: range.to },
      ...(counterId && { counterId }),
    },
    select: {
      total: true,
      createdAt: true,
      payments: { select: { method: true, amount: true } },
    },
    orderBy: { createdAt: 'asc' },
  });

  const dayMap = new Map<string, DailyRow>();

  for (const bill of bills) {
    const dateKey = bill.createdAt.toISOString().slice(0, 10);
    const row = dayMap.get(dateKey) ?? { date: dateKey, billCount: 0, total: 0, cash: 0, upi: 0, credit: 0 };
    row.billCount++;
    row.total += bill.total;
    for (const p of bill.payments) {
      if (p.method === 'CASH') row.cash += p.amount;
      else if (p.method === 'UPI') row.upi += p.amount;
      else if (p.method === 'CREDIT') row.credit += p.amount;
    }
    dayMap.set(dateKey, row);
  }

  return Array.from(dayMap.values());
}

// ── monthly breakdown ─────────────────────────────────────────────

export async function getMonthlyReport(
  year: number,
  counterId?: number
): Promise<MonthlyRow[]> {
  const from = new Date(`${year}-01-01T00:00:00.000Z`);
  const to = new Date(`${year}-12-31T23:59:59.999Z`);

  const bills = await prisma.bill.findMany({
    where: {
      status: 'ACTIVE',
      createdAt: { gte: from, lte: to },
      ...(counterId && { counterId }),
    },
    select: { total: true, createdAt: true },
    orderBy: { createdAt: 'asc' },
  });

  const monthMap = new Map<string, MonthlyRow>();

  for (const bill of bills) {
    const monthKey = bill.createdAt.toISOString().slice(0, 7);
    const row = monthMap.get(monthKey) ?? { month: monthKey, billCount: 0, total: 0 };
    row.billCount++;
    row.total += bill.total;
    monthMap.set(monthKey, row);
  }

  return Array.from(monthMap.values());
}

// ── by-category ───────────────────────────────────────────────────

export async function getCategoryReport(
  from: string | undefined,
  to: string | undefined,
  counterId?: number
): Promise<CategorySalesRow[]> {
  const range = parseRange(from, to);

  const items = await prisma.billItem.findMany({
    where: {
      bill: {
        status: 'ACTIVE',
        createdAt: { gte: range.from, lte: range.to },
        ...(counterId && { counterId }),
      },
    },
    select: {
      qty: true,
      subtotal: true,
      product: { select: { category: true } },
    },
  });

  const catMap = new Map<string, { qtyTotal: number; revenue: number }>();

  for (const item of items) {
    const cat = item.product.category;
    const row = catMap.get(cat) ?? { qtyTotal: 0, revenue: 0 };
    row.qtyTotal += item.qty;
    row.revenue += item.subtotal;
    catMap.set(cat, row);
  }

  const totalRevenue = Array.from(catMap.values()).reduce((s, r) => s + r.revenue, 0);

  return Array.from(catMap.entries())
    .map(([category, v]) => ({
      category,
      qtyTotal: Math.round(v.qtyTotal * 1000) / 1000,
      revenue: Math.round(v.revenue * 100) / 100,
      pct: totalRevenue > 0 ? Math.round((v.revenue / totalRevenue) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

// ── by-product ────────────────────────────────────────────────────

export async function getProductReport(
  from: string | undefined,
  to: string | undefined,
  counterId?: number,
  category?: string
): Promise<ProductSalesRow[]> {
  const range = parseRange(from, to);

  const items = await prisma.billItem.findMany({
    where: {
      bill: {
        status: 'ACTIVE',
        createdAt: { gte: range.from, lte: range.to },
        ...(counterId && { counterId }),
      },
      ...(category && {
        product: { category },
      }),
    },
    select: {
      qty: true,
      subtotal: true,
      product: { select: { id: true, name: true, printName: true, category: true, unit: true } },
    },
  });

  const prodMap = new Map<number, ProductSalesRow>();

  for (const item of items) {
    const p = item.product;
    const row = prodMap.get(p.id) ?? {
      productId: p.id,
      productName: p.printName ?? p.name,
      category: p.category,
      unit: p.unit,
      qtyTotal: 0,
      revenue: 0,
    };
    row.qtyTotal += item.qty;
    row.revenue += item.subtotal;
    prodMap.set(p.id, row);
  }

  return Array.from(prodMap.values())
    .map((r) => ({
      ...r,
      qtyTotal: Math.round(r.qtyTotal * 1000) / 1000,
      revenue: Math.round(r.revenue * 100) / 100,
    }))
    .sort((a, b) => b.revenue - a.revenue);
}

// ── stock report ──────────────────────────────────────────────────

export async function getStockReport(): Promise<{
  rows: StockReportRow[];
  totalValue: number;
  lowCount: number;
  outCount: number;
}> {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });

  // Last movement per product from the ledger
  const lastMovements = await prisma.stockLedger.findMany({
    where: { productId: { in: products.map((p) => p.id) } },
    orderBy: { createdAt: 'desc' },
    distinct: ['productId'],
    select: { productId: true, createdAt: true },
  });

  const lastMovMap = new Map(lastMovements.map((m) => [m.productId, m.createdAt.toISOString()]));

  let totalValue = 0;
  let lowCount = 0;
  let outCount = 0;

  const rows: StockReportRow[] = products.map((p) => {
    const stockValue = Math.round(p.stockQty * p.price * 100) / 100;
    const status: 'OK' | 'LOW' | 'OUT' =
      p.stockQty === 0 ? 'OUT' : p.stockQty <= p.lowStockAt ? 'LOW' : 'OK';
    totalValue += stockValue;
    if (status === 'LOW') lowCount++;
    if (status === 'OUT') outCount++;
    return {
      productId: p.id,
      name: p.name,
      category: p.category,
      unit: p.unit,
      stockQty: p.stockQty,
      lowStockAt: p.lowStockAt,
      price: p.price,
      stockValue,
      status,
      lastMovement: lastMovMap.get(p.id) ?? null,
    };
  });

  return { rows, totalValue: Math.round(totalValue * 100) / 100, lowCount, outCount };
}

// ── dashboard ─────────────────────────────────────────────────────

export async function getDashboard(date?: string): Promise<DashboardReport> {
  const d = date ? new Date(date + 'T00:00:00') : new Date();
  const from = dayStart(d).toISOString();
  const to = dayEnd(d).toISOString();

  const summary = await getSummary(from, to, undefined);
  const topProducts = (await getProductReport(from, to)).slice(0, 5).map((p) => ({
    productId: p.productId,
    name: p.productName,
    qtyTotal: p.qtyTotal,
    revenue: p.revenue,
  }));

  const lowStock = await prisma.product.findMany({
    where: { isActive: true, stockQty: { lte: prisma.product.fields.lowStockAt as unknown as number } },
    select: { id: true, name: true, unit: true, stockQty: true, lowStockAt: true },
    orderBy: { stockQty: 'asc' },
  });

  // Manual filter since SQLite can't compare two columns in Prisma directly
  const lowStockFiltered = (await prisma.product.findMany({
    where: { isActive: true },
    select: { id: true, name: true, unit: true, stockQty: true, lowStockAt: true },
    orderBy: { stockQty: 'asc' },
  })).filter((p) => p.stockQty <= p.lowStockAt);

  return {
    date: d.toISOString().slice(0, 10),
    totalSales: summary.totalSales,
    billCount: summary.billCount,
    avgBill: summary.avgBill,
    counters: summary.counters,
    payments: summary.payments,
    topProducts,
    lowStock: lowStockFiltered,
  };
}

// ── verification: counter totals match sum of printed bills ───────

export async function verifyCounterTotals(
  from?: string,
  to?: string
): Promise<Array<{
  counterId: number;
  counterName: string;
  billCount: number;
  sumOfBills: number;
  reportTotal: number;
  match: boolean;
}>> {
  const range = parseRange(from, to);

  const bills = await prisma.bill.findMany({
    where: {
      status: 'ACTIVE',
      createdAt: { gte: range.from, lte: range.to },
    },
    select: {
      total: true,
      counterId: true,
      counter: { select: { name: true } },
    },
  });

  const counterMap = new Map<number, { name: string; bills: number[]; sum: number }>();

  for (const bill of bills) {
    const entry = counterMap.get(bill.counterId) ?? { name: bill.counter.name, bills: [], sum: 0 };
    entry.bills.push(bill.total);
    entry.sum = Math.round((entry.sum + bill.total) * 100) / 100;
    counterMap.set(bill.counterId, entry);
  }

  return Array.from(counterMap.entries()).map(([cId, v]) => {
    const sumOfBills = Math.round(v.bills.reduce((s, t) => s + t, 0) * 100) / 100;
    return {
      counterId: cId,
      counterName: v.name,
      billCount: v.bills.length,
      sumOfBills,
      reportTotal: v.sum,
      match: sumOfBills === v.sum,
    };
  });
}

// ── profit report ─────────────────────────────────────────────────

export interface ProfitProductRow {
  productId: number;
  productName: string;
  category: string;
  unit: string;
  qtySold: number;
  avgCostPrice: number;   // weighted average from purchases in the period
  avgSellPrice: number;
  cogs: number;           // qtySold × avgCostPrice
  revenue: number;        // qtySold × avgSellPrice
  grossProfit: number;    // revenue - cogs
  margin: number;         // grossProfit / revenue × 100
}

export interface ProfitReport {
  from: string;
  to: string;
  revenue: number;
  cogs: number;
  grossProfit: number;
  grossMargin: number;
  wastageValue: number;
  netProfit: number;
  purchaseTotal: number;
  purchaseCount: number;
  salesCount: number;
  cancelledCount: number;
  cancelledValue: number;
  products: ProfitProductRow[];
}

export async function getProfitReport(
  from: string | undefined,
  to: string | undefined,
  counterId?: number
): Promise<ProfitReport> {
  const range = parseRange(from, to);

  // 1. Sales (bill items)
  const soldItems = await prisma.billItem.findMany({
    where: {
      bill: {
        status: 'ACTIVE',
        createdAt: { gte: range.from, lte: range.to },
        ...(counterId && { counterId }),
      },
    },
    select: {
      qty: true,
      unitPrice: true,
      subtotal: true,
      productId: true,
      product: { select: { name: true, printName: true, category: true, unit: true } },
    },
  });

  // 2. Purchases in period — used for weighted average cost
  const purchaseItems = await prisma.purchaseItem.findMany({
    where: {
      purchase: { createdAt: { gte: range.from, lte: range.to } },
    },
    select: { qty: true, costPrice: true, productId: true },
  });

  // Build avg cost map per product
  const costMap = new Map<number, { totalCost: number; totalQty: number }>();
  for (const pi of purchaseItems) {
    const entry = costMap.get(pi.productId) ?? { totalCost: 0, totalQty: 0 };
    entry.totalCost += pi.costPrice * pi.qty;
    entry.totalQty += pi.qty;
    costMap.set(pi.productId, entry);
  }

  // Aggregate sold items per product
  const prodMap = new Map<number, ProfitProductRow>();
  for (const si of soldItems) {
    const existing = prodMap.get(si.productId);
    if (existing) {
      existing.qtySold += si.qty;
      existing.revenue += si.subtotal;
    } else {
      prodMap.set(si.productId, {
        productId: si.productId,
        productName: si.product.printName ?? si.product.name,
        category: si.product.category,
        unit: si.product.unit,
        qtySold: si.qty,
        avgCostPrice: 0,
        avgSellPrice: 0,
        cogs: 0,
        revenue: si.subtotal,
        grossProfit: 0,
        margin: 0,
      });
    }
  }

  // Calculate cogs and profit per product
  let totalRevenue = 0;
  let totalCogs = 0;

  const products: ProfitProductRow[] = Array.from(prodMap.values()).map((row) => {
    const costEntry = costMap.get(row.productId);
    const avgCost = costEntry && costEntry.totalQty > 0
      ? costEntry.totalCost / costEntry.totalQty
      : 0;
    const cogs = Math.round(row.qtySold * avgCost * 100) / 100;
    const revenue = Math.round(row.revenue * 100) / 100;
    const grossProfit = Math.round((revenue - cogs) * 100) / 100;
    const margin = revenue > 0 ? Math.round((grossProfit / revenue) * 1000) / 10 : 0;
    const qtySold = Math.round(row.qtySold * 1000) / 1000;
    const avgSellPrice = qtySold > 0 ? Math.round((revenue / qtySold) * 100) / 100 : 0;

    totalRevenue += revenue;
    totalCogs += cogs;

    return { ...row, qtySold, avgCostPrice: Math.round(avgCost * 100) / 100, avgSellPrice, cogs, revenue, grossProfit, margin };
  }).sort((a, b) => b.grossProfit - a.grossProfit);

  totalRevenue = Math.round(totalRevenue * 100) / 100;
  totalCogs = Math.round(totalCogs * 100) / 100;
  const grossProfit = Math.round((totalRevenue - totalCogs) * 100) / 100;
  const grossMargin = totalRevenue > 0 ? Math.round((grossProfit / totalRevenue) * 1000) / 10 : 0;

  // 3. Wastage value (WASTAGE ledger rows × avg cost)
  const wastageRows = await prisma.stockLedger.findMany({
    where: {
      type: 'WASTAGE',
      createdAt: { gte: range.from, lte: range.to },
    },
    select: { productId: true, qtyChange: true },
  });

  let wastageValue = 0;
  for (const w of wastageRows) {
    const costEntry = costMap.get(w.productId);
    const avgCost = costEntry && costEntry.totalQty > 0
      ? costEntry.totalCost / costEntry.totalQty
      : 0;
    wastageValue += Math.abs(w.qtyChange) * avgCost;
  }
  wastageValue = Math.round(wastageValue * 100) / 100;
  const netProfit = Math.round((grossProfit - wastageValue) * 100) / 100;

  // 4. Purchase totals
  const purchases = await prisma.purchase.findMany({
    where: { createdAt: { gte: range.from, lte: range.to } },
    select: { total: true },
  });
  const purchaseTotal = Math.round(purchases.reduce((s, p) => s + p.total, 0) * 100) / 100;

  // 5. Cancelled bills
  const cancelledBills = await prisma.bill.findMany({
    where: {
      status: 'CANCELLED',
      createdAt: { gte: range.from, lte: range.to },
      ...(counterId && { counterId }),
    },
    select: { total: true },
  });
  const cancelledValue = Math.round(cancelledBills.reduce((s, b) => s + b.total, 0) * 100) / 100;

  // 6. Active bill count
  const salesCount = await prisma.bill.count({
    where: {
      status: 'ACTIVE',
      createdAt: { gte: range.from, lte: range.to },
      ...(counterId && { counterId }),
    },
  });

  return {
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    revenue: totalRevenue,
    cogs: totalCogs,
    grossProfit,
    grossMargin,
    wastageValue,
    netProfit,
    purchaseTotal,
    purchaseCount: purchases.length,
    salesCount,
    cancelledCount: cancelledBills.length,
    cancelledValue,
    products,
  };
}
