import { Router, Request, Response } from 'express';
import { body, param, query } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { writeAuditLog } from '../services/audit.service';

export const productRouter = Router();

productRouter.use(authenticate);

// ── GET /api/products/export ── CSV download ──────────────────────
productRouter.get('/export', requireRole('OWNER'), async (req: Request, res: Response) => {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });

  const header = 'name,printName,category,unit,price,stockQty,lowStockAt,isRawMilk,quickQtys,barcode,mrp,hsnCode,taxSlab,isBarcoded';
  const rows = products.map((p) => {
    const pAny = p as Record<string, unknown>;
    return [
      `"${p.name.replace(/"/g, '""')}"`,
      `"${(p.printName ?? '').replace(/"/g, '""')}"`,
      `"${p.category}"`,
      `"${p.unit}"`,
      p.price,
      p.stockQty,
      p.lowStockAt,
      p.isRawMilk ? 'true' : 'false',
      `"${String(pAny['quickQtys'] ?? '').replace(/"/g, '""')}"`,
      `"${String(pAny['barcode'] ?? '').replace(/"/g, '""')}"`,
      pAny['mrp'] !== null && pAny['mrp'] !== undefined ? pAny['mrp'] : '',
      `"${String(pAny['hsnCode'] ?? '').replace(/"/g, '""')}"`,
      `"${String(pAny['taxSlab'] ?? '').replace(/"/g, '""')}"`,
      pAny['isBarcoded'] ? 'true' : 'false',
    ].join(',');
  });

  const csv = [header, ...rows].join('\r\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', 'attachment; filename="products.csv"');
  return res.send(csv);
});

// ── GET /api/products/lookup ── barcode or name search ───────────
// Used by billing screen scanner input. Fast single-product lookup.
productRouter.get(
  '/lookup',
  [query('barcode').optional().isString(), query('q').optional().isString()],
  validate,
  async (req: Request, res: Response) => {
    const { barcode, q } = req.query as { barcode?: string; q?: string };

    if (barcode) {
      const product = await prisma.product.findFirst({
        where: { barcode: barcode.trim(), isActive: true },
      });
      if (!product) return sendError(res, `Product not found for barcode: ${barcode}`, 404);
      return sendSuccess(res, product);
    }

    if (q) {
      const products = await prisma.product.findMany({
        where: {
          isActive: true,
          OR: [
            { name: { contains: q } },
            { printName: { contains: q } },
            { barcode: { contains: q } },
          ],
        },
        take: 10,
        orderBy: { name: 'asc' },
      });
      return sendSuccess(res, products);
    }

    return sendError(res, 'Provide barcode or q parameter');
  }
);
productRouter.post('/import', requireRole('OWNER'), async (req: Request, res: Response) => {
  const raw = req.body.csv as string;
  if (!raw || typeof raw !== 'string') {
    return sendError(res, 'csv field is required');
  }

  const lines = raw.split(/\r?\n/).filter(Boolean);
  const header = lines[0].toLowerCase().replace(/\s/g, '');
  const expectedHeader = 'name,printname,category,unit,price,stockqty,lowstockat,israwmilk,quickqtys';
  if (!header.startsWith('name,')) {
    return sendError(res, 'Invalid CSV format. First column must be "name".');
  }

  // Simple CSV row parser (handles double-quoted fields)
  function parseRow(line: string): string[] {
    const result: string[] = [];
    let cur = '';
    let inQuote = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuote && line[i + 1] === '"') { cur += '"'; i++; }
        else inQuote = !inQuote;
      } else if (ch === ',' && !inQuote) {
        result.push(cur); cur = '';
      } else {
        cur += ch;
      }
    }
    result.push(cur);
    return result;
  }

  const dataLines = lines.slice(1);
  let created = 0, updated = 0, skipped = 0;
  const errors: string[] = [];

  for (let i = 0; i < dataLines.length; i++) {
    const cols = parseRow(dataLines[i]);
    const name = cols[0]?.trim();
    if (!name) { skipped++; continue; }

    try {
      const price = parseFloat(cols[4] ?? '0');
      if (isNaN(price)) { errors.push(`Row ${i + 2}: invalid price`); skipped++; continue; }

      const data = {
        name,
        printName: cols[1]?.trim() || null,
        category: cols[2]?.trim() || 'GENERAL',
        unit: cols[3]?.trim() || 'pcs',
        price,
        stockQty: parseFloat(cols[5] ?? '0') || 0,
        lowStockAt: parseFloat(cols[6] ?? '10') || 10,
        isRawMilk: (cols[7]?.trim().toLowerCase() === 'true'),
        quickQtys: cols[8]?.trim() || null,
        barcode: cols[9]?.trim() || null,
        mrp: cols[10] ? parseFloat(cols[10]) || null : null,
        hsnCode: cols[11]?.trim() || null,
        taxSlab: cols[12]?.trim() || null,
        isBarcoded: (cols[13]?.trim().toLowerCase() === 'true'),
      };

      const existing = await prisma.product.findFirst({ where: { name } });
      if (existing) {
        await prisma.product.update({ where: { id: existing.id }, data });
        updated++;
      } else {
        await prisma.product.create({ data });
        created++;
      }
    } catch (err) {
      errors.push(`Row ${i + 2}: ${err instanceof Error ? err.message : 'error'}`);
      skipped++;
    }
  }

  await writeAuditLog({
    userId: req.user!.sub,
    action: 'IMPORT_PRODUCTS',
    meta: { created, updated, skipped },
    ipAddress: req.ip,
  });

  return sendSuccess(res, { created, updated, skipped, errors }, 'Import complete');
});

