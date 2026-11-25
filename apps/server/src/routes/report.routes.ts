import { Router, Request, Response } from 'express';
import { query } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate } from '../middleware/authenticate';
import { sendSuccess, sendError } from '../utils/response';
import {
  getSummary,
  getDailyReport,
  getMonthlyReport,
  getCategoryReport,
  getProductReport,
  getStockReport,
  getDashboard,
  verifyCounterTotals,
} from '../services/report.service';

export const reportRouter = Router();
reportRouter.use(authenticate);

// ── GET /api/reports/dashboard ────────────────────────────────────
reportRouter.get('/dashboard', async (req: Request, res: Response) => {
  try {
    const data = await getDashboard(req.query.date as string | undefined);
    return sendSuccess(res, data);
  } catch (err) {
    return sendError(res, err instanceof Error ? err.message : 'Dashboard failed');
  }
});

// ── GET /api/reports/summary ──────────────────────────────────────
reportRouter.get(
  '/summary',
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
    query('counterId').optional().isInt(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const { from, to, counterId } = req.query as Record<string, string>;
      const data = await getSummary(from, to, counterId ? parseInt(counterId) : undefined);
      return sendSuccess(res, data);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Summary failed');
    }
  }
);

// ── GET /api/reports/daily ────────────────────────────────────────
reportRouter.get(
  '/daily',
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
    query('counterId').optional().isInt(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const { from, to, counterId } = req.query as Record<string, string>;
      const data = await getDailyReport(from, to, counterId ? parseInt(counterId) : undefined);
      return sendSuccess(res, data);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Daily report failed');
    }
  }
);

// ── GET /api/reports/monthly ──────────────────────────────────────
reportRouter.get(
  '/monthly',
  [
    query('year').optional().isInt({ min: 2020, max: 2100 }),
    query('counterId').optional().isInt(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const year = req.query.year ? parseInt(String(req.query.year)) : new Date().getFullYear();
      const counterId = req.query.counterId ? parseInt(String(req.query.counterId)) : undefined;
      const data = await getMonthlyReport(year, counterId);
      return sendSuccess(res, data);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Monthly report failed');
    }
  }
);

// ── GET /api/reports/by-category ─────────────────────────────────
reportRouter.get(
  '/by-category',
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
    query('counterId').optional().isInt(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const { from, to, counterId } = req.query as Record<string, string>;
      const data = await getCategoryReport(from, to, counterId ? parseInt(counterId) : undefined);
      return sendSuccess(res, data);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Category report failed');
    }
  }
);

// ── GET /api/reports/by-product ───────────────────────────────────
reportRouter.get(
  '/by-product',
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
    query('counterId').optional().isInt(),
    query('category').optional().isString(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const { from, to, counterId, category } = req.query as Record<string, string>;
      const data = await getProductReport(
        from, to,
        counterId ? parseInt(counterId) : undefined,
        category || undefined
      );
      return sendSuccess(res, data);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Product report failed');
    }
  }
);

// ── GET /api/reports/stock ────────────────────────────────────────
reportRouter.get('/stock', async (_req: Request, res: Response) => {
  try {
    const data = await getStockReport();
    return sendSuccess(res, data);
  } catch (err) {
    return sendError(res, err instanceof Error ? err.message : 'Stock report failed');
  }
});

// ── GET /api/reports/verify ── "Done when" counter check ─────────
reportRouter.get(
  '/verify',
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const { from, to } = req.query as Record<string, string>;
      const data = await verifyCounterTotals(from, to);
      const allMatch = data.every((r) => r.match);
      return sendSuccess(res, { allMatch, counters: data });
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Verify failed');
    }
  }
);

// ── GET /api/reports/profit ───────────────────────────────────────
reportRouter.get(
  '/profit',
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
    query('counterId').optional().isInt(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const { from, to, counterId } = req.query as Record<string, string>;
      const data = await (await import('../services/report.service')).getProfitReport(
        from, to, counterId ? parseInt(counterId) : undefined
      );
      return sendSuccess(res, data);
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Profit report failed');
    }
  }
);

