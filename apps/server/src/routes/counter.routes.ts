import { Router, Request, Response } from 'express';
import { body, param } from 'express-validator';
import { validate } from '../middleware/validate';
import { authenticate, requireRole } from '../middleware/authenticate';
import { prisma } from '../utils/prisma';
import { sendSuccess, sendError } from '../utils/response';
import { writeAuditLog } from '../services/audit.service';

export const counterRouter = Router();

// ── GET /api/counters/list-public ── PUBLIC (no auth) ────────────
// Called by counter-joining PCs during wizard step 4 to fetch existing counters.
counterRouter.get('/list-public', async (_req: Request, res: Response) => {
  const counters = await prisma.counter.findMany({
    where: { isActive: true },
    orderBy: { id: 'asc' },
    select: { id: true, name: true, pcIdentifier: true, isActive: true },
  });
  return sendSuccess(res, counters);
});

// ── POST /api/counters/setup-bulk ── PUBLIC (no auth) ────────────
// Called by the first-launch wizard on the main PC. Creates counters that
// are not there yet, and reuses counters that already have the same name.
counterRouter.post(
  '/setup-bulk',
  [
    body('counters').isArray({ min: 1, max: 10 }),
    body('counters.*.name').trim().notEmpty(),
    body('counters.*.billPrefix').optional().trim(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { counters } = req.body as {
      counters: { name: string; billPrefix?: string }[];
    };

    // A shop that already has counters (seed data, or a previous setup) can
    // finish the wizard again — supermarket setup must not stop with a 409.
    // Reuse a counter when the name matches. Create only names that are new.
    const existing = await prisma.counter.findMany({ orderBy: { id: 'asc' } });
    const byName = new Map(existing.map((c) => [c.name.trim().toLowerCase(), c]));

    const ready = [];
    for (let i = 0; i < counters.length; i++) {
      const c = counters[i];
      const name = c.name.trim();
      const prefix = c.billPrefix?.trim() || `C${i + 1}`;
      const found = byName.get(name.toLowerCase());
      if (found) {
        const updated = await prisma.counter.update({
          where: { id: found.id },
          data: { billPrefix: prefix, isActive: true },
        });
        byName.set(name.toLowerCase(), updated);
        ready.push(updated);
        continue;
      }
      const created = await prisma.counter.create({
        data: {
          name,
          pcIdentifier: `wizard-counter-${i + 1}-${Date.now()}`,
          billPrefix: prefix,
        },
      });
      byName.set(name.toLowerCase(), created);
      ready.push(created);
    }

    const createdAny = ready.some((c) => !existing.some((e) => e.id === c.id));
    return sendSuccess(
      res,
      ready,
      createdAny ? 'Counters created' : 'Counters ready',
      createdAny ? 201 : 200,
    );
  }
);

// ── POST /api/counters/register ── PUBLIC (no auth) ───────────────
// Called by the desktop app on first launch, before any user logs in.
// Must be defined BEFORE the authenticate middleware below so it stays public.
counterRouter.post(
  '/register',
  [
    body('pcIdentifier').trim().notEmpty(),
    body('preferredName').optional().trim(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { pcIdentifier, preferredName } = req.body as {
      pcIdentifier: string;
      preferredName?: string;
    };

    const existing = await prisma.counter.findUnique({ where: { pcIdentifier } });
    if (existing) {
      return sendSuccess(res, existing, 'Counter already registered');
    }

    // Same counter name already exists (seed data or an earlier wizard run).
    // Use that counter instead of inserting a second "Counter 1".
    if (preferredName?.trim()) {
      const named = await prisma.counter.findFirst({
        where: { name: preferredName.trim(), isActive: true },
        orderBy: { id: 'asc' },
      });
      if (named) {
        const placeholder = named.pcIdentifier.startsWith('wizard-counter-');
        if (placeholder) {
          const updated = await prisma.counter.update({
            where: { id: named.id },
            data: { pcIdentifier },
          });
          return sendSuccess(res, updated, 'Counter registered');
        }
        return sendSuccess(res, named, 'Counter already registered');
      }
    }

    // Auto-assign a name if not provided
    const count = await prisma.counter.count();
    const name = preferredName ?? `Counter ${count + 1}`;
    const counter = await prisma.counter.create({ data: { name, pcIdentifier } });

    return sendSuccess(res, counter, 'Counter registered', 201);
  }
);

// Everything below this line requires authentication.
counterRouter.use(authenticate);

// ── GET /api/counters ─────────────────────────────────────────────
counterRouter.get('/', async (_req: Request, res: Response) => {
  const counters = await prisma.counter.findMany({
    orderBy: { id: 'asc' },
  });
  return sendSuccess(res, counters);
});

// ── POST /api/counters ── Owner only ──────────────────────────────
counterRouter.post(
  '/',
  requireRole('OWNER'),
  [
    body('name').trim().notEmpty(),
    body('pcIdentifier').trim().notEmpty().withMessage('PC identifier (hostname/MAC) is required'),
  ],
  validate,
  async (req: Request, res: Response) => {
    const { name, pcIdentifier } = req.body as { name: string; pcIdentifier: string };

    const existing = await prisma.counter.findUnique({ where: { pcIdentifier } });
    if (existing) {
      return sendError(res, 'A counter with this PC identifier already exists');
    }

    const counter = await prisma.counter.create({ data: { name, pcIdentifier } });

    await writeAuditLog({
      userId: req.user!.sub,
      action: 'CREATE_COUNTER',
      entity: 'Counter',
      entityId: counter.id,
      meta: { name, pcIdentifier },
      ipAddress: req.ip,
    });

    return sendSuccess(res, counter, 'Counter created', 201);
  }
);

// ── PUT /api/counters/:id ── Owner only ───────────────────────────
counterRouter.put(
  '/:id',
  requireRole('OWNER'),
  [
    param('id').isInt({ min: 1 }),
    body('name').optional().trim().notEmpty(),
    body('isActive').optional().isBoolean(),
  ],
  validate,
  async (req: Request, res: Response) => {
    const counterId = parseInt(String(req.params.id));
    const { name, isActive } = req.body as { name?: string; isActive?: boolean };

    const counter = await prisma.counter.findUnique({ where: { id: counterId } });
    if (!counter) return sendError(res, 'Counter not found', 404);

    const updated = await prisma.counter.update({
      where: { id: counterId },
      data: {
        ...(name !== undefined && { name }),
        ...(isActive !== undefined && { isActive }),
      },
    });

    return sendSuccess(res, updated, 'Counter updated');
  }
);

// ── GET /api/counters/:id ─────────────────────────────────────────
counterRouter.get(
  '/:id',
  [param('id').isInt({ min: 1 })],
  validate,
  async (req: Request, res: Response) => {
    const counterId = parseInt(String(req.params.id));
    const counter = await prisma.counter.findUnique({ where: { id: counterId } });
    if (!counter) return sendError(res, 'Counter not found', 404);
    return sendSuccess(res, counter);
  }
);