// ── GET /api/products ─────────────────────────────────────────────
// Query: ?category=MILK&search=full&lowStock=true
productRouter.get(
  '/',
  [
    query('category').optional().isString(),
    query('search').optional().isString(),
    query('lowStock').optional().isIn(['true', 'false']),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { category, search, lowStock } = req.query as {
      category?: string;
      search?: string;
      lowStock?: string;
    };

    const products = await prisma.product.findMany({
      where: {
        isActive: true,
        ...(category && { category }),
        ...(search && {
          name: { contains: search },
        }),
        ...(lowStock === 'true' && {
          stockQty: { lte: prisma.product.fields.lowStockAt as any },
        }),
      },
      orderBy: { name: 'asc' },
    });

    // Manual low-stock filter since SQLite can't compare two columns directly
    const result = lowStock === 'true'
      ? products.filter((p) => p.stockQty <= p.lowStockAt)
      : products;

    return sendSuccess(res, result);
  }
);

// ── GET /api/products/:id ─────────────────────────────────────────
productRouter.get(
  '/:id',
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const product = await prisma.product.findUnique({
      where: { id: parseInt(String(req.params.id)) },
    });
    if (!product) return sendError(res, 'Product not found', 404);
    return sendSuccess(res, product);
  }
);

// ── POST /api/products ── Owner only ──────────────────────────────
productRouter.post(
  '/',
  requireRole('OWNER'),
  [
    body('name').trim().notEmpty(),
    body('category').optional().isString(),
    body('unit').optional().isString(),
    body('price').isFloat({ min: 0 }),
    body('stockQty').optional().isFloat({ min: 0 }),
    body('lowStockAt').optional().isFloat({ min: 0 }),
    body('quickQtys').optional().isString(),
    body('barcode').optional().isString(),
    body('mrp').optional().isFloat({ min: 0 }),
    body('hsnCode').optional().isString(),
    body('taxSlab').optional().isIn(['0', '5', '12', '18', '28']),
    body('isBarcoded').optional().isBoolean(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { name, category, unit, price, stockQty, lowStockAt, quickQtys,
            barcode, mrp, hsnCode, taxSlab, isBarcoded } = req.body as {
      name: string; category?: string; unit?: string; price: number;
      stockQty?: number; lowStockAt?: number; quickQtys?: string;
      barcode?: string; mrp?: number; hsnCode?: string; taxSlab?: string; isBarcoded?: boolean;
    };

    // Check barcode uniqueness if provided
    if (barcode) {
      const existing = await prisma.product.findFirst({ where: { barcode } });
      if (existing) return sendError(res, `Barcode "${barcode}" already used by "${existing.name}"`);
    }

    const product = await prisma.product.create({
      data: {
        name,
        category: category ?? 'GENERAL',
        unit: unit ?? 'pcs',
        price,
        stockQty: stockQty ?? 0,
        lowStockAt: lowStockAt ?? 10,
        ...(quickQtys !== undefined && { quickQtys }),
        ...(barcode !== undefined && { barcode: barcode || null }),
        ...(mrp !== undefined && { mrp }),
        ...(hsnCode !== undefined && { hsnCode: hsnCode || null }),
        ...(taxSlab !== undefined && { taxSlab: taxSlab || null }),
        ...(isBarcoded !== undefined && { isBarcoded }),
      } as Parameters<typeof prisma.product.create>[0]['data'],
    });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'CREATE_PRODUCT',
      entity: 'Product',
      entityId: product.id,
      meta: { name, price, stockQty },
      ipAddress: req.ip,
    });

    return sendSuccess(res, product, 'Product created', 201);
  }
);