// ── GET /api/reports/export/excel ─────────────────────────────────
reportRouter.get(
  '/export/excel',
  [
    query('from').optional().isISO8601(),
    query('to').optional().isISO8601(),
    query('counterId').optional().isInt(),
  ],
  validate,
  async (req: Request, res: Response) => {
    try {
      const ExcelJS = await import('exceljs');
      const wb = new ExcelJS.Workbook();
      wb.creator = 'Dairy Management';
      wb.created = new Date();

      const { from, to, counterId } = req.query as Record<string, string>;
      const cid = counterId ? parseInt(counterId) : undefined;

      const { getSummaryReport, getDailyReport, getProductReport, getCategoryReport } =
        await import('../services/report.service') as {
          getSummaryReport?: never;
          getDailyReport: typeof import('../services/report.service').getDailyReport;
          getProductReport: typeof import('../services/report.service').getProductReport;
          getCategoryReport: typeof import('../services/report.service').getCategoryReport;
        };

      // Re-import correctly
      const rs = await import('../services/report.service');

      // Sheet 1: Summary
      const summary = await rs.getSummary(from, to, cid);
      const ws1 = wb.addWorksheet('Summary');
      ws1.columns = [{ header: 'Metric', key: 'k', width: 28 }, { header: 'Value', key: 'v', width: 20 }];
      ws1.addRow({ k: 'Period From', v: summary.from });
      ws1.addRow({ k: 'Period To', v: summary.to });
      ws1.addRow({ k: 'Total Sales (₹)', v: summary.totalSales });
      ws1.addRow({ k: 'Bill Count', v: summary.billCount });
      ws1.addRow({ k: 'Avg Bill (₹)', v: summary.avgBill.toFixed(2) });
      ws1.addRow({ k: 'Cancelled Bills', v: summary.cancelledCount });
      ws1.addRow({ k: 'Cash (₹)', v: summary.payments.CASH });
      ws1.addRow({ k: 'UPI (₹)', v: summary.payments.UPI });
      ws1.addRow({ k: 'Credit (₹)', v: summary.payments.CREDIT });
      summary.counters.forEach((c) => {
        ws1.addRow({ k: `${c.counterName} — Total`, v: c.total });
        ws1.addRow({ k: `${c.counterName} — Bills`, v: c.billCount });
      });

      // Sheet 2: Daily
      const daily = await rs.getDailyReport(from, to, cid);
      const ws2 = wb.addWorksheet('Daily');
      ws2.columns = [
        { header: 'Date', key: 'date', width: 14 },
        { header: 'Bills', key: 'billCount', width: 10 },
        { header: 'Total (₹)', key: 'total', width: 14 },
        { header: 'Cash (₹)', key: 'cash', width: 14 },
        { header: 'UPI (₹)', key: 'upi', width: 14 },
        { header: 'Credit (₹)', key: 'credit', width: 14 },
      ];
      daily.forEach((r) => ws2.addRow(r));

      // Sheet 3: By Product
      const products = await rs.getProductReport(from, to, cid);
      const ws3 = wb.addWorksheet('By Product');
      ws3.columns = [
        { header: 'Product', key: 'productName', width: 26 },
        { header: 'Category', key: 'category', width: 14 },
        { header: 'Qty Sold', key: 'qtyTotal', width: 12 },
        { header: 'Unit', key: 'unit', width: 8 },
        { header: 'Revenue (₹)', key: 'revenue', width: 16 },
      ];
      products.forEach((r) => ws3.addRow(r));

      // Sheet 4: By Category
      const cats = await rs.getCategoryReport(from, to, cid);
      const ws4 = wb.addWorksheet('By Category');
      ws4.columns = [
        { header: 'Category', key: 'category', width: 16 },
        { header: 'Qty Sold', key: 'qtyTotal', width: 12 },
        { header: 'Revenue (₹)', key: 'revenue', width: 16 },
        { header: '% of Total', key: 'pct', width: 12 },
      ];
      cats.forEach((r) => ws4.addRow(r));

      // Sheet 5: Profit
      const profit = await rs.getProfitReport(from, to, cid);
      const ws5 = wb.addWorksheet('Profit');
      ws5.columns = [{ header: 'Metric', key: 'k', width: 28 }, { header: 'Value', key: 'v', width: 20 }];
      ws5.addRow({ k: 'Revenue (₹)', v: profit.revenue });
      ws5.addRow({ k: 'COGS (₹)', v: profit.cogs });
      ws5.addRow({ k: 'Gross Profit (₹)', v: profit.grossProfit });
      ws5.addRow({ k: 'Gross Margin (%)', v: profit.grossMargin });
      ws5.addRow({ k: 'Wastage Value (₹)', v: profit.wastageValue });
      ws5.addRow({ k: 'Net Profit (₹)', v: profit.netProfit });
      ws5.addRow({ k: 'Purchase Total (₹)', v: profit.purchaseTotal });
      ws5.addRow({ k: 'Sales Count', v: profit.salesCount });
      ws5.addRow({ k: 'Cancelled Count', v: profit.cancelledCount });
      ws5.addRow({ k: 'Cancelled Value (₹)', v: profit.cancelledValue });
      ws5.addRow({});
      ws5.addRow({ k: 'Product', v: 'Revenue' });
      profit.products.forEach((p) => {
        ws5.addRow({ k: p.productName, v: p.revenue });
      });

      res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      res.setHeader('Content-Disposition', `attachment; filename="report-${from ?? 'all'}.xlsx"`);
      await wb.xlsx.write(res);
      return res.end();
    } catch (err) {
      return sendError(res, err instanceof Error ? err.message : 'Excel export failed');
    }
  }
);

// ── GET /api/reports/credit-ledger ────────────────────────────────
reportRouter.get('/credit-ledger', async (_req: Request, res: Response) => {
  try {
    const { prisma } = await import('../utils/prisma');
    const customers = await prisma.customer.findMany({
      where: { isActive: true, balance: { gt: 0 } },
      include: {
        bills: {
          where: { status: 'ACTIVE' },
          include: { payments: { where: { method: 'CREDIT' } } },
          orderBy: { createdAt: 'desc' },
          take: 20,
        },
      },
      orderBy: { balance: 'desc' },
    });
    const totalOutstanding = customers.reduce((s, c) => s + c.balance, 0);
    return sendSuccess(res, { customers, totalOutstanding });
  } catch (err) {
    return sendError(res, err instanceof Error ? err.message : 'Credit ledger failed');
  }
});
