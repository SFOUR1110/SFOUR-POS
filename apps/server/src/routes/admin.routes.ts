import { Router, Request, Response } from 'express';
import { authenticate, requireRole } from '../middleware/authenticate';
import { sendSuccess, sendError } from '../utils/response';
import { performBackup, listBackups } from '../services/backup.service';

export const adminRouter = Router();
adminRouter.use(authenticate);
adminRouter.use(requireRole('OWNER'));

// ── POST /api/admin/backup ── manual backup now ───────────────────
adminRouter.post('/backup', async (_req: Request, res: Response) => {
  try {
    const result = await performBackup();
    return sendSuccess(res, result, 'Backup created');
  } catch (err) {
    return sendError(res, err instanceof Error ? err.message : 'Backup failed');
  }
});

// ── GET /api/admin/backups ── list available backups ──────────────
adminRouter.get('/backups', async (_req: Request, res: Response) => {
  try {
    const backups = await listBackups();
    return sendSuccess(res, backups);
  } catch (err) {
    return sendError(res, err instanceof Error ? err.message : 'Listing backups failed');
  }
});