// ── PUT /api/products/:id ── Owner only ───────────────────────────
productRouter.put(
  '/:id',
  requireRole('OWNER'),
  [
    param('id').isInt({ min: 1 }),
    body('name').optional().trim().notEmpty(),
    body('category').optional().isIn(['MILK', 'CURD', 'GHEE', 'GENERAL']),
    body('unit').optional().isString(),
    body('price').optional().isFloat({ min: 0 }),
    body('stockQty').optional().isFloat({ min: 0 }),
    body('lowStockAt').optional().isFloat({ min: 0 }),
    body('isActive').optional().isBoolean(),
    body('quickQtys').optional().isString(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const productId = parseInt(String(req.params.id));
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) return sendError(res, 'Product not found', 404);

    const { name, category, unit, price, stockQty, lowStockAt, isActive, quickQtys,
            barcode, mrp, hsnCode, taxSlab, isBarcoded } = req.body;

    const updated = await prisma.product.update({
      where: { id: productId },
      data: {
        ...(name !== undefined && { name }),
        ...(category !== undefined && { category }),
        ...(unit !== undefined && { unit }),
        ...(price !== undefined && { price }),
        ...(stockQty !== undefined && { stockQty }),
        ...(lowStockAt !== undefined && { lowStockAt }),
        ...(isActive !== undefined && { isActive }),
        ...(quickQtys !== undefined && { quickQtys }),
        ...(barcode !== undefined && { barcode: barcode || null }),
        ...(mrp !== undefined && { mrp }),
        ...(hsnCode !== undefined && { hsnCode: hsnCode || null }),
        ...(taxSlab !== undefined && { taxSlab: taxSlab || null }),
        ...(isBarcoded !== undefined && { isBarcoded }),
      } as Parameters<typeof prisma.product.update>[0]['data'],
    });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'UPDATE_PRODUCT',
      entity: 'Product',
      entityId: productId,
      meta: { changes: req.body },
      ipAddress: req.ip,
    });

    return sendSuccess(res, updated, 'Product updated');
  }
);

// ── PATCH /api/products/:id/stock ── Adjust stock qty ─────────────
// Used during billing (deduct) or restocking (add)
productRouter.patch(
  '/:id/stock',
  requireRole('OWNER'),
  [
    param('id').isInt({ min: 1 }),
    body('adjustment').isFloat().withMessage('adjustment must be a number (positive=add, negative=deduct)'),
    body('reason').optional().isString(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const productId = parseInt(String(req.params.id));
    const { adjustment, reason } = req.body as { adjustment: number; reason?: string };

    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) return sendError(res, 'Product not found', 404);

    const newQty = product.stockQty + adjustment;
    if (newQty < 0) {
      return sendError(res, `Insufficient stock. Available: ${product.stockQty}`);
    }

    const updated = await prisma.product.update({
      where: { id: productId },
      data: { stockQty: newQty },
    });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'ADJUST_STOCK',
      entity: 'Product',
      entityId: productId,
      meta: { before: product.stockQty, adjustment, after: newQty, reason },
      ipAddress: req.ip,
    });

    return sendSuccess(res, updated, 'Stock updated');
  }
);

// ── DELETE /api/products/:id ── Soft delete (archive) ── Owner only
productRouter.delete(
  '/:id',
  requireRole('OWNER'),
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const productId = parseInt(String(req.params.id));
    const product = await prisma.product.findUnique({ where: { id: productId } });
    if (!product) return sendError(res, 'Product not found', 404);

    await prisma.product.update({ where: { id: productId }, data: { isActive: false } });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'ARCHIVE_PRODUCT',
      entity: 'Product',
      entityId: productId,
      ipAddress: req.ip,
    });

    return sendSuccess(res, null, 'Product archived');
  }
);
